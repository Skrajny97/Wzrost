// The Garbarnia in the Osada (the author's 325 A; the engine's tannery.js
// has the rules): Wszebor the tanner buys the character's materials (since
// #295 the universal material in each rarity; before it, the ordinary
// creatures' skins, scales, feathers, fangs...) for more than the scrapper
// and sells them, cheaper with a better relation, as Jagna does herbs in
// the Chata zielarki: the material in each rarity up to the one his
// relation with the character opens (#262). Both raise the relation with
// him and the reputation with his brotherhood, up to the day's limit.
// Materials take no place in the bag, so the trade works also during an
// exploration, as the scrapper's does. He also re-stitches pieces of the
// material one rarity up for gold, as often as it pays (the Przeszywanie
// materiału, #258, of materials since #259), which counts as trade with him
// too. At Przyjaciel, the highest standing, he sells legendary material as
// well, a few pieces a day to a character (#289; from Zaufany up to 0.7.35).

import {
  brotherhoodPerk,
  campLevels,
  materialPrice,
  materialView,
  parseStack,
  relationDiscount,
  saleGold,
  stackKey,
  stitchOffer,
  tanneryLegendaryOffer,
  tanneryLevelGrowth,
  tanneryPremium,
  tanneryStock,
  tannerTakes,
  tradePoints,
  tradeView,
  wantsOf,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { goodsAtHand } from './at-hand.js';
import { characterView, loadPlayer, requirePlayer, settlementBoard } from './characters.js';
import { content } from './content.js';
import { perksBy } from './fresh-start.js';
import { ApiError, json, readJson } from './http.js';
import { counted, foreign } from './market.js';
import { tradeAcorns, withReputation } from './oak.js';
import { requireOpen, settlementOf, settlementView } from './settlement.js';
import { weekFor } from './weeks.js';
import { sellBonusAt } from './perks.js';

// A JSON path for a key with a colon ("material:rare").
const jsonPath = (key) => `$."${key}"`;
const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
const tuning = () => content().settlement.tannery;
const rarityIndex = (id) => content().rarities.findIndex((rarity) => rarity.id === id);

// A stack of materials as the page shows it, as the Targowisko's goods: its
// name in its rarity ("Materiał rzadki", #295), the material for its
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
export function tanneryPrices(player, stored, now) {
  // The relation with Wszebor's premium, and the Bractwo Łowców's (591 C).
  const premium = tanneryPremium(stored.relations[tuning().resident] ?? 0, content()) + brotherhoodPerk('tanneryPremium', perksBy(stored), content());
  const bonus = sellBonusAt(campLevels(player.buildings, now, content()));
  return { premium, bonus, price: (key) => materialPrice(parseStack(key).rarityId, content()) * (1 + bonus) * (1 + premium) };
}

// The Przeszywanie materiału for the page (#259): each stack he trades in
// the character holds, as the Sprzedaj tab lists them, with the rarity a
// stitch gives its pieces, the stack they go to and the gold for a piece
// (stitchOffer), or `reason` "top" with no rarity above.
function stitchView(player, goods) {
  const offered = (good) => {
    const offer = stitchOffer(good.key, player.row.level, content());
    return {
      ...good,
      rarityName: content().raritiesById[good.rarity].name,
      ...offer,
      ...('next' in offer && { nextName: content().raritiesById[offer.next].name }),
    };
  };
  const keys = content().materials.flatMap((material) => content().rarities.map((rarity) => stackKey(material.id, rarity.id)));
  return {
    goods: goods.map(offered),
    // The other rarities, for the page to show those the Skrzynia Konta holds
    // (chest-goods.js), as they count as at hand (at-hand.js).
    others: keys.filter((key) => tannerTakes(key, content()) && !goods.some((good) => good.key === key)).map((key) => offered(goodView(key, 0))),
  };
}

// The Garbarnia for the page: each stack of materials he takes the
// character holds, with Wszebor's price of a piece and the scrapper's
// beside it, his premium, the trade's reputation today out of the day's
// limit, `shop`: the materials he sells at the relation with him (#262; the
// universal material in each rarity since #295), each with its price at the
// character's level, the relation's discount and how much slower his
// prices rise with the level (#261), and the standing that sells a rarer
// rarity (with it), his legendary material (#289: the pieces a day and
// those the character still buys today, or the standing that sells them),
// and `stitch`: the character's stacks he re-stitches (stitchView).
export function tanneryView(player, stored, now) {
  const { resident, reputation } = tuning();
  const points = stored.relations[resident] ?? 0;
  const { premium, bonus, price } = tanneryPrices(player, stored, now);
  const materials = JSON.parse(player.row.materials ?? '{}');
  const { goods: offered, next, legendary } = tanneryStock(points, player.row.level, content());
  const goods = Object.entries(materials)
    .filter(([key, count]) => count > 0 && tannerTakes(key, content()))
    .map(([key, count]) => goodView(key, count, bonus))
    .sort((a, b) => rarityIndex(a.rarity) - rarityIndex(b.rarity) || a.name.localeCompare(b.name, 'pl'));
  return {
    premium,
    // At his best price already: no "more with a better relation".
    best: premium >= Math.max(...tuning().premium),
    goods: goods.map((good) => ({ ...good, price: price(good.key) })),
    trade: tradeAcorns(player.row, tradeView(stored.tanneryTrade, player.row.level, now, content(), reputation)),
    shop: {
      goods: offered.map(({ key, price: cost }) => ({ ...goodView(key, 1), price: cost })),
      next: next && { standing: next.standing, rarity: next.rarity },
      legendary: {
        goods: legendary.goods.map(({ key, price: cost }) => ({ ...goodView(key, 1), price: cost })),
        pieces: legendary.pieces,
        left: tanneryLegendaryOffer(stored.tanneryLegendary, points, now, content()).left,
        from: legendary.from,
      },
      discount: relationDiscount(points, content()),
      // How much slower than a stranger's his prices rise with the level (#261).
      slower: 1 - tanneryLevelGrowth(points, content()),
    },
    stitch: stitchView(player, goods),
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
  return { points, stored: { ...withReputation(row, stored, { [brotherhood]: gained }), relations: add(stored.relations, resident), tanneryTrade: trade } };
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
// stack of the material, the rarer for more.
export async function sellToTanner(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row);
  const body = await readJson(context.request);
  if (!tannerTakes(body.key, content())) throw new ApiError(400, 'invalid_goods', 'Wszebor kupuje tylko materiały.');
  const held = JSON.parse(row.materials ?? '{}')[body.key] ?? 0;
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu.');
  const stored = settlementOf(row);
  const gold = saleGold(tanneryPrices(player, stored, context.now).price(body.key), body.count);
  const next = traded(row, stored, gold, context.now);
  const key = jsonPath(body.key);
  const db = context.env.DB;
  // The gold of the sale, counted among the character's feats,
  // first, under the sale's own condition, so it counts only with it.
  const sale = featGains(db, row.id, { sales: gold }, { sql: 'version = ? AND COALESCE(json_extract(materials, ?), 0) >= ?', binds: [row.version, key, body.count] });
  const saved = await db.batch([
    ...sale,
    db
      .prepare(
        `UPDATE characters SET gold = gold + ?, settlement = ?,
           materials = CASE WHEN json_extract(materials, ?) > ? THEN json_set(materials, ?, json_extract(materials, ?) - ?) ELSE json_remove(materials, ?) END,
           version = version + 1
         WHERE id = ? AND version = ? AND COALESCE(json_extract(materials, ?), 0) >= ?`,
      )
      .bind(gold, JSON.stringify(next.stored), key, body.count, key, key, body.count, key, row.id, row.version, key, body.count),
  ]);
  if (saved.at(-1).meta.changes !== 1) throw changed();
  return answer(context, session, next.stored, { sold: { name: goodView(body.key, body.count).name, count: body.count, gold, points: next.points } });
}

// POST /api/settlement/tannery/buy { key, count }: Wszebor sells a material
// of his goods at the relation with him (#262), as many pieces as the gold
// pays for, straight to the character's materials, as bought goods the
// Encyklopedia leaves out; of his legendary material (#289) no more pieces
// than are left of the day's (tanneryLegendaryOffer), counted in the Osada.
export async function buyFromTanner(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row);
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const points = stored.relations[tuning().resident] ?? 0;
  const stock = tanneryStock(points, row.level, content());
  const legendary = stock.legendary.goods.find((one) => one.key === body.key);
  const good = stock.goods.find((one) => one.key === body.key) ?? legendary;
  // Not his at the relation with him (or a stack of before #295).
  if (!good) throw new ApiError(404, 'no_goods', 'Tego materiału Wszebor jeszcze Ci nie sprzeda.');
  if (!Number.isInteger(body.count) || body.count < 1) throw new ApiError(400, 'invalid_count', 'Podaj, ile sztuk kupić.');
  const offer = legendary && tanneryLegendaryOffer(stored.tanneryLegendary, points, context.now, content());
  if (offer && offer.left < 1) throw new ApiError(409, 'daily_limit', 'Na dziś to już wszystkie legendarne materiały od Wszebora. Wróć jutro.');
  if (offer && body.count > offer.left) throw new ApiError(409, 'daily_limit', 'Tyle legendarnych materiałów Wszebor dziś już nie sprzeda.');
  const gold = good.price * body.count;
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const done = traded(row, stored, gold, context.now);
  // The day's legendary pieces bought, kept in the Osada (settlementOf).
  const next = offer ? { ...done, stored: { ...done.stored, tanneryLegendary: offer.after(body.count) } } : done;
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

// POST /api/settlement/tannery/stitch { key, count }: the Przeszywanie
// materiału (#258; of materials, not items, since #259: the author,
// 11.12.2026: „Wszebor miał przeszywac tylko materiały”): `count` pieces of
// a stack he trades in go one rarity up, as many times as the gold pays
// for, the dearer the further above common (stitchOffer in the
// engine). They come as bought goods the Encyklopedia leaves out, as his
// own goods do, and the gold grows the relation with Wszebor and the
// Bractwo Łowców's reputation as his other trade (traded). Materials take
// no place in the bag, so it works also during an exploration.
export async function stitchAtTanner(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row);
  const body = await readJson(context.request);
  if (!tannerTakes(body.key, content())) throw new ApiError(400, 'invalid_goods', 'Wszebor przeszywa tylko materiały.');
  // The Skrzynia Konta's pieces too (at-hand.js).
  const db = context.env.DB;
  const hand = await goodsAtHand(db, player, wantsOf('material', { [body.key]: body.count }), context.now);
  const held = JSON.parse(hand.player.row.materials ?? '{}')[body.key] ?? 0;
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu.');
  const offer = stitchOffer(body.key, row.level, content());
  if (!('gold' in offer)) throw new ApiError(409, 'top', 'Wyżej tej rzadkości już nie ma.');
  const gold = offer.gold * body.count;
  if (row.gold < gold) throw new ApiError(409, 'no_gold', 'Brakuje złota.');
  const stored = settlementOf(row);
  const next = traded(row, stored, gold, context.now);
  // The pieces leave their stack and join the one a rarity up, a stack
  // left at 0 gone, only while the character is as read and still holds
  // them, so two taps at once make and pay one stitch.
  const moved = counted('characters.materials', { [body.key]: -body.count, [offer.target]: body.count });
  const others = foreign({ material: { [offer.target]: body.count } });
  const stitch = db.prepare(
    `UPDATE characters SET gold = gold - ?,
       materials = (SELECT COALESCE(json_group_object(key, value), '{}') FROM json_each(${moved.sql}) WHERE value > 0),
       foreign_stacks = ${others.sql}, settlement = ?, version = version + 1
     WHERE id = ? AND version = ? AND gold >= ? AND COALESCE(json_extract(materials, ?), 0) >= ?`,
  )
    .bind(gold, ...moved.binds, ...others.binds, JSON.stringify(next.stored), row.id, row.version, gold, jsonPath(body.key), body.count);
  const [result] = await hand.run([stitch], changed);
  if (result.meta.changes !== 1) throw changed();
  const before = parseStack(body.key).rarityId;
  return answer(context, session, next.stored, {
    ...hand.told,
    stitched: {
      key: offer.target,
      name: goodView(offer.target, body.count).name,
      before,
      beforeName: content().raritiesById[before].name,
      after: offer.next,
      afterName: content().raritiesById[offer.next].name,
      count: body.count,
      gold,
      points: next.points,
    },
  });
}
