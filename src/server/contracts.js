// Kontrakty Kupców of the Bractwa module (#366; DECISIONS.md, „Moduł
// Bractw: plan przyjęty do budowy”, 13; merchant-contracts.js in the
// engine): what the Kompania Kupców gives a character from its standing
// there on, for ever and in any amount. Only where BROTHERHOODS is on
// (features.js); elsewhere these addresses are not there, and the
// Kontrakt karawanowy adds nothing to the gold of explorations
// (explorationGoldOf in perks.js). The trades of the contracts bring no
// reputation, no relation with a resident and count in no trial of the
// masters (`sales`): a contract is what a standing gives, not a way to
// one. Their page waits for its mock-ups.

import {
  ORDER_KINDS,
  brotherhoodStandingOf,
  brotherhoodStandings,
  buyoutPrice,
  campLevels,
  canonicalStack,
  contractOpen,
  contractsOf,
  exchangeParts,
  materialPrice,
  orderPrice,
  parseStack,
  saleGold,
  stackKey,
  standingName,
} from '../engine/index.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { counted, foreign, goodsView, knownGood, marketAverages, settleMarket, takenOff } from './market.js';
import { sellBonusWith } from './perks.js';
import { requireOpen, settlementOf } from './settlement.js';
import { tanneryPrices } from './tannery.js';

// The Kompania's brotherhood, whose standing opens the contracts.
const MERCHANTS = 'merchants';
// The columns of the goods the contracts trade.
const COLUMNS = { herb: 'herbs', material: 'materials', part: 'parts', mineral: 'minerals' };
// The most pieces one order of the Kontrakt na zamówienie brings.
const MOST = 9999;

const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
const unknown = () => new ApiError(400, 'invalid_goods', 'Kompania nie handluje tym towarem.');
const reputationOf = (stored) => stored.reputation ?? {};
const female = (row) => row.appearance === 'female';

