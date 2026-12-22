// How the packs of Punkty Systemu come to cost about the same for a point in
// every country, with as few prices set by hand as can be: `prices.level` in
// app-store-card.json, the author's word of 22.12.2026 („1 A, 2 A”).
//
// Apple works the prices of all countries out from one, the base, and rounds
// them its own way, so what is level in one country is not in another. Here
// the bases and prices that need the least mending are looked for, and then,
// in each country that still falls out, the fewest prices to set by hand.
// Poland has its own prices and is not mended. Once the packs hold together
// everywhere, nothing is worked out again, whatever the rates do meanwhile.

import payments from '../data/payments.json' with { type: 'json' };
import card from './app-store-card.json' with { type: 'json' };
import { cents, everywhere, listOf, shown, workedOut } from './app-store-prices.mjs';
import { Stopped } from './app-store.mjs';

const PACKS = payments.packs;
// How many of the ways found are worked out to the end.
const MOST = 40;

// How a price set by hand looks beside the shop's others (`own`, Apple's in
// that country): 0 as they do (,49 ,99 19 1290, or with the pennies of one of
// them), 1 a round one, 2 an odd one.
export function looks(price, own = []) {
  const pennies = price % 100;
  if (pennies) return pennies === 49 || pennies === 99 || own.some((one) => one % 100 === pennies) ? 0 : [50, 90, 95].includes(pennies) ? 1 : 2;
  const whole = price / 100;
  return (whole < 1000 ? /9$/ : /90*$/).test(String(whole)) ? 0 : whole % 5 === 0 ? 1 : 2;
}

// Whether a point of the bigger of two neighbours costs what it may: no more
// than `cheaper` less than in the smaller, and no more than `dearer` more.
const level = (at, small, big, { cheaper, dearer }) => {
  const ratio = big / PACKS[at + 1].points / (small / PACKS[at].points);
  return ratio >= 1 - cheaper && ratio <= 1 + dearer;
};
// `asked`: a price a pack has to have there, by its place.
export const held = (prices, limits, asked = []) => prices.every((price, at) => price > 0 && price === (asked[at] ?? price)) && prices.slice(1).every((big, at) => level(at, prices[at], big, limits));

/**
 * One country: Apple's own prices of the packs from the smallest, and its
 * list there. The fewest to set by hand so that all neighbours hold; of
 * those the ones that look like the shop's others, and then the nearest to
 * Apple's own. Null when the list has none.
 */
export function mend(own, list, limits, asked = []) {
  if (held(own, limits, asked)) return { prices: own, byHand: [] };
  const each = own.map((price, at) => price / PACKS[at].points).filter(Number.isFinite).sort((a, b) => a - b);
  const typical = each[each.length >> 1];
  let ways = [{ cost: 0, prices: [], byHand: [] }];
  for (const [at, price] of own.entries()) {
    const centre = price > 0 ? price : typical * PACKS[at].points;
    // Looks and nearness together never outweigh one more price by hand.
    const choices = list.filter((one) => (asked[at] ? one === asked[at] : one > centre * 0.6 && one < centre * 1.6)).map((one) => ({ one, cost: 1 + looks(one, own) / 10 + Math.min(Math.abs(Math.log(one / centre)) / 10, 0.04) }));
    if (price > 0 && price === (asked[at] ?? price)) choices.push({ one: price, cost: 0, own: true });
    // From the cheapest, so the first that fits is the one to go on from.
    const sofar = ways.sort((a, b) => a.cost - b.cost);
    ways = choices.flatMap(({ one, cost, own: apples }) => {
      const before = sofar.find((way) => at === 0 || level(at - 1, way.prices[at - 1], one, limits));
      return before ? [{ cost: before.cost + cost, prices: [...before.prices, one], byHand: apples ? before.byHand : [...before.byHand, at] }] : [];
    });
  }
  return ways.sort((a, b) => a.cost - b.cost)[0] ?? null;
}

const percent = (part) => `${Math.round(part * 100)}%`;
const written = (price) => (price / 100).toFixed(2);
const point = (prices, at, one) => prices[at].get(one) / PACKS[at].points;

// How a point of each pack stands to one of the pack before it, abroad and
// in Poland.
const pairs = (prices, abroad) =>
  PACKS.slice(1)
    .map(({ playId }, before) => {
      const ratio = (one) => point(prices, before + 1, one) / point(prices, before, one);
      const all = abroad.map(ratio).filter(Number.isFinite);
      return `Punkt w ${playId} wobec ${PACKS[before].playId}: za granicą od ${percent(Math.min(...all))} do ${percent(Math.max(...all))}, w Polsce ${percent(ratio(card.base))}.`;
    })
    .join(' ');

/**
 * The plan of every pack's price ({ base, fixed }, as in `prices`), by its
 * number. Null while a pack is missing, and an empty one when all of them
 * stand as they should already.
 */
