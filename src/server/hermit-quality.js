// The Losowanie jakości in the Pustelnik's Przestrzeń Czasu (the engine's
// quality.js; DECISIONS.md, „Losowanie jakości u Pustelnika”), where
// HERMIT_QUALITY is on: the items that have a „Jakość”, worn, worn by a hired
// companion or in the bag, each with what its next draw costs and can give; one
// draw, rolled with the server's fresh seed; and the choice it leaves, which
// waits here however long, so a page closed on it loses nothing. Each draw
// grows the relation with him, as his other services do.

import { canUse, choiceOfQuality, companionPowers, createRng, gearKey, itemRoll, itemView, mainNumber, powerJudge, qualityBlock, qualityCost, qualityFloor, redrawQuality, withQuality } from '../engine/index.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { characterView, engineCharacter, equippedItems, loadPlayer, rackedIds, requirePlayer, requireUnworn, simpleOn } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { hermitQualityOn } from './features.js';
import { ApiError, json } from './http.js';
import { keptCounts, once } from './kept-counts.js';
import { withRelation } from './relations.js';
import { companionChanged, companionItemOf, ownerLevels, requireCompanionHome, requireOpen, serviceItems, settingFollows, settlementOf } from './settlement.js';

const rules = () => content().settlement.hermit.quality;
const percent = (share) => Math.round(share * 100);

// The character's items and its hired companions', in the order of the Osada's
// services (serviceItems): each by its id in them, as it is kept, with who
// wears it and the slot where that is a companion.
const entriesOf = (player, stored) =>
  serviceItems(player, stored).map(({ item, companion, slot }) => (companion ? { id: item.id, item: companion.gear.find((one) => one.slot === slot), companion, slot } : { id: item.id, item }));

// An entry's item as the page draws an item.
const shown = ({ id, item }) => ({ ...itemView(item, content()), id });

// What the page shows: by how much the worst result rises with each draw and up
// to what, the items that have a quality, and the choice that waits.
export function qualityView(player, stored) {
  const sideOf = sides(player);
  const racked = rackedIds(player.row);
  return {
    floorStep: percent(rules().floorStep),
    floorMost: percent(rules().floorMost),
    items: entriesOf(player, stored)
      .filter(({ item }) => itemRoll(item, content()) !== null)
      .map((entry) => offerView(entry, sideOf, racked)),
    pending: choiceView(waitingIn(player, stored), sideOf),
  };
}

// An item's next draw: its price and the worst it can give, its quality now and
// the best there is. The page has the item itself with the character's own and
// with its companions' (`companionId` and `slot` say whose it is and where);
// only one on a rack of the Zbrojownia comes along (`item`).
function offerView(entry, sideOf, racked) {
  const { id, item, companion, slot } = entry;
  return {
    id,
    ...(companion && { companionId: companion.id, slot }),
    ...(!item.equippedSlot && racked.has(id) && { item: shown(entry) }),
    ...qualityCost(item, content()),
    floor: percent(qualityFloor(item, content())),
    now: sideOf(entry, itemRoll(item, content())),
    best: sideOf(entry, 1),
  };
}

// An entry's item with its quality at `share`: that quality, its main number as
// its card writes it, and in the simplified mode the Moc it gives whoever wears
// it, for one in the bag the character, where its class can wear it. Each Moc
// is counted once as long as neither they nor the item change, as the bag's
// are (kept-counts.js).
function sides(player) {
  const { row } = player;
  const powers = new Map();
  const powerOf = (companion, item) => {
    const key = companion?.id ?? '';
    if (!powers.has(key)) {
      const [who, levels, gear] = companion ? [companion, ownerLevels(row), null] : [engineCharacter(row), null, equippedItems(player)];
      let judge = null;
      powers.set(key, { counts: keptCounts(['quality', who, levels, gear]), judge: () => (judge ??= companion ? companionPowers(who, levels, content()) : powerJudge(who, gear, content())) });
    }
    const { counts, judge } = powers.get(key);
    return once(counts, JSON.stringify(item), () => judge().of(item).item);
  };
  const wears = (item) => canUse(item.base, gearKey(row.class_id, row.evolution, content()), content()) && !content().slotsById[item.slot].locked;
  const simple = simpleOn(row);
  return ({ item, companion }, share) => {
    const at = withQuality(item, share, content());
    return { percent: percent(share), ...mainNumber(at, content()), ...(simple && (companion || wears(item)) && { power: powerOf(companion, at) }) };
  };
}

