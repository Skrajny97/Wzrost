// Jubilerstwo in the Systemowa Szlifiernia (src/engine/jewelcraft.js): an
// order of as many jewels of one pattern and gem as the gems and the ore
// allow and as fit in 48 h (the author, 1.12.2026: „maksymalnym czasem
// pracy 48h”; before, as in the Warsztat, it had no cap, the author,
// 12.11.2026), takes the gems and the ore at the start, and its
// report brings the jewels made into the Przechowalnia, out of the bag (842,
// storage.js), or since 30.11.2026 into the bag while it has room, as the
// player chose there (madeItems), the gems of the failed ones lost and their
// ore back. Called back early, the character brings the jewels done and
// gets back all the rest. A setting takes its gem at the start and sets it
// in the item at the end, the gem that was there before gone; called back
// early, or with the item gone by then, the gem comes back. As every work,
// by the character or by its Awatar Systemu (`avatar` in the request).
// Since 1.12.2026 also in an item a hired companion wears (`companionId`
// and `slot` in the request), kept in the Osada's record.

import {
  addQuestProgress,
  companionPower,
  companionSettingItem,
  companionSlots,
  companionText,
  craftJewels,
  craftLevels,
  gemOf,
  gemOnCompanion,
  itemName,
  jewelCost,
  jewelMaxCount,
  jewelOrderMinutes,
  jewelReport,
  knowsJewelPattern,
  potionsDone,
  powerJudge,
  professionState,
  nextGem,
  setMinutes,
  settingMark,
  transmuteBlock,
  transmuteGems,
  wantsOf,
  weakerGem,
  workElapsed,
} from '../engine/index.js';
import { say } from '../engine/text.js';
import { featGains } from './achievements.js';
import { goodsAtHand } from './at-hand.js';
import { content } from './content.js';
import { avatarMark, characterView, coreOf, currentHp, engineCharacter, equippedItems, loadPlayer, loadSettled, questsNow, requirePlayer, requireSimple, requireWorker, workOf } from './characters.js';
import { cardSummary, cardUpserts, packGains, workCard } from './cards.js';
import { labyrinthOn, settlementOn } from './features.js';
import { ownerLevels, settlementOf } from './settlement.js';
import { toHex } from './encoding.js';
import { assertion, atomically, raced, sameVersion } from './atomic.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { requireOpen } from './mining.js';
import { perkOf } from './perks.js';
import { addTo, alreadyClaimed, insertWork, requireProfessions, shareOf, workClaim, workClaimFailed, workerFree, workGains } from './professions.js';
import { workHaste } from './guild-lab.js';
import { takenBefore, trialProgress } from './guild-trials.js';
import { workFamePoints } from './fame.js';
import { mineralsOf } from './professions-view.js';
import { trimReports } from './reports.js';
import { madeItems } from './storage.js';
import { withMinigame } from './minigame.js';
import { allWorks, requirePlace } from './work-orders.js';

