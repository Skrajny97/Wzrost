// Kultywacja (1230 A; src/engine/cultivation.js, DECISIONS.md „Kultywacja
// (1230 A)”) on server time: the character meditates for 10 minutes to 8
// hours, as long as a profession's work (cultivationMinutes), from its
// unlock on. While its class is ahead, it gets character XP:
// the start keeps the XP of the length at the rate of the class level then,
// and the claim ("Odbierz raport", claimHunt in hunts.js through
// finishActivity) gives it, at most what brings the character to its
// class's level as it is at the claim. Every meditation, also at equal
// levels, grows the Kultywacja's own level (characters.cultivation_level
// and cultivation_xp, a point a minute), whose share more character XP the
// claim of an exploration adds (hunts.js: cultivationShare). Its report goes
// to the Dziennik. Meanwhile the character is busy as at a profession's
// work (requireIdle in characters.js): no exploration, profession or
// Drużyna's trip, and it rests. Punkty Czasu rewind it as any activity
// (time.js), and "Przerwij" (cancelHunt in hunts.js) ends it with nothing
// gained, as an exploration.
//
// An Awatar Systemu may meditate instead (DECISIONS.md, „Kultywacja
// Awatarem (26.11.2026)”; the author: „Do tego trzeba pozwolić robić
// Kultywację Awatarem. Ale tylko jednym na raz i żeby użycie go zajmowało
// też slot tego z Profesji. Żeby były powiązane ale niech tylko jeden na raz
// może robić”): with `avatar` in the start's request (true, or 2 for the
// second), its Kultywacja sits where its profession's work does
// (avatar_activities, avatar2_activities), so it takes no work meanwhile
// (requireWorker in characters.js), while the character is free for
// anything. Its claim and its "Przerwij" are the Awatar's (avatar.js), and
// Punkty Czasu rewind it as its work (time.js, `avatar`, `avatar2`). It
// brings the Kultywacja's XP whole and its share of the character XP
// (avatar.cultivationShare; cultivationKept), under the same cap at the
// claim: as much as the character's own since #437 (the author: „Niech
// Kultywacja wykonywana przez Awatara daje tyle samo co wykonywana przez
// Postać”), a quarter before (avatar.share, as its work). One meditates at a time, the character or an Awatar
// (meditationsOf, cultivationTaken).
//
// Since 29.12.2026 a Kultywacja may wait among the orders of whoever
// meditates too (work-orders.js; the author: „Kultywacja powinna móc też być
// kolejkowana w zleceniach”; DECISIONS.md, „Kultywacja w kolejce zleceń”):
// behind its work or another Kultywacja, as many as its queue holds. What it
// gives is counted as its turn comes (cultivationStart). While one has any,
// under way, waiting or not claimed yet, the others can neither begin nor
// order one.

import {
  addQuestProgress,
  cultivationBonus,
  cultivationWorkBonus,
  cultivationGain,
  cultivationKept,
  cultivationMinutes,
  cultivationPlan,
  cultivationProgress,
  cultivationRate,
  cultivationXpToNext,
  isUnlocked,
  newestArea,
  playerCombatant,
} from '../engine/index.js';
import { keyLines } from '../engine/edge-keys.js';
import { say } from '../engine/text.js';
import { content } from './content.js';
import { avatarMark, avatarTexts, engineCharacter, equippedItems, questsNow, requireWorker, workOf, workTable } from './characters.js';
import { assertion, raced } from './atomic.js';
import { professionsOn } from './features.js';
import { ApiError, readJson } from './http.js';
import { t } from './i18n.js';
import { alreadyClaimed, beginWork, requireProfessions, workClaim, workClaimFailed } from './professions.js';
import { trimReports } from './reports.js';
import { WORKERS, isWork, ordersOf, workBy, workerNumber } from './work-orders.js';

// The activity's kind (activities.kind) and its report's.
export const CULTIVATION = 'cultivation';

