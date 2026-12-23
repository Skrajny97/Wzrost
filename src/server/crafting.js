// The Stół rozbiórki in the camp: materials from beaten creatures and
// taken-apart items become parts, for free, in a queue that takes time
// (crafting.js in the engine). The table's level sets the highest rarity it
// takes and, later, the chance of extra parts. The queue works on its own,
// also while the character is away, and an order not finished yet can leave
// it with all it took given back (cancelOrders); one waiting can move to
// another place in it (moveOrder). An order's work counts for
// the narrator's quests and the Próby Gildii once it ends, as the queue is
// settled (settleTable in characters.js). Every change first settles the
// queue at the present time and is saved only if the character is as read
// (its version), so two taps at once make one change.

import {
  addCounts,
  campLevels,
  craftLevelFor,
  craftTable,
  craftTakes,
  createRng,
  itemName,
  knownStack,
  materialPrice,
  moveInQueue,
  orderCancellable,
  orderMaterials,
  orderSalvage,
  orderSalvageMany,
  parseStack,
  patternsKept,
  questPeriod,
  questText,
  rewardedQuest,
  settleCrafting,
  saleGold,
  salvageMinerals,
  bestTwice,
  salvageYield,
  tableBuilding,
  takeOffQueue,
  takeQuestProgress,
  trialAfterCancel,
  withRolls,
} from '../engine/index.js';
import { say } from '../engine/text.js';
import { atomically, sameVersion } from './atomic.js';
import { content } from './content.js';
import { bagCapacityOf, bagPlaces, characterView, craftingState, loadPlayer, questsNow, requireOffRack, requirePlayer, settleTable, taughtPattern } from './characters.js';
import { toHex } from './encoding.js';
import { requireUnmarked } from './favorites.js';
import { tableTrials, trialTakenBack } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { allWorks } from './work-orders.js';
import { leafOf, oakDay, oakNotes, withOakNotes } from './oak.js';
import { sellBonusWith, tableMoreOf } from './perks.js';
import { testMode, testModeFor } from './test-mode.js';

// The table at the camp's levels, or an error without one.
function tableOf(player, now) {
  // With the rank in the Bractwo Kowali and the Gromowy młot (tableMoreOf).
  const table = craftTable(campLevels(player.buildings, now, content()), content(), tableMoreOf(player.row));
  if (table.pace === 0) throw new ApiError(409, 'no_table', 'Najpierw zbuduj Stół rozbiórki w obozie.');
  return table;
}

const tooRare = (rarityId) =>
  new ApiError(409, 'too_rare', `Ta rzadkość wymaga Stołu rozbiórki na poziomie ${craftLevelFor(rarityId, content())}. Rozbuduj go w obozie.`);

// The roll of extra parts for a new order.
const newRng = () => createRng(toHex(crypto.getRandomValues(new Uint8Array(16))));

function checkRoom(queue) {
  const { queueLimit } = content().balance.crafting;
  if (queue.length >= queueLimit) {
    throw new ApiError(409, 'queue_full', `Kolejka stołu jest pełna (${queueLimit} zleceń). Poczekaj, aż skończy się któreś.`);
  }
}

// A new order's id, to find it later (the page's list, a taken-apart item).
const newId = () => toHex(crypto.getRandomValues(new Uint8Array(8)));
const withIds = (before, state) => ({ ...state, queue: state.queue.map((order, index) => (index < before ? order : { id: newId(), ...order })) });

