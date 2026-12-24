// @ts-check
// The cosmetics that can be bought only until a day (the author,
// 22.12.2026: „w sklepie systemu powinna powstać osobna zakładka,
// wyświetlana na samej górze "Limitowane"”), for the Sklep Systemu's tab
// „Limitowane” and the label on them wherever the shop shows them. Nothing
// here names an item: each good's last day comes from the data, so a new
// one shows by itself and goes with its day:
//   - `sale` of an item (data/cosmetics.json): its own first and last day;
//   - `season` "winter": while the winter camp stands (data/winter.json,
//     camp; 1049 A);
//   - the winter set of Szczodre Gody: the days and the prices of the
//     calendar's sale (data/winter.json, calendar.sale).
// A discount of the day (data/cosmetics.json, discounts) lowers the price.
// The days are the Polish ones, from midnight, as the daily quests' and the
// calendar's (questPeriod in quests.js); a good's last day is whole.

import { COSMETIC_KINDS } from './cosmetics.js';
import { discountOn } from './discounts.js';
import { questPeriod, zoneMidnight } from './quests.js';
import { winterCampPeriod, winterSale, winterToday } from './winter.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, price: number, endsAt: number, was?: number, percent?: number, lowest?: number }} LimitedGood A cosmetic on sale now, its price in Punkty Systemu and the midnight it leaves the sale at; with a discount (discounts.js) the full price, by how many percent it is lowered and the lowest of the thirty days before. */

const DAY = 86400000;

/**
 * @param {string} key
 * @returns {number}
 */
const dayNumber = (key) => {
  const [year, month, day] = key.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY;
};

// The last day of a sale that ends on the day `last` of the month of `key`.
// On the test version (`test`) the winter goes on every day and the
// calendar's days after its last play as its last, so there a sale ends
// with the month.
/**
 * @param {string} key
 * @param {number} last
 * @param {boolean} test
 * @returns {number}
 */
const dayOfMonth = (key, last, test) => {
  const [year, month] = key.split('-').map(Number);
  return Date.UTC(year, test ? month : month - 1, test ? 0 : last) / DAY;
};

// The goods on sale at `now` that leave it with some day: the soonest to go
// first, then by their kind (COSMETIC_KINDS), then in the data's order.
// `trial`: the events' switches (an item's `switch`) the test version tries
// at any time, whose goods are sold there every day, to the month's end.
/**
 * @param {number} now
 * @param {Content} content
 * @param {boolean} [test]
 * @param {string[]} [trial]
 * @returns {LimitedGood[]}
 */
export function limitedGoods(now, content, test = false, trial = []) {
  const { key } = questPeriod('daily', now, content);
  const today = dayNumber(key);
  const { winter } = content;
  const camp = winter && winterCampPeriod(key, winter.camp, test) ? dayOfMonth(key, winter.camp.last, test) : null;
  const calendarDay = winter ? winterToday(key, winter.calendar, test) : null;
  const set = calendarDay ? winterSale(calendarDay, [], content) : null;
  /** @type {Map<string, number>} */
  const setPrices = new Map(set?.open ? set.items.map(({ id, price }) => [id, price]) : []);
  /**
   * @param {Record<string, any>} item
   * @returns {{ price: number, last: number } | null}
   */
  const saleOf = (item) => {
    if (item.sale && trial.includes(item.switch)) return { price: item.price, last: dayOfMonth(key, 0, true) };
    if (item.sale) return dayNumber(item.sale.from ?? key) <= today && today <= dayNumber(item.sale.until) ? { price: item.price, last: dayNumber(item.sale.until) } : null;
    if (item.season === 'winter') return camp === null ? null : { price: item.price, last: camp };
    const price = setPrices.get(item.id);
    return price === undefined ? null : { price, last: dayOfMonth(key, winter.calendar.last, test) };
  };
  return content.cosmetics
    .flatMap((/** @type {Record<string, any>} */ item) => {
      const sale = saleOf(item);
      return sale ? [{ id: item.id, kind: COSMETIC_KINDS.indexOf(item.kind), ...sale }] : [];
    })
    .sort((/** @type {any} */ a, /** @type {any} */ b) => a.last - b.last || a.kind - b.kind)
    .map((/** @type {{ id: string, price: number, last: number }} */ { id, price, last }) => ({ id, price, endsAt: zoneMidnight(now, content.quests.timeZone, last - today + 1), ...discountOn(id, price, key, content) }));
}