// The words of a character busy with it, as requireIdle says them
// (characters.js): still meditating, or its report waiting.
export const cultivationBusy = (finished) =>
  finished ? new ApiError(409, 'claim_first', 'Kultywacja się skończyła. Najpierw odbierz jej raport.') : new ApiError(409, 'busy', 'Postać medytuje. Poczekaj na koniec Kultywacji.');

// The Kultywacje of the character or of one of its Awatary (`avatar`: false,
// true for the first Awatar, 2 for the second, as workTable names them), in
// their order: those that ended before its queue went on, the one in its
// place, going on or ended last, and those waiting for their turn; null when
// nobody has any. One has them at a time (the author, 26.11.2026: „tylko
// jeden na raz”).
function meditationsOf(player) {
  for (const avatar of WORKERS) {
    const { done, waiting } = ordersOf(player, avatar);
    const all = [...done, workBy(player, avatar), ...waiting].filter((one) => one?.kind === CULTIVATION);
    if (all.length > 0) return { avatar, all };
  }
  return null;
}

// Why no one else begins or orders a Kultywacja while `one` (meditationsOf)
// meditates, has it in its queue or has not been claimed yet, in words that
// name who.
function cultivationTaken({ avatar, all }, now) {
  const going = all.some((one) => one.ends_at > now);
  const waits = all.some((one) => one.started_at === null);
  if (!avatar) {
    return going
      ? new ApiError(409, 'busy', 'Twoja postać już medytuje. Naraz może trwać tylko jedna Kultywacja.')
      : waits
        ? new ApiError(409, 'busy', 'Twoja postać ma już Kultywację w kolejce. Dopóki jej nie skończy, nikt inny nie może medytować.')
        : new ApiError(409, 'claim_first', 'Postać skończyła Kultywację. Najpierw odbierz jej raport.');
  }
  const texts = avatarTexts(avatar);
  return going || waits ? new ApiError(409, 'busy', (going ? texts.cultivationTaken : texts.cultivationQueued)[0]) : new ApiError(409, 'claim_first', texts.meditated[0]);
}

// For the head of a start's batch: nobody else has a Kultywacja, neither in
// its place nor in its queue.
function nobodyElse(db, { row }, avatar) {
  const none = (table, more = '') => `NOT EXISTS (SELECT 1 FROM ${table} WHERE character_id = ? AND kind = '${CULTIVATION}'${more})`;
  const others = WORKERS.filter((one) => one !== avatar).map((one) => none(workTable(one)));
  return assertion(db, [...others, none('work_orders', ` AND worker != ${workerNumber(avatar)}`)].join(' AND '), [row.id, row.id, row.id]);
}

// The XP the start kept, a whole number (0 for anything else).
const keptXp = (activity) => {
  const { xp } = JSON.parse(activity.options ?? '{}');
  return Number.isSafeInteger(xp) && xp > 0 ? xp : 0;
};

// The Kultywacja's own level and its XP, as the character's row keeps them,
// with XP that a shorter level of a changed curve (balance.json
// `cultivation`) no longer holds counted on into the next levels at once
// (cultivationProgress of no minutes); the next claim writes them so.
const progressOf = (row) => {
  const { level, xp } = cultivationProgress({ level: row.cultivation_level ?? 0, xp: row.cultivation_xp ?? 0 }, 0, content());
  return { level, xp };
};

// The character and the Kultywacja as those of `all` (meditationsOf), not
// claimed yet, will leave them, claimed one after another; with their levels
// then for the page (`from`), where there are any.
function afterClaims(row, all) {
  let character = engineCharacter(row);
  let progress = progressOf(row);
  for (const one of all) {
    const { level, xp } = cultivationGain(character, keptXp(one), content()).after;
    const grown = cultivationProgress(progress, one.minutes, content());
    character = { ...character, level, xp };
    progress = { level: grown.level, xp: grown.xp };
  }
  return { character, progress, ...(all.length > 0 && { from: { level: character.level, cultivationLevel: progress.level } }) };
}