// `quests`: the narrator's quests moved on by the order; `gold`: the
// scrapper's payment; `minerals`: the character's minerals after jewellery
// taken apart gave its gem and ore (salvageYield); `settlement`: the
// Osada's state where a privilege of the oak was used (oak.js); `traded`: pieces of
// stacks, by stack, marked again as got in a trade (an order taken off the
// queue, takeOffQueue). `condition` adds to the WHERE clause, with its own
// `binds`.
function saveState(db, row, state, { quests, patterns, gold = 0, minerals = null, traded = {}, settlement = null, condition = '', binds = [] } = {}) {
  const marks = Object.entries(traded);
  const foreign = marks.length
    ? `, foreign_stacks = json_set(COALESCE(foreign_stacks, '{}'), ${marks.map(() => '?, COALESCE(json_extract(foreign_stacks, ?), 0) + ?').join(', ')})`
    : '';
  return db
    .prepare(
      `UPDATE characters SET materials = ?, parts = ?, crafting = ?${quests ? ', quests = ?' : ''}${patterns ? ', patterns = ?' : ''}${gold ? ', gold = gold + ?' : ''}${minerals ? ', minerals = ?' : ''}${settlement ? ', settlement = ?' : ''}${foreign}, version = version + 1
       WHERE id = ? AND version = ?${condition}`,
    )
    .bind(
      JSON.stringify(state.materials),
      JSON.stringify(state.parts),
      JSON.stringify(state.queue),
      ...(quests ? [JSON.stringify(quests)] : []),
      ...(patterns ? [JSON.stringify(patterns)] : []),
      ...(gold ? [gold] : []),
      ...(minerals ? [JSON.stringify(minerals)] : []),
      ...(settlement ? [JSON.stringify(settlement)] : []),
      ...marks.flatMap(([key, count]) => [`$."material:${key}"`, `$."material:${key}"`, count]),
      row.id,
      row.version,
      ...binds,
    );
}

// The patterns the new orders' items teach, kept by each order (`taught`:
// { id, partId }, the part its item makes), to hide again should it leave
// the queue (cancelOrders).
const withPatterns = (state, before, taught) => ({
  ...state,
  queue: state.queue.map((order, index) => {
    const ids = index < before ? [] : taught.filter((one) => one.partId === order.partId).map((one) => one.id);
    return ids.length > 0 ? { ...order, patterns: ids } : order;
  }),
});

const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');

// The minerals items taken apart give at once, added to the character's
// minerals, or null without any (salvageMinerals in the engine): the gem
// and the ore of jewellery (`found`, for the page's "Do Jubilerstwa"), and
// the gem set in any item, which falls out and goes back to them (the
// author's 757 B, 10.11.2026: „kamień wypada i wraca do Twoich minerałów”;
// `gems`, its ids, one for each item).
function withMinerals(row, items) {
  const all = items.reduce((sum, item) => addCounts(sum, salvageMinerals(item, content()) ?? {}), {});
  if (Object.keys(all).length === 0) return null;
  const found = items.reduce((sum, item) => addCounts(sum, salvageYield(item, content()).minerals ?? {}), {});
  const gems = items.filter((item) => item.gem && content().mineralsById[item.gem]).map((item) => item.gem);
  return { found, gems, minerals: addCounts(JSON.parse(row.minerals ?? '{}'), all) };
}

// The oak's Podwójna rozbiórka (oak.js), once a day: of the items about to
// be taken apart the one it does the most for (bestTwice), marked with the
// day, and the Osada's state with the day written down; the items as they
// are without it.
function withTwice(row, items, now) {
  const times = leafOf(row, 'double-scrap');
  const today = oakDay(now);
  const best = times > 0 && oakNotes(row).twice !== today ? bestTwice(items, times, content()) : null;
  if (!best) return { items, settlement: null };
  return { items: items.map((item) => (item === best ? { ...item, twice: times, twiceOn: today } : item)), settlement: withOakNotes(JSON.parse(row.settlement ?? '{}'), { twice: today }) };
}

// Minerals as the page lists them: name and count.
const mineralList = (minerals) => Object.entries(minerals ?? {}).map(([id, count]) => ({ id, name: content().mineralsById[id].name, count }));

// The gems that fell out of items as the page names them (757 B): one for
// each item, with its id.
const gemList = (gems) => gems.map((id) => ({ id, name: content().mineralsById[id].name }));

