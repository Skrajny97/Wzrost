// The prices of the packs of Punkty Systemu at Apple (app-store-card.mjs).
// Apple has its own list of prices in every country, and works the others out
// from the one of the base country, keeping them level with the rates. A plan
// of app-store-card.json says what is set by hand:
//
//   "6.00"                                  that price in Poland, the base
//   { "base": "DEU", "fixed": { "DEU": "1.49", "POL": "6.00" } }
//                                           each of `fixed` by hand, the rest
//                                           worked out from the base
//   { "base": "POL", "fixed": { "POL": "6.00" }, "halfOf": "ps_500" }
//                                           besides `fixed`, by hand wherever
//                                           Apple's own price is not the one
//                                           nearest to half of that pack's
//
// `prices` is what is written: a plan by a pack's number, or `level` for all
// of them (app-store-level.mjs); without either, the game's own price in
// Poland. `propose` is only worked out and shown by `look`. A price that
// stands at Apple gives way only to one named in `prices`, and only while the
// pack is not on sale and not being looked at: later Apple may tell the
// players of a change. Otherwise another one is only told of.

import payments from '../data/payments.json' with { type: 'json' };
import card from './app-store-card.json' with { type: 'json' };
import { Stopped, all, at, fields, link, maybe, number, settled } from './app-store.mjs';

// Where the log shows what a price comes to.
const SHOWN = ['POL', 'DEU', 'USA', 'GBR', 'CZE', 'SWE', 'NOR', 'CHE', 'UKR', 'CAN', 'AUS', 'BRA', 'TUR'];
// Prices of one more step than this apart are worth telling of.
const APART = 0.1;

const letters = (value) => number(value, /^[A-Z]{3}$/);
export const cents = (price) => Math.round(Number(price) * 100);
const amount = (value, currency) => `${Number.isFinite(value) ? (value % 100 === 0 && currency !== 'PLN' ? String(value / 100) : (value / 100).toFixed(2).replace('.', ',')) : '?'} ${currency === 'PLN' ? 'zł' : letters(currency)}`;
const share = (part) => `${Math.round(part * 100)}%`;
const list = (some) => (some.length <= 12 ? some.map(letters).join(', ') : `${some.slice(0, 12).map(letters).join(', ')} i jeszcze ${some.length - 12}`);

const planOf = (told, pack) => {
  if (told && typeof told === 'object') return { base: told.base, fixed: new Map(Object.entries(told.fixed).map(([where, price]) => [where, cents(price)])), halfOf: told.halfOf };
  return { base: card.base, fixed: new Map([[card.base, told ? cents(told) : pack.price]]) };
};

const LISTS = {
  pack: { rows: 'inAppPurchasePricePoints', of: (id) => at('inAppPurchases', id, '/pricePoints', 2), same: (id) => at('inAppPurchasePricePoints', id, '/equalizations'), most: '8000' },
  // The app's own list, while there is no pack to ask about.
  app: { rows: 'appPricePoints', of: (id) => at('apps', id, '/appPricePoints'), same: (id) => at('appPricePoints', id, '/equalizations', 3), most: '200' },
};
const country = (row) => row.relationships?.territory?.data?.id;

// Apple's list of prices in some countries: { id, price } from the lowest.
export async function listOf(ask, kind, id, where) {
  const { rows, of, most } = LISTS[kind];
  const found = new Map(where.map((one) => [one, []]));
  // A few countries at a time: each has about 800 prices.
  for (let from = 0; from < where.length; from += 5) {
    const answer = await all(ask, `${of(id)}?${fields(rows, ['customerPrice', 'territory'], { 'filter[territory]': where.slice(from, from + 5).join(','), include: 'territory', limit: most })}`);
    for (const row of answer.rows) if (cents(row.attributes?.customerPrice) > 0) found.get(country(row))?.push({ id: row.id, price: cents(row.attributes.customerPrice) });
  }
  for (const prices of found.values()) prices.sort((a, b) => a.price - b.price);
  return found;
}

// What Apple works out from one price of its list, by country.
export async function workedOut(ask, kind, id) {
  const { rows, same, most } = LISTS[kind];
  const answer = await all(ask, `${same(id)}?${fields(rows, ['customerPrice', 'territory'], { include: 'territory', limit: most })}`);
  return new Map(answer.rows.map((row) => [country(row), cents(row.attributes?.customerPrice)]));
}

