// The Garbarnia in the Osada (the author's 325 A; the engine's tannery.js
// has the rules): Wszebor the tanner buys the character's materials of
// ordinary creatures (skins, scales, feathers, fangs...) for more than the
// scrapper and sells them, more of them and cheaper with a better relation,
// as Jagna does herbs in the Chata zielarki. Both raise the relation with
// him and the reputation with his brotherhood, up to the day's limit.
// Materials take no place in the bag, so the trade works also during an
// exploration, as the scrapper's does. He also re-stitches an item one
// rarity up for gold, as often as it pays (the Przeszywanie materiału,
// #258), which counts as trade with him too.

import {
  brotherhoodPerk,
  campBonus,
  campLevels,
  createRng,
  itemName,
  materialPrice,
  materialView,
  parseStack,
  relationDiscount,
  saleGold,
  stitchOffer,
  stitchRarity,
  tanneryPremium,
  tanneryStock,
  tannerTakes,
  tradePoints,
  tradeView,
} from '../engine/index.js';
import { characterView, loadPlayer, requirePlayer, requireUnworn, settlementBoard } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { requireNoChoice } from './forge.js';
import { ApiError, json, readJson } from './http.js';
import { counted, foreign } from './market.js';
import {
  companionChanged,
  companionItemOf,
  requireCompanionHome,
  requireOpen,
  serviceItems,
  settingFollows,
  settlementOf,
  settlementView,
  wearView,
} from './settlement.js';
import { weekFor } from './weeks.js';

// A JSON path for a key with a hyphen and a colon ("wolf-pelt:rare").
const jsonPath = (key) => `$."${key}"`;
const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
const tuning = () => content().settlement.tannery;
const rarityIndex = (id) => content().rarities.findIndex((rarity) => rarity.id === id);

// A stack of materials as the page shows it, as the Targowisko's goods: its
// name, with the rarity when above its species', the material for its
// picture, its description and what the scrapper pays for a piece
// (`scrap`), with the camp's Skup bonus when given.
function goodView(key, count, bonus = 0) {
  const material = materialView(key, count, content());
  return {
    kind: 'material',
    key,
    count,
    name: material.label.charAt(0).toUpperCase() + material.label.slice(1),
    rarity: material.rarity,
    material,
    description: content().materialsById[material.materialId].description,
    scrap: materialPrice(material.rarity, content()) * (1 + bonus),
  };
}

// What Wszebor pays for a piece of a stack now: the scrapper's price with
// the camp's Skup bonus, and his premium on top.
function tanneryPrices(player, stored, now) {
  // The relation with Wszebor's premium, and the Bractwo Łowców's (591 C).
  const premium = tanneryPremium(stored.relations[tuning().resident] ?? 0, content()) + brotherhoodPerk('tanneryPremium', stored.reputation, content());
  const bonus = campBonus(campLevels(player.buildings, now, content()), 'sellPrice', content());
  return { premium, bonus, price: (key) => materialPrice(parseStack(key).rarityId, content()) * (1 + bonus) * (1 + premium) };
}

// The Przeszywanie materiału for the page: each item the Kuźnia serves too
// (serviceItems: worn, worn by a hired companion, or in the bag), with the
// rarity a re-stitch gives it, the gold and the re-stitches it already had
// (stitchOffer), or `reason` "top" with no rarity above.
function stitchView(player, stored) {
  return {
    items: serviceItems(player, stored).map((entry) => {
      const { item } = entry;
      const offer = stitchOffer(item, content());
      return {
        id: item.id,
        name: itemName(item, content()),
        rarity: item.rarity,
        rarityName: content().raritiesById[item.rarity].name,
        ...wearView(entry),
        ...offer,
        ...('next' in offer && { nextName: content().raritiesById[offer.next].name }),
      };
    }),
  };
}

// The Garbarnia for the page: each stack of materials he takes the
// character holds, with Wszebor's price of a piece and the scrapper's
// beside it, his premium, the trade's reputation today out of the day's
// limit, `shop`: the materials he sells at the relation with him, each
// with its price, and the standing that brings more (how many), and
// `stitch`: the items he re-stitches (stitchView).
export function tanneryView(player, stored, now) {
  const { resident, reputation } = tuning();
  const points = stored.relations[resident] ?? 0;
  const { premium, bonus, price } = tanneryPrices(player, stored, now);
  const materials = JSON.parse(player.row.materials ?? '{}');
  const { goods: offered, next } = tanneryStock(points, content());
  return {
    premium,
    // At his best price already: no "more with a better relation".
    best: premium >= Math.max(...tuning().premium),
    goods: Object.entries(materials)
      .filter(([key, count]) => count > 0 && tannerTakes(key, content()))
      .map(([key, count]) => ({ ...goodView(key, count, bonus), price: price(key) }))
      .sort((a, b) => rarityIndex(a.rarity) - rarityIndex(b.rarity) || a.name.localeCompare(b.name, 'pl')),
    trade: tradeView(stored.tanneryTrade, player.row.level, now, content(), reputation),
    shop: {
      goods: offered.map(({ key, price: cost }) => ({ ...goodView(key, 1), price: cost })),
      next: next && { standing: next.standing, count: next.goods.length },
      discount: relationDiscount(points, content()),
    },
    stitch: stitchView(player, stored),
  };
}