// An order of jewels: a pattern the character knows, by the level or from a
// jewel taken apart, a gem it cuts, how many and what they take at the
// jewels' level: the character's own, or with `level` one chosen from the
// pattern's Tier up to it, as in the Warsztat (craftLevels; the author,
// 13.12.2026: „Jubilerstwo powinno mieć te sama opcje co Rzemiosło czyli
// robienie przedmiotów poniżej swojego poziomu postaci”).
function jewelOrder(player, level, body) {
  const { jewelcrafting } = content();
  const base = typeof body.baseId === 'string' ? content().basesById[body.baseId] : undefined;
  const learned = JSON.parse(player.row.patterns ?? '[]');
  if (!base || !jewelcrafting.ores[base.slot] || !knowsJewelPattern(base, level, learned, content())) throw new ApiError(400, 'unknown_pattern', 'Tego wzoru jeszcze nie znasz.');
  const gem = typeof body.rarity === 'string' ? gemOf(body.rarity, content()) : undefined;
  if (!gem || gem.level > level) throw new ApiError(400, 'unknown_rarity', 'Tego kamienia jeszcze nie umiesz szlifować.');
  // As many as the gems and the ore allow (checked by the caller), and as
  // fit in one order's time (jewelMaxCount: 48 h, the author, 1.12.2026).
  if (!Number.isSafeInteger(body.count) || body.count < 1) throw new ApiError(400, 'invalid_count', 'Wybierz co najmniej 1 sztukę.');
  // The Bractwo Kowali works sooner (3045 A), at a setting too.
  const faster = perkOf(player.row, 'jewelsFaster');
  const most = jewelMaxCount(gem.rarity, level, content(), faster);
  if (body.count > most) {
    throw new ApiError(400, 'order_too_long', t('Jedno zlecenie trwa najwyżej {hours} h. Tej biżuterii zrobisz w nim najwyżej {count} szt.', { hours: Math.floor(jewelcrafting.maxMinutes / 60), count: most }));
  }
  const levels = craftLevels(base, player.row.level);
  const jewelLevel = body.level ?? player.row.level;
  if (!Number.isSafeInteger(jewelLevel) || jewelLevel < levels.least || jewelLevel > levels.most) {
    throw new ApiError(400, 'invalid_level', t('Wybierz poziom biżuterii od {least} do {most}.', { least: levels.least, most: levels.most }));
  }
  return {
    // The ore by the jewels' level (jewelOres).
    cost: jewelCost(base, gem.rarity, body.count, content(), jewelLevel),
    minutes: jewelOrderMinutes(body.count, gem.rarity, level, content(), faster),
    options: { base: base.id, rarity: gem.rarity, count: body.count, level: jewelLevel },
  };
}

// While the character explores, a setting starts only in an item of the
// bag (the author, 20.11.2026: „Spraw by w czasie
// wyprawy mozna bylo oprawiać kamień w rzeczy spoza ekwipunku (z plecaka)”):
// what it wears and the Rdzeń count in the exploration's fights, whose
// report is made with them, in the words of the note over the Oprawianie's
// figure. A setting started before the trip is claimed on the way, its gem
// waiting for the trip's end (finishJewels).
function requireAtHome(player) {
  if (player.activity?.kind !== 'hunt') return;
  throw new ApiError(409, 'bag_only', 'Na wyprawie oprawisz tylko przedmioty z plecaka.');
}

// A setting: an item of the character's, worn or in the bag, or one its
// companion wears (companionSettingOrder), and a gem the level sets that is
// not in it already and not weaker than the one in it. A worn item takes
// none while the character explores (requireAtHome), as the Kowadło does,
// since the exploration's report is made with what it wears. One setting of
// an item at a time: of the character's and the Awatar's, the later would
// break the earlier's gem without asking (the code review of 3.11.2026).
function settingOrder(player, level, body) {
  // The Rdzeń takes one gem as any item does (863 A), where the Labirynt is
  // on and the Rdzeń is open.
  if (body.itemId === 'core') return coreSettingOrder(player, level, body);
  // An item a hired companion wears (1.12.2026).
  if (body.companionId !== undefined) return companionSettingOrder(player, level, body);
  const item = player.items.find((candidate) => candidate.id === body.itemId);
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz tego przedmiotu.');
  if (item.equippedSlot) requireAtHome(player);
  if (settingUnderWay(player, (options) => options.item === item.id)) throw new ApiError(409, 'setting_under_way', 'W tym przedmiocie trwa już oprawianie kamienia.');
  // A gem waiting for the character's return keeps its place till then
  // (finishJewels); at home it is in already (settlePendingGems).
  if (item.pendingGem) throw new ApiError(409, 'gem_waiting', t('Ten przedmiot czeka już na kamień: {gem}.', { gem: content().mineralsById[item.pendingGem]?.name ?? item.pendingGem }));
  const gem = itemGem(level, body, item);
  return { cost: { [gem.id]: 1 }, minutes: setMinutes(gem.id, level, content(), perkOf(player.row, 'jewelsFaster')), options: { set: true, item: item.id, itemName: itemName(item, content()), gem: gem.id } };
}

