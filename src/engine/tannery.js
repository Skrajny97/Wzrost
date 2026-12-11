// @ts-check
// The Garbarnia in the Osada (the author's 325 A: "Niech sprzedaje i
// skupuje skóry (drożej) na podobieństwo Jagny / To troche ułatwi dodatkowo
// sprawę tym, którym braknie pare materiałów do Zleceń w Osadzie", and then
// "Niech Garbarnia zajmuje się nie tylko skórami ale wszystkimi materiałami
// włącznie z łuskami żmii i podobnymi"): the tanner buys the materials of
// ordinary creatures, at any rarity, for more than the scrapper, and sells
// them, more of them and cheaper with a better relation, as Jagna does
// herbs; each at its species' own rarity. Elites' and champions' trophies
// are not his. He also re-stitches an item one rarity up, as often as the
// gold pays for it (stitchOffer, stitchRarity).

import { knownStack, ordinaryMaterial, parseStack, stackKey } from './crafting.js';
import { nextRarity, raiseRarity } from './forge.js';
import { buyCeiling } from './market.js';
import { exploringHourGold } from './pvp-arena.js';
import { relationDiscount, standingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Item An item as the character keeps it. */
/** @typedef {import('./rng.js').Rng} Rng */

/** @param {Content} content */
const tuning = (content) => content.settlement.tannery;

// Whether a stack of materials ("viper-scales:rare") is one the tanner
// trades in: an ordinary creature's material, at any rarity.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {boolean}
 */
export function tannerTakes(key, content) {
  return knownStack(key, content) && ordinaryMaterial(parseStack(key).materialId, content);
}

// What the tanner pays over the scrapper's price with the camp's Skup złomu,
// by the standing of the relation with him (as Jagna, 121 A).
/**
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function tanneryPremium(points, content) {
  const { premium } = tuning(content);
  return premium[Math.min(standingOf(points, content).index, premium.length - 1)];
}

// His materials in the order he offers them, as stacks of their species'
// rarity: the commonest first, and within a rarity as the data has them.
/**
 * @param {Content} content
 * @returns {string[]}
 */
function offered(content) {
  /** @param {string} id */
  const rank = (id) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === content.materialsById[id].rarity);
  /** @type {readonly { id: string }[]} */
  const materials = content.materials;
  return materials
    .filter((material) => ordinaryMaterial(material.id, content))
    .map((material, index) => ({ id: material.id, index }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.index - b.index)
    .map(({ id }) => stackKey(id, content.materialsById[id].rarity));
}

// The materials the tanner sells at `points` of the relation with him: the
// first `stock` share of them (the last standing all), each `margin` above
// the most anyone pays for it, less the standing's discount (287 A), as
// Jagna's herbs. `next` names the standing that adds more, with them.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {{ goods: { key: string, price: number }[], next: { standing: string, goods: string[] } | null }}
 */
export function tanneryStock(points, content) {
  const { stock, margin } = tuning(content).sell;
  const standing = standingOf(points, content);
  const all = offered(content);
  /** @param {number} index */
  const countAt = (index) => Math.ceil(stock[Math.min(index, stock.length - 1)] * all.length);
  const count = countAt(standing.index);
  const more = standing.next ? all.slice(count, countAt(standing.index + 1)) : [];
  const discount = relationDiscount(points, content);
  return {
    goods: all.slice(0, count).map((key) => ({ key, price: Math.ceil(buyCeiling({ kind: 'material', key }, content) * margin * (1 - discount)) })),
    next: more.length > 0 ? { standing: standing.next.name, goods: more } : null,
  };
}

// Wszebor's Przeszywanie materiału (#258; the author, 11.12.2026: „Niech
// Wszebor w Garbarni dostanie opcję Przeszywania materiału - coś jak
// Żelisław przekuwania na wyższą rzadkość, z tym, że Wszebor bez
// ograniczeń, nie jednorazowo, ale za to drogo pod względem złota,
// szczególnie kolejne przeszycia”): one rarity up, as the smith's raise,
// but any number of times, up to the top rarity, with no limit of the
// relation, for gold alone. The gold is `hoursPerSell` hours of exploring at
// the item's level for each step of the new rarity's `sell` (so twice as
// much for each rarity up), and `growth` times as much again for each
// re-stitch the item already had. `reason` "top": no rarity above.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {{ reason: 'top' } | { next: string, stitches: number, gold: number }}
 */
export function stitchOffer(item, content) {
  const next = nextRarity(item, content);
  if (!next) return { reason: 'top' };
  const { hoursPerSell, growth } = tuning(content).stitch;
  const stitches = item.stitches ?? 0;
  return { next: next.id, stitches, gold: Math.round(hoursPerSell * next.sell * exploringHourGold(item.level, content) * growth ** stitches) };
}

// The item re-stitched: one rarity up as the smith raises it (raiseRarity:
// its affixes grow to the new rarity's, and one more comes), counted in
// `stitches`. The smith's own raise, once per item, stays as it was: a
// re-stitched item he has not raised he still may.
/**
 * @param {Item} item
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Item}
 */
export function stitchRarity(item, rng, content) {
  const { raised, ...up } = raiseRarity(item, rng, content);
  return { ...up, ...(item.raised && { raised: true }), stitches: (item.stitches ?? 0) + 1 };
}
