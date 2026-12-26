// @ts-check
// The oak of the Bractwa on the Osada's board (DECISIONS.md, „Dąb Bractw w
// Osadzie”; the author, 25.12.2026, when the glade had left the game:
// „Drzewo ten dąb z Terenu Bractw można by jakoś w ładny sposób zaabsorbować
// do Osady może?”). It wakes at character level 100 (data/unlocks.json,
// `oak`), and from then on acorns ripen on it, one after another; each buys
// any of its thirty privileges, for good.
//
// What the character does for the people of the Osada ripens them, in drops
// of sap added up in the Osada's state (`oak.drops`, src/server/oak.js):
// orders and wanted posters by their worth, and every point of the relation
// that a gift, trade or an event brings (the author: „pozniej dopiero
// dochodzi dąb ze zleceń i relacji z mieszkańcami”). A resident's paid
// service brings none, so acorns are never bought. Whoever had a standing
// with the Bractwa before 0.8.85 starts with a few acorns (bonusAcorns; the
// author: „powinni mieć tylko jakiś bonus za wcześniejsza akceptację”).
//
// The numbers are data/settlement.json (`oak`), the privileges those of the
// glade's oak (data/brotherhood-place.json, `oak.leaves`; `content.oak`), but
// for one that would do nothing here (`instead`). Pure and deterministic.

import { standingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, brotherhood: string, power: number, name: string, text: string }} Privilege `brotherhood`: whose bough it hangs on, or "joints" at the roots. */

/**
 * How much of an acorn so many `drops` are, in percent, to a tenth: 50 are 5,
 * a point of a relation's one is 0.1. Every place that brings some says it
 * with this.
 * @param {number} drops
 * @param {Content} content
 * @returns {number}
 */
export const acornShare = (drops, content) => Math.round((drops / content.settlement.oak.acorn) * 1000) / 10;

/**
 * The drops an order or a poster brings, by its worth (plainWorth, or a
 * poster's `reputation` in the data).
 * @param {number} worth
 * @param {Content} content
 */
export const worthDrops = (worth, content) => worth * content.settlement.oak.worth;

/**
 * The drops a gift, a trade or an event brings, by the points of the relation
 * it gives.
 * @param {number} points
 * @param {Content} content
 */
export const relationDrops = (points, content) => points * content.settlement.oak.relation;

/**
 * The acorns a character starts with for the standings it had with the
 * Bractwa before 0.8.85 (`reputation`, which nothing adds to any more): by the
 * highest of them.
 * @param {Record<string, number> | null | undefined} reputation
 * @param {Content} content
 * @returns {number}
 */
export function bonusAcorns(reputation, content) {
  const { brotherhoods, oak } = content.settlement;
  const highest = Math.max(...brotherhoods.map((/** @type {{ id: string }} */ { id }) => standingOf(reputation?.[id] ?? 0, content).index));
  return oak.bonus[Math.min(highest, oak.bonus.length - 1)];
}

/**
 * The privileges of the Osada's oak, in the order they hang on it, each with
 * its words in the content's language.
 * @param {Content} content
 * @returns {Privilege[]}
 */
export const oakPrivileges = (content) =>
  content.oak.leaves.map((/** @type {Record<string, any>} */ { id, brotherhood, power }) => {
    const other = content.settlement.oak.instead?.[id];
    const { name, text, today, with: after, where } = other ?? content.brotherhoodWords.leaves[id];
    return { id: other?.id ?? id, brotherhood, power: other?.power ?? power, name, text, today, with: after, where };
  });

/**
 * The privileges taken that hang on the oak.
 * @param {string[] | null | undefined} taken
 * @param {Content} content
 * @returns {string[]}
 */
export const privilegesTaken = (taken, content) => {
  const own = new Set(taken ?? []);
  return oakPrivileges(content).flatMap(({ id }) => (own.has(id) ? [id] : []));
};

/**
 * The acorns to spend (`left`, never more than there are privileges for) and
 * how ripe the next one is, in whole percent (`share`), or null once every
 * privilege is taken and nothing ripens any more: of those the character
 * started with (`bonus`) and those its `drops` have ripened, without one for
 * each privilege taken.
 * @param {{ drops?: number, bonus?: number }} sap
 * @param {string[] | null | undefined} taken
 * @param {Content} content
 * @returns {{ left: number, share: number | null }}
 */
export function oakAcorns({ drops = 0, bonus = 0 }, taken, content) {
  const { acorn } = content.settlement.oak;
  const own = privilegesTaken(taken, content).length;
  const free = oakPrivileges(content).length - own;
  if (free === 0) return { left: 0, share: null };
  return { left: Math.min(free, Math.max(0, bonus + Math.floor(drops / acorn) - own)), share: Math.floor(((drops % acorn) / acorn) * 100) };
}