// The prices of a pack set by hand, or with `automatic` those Apple works
// out, as they stand now: a change in the future has a date.
async function standing(ask, id, which = 'manual') {
  const schedule = await maybe(ask('GET', at('inAppPurchases', id, `/iapPriceSchedule?${fields('inAppPurchasePriceSchedules', ['baseTerritory'], { include: 'baseTerritory' })}`, 2)));
  if (!schedule) return { base: null, prices: new Map(), more: false };
  const { rows, beside } = await all(ask, at('inAppPurchasePriceSchedules', schedule.id, `/${which}Prices?${fields('inAppPurchasePrices', ['startDate', 'endDate', 'inAppPurchasePricePoint', 'territory'], { 'fields[inAppPurchasePricePoints]': 'customerPrice', include: 'inAppPurchasePricePoint,territory', limit: '200' })}`));
  const prices = new Map();
  for (const row of rows) if (!row.attributes?.startDate || !prices.has(country(row))) prices.set(country(row), cents(beside.get(`inAppPurchasePricePoints ${row.relationships?.inAppPurchasePricePoint?.data?.id}`)?.attributes?.customerPrice));
  return { base: schedule.relationships?.baseTerritory?.data?.id, prices, more: rows.length > prices.size };
}

// Every price of a pack as the players see it.
export async function everywhere(ask, id) {
  const [manual, automatic] = [await standing(ask, id), await standing(ask, id, 'automatic')];
  return new Map([...automatic.prices, ...manual.prices]);
}

const nearest = (prices, wanted) => prices.toSorted((a, b) => Math.abs(a.price - wanted) - Math.abs(b.price - wanted) || a.price - b.price)[0];

// A plan with Apple's list in hand: the points to set by hand, by country,
// and what every country comes to.
async function worked(ask, kind, id, plan, { countries, ids }) {
  const lists = await listOf(ask, kind, id, [...plan.fixed.keys()]);
  const points = new Map([...plan.fixed].map(([where, wanted]) => [where, lists.get(where).find((one) => one.price === wanted)]));
  if ([...points.values()].includes(undefined)) return { lists, points: null };
  const prices = await workedOut(ask, kind, points.get(plan.base).id);
  prices.set(plan.base, plan.fixed.get(plan.base));
  if (plan.halfOf) {
    const big = await everywhere(ask, ids.get(plan.halfOf));
    const rest = countries.filter((one) => !plan.fixed.has(one) && big.has(one));
    if (rest.length === 0) throw new Stopped(`${plan.halfOf} nie ma jeszcze ceny, więc nie ma z czego wziąć połowy.`);
    const all = await listOf(ask, kind, id, rest);
    for (const where of rest) {
      const point = nearest(all.get(where), big.get(where) / 2);
      if (point && point.price !== prices.get(where)) points.set(where, point);
    }
  }
  for (const [where, { price }] of points) prices.set(where, price);
  return { lists, points, prices };
}

export const shown = (prices, money) =>
  SHOWN.filter((one) => prices.has(one))
    .map((one) => `${amount(prices.get(one), money.get(one))} (${one})`)
    .join(', ');

/** The price of one pack, set where there is none yet. True when it is as it should be. */
export async function price(ask, pack, id, where, { tell, wait, change, app }) {
  // Named in the file: the pack by itself, or all of them by `level`.
  const named = where.plans?.get(pack.playId) ?? card.prices[pack.playId];
  if (!named && card.prices.level) {
    tell(where.plans ? 'cena: gotowa' : 'cena: czeka na plan cen dla wszystkich pakietów');
    return Boolean(where.plans);
  }
  const plan = planOf(named, pack);
  const wanted = `${amount(plan.fixed.get(plan.base), where.money.get(plan.base))}${plan.fixed.size > 1 || plan.halfOf ? ` (${plan.base}, podstawa)` : ''}`;
  const read = () => (id ? standing(ask, id) : { base: null, prices: new Map(), more: false });
  const ours = ({ base, prices, more }) => base === plan.base && !more && [...plan.fixed].every(([one, price]) => prices.get(one) === price) && (plan.halfOf ? prices.size > plan.fixed.size : prices.size === plan.fixed.size);
  const now = await read();
  const byHand = ({ prices }) => (prices.size > 1 ? `, ręcznie w ${prices.size} krajach` : '');
  if (ours(now)) {
    tell(`cena ${wanted}: gotowa${byHand(now)}`);
    if (!change) tell(`cena w innych krajach: ${shown(await everywhere(ask, id), where.money)}`);
    return true;
  }
  // Nothing of it is on sale yet, and the new one was named.
  const state = now.prices.size > 0 && named ? (await ask('GET', at('inAppPurchases', id, `?${fields('inAppPurchases', ['state'])}`, 2))).attributes?.state : null;
  const anew = ['MISSING_METADATA', 'READY_TO_SUBMIT', 'DEVELOPER_ACTION_NEEDED', 'REJECTED'].includes(state);
  if (now.prices.size > 0 && !anew) {
    tell(`cena: u Apple jest inna niż ${wanted} albo jest ich kilka. Nie ruszam jej, zmienia się ją w App Store Connect.`);
    return false;
  }
  const kind = id ? 'pack' : 'app';
  const { lists, points, prices } = await worked(ask, kind, id ?? app, plan, where);
  if (!points) {
    for (const [one, price] of plan.fixed) {
      const all = lists.get(one);
      if (all.some((each) => each.price === price)) continue;
      const beside = [all.findLast((each) => each.price < price), all.find((each) => each.price > price)].filter(Boolean);
      if (!beside.length) tell('cena: Apple nie pokazuje swojej listy cen');
      else tell(`cena: na liście Apple nie ma ${amount(price, where.money.get(one))}. Najbliższe: ${beside.map((each) => amount(each.price, where.money.get(one))).join(' i ')}. Wybraną trzeba wpisać w tools/app-store-card.json (prices).`);
      for (const each of beside) tell(`${amount(each.price, where.money.get(one))} to gdzie indziej: ${shown(await workedOut(ask, kind, each.id), where.money)}`);
    }
    return false;
  }
  if (!change) {
    tell(`cena ${wanted}: jest na liście Apple, ${anew ? 'a stoi inna, do zmiany' : 'nie ustawiona'}${byHand({ prices: points })}`);
    tell(`cena w innych krajach: ${shown(prices, where.money)}`);
    return false;
  }
  const mark = (one) => `\${${one}}`;
  await ask('POST', '/v1/inAppPurchasePriceSchedules', {
    data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: link('inAppPurchases', id), baseTerritory: link('territories', plan.base), manualPrices: { data: [...points.keys()].map((one) => ({ type: 'inAppPurchasePrices', id: mark(one) })) } } },
    included: [...points].map(([one, point]) => ({ type: 'inAppPurchasePrices', id: mark(one), attributes: { startDate: null }, relationships: { inAppPurchaseV2: link('inAppPurchases', id), inAppPurchasePricePoint: link('inAppPurchasePricePoints', point.id) } })),
  });
  const after = await settled(read, ours, wait);
  tell(`cena ${wanted}: ${ours(after) ? `${anew ? 'zmieniona' : 'ustawiona'}${byHand(after)}` : 'wysłana, ale Apple jej jeszcze nie pokazuje'}`);
  if (anew) tell('cena: stała tu inna. Zmieniłem ją, bo pakiet nie jest jeszcze w sprzedaży, a nowa jest zapisana w tools/app-store-card.json.');
  return ours(after);
}

