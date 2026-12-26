// @ts-check
// „Duch Gór” as he and she were drawn anew (26.12.2026): a waterfall runs off a
// ledge on the shoulder, in front a bright sheet of water in nine stripes, behind
// it a dark one, and breaks into foam on the road. How it lives (epic-paint.js);
// which stripe a pixel is of and how far down it, its map says
// (tools/epic-maps.py).
//
// On foot the water runs in the drawing already, so many rows from picture to
// picture; the light on it goes down with it, as fast as it is. Under a rider,
// who is one picture, its own stripes are taken off it and run down it the same
// way. The foam sparkles and boils over at its rim, and on foot spray leaps out of
// it and splashes on the road behind. The sun over the peaks and the glint of the
// eyes are the portrait's (epic-paint.js); nothing leaves the peaks.

import { PART, PARTS, chance, mod, put, under, upTo } from './epic-pixels.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {import('./epic-paint.js').Cells} Cells */
/** @typedef {import('./epic-pixels.js').Board} Board */

// Of the stripes these are the bright sheet, and those from here on the dark one
// behind it; how many rows each of the two falls in a tick.
const BEHIND = 10;
const FALLS = [5, 3];
const STRIPES = 64;
// After so many rows the gleams on a stripe come again, and the stripes themselves
// under a rider.
const LONG = 120;
const RUN = 40;
const CALM = 4;

// Gleams run down with the water, white at their head and thinning out behind it, a
// dark trough before each; and crests of the whole sheet, one in so many rows.
const GLEAMS = gleams();
function gleams() {
  const made = new Int8Array(STRIPES * LONG);
  for (let stripe = 0; stripe < STRIPES; stripe += 1) {
    for (let one = 0; one < 3; one += 1) {
      const head = Math.floor((one + chance(stripe, one, 101) * 0.8) * (LONG / 3));
      const long = 7 + Math.floor(chance(stripe, one, 102) * 9);
      for (let back = 0; back < long; back += 1) made[stripe * LONG + mod(head - back, LONG)] = back < long * 0.4 ? 4 : back < long * 0.7 ? 2 : 1;
      for (let on = 1; on < 3; on += 1) made[stripe * LONG + mod(head + on, LONG)] ||= -1;
    }
  }
  return made;
}
const CREST = { every: 40, long: 7 };

/**
 * The stripes of a rider's water: how light each of the two sheets is at each row,
 * and what of its own each stripe has over that, as it comes again.
 * @param {Cells} cells
 * @returns {{ rows: Float32Array, own: Float32Array }}
 */
export function stripesOf({ from, tone, a, b }) {
  const sums = new Float32Array(2 * 256);
  const many = new Uint16Array(2 * 256);
  const [first, last] = [from[PART.water], from[PART.water + 1]];
  for (let n = first; n < last; n += 1) {
    const row = (a[n] < BEHIND ? 0 : 256) + b[n];
    sums[row] += tone[n];
    many[row] += 1;
  }
  const rows = new Float32Array(2 * 256);
  for (let row = 0; row < rows.length; row += 1) {
    // (Over a few rows, so that no row of them is a step.)
    let [sum, count] = [0, 0];
    for (let near = Math.max(row & 256, row - 3); near <= Math.min(row | 255, row + 3); near += 1) [sum, count] = [sum + sums[near], count + many[near]];
    rows[row] = count ? sum / count : 0;
  }
  const own = new Float32Array(STRIPES * RUN);
  const seen = new Uint16Array(STRIPES * RUN);
  for (let n = first; n < last; n += 1) {
    const at = a[n] * RUN + (b[n] % RUN);
    own[at] += tone[n] - rows[(a[n] < BEHIND ? 0 : 256) + b[n]];
    seen[at] += 1;
  }
  for (let at = 0; at < own.length; at += 1) if (seen[at]) own[at] /= seen[at];
  // Where a stripe has none it is as at the last row that has.
  for (let at = 0; at < own.length; at += 1) if (!seen[at] && at % RUN) own[at] = own[at - 1];
  // Its streaks are long: of so many rows each takes the middle one, or a stripe
  // that slants over the pixels would come out as so many crumbs.
  const calm = own.map((_, at) => {
    const stripe = at - (at % RUN);
    const near = Array.from({ length: 2 * CALM + 1 }, (__, one) => own[stripe + mod(at + one - CALM, RUN)]).sort((one, other) => one - other);
    return near[CALM];
  });
  return { rows, own: calm };
}

