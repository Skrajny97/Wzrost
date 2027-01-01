// Professions on server time. Zielarstwo: the start stores the time, the
// herbs chosen and the seed; the claim after the end gathers them with that
// seed, puts them all into the bag, where they take no places (29.11.2026),
// and saves the report. Herbs in the bag can be sold to the scrapper or
// thrown away. All of it waits while the
// professions are hidden in this deployment (features.js).

import { createRng } from '../engine/rng.js';
import { say } from '../engine/text.js';
import {
  addQuestProgress,
  applyWork,
  campLevels,
  computeStats,
  gatheringMinutes,
  gatheringReport,
  herbHarvest,
  minigameExtra,
  herbSlots,
  isUnlocked,
  playerCombatant,
  professionState,
  workProfession,
  workXp,
  saleGold,
  sideStats,
  weekFactor,
  workSpan,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { content } from './content.js';
import { avatarMark, avatarTexts, characterView, currentHp, engineCharacter, equippedItems, loadPlayer, loadSettled, questsNow, requirePlayer, requireWorker, workOf, workTable } from './characters.js';
import { cultivationWork } from './cultivation.js';
import { cardSummary, cardUpserts, packGains, workCard } from './cards.js';
import { toHex } from './encoding.js';
import { professionsOn } from './features.js';
import { assertion, characterChanged, raced, sameVersion } from './atomic.js';
import { takenBefore, trialProgress } from './guild-trials.js';
import { workFamePoints } from './fame.js';
import { ApiError, json, readJson } from './http.js';
import { herbsOf } from './professions-view.js';
import { leafOf } from './oak.js';
import { perkOf, sellBonusAt } from './perks.js';
import { trimReports } from './reports.js';
import { keptWeek, weekFor } from './weeks.js';
import { withMinigame } from './minigame.js';
import { workHaste } from './guild-lab.js';
import { mountFor } from './mounts.js';
import { keepWork } from './last-work.js';
import { insertOrder, requirePlace } from './work-orders.js';

// A JSON path for an id with a hyphen.
const path = (id) => `$."${id}"`;

// What adds `amounts` (by id) to a JSON column at once, so a change made
// meanwhile elsewhere (the camp's stores, the table's queue, the other
// worker's claim) stays.
export function addTo(column, amounts) {
  const entries = Object.entries(amounts).filter(([, amount]) => amount > 0);
  if (entries.length === 0) return { sql: '', binds: [] };
  return {
    sql: `, ${column} = json_set(${column}, ${entries.map(() => `?, COALESCE(json_extract(${column}, ?), 0) + ?`).join(', ')})`,
    binds: entries.flatMap(([id, amount]) => [path(id), path(id), amount]),
  };
}

// What `minutes` of a profession's work give the character: the XP and the
// level it brings, the profession's new level and, at a new level, full HP;
// and what the claim sets for that. The Awatar Systemu's work (`avatar`)
// gives avatar.share of it since 10.11.2026 (a quarter; half since 0.8.49,
// the author, 22.12.2026: „postać musi dostawać dwa razy mniej XP z pracy
// Awatara zamiast cztery”), as if the character had done
// the work: that share of the profession's XP (its minutes) and of the
// character's XP, each rounded, with the levels, the HP and the Time
// Points they bring (the author: „Awatar niech od teraz daje 1/4 tego co
// zdobyłaby postać - XPa i wpływ na level Profesji w podobnej ilości - tak
// jakby gracz robił te czynności. Tak, pamiętam pierwotne założenia, ale
// wszystko ewoluuje.”); before, none of it. The profession's XP takes the
// share of the week the work began in (profession-xp, weeks.js), kept with
// it, the Awatar's as the character's, and the share more of a side
// Intelekt (side-stats.js, 1218 D: Intelekt its weapons do not hit with),
// as the character has it now, the Awatar's work's too. All of it is
// computed from the row read, so a claim saves it only while the row is as
// read (workClaim).
export function workGains(player, profession, before, minutes, avatar, now) {
  const { row } = player;
  const character = engineCharacter(row);
  const equipped = equippedItems(player);
  // The Awatar's share of the character's XP, and since 0.3.87 its whole
  // share of the profession's (avatar.professionShare, 1020.1: „Awatar z
  // pełnym doświadczeniem”).
  const share = avatar ? content().avatar.share : 1;
  const professionShare = avatar ? (content().avatar.professionShare ?? share) : 1;
  const week = weekFactor(keptWeek(workOf(player, avatar).activity?.options), 'profession-xp');
  const spare = 1 + sideStats(character, computeStats(character, equipped, content()).totals, content()).professionXp;
  const worked = Math.round(minutes * professionShare);
  // The levels of the Kultywacja past the hundredth: a share more of the
  // profession's XP and of the character's (cultivationWork).
  const meditated = cultivationWork(row);
  const more = 1 + (meditated?.share ?? 0);
  const progress = workProfession(profession, before, worked, week * spare * more);
  // The report's XP of the profession (professionProgress) is what the work
  // gave: the Awatar's share too, not the minutes the report counts.
  const after = { ...progress, gained: progress.gained ?? worked };
  const xp = Math.round(workXp(row.level, minutes, content()) * share * more);
  const applied = applyWork(character, xp, content());
  // Every report ends with the work's lines, so the share is told there.
  const work = meditated ? { ...applied, messages: [say(content().texts, 'cultivationWork', 0, { level: meditated.level, share: Math.round(meditated.share * 1000) / 10 }), ...applied.messages] } : applied;
  // A new level heals fully; otherwise resting simply goes on.
  const levelled = { ...character, level: work.level, xp: work.xp };
  const hp = work.levelled ? playerCombatant({ character: levelled, equipped, name: row.name }, content()).maxHp : null;
  const professions = { ...character.professions, [profession.id]: { level: after.level, xp: after.xp } };
  const sets = {
    sql: `, level = ?, xp = ?, time_points = time_points + ?, professions = ?${hp === null ? '' : ', hp = ?, hp_at = ?'}`,
    binds: [work.level, work.xp, work.timePoints, JSON.stringify(professions), ...(hp === null ? [] : [hp, now])],
  };
  return { character, after, xp, work, sets };
}

// The head of the batch of a work's claim that brings a report (atomic.js):
// the work is still there in its table (`work`: workOf in characters.js)
// and the character's row is as read.
// The claim writes the character's level, XP and professions as workGains
// computed them from that row, and since 10.11.2026 its Awatar's claim
// writes them too, so neither claim may undo what the other or an entry of
// the Wieże gave meanwhile; a retry claims anew.
export const workClaim = (db, row, { table, same, activity }) =>
  assertion(db, `EXISTS (SELECT 1 FROM ${table} WHERE ${same}) AND (SELECT version FROM characters WHERE id = ?) = ?`, [
    row.id,
    activity.started_at,
    row.id,
    row.version,
  ]);

// A work claimed or called back by another request a moment ago.
export const alreadyClaimed = () => new ApiError(409, 'already_claimed', 'Ten raport został już odebrany.');

// Why such a claim failed on its head: the work claimed or called back by
// another request a moment ago, or the character changed meanwhile.
export async function workClaimFailed(db, row, { table, same, activity }) {
  const still = await db.prepare(`SELECT 1 AS found FROM ${table} WHERE ${same}`).bind(row.id, activity.started_at).first();
  return still ? characterChanged() : alreadyClaimed();
}

// A share of what an order took, by id: for `of` pieces out of `count`
// (the Warsztat's parts and resources, the Szlifiernia's gems and ore).
export const shareOf = (amounts, of, count) =>
  Object.fromEntries(Object.entries(amounts ?? {}).map(([id, amount]) => [id, Math.round((amount * of) / Math.max(1, count))]));

// The character's and the class's levels as a work begins (24.11.2026),
// which its Kulki Profesji give by (profession-orbs.js), as an exploration
// keeps them for its fights (hunts.js).
export const startLevels = (row) => ({ levels: { level: row.level, classLevel: row.class_level } });

// The start of a work that takes things from the bag or the camp (brewing.js,
// workshop.js): its activity, for the character with its HP at the start or
// for its Awatar Systemu, saved only once the statement before has taken
// them, so two taps at once start one work. Its batch begins with the
// assertion that the row is as read (atomic.js), so the version one higher
// here is the statement before's own. The work keeps the week of the year
// it begins in (`week`, weeks.js), whose share of its XP it gets, and the
// levels it begins with (startLevels). `haste`: the Laboratorium Gildii's
// Mechanika's share faster and the mount's (guild-lab.js, workHaste): the
// work ends that much sooner, its minutes and what they give the same
// (workSpan). The mount and its share stay with the work (`mount`), and so does the
// guild's Opiekun's (`keeper`, guild-keeper.js), so its card tells which of them made
// it shorter and by how much.
//
// `queued`: the work is an order of the queue (work-orders.js) and begins
// when its turn comes, with the week and the levels of that moment. `mark`:
// the page's own word for it, by which one sent twice is known
// (requireWorker). It is kept among the work's options, so none of theirs may
// go by that name: till 26.12.2026 a gem ordered for a companion's item knew
// the item by a `mark`, lost it here, and came back. `alone`: nothing is
// written with it, so nothing of the character is asked. The statements, for
// the batch: the work's own, and the one that keeps it as its worker's last
// (last-work.js), for „Powtórz ostatnie”.
export function insertWork(db, avatar, row, { kind, placeId, minutes, now, seed, hp, options: chosen, haste = 0, queued = false, mark = null, alone = false }) {
  const { id, work = 0 } = (haste > 0 && mountFor(row)) || {};
  const keeper = haste > 0 ? (row.keeper_work ?? 0) : 0;
  const options = { ...chosen, ...(mark && { mark }), ...(work > 0 && { mount: { id, work } }), ...(keeper > 0 && { keeper }) };
  const last = keepWork(db, avatar, row, { kind, minutes, options: chosen, alone });
  if (queued) return [insertOrder(db, avatar, row, { kind, placeId, minutes, span: workSpan(minutes, haste), now, seed, options }), ...last];
  const week = weekFor(row, now);
  const columns = ['character_id', 'kind', 'region_id', 'minutes', 'started_at', 'ends_at', 'seed', ...(avatar ? [] : ['hp_at_start']), 'options'];
  const values = [row.id, kind, placeId, minutes, now, now + workSpan(minutes, haste), seed, ...(avatar ? [] : [hp]), JSON.stringify({ ...options, ...startLevels(row), ...(week && { week }) })];
  const insert = `INSERT INTO ${workTable(avatar)} (${columns.join(', ')}) SELECT ${values.map(() => '?').join(', ')}`;
  if (alone) return [db.prepare(insert).bind(...values), ...last];
  return [db.prepare(`${insert} WHERE EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)`).bind(...values, row.id, row.version + 1), ...last];
}

// The condition of such a start's first statement, over the character's id:
// its worker does nothing yet; an order of the queue needs none, as it waits.
export const workerFree = (avatar, queued) => (queued ? '? IS NOT NULL' : `NOT EXISTS (SELECT 1 FROM ${workTable(avatar)} WHERE character_id = ?)`);

// The start of a work that takes nothing (a gathering, a digging, a fishing,
// a farming), for the `worker` as requireWorker gave it: from now on, or
// into its queue. The character's own saves the HP rested so far, and
// resting goes on from now; the HP is computed from the row read, so the
// start holds only while it is as read: a healing potion drunk or a level
// that heals at the same moment is not undone (the code review, 13.11.2026;
// atomic.js). An Awatar's leaves the character be, and two taps at once
// start one work, as its table holds one for each character. A Kultywacja
// begins the same way (cultivation.js): `only`, what more has to hold then,
// the statements at the head of the batch.
export async function beginWork(context, { session, player, avatar, queued, mark }, { kind, placeId, minutes, options, only = [] }) {
  const now = context.now;
  const db = context.env.DB;
  const { row } = player;
  if (queued) requirePlace(player, avatar, minutes, now, kind);
  const { hp } = currentHp(player, now);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  // `begun`: when it really began, for the Próby Gildii (takenBefore).
  const work = { kind, placeId, minutes, now, seed, hp, haste: workHaste(player, kind), queued, mark, options: { ...options, begun: now } };
  try {
    await db.batch(
      avatar && !queued
        ? [...only, ...insertWork(db, avatar, row, { ...work, alone: true })]
        : [
            ...only,
            sameVersion(db, row),
            db.prepare(`UPDATE characters SET version = version + 1${queued ? '' : ', hp = ?, hp_at = ?'} WHERE id = ?`).bind(...(queued ? [] : [hp, now]), row.id),
            ...insertWork(db, avatar, row, work),
          ],
    );
  } catch (error) {
    if (raced(error)) throw characterChanged();
    if (String(error?.message).includes('constraint')) throw new ApiError(409, 'busy', avatar ? avatarTexts(avatar).busy[0] : 'Postać jest już zajęta.');
    throw error;
  }
  return json({ character: characterView(await loadSettled(db, session.userId, now), now) }, 201);
}

// Professions need this deployment to show them and the character's level.
export function requireProfessions(player) {
  if (!professionsOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const unlock = content().unlocksById.professions;
  if (!isUnlocked('professions', player.row.level, content())) {
    throw new ApiError(403, 'locked', `Profesje odblokujesz na poziomie postaci ${unlock.level}.`);
  }
}

// A gathering of `minutes` of the herbs chosen, from now on, by the
// character or by its Awatar Systemu (`avatar` in the request).
export async function startGathering(context) {
  const body = await readJson(context.request);
  const worker = await requireWorker(context, body, { queue: true });
  const { player } = worker;
  requireProfessions(player);
  const { gathering } = content();
  const { level } = professionState(JSON.parse(player.row.professions ?? '{}'), gathering.profession);
  const herbIds = body.herbs;
  const slots = herbSlots(level, content());
  if (!Array.isArray(herbIds) || herbIds.length === 0 || new Set(herbIds).size !== herbIds.length) {
    throw new ApiError(400, 'invalid_herbs', 'Wybierz zioła do zbierania.');
  }
  if (herbIds.length > slots) {
    throw new ApiError(400, 'too_many_herbs', slots === 1 ? 'Na tym poziomie zbierasz naraz najwyżej 1 zioło.' : `Na tym poziomie zbierasz naraz najwyżej ${slots} zioła.`);
  }
  for (const id of herbIds) {
    const herb = typeof id === 'string' ? content().herbsById[id] : undefined;
    if (!herb || herb.level > level) throw new ApiError(400, 'unknown_herb', 'Tego zioła jeszcze nie znasz.');
  }
  if (!gatheringMinutes(content()).includes(body.minutes)) throw new ApiError(400, 'invalid_duration', 'Wybierz czas zbierania.');

  // `more`: the Bractwo Zielarzy's share of herbs more (589 A), as now.
  const more = perkOf(player.row, 'herbYield');
  return beginWork(context, worker, { kind: 'herbs', placeId: gathering.place.id, minutes: body.minutes, options: { herbs: herbIds, ...(more > 0 && { more }) } });
}

// The report of a finished gathering (claimHunt sends a gathering here), of
// the character or, with `avatar`, of its Awatar Systemu (avatar.js), whose
// work brings the herbs and its share of the XP and of the levels
// (workGains).
export async function finishGathering(db, player, now, { avatar = false, minigame = null } = {}) {
  const { row } = player;
  const { table, same, activity, key } = workOf(player, avatar);
  const { gathering } = content();
  const profession = content().professionsById[gathering.profession];
  const before = professionState(JSON.parse(row.professions ?? '{}'), profession.id);
  // Herbs the data no longer has are left out.
  const herbIds = (JSON.parse(activity.options ?? '{}').herbs ?? []).filter((id) => content().herbsById[id]);
  const more = JSON.parse(activity.options ?? '{}').more ?? 0;
  // The week it began in: its share of the herbs (weeks.js). Past
  // Zielarstwo's mastery some come twice (952.3 A, `lucky`, herbHarvest).
  const week = weekFactor(keptWeek(activity.options), 'herbs');
  const { found, lucky } = herbIds.length > 0 ? herbHarvest({ herbIds, minutes: activity.minutes, level: before.level, seed: activity.seed, more, week }, content()) : { found: {}, lucky: {} };
  // The mini-game's hits (minigame.js; 1006): their share more of what it brings.
  for (const [id, more] of Object.entries(minigameExtra(found, minigame?.share ?? 0, activity.seed))) found[id] = (found[id] ?? 0) + more;
  // The oak's Szczęśliwy zbiór (oak.js): now and then all of it twice.
  const twice = Object.keys(found).length > 0 && createRng(`${activity.seed}:oak`).chance(leafOf(row, 'favourite-herb'));
  if (twice) for (const id of Object.keys(found)) found[id] *= 2;
  // All the herbs found go into the bag, whatever it holds: they take none
  // of its places (the author, 29.11.2026: „zioła muszą przestać zajmować
  // miejsce w plecaku”).
  const { character, after, xp, work, sets } = workGains(player, profession, before, activity.minutes, avatar, now);
  // A card the work may leave (903, cards.js).
  const card = await workCard(db, row, activity, activity.minutes);
  const report = withMinigame({
    ...gatheringReport(
      { minutes: activity.minutes, startedAt: activity.started_at, endsAt: activity.ends_at, seed: activity.seed, found, lucky, before, after, character, xp, work },
      content(),
    ),
    ...avatarMark(avatar),
    ...(card && { cards: card.cards }),
  }, minigame);
  if (twice) report.system = [say(content().texts, 'oakHerbs', 0), ...report.system];
  const summary = {
    placeName: report.placeName,
    minutes: report.minutes,
    herbs: report.herbs.map(({ name, count }) => ({ name, count })),
    xp,
    professionName: profession.name,
    professionLevel: after.level,
    levelAfter: work.level,
    system: report.system,
    ...avatarMark(avatar),
    ...(card && { cards: cardSummary(card.cards) }),
  };
  const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { herbs: found }));
  const herbs = addTo('herbs', found);

  let results;
  try {
    results = await db.batch([
      // Only while the gathering is still there (atomic.js): one called
      // back a moment ago brings no report (the code review); and while the
      // character is as read (workClaim).
      workClaim(db, row, { table, same, activity }),
      db
        .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.id, key, 'herbs', now, JSON.stringify(summary), JSON.stringify(report)),
      trimReports(db, row.id, 'herbs'),
      db
        .prepare(`UPDATE characters SET quests = CASE WHEN quests = ? THEN ? ELSE quests END${sets.sql}${herbs.sql}, version = version + 1 WHERE id = ?`)
        .bind(row.quests, quests, ...sets.binds, ...herbs.binds, row.id),
      // The Próby Gildii's trial too (guild-trials.js).
      // A trial taken before the gathering set out (takenBefore).
      ...trialProgress(db, row.id, { herbs: found }, now, takenBefore(JSON.parse(activity.options ?? '{}').begun)),
      // The Punkty Sławy of the work (fame.js), the Awatar's a quarter.
      ...workFamePoints(db, row.id, activity.minutes, avatar, now),
      // The card the work left, a copy (cards.js).
      ...cardUpserts(db, row.id, card?.ids ?? [], now),
      ...packGains(db, row.id, card?.packs ?? 0),
      db.prepare(`DELETE FROM ${table} WHERE ${same}`).bind(row.id, activity.started_at),
      // Counted among the character's feats (achievements.js), last, so
      // the batch's results keep their places.
      ...featGains(db, row.id, { herbs: Object.values(found).reduce((sum, count) => sum + count, 0) }),
    ]);
  } catch (error) {
    if (String(error?.message).includes('UNIQUE')) throw alreadyClaimed();
    if (raced(error)) throw await workClaimFailed(db, row, { table, same, activity });
    throw error;
  }
  return { id: results[1].meta.last_row_id, report };
}

