// @ts-check
// What the painters of the epic skins (epic-paint.js, epic-moth.js, epic-bird.js,
// epic-glass.js, epic-storm.js and, for the road, epic-ground.js) count and draw with: the
// parts of a picture as its map numbers them, numbers that look like chance and
// are not, swells out of a table, colours as a canvas keeps them, single pixels
// on a board, and a broken line of them, as lightning goes.

// (PARTS of tools/epic-maps.py.)
export const PART = { water: 1, foam: 2, snow: 3, eyes: 4, crown: 5, lightning: 6, vein: 7, staff: 8, bolt: 9, cloud: 10, velvet: 11, amber: 12, skull: 13, feeler: 14, blade: 15, feather: 16, spot: 17, ring: 18, string: 19, bow: 20, topaz: 21, ruby: 22, amethyst: 23, sapphire: 24, violet: 25, hair: 26, billow: 27, stitch: 28, flame: 29, hem: 30, edge: 31, brand: 32, lining: 33 };
export const PARTS = 1 + Math.max(...Object.values(PART));

// How many ticks a second has, and after how many all of it comes back:
// whatever comes again and again does so a whole number of times in them.
export const TICKS = 8;
export const LOOP = 240;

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

// A gleam that slides through long hair, from the temple to the tips: how many
// pixels in a tick, how much later in each lock than in the one over it, and how
// many steps lighter the hair is so many pixels behind its head.
const SLIDES = 5.5;
const LOCK = 0.7;
const SLID = [3, 4, 5, 5, 4, 4, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1];
/** How many steps lighter a place of the hair is so many ticks after the gleam has set out. @param {number} ticks @param {number} lock from 1, the uppermost @param {number} along from the temple, in pixels */
export function slid(ticks, lock, along) {
  const behind = Math.floor((ticks - LOCK * lock) * SLIDES - along);
  return behind < 0 || behind >= SLID.length ? 0 : SLID[behind];
}

// A circle in sixty-fourths, so that a swell costs a look into a table.
export const ROUND = 64 / (2 * Math.PI);
export const SWELL = Float32Array.from({ length: 64 }, (_, step) => Math.sin(step / ROUND));

/** "rrggbb" as a canvas keeps it. @param {string} hex */
export const colour = (hex) => (0xff000000 | (Number.parseInt(hex.slice(4), 16) << 16) | (Number.parseInt(hex.slice(2, 4), 16) << 8) | Number.parseInt(hex.slice(0, 2), 16)) >>> 0;
/** "rrggbb rrggbb …". @param {string} text */
export const colours = (text) => Uint32Array.from(text.split(' '), colour);
/** How light a colour is. @param {number} one */
export const light = (one) => (one & 255) * 0.3 + ((one >>> 8) & 255) * 0.59 + ((one >>> 16) & 255) * 0.11;

/** The colour a part of the way from one to the other. @param {number} one @param {number} other @param {number} part */
export function between(one, other, part) {
  let mixed = 0xff000000;
  for (let shift = 0; shift < 24; shift += 8) mixed |= Math.round(((one >>> shift) & 255) * (1 - part) + ((other >>> shift) & 255) * part) << shift;
  return mixed >>> 0;
}
/**
 * Each colour of a ramp in the tint of another, as light as it is.
 * @param {Uint32Array} ramp
 * @param {Uint32Array} tint from its darkest to its lightest
 */
export const like = (ramp, tint) =>
  ramp.map((one) => {
    const over = tint.findIndex((other) => light(other) > light(one));
    if (over < 1) return tint[over ? tint.length - 1 : 0];
    return between(tint[over - 1], tint[over], (light(one) - light(tint[over - 1])) / (light(tint[over]) - light(tint[over - 1])));
  });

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

/**
 * A broken line, as lightning goes, the same as long as its number is.
 * @param {Board} board
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {number} number
 * @param {number} bright
 * @param {number} rim its second colour, on its right or under it; 0 for none
 * @param {number} bend how far it leaves the straight way
 */
export function jag(board, x0, y0, x1, y1, number, bright, rim, bend) {
  const tall = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  const steps = Math.max(2, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 4));
  let x = x0;
  let y = y0;
  for (let step = 1; step <= steps; step += 1) {
    const off = step === steps ? 0 : Math.round((chance(number, step, 11) - 0.5) * 2 * bend);
    const toX = Math.round(x0 + ((x1 - x0) * step) / steps) + (tall ? off : 0);
    const toY = Math.round(y0 + ((y1 - y0) * step) / steps) + (tall ? 0 : off);
    const parts = Math.max(Math.abs(toX - x), Math.abs(toY - y), 1);
    for (let part = 0; part <= parts; part += 1) {
      const nx = Math.round(x + ((toX - x) * part) / parts);
      const ny = Math.round(y + ((toY - y) * part) / parts);
      if (rim) under(board, nx + (tall ? 1 : 0), ny + (tall ? 0 : 1), rim);
      put(board, nx, ny, bright);
    }
    x = toX;
    y = toY;
  }
}