// The trade's points (as Jagna's, 120 A): the relation with Wszebor and the
// reputation with his brotherhood grow alike, a point for so much gold a
// level, up to the day's limit, kept apart from Jagna's.
function traded(row, stored, gold, now) {
  const { resident, brotherhood, reputation } = tuning();
  // The brotherhood's reputation with the week's share (weeks.js).
  const { points, reputation: gained, trade } = tradePoints(gold, row.level, stored.tanneryTrade, now, content(), reputation, weekFor(row, now));
  const add = (counts, id, gain = points) => ({ ...counts, [id]: (counts[id] ?? 0) + gain });
  return { points, stored: { ...stored, relations: add(stored.relations, resident), reputation: add(stored.reputation, brotherhood, gained), tanneryTrade: trade } };
}

// What every trade answers with: the Osada and the character after it.
async function answer(context, session, next, result) {
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    ...result,
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// POST /api/settlement/tannery { key, count }: Wszebor buys pieces of a
// stack of an ordinary creature's material, the rarer for more.
export async function sellToTanner(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row);
  const body = await readJson(context.request);
  if (!tannerTakes(body.key, content())) throw new ApiError(400, 'invalid_goods', 'Wszebor kupuje materiały ze stworów, ale nie trofea elit i czempionów.');
  const held = JSON.parse(row.materials ?? '{}')[body.key] ?? 0;
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu.');
  const stored = settlementOf(row);
  const gold = saleGold(tanneryPrices(player, stored, context.now).price(body.key), body.count);
  const next = traded(row, stored, gold, context.now);
  const key = jsonPath(body.key);
  const result = await context.env.DB.prepare(
    `UPDATE characters SET gold = gold + ?, settlement = ?,
       materials = CASE WHEN json_extract(materials, ?) > ? THEN json_set(materials, ?, json_extract(materials, ?) - ?) ELSE json_remove(materials, ?) END,
       version = version + 1
     WHERE id = ? AND version = ? AND COALESCE(json_extract(materials, ?), 0) >= ?`,
  )
    .bind(gold, JSON.stringify(next.stored), key, body.count, key, key, body.count, key, row.id, row.version, key, body.count)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return answer(context, session, next.stored, { sold: { name: goodView(body.key, body.count).name, count: body.count, gold, points: next.points } });
}

// POST /api/settlement/tannery/buy { key, count }: Wszebor sells a material
// he has at the relation with him, as many pieces as the gold pays for, straight
// to the character's materials, as bought goods the Encyklopedia leaves out.
export async function buyFromTanner(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row);
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const good = tanneryStock(stored.relations[tuning().resident] ?? 0, content()).goods.find((one) => one.key === body.key);
  if (!good) throw new ApiError(404, 'no_goods', 'Wszebor nie sprzedaje Ci jeszcze tego materiału.');
  if (!Number.isInteger(body.count) || body.count < 1) throw new ApiError(400, 'invalid_count', 'Podaj, ile sztuk kupić.');
  const gold = good.price * body.count;
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const next = traded(row, stored, gold, context.now);
  const materials = counted('materials', { [good.key]: body.count });
  const others = foreign({ material: { [good.key]: body.count } });
  const result = await context.env.DB.prepare(
    `UPDATE characters SET gold = gold - ?, materials = ${materials.sql}, foreign_stacks = ${others.sql}, settlement = ?, version = version + 1
     WHERE id = ? AND version = ? AND gold >= ?`,
  )
    .bind(gold, ...materials.binds, ...others.binds, JSON.stringify(next.stored), row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return answer(context, session, next.stored, { bought: { name: goodView(good.key, body.count).name, count: body.count, gold, points: next.points } });
}

// The Osada after a re-stitch, as the Kuźnia answers.
function osada(after, now) {
  const stored = settlementOf(after.row);
  return settlementView(after, stored, settlementBoard(after.row, stored, now), now);
}

