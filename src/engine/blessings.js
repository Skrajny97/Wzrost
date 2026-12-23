// @ts-check
// Whether a blessing of the Ołtarz does what `kind` does: its own kind, or
// all three with the oak's Trzy błogosławieństwa.
/**
 * @param {{ kind: string }} blessing
 * @param {string} kind
 */
export const blesses = (blessing, kind) => blessing.kind === kind || blessing.kind === 'all';