// "7" or "1.5": a share in percent, for the System's lines.
const percent = (share) => Math.round(share * 1000) / 10;

// What the System says of a new level: its bonus to the explorations, or past
// `turn` the one to the works in the Profesje.
const levelLine = (level) => {
  const work = cultivationWorkBonus(level, content());
  return say(content().texts, work > 0 ? 'cultivationWorkLevelUp' : 'cultivationLevelUp', 0, { level, share: percent(work > 0 ? work : cultivationBonus(level, content())) });
};

// The share more XP a character's work in the Profesje gives, its own and the
// profession's, by its Kultywacja's level, for workGains (professions.js), or
// null up to the level from which it grows (cultivationWorkBonus).
export function cultivationWork(row) {
  const { level } = progressOf(row);
  const share = cultivationWorkBonus(level, content());
  return share > 0 ? { level, share } : null;
}

// The share more character XP a character's explorations give, by its
// Kultywacja's level, for applyHunt (hunts.js), or null at level 0.
export function cultivationShare(row) {
  const { level } = progressOf(row);
  return level > 0 ? { level, share: cultivationBonus(level, content()) } : null;
}

// Where the activity takes place, for its view (activityPlace in
// characters.js): the Kultywacja itself.
export const cultivationPlace = () => ({ placeName: t('Kultywacja') });

// The Kultywacja for the page (characterView), from the level its unlock
// opens at (data/unlocks.json `cultivation`), null before it: its own level
// with its XP, the XP to the next level and its share more character XP
// from explorations (`bonus`), always (the bonuses' list shows it, also
// while the character is away); while the character may take one, now or
// behind its work into its queue, also the plan (cultivationPlan) for each
// of its lengths (cultivationMinutes), and with an Awatar that may the plan of
// its meditation (`avatarPlan`: its share of the character XP); while
// one runs or waits for its claim, the character's or an Awatar's, what the
// claim would give now (`running`, with `avatar` for an Awatar's). A plan
// counts on from what the Kultywacje not claimed yet will give, and
// `running` from what those that ended before it will: the levels they
// leave are in its `from` then.
export function cultivationView(player) {
  const { row, activity } = player;
  if (!isUnlocked(CULTIVATION, row.level, content())) return null;
  const progress = progressOf(row);
  const { maxLevel, levelBonus, turn, workBonus } = content().balance.cultivation;
  const base = {
    level: progress.level,
    xp: progress.xp,
    xpToNext: cultivationXpToNext(progress.level, content()),
    maxLevel,
    bonus: cultivationBonus(progress.level, content()),
    // What the levels past `turn` add instead, to the XP of the works in the
    // Profesje, and what each of them gives.
    work: cultivationWorkBonus(progress.level, content()),
    turn: turn.level,
    perWork: workBonus,
    // A level's share more of the explorations' character XP, and the first
    // and the last level's minutes, for "Jak to działa?". The meditation's
    // own growth with the level is in its XP alone (#381).
    perLevel: levelBonus,
    firstMinutes: cultivationXpToNext(0, content()),
    lastMinutes: cultivationXpToNext(maxLevel - 1, content()),
    // Once an Awatar is bought, its share of the character XP, for the
    // words of its meditation.
    ...(professionsOn() && row.avatar_at && { avatarShare: content().avatar.cultivationShare }),
  };
  const has = meditationsOf(player);
  const all = has?.all ?? [];
  const index = all.indexOf(has && workBy(player, has.avatar));
  const running = () => {
    const { character, progress: own, from } = afterClaims(row, all.slice(0, index));
    const { gained, capped, after } = cultivationGain(character, keptXp(all[index]), content());
    const grown = cultivationProgress(own, all[index].minutes, content());
    return { xp: gained, level: after.level, capped, cultivationXp: grown.gained, cultivationLevel: grown.level, ...avatarMark(has.avatar), ...(from && { from }) };
  };
  const plan = (share) => {
    const { character, progress: own, from } = afterClaims(row, all);
    return { ...cultivationPlan(character, own, cultivationMinutes(content()), content(), share, progress.level), ...(from && { from }) };
  };
  return {
    ...base,
    ...(index !== -1 && { running: running() }),
    // The character may take one at home and at a work, no one while another has any.
    ...((!activity || isWork(activity)) && !has?.avatar && { plan: plan(1) }),
    ...(professionsOn() && row.avatar_at && has?.avatar !== false && { avatarPlan: plan(content().avatar.cultivationShare) }),
  };
}