// How many of a herb the request names: a whole number from 1 to what the
// character has.
function herbCount(player, body) {
  const herb = typeof body.herbId === 'string' ? content().herbsById[body.herbId] : undefined;
  if (!herb) throw new ApiError(400, 'unknown_herb', 'Nie ma takiego zioła.');
  const have = herbsOf(player.row)[herb.id] ?? 0;
  if (have === 0) throw new ApiError(404, 'no_herb', 'Nie masz tego zioła.');
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > have) throw new ApiError(400, 'invalid_count', `Wybierz od 1 do ${have} szt.`);
  return { id: herb.id, price: herb.price, have, count: body.count };
}

// The herbs or the potions (`column`) after `count` of one kind go: the key
// goes with the last of them, and `also` ({ sql, binds }) sets more with
// them. The change saves only if the kind is still as seen and the
// character as read (its version), so two taps at once sell, throw away or
// drink once, and what `also` sets from the row read (a potion's buffs or
// HP) never undoes a change saved meanwhile: the fights an exploration's
// claim used up, or another potion drunk at the same moment (the code
// review, 0.2.72).
export function takeFromBag(db, player, column, { id, have, count }, gold = 0, also = null) {
  const left = have - count;
  return db
    .prepare(
      `UPDATE characters SET ${column} = ${left === 0 ? `json_remove(${column}, ?)` : `json_set(${column}, ?, ?)`}, gold = gold + ?${also ? `, ${also.sql}` : ''}, version = version + 1
       WHERE id = ? AND json_extract(${column}, ?) = ? AND version = ?`,
    )
    .bind(path(id), ...(left === 0 ? [] : [left]), gold, ...(also?.binds ?? []), player.row.id, path(id), have, player.row.version)
    .run();
}

// The scrapper buys herbs at their price, with the camp's Skup złomu.
export async function sellHerbs(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const taken = herbCount(player, body);
  const bonus = sellBonusAt(campLevels(player.buildings, context.now, content()));
  const gold = saleGold(taken.price * (1 + bonus), taken.count);
  const result = await takeFromBag(context.env.DB, player, 'herbs', taken, gold);
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Zioła zmieniły się w międzyczasie. Spróbuj ponownie.');
  return json({ sold: { count: taken.count, gold }, character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}

export async function discardHerbs(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const result = await takeFromBag(context.env.DB, player, 'herbs', herbCount(player, body));
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Zioła zmieniły się w międzyczasie. Spróbuj ponownie.');
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}
