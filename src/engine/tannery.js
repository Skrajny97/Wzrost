// @ts-check
// The Garbarnia in the Osada (the author's 325 A: "Niech sprzedaje i
// skupuje skóry (drożej) na podobieństwo Jagny / To troche ułatwi dodatkowo
// sprawę tym, którym braknie pare materiałów do Zleceń w Osadzie", and then
// "Niech Garbarnia zajmuje się nie tylko skórami ale wszystkimi materiałami
// włącznie z łuskami żmii i podobnymi"): the tanner buys the materials of
// ordinary creatures, at any rarity, for more than the scrapper, and sells
// them, more of them and cheaper with a better relation, as Jagna does
// herbs; each at its species' own rarity, dearer with the character's
// level and less so with the relation (tanneryPrice, #261). Elites' and
// champions' trophies are not his. He also re-stitches pieces of those
// materials one rarity up, as often as the gold pays for it (stitchOffer).

import { gradeSteps, knownStack, ordinaryMaterial, parseStack, stackKey } from './crafting.js';
import { buyCeiling } from './market.js';
import { exploringHourGold } from './pvp-arena.js';
import { relationDiscount, standingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */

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
// first `stock` share of them (the last standing all), as Jagna's herbs.
// `next` names the standing that adds more, with them.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {{ goods: string[], next: { standing: string, goods: string[] } | null }}
 */
export function tanneryGoods(points, content) {
  const { stock } = tuning(content).sell;
  const standing = standingOf(points, content);
  const all = offered(content);
  /** @param {number} index */
  const countAt = (index) => Math.ceil(stock[Math.min(index, stock.length - 1)] * all.length);
  const count = countAt(standing.index);
  const more = standing.next ? all.slice(count, countAt(standing.index + 1)) : [];
  return { goods: all.slice(0, count), next: more.length > 0 ? { standing: standing.next.name, goods: more } : null };
}

// The share of the rise with the character's level that his prices take at
// `points` of the relation with him (sell.levelGrowth): all of it for a
// stranger, less the better he knows the character.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function tanneryLevelGrowth(points, content) {
  const { levelGrowth } = tuning(content).sell;
  return levelGrowth[Math.min(standingOf(points, content).index, levelGrowth.length - 1)];
}

// What a piece of `key` costs at the tanner's for a character of `level`
// (#261, the author, 11.12.2026: „Niech materiały do kupienia u Wszebora
// beda tez coraz drozsze wraz z levelem a relacja z nim niech wyhamowuje ten
// wzrost”): `margin` above the most anyone pays for it, less the standing's
// discount (287 A), as Jagna's herbs; and where `minutesPerSell` minutes of
// exploring at the character's level for each step of its rarity's `sell`
// come to more, the price rises by the standing's share of the difference
// (tanneryLevelGrowth). So it never falls below the price before #261, it
// rises with the level from about the 30th, and a better standing never
// pays more: its discount and its share are both smaller.
/**
 * @param {string} key a stack he sells, such as "viper-scales:rare"
 * @param {number} points
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {number}
 */
export function tanneryPrice(key, points, level, content) {
  const { margin, minutesPerSell } = tuning(content).sell;
  const base = buyCeiling({ kind: 'material', key }, content) * margin * (1 - relationDiscount(points, content));
  const byLevel = (minutesPerSell / 60) * content.raritiesById[parseStack(key).rarityId].sell * exploringHourGold(level, content);
  return Math.ceil(base + Math.max(0, byLevel - base) * tanneryLevelGrowth(points, content));
}

// His goods (tanneryGoods) with the price of a piece for a character of
// `level` (tanneryPrice), and the standing that adds more.
/**
 * @param {number} points
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {{ goods: { key: string, price: number }[], next: { standing: string, goods: string[] } | null }}
 */
export function tanneryStock(points, level, content) {
  const { goods, next } = tanneryGoods(points, content);
  return { goods: goods.map((key) => ({ key, price: tanneryPrice(key, points, level, content) })), next };
}

// Wszebor's Przeszywanie materiału (#258, as materials since #259; the
// author, 11.12.2026: „Niech Wszebor w Garbarni dostanie opcję Przeszywania
// materiału - coś jak Żelisław przekuwania na wyższą rzadkość, z tym, że
// Wszebor bez ograniczeń, nie jednorazowo, ale za to drogo pod względem
// złota, szczególnie kolejne przeszycia”, and then: „Wszebor miał
// przeszywać tylko materiały”): pieces of a stack he trades in
// (tannerTakes) one rarity up, as often as the gold pays for it, up to the
// top rarity, with no limit of the relation, for gold alone. A piece costs
// `minutesPerSell` minutes of exploring at the character's level for each
// step of the new rarity's `sell` (so twice as much for each rarity up), and
// `growth` times as much again for each grade the stack already stands
// above its species' own rarity (gradeSteps): a re-stitched piece's next
// stitch is the dearer. Never less than the most anyone in the game pays
// for a piece of the new stack (buyCeiling), so no stitch pays back in
// gold. `target` is the stack the pieces go to; `reason` "top": no rarity
// above.
/**
 * @param {string} key a stack he trades in, such as "viper-scales:rare"
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {{ reason: 'top' } | { next: string, target: string, steps: number, gold: number }}
 */
export function stitchOffer(key, level, content) {
  const { materialId, rarityId } = parseStack(key);
  const next = content.rarities[content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === rarityId) + 1];
  if (!next) return { reason: 'top' };
  const { minutesPerSell, growth } = tuning(content).stitch;
  const target = stackKey(materialId, next.id);
  const steps = gradeSteps(key, content);
  const gold = Math.round((minutesPerSell / 60) * next.sell * growth ** steps * exploringHourGold(level, content));
  return { next: next.id, target, steps, gold: Math.max(Math.ceil(buyCeiling({ kind: 'material', key: target }, content)), gold) };
}
