// @ts-check
// What the painters of the epic skins (epic-paint.js, epic-moth.js and, for the
// road, epic-ground.js) count and draw with: the parts of a picture as its map
// numbers them, numbers that look like chance and are not, swells out of a
// table, colours as a canvas keeps them, and single pixels on a board.

// (PARTS of tools/epic-maps.py; all that the map has room for.)
export const PART = { water: 1, foam: 2, snow: 3, eyes: 4, crown: 5, lightning: 6, vein: 7, staff: 8, bolt: 9, cloud: 10, velvet: 11, amber: 12, skull: 13, feeler: 14, blade: 15 };
export const PARTS = 16;

/** @typedef {{ px: Uint32Array, width: number, height: number }} Board pixels as a canvas keeps them */
/** @typedef {{ wide: number, high: number, shades: Uint8Array }} Shape a small picture: of each pixel its shade, 0 for none */

/**
 * A number from 0 to 1 that hangs on these three alone.
 * @param {number} a
 * @param {number} [b]
 * @param {number} [c]
 */
export function chance(a, b = 0, c = 0) {
  let h = Math.imul(a + 0x1e3779b1, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** @param {number} value @param {number} size */
export const mod = (value, size) => ((value % size) + size) % size;
/** @param {number} value @param {number} top */
export const upTo = (value, top) => (value < 0 ? 0 : value > top ? top : value);

// A circle in sixty-fourths, so that a swell costs a look into a table.
export const ROUND = 64 / (2 * Math.PI);
export const SWELL = Float32Array.from({ length: 64 }, (_, step) => Math.sin(step / ROUND));

/** "rrggbb" as a canvas keeps it. @param {string} hex */
export const colour = (hex) => (0xff000000 | (Number.parseInt(hex.slice(4), 16) << 16) | (Number.parseInt(hex.slice(2, 4), 16) << 8) | Number.parseInt(hex.slice(0, 2), 16)) >>> 0;
/** "rrggbb rrggbb …". @param {string} text */
export const colours = (text) => Uint32Array.from(text.split(' '), colour);
/** How light a colour is. @param {number} one */
export const light = (one) => (one & 255) * 0.3 + ((one >>> 8) & 255) * 0.59 + ((one >>> 16) & 255) * 0.11;

/** A shape out of its rows, a digit for each pixel, "." for none. @param {string[]} rows @returns {Shape} */
export const shaped = (rows) => ({ wide: rows[0].length, high: rows.length, shades: Uint8Array.from(rows.join('').replaceAll('.', '0'), Number) });

/** @param {Board} board @param {number} x @param {number} y @param {number} one */
export function put({ px, width, height }, x, y, one) {
  if (x >= 0 && y >= 0 && x < width && y < height) px[y * width + x] = one;
}
/** The same where nothing is yet: behind the figure. @param {Board} board @param {number} x @param {number} y @param {number} one */
export function under({ px, width, height }, x, y, one) {
  if (x >= 0 && y >= 0 && x < width && y < height && px[y * width + x] === 0) px[y * width + x] = one;
}