// What re-stitching `item` takes (stitchOffer), or why it cannot be done.
function stitchTerms(row, item) {
  const offer = stitchOffer(item, content());
  if (!('gold' in offer)) throw new ApiError(409, 'top', 'Wyżej tej rzadkości już nie ma.');
  if (row.gold < offer.gold) throw new ApiError(409, 'no_gold', 'Brakuje złota.');
  return offer;
}

// The re-stitch as the page shows it: the item (by its id in the lists), its
// rarity before and after, the gold, the points of the relation and the
// reputation it gave, and the re-stitches the item has had now.
const stitchedView = (id, before, after, gold, points) => ({
  itemId: id,
  name: itemName(after, content()),
  before: before.rarity,
  beforeName: content().raritiesById[before.rarity].name,
  after: after.rarity,
  afterName: content().raritiesById[after.rarity].name,
  gold,
  points,
  stitches: after.stitches,
});

// POST /api/settlement/tannery/stitch { itemId }: the Przeszywanie
// materiału (#258), one rarity up as at the Kuźnia, as many times as the
// gold pays for, the dearer for each re-stitch the item had (stitchOffer in
// the engine); the gold grows the relation with Wszebor and the Bractwo
// Łowców's reputation as his other trade (traded). A worn item waits for the
// return from an exploration, and none is re-stitched while the
// Zaklinaczka's affixes wait for a choice on it, as at the Kuźnia. With
// { companionId, slot } in place of the item, the one a hired companion
// wears (stitchOnCompanion).
export async function stitchAtTanner(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row);
  const body = await readJson(context.request);
  if (body.companionId !== undefined) return stitchOnCompanion(context, session, player, body);
  const item = player.items.find((candidate) => String(candidate.id) === String(body.itemId));
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  requireUnworn(player, item, context.now);
  const stored = settlementOf(row);
  requireNoChoice(stored, player, item.id);
  const offer = stitchTerms(row, item);
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const stitched = stitchRarity(item, createRng(roll), content());
  const next = traded(row, stored, offer.gold, context.now);
  const db = context.env.DB;
  // As at the Kuźnia: the item changes only if it and the character are as
  // seen here, and the gold goes only if this re-stitch was saved.
  await db.batch([
    db
      .prepare(
        `UPDATE items SET data = json_set(data, '$.rarity', ?, '$.affixes', json(?), '$.stitches', ?, '$.lastRoll', ?)
         WHERE id = ? AND character_id = ? AND COALESCE(json_extract(data, '$.stitches'), 0) = ? AND (SELECT version FROM characters WHERE id = ?) = ?`,
      )
      .bind(stitched.rarity, JSON.stringify(stitched.affixes), stitched.stitches, roll, item.id, row.id, offer.stitches, row.id, row.version),
    db
      .prepare(
        `UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1
         WHERE id = ? AND version = ? AND gold >= ? AND EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)`,
      )
      .bind(offer.gold, JSON.stringify(next.stored), row.id, row.version, offer.gold, item.id, roll),
  ]);
  const after = await loadPlayer(db, session.userId);
  const saved = after.items.find((candidate) => candidate.id === item.id);
  if (saved?.lastRoll !== roll || saved.rarity !== stitched.rarity) throw changed();
  return json({ stitched: stitchedView(saved.id, item, saved, offer.gold, next.points), settlement: osada(after, context.now), character: characterView(after, context.now) });
}

// The re-stitch of the item a hired companion wears, by the rules of the
// character's own items, as the Kuźnia raises it (raiseOnCompanion): while
// the companion is away on an exploration it waits; the item, kept in the
// Osada's record, and the gold are saved in one statement, only while the
// character is as read, so two taps at once make and pay one re-stitch.
async function stitchOnCompanion(context, session, player, body) {
  const { row } = player;
  const stored = settlementOf(row);
  const { companion, slot, item, id } = companionItemOf(stored, body);
  requireCompanionHome(player, companion, context.now);
  requireNoChoice(stored, player, id);
  const offer = stitchTerms(row, item);
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const stitched = { ...stitchRarity(item, createRng(roll), content()), lastRoll: roll };
  const next = traded(row, stored, offer.gold, context.now);
  const saved = JSON.stringify(companionChanged(next.stored, companion, slot, stitched));
  const db = context.env.DB;
  const [result] = await db.batch([
    db
      .prepare(`UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?`)
      .bind(offer.gold, saved, row.id, row.version, offer.gold),
    ...settingFollows(db, row, companion.id, slot, item, stitched, saved),
  ]);
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({ stitched: stitchedView(id, item, stitched, offer.gold, next.points), settlement: osada(after, context.now), character: characterView(after, context.now) });
}
