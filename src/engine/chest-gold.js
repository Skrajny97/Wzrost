// @ts-check
// The gold of the game's chests: as much as so many minutes of exploring bring at the
// character's level (the author, 2.01.2027, of the Leże Bestii on a character of level 200:
// „trzeba wiekszosc tych takich skrzyń skalować do poziomu, bo malo z tego leci”). Till then it
// grew in a straight line with the level, while what the explorations bring grows far quicker:
// a boss's chest was worth an hour and a half of them at level 17 and ten minutes at 200.
//
// The hour is the players' own (balance.rewards.exploringGold): the middle one of what a real
// exploration brought at each level, from 28 thousand reports of 31.12.2026–2.01.2027
// (tools/gold-census.mjs). Another one, explorationGold in mining.js, was measured in November,
// before the companions and much else, and at level 200 says a quarter of it; the prices and the
// rewards balanced by it (the Arena's, the Najazdy's, the orders', mining's) stay with it. The
// camp's Staw Midasa gives a share of this hour too (madeInHour in camp.js).
//
// A chest never gives less than it did: its straight line (`base`, `perLevel`) holds where that is
// more, on the first levels.

import { explorationGold } from './mining.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ base?: number, perLevel?: number, minutes?: number }} ChestGold A chest's gold in the data: the least of it by the level, and the minutes of exploring it is worth. */

/**
 * The gold an hour of exploring brings a player of `level`: straight between two measured levels,
 * and below the first or past the last in proportion to the level; never less than November's
 * measure, which is the higher on the first levels.
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function exploringGold(level, content) {
  /** @type {[number, number][]} */
  const table = content.balance.rewards.exploringGold;
  const at = table.findIndex(([to]) => level <= to);
  const [near, gold] = at === -1 ? table[table.length - 1] : table[at];
  const [from, before] = at > 0 ? table[at - 1] : [0, 0];
  const measured = at === -1 ? (gold * level) / near : before + ((gold - before) * (level - from)) / (near - from);
  return Math.max(measured, explorationGold(level, content));
}

/**
 * The gold of a chest for a character of `level`.
 * @param {ChestGold} chest
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const goldInChest = ({ base = 0, perLevel = 0, minutes = 0 }, level, content) => Math.round(Math.max(base + perLevel * level, minutes > 0 ? (minutes / 60) * exploringGold(level, content) : 0));
