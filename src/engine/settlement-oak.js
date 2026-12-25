// @ts-check
// The oak of the Bractwa on the Osada's board (DECISIONS.md, „Dąb Bractw w
// Osadzie”; the author, 25.12.2026, when the glade had left the game:
// „Drzewo ten dąb z Terenu Bractw można by jakoś w ładny sposób zaabsorbować
// do Osady może?”). The reputation with the four Bractwa together ripens its
// acorns, one after another; an acorn buys any of its thirty privileges, for
// good. The oak wakes at character level 100 (data/unlocks.json, `oak`; the
// author, the same evening: „zlecenia i wszystko będą dodawać do niego
// dopiero gdy postać wbije ten 100 poziom”), and the reputation from before
// does not count: its sum is kept with the Osada (`oak.from`, withReputation
// in src/server/oak.js). The acorns follow from the rest of the reputation
// and the privileges taken, so nothing else is counted apart.
//
// The numbers are data/settlement.json (`oak`), the privileges those of the
// glade's oak (data/brotherhood-place.json, `oak.leaves`; `content.oak`), but
// for one that would do nothing here (`instead`). Pure and deterministic.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, brotherhood: string, power: number, name: string, text: string }} Privilege `brotherhood`: whose bough it hangs on, or "joints" at the roots. */

/**
 * How much of an acorn `points` of reputation are, in percent, to a tenth:
 * 10 points are 5, a trade's 5 are 2.5. Every place that gives reputation
 * says it with this.
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export const acornShare = (points, content) => Math.round((points / content.settlement.oak.acorn) * 1000) / 10;

/**
 * The privileges of the Osada's oak, in the order they hang on it, each with
 * its words in the content's language.
 * @param {Content} content
 * @returns {Privilege[]}
 */
export const oakPrivileges = (content) =>
  content.oak.leaves.map((/** @type {Record<string, any>} */ { id, brotherhood, power }) => {
    const other = content.settlement.oak.instead?.[id];
    const { name, text } = other ?? content.brotherhoodWords.leaves[id];
    return { id: other?.id ?? id, brotherhood, power: other?.power ?? power, name, text };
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
 * The reputation with the four Bractwa together.
 * @param {Record<string, number> | null | undefined} reputation
 * @param {Content} content
 * @returns {number}
 */
export const reputationSum = (reputation, content) =>
  content.settlement.brotherhoods.reduce((/** @type {number} */ sum, /** @type {{ id: string }} */ { id }) => sum + Math.max(0, reputation?.[id] ?? 0), 0);

/**
 * The acorns to spend (`left`, never more than there are privileges for) and
 * how ripe the next one is, in whole percent (`share`), or null once every
 * privilege is taken and nothing ripens any more. `from`: the reputation from
 * before the oak's level, which ripens nothing.
 * @param {Record<string, number> | null | undefined} reputation
 * @param {string[] | null | undefined} taken
 * @param {Content} content
 * @param {number} [from]
 * @returns {{ left: number, share: number | null }}
 */
export function oakAcorns(reputation, taken, content, from = 0) {
  const { oak } = content.settlement;
  const points = Math.max(0, reputationSum(reputation, content) - from);
  const own = privilegesTaken(taken, content).length;
  const free = oakPrivileges(content).length - own;
  if (free === 0) return { left: 0, share: null };
  return { left: Math.min(free, Math.max(0, Math.floor(points / oak.acorn) - own)), share: Math.floor(((points % oak.acorn) / oak.acorn) * 100) };
}