// Whether a setting of the character's or of its Awatars' is under way in
// the item its options name (`same`), or stands in one of their queues.
const settingUnderWay = (player, same) =>
  allWorks(player).some((work) => {
    if (work.kind !== 'jewels') return false;
    const options = JSON.parse(work.options ?? '{}');
    return options.set === true && same(options);
  });

// The gem asked to be set in an item with the gem it has (`item.gem`): one
// the level of Jubilerstwo sets, not the one in it already and not weaker
// than it (the author, 13.11.2026).
function itemGem(level, body, item) {
  const gem = typeof body.gem === 'string' ? content().mineralsById[body.gem] : undefined;
  if (!gem || gem.kind !== 'gem') throw new ApiError(400, 'unknown_gem', 'Nie ma takiego kamienia.');
  if (gem.level > level) throw new ApiError(403, 'locked', say(content().jewelcrafting.texts, 'hidden', 0, { level: gem.level }));
  if (item.gem === gem.id) throw new ApiError(409, 'same_gem', `${gem.name} już tkwi w tym przedmiocie.`);
  // Only a stronger gem takes the place of one (the author, 13.11.2026).
  if (weakerGem(gem.id, item.gem, content())) throw new ApiError(409, 'weaker_gem', t('W tym przedmiocie tkwi {gem}. Oprawisz w nim tylko mocniejszy kamień.', { gem: content().mineralsById[item.gem].name }));
  return gem;
}

// A setting in an item a hired companion wears (`companionId`, `slot`; the
// author, 1.12.2026: „Trzeba też jakoś zrobić tak, by przedmioty założone
// przez towarzyszy też mogły być oprawiane”), by the rules of an item the
// character wears: none starts while the character explores, its companions
// along or not (requireAtHome), the Awatar's work too, and one setting of
// the item at a time. The item, kept in the Osada's record with no id, is
// named by its companion and slot, and found at the end by its mark
// (settingMark), so another put on in its place meanwhile takes no gem.
function companionSettingOrder(player, level, body) {
  const hired = settlementOn() ? settlementOf(player.row).companions : null;
  const companion = Array.isArray(hired) ? hired.find((one) => one.id === body.companionId) : undefined;
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  const slot = companionSlots(content()).includes(body.slot) ? body.slot : null;
  const item = slot ? companion.gear.find((one) => one.slot === slot) : null;
  if (!item) throw new ApiError(404, 'item_not_found', companionText('noItem', companion, content()));
  requireAtHome(player);
  if (settingUnderWay(player, (options) => options.companion === companion.id && options.slot === slot)) throw new ApiError(409, 'setting_under_way', 'W tym przedmiocie trwa już oprawianie kamienia.');
  const gem = itemGem(level, body, item);
  return {
    cost: { [gem.id]: 1 },
    minutes: setMinutes(gem.id, level, content(), perkOf(player.row, 'jewelsFaster')),
    options: { set: true, companion: companion.id, companionName: companion.name, slot, mark: settingMark(item), itemName: itemName(item, content()), gem: gem.id },
  };
}

