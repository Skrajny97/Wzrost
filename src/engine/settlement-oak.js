// @ts-check
// The oak of the Bractwa on the Osada's board (DECISIONS.md, „Dąb Bractw w
// Osadzie”; the author, 25.12.2026): the reputation with the four Bractwa
// together ripens its acorns, one after another, and an acorn buys a
// privilege. Pure and deterministic, as the engine is.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */

/**
 * How much of an acorn `points` of reputation are, in percent, to a tenth:
 * 10 points are 5, a trade's 5 are 2.5. Every place that gives reputation
 * says it with this.
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export const acornShare = (points, content) => Math.round((points / content.settlement.oak.acorn) * 1000) / 10;