// The scrapper buys `count` pieces of a stack of materials ({ key, count }),
// for their price with the camp's Skup złomu (proposal 1: "Skup złomu
// kupuje materiały. Za złoto, a cena rośnie z rzadkością"), also while the
// character is away, as the table works then too.
export async function sellMaterials(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const now = context.now;
  const settled = settleCrafting(craftingState(player.row), now);
  const have = knownStack(body.key, content()) ? (settled.materials[body.key] ?? 0) : 0;
  if (have === 0) throw new ApiError(404, 'no_materials', 'Nie masz tego materiału.');
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > have) throw new ApiError(400, 'invalid_count', `Wybierz od 1 do ${have} szt.`);
  const bonus = sellBonusWith(player.row, campLevels(player.buildings, now, content()));
  const gold = saleGold(materialPrice(parseStack(body.key).rarityId, content()) * (1 + bonus), body.count);
  const state = { ...settled, materials: addCounts(settled.materials, { [body.key]: -body.count }) };
  const db = context.env.DB;
  const result = await saveState(db, player.row, state, { gold }).run();
  if (result.meta.changes !== 1) throw changed();
  return json({ sold: { count: body.count, gold }, character: characterView(await loadPlayer(db, session.userId), now) });
}

// Materials to the queue: whole stacks, { keys: ["wolf-pelt:common", …] },
// with fewer pieces of some of them if chosen, { counts: { key: pieces } }
// (a player on the chat, 6.11.2026: "nie da się wybrać ilości pojedynczego
// materiału do przerobienia, tylko wrzuca od razu wszystkie"); as many
// pieces of one stack as chosen, { key, count } (the author: "Powinna być
// mozliwosc przerobienia pojedynczej sztuki danego materiału"); or
// { all: true } for every stack, while the queue has room.
export async function craftMaterials(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const now = context.now;
  const table = tableOf(player, now);
  const settled = settleCrafting(craftingState(player.row), now);
  const one = typeof body.key === 'string';
  if (one) {
    const have = knownStack(body.key, content()) ? (settled.materials[body.key] ?? 0) : 0;
    if (have === 0) throw new ApiError(404, 'no_materials', 'Nie masz tego materiału.');
    if (!Number.isInteger(body.count) || body.count < 1 || body.count > have) throw new ApiError(400, 'invalid_count', `Wybierz od 1 do ${have} szt.`);
  }
  // Only stacks the game knows and the character holds: a key such as
  // "constructor" found Object's own members in the stored materials (the
  // code review, 12.11.2026: an error of the server).
  const asked = one ? [body.key] : body.all === true ? Object.keys(settled.materials) : Array.isArray(body.keys) ? body.keys.filter((key) => typeof key === 'string') : [];
  const keys = asked.filter((key) => knownStack(key, content()) && Object.hasOwn(settled.materials, key));
  if (keys.length === 0) throw new ApiError(400, 'invalid_materials', 'Wybierz materiały do przeróbki.');
  checkRoom(settled.queue);
  const foreign = JSON.parse(player.row.foreign_stacks ?? '{}');
  // A count above the stack takes the whole stack (orderMaterials).
  const chosen =
    body.counts && typeof body.counts === 'object' && !Array.isArray(body.counts)
      ? Object.fromEntries(Object.entries(body.counts).filter(([key, count]) => keys.includes(key) && Number.isInteger(count) && count >= 1))
      : {};
  const { state, ordered, tooRare: rare } = orderMaterials(settled, keys, table, now, newRng(), content(), one ? { [body.key]: body.count } : chosen, foreign);
  if (ordered === 0 && rare > 0) {
    const rarities = keys.filter((key) => settled.materials[key] > 0).map((key) => key.slice(key.lastIndexOf(':') + 1));
    throw tooRare(rarities.sort((a, b) => craftLevelFor(a, content()) - craftLevelFor(b, content()))[0]);
  }
  if (ordered === 0) throw new ApiError(409, 'no_materials', 'Nie masz tych materiałów.');
  // The materials count for the narrator's quests and the Próby Gildii once
  // their order ends (settleTable in characters.js), not now.
  const db = context.env.DB;
  const result = await saveState(db, player.row, withIds(settled.queue.length, state)).run();
  if (result.meta.changes !== 1) throw changed();
  return json({ ordered, skipped: rare, character: characterView(await loadPlayer(db, session.userId), now) });
}