// A gem set in the Rdzeń: as in a worn item, none starts on an exploration,
// as the Rdzeń counts in its fights, and one setting of it at a time.
function coreSettingOrder(player, level, body) {
  if (!labyrinthOn() || !coreOf(player.row).open) throw new ApiError(404, 'item_not_found', 'Nie masz tego przedmiotu.');
  requireAtHome(player);
  const setting = allWorks(player).some((work) => work.kind === 'jewels' && JSON.parse(work.options ?? '{}').core === true);
  if (setting) throw new ApiError(409, 'setting_under_way', 'W Rdzeniu trwa już oprawianie kamienia.');
  const waiting = coreOf(player.row).pendingGem;
  if (waiting) throw new ApiError(409, 'gem_waiting', t('Rdzeń czeka już na kamień: {gem}.', { gem: content().mineralsById[waiting]?.name ?? waiting }));
  const gem = typeof body.gem === 'string' ? content().mineralsById[body.gem] : undefined;
  if (!gem || gem.kind !== 'gem') throw new ApiError(400, 'unknown_gem', 'Nie ma takiego kamienia.');
  if (gem.level > level) throw new ApiError(403, 'locked', say(content().jewelcrafting.texts, 'hidden', 0, { level: gem.level }));
  if (coreOf(player.row).gem === gem.id) throw new ApiError(409, 'same_gem', `${gem.name} już tkwi w Rdzeniu.`);
  if (weakerGem(gem.id, coreOf(player.row).gem, content())) throw new ApiError(409, 'weaker_gem', t('W Rdzeniu tkwi {gem}. Oprawisz w nim tylko mocniejszy kamień.', { gem: content().mineralsById[coreOf(player.row).gem].name }));
  const name = content().slotsById.core?.name ?? 'Rdzeń';
  return { cost: { [gem.id]: 1 }, minutes: setMinutes(gem.id, level, content(), perkOf(player.row, 'jewelsFaster')), options: { set: true, core: true, itemName: name, gem: gem.id } };
}

// In the simplified mode, what each gem set in an item would make of the
// Moc (#287; the author, 12.12.2026: „I pewnie wiele innych spraw, poszukaj
// ich”): of the character's for an item it wears or for the Rdzeń (`who`
// 'character'), of the item's own for one in the bag ('item'), or of the
// companion's who wears it ('companion', with `companionId` and `slot`):
// now and with each gem in it (`gems`, by the gem's id).
export async function jewelSettingPower(context) {
  const { player } = await requirePlayer(context);
  requireSimple(player);
  const params = new URL(context.request.url).searchParams;
  const gems = content().minerals.filter((mineral) => mineral.kind === 'gem');
  const each = (count) => Object.fromEntries(gems.map((gem) => [gem.id, count(gem.id)]));
  const companionId = params.get('companionId');
  if (companionId !== null) {
    const hired = settlementOn() ? settlementOf(player.row).companions : null;
    const companion = Array.isArray(hired) ? hired.find((one) => one.id === companionId) : undefined;
    if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
    const item = companion.gear.find((one) => one.slot === params.get('slot'));
    if (!item) throw new ApiError(404, 'item_not_found', companionText('noItem', companion, content()));
    const owner = ownerLevels(player.row);
    const others = companion.gear.filter((one) => one !== item);
    return json({ who: 'companion', now: companionPower(companion, owner, content()), gems: each((gem) => companionPower(companion, owner, content(), [...others, { ...item, gem }])) });
  }
  const character = engineCharacter(player.row);
  const worn = equippedItems(player);
  const judge = powerJudge(character, worn, content());
  if (params.get('core') === '1') {
    const { core } = character;
    return json({ who: 'character', now: judge.now, gems: each((gem) => (core ? powerJudge({ ...character, core: { ...core, gem } }, worn, content()).now : judge.now)) });
  }
  const item = player.items.find((one) => String(one.id) === params.get('itemId'));
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz tego przedmiotu.');
  if (item.equippedSlot) return json({ who: 'character', now: judge.now, gems: each((gem) => judge.power({ ...item, gem })) });
  return json({ who: 'item', now: judge.of(item).item, gems: each((gem) => judge.of({ ...item, gem }).item) });
}

