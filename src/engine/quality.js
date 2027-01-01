// @ts-check
// „Losowanie jakości” at the Pustelnik's (the author, 1.01.2027: „można
// zrobić losowanie jakości u Pustelnika w jakiś klimatyczny sposób
// dodatkowo”): the one number of an item that was drawn when it was made, its
// „Jakość” (itemRoll in items.js), drawn anew for gold and Punkty Czasu. The
// player keeps the one it had or takes the new one.
//
// How it is drawn, and how dear it is, is the author's: „Musi być droższe i
// rzadziej sie trafiać lepsze” and „pech słabnie ale pozycja startowa jest
// gorsza jak wyżej”. A found item's quality is drawn evenly, so half of them
// have 50% or more. Here a high one is rare (`power`), the first draw starts
// from nothing, and with each draw of the same item the worst there can be
// rises (`floorStep`, up to `floorMost`), while the price grows as the
// Zaklinaczka's does for an affix. The numbers are in data/settlement.json
// (hermit.quality). The item counts its own draws (`redrawn`). Pure: the
// server gives the randomness.

import { itemRoll, propertyName, upgradedItem } from './items.js';
import { word } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/** @typedef {Record<string, any>} Item An item, as the bag and the gear keep it. */
/** @typedef {{ mark: string, old: number, fresh: number }} QualityChoice A quality drawn that waits for the player's choice: the mark of its item, and the two as shares of 1. */

/**
 * How many times the quality of `item` has been drawn anew.
 * @param {Item} item
 * @returns {number}
 */
export const qualityDraws = (item) => item.redrawn?.times ?? 0;

/**
 * The worst its next draw can give, as a share of 1: nothing for the first,
 * and more with each one made.
 * @param {Item} item
 * @param {Content} content
 * @returns {number}
 */
export function qualityFloor(item, content) {
  const { floorStep, floorMost } = content.settlement.hermit.quality;
  return Math.min(floorMost, qualityDraws(item) * floorStep);
}

/**
 * What the next draw of `item` costs: gold by its level and rarity, `growth`
 * times more for each draw made, but never more than `maxGrowth` times the
 * first (as reforgeCost has it for an affix), and the same Punkty Czasu each time.
 * @param {Item} item
 * @param {Content} content
 * @returns {{ gold: number, timePoints: number }}
 */
export function qualityCost(item, content) {
  const { goldPerLevel, growth, maxGrowth, timePoints } = content.settlement.hermit.quality;
  const { sell } = content.raritiesById[item.rarity];
  return { gold: Math.round(item.level * goldPerLevel * sell * Math.min(growth ** qualityDraws(item), maxGrowth)), timePoints };
}

/**
 * Why the quality of `item` cannot be drawn now, or null: it has none (the
 * first Ranga draws none), it is the best there is, or the payment is short.
 * @param {Item} item
 * @param {{ gold: number, timePoints: number }} held
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function qualityBlock(item, held, content) {
  const roll = itemRoll(item, content);
  if (roll === null) return { code: 'no_quality', message: 'Ten przedmiot nie ma jakości do wylosowania.' };
  if (roll >= 1) return { code: 'best_quality', message: 'Ten przedmiot ma już najwyższą jakość.' };
  const cost = qualityCost(item, content);
  if (held.gold < cost.gold) return { code: 'not_enough_gold', message: 'Brakuje złota.' };
  if (held.timePoints < cost.timePoints) return { code: 'not_enough_time', message: 'Brakuje Punktów Czasu.' };
  return null;
}

/**
 * A quality drawn anew for `item`, as a share of 1. Of the whole numbers its
 * base draws from, those under the worst there can be (qualityFloor) are left
 * out, and the others come the rarer the higher they are: at `power` 1 all as
 * often, as in an item found (generateItem); at 2 three first draws in ten
 * pass the middle of the range, and one in twenty comes to 90% of it.
 * @param {Item} item One that has a quality.
 * @param {Rng} rng
 * @param {Content} content
 * @returns {number}
 */
export function drawQuality(item, rng, content) {
  const { min, max } = content.basesById[item.base].bonus;
  const { power } = content.settlement.hermit.quality;
  const least = Math.ceil((max - min) * qualityFloor(item, content) - 1e-9);
  const more = Math.min(max - min - least, Math.floor((max - min - least + 1) * rng.next() ** power));
  return (least + more) / (max - min);
}

/**
 * `item` with another quality, its main number as its base would have drawn
 * it at `share` of its range; all else of it as it was.
 * @param {Item} item One that has a quality.
 * @param {number} share
 * @param {Content} content
 * @returns {Item}
 */
export function withQuality(item, share, content) {
  const { min, max } = content.basesById[item.base].bonus;
  const more = Math.round((max - min) * share) - Math.round((max - min) * /** @type {number} */ (itemRoll(item, content)));
  if (item.damage) return { ...item, damage: { min: item.damage.min + more, max: item.damage.max + more } };
  if (item.armor !== undefined) return { ...item, armor: item.armor + more };
  return { ...item, implicit: { ...item.implicit, value: item.implicit.value + more } };
}

/**
 * The number of `item` that its quality is of, as its card writes it with its
 * upgrades, stars and gem: „Obrażenia” and „1698–2112”, or „Pancerz” and „+4593”.
 * @param {Item} item
 * @param {Content} content
 * @returns {{ label: string, text: string }}
 */
export function mainNumber(item, content) {
  const shown = upgradedItem(item, content);
  if (item.damage) return { label: word(content, 'Obrażenia'), text: `${shown.damage.min}–${shown.damage.max}` };
  const { stat, value } = item.implicit ? shown.implicit : { stat: 'armor', value: shown.armor };
  return { label: propertyName(stat, content), text: `+${value}` };
}

/**
 * One draw of the quality of `item`: the item after it, which counts the draw
 * and has the better of the two at once, and the choice left to the player
 * (QualityChoice). The choice knows the item by its `mark`, wherever it lies
 * meanwhile, and nothing is lost by leaving it for later: an item sold or
 * given away before it goes with the better one.
 * @param {Item} item One that has a quality.
 * @param {string} mark
 * @param {Rng} rng
 * @param {Content} content
 * @returns {{ item: Item, choice: QualityChoice }}
 */
export function redrawQuality(item, mark, rng, content) {
  const old = /** @type {number} */ (itemRoll(item, content));
  const fresh = drawQuality(item, rng, content);
  const better = withQuality(item, Math.max(old, fresh), content);
  return { item: { ...better, redrawn: { times: qualityDraws(item) + 1, mark } }, choice: { mark, old, fresh } };
}

/**
 * Whether `choice` waits for `item`: it is the one whose last draw left it.
 * @param {Item} item
 * @param {QualityChoice | null | undefined} choice
 * @param {Content} content
 * @returns {boolean}
 */
export const choiceOfQuality = (item, choice, content) => Boolean(choice) && item.redrawn?.mark === choice?.mark && itemRoll(item, content) !== null;