// An item from the bag taken apart on the table: it goes now, and its parts
// come when the order ends. An item of a pattern the Warsztat or the
// Szlifiernia does not show yet teaches it at once (taughtPattern).
export async function salvageItem(context) {
  const { session, player } = await requirePlayer(context);
  const chosen = player.items.find((candidate) => String(candidate.id) === context.params.id);
  if (!chosen) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  // With its draws, the same if it comes back and is taken apart again.
  const item = withRolls(chosen, newRng(), content());
  if (item.equippedSlot) throw new ApiError(409, 'equipped', 'Najpierw zdejmij ten przedmiot.');
  requireOffRack(player, item);
  // A favourite is not taken apart (favorites.js); a star put on meanwhile
  // changes the character's version, which the order is saved with.
  requireUnmarked(player, 'salvage', item);
  const now = context.now;
  const table = tableOf(player, now);
  if (!craftTakes(table, item.rarity, content())) throw tooRare(item.rarity);
  const settled = settleCrafting(craftingState(player.row), now);
  checkRoom(settled.queue);
  const db = context.env.DB;
  const row = player.row;
  const learned = JSON.parse(row.patterns ?? '[]');
  const pattern = taughtPattern(item, learned);
  const { items: [marked], settlement } = withTwice(row, [item], now);
  const ordered = withIds(settled.queue.length, orderSalvage(settled, marked, itemName(item, content()), table, now, newRng(), content()));
  const state = pattern ? withPatterns(ordered, settled.queue.length, [{ id: pattern.id, partId: ordered.queue.at(-1).partId }]) : ordered;
  const order = state.queue.at(-1);
  // The order is saved only while the item is still in the bag, and the item
  // goes only if that order was saved: two taps make one order. The item
  // counts for the narrator's quests and the Próby Gildii once the order
  // ends (settleTable in characters.js).
  const jewel = withMinerals(row, [item]);
  const [saved] = await db.batch([
    saveState(db, row, state, {
      ...(pattern && { patterns: [...learned, pattern.id] }),
      ...(jewel && { minerals: jewel.minerals }),
      ...(settlement && { settlement }),
      condition: ' AND EXISTS (SELECT 1 FROM items WHERE id = ? AND character_id = ? AND slot IS NULL)',
      binds: [item.id, row.id],
    }),
    db
      .prepare('DELETE FROM items WHERE id = ? AND character_id = ? AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND instr(crafting, ?) > 0)')
      .bind(item.id, row.id, row.id, `"id":"${order.id}"`),
  ]);
  if (saved.meta.changes !== 1) throw changed();
  return json({
    salvage: {
      name: order.name,
      part: content().partsById[order.partId].name,
      parts: order.parts,
      endsAt: order.endsAt,
      ...(pattern && { pattern: pattern.name, patternAt: pattern.at }),
      ...(jewel && Object.keys(jewel.found).length > 0 && { minerals: mineralList(jewel.found) }),
      ...(jewel?.gems.length > 0 && { gems: gemList(jewel.gems) }),
    },
    character: characterView(await loadPlayer(db, session.userId), now),
  });
}

// The ids of the items marked ({ ids: [...] }), each once, or an error.
export function markedIds(body, none) {
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((id) => Number.isSafeInteger(id)))] : [];
  if (ids.length === 0) throw new ApiError(400, 'invalid_items', none);
  return ids;
}