// A work in the Szlifiernia from now on: an order of jewels, or with `set`
// a gem set in an item. The gems and the ore go at once, only if the
// character is still as seen, so two taps at once start one work. The
// bag's room does not count: the jewels wait in the Przechowalnia (842).
export async function startJewelcraft(context) {
  const body = await readJson(context.request);
  const { session, player: found, avatar, queued, mark } = await requireWorker(context, body, { queue: true });
  requireProfessions(found);
  const { jewelcrafting } = content();
  requireOpen(found, content().professionsById[jewelcrafting.profession]);
  const { level } = professionState(JSON.parse(found.row.professions ?? '{}'), jewelcrafting.profession);
  const now = context.now;
  const db = context.env.DB;
  const order = body.set === true ? settingOrder(found, level, body) : jewelOrder(found, level, body);
  // What the character lacks of the gems and the ore comes from the
  // Skrzynia Konta, if it is there (at-hand.js).
  const { player, told, run } = await goodsAtHand(db, found, wantsOf('mineral', order.cost), now);
  const have = mineralsOf(player.row);
  const short = Object.entries(order.cost).find(([id, amount]) => (have[id] ?? 0) < amount);
  if (short) throw new ApiError(409, 'no_minerals', `Brakuje: ${content().mineralsById[short[0]].name} (potrzeba ${short[1]}).`);
  if (queued) requirePlace(player, avatar, order.minutes, now);

  const left = { ...have };
  for (const [id, amount] of Object.entries(order.cost)) {
    left[id] -= amount;
    if (left[id] === 0) delete left[id];
  }
  const { hp } = currentHp(player, now);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const { row } = player;
  // The batch holds only while the character is as read (atomic.js), so the
  // work starts only with what it takes taken by this request.
  const [, taken] = await run([
    sameVersion(db, row),
    // The HP rested so far is saved, and resting goes on from now; the
    // Awatar's work leaves it be.
    db
      .prepare(
        `UPDATE characters SET minerals = ?${avatar || queued ? '' : ', hp = ?, hp_at = ?'}, version = version + 1
         WHERE id = ? AND version = ? AND ${workerFree(avatar, queued)}`,
      )
      .bind(JSON.stringify(left), ...(avatar || queued ? [] : [hp, now]), row.id, row.version, row.id),
    insertWork(db, avatar, row, {
      kind: 'jewels',
      haste: workHaste(player),
      queued,
      mark,
      placeId: jewelcrafting.place.id,
      minutes: order.minutes,
      now,
      seed,
      hp,
      // `begun`: when it really began (takenBefore).
      options: { ...order.options, minerals: order.cost, begun: now },
    }),
  ]);
  if (taken.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({ ...told, character: characterView(await loadSettled(db, session.userId, now), now) }, 201);
}

// POST /api/professions/transmute: the przemiana of gems (913 A and B):
// `count` times transmute.cost gems of one kind into `count` gems one rarity
// up, at once and without a work, so also while the character explores or
// works. Only into a gem the System shows at the level of Jubilerstwo
// (transmuteBlock). Saved only over the character as read, so two taps at
// once never use the same gems twice.
export async function transmuteGemsNow(context) {
  const body = await readJson(context.request);
  const { session, player: found } = await requirePlayer(context);
  requireProfessions(found);
  const { jewelcrafting } = content();
  requireOpen(found, content().professionsById[jewelcrafting.profession]);
  const { level } = professionState(JSON.parse(found.row.professions ?? '{}'), jewelcrafting.profession);
  const gemId = typeof body.gem === 'string' ? body.gem : '';
  const db = context.env.DB;
  // The Skrzynia Konta's gems too (at-hand.js), of a gem the data has.
  const wants = content().mineralsById[gemId]?.kind === 'gem' ? wantsOf('mineral', { [gemId]: body.count * jewelcrafting.transmute.cost }) : [];
  const { player, told, run } = await goodsAtHand(db, found, wants, context.now);
  const have = mineralsOf(player.row);
  const blocked = transmuteBlock({ gemId, count: body.count, have: have[gemId] ?? 0, level }, content());
  if (blocked) throw new ApiError(blocked.code === 'unknown_gem' || blocked.code === 'invalid_count' ? 400 : 409, blocked.code, blocked.message);
  const left = transmuteGems(have, gemId, body.count, content());
  const { row } = player;
  const [, saved] = await run([
    sameVersion(db, row),
    db.prepare('UPDATE characters SET minerals = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(left), row.id, row.version),
  ]);
  if (saved.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({ ...told, transmuted: { from: gemId, to: nextGem(gemId, content())?.id ?? null, count: body.count }, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// The report of a work in the Szlifiernia (claimHunt sends a finished one
// here), or with `stop` of the part done before now (cancelHunt). Stopped
// before the first jewel, or a setting called back, it only gives everything
// back and makes no report (null). With `avatar`, the work of the Awatar
// Systemu (avatar.js), which brings its share of the XP and of the levels
// since 10.11.2026 (workGains).
export async function finishJewels(db, player, now, { stop = false, avatar = false, minigame = null } = {}) {
  const { row } = player;
  const { table, same, activity, key } = workOf(player, avatar);
  const { jewelcrafting } = content();
  const profession = content().professionsById[jewelcrafting.profession];
  const before = professionState(JSON.parse(row.professions ?? '{}'), profession.id);
  const options = JSON.parse(activity.options ?? '{}');
  // Only while the work is as seen (atomic.js), so a "Przerwij" and a claim
  // at once give back or give the jewels, never both.
  const ongoing = `EXISTS (SELECT 1 FROM ${table} WHERE ${same})`;
  const stillThere = assertion(db, ongoing, [row.id, activity.started_at]);
  const end = db.prepare(`DELETE FROM ${table} WHERE ${same}`).bind(row.id, activity.started_at);
  // Gives `back` (minerals by id) and ends the work, with no report.
  const giveBack = async (back) => {
    const minerals = addTo('minerals', back);
    await atomically(
      db,
      [stillThere, db.prepare(`UPDATE characters SET version = version + 1${minerals.sql} WHERE id = ? AND ${ongoing}`).bind(...minerals.binds, row.id, row.id, activity.started_at), end],
      alreadyClaimed,
    );
    return null;
  };
  const known = (amounts) => Object.fromEntries(Object.entries(amounts ?? {}).filter(([id]) => content().mineralsById[id]));
  const taken = known(options.minerals);
  // On an exploration what the character wears and the Rdzeń count in its
  // fights, whose report is made with them when it is claimed (the code
  // review of 3.11.2026: the Awatar's setting claimed on the way changed the
  // exploration's fights). A gem set in
  // them then waits beside them (`pendingGem`) and goes in once the
  // character is back (settlePendingGems in characters.js), while the work
  // ends at once, with its XP, and the Awatar is free (gracz (poz. 43),
  // 20.11.2026: the report waited for the trip's end, and the Awatar with it).
  const away = player.activity?.kind === 'hunt' ? 'hunt' : null;

  if (options.set && options.core) {
    const gem = content().mineralsById[options.gem];
    if (stop || !gem || !labyrinthOn() || !coreOf(row).open) return giveBack(taken);
    return saveReport({}, { set: { gem: gem.id, core: true, replaced: coreOf(row).gem, ...(away && { pending: away }) } }, activity.minutes, null);
  }

  // An item a hired companion wears (1.12.2026): the gem goes into it in
  // the Osada's record, also on an exploration, which keeps its companions
  // as they set out (hunts.js), so its fights stay as they were and the gem
  // needs not wait. One dismissed meanwhile, or no longer wearing the item
  // as it was chosen (taken off, swapped for another, broken on the
  // Kowadło), takes no gem: it comes back, and the report says so, as for
  // the character's item gone.
  if (options.set && options.companion !== undefined) {
    const gem = content().mineralsById[options.gem];
    if (stop || !gem) return giveBack(taken);
    const stored = settlementOf(row);
    const hired = Array.isArray(stored.companions) ? stored.companions : [];
    const companion = hired.find((one) => one.id === options.companion);
    const worn = companion ? companionSettingItem(companion, options.slot, options.mark) : null;
    const name = companion?.name ?? options.companionName ?? '';
    if (!worn) return saveReport(taken, { set: { gem: gem.id, item: null, companion: name } }, activity.minutes, null);
    const next = JSON.stringify({ ...stored, companions: hired.map((one) => (one === companion ? gemOnCompanion(one, worn, gem.id) : one)) });
    return saveReport({}, { set: { gem: gem.id, item: { ...worn, gem: gem.id }, replaced: worn.gem ?? null, companion: name } }, activity.minutes, null, next);
  }

  if (options.set) {
    const gem = content().mineralsById[options.gem];
    if (stop || !gem) return giveBack(taken);
    // An item gone by now (sold, taken apart, given away) gets no gem: the
    // gem comes back, and the report says so.
    const item = player.items.find((candidate) => candidate.id === options.item) ?? null;
    const pending = item?.equippedSlot ? away : null;
    // The item as its row's data keeps it, without the row's id and slot.
    const data = item && Object.fromEntries(Object.entries(item).filter(([field]) => field !== 'id' && field !== 'equippedSlot'));
    return saveReport(item ? {} : taken, { set: { gem: gem.id, item: data && { ...data, gem: gem.id }, replaced: data?.gem ?? null, ...(pending && { pending }) } }, activity.minutes, item);
  }

  const base = content().basesById[options.base];
  const gem = gemOf(options.rarity, content());
  // A pattern or a gem the data no longer has makes nothing.
  const count = base && gem ? options.count : 0;
  // At the work's own pace: sped up by the Mechanika or helped by the
  // guild, as much is done as the share of its wait gone by.
  const elapsed = workElapsed(activity, now);
  const done = stop ? potionsDone(count, activity.minutes, elapsed) : count;
  const worked = stop ? Math.floor(elapsed / 60000) : activity.minutes;
  const results =
    done > 0
      ? craftJewels({ baseId: base.id, rarityId: options.rarity, count: done, level: options.level, professionLevel: before.level, met: JSON.parse(row.met ?? '[]'), seed: activity.seed, luck: minigame?.luck ?? 0, }, content())
      : [];
  const madeCount = results.filter((result) => result.made).length;
  // The gems of the jewels not done come back, and the ore of those and of
  // the failed ones.
  const isGem = (id) => content().mineralsById[id].kind === 'gem';
  const back = {
    ...shareOf(Object.fromEntries(Object.entries(taken).filter(([id]) => isGem(id))), options.count - done, options.count),
    ...shareOf(Object.fromEntries(Object.entries(taken).filter(([id]) => !isGem(id))), options.count - madeCount, options.count),
  };
  if (done === 0) return giveBack(back);
  // And the gems the mastery saved (3047 A).
  const kept = results.filter((result) => result.kept).length;
  if (kept > 0) back[gem.id] = (back[gem.id] ?? 0) + kept;
  return saveReport(back, { base, rarityId: options.rarity, results }, worked, null);

  // Saves the report of the work with what comes back to the character
  // (`back`), the profession's levels and XP (workGains), the jewels made
  // into the Przechowalnia or into the bag, as the player chose (madeItems
  // in storage.js), or the gem set in the item (`item`, as read) or in a
  // companion's (`settlement`, the Osada's record after it, written whole
  // over the row as read, which workClaim holds), and ends the work.
  async function saveReport(returned, made, minutes, item, settlement = null) {
    const { character, after, xp, work, sets } = workGains(player, profession, before, minutes, avatar, now);
    // A card the work may leave, by the time it lasted (903, cards.js).
    const card = await workCard(db, row, activity, minutes);
    const jewels = (made.results ?? []).filter((result) => result.made).map((result) => result.item);
    const placed = madeItems(db, player, jewels, now);
    const report = withMinigame({
      ...jewelReport(
        {
          ...made,
          bag: placed.bag,
          learned: JSON.parse(player.row.patterns ?? '[]'),
          minutes,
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
    }, made.set ? null : minigame);
    // The Dziennik's line names a companion's item with its name after it,
    // as the work under way does (characters.js).
    const setItem = report.set?.core ? options.itemName : (report.set?.item?.name ?? null);
    const summary = {
      placeName: report.placeName,
      minutes: report.minutes,
      ...(report.set
        ? { set: { gem: report.set.gem.name, item: setItem && report.set.companion ? `${setItem} (${report.set.companion})` : setItem } }
        : { items: report.items.length > 0 ? [{ name: report.base.name, count: report.items.length }] : [], failed: report.failed }),
      xp,
      professionName: profession.name,
      professionLevel: after.level,
      levelAfter: work.level,
      system: report.system,
      ...avatarMark(avatar),
      ...(card && { cards: cardSummary(card.cards) }),
    };
    const minerals = addTo('minerals', returned);
    // The jewels that came out move the quests of jewellery (jewelAny).
    const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { jewels: jewels.length }));
    let saved;
    try {
      saved = await db.batch([
        // The work still there and the character as read (workClaim).
        workClaim(db, row, { table, same, activity }),
        // The item is still the character's: one gone a moment ago is told
        // at the next claim, and its gem comes back then.
        ...(item ? [assertion(db, 'EXISTS (SELECT 1 FROM items WHERE id = ? AND character_id = ?)', [item.id, row.id])] : []),
        db
          .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(row.id, key, 'jewels', now, JSON.stringify(summary), JSON.stringify(report)),
        trimReports(db, row.id, 'jewels'),
        db
          .prepare(`UPDATE characters SET version = version + 1, quests = CASE WHEN quests = ? THEN ? ELSE quests END${sets.sql}${minerals.sql}${settlement === null ? '' : ', settlement = ?'} WHERE id = ? AND ${ongoing}`)
          .bind(row.quests, quests, ...sets.binds, ...minerals.binds, ...(settlement === null ? [] : [settlement]), row.id, row.id, activity.started_at),
        // The gem goes into the item as it is now, so an upgrade meanwhile
        // stays, or on the way waits beside it (`pendingGem`, above).
        ...(item ? [db.prepare(`UPDATE items SET data = json_set(data, '$.${made.set.pending ? 'pendingGem' : 'gem'}', ?) WHERE id = ? AND character_id = ?`).bind(made.set.gem, item.id, row.id)] : []),
        // Or into the Rdzeń, the gem before it gone (core.js), or beside it.
        ...(made.set?.core ? [db.prepare(`UPDATE characters SET core = json_set(core, '$.${made.set.pending ? 'pendingGem' : 'gem'}', ?) WHERE id = ?`).bind(made.set.gem, row.id)] : []),
        // The jewels made, into the Przechowalnia (842) or into the bag;
        // the bag counted as read (workClaim above).
        ...placed.statements,
        // The Próby Gildii's trial too, taken before the work began (3049 A).
        ...trialProgress(db, row.id, { jewels: jewels.length }, now, takenBefore(options.begun)),
        // The Punkty Sławy of the work (fame.js), the Awatar's a quarter.
        ...workFamePoints(db, row.id, minutes, avatar, now),
        // The card the work left, a copy (cards.js).
        ...cardUpserts(db, row.id, card?.ids ?? [], now),
        ...packGains(db, row.id, card?.packs ?? 0),
        end,
        // What the masters' trials count (the Bractwa module, #366), last, so
        // the batch's results keep their places.
        ...featGains(db, row.id, { jewels: jewels.length }),
      ]);
    } catch (error) {
      if (String(error?.message).includes('UNIQUE')) throw alreadyClaimed();
      if (raced(error)) {
        const failed = await workClaimFailed(db, row, { table, same, activity });
        throw item && failed.code !== 'already_claimed' ? new ApiError(409, 'conflict', 'Coś zmieniło się w międzyczasie. Spróbuj ponownie.') : failed;
      }
      throw error;
    }
    return { id: saved[item ? 2 : 1].meta.last_row_id, report };
  }
}
