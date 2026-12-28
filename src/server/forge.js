// The Kuźnia in the Osada (question 326 A; the engine's forge.js): Żelisław
// of the Bractwo Kowali sells the Zwój ochronny for the Kowadło, a few a
// day, and raises an item's rarity by one step, once per item, for gold
// and pieces of materials of the item's rarity, any of them added up
// (481 B). Each trade grows the relation with him and the Bractwo Kowali's
// reputation, up to his own day's limit (tradePoints), as the Garbarnia's
// trade has its own.

import {
  createRng,
  forgeDiscount,
  forgeTopRarity,
  heldOfRarity,
  itemName,
  piecesOfRarity,
  laterPeriod,
  questPeriod,
  itemLines,
  levelOffer,
  raiseLevel,
  raiseOffer,
  raiseRarity,
  rarityNeedView,
  scrollPrice,
  tradePoints,
  tradeView,
} from '../engine/index.js';
import { characterView, loadPlayer, requirePlayer, requireUnworn, settlementBoard } from './characters.js';
import { content } from './content.js';
import { perksBy } from './fresh-start.js';
import { toHex } from './encoding.js';
import { ApiError, json, readJson } from './http.js';
import { goodsAtHand, wantOfRarity } from './at-hand.js';
import { takenOff } from './market.js';
import { tradeAcorns } from './oak.js';
import { afterTrade, tradeGain } from './relations.js';
import {
  companionChanged,
  companionItemOf,
  pendingOf,
  requireCompanionHome,
  requireOpen,
  serviceItems,
  settingFollows,
  settlementOf,
  settlementView,
  wearView,
} from './settlement.js';
import { weekFor } from './weeks.js';

const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
const forge = () => content().settlement.forge;

// The Zwoje bought today, as kept in the Osada's JSON: the Zwoje ochronne,
// or with `steady` the Zwoje utrwalenia. A record of a later day (a request
// of the next day came first: laterPeriod in quests.js) leaves none to buy
// today, so no day gone is written over it (the code review, 12.11.2026).
function boughtToday(stored, now, steady = false) {
  const day = questPeriod('daily', now, content()).key;
  if (laterPeriod(stored.forge?.day, day)) return forge()[steady ? 'steadyScroll' : 'scroll'].daily;
  return stored.forge?.day === day ? (stored.forge[steady ? 'steady' : 'scrolls'] ?? 0) : 0;
}

// The Osada after a trade at the Kuźnia, as the other places answer.
function osada(after, now) {
  const stored = settlementOf(after.row);
  return settlementView(after, stored, settlementBoard(after.row, stored, now), now);
}

// What the page needs: the scroll's price and the ones left today, the
// highest rarity the relation lets him reach, the Bractwo's discount, and
// for each item, worn, worn by a hired companion (since 1.12.2026) or in
// the bag (serviceItems), what raising it takes or why it cannot be raised.
export function forgeView(player, stored, now) {
  const { row } = player;
  const relation = stored.relations?.[forge().resident] ?? 0;
  const reputation = perksBy(stored)[forge().brotherhood] ?? 0;
  const materials = JSON.parse(row.materials ?? '{}');
  const day = questPeriod('daily', now, content()).key;
  return {
    scroll: { price: scrollPrice(reputation, content()), daily: forge().scroll.daily, left: Math.max(0, forge().scroll.daily - boughtToday(stored, now)), have: row.scrolls ?? 0 },
    steadyScroll: {
      price: scrollPrice(reputation, content(), 'steadyScroll'),
      daily: forge().steadyScroll.daily,
      left: Math.max(0, forge().steadyScroll.daily - boughtToday(stored, now, true)),
      have: row.steady_scrolls ?? 0,
    },
    topName: content().raritiesById[forgeTopRarity(relation, content())].name,
    // Whether a better relation lets him go no higher.
    best: forgeTopRarity(relation, content()) === forge().topRarity.at(-1),
    discount: forgeDiscount(reputation, content()),
    // The relation and the reputation the trade gave today, of the day's limit.
    trade: tradeAcorns(row, tradeView(stored.forgeTrade, row.level, now, content(), forge().reputation)),
    items: serviceItems(player, stored).map((entry) => {
      const { item } = entry;
      const offer = raiseOffer(item, relation, reputation, content());
      // The pieces of the item's rarity the character holds in all and
      // those the raise would take, as at the Zaklinaczka (rarityNeedView).
      const need = offer.material && rarityNeedView(materials, { rarity: offer.material, count: offer.materials }, content());
      // The raise of its level to the character's, with its numbers before and after.
      const up = levelOffer(item, row.level, reputation, content());
      const pieces = up.to && rarityNeedView(materials, { rarity: up.material, count: up.materials }, content());
      const [was, will] = up.to ? [itemLines(item, content()), itemLines(raiseLevel(item, up.to, content()), content())] : [];
      return {
        id: item.id,
        name: itemName(item, content()),
        rarity: item.rarity,
        rarityName: content().raritiesById[item.rarity].name,
        ...wearView(entry),
        ...offer,
        ...(offer.next && { nextName: content().raritiesById[offer.next].name }),
        ...(offer.material && { materialName: content().raritiesById[offer.material].name }),
        ...(offer.top && { topName: content().raritiesById[offer.top].name }),
        ...(need && { have: need.have, takes: need.takes }),
        level: item.level,
        ...(up.to && {
          up: { ...up, materialName: content().raritiesById[up.material].name, have: pieces.have, takes: pieces.takes, lines: was.map((line, index) => ({ label: line.label, was: line.text, will: will[index].text })) },
        }),
      };
    }),
  };
}