// Several items from the bag taken apart at once, { ids: [...] } ("Rozbierz
// kilka", the author: "zaznaczać które chcemy (i możemy) przedmioty i dać do
// rozbiórki"): one order for each kind of part (orderSalvageMany), the parts
// and the time as one by one. All or none: the orders are saved only while
// every item is still in the bag, and the items go only with those orders.
// Each item counts for the narrator's quests and the Próby Gildii once its
// order ends (settleTable in characters.js).
export async function salvageItems(context) {
  const { session, player } = await requirePlayer(context);
  const ids = markedIds(await readJson(context.request), 'Zaznacz przedmioty do rozbiórki.');
  const items = ids.map((id) => player.items.find((candidate) => candidate.id === id));
  if (items.includes(undefined)) throw new ApiError(404, 'item_not_found', 'Któregoś z tych przedmiotów nie masz już w plecaku.');
  if (items.some((item) => item.equippedSlot)) throw new ApiError(409, 'equipped', 'Założonych przedmiotów nie rozbierzesz. Najpierw je zdejmij.');
  requireOffRack(player, ...items);
  // None of them a favourite (favorites.js), as for one item above.
  requireUnmarked(player, 'salvage', ...items);
  return json({ salvaged: await salvageOrders(context, player, items), character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}

// Where items taken apart wait until their orders are saved: the bag's
// rows, or with `stored` those of the Przechowalnia (storage.js), whose
// items the orders mark (`fromStorage`) so that an order taken off the
// queue gives them back there (cancelOrders).
const SOURCES = {
  bag: { table: 'items', where: ' AND slot IS NULL' },
  stored: { table: 'storage_items', where: '' },
};

// The orders of the Stół rozbiórki for `items` ("Rozbierz kilka" of the bag,
// or of the Przechowalnia with `stored`), saved with the items taken from
// where they wait, all or none: the summary for the page (`salvaged`).
export async function salvageOrders(context, player, chosen, { stored = false, plain = false } = {}) {
  const now = context.now;
  // Each with its draws (withRolls), one of them perhaps twice (withTwice).
  const rolled = chosen.map((item) => withRolls(item, newRng(), content()));
  const { items, settlement } = plain ? { items: rolled, settlement: null } : withTwice(player.row, rolled, now);
  const ids = items.map((item) => item.id);
  const table = tableOf(player, now);
  const rare = items.find((item) => !craftTakes(table, item.rarity, content()));
  if (rare) throw tooRare(rare.rarity);
  const settled = settleCrafting(craftingState(player.row), now);
  const row = player.row;
  // Every item of a pattern the Warsztat or the Szlifiernia does not show
  // yet teaches it, each pattern once (taughtPattern), and the order of its
  // part keeps it.
  const learned = JSON.parse(row.patterns ?? '[]');
  const taught = items.reduce((list, item) => {
    const pattern = taughtPattern(item, [...learned, ...list.map((one) => one.id)]);
    return pattern ? [...list, { ...pattern, partId: salvageYield(item, content()).partId }] : list;
  }, []);
  const entries = items.map((item) => ({ item: stored ? { ...item, fromStorage: true } : item, name: itemName(item, content()) }));
  const ordered = withIds(settled.queue.length, orderSalvageMany(settled, entries, table, now, newRng(), content()));
  const state = withPatterns(ordered, settled.queue.length, taught);
  const orders = state.queue.slice(settled.queue.length);
  const { queueLimit } = content().balance.crafting;
  if (state.queue.length > queueLimit) {
    const room = Math.max(0, queueLimit - settled.queue.length);
    throw new ApiError(
      409,
      'queue_full',
      room === 0
        ? `Kolejka stołu jest pełna (${queueLimit} zleceń). Poczekaj, aż skończy się któreś.`
        : `Każda rzadkość części to osobne zlecenie stołu. Zaznaczone przedmioty potrzebują ich: ${orders.length}, a wolne miejsca w kolejce: ${room}. Zaznacz mniej rzadkości albo poczekaj, aż stół skończy któreś zlecenie.`,
    );
  }
  const db = context.env.DB;
  const patterns = [...learned, ...taught.map((one) => one.id)];
  const jewels = withMinerals(row, items);
  const list = JSON.stringify(ids);
  const source = SOURCES[stored ? 'stored' : 'bag'];
  const saved = `EXISTS (SELECT 1 FROM characters WHERE id = ? AND instr(crafting, ?) > 0)`;
  const marker = [row.id, `"id":"${orders[0].id}"`];
  const [result] = await db.batch([
    saveState(db, row, state, {
      ...(taught.length > 0 && { patterns }),
      ...(jewels && { minerals: jewels.minerals }),
      ...(settlement && { settlement }),
      condition: ` AND (SELECT COUNT(*) FROM ${source.table} WHERE character_id = ?${source.where} AND id IN (SELECT value FROM json_each(?))) = ?`,
      binds: [row.id, list, ids.length],
    }),
    db.prepare(`DELETE FROM ${source.table} WHERE character_id = ? AND id IN (SELECT value FROM json_each(?)) AND ${saved}`).bind(row.id, list, ...marker),
  ]);
  if (result.meta.changes !== 1) throw changed();
  return {
    count: items.length,
    orders: orders.map((order) => ({ part: content().partsById[order.partId].name, parts: order.parts, endsAt: order.endsAt })),
    patterns: taught.map(({ name, at }) => ({ name, at })),
    ...(jewels && Object.keys(jewels.found).length > 0 && { minerals: mineralList(jewels.found) }),
    ...(jewels?.gems.length > 0 && { gems: gemList(jewels.gems) }),
  };
}

// The words of the table's queue (data/buildings.json, the table's `queue`).
const queueTexts = () => tableBuilding(content()).queue;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// "Usuń z kolejki" ({ id }) and "Usuń wszystkie" ({ all: true }): orders the
// table has not finished leave its queue without a penalty (the author: „nie
// wiem czy jest sens karania za takie pomyłki, może to ogarniemy?”). All
// they took comes back, the materials to the character's and the items to
// the bag, also from the order at work, whose work so far is lost, and the
// orders after them move up (takeOffQueue). What they brought goes too: the
// minerals jewellery gave at once go back, and a pattern an item taught
// hides again, unless an order staying holds an item of it, which takes
// over its mark (patternsKept). An order counts for the narrator's quests
// and the Próby Gildii only once it ends, so they lose nothing; but an
// order made before that counted when ordered, and they lose what they
// counted for it (takeQuestProgress, trialAfterCancel). All or none, so
// "Usuń wszystkie" too: nothing leaves while the bag has no room for every
// item, the character no longer has those minerals or a quest such older
// work finished has given its reward.
// An order taking items apart from before 0.1.65 does not hold its item and
// stays; "Usuń wszystkie" leaves it. Saved only if the character is as read.
export async function cancelOrders(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const now = context.now;
  const { row } = player;
  const { errors } = queueTexts();
  const settled = settleCrafting(craftingState(row), now);
  const all = body.all === true;
  const leaving = all ? settled.queue.filter(orderCancellable) : settled.queue.filter((order) => typeof body.id === 'string' && order.id === body.id);
  if (leaving.length === 0) throw new ApiError(409, 'not_queued', all ? errors.empty : errors.gone);
  if (!leaving.every(orderCancellable)) throw new ApiError(409, 'too_old', errors.old);
  const ids = new Set(leaving.map((order) => order.id));
  const off = takeOffQueue(settled, ids, now);
  // An item doubled by the oak goes back plain, and the day's double with it.
  const doubled = off.items.find((item) => item.twice);
  const back = { ...off, items: off.items.map(({ twice: _times, twiceOn: _day, ...item }) => item) };
  const settlement = doubled && oakNotes(row).twice === doubled.twiceOn ? withOakNotes(JSON.parse(row.settlement ?? '{}'), { twice: null }) : null;
  // The items go back where they came from: those of the Przechowalnia
  // there, with no limit (storage.js), the others to the bag while it has
  // room for all of them.
  const stored = back.items.filter((item) => item.fromStorage === true).map(({ fromStorage: _from, ...item }) => item);
  const carried = back.items.filter((item) => item.fromStorage !== true);
  const free = bagCapacityOf(player, now) - bagPlaces(player);
  if (carried.length > free) throw new ApiError(409, 'bag_full', filled(errors.bagFull, { need: carried.length, free: Math.max(0, free) }));
  const held = JSON.parse(row.minerals ?? '{}');
  const short = Object.entries(back.minerals)
    .filter(([id, count]) => (held[id] ?? 0) < count)
    .map(([id, count]) => `${content().mineralsById[id].name} ×${count - (held[id] ?? 0)}`);
  if (short.length > 0) throw new ApiError(409, 'minerals_used', filled(errors.minerals, { minerals: short.join(', ') }));
  const cancelled = back.work.filter((one) => one.cancelled);
  const quests = questsNow(player, now);
  const after = takeQuestProgress(quests, cancelled, content());
  const rewarded = rewardedQuest(quests, after);
  if (rewarded) throw new ApiError(409, 'quest_rewarded', filled(errors.rewarded, { quest: questText(rewarded, content()) }));
  // A pattern stays known while an order staying holds an item of it, which
  // would have taught it: that order takes over its mark (patternsKept).
  const learned = JSON.parse(row.patterns ?? '[]');
  const { queue, hidden } = patternsKept(back.state.queue, back.patterns.filter((id) => learned.includes(id)));
  // Nor while a work of the Warsztat or the Szlifiernia, the character's or
  // the Awatar's, makes items with a pattern the order would hide: they are
  // made without asking for it again, so the item would come back with the
  // pattern used (the code review, 12.11.2026).
  const working = allWorks(player).filter((work) => work.kind === 'items' || work.kind === 'jewels').map((work) => JSON.parse(work.options ?? '{}').base);
  const inUse = hidden.find((id) => working.includes(id));
  if (inUse) throw new ApiError(409, 'pattern_in_use', filled(errors.patternInUse, { pattern: content().basesById[inUse]?.name ?? inUse }));
  const db = context.env.DB;
  const weeks = [...new Set(cancelled.map((one) => questPeriod('weekly', one.orderedAt, content()).key))];
  const trials = (await tableTrials(db, row.id, weeks))
    .map((trial) => [trial, trialAfterCancel(trial, back.work, now, content())])
    .filter(([, next]) => next);
  const taken = Object.fromEntries(Object.entries(back.minerals).map(([id, count]) => [id, -count]));
  await atomically(db, [
    sameVersion(db, row),
    saveState(db, row, { ...back.state, queue }, {
      quests: after,
      ...(hidden.length > 0 && { patterns: learned.filter((id) => !hidden.includes(id)) }),
      ...(Object.keys(taken).length > 0 && { minerals: addCounts(held, taken) }),
      traded: back.traded,
      ...(settlement && { settlement }),
    }),
    ...carried.map((item) => db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify(item), now)),
    ...stored.map((item) => db.prepare('INSERT INTO storage_items (character_id, data, created_at) VALUES (?, ?, ?)').bind(row.id, JSON.stringify(item), now)),
    ...trials.map(([trial, next]) => trialTakenBack(db, trial, next)),
  ]);
  return json({ cancelled: leaving.length, items: carried.length, stored: stored.length, character: characterView(await loadPlayer(db, session.userId), now) });
}

// The answers to a move the queue does not allow (moveInQueue): the code
// and the words of data/buildings.json (the table's `queue.errors`).
const MOVE_REFUSALS = {
  gone: ['not_queued', 'gone'],
  running: ['order_at_work', 'atWork'],
  first: ['before_work', 'beforeWork'],
  changed: ['queue_changed', 'changed'],
};

// A waiting order dragged by its ≡ to a new place (the author's 905 C,
// after a player's note: „Do zrobienia w stole do rozbiórki jakiś shuffle w
// kolejce”): { id, before } puts the order `id` right before the order
// `before`, or last with `before` null (moveInQueue). The order at work
// stays first: it does not move, and nothing goes before it. The orders
// after it are counted anew from its end, each as long as it was, so the
// queue ends when it did. Nothing else changes: each order keeps what it
// took and what it will make, and the queue keeps its length. Saved only
// if the character is as read, so a change made meanwhile asks for
// another try, and the page draws the queue again from the answer.
export async function moveOrder(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const now = context.now;
  const settled = settleCrafting(craftingState(player.row), now);
  const moved = moveInQueue(settled, body.id, body.before, now);
  if (moved.reason) {
    const [code, text] = MOVE_REFUSALS[moved.reason];
    throw new ApiError(409, code, queueTexts().errors[text]);
  }
  const db = context.env.DB;
  const result = await saveState(db, player.row, moved.state).run();
  if (result.meta.changes !== 1) throw changed();
  return json({ character: characterView(await loadPlayer(db, session.userId), now) });
}

// "Pomiń czas" at the table in test mode: every order ends now, and then
// the queue is settled as at any request, its work counting as it ends
// (settleTable in characters.js).
export async function skipCrafting(context) {
  if (!testMode(context.env)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { session, player } = await requirePlayer(context);
  if (!testModeFor(context.env, session.user.login)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const now = context.now;
  const stored = craftingState(player.row);
  const ending = { ...stored, queue: stored.queue.map((order) => ({ ...order, startsAt: Math.min(order.startsAt, now), endsAt: now })) };
  const db = context.env.DB;
  const result = await saveState(db, player.row, ending).run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  await settleTable(db, after, now);
  return json({ character: characterView(after, now) });
}

// The oak's Automatyczna rozbiórka (oak.js): the rarities whose finds go to
// the table by themselves, chosen by the player; none until then.
const autoKinds = (row) => (leafOf(row, 'quick-scrap') > 0 ? (oakNotes(row).scrap ?? []) : []);

// POST /api/craft/auto { rarities }: those rarities, those the table takes
// now or will at a higher level, and none to turn it off.
export async function chooseAutoScrap(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  if (leafOf(row, 'quick-scrap') === 0) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const body = await readJson(context.request);
  const known = content().rarities.map((rarity) => rarity.id);
  if (!Array.isArray(body.rarities) || body.rarities.some((id) => !known.includes(id))) throw new ApiError(400, 'invalid_rarity', 'Wybierz rzadkość.');
  const chosen = known.filter((id) => body.rarities.includes(id));
  const db = context.env.DB;
  await atomically(db, [
    sameVersion(db, row),
    db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(withOakNotes(JSON.parse(row.settlement ?? '{}'), { scrap: chosen.length > 0 ? chosen : null })), row.id),
  ]);
  return json({ character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// The finds of an exploration just claimed (its items came to the bag at
// `now`) of the rarities chosen go to the table, as many kinds of part as
// the queue has room for; the rest stay in the bag. The day's double
// (withTwice) waits for an item the player chooses. The report `id` says
// what went, and the line comes back, or null.
export async function scrapFinds(context, userId, id) {
  const db = context.env.DB;
  const { now } = context;
  const player = await loadPlayer(db, userId);
  const { row } = player;
  const kinds = autoKinds(row);
  const table = craftTable(campLevels(player.buildings, now, content()), content(), tableMoreOf(row));
  if (kinds.length === 0 || table.pace === 0) return null;
  const { results } = await db.prepare('SELECT id FROM items WHERE character_id = ? AND slot IS NULL AND created_at = ?').bind(row.id, now).all();
  const found = new Set(results.map((one) => one.id));
  const items = player.items.filter((item) => found.has(item.id) && !item.equippedSlot && kinds.includes(item.rarity) && craftTakes(table, item.rarity, content()));
  const room = Math.max(0, content().balance.crafting.queueLimit - settleCrafting(craftingState(row), now).queue.length);
  const parts = [...new Set(items.map((item) => salvageYield(item, content()).partId))].slice(0, room);
  const going = items.filter((item) => parts.includes(salvageYield(item, content()).partId));
  if (going.length === 0) return null;
  try {
    await salvageOrders(context, player, going, { plain: true });
  } catch (error) {
    // The bag or the queue changed meanwhile: the finds stay in the bag.
    if (error instanceof ApiError) return null;
    throw error;
  }
  const line = say(content().texts, 'oakScrap', 0, { items: going.map((item) => itemName(item, content())).join(', ') });
  await db
    .prepare("UPDATE reports SET data = json_insert(data, '$.system[#]', ?), summary = json_insert(summary, '$.system[#]', ?) WHERE id = ? AND character_id = ?")
    .bind(line, line, id, row.id)
    .run();
  return line;
}
