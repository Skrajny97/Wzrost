// @ts-check
// The points of the statistics as the character's row keeps them
// (characters.points), for the tools that read the live database: those
// given anew after the change of the statistics stand under `anew.points`,
// the old ones beside them (src/server/stat-points.js), so the new come
// first; a row of before the change has only its own.
/**
 * @param {any} stored characters.points, parsed
 * @returns {Record<string, number>}
 */
export const givenPoints = (stored) => stored?.anew?.points ?? stored ?? {};