export async function levelled(ask, where, { say }) {
  const { bases, from, poland, wish = {}, within, dearer } = card.prices.level;
  const limits = { cheaper: within / 100, dearer: dearer / 100 };
  const { money, ids } = where;
  const abroad = where.countries.filter((one) => one !== card.base);
  if (PACKS.some(({ playId }) => !ids.has(playId))) return null;
  // The packs have one list of prices, so one of them is asked for all.
  const any = ids.get(PACKS.at(-1).playId);
  const now = [];
  for (const { playId } of PACKS) now.push(await everywhere(ask, ids.get(playId)));
  const wished = (one) => PACKS.map(({ playId }) => (wish[playId]?.[money.get(one)] ? cents(wish[playId][money.get(one)]) : undefined));
  if (PACKS.every(({ playId }, at) => now[at].get(card.base) === cents(poland[playId])) && abroad.every((one) => held(now.map((prices) => prices.get(one)), limits, wished(one)))) {
    say(`ceny pakietów: gotowe. Punkt kosztuje w każdym kraju prawie tyle samo w każdym pakiecie. ${pairs(now, abroad)}`);
    return new Map();
  }
  // One without a price yet: as much for a point as in the next.
  const centre = (at, base) => now[at].get(base) ?? (at + 1 < PACKS.length ? (centre(at + 1, base) * PACKS[at].points) / PACKS[at + 1].points : NaN);

  // Prices worth beginning from, for each pack in each base, and what Apple
  // makes of each elsewhere: the ones named in the file, else all near today's.
  const starts = PACKS.map(() => []);
  const lists = await listOf(ask, 'pack', any, bases);
  const seen = new Map();
  for (const base of bases) {
    for (const at of PACKS.keys()) {
      const named = from?.[PACKS[at].playId];
      const middle = centre(at, base);
      for (const { id, price } of lists.get(base)) {
        if (named ? named[base] === undefined || cents(named[base]) !== price : !(price >= middle * 0.85 && price <= middle * 1.2) || ![99, 49].includes(price % 100)) continue;
        if (!seen.has(id)) seen.set(id, new Map(await workedOut(ask, 'pack', id)).set(base, price));
        starts[at].push({ base, price, all: seen.get(id) });
      }
    }
  }
  // Every way of beginning, by how many countries it leaves out.
  const ways = [];
  const pick = (some) => {
    if (some.length < PACKS.length) {
      for (const start of starts[some.length]) pick([...some, start]);
      return;
    }
    const own = (one) => some.map(({ all }) => all.get(one));
    // A base's own price is what all others come from, so it is not mended.
    const asked = (one) => wished(one).map((price, at) => (some[at].base === one ? some[at].price : price));
    let left = 0;
    for (const one of abroad) if (!held(own(one), limits, asked(one))) left += 1;
    ways.push({ some, own, asked, left, bases: new Set(some.map(({ base }) => base)).size });
  };
  pick([]);
  const best = ways
    .sort((a, b) => a.left - b.left || a.bases - b.bases)
    .slice(0, MOST)
    .map((way) => ({ ...way, out: abroad.filter((one) => !held(way.own(one), limits, way.asked(one))) }));
  if (!best.length) throw new Stopped('na liście cen Apple nie ma od czego zacząć.');
  const wanted = [...new Set(best.flatMap(({ out }) => out))].filter((one) => !lists.has(one));
  for (const [one, prices] of await listOf(ask, 'pack', any, wanted)) lists.set(one, prices);
  const done = best.map((way) => {
    const mended = new Map(way.out.map((one) => [one, mend(way.own(one), lists.get(one).map(({ price }) => price), limits, way.asked(one))]));
    const prices = PACKS.map((pack, at) => new Map(abroad.map((one) => [one, mended.get(one)?.prices[at] ?? way.own(one)[at]])));
    // Of two as good, the one where a point costs most nearly the same.
    let uneven = 0;
    for (const one of abroad) for (let at = 1; at < PACKS.length; at += 1) uneven += Math.abs(Math.log(point(prices, at, one) / point(prices, at - 1, one))) || 0;
    return { ...way, mended, prices, uneven, lost: [...mended].filter(([, found]) => !found).map(([one]) => one), hands: [...mended.values()].reduce((sum, found) => sum + (found?.byHand.length ?? 0), 0) };
  });
  const [found] = done.sort((a, b) => a.lost.length - b.lost.length || a.hands - b.hands || a.bases - b.bases || a.uneven - b.uneven);
  if (found.lost.length) throw new Stopped(`cen nie da się wyrównać do ${within}% w: ${found.lost.join(', ')}.`);

  const plans = new Map(
    PACKS.map(({ playId }, at) => {
      const { base, price } = found.some[at];
      const fixed = { [base]: written(price), [card.base]: poland[playId] };
      for (const one of [...found.mended.keys()].sort()) if (found.mended.get(one).byHand.includes(at)) fixed[one] = written(found.mended.get(one).prices[at]);
      return [playId, { base, fixed }];
    }),
  );
  for (const [at, { playId }] of PACKS.entries()) found.prices[at].set(card.base, cents(poland[playId]));
  const total = [...plans.values()].reduce((sum, { fixed }) => sum + Object.keys(fixed).length, 0);
  say(`plan cen: ręcznie ${total} we wszystkich pakietach razem (${[...plans].map(([sku, { fixed }]) => `${sku}: ${Object.keys(fixed).length}`).join(', ')}), z podstawą i Polską. Resztę przelicza Apple. Poprawek wymaga ${found.out.length} z ${abroad.length} krajów.`);
  say(`plan cen: ${pairs(found.prices, abroad)}`);
  for (const [at, { playId }] of PACKS.entries()) {
    say(`plan cen, ${playId}: ${shown(found.prices[at], money)}`);
    const { base, fixed } = plans.get(playId);
    say(`plan cen, ${playId}: podstawa ${base}, ręcznie: ${Object.entries(fixed).map(([one, price]) => `${one} ${price}`).join(', ')}`);
  }
  return plans;
}