// What a Kultywacja of `minutes` begun now by the character or by its Awatar
// (`avatar`) keeps, from the character's row: the place its XP is counted
// from (newestArea), the XP of its whole length, also at equal levels, at the
// rate of the class level and the Kultywacja's level now (cultivationRate,
// #363), an Awatar's share of it (cultivationKept), and the levels it begins
// with; the claim gives what the class's level lets then (cultivationGain).
// One from a queue is counted so as its turn comes (work-orders.js). Null
// when it would give nothing at all: the class caught up, and the Kultywacja
// at its top.
export function cultivationStart(row, minutes, avatar) {
  const progress = progressOf(row);
  if (!cultivationPlan(engineCharacter(row), progress, [], content()).possible) return null;
  const share = avatar ? content().avatar.cultivationShare : 1;
  const xp = cultivationKept(cultivationRate(row.class_level, content(), progress.level), minutes, share);
  return { placeId: newestArea(row.class_level, content()).id, options: { xp, levels: { level: row.level, classLevel: row.class_level } } };
}

// POST /api/cultivation { minutes, avatar?, queue? }: a Kultywacja of one of
// its lengths (cultivationMinutes: 10 minutes to 8 hours every 10, at any
// level), while it gives something: character XP with the class ahead, or the
// Kultywacja's own XP below its top level. The character at home meditates,
// or with `avatar` its Awatar Systemu (true) or second Awatar (2), bought and
// free (requireWorker), while the character does anything; or with `queue`
// one at a work, or meditating already, takes it as the next order of its
// queue, as a profession's work; and only while nobody else has a Kultywacja
// (meditationsOf). It begins as a work that takes nothing (beginWork): what it
// gives is counted from now (cultivationStart), or of an order again as its
// turn comes. The batch holds only while nobody else has one, so the
// character's and an Awatar's at once begin one.
export async function startCultivation(context) {
  const body = await readJson(context.request);
  const worker = await requireWorker(context, body, { queue: true });
  const { player, avatar, queued } = worker;
  const { row } = player;
  if (!isUnlocked(CULTIVATION, row.level, content())) {
    throw new ApiError(403, 'locked', `Kultywację odblokujesz na poziomie postaci ${content().unlocksById[CULTIVATION].level}.`);
  }
  // The Awatar comes with the Profesje tab, where it is bought, and so do
  // the queues.
  if (avatar || queued) requireProfessions(player);
  if (!cultivationMinutes(content()).includes(body?.minutes)) throw new ApiError(400, 'invalid_duration', 'Wybierz czas Kultywacji.');
  const has = meditationsOf(player);
  if (has && has.avatar !== avatar) throw cultivationTaken(has, context.now);
  const start = cultivationStart(row, body.minutes, avatar);
  const { character, progress } = afterClaims(row, has?.all ?? []);
  if (!start || !cultivationPlan(character, progress, [], content()).possible) {
    throw new ApiError(409, 'nothing_to_gain', 'Twoja postać dogoniła klasę, a Kultywacja ma najwyższy poziom: medytacja nic teraz nie da.');
  }
  return beginWork(context, worker, { kind: CULTIVATION, minutes: body.minutes, ...start, only: [nobodyElse(context.env.DB, player, avatar)] });
}