function requireContracts(row) {
  if (!brotherhoodsOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(row);
}

// The contract `id` held, or an error naming the standing in the Kompania
// that opens it.
function requireContract(row, stored, id) {
  if (contractOpen(reputationOf(stored), id, content())) return;
  const contract = contractsOf(content()).find((one) => one.id === id);
  const standing = brotherhoodStandings(content())[contract.standing];
  throw new ApiError(403, 'contract_locked', `Ten kontrakt otworzysz na stopniu „${standingName(standing, female(row))}” w Kompanii Kupców.`);
}

// What the Garbarnia or the Skup złomu pays the character for a piece, the
// more of the two: for a material Wszebor's price (tanneryPrices: the
// scrapper's with the camp's Skup and the Bursztynowa pieczęć, and his
// premium on top), for a part the scrapper's for a material of its
// rarity, as the Stół rozbiórki makes parts of materials.
function basePrices(player, stored, now) {
  const bonus = sellBonusWith(player.row, campLevels(player.buildings, now, content()));
  const tanner = tanneryPrices(player, stored, now).price;
  const scrap = (rarityId) => materialPrice(rarityId, content()) * (1 + bonus);
  return ({ kind, key }) => (kind === 'material' ? Math.max(tanner(key), scrap(parseStack(key).rarityId)) : scrap(content().partsById[key].rarity));
}

// The character's goods the Kontrakt skupu takes: its materials and parts.
function heldGoods(row) {
  const held = (kind) =>
    Object.entries(JSON.parse(row[COLUMNS[kind]] ?? '{}'))
      .filter(([key, count]) => count > 0 && knownGood(kind, key))
      .map(([key, count]) => ({ kind, key, count }));
  return [...held('material'), ...held('part')];
}

// The goods the Kontrakt na zamówienie brings: those of its kinds someone
// sold on the Targowisko in its last days (marketAverages), a material of
// a key from before #295 as the universal one's (canonicalStack), each with
// the average price of a piece there and the Kompania's (orderPrice).
function orderGoods(averages) {
  const sold = new Map();
  for (const [id, { gold, pieces }] of Object.entries(averages.prices)) {
    const at = id.indexOf(':');
    const kind = id.slice(0, at);
    const key = kind === 'material' ? canonicalStack(id.slice(at + 1), content()) : id.slice(at + 1);
    if (!ORDER_KINDS.includes(kind) || !knownGood(kind, key)) continue;
    const before = sold.get(`${kind}:${key}`) ?? { kind, key, gold: 0, pieces: 0 };
    sold.set(`${kind}:${key}`, { ...before, gold: before.gold + gold, pieces: before.pieces + pieces });
  }
  return [...sold.values()]
    .map(({ kind, key, gold, pieces }) => {
      const average = gold / pieces;
      return { ...goodsView(kind, key, 1), average: Math.round(average * 100) / 100, price: orderPrice({ kind, key }, average, content()) };
    })
    .sort((a, b) => ORDER_KINDS.indexOf(a.kind) - ORDER_KINDS.indexOf(b.kind) || a.name.localeCompare(b.name, 'pl'));
}

// The contracts for the page: the standing in the Kompania, each contract
// with the standing that opens it and whether the character holds it, and
// the goods of those it holds: what the Kompania pays for each of its
// materials and parts beside what the Garbarnia or the Skup złomu does
// (`buyout`), what it brings and for how much (`order`, with the days of
// the Targowisko it looks at) and the parts it takes for a material of
// their rarity (`exchange`: `perMaterial` parts for one, the most materials
// a stack makes).
export function contractsView(player, stored, averages, now) {
  const { row } = player;
  const standings = brotherhoodStandings(content());
  const named = (index) => ({ index, name: standingName(standings[index], female(row)) });
  const points = reputationOf(stored)[MERCHANTS] ?? 0;
  const open = (id) => contractOpen(reputationOf(stored), id, content());
  const base = basePrices(player, stored, now);
  const held = heldGoods(row);
  const perMaterial = exchangeParts(1, content());
  return {
    brotherhood: { points, standing: named(brotherhoodStandingOf(points, content()).index) },
    contracts: contractsOf(content()).map((one) => ({ id: one.id, name: one.name, short: one.short ?? one.name, text: one.text, standing: named(one.standing), open: open(one.id) })),
    buyout: open('buyout') ? held.map((good) => ({ ...goodsView(good.kind, good.key, good.count), base: base(good), price: buyoutPrice(good, base(good), content()) })) : [],
    order: open('order') ? { days: averages.days, goods: orderGoods(averages) } : null,
    exchange: open('exchange')
      ? {
          perMaterial,
          goods: held
            .filter((good) => good.kind === 'part')
            .map((good) => {
              const view = goodsView('part', good.key, good.count);
              return { ...view, most: Math.floor(good.count / perMaterial), material: goodsView('material', stackKey(content().materials[0].id, view.rarity), 1) };
            }),
        }
      : null,
  };
}

// The Targowisko's averages as its own page has them, its offers that
// ended settled first (settleMarket).
async function averagesNow(db, now) {
  await settleMarket(db, now);
  return marketAverages(db, now);
}

// What every contract answers with: the contracts and the character after
// it.
async function answer(context, session, result) {
  const db = context.env.DB;
  const after = await loadPlayer(db, session.userId);
  return json({ ...result, contracts: contractsView(after, settlementOf(after.row), await averagesNow(db, context.now), context.now), character: characterView(after, context.now) });
}

// GET /api/brotherhoods/contracts
export async function getContracts(context) {
  const { player } = await requirePlayer(context);
  requireContracts(player.row);
  const averages = await averagesNow(context.env.DB, context.now);
  return json({ contracts: contractsView(player, settlementOf(player.row), averages, context.now), character: characterView(player, context.now) });
}

// POST /api/brotherhoods/contracts/sell { kind, key, count }: the Kontrakt
// skupu, the Kompania buys pieces of a stack of materials or parts for
// its price (buyoutPrice), also during an exploration, as the scrapper does.
export async function sellByContract(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireContracts(row);
  const stored = settlementOf(row);
  requireContract(row, stored, 'buyout');
  const body = await readJson(context.request);
  if (!(body.kind === 'material' || body.kind === 'part') || typeof body.key !== 'string' || !knownGood(body.kind, body.key)) throw unknown();
  const column = COLUMNS[body.kind];
  const held = JSON.parse(row[column] ?? '{}')[body.key] ?? 0;
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu.');
  const good = { kind: body.kind, key: body.key };
  const gold = saleGold(buyoutPrice(good, basePrices(player, stored, context.now)(good), content()), body.count);
  const pay = takenOff(column, { [body.key]: body.count });
  const result = await context.env.DB.prepare(`UPDATE characters SET gold = gold + ?, ${column} = ${pay.sql}, version = version + 1 WHERE id = ? AND version = ? AND ${pay.enough}`)
    .bind(gold, ...pay.binds, row.id, row.version, ...pay.enoughBinds)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return answer(context, session, { sold: { name: goodsView(body.kind, body.key, body.count).name, count: body.count, gold } });
}

// POST /api/brotherhoods/contracts/order { kind, key, count }: the
// Kontrakt na zamówienie, the Kompania brings pieces of a herb, a
// material, a part or a mineral sold on the Targowisko in its last days for
// its price (orderPrice), as bought goods the Encyklopedia leaves out.
export async function orderByContract(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireContracts(row);
  const stored = settlementOf(row);
  requireContract(row, stored, 'order');
  const body = await readJson(context.request);
  if (!ORDER_KINDS.includes(body.kind) || typeof body.key !== 'string' || !knownGood(body.kind, body.key)) throw unknown();
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > MOST) throw new ApiError(400, 'invalid_count', `Wybierz od 1 do ${MOST} szt.`);
  const db = context.env.DB;
  const averages = await averagesNow(db, context.now);
  const good = orderGoods(averages).find((one) => one.kind === body.kind && one.key === body.key);
  if (!good) throw new ApiError(404, 'no_average', `Nikt nie sprzedał tego na Targowisku w ostatnich ${averages.days} dniach.`);
  const gold = good.price * body.count;
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const column = COLUMNS[body.kind];
  const add = counted(column, { [body.key]: body.count });
  const others = foreign({ [body.kind]: { [body.key]: body.count } });
  const result = await db
    .prepare(`UPDATE characters SET gold = gold - ?, ${column} = ${add.sql}, foreign_stacks = ${others.sql}, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?`)
    .bind(gold, ...add.binds, ...others.binds, row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return answer(context, session, { bought: { name: goodsView(body.kind, body.key, body.count).name, count: body.count, gold } });
}

// POST /api/brotherhoods/contracts/exchange { key, count }: the Kontrakt
// wymienny, `count` pieces of the universal material for parts of a stack,
// `perMaterial` (exchangeParts) for each, of the parts' rarity; got in a
// trade, as the Encyklopedia counts it.
export async function exchangeByContract(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireContracts(row);
  const stored = settlementOf(row);
  requireContract(row, stored, 'exchange');
  const body = await readJson(context.request);
  if (typeof body.key !== 'string' || !knownGood('part', body.key)) throw unknown();
  const held = JSON.parse(row.parts ?? '{}')[body.key] ?? 0;
  const parts = Number.isInteger(body.count) && body.count >= 1 ? exchangeParts(body.count, content()) : 0;
  if (parts === 0 || parts > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu części.');
  const stack = stackKey(content().materials[0].id, content().partsById[body.key].rarity);
  const pay = takenOff('parts', { [body.key]: parts });
  const add = counted('materials', { [stack]: body.count });
  const others = foreign({ material: { [stack]: body.count } });
  const result = await context.env.DB.prepare(
    `UPDATE characters SET parts = ${pay.sql}, materials = ${add.sql}, foreign_stacks = ${others.sql}, version = version + 1 WHERE id = ? AND version = ? AND ${pay.enough}`,
  )
    .bind(...pay.binds, ...add.binds, ...others.binds, row.id, row.version, ...pay.enoughBinds)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return answer(context, session, { exchanged: { parts, part: goodsView('part', body.key, parts).name, count: body.count, material: goodsView('material', stack, body.count).name } });
}