// The Osada after a trade of `gold`, as at Jagna's: the relation with the
// smith grows (afterTrade in relations.js).
function grown(stored, gold, level, now, row) {
  const day = tradePoints(gold, level, stored.forgeTrade, now, content(), forge().reputation, weekFor(row, now));
  return { points: tradeGain(day), next: { ...afterTrade(row, stored, forge(), day), forgeTrade: day.trade } };
}

// POST /api/settlement/forge/scrolls { count, kind }: Zwoje ochronne, or
// with `kind` "steady" Zwoje utrwalenia, a few of each a day.
export async function buyScrolls(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'forge');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const steady = body.kind === 'steady';
  const kind = steady ? 'steadyScroll' : 'scroll';
  const left = forge()[kind].daily - boughtToday(stored, context.now, steady);
  if (!Number.isInteger(body.count) || body.count < 1) throw new ApiError(400, 'invalid_count', 'Podaj, ile zwojów kupić.');
  if (body.count > left) throw new ApiError(409, 'sold_out', left > 0 ? `Dziś kowal sprzeda jeszcze ${left}.` : 'Na dziś kowal nie ma już zwojów. Wróć jutro.');
  const reputation = perksBy(stored)[forge().brotherhood] ?? 0;
  const gold = scrollPrice(reputation, content(), kind) * body.count;
  if (row.gold < gold) throw new ApiError(409, 'no_gold', 'Brakuje złota.');
  const { points, next } = grown(stored, gold, row.level, context.now, row);
  const day = questPeriod('daily', context.now, content()).key;
  // Today's count of each kind, the other kept as it was.
  const counts = { scrolls: boughtToday(stored, context.now), steady: boughtToday(stored, context.now, true) };
  counts[steady ? 'steady' : 'scrolls'] += body.count;
  const saved = { ...next, forge: { day, ...counts } };
  const column = steady ? 'steady_scrolls' : 'scrolls';
  const result = await context.env.DB.prepare(`UPDATE characters SET gold = gold - ?, ${column} = ${column} + ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?`)
    .bind(gold, body.count, JSON.stringify(saved), row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({ bought: { count: body.count, gold, points, kind: steady ? 'steady' : 'ward' }, settlement: osada(after, context.now), character: characterView(after, context.now) });
}

// What raising `item` takes (raiseOffer, at the relation with the smith and
// the Bractwo's reputation in the Osada `stored`), with the pieces of
// materials it would take, the most plentiful first, those the character
// lacks from the Skrzynia Konta (`hand`, goodsAtHand); or why it cannot be
// raised now, in his words, as for any item.
async function raiseTerms(db, stored, found, item, now) {
  const relation = stored.relations?.[forge().resident] ?? 0;
  const reputation = perksBy(stored)[forge().brotherhood] ?? 0;
  const offer = raiseOffer(item, relation, reputation, content());
  if (offer.reason === 'raised') throw new ApiError(409, 'raised', 'Ten przedmiot kowal już raz przekuł.');
  if (offer.reason === 'top') throw new ApiError(409, 'top', 'Wyżej tej rzadkości już nie ma.');
  if (offer.reason === 'relation') throw new ApiError(409, 'relation', `Na razie kowal przekuwa przedmioty najwyżej do rzadkości „${content().raritiesById[offer.top].name}”. Lepsza relacja z nim pozwoli iść wyżej.`);
  const hand = await goodsAtHand(db, found, wantOfRarity({ rarity: offer.material, count: offer.materials }), now);
  const { row } = hand.player;
  const materials = JSON.parse(row.materials ?? '{}');
  const taken = piecesOfRarity(materials, { rarity: offer.material, count: offer.materials }, content());
  if (!taken) {
    const short = offer.materials - heldOfRarity(materials, offer.material, content());
    throw new ApiError(409, 'no_material', `Brakuje ${short} szt. materiałów tej samej rzadkości co przedmiot (${content().raritiesById[offer.material].name}).`);
  }
  if (row.gold < offer.gold) throw new ApiError(409, 'no_gold', 'Brakuje złota.');
  return { offer, taken, hand };
}

// Not while the Zaklinaczka's affixes wait for a choice on the item (its id
// in her lists): they were drawn for its rarity, so one chosen after the
// raise would come weaker than the raise makes its affixes (the code
// review, 12.11.2026).
export function requireNoChoice(stored, player, id) {
  if (pendingOf(stored, player.items)?.item.id === id) throw new ApiError(409, 'choose_first', 'Najpierw wybierz afiks z poprzedniego zaklęcia.');
}

