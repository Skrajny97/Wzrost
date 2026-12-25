// @ts-check
// The Fridays of the Sklep Systemu (the author, 22.12.2026: „w piątki robić
// rabaty ogólne na rzeczy w sklepie systemu, które najrzadziej schodzą - 5
// takich itemów, każdy z innej kategorii. Rabat też 20%”): for one whole
// Polish day five of the standing goods are cheaper, each of another kind,
// the same for everybody. The numbers are in data/cosmetics.json (fridays).
//
// Which: of each kind the one that the smallest share of the players who
// could have it has, an outfit's of its own class; of those the five with
// the smallest share. Not what is sold only until some day (limited-goods.js)
// nor what only an event gives; not the Rozszerzenia, which are no
// cosmetics. A good comes back no sooner than `againDays` later, and a new
// one (`since`) not in its first `newDays` in the shop: the lowest price of
// the thirty days before a discount, told beside it, is then always the
// full one. One behind a switch of its own (`switch`) with no such day yet is
// newer still. The server picks once, before the day, and keeps the pick
// (src/server/friday-sale.js), so nothing is counted again while it lasts.

import { COSMETIC_KINDS } from './cosmetics.js';
import { DAYS_BEFORE, dayBefore, discountOn, discountsOf, greatestOn } from './discounts.js';
import { questPeriod, zoneMidnight } from './quests.js';
import { createRng, shuffled } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, price: number, was: number, percent: number, lowest: number, endsAt: number, today: boolean }} LoweredGood One of the standing goods cheaper now, with the midnight its price goes back at and whether the discount is of this day alone. */
/** @typedef {{ owners: Record<string, number>, players: Record<string, number> }} Sold How many characters have each cosmetic, and how many characters there are of each class. */

const DAY = 86400000;
const FRIDAY = 5;
// The pick is made this long before its Friday, or on it where that failed.
const AHEAD = 2 * 3600000;

/** @param {string} key */
const weekday = (key) => new Date(Date.parse(key)).getUTCDay();

/**
 * Whether the shop always sells the item: neither until some day, nor in a
 * season, nor as an event's gift.
 * @param {Record<string, any>} item
 * @returns {boolean}
 */
export const standingGood = (item) => item.price > 0 && !item.sale && !item.season && !item.event;

/**
 * The Friday whose goods are to be picked at `now`: today's, or, in the last
 * two hours of a Thursday, tomorrow's; null at any other time.
 * @param {number} now
 * @param {Content} content
 * @returns {string | null}
 */
export function fridayToPick(now, content) {
  if (!content.cosmeticFridays) return null;
  const { key, endsAt } = questPeriod('daily', now, content);
  if (weekday(key) === FRIDAY) return key;
  return weekday(key) === FRIDAY - 1 && endsAt - now <= AHEAD ? dayBefore(key, -1) : null;
}

/**
 * The goods of the Friday `key`, at most one of a kind. `earlier`: the
 * Fridays before it, at least those of the last `againDays`.
 * @param {string} key
 * @param {Sold} sold
 * @param {import('./discounts.js').Discount[]} earlier
 * @param {Content} content
 * @returns {string[]}
 */
export function fridayGoods(key, { owners, players }, earlier, content) {
  const { goods, againDays, newDays } = content.cosmeticFridays;
  const again = dayBefore(key, againDays);
  const month = dayBefore(key, DAYS_BEFORE);
  const everybody = Object.values(players).reduce((sum, count) => sum + count, 0);
  /** @param {Record<string, any>} item */
  const share = (item) => (owners[item.id] ?? 0) / Math.max(1, item.classId ? (players[item.classId] ?? 0) : everybody);
  /** @param {Record<string, any>} item */
  const free = (item) =>
    standingGood(item) &&
    !(item.since ? item.since > dayBefore(key, newDays) : item.switch) &&
    !earlier.some((friday) => friday.from > again && friday.from < key && friday.goods.includes(item.id)) &&
    // Nor what the data lowers that day or has lowered in the month before.
    !discountsOf(item.id, content, []).some((discount) => discount.from <= key && discount.until >= month);
  // Equal shares in an order of the day's own, not in the data's.
  const least = shuffled(content.cosmetics.filter(free), createRng(`friday:${key}`)).sort((/** @type {any} */ a, /** @type {any} */ b) => share(a) - share(b));
  /** @type {Map<string, string>} */
  const byKind = new Map();
  for (const item of least) if (!byKind.has(item.kind)) byKind.set(item.kind, item.id);
  return [...byKind]
    .slice(0, goods)
    .sort(([a], [b]) => COSMETIC_KINDS.indexOf(a) - COSMETIC_KINDS.indexOf(b))
    .map(([, id]) => id);
}

/**
 * The standing goods cheaper at `now`, by a discount of the data or of the
 * `fridays` kept, in the data's order.
 * @param {number} now
 * @param {Content} content
 * @param {import('./discounts.js').Discount[]} [fridays]
 * @returns {LoweredGood[]}
 */
export function loweredGoods(now, content, fridays = []) {
  const { key } = questPeriod('daily', now, content);
  return content.cosmetics.filter(standingGood).flatMap((/** @type {Record<string, any>} */ item) => {
    const lowered = discountOn(item.id, item.price, key, content, fridays);
    const discount = greatestOn(discountsOf(item.id, content, fridays), key);
    if (!lowered || !discount) return [];
    const days = (Date.parse(discount.until) - Date.parse(key)) / DAY;
    return [{ id: item.id, ...lowered, endsAt: zoneMidnight(now, content.quests.timeZone, days + 1), today: discount.from === discount.until }];
  });
}