// The report of a Kultywacja that ended (finishActivity in hunts.js; with
// `avatar`, an Awatar's, claimAvatar in avatar.js): the character XP kept
// at its start, at most what brings the character to its class's level now
// (cultivationGain), its new levels with their Time Points, and full HP at
// a new level, as after a work's XP; and the Kultywacja's own XP of its
// minutes, with its new level and its System line. An Awatar's report names
// it, as its work's does (`avatar`, „Wykonawca”). Saved only while the
// Kultywacja is still there and the character is as read (workClaim), so a
// claim and a "Przerwij" at once give it once or not at all.
export async function finishCultivation(db, player, now, { avatar = false } = {}) {
  const { row } = player;
  const { table, same, activity, key } = workOf(player, avatar);
  const character = engineCharacter(row);
  const full = keptXp(activity);
  const { gained, capped, after } = cultivationGain(character, full, content());
  const hp = after.levelled ? playerCombatant({ character: { ...character, level: after.level, xp: after.xp }, equipped: equippedItems(player), name: row.name }, content()).maxHp : null;
  const progress = progressOf(row);
  const grown = cultivationProgress(progress, activity.minutes, content());
  const area = content().areasById[activity.region_id];
  const summary = { xp: gained, levelBefore: row.level, levelAfter: after.level, timePoints: after.timePoints };
  const report = {
    kind: CULTIVATION,
    placeName: t('Kultywacja'),
    // Who meditated: an Awatar (avatarMark), or the character.
    ...avatarMark(avatar),
    // The place its XP was counted from (newestArea at its start).
    ...(area && { areaName: area.name }),
    minutes: activity.minutes,
    startedAt: activity.started_at,
    endsAt: activity.ends_at,
    xp: gained,
    // The XP of its length, and whether the class's level took some of it.
    full,
    capped,
    classLevel: row.class_level,
    // The Kultywacja's own XP and levels, and its share more character XP
    // from explorations at its level now.
    cultivation: { xp: grown.gained, levelBefore: progress.level, levelAfter: grown.level, bonus: cultivationBonus(grown.level, content()), work: cultivationWorkBonus(grown.level, content()) },
    summary,
    system: [
      ...after.messages,
      ...(grown.level > progress.level ? [levelLine(grown.level)] : []),
      ...keyLines(CULTIVATION, progress.level, grown.level, content()),
    ],
  };
  const listed = {
    placeName: report.placeName,
    ...avatarMark(avatar),
    minutes: report.minutes,
    xp: gained,
    levelBefore: row.level,
    levelAfter: after.level,
    capped,
    cultivation: report.cultivation,
    system: report.system,
  };
  // Its minutes count for the month's quest of the Kultywacja (quests.js).
  const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { cultivated: activity.minutes }));
  let results;
  try {
    results = await db.batch([
      workClaim(db, row, { table, same, activity }),
      db
        .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.id, key, CULTIVATION, now, JSON.stringify(listed), JSON.stringify(report)),
      trimReports(db, row.id, CULTIVATION),
      db
        .prepare(
          `UPDATE characters SET level = ?, xp = ?, time_points = time_points + ?, cultivation_level = ?, cultivation_xp = ?, quests = ?${hp === null ? '' : ', hp = ?, hp_at = ?'}, version = version + 1 WHERE id = ?`,
        )
        .bind(after.level, after.xp, after.timePoints, grown.level, grown.xp, quests, ...(hp === null ? [] : [hp, now]), row.id),
      db.prepare(`DELETE FROM ${table} WHERE ${same}`).bind(row.id, activity.started_at),
    ]);
  } catch (error) {
    if (String(error?.message).includes('UNIQUE')) throw alreadyClaimed();
    if (raced(error)) throw await workClaimFailed(db, row, { table, same, activity });
    throw error;
  }
  return { id: results[1].meta.last_row_id, report };
}
