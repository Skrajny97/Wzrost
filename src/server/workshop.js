// Rzemiosło in the Systemowy Warsztat (src/engine/workshop.js): an
// order of as many items of one pattern and rarity as the parts and the
// resources allow, with no cap on their number or time (the author,
// 12.11.2026: "Zrób warsztat i szlifiernie zalezna od czesci i materialow
// po prostu", "bez ograniczeń czasowych"), takes its parts and the camp's
// resources at the start, and its report brings the items made into the
// Przechowalnia, out of the bag (842, storage.js), or since 30.11.2026 into
// the bag while it has room, as the player chose there (madeItems), the
// parts of the failed ones lost and their resources back. Called back
// early, the character brings the items done and gets back all the rest.
// From the scroll's level an order may be of Zwoje ochronne instead, from
// parts alone: they always come out and wait for the Kowadło (`scrolls` of
// the character), taking no room in the bag. Parts of a rarity go for one
// of the next at once, beside any work (exchangeParts).

import {
  addQuestProgress,
  craftCost,
  craftItems,
  craftLevels,
  craftRarities,
  knowsPattern,
  orderMinutes,
  partExchangeBlock,
  partSource,
  potionsDone,
  professionState,
  scrollCost,
  scrollOrderMinutes,
  settleCrafting,
  wantsOf,
  withTwins,
  workshopReport,
  workElapsed,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { content } from './content.js';
import { avatarMark, characterView, craftingState, currentHp, loadPlayer, loadSettled, questsNow, requirePlayer, requireWorker, walletOf, workOf } from './characters.js';
import { cardSummary, cardUpserts, packGains, workCard } from './cards.js';
import { goodsAtHand } from './at-hand.js';
import { toHex } from './encoding.js';
import { assertion, atomically, raced, sameVersion } from './atomic.js';
import { takenBefore, trialProgress } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { craftingOn } from './features.js';
import { requireOpen } from './mining.js';
import { leafOf } from './oak.js';
import { perkOf } from './perks.js';
import { madeItems } from './storage.js';
import { addTo, alreadyClaimed, insertWork, requireProfessions, shareOf, workClaim, workClaimFailed, workerFree, workGains } from './professions.js';
import { workHaste } from './guild-lab.js';
import { workFamePoints } from './fame.js';
import { trimReports } from './reports.js';
import { say } from '../engine/text.js';
import { withMinigame } from './minigame.js';
import { requirePlace } from './work-orders.js';

// An order of `count` items of a known pattern and rarity, or with `scroll`
// of `count` Zwoje ochronne, from now on, by the character or by its Awatar
// Systemu (`avatar` in the request). The parts and the resources go at once,
// only if the character is still as seen, so two taps at once start one
// order. The bag's room does not count: what does not go into the bag
// waits in the Przechowalnia (842, madeItems in storage.js).
export async function startCrafting(context) {
  const body = await readJson(context.request);
  const { session, player: found, avatar, queued, mark } = await requireWorker(context, body, { queue: true });
  requireProfessions(found);
  if (!craftingOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { workshop } = content();
  requireOpen(found, content().professionsById[workshop.profession]);
  const { level } = professionState(JSON.parse(found.row.professions ?? '{}'), workshop.profession);
  // As many as the parts and the resources allow (checked below).
  if (!Number.isSafeInteger(body.count) || body.count < 1) throw new ApiError(400, 'invalid_count', 'Wybierz co najmniej 1 sztukę.');
  const order = body.scroll === true || body.scroll === 'steady' ? scrollOrder(found.row, level, body.count, body.scroll === 'steady') : itemOrder(found.row, level, body);
  const { cost } = order;

  const now = context.now;
  const db = context.env.DB;
  // What the character lacks of them comes from the Skrzynia Konta, if it
  // is there (at-hand.js).
  const { player, told, run } = await goodsAtHand(db, found, [...wantsOf('part', cost.parts), ...wantsOf('resource', cost.resources)], now);
  // The parts include those of the table's orders done by now.
  const table = settleCrafting(craftingState(player.row), now);
  const { parts } = table;
  const wallet = walletOf(player.row);
  const [partId, needed] = Object.entries(cost.parts)[0];
  if ((parts[partId] ?? 0) < needed) throw new ApiError(409, 'no_parts', `Brakuje części: ${content().partsById[partId].name} (potrzeba ${needed}).`);
  const short = Object.entries(cost.resources).find(([id, amount]) => (wallet[id] ?? 0) < amount);
  if (short) throw new ApiError(409, 'no_resources', `Brakuje zasobów: ${content().resourcesById[short[0]].name} (potrzeba ${short[1]}).`);

  const { minutes } = order;
  if (queued) requirePlace(player, avatar, minutes, now);
  const partsLeft = { ...parts, [partId]: parts[partId] - needed };
  const resources = JSON.parse(player.row.resources ?? '{}');
  for (const [id, amount] of Object.entries(cost.resources)) resources[id] = (resources[id] ?? 0) - amount;
  const { hp } = currentHp(player, now);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const { row } = player;
  // The batch holds only while the character is as read (atomic.js), so
  // the work starts only with what it takes taken by this request.
  const [, taken] = await run([
    sameVersion(db, row),
    // The HP rested so far is saved, and resting goes on from now; the
    // Awatar's work leaves it be.
    db
      .prepare(
        `UPDATE characters SET parts = ?, crafting = ?, resources = ?${avatar || queued ? '' : ', hp = ?, hp_at = ?'}, version = version + 1
         WHERE id = ? AND version = ? AND ${workerFree(avatar, queued)}`,
      )
      .bind(JSON.stringify(partsLeft), JSON.stringify(table.queue), JSON.stringify(resources), ...(avatar || queued ? [] : [hp, now]), row.id, row.version, row.id),
    insertWork(db, avatar, row, {
      kind: 'items',
      haste: workHaste(player),
      queued,
      mark,
      placeId: workshop.place.id,
      minutes,
      now,
      seed,
      hp,
      // `begun`: when it really began, for the Próby Gildii (takenBefore), as
      // gathering's and brewing's.
      options: { ...order.options, count: body.count, parts: cost.parts, resources: cost.resources, begun: now },
    }),
  ]);
  if (taken.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({ ...told, character: characterView(await loadSettled(db, session.userId, now), now) }, 201);
}

// The parts' exchange: `count` parts of a kind for `rate` times as many of
// the rarity below (partExchangeBlock), at once and whatever the character
// and its Awatar do. The parts include those of the table's orders done by
// now; saved only if the character is as seen, so two taps make one.
export async function exchangeParts(context) {
  const body = await readJson(context.request);
  const { session, player: found } = await requirePlayer(context);
  requireProfessions(found);
  if (!craftingOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(found, content().professionsById[content().workshop.profession]);
  const now = context.now;
  const db = context.env.DB;
  const { partId, count } = body;
  const source = partSource(partId, content());
  // The Skrzynia Konta's parts too (at-hand.js).
  const { player, told, run } = await goodsAtHand(db, found, source ? wantsOf('part', { [source.partId]: count * source.rate }) : [], now);
  const table = settleCrafting(craftingState(player.row), now);
  const block = partExchangeBlock({ parts: table.parts, partId, count }, content());
  if (block) throw new ApiError(block.code.startsWith('invalid') ? 400 : 409, block.code, block.message);
  const given = count * source.rate;
  const parts = { ...table.parts, [source.partId]: table.parts[source.partId] - given, [partId]: (table.parts[partId] ?? 0) + count };
  const { row } = player;
  const [result] = await run([
    db.prepare('UPDATE characters SET parts = ?, crafting = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(parts), JSON.stringify(table.queue), row.id, row.version),
  ]);
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({
    ...told,
    exchanged: { from: source.partId, partId, given, count },
    character: characterView(await loadPlayer(db, session.userId), now),
  });
}

// An order of items: a pattern the character knows, a rarity of its level
// and what they take at the items' level: the character's own, or with
// `level` one chosen from the pattern's Tier up to it (craftLevels, the
// author, 3.12.2026). The Bractwo Kowali shortens the work and adds to the
// luck of a rarity up (590), the luck kept with the order.
function itemOrder(row, level, body) {
  const base = typeof body.baseId === 'string' ? content().basesById[body.baseId] : undefined;
  const learned = JSON.parse(row.patterns ?? '[]');
  if (!base || !content().workshop.parts[base.slot] || !knowsPattern(base, level, learned, content())) throw new ApiError(400, 'unknown_pattern', 'Tego wzoru jeszcze nie znasz.');
  const rarity = craftRarities(level, content()).find((candidate) => candidate.id === body.rarity);
  if (!rarity) throw new ApiError(400, 'unknown_rarity', 'Tej rzadkości jeszcze nie wykonasz.');
  const { least, most } = craftLevels(base, row.level);
  const itemLevel = body.level ?? row.level;
  if (!Number.isSafeInteger(itemLevel) || itemLevel < least || itemLevel > most) throw new ApiError(400, 'invalid_level', `Wybierz poziom przedmiotów od ${least} do ${most}.`);
  const luck = perkOf(row, 'workshopLuck');
  // The oak's Oszczędny kowal (oak.js), kept with the order too.
  const thrift = leafOf(row, 'thrifty-smith');
  return {
    cost: craftCost(base, rarity.id, body.count, itemLevel, content(), thrift),
    minutes: orderMinutes(body.count, rarity.id, level, content(), perkOf(row, 'workshopFaster')),
    options: { base: base.id, rarity: rarity.id, level: itemLevel, ...(luck > 0 && { luck }), ...(thrift > 0 && { thrift }) },
  };
}

// An order of Zwoje ochronne, or with `steady` of Zwoje utrwalenia, from the
// scroll's level of the profession.
function scrollOrder(row, level, count, steady = false) {
  const { texts } = content().workshop;
  const scroll = steady ? content().workshop.steadyScroll : content().workshop.scroll;
  if (level < scroll.level) throw new ApiError(403, 'locked', say(texts, 'hidden', 0, { level: scroll.level }));
  return {
    cost: { ...scrollCost(count, content(), scroll), resources: {} },
    minutes: scrollOrderMinutes(count, level, content(), perkOf(row, 'workshopFaster'), scroll),
    options: { scroll: steady ? 'steady' : true },
  };
}

// The report of an order (claimHunt sends a finished one here), or with
// `stop` of the part done before now (cancelHunt). Stopped before the first
// item, it only gives everything back and makes no report (null). With
// `avatar`, the order of the Awatar Systemu (avatar.js), whose work brings
// the items and its share of the XP and of the levels (workGains).
export async function finishCrafting(db, player, now, { stop = false, avatar = false, minigame = null } = {}) {
  const { row } = player;
  const { table, same, activity, key } = workOf(player, avatar);
  const { workshop } = content();
  const profession = content().professionsById[workshop.profession];
  const before = professionState(JSON.parse(row.professions ?? '{}'), profession.id);
  const options = JSON.parse(activity.options ?? '{}');
  const { scroll } = options;
  // The scroll's column: the Zwoje utrwalenia's for an order of them.
  const scrolls = scroll === 'steady' ? 'steady_scrolls' : 'scrolls';
  // A base the data no longer has makes nothing.
  const base = scroll ? (scroll === 'steady' ? workshop.steadyScroll : workshop.scroll) : content().basesById[options.base];
  const count = base ? options.count : 0;
  // At the work's own pace: sped up by the Mechanika or helped by the
  // guild, as much is done as the share of its wait gone by.
  const elapsed = workElapsed(activity, now);
  const done = stop ? potionsDone(count, activity.minutes, elapsed) : count;
  const worked = stop ? Math.floor(elapsed / 60000) : activity.minutes;
  const results =
    done > 0 && !scroll
      ? craftItems({ baseId: base.id, rarityId: options.rarity, count: done, level: options.level, professionLevel: before.level, met: JSON.parse(row.met ?? '[]'), seed: activity.seed, luck: (options.luck ?? 0) + (minigame?.luck ?? 0), thrift: options.thrift ?? 0 }, content())
      : [];
  const ordered = results.filter((result) => result.made).length;
  // The oak's Drugi egzemplarz (oak.js): now and then an item in two pieces.
  const doubled = withTwins(results, leafOf(row, 'second-copy'), activity.seed);
  const made = doubled.results.filter((result) => result.made).map((result) => result.item);
  // Every scroll done comes out.
  const madeCount = scroll ? done : ordered;
  // The parts of the items not done come back, and the resources of those
  // and of the failed ones.
  const partsBack = shareOf(options.parts, options.count - done, options.count);
  const resourcesBack = shareOf(options.resources, options.count - madeCount, options.count);
  const back = [addTo('parts', partsBack), addTo('resources', resourcesBack)];
  // Only while the activity is as seen, so two calls at once give back once.
  const ongoing = `EXISTS (SELECT 1 FROM ${table} WHERE ${same})`;
  const end = db.prepare(`DELETE FROM ${table} WHERE ${same}`).bind(row.id, activity.started_at);
  // Each batch holds only while the work is still there (atomic.js), so a
  // "Wróć wcześniej" and a claim at once give back or give the items, never
  // both (the code review).
  const stillThere = assertion(db, ongoing, [row.id, activity.started_at]);
  if (done === 0) {
    await atomically(db, [
      stillThere,
      db
        .prepare(`UPDATE characters SET version = version + 1${back.map((each) => each.sql).join('')} WHERE id = ? AND ${ongoing}`)
        .bind(...back.flatMap((each) => each.binds), row.id, row.id, activity.started_at),
      end,
    ], alreadyClaimed);
    return null;
  }

  const { character, after, xp, work, sets } = workGains(player, profession, before, worked, avatar, now);
  // A card the work may leave, by the time it lasted (903, cards.js).
  const card = await workCard(db, row, activity, worked);
  // The items made go into the Przechowalnia, or into the bag while it has
  // room, as the player chose (madeItems in storage.js).
  const placed = madeItems(db, player, made, now);
  const report = withMinigame({
    ...workshopReport(
      {
        base,
        rarityId: scroll ? null : options.rarity,
        results: doubled.results,
        twins: doubled.twins,
        bag: placed.bag,
        ...(scroll && { scrolls: done }),
        learned: JSON.parse(row.patterns ?? '[]'),
        minutes: worked,
        startedAt: activity.started_at,
        endsAt: stop ? now : activity.ends_at,
        seed: activity.seed,
        stopped: stop,
        before,
        after,
        character,
        xp,
        work,
      },
      content(),
    ),
    ...avatarMark(avatar),
    ...(card && { cards: card.cards }),
  }, minigame);
  const summary = {
    placeName: report.placeName,
    minutes: report.minutes,
    items: madeCount > 0 ? [{ name: base.name, count: scroll ? madeCount : made.length }] : [],
    failed: report.failed,
    xp,
    professionName: profession.name,
    professionLevel: after.level,
    levelAfter: work.level,
    system: report.system,
    ...avatarMark(avatar),
    ...(card && { cards: cardSummary(card.cards) }),
  };
  const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { made: ordered }));

  let saved;
  try {
    saved = await db.batch([
      // The work still there and the character as read (workClaim).
      workClaim(db, row, { table, same, activity }),
      db
        .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.id, key, 'items', now, JSON.stringify(summary), JSON.stringify(report)),
      trimReports(db, row.id, 'items'),
      db
        .prepare(
          `UPDATE characters SET quests = CASE WHEN quests = ? THEN ? ELSE quests END${sets.sql}${back.map((each) => each.sql).join('')}${scroll ? `, ${scrolls} = ${scrolls} + ?` : ''}, version = version + 1
           WHERE id = ? AND ${ongoing}`,
        )
        .bind(row.quests, quests, ...sets.binds, ...back.flatMap((each) => each.binds), ...(scroll ? [done] : []), row.id, row.id, activity.started_at),
      // The Próby Gildii's trial too (guild-trials.js), one taken before the
      // order began (takenBefore; an order begun before 0.2.72 keeps no
      // `begun` and counts as it did).
      ...trialProgress(db, row.id, { made: ordered }, now, takenBefore(options.begun)),
      // The Punkty Sławy of the work (fame.js), the Awatar's a quarter.
      ...workFamePoints(db, row.id, worked, avatar, now),
      // The items made, into the Przechowalnia (842) or into the bag; the
      // bag counted as read (workClaim above).
      ...placed.statements,
      // The card the work left, a copy (cards.js).
      ...cardUpserts(db, row.id, card?.ids ?? [], now),
      ...packGains(db, row.id, card?.packs ?? 0),
      end,
      // What the masters' trials count (the Bractwa module, #366), last, so
      // the batch's results keep their places.
      ...featGains(db, row.id, { made: ordered }),
    ]);
  } catch (error) {
    if (String(error?.message).includes('UNIQUE')) throw alreadyClaimed();
    if (raced(error)) throw await workClaimFailed(db, row, { table, same, activity });
    throw error;
  }
  return { id: saved[1].meta.last_row_id, report };
}