// Two packs side by side: where a point is so much cheaper in the smaller one
// that it pays to buy a few of those, and where in the bigger.
function beside([small, big], [less, more], countries, say, name) {
  const both = countries.filter((one) => less.has(one) && more.has(one));
  const ratio = (one) => less.get(one) / small.points / (more.get(one) / big.points);
  const cheap = both.filter((one) => ratio(one) < 1 - APART);
  const dear = both.filter((one) => ratio(one) > 1 + APART);
  const told = (some) => `${some.length} z ${both.length} krajów${some.length ? ` (${list(some.sort((a, b) => Math.abs(1 - ratio(b)) - Math.abs(1 - ratio(a))))})` : ''}`;
  say(`${name}: punkt w ${small.playId} jest ponad ${share(APART)} tańszy niż w ${big.playId} w ${told(cheap)}, ponad ${share(APART)} droższy w ${told(dear)}. W Polsce ${share(ratio(card.base))} ceny punktu z ${big.playId}.`);
}

/** Only for `look`: whether the packs hold together in every country, and what the proposed plans come to. */
export async function compare(ask, where, { say }) {
  const { countries, money, ids } = where;
  const prices = new Map();
  for (const { playId } of payments.packs) if (ids.has(playId)) prices.set(playId, await everywhere(ask, ids.get(playId)));
  const pairs = payments.packs.slice(1).map((big, before) => [payments.packs[before], big]);
  for (const pair of pairs) if (pair.every((one) => prices.get(one.playId)?.size)) beside(pair, pair.map((one) => prices.get(one.playId)), countries, say, 'porównanie');

  for (const [sku, plans] of Object.entries(card.propose ?? {})) {
    if (!ids.has(sku)) continue;
    const pack = payments.packs.find((one) => one.playId === sku);
    for (const [letter, told] of Object.entries(plans)) {
      const name = `${sku}, propozycja ${letter}`;
      const plan = planOf(told, pack);
      const { points, prices: all } = await worked(ask, 'pack', ids.get(sku), plan, where);
      if (!points) {
        say(`${name}: na liście Apple nie ma którejś z tych cen`);
        continue;
      }
      say(`${name}: podstawa ${amount(plan.fixed.get(plan.base), money.get(plan.base))} (${plan.base}), ręcznie w ${points.size} z ${countries.length} krajów. ${shown(all, money)}`);
      const next = pairs.find(([small]) => small === pack);
      if (next && prices.get(next[1].playId)?.size) beside(next, [all, prices.get(next[1].playId)], countries, say, name);
      const by = Map.groupBy(countries.filter((one) => all.has(one)), (one) => money.get(one));
      say(`${name}, według walut: ${[...by].map(([currency, places]) => `${letters(currency)} ${[...Map.groupBy(places, (one) => all.get(one))].sort((a, b) => b[1].length - a[1].length).map(([value, some]) => `${amount(value, currency).split(' ')[0]}${places.length > 1 ? ` (${some.length})` : ''}`).join(', ')}`).join('; ')}`);
    }
  }
}
