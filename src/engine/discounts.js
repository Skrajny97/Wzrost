// @ts-check
// The discounts of the Sklep Systemu (the author, 22.12.2026: „myślę o
// przecenieniu tych limitowanych rzeczy, które są do 24 grudnia właśnie w
// dzień 24 grudnia na przykład o 50%, a do tego od 24 grudnia do 31 grudnia
// reszta (czyli renifer i reszta limitek) o 20%”). Each is in the data
// (data/cosmetics.json, discounts): how many percent, its first and last
// Polish day, both whole, and the goods it lowers. Where two lower one good
// the greater counts; they never add up.
//
// Beside a lowered price the shop tells the lowest one of the thirty days
// before it, as the Polish act on prices wants (its art. 4, point 2):
// `lowest`.

/** @typedef {{ price: number, was: number, percent: number, lowest: number }} Lowered A price in Punkty Systemu lowered now, the full one, by how many percent, and the lowest of the thirty days before. */
/** @typedef {{ percent: number, from: string, until: string, goods: string[] }} Discount */

const DAYS_BEFORE = 30;

/**
 * @param {number} price
 * @param {number} percent
 * @returns {number}
 */
const lowered = (price, percent) => Math.floor((price * (100 - percent)) / 100);

/**
 * @param {string} key
 * @param {number} days
 * @returns {string}
 */
const dayBefore = (key, days) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10);
};

/**
 * The discount on the good `id`, whose full price is `price`, on the Polish
 * day `key` ("2026-12-24"), or null.
 * @param {string} id
 * @param {number} price
 * @param {string} key
 * @param {Record<string, any>} content
 * @returns {Lowered | null}
 */
export function discountOn(id, price, key, content) {
  const all = /** @type {Discount[]} */ (content.cosmeticDiscounts ?? []).filter((discount) => discount.goods.includes(id));
  const now = all.filter((discount) => discount.from <= key && key <= discount.until).sort((a, b) => b.percent - a.percent)[0];
  if (!now) return null;
  const first = dayBefore(now.from, DAYS_BEFORE);
  const before = all.filter((discount) => discount !== now && discount.from < now.from && discount.until >= first);
  return { price: lowered(price, now.percent), was: price, percent: now.percent, lowest: Math.min(price, ...before.map((discount) => lowered(price, discount.percent))) };
}