/** @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Board} board */
export function paintFall({ cells, ramps, stripes }, frame, tick, seed, board) {
  const { from, at, tone, a, b } = cells;
  const { px, width } = board;
  const ramp = ramps.water;
  const top = ramp.length - 1;
  const parts = frame * PARTS;
  for (let n = from[parts + PART.water]; n < from[parts + PART.water + 1]; n += 1) {
    const sheet = a[n] < BEHIND ? 0 : 1;
    const down = b[n] - FALLS[sheet] * tick;
    const own = stripes ? Math.round(stripes.rows[256 * sheet + b[n]] + stripes.own[a[n] * RUN + mod(down, RUN)]) : tone[n];
    const gleam = (stripes ? GLEAMS[a[n] * LONG + mod(down, LONG)] >> 1 : GLEAMS[a[n] * LONG + mod(down, LONG)]) + (sheet === 0 && mod(down, CREST.every) < CREST.long ? 1 : 0);
    // Behind, in the shade, it only glimmers.
    const step = own + (sheet ? Math.min(2, gleam) : gleam);
    if (step !== tone[n]) px[at[n]] = ramp[upTo(step, top)];
  }
  // The foam as it is drawn, white here and there and blue where a bubble opens.
  for (let n = from[parts + PART.foam]; n < from[parts + PART.foam + 1]; n += 1) {
    if (a[n]) continue;
    const bubble = chance((at[n] % width) >> 1, Math.floor(at[n] / width) >> 1, (tick >> 1) + seed * 7);
    if (bubble < 0.13) px[at[n]] = ramp[top];
    else if (bubble < 0.2) px[at[n]] = ramp[upTo(tone[n] - 3, top)];
  }
}

/** The rim of the foam boils over its own dark edge, and where it hangs under a rider a pixel beyond it. @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Board} board */
export function paintRim({ place, ramps, spots }, frame, tick, seed, board) {
  const ramp = ramps.water;
  const top = ramp.length - 1;
  const { hem } = spots[frame];
  for (let n = 0; n < hem.length; n += 2) {
    const boils = chance(hem[n], tick >> 1, seed + 5);
    if (boils > 0.35) continue;
    put(board, hem[n], hem[n + 1], ramp[top - 1]);
    if (place === 'ride') under(board, hem[n], hem[n + 1] + 1, ramp[boils < 0.15 ? top : top - 2]);
  }
}

// ---- The spray ----

// A drop is in the air for so many ticks, and leaps so high.
const FLIES = 4;
const LEAPS = 9;

/** Where the drop of a step of the walk leaps out of the foam and where it comes down, in columns. @param {Int16Array} hem the foam's rim, from the left @param {number} step */
export function leapOf(hem, step) {
  const left = hem[0];
  return { out: left + 5 + Math.floor(chance(step, 61) * 14), down: left - 3 - Math.floor(chance(step, 62) * 9) };
}

/**
 * @param {Figure} figure
 * @param {number} left how many ticks before it lands
 * @param {number} step
 * @param {number} frame the picture in which it lands
 * @param {Board} board
 */
export function spray({ ramps, spots }, left, step, frame, board) {
  if (left < 1 || left > FLIES) return;
  const { hem, sole } = spots[frame];
  if (hem.length === 0) return;
  const { out, down } = leapOf(hem, step);
  const road = sole[2] + 1;
  const ramp = ramps.water;
  const top = ramp.length - 1;
  // Its head, and where it was a moment before.
  for (let late = 1; late >= 0; late -= 1) {
    const part = Math.max(0, 1 - (left + late * 0.35 - 0.5) / FLIES);
    const x = Math.round(out + (down - out) * part);
    const y = Math.round(road - 5 * (1 - part) - 4 * LEAPS * part * (1 - part));
    under(board, x, y, ramp[late ? top - 4 : top]);
    if (!late) under(board, x, y - 1, ramp[top - 2]);
  }
}

/** Whether a map is of a mountain drawn anew: its snow is told heap by heap. @param {number} heap */
export const isHeap = (heap) => heap > 0;