// The raise as the page shows it: the item (by its id in the lists) and its
// rarity before and after, the gold and the points of the relation and the
// reputation it gave.
const raisedView = (id, before, after, gold, points) => ({
  itemId: id,
  name: itemName(after, content()),
  before: before.rarity,
  beforeName: content().raritiesById[before.rarity].name,
  after: after.rarity,
  afterName: content().raritiesById[after.rarity].name,
  gold,
  points,
});

// POST /api/settlement/forge/raise { itemId }: one rarity up, once per item,
// for gold and pieces of materials of the item's rarity, any of them added
// up, the most plentiful material first (piecesOfRarity in the engine). A
// worn item waits for the return from an exploration. With
// { companionId, slot } in place of the item, the one a hired companion
// wears (raiseOnCompanion).
export async function raiseAtForge(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'forge');
  const body = await readJson(context.request);
  if (body.companionId !== undefined) return raiseOnCompanion(context, session, player, body);
  const item = player.items.find((candidate) => String(candidate.id) === String(body.itemId));
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  requireUnworn(player, item, context.now);
  const stored = settlementOf(row);
  requireNoChoice(stored, player, item.id);
  const db = context.env.DB;
  const { offer, taken, hand } = await raiseTerms(db, stored, player, item, context.now);
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const raised = raiseRarity(item, createRng(roll), content());
  const { points, next } = grown(stored, offer.gold, row.level, context.now, row);
  const pay = takenOff('materials', taken);
  // As at the Zaklinaczka: the item changes only if it and the character are
  // as seen here, and the payment only if this raise was saved.
  await hand.run([
    db
      .prepare(
        `UPDATE items SET data = json_set(data, '$.rarity', ?, '$.affixes', json(?), '$.raised', json('true'), '$.lastRoll', ?)
         WHERE id = ? AND character_id = ? AND json_extract(data, '$.raised') IS NULL AND (SELECT version FROM characters WHERE id = ?) = ?`,
      )
      .bind(raised.rarity, JSON.stringify(raised.affixes), roll, item.id, row.id, row.id, row.version),
    db
      .prepare(
        `UPDATE characters SET gold = gold - ?, settlement = ?, materials = ${pay.sql}, version = version + 1
         WHERE id = ? AND version = ? AND gold >= ? AND ${pay.enough}
           AND EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)`,
      )
      .bind(offer.gold, JSON.stringify(next), ...pay.binds, row.id, row.version, offer.gold, ...pay.enoughBinds, item.id, roll),
  ], changed);
  const after = await loadPlayer(db, session.userId);
  const saved = after.items.find((candidate) => candidate.id === item.id);
  if (saved?.lastRoll !== roll || saved.rarity !== raised.rarity) throw changed();
  return json({ ...hand.told, raised: raisedView(saved.id, item, saved, offer.gold, points), settlement: osada(after, context.now), character: characterView(after, context.now) });
}

// The raise of the item a hired companion wears (gracz (poz. 213),
// 1.12.2026: „możliwość ulepszania zaklinania przedmiotów prosto z
// ekwipunku towarzyszy”), by the rules of the character's own items: once
// per item, up to the rarity the relation with the smith allows, for the
// same gold and materials, not while the Zaklinaczka's affixes wait for a
// choice on it, with the relation's and the reputation's growth. While the
// companion is away on an exploration it waits, as at the Kowadło on its
// page; one in the Kwatery is served also while the character explores.
// The item, kept in the Osada's record, and the payment are saved in one
// statement, only while the character is as read, so two taps at once make
// and pay one raise.
async function raiseOnCompanion(context, session, player, body) {
  const { row } = player;
  const stored = settlementOf(row);
  const { companion, slot, item, id } = companionItemOf(stored, body);
  requireCompanionHome(player, companion, context.now);
  requireNoChoice(stored, player, id);
  const db = context.env.DB;
  const { offer, taken, hand } = await raiseTerms(db, stored, player, item, context.now);
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const raised = { ...raiseRarity(item, createRng(roll), content()), lastRoll: roll };
  const { points, next } = grown(stored, offer.gold, row.level, context.now, row);
  const pay = takenOff('materials', taken);
  const saved = JSON.stringify(companionChanged(next, companion, slot, raised));
  const [result] = await hand.run([
    db
      .prepare(`UPDATE characters SET gold = gold - ?, settlement = ?, materials = ${pay.sql}, version = version + 1 WHERE id = ? AND version = ? AND gold >= ? AND ${pay.enough}`)
      .bind(offer.gold, saved, ...pay.binds, row.id, row.version, offer.gold, ...pay.enoughBinds),
    ...settingFollows(db, row, companion.id, slot, item, raised, saved),
  ], changed);
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({ ...hand.told, raised: raisedView(id, item, raised, offer.gold, points), settlement: osada(after, context.now), character: characterView(after, context.now) });
}