// The choice that waits, with the entry of its item, wherever that is now: in
// the bag, on the character or on a companion (choiceOfQuality knows it by its
// mark). None while the item is out of their hands, in the Skrzynia Konta or in
// the Komora Czasu; once it is back, so is its choice.
function waitingIn(player, stored) {
  const entry = stored.quality && entriesOf(player, stored).find(({ item }) => choiceOfQuality(item, stored.quality, content()));
  return entry ? { entry, choice: stored.quality } : null;
}
// Not while such a choice waits on an item (its id in the services' lists) that
// another of his works would change or send away (hermit-level.js).
export function requireQualityChosen(stored, player, id) {
  if (hermitQualityOn() && waitingIn(player, stored)?.entry.id === id) throw new ApiError(409, 'choose_first', CHOOSE_FIRST);
}
const CHOOSE_FIRST = 'Najpierw wybierz jakość z poprzedniego losowania.';
const choiceView = (waiting, sideOf) => waiting && { id: waiting.entry.id, item: shown(waiting.entry), old: sideOf(waiting.entry, waiting.choice.old), fresh: sideOf(waiting.entry, waiting.choice.fresh) };

// What is worn changes at home, as with the Osada's other services; an item in
// the bag also while the character is away.
function requireAtHand(player, { item, companion }, now) {
  if (companion) requireCompanionHome(player, companion, now);
  else requireUnworn(player, item, now);
}

// Saves `after` in place of an entry's item and the Osada `next`, paid for:
// all of it, and only while the character is as read and has that much, so two
// taps at once make and pay one draw. A companion's item lies in the Osada
// itself, and a gem ordered for it follows it (settingFollows); of the
// character's own only what a draw changes is written.
async function saveItem(db, row, { item, companion, slot }, after, next, { gold, timePoints } = { gold: 0, timePoints: 0 }) {
  const saved = JSON.stringify(companion ? companionChanged(next, companion, slot, after) : next);
  const fields = ['damage', 'armor', 'implicit', 'redrawn'].filter((field) => after[field] !== undefined);
  const itemSaved = () => [
    assertion(db, '(SELECT COUNT(*) FROM items WHERE id = ? AND character_id = ?) = 1', [item.id, row.id]),
    db
      .prepare(`UPDATE items SET data = json_set(data, ${fields.map((field) => `'$.${field}', json(?)`).join(', ')}) WHERE id = ? AND character_id = ?`)
      .bind(...fields.map((field) => JSON.stringify(after[field])), item.id, row.id),
  ];
  await atomically(db, [
    sameVersion(db, row),
    assertion(db, '(SELECT COUNT(*) FROM characters WHERE id = ? AND gold >= ? AND time_points >= ?) = 1', [row.id, gold, timePoints]),
    ...(companion ? [] : itemSaved()),
    db.prepare('UPDATE characters SET gold = gold - ?, time_points = time_points - ?, settlement = ?, version = version + 1 WHERE id = ?').bind(gold, timePoints, saved, row.id),
    ...(companion ? settingFollows(db, row, companion.id, slot, item, after, saved) : []),
  ]);
}

// What both services answer: the page's view of it all as it is now, and the
// character.
async function answer(context, session, more) {
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({ ...more, quality: qualityView(after, settlementOf(after.row)), character: characterView(after, context.now) });
}

// { service: "quality", itemId }, or { companionId, slot } for what a hired
// companion wears: the quality drawn anew for gold and Punkty Czasu. The item
// has the better of the two at once, and the player says which one stays
// (keepQuality); till then nothing else is drawn.
export async function drawQualityAnew(context, body) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'hermitage');
  const stored = settlementOf(row);
  if (waitingIn(player, stored)) throw new ApiError(409, 'choose_first', CHOOSE_FIRST);
  const entry = body.companionId !== undefined ? companionItemOf(stored, body) : { item: player.items.find((one) => String(one.id) === String(body.itemId)) };
  const { item } = entry;
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  requireAtHand(player, entry, context.now);
  const block = qualityBlock(item, { gold: row.gold, timePoints: row.time_points }, content());
  if (block) throw new ApiError(409, block.code, block.message);
  const cost = qualityCost(item, content());
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const drawn = redrawQuality(item, roll.slice(0, 12), createRng(roll), content());
  const grown = withRelation(row, stored, { [content().settlement.hermit.resident]: rules().relationGain }, context.now);
  await saveItem(context.env.DB, row, entry, drawn.item, { ...grown, quality: drawn.choice }, cost);
  return answer(context, session, cost);
}

// { service: "quality-keep", fresh }: the quality that stays, the new one or
// the one the item had. Where the item has that one already, as it mostly
// does, nothing of it changes, so this is done on an exploration too.
export async function keepQuality(context, body) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'hermitage');
  const stored = settlementOf(row);
  const waiting = waitingIn(player, stored);
  if (!waiting) throw new ApiError(404, 'no_choice', 'Nie ma jakości do wyboru.');
  if (typeof body.fresh !== 'boolean') throw new ApiError(400, 'invalid_option', 'Wybierz jedną z dwóch jakości.');
  const { entry, choice } = waiting;
  const share = body.fresh ? choice.fresh : choice.old;
  if (share !== Math.max(choice.old, choice.fresh)) requireAtHand(player, entry, context.now);
  const { quality: _, ...settled } = stored;
  await saveItem(context.env.DB, row, entry, withQuality(entry.item, share, content()), settled);
  return answer(context, session, { kept: { fresh: body.fresh } });
}
