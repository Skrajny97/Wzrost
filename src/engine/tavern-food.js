// @ts-check
// Food at the Karczma: Zbylut buys what the Spiżarnia holds for more there than
// out of the bag, the better the relation the more (a player, 26.12.2026: „czy
// możemy też sprzedawać zbędne jedzenie np, w karczmie?”). He sells none: the
// author took that back the same day („jak będzie można składniki kupować to
// już będzie za łatwo”).

import { standingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */

/**
 * How much more he pays at the Karczma than out of the bag, at `points` of the relation with him.
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function foodPremium(points, content) {
  const { premium } = content.settlement.tavern;
  return premium[Math.min(standingOf(points, content).index, premium.length - 1)];
}
