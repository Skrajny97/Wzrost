// @ts-check
// „Ostatnie Cięcie” (epic-paint.js), a god and a goddess of death in a mask of bone.
// The torn hem of the coat is black fire, and it really burns: its tongues climb and
// lick, a crimson edge runs along them, they tear off and go out, and flakes of ash
// with a glowing rim fly up behind the back. On a portrait the same fire stands on
// the blade.
//
// Every six seconds the mask wakes, and everything answers it in its order. The red
// of the eye flares and the red line lights from the brow down; the red runs on
// through the hair to its tips; the fire holds its breath, and a gust goes through it
// from the coat's nearest fold to its farthest, in which it stands twice as high,
// with a glowing heart, and lights the cloth beside it. Last comes the cut: on a
// portrait a white-hot line along the blade, from the hilt to the point, that leaves
// red behind it; on the way a crescent in the air behind the back, which comes down
// on the road and gashes it, and never goes over the next one in the line (paintCut).
// What the steps burn into the road is epic-ground.js's.
//
// The fire is no drawing of eight pictures: it is laid anew at every tick, out of
// tongues that each have a spot they rise from (the map's, tools/epic-maps.py), a
// life and a way, and of the drawn fire, which waves. Only when all of them lie
// there does a pixel know whether it is an edge, and is crimson, or within, and is
// black. Behind the figure the tongues go where nothing else is; over the cloth only
// those that climb it.

import { LOOP, PART, PARTS, SWELL, between, chance, colours, mod, shaped, slid, under, upTo } from './epic-pixels.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {import('./epic-paint.js').Place} Place */
/** @typedef {import('./epic-pixels.js').Board} Board */

// The red of the fire from a dying ember (0) over the crimson of its edge (4) and the
// red of the eye (6) to the white of the bone (9), and its black: itself, and what is
// seen of its heart while it is calm.
const RED = colours('290a0a 441013 6b1b22 821c28 a01e30 ed120e faf7f2');
export const BLAZE = Uint32Array.of(...RED.subarray(0, 5), between(RED[4], RED[5], 0.5), RED[5], between(RED[5], RED[6], 0.3), between(RED[5], RED[6], 0.66), RED[6]);
export const COAL = colours('060101 1b0303');
const WHITE = BLAZE.length - 1;
/** @param {number} level */
const blaze = (level) => BLAZE[upTo(level, WHITE)];
// What the cloth and the hair turn to in its light: as light as they are (like).
export const BLUSH = colours('290a0a 6b1b22 a01e30 c9564f e79a90 f6d5cd faf7f2');
export const SHEEN = colours('060101 290a0a 6b1b22 a01e30 ed120e f4716a');

// ---- When ----

/** One waking of the mask to so many ticks: as many as after which the steps and their marks come back (epic-paint.js STEPS). */
export const WAKES = 48;
// When in it each thing begins.
const AT = { eye: 8, line: 9, hair: 8, gust: 13, blade: 21, cut: 24 };
// After so many ticks the gleam has left the tips of the longest hair (slid).
const GLEAMS = 18;
/** Two side by side do not flare up together, but in step with it. @param {number} seed */
export const ahead = (seed) => mod(16 * seed + (mod(seed, 6) > 2 ? 8 : 0), WAKES);
// The gust goes so many pixels in a tick through the coat, the light so many along the blade.
const FAST = 6;
const RUNS = 22;
// How high the tongues stand in the last ticks before the gust and from then on, and how
// hot the fire is in it: the heart of a tongue so many steps of its red, the edge half of them more.
const BREATH = [0.65, 0.7, 0.8];
const POWER = [1.5, 1.9, 2, 1.9, 1.75, 1.6, 1.45, 1.3, 1.2, 1.1];
const HEAT = [5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 1];
/** How many ticks ago the gust came to a place, less than none before it. @param {number} now @param {number} far from the coat's nearest fold, or from the hilt @param {number | boolean} blade */
const blown = (now, far, blade) => Math.floor(blade ? now - AT.blade - far / RUNS : now - AT.gust - far / FAST);
/** How hot it is there then. (Never a look beside the list: one costs as much as many into it.) @param {number} since */
const heatAt = (since) => (since >= 0 && since < HEAT.length ? HEAT[since] : 0);

// ---- Where ----

// What the map says of a place in the fire (PART.flame): in its lowest bits the number of
// the spot it is a part of, 32 more on the blade, 64 more where the figure itself is
// behind it; and then how far it is from the coat's nearest fold, or from the hilt.
const SPOT = 31;
const BLADE = 32;
const BEFORE = 64;
// From this spot on they are the blade's, whose tongues go no higher than this row.
const ON_BLADE = 24;
const OVER_BLADE = 3.5;
// What each pixel of a picture is to the fire: the sky behind the figure, drawn fire
// before the sky and before the figure, cloth it may climb, and what it never covers.
const [SKY, FREE, KEPT, CLOTH, BODY] = [0, 1, 2, 3, 4];

/**
 * What the painter needs to know of each picture before it: what its pixels are to
 * the fire, and where the spots are the tongues rise from, each with its x, its y
 * and how far it is from the fold.
 * @param {Pick<Figure, 'cells' | 'base' | 'width' | 'height' | 'frames'>} figure
 * @returns {{ grounds: Uint8Array[], spots: Float32Array[], reach: number }} `reach`: how far from the fold the farthest of the coat is
 */
export function fireOf({ cells, base, width, frames }) {
  const { from, at, a, b } = cells;
  const grounds = base.map((picture) => Uint8Array.from(picture, (one) => (one ? BODY : SKY)));
  const spots = base.map(() => new Float32Array(3 * (SPOT + 1)).fill(NaN));
  const many = base.map(() => new Uint8Array(SPOT + 1));
  let reach = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    const parts = frame * PARTS;
    const sums = new Float32Array(3 * (SPOT + 1));
    for (let n = from[parts + PART.flame]; n < from[parts + PART.flame + 1]; n += 1) {
      grounds[frame][at[n]] = a[n] & BEFORE ? KEPT : FREE;
      if (!(a[n] & BLADE)) reach = Math.max(reach, b[n]);
      const spot = a[n] & SPOT;
      many[frame][spot] += 1;
      [at[n] % width, Math.floor(at[n] / width), b[n]].forEach((value, k) => (sums[3 * spot + k] += value));
    }
    for (let n = from[parts + PART.hem]; n < from[parts + PART.hem + 1]; n += 1) {
      grounds[frame][at[n]] = CLOTH;
      reach = Math.max(reach, b[n]);
    }
    for (let n = 3; n < sums.length; n += 1) if (many[frame][Math.floor(n / 3)]) spots[frame][n] = sums[n] / many[frame][Math.floor(n / 3)];
  }
  // Where a hand hides most of a spot in one of the pictures, it is as far from where it
  // is in the others as the rest of the coat is then: a tongue must not blink.
  if (frames > 1) {
    const whole = Uint8Array.from({ length: SPOT + 1 }, (_, spot) => Math.max(...many.map((one) => one[spot])));
    const seen = (/** @type {number} */ frame, /** @type {number} */ spot) => spot > 0 && many[frame][spot] > whole[spot] * 0.6;
    const mean = (/** @type {number[]} */ list) => list.reduce((sum, one) => sum + one, 0) / Math.max(1, list.length);
    const usual = Array.from({ length: spots[0].length }, (_, n) => mean(spots.filter((__, frame) => seen(frame, Math.floor(n / 3))).map((one) => one[n])));
    spots.forEach((own, frame) => {
      const [dx, dy] = [0, 1].map((k) => mean(Array.from(whole, (_, spot) => spot).filter((spot) => seen(frame, spot)).map((spot) => own[3 * spot + k] - usual[3 * spot + k])));
      for (let spot = 1; spot <= SPOT; spot += 1) if (whole[spot] && !seen(frame, spot)) own.set([usual[3 * spot] + dx, usual[3 * spot + 1] + dy, usual[3 * spot + 2]], 3 * spot);
    });
  }
  return { grounds, spots, reach };
}

// ---- The tongues ----

/**
 * A tongue: the spot it rises from, how long it is and how wide at its root, in
 * pixels, how many ticks it lives and how far it is ahead of the others in that; the
 * way it sets off in and how that bends, as parts of its length.
 * @typedef {{ spot: number, long: number, wide: number, life: number, late: number, wayX: number, wayY: number, bendX: number, bendY: number }} Tongue
 */
/** Tongues that set off in one way, some rising more. @param {[number, number]} way @param {[number, number]} bend @param {number[][]} list @returns {Tongue[]} */
const streaming = ([wayX, y], [bendX, bendY], list) => list.map(([spot, long, wide, life, late, rise = 0]) => ({ spot, long, wide, life, late, wayX, wayY: y - rise, bendX, bendY }));
/** Each with a way of its own. @param {number[][]} list @returns {Tongue[]} */
const standing = (list) => list.map(([spot, long, wide, life, late, wayX, wayY, bendX = 0, bendY = -0.1]) => ({ spot, long, wide, life, late, wayX, wayY, bendX, bendY }));

// Behind the drawn fire, in the midst of it, and on the cloth, towards the hip. On foot
// they stream away behind and bend upwards, in the saddle the wind presses them lower,
// and on a portrait they stand up on both sides; on the blade they lean to the hilt.
// `roof`: the row none goes over, a portrait's under its blade; the blade has its own.
/** @type {Record<Place, { behind: Tongue[], amid: Tongue[], climbing: Tongue[], waveX: number, waveY: number, roof: number }>} */
const FIRE = {
  walk: {
    behind: streaming([-0.85, -0.25], [0.15, -0.75], [[1, 25, 4.8, 12, 0, 0.45], [3, 24, 4.6, 16, 3, 0.3], [2, 20, 4, 10, 3, 0.5], [4, 20, 3.8, 15, 4], [5, 16, 3.4, 12, 9, 0.1], [6, 15, 3.2, 10, 7], [7, 13, 3, 12, 2], [8, 10, 2.6, 10, 5]]),
    amid: streaming([-0.85, -0.25], [0.15, -0.75], [[17, 17, 3.4, 15, 1, 0.3], [18, 14, 3.2, 12, 7], [19, 13, 3, 12, 3, 0.4]]),
    climbing: streaming([0.72, -0.6], [0, -0.1], [[10, 10, 2.2, 12, 2], [11, 12, 2.4, 15, 7], [12, 9, 2, 12, 9], [13, 9, 1.9, 15, 12]]),
    waveX: 0.6,
    waveY: 0.8,
    roof: 3,
  },
  ride: {
    behind: streaming([-0.95, -0.1], [0.1, -0.5], [[1, 24, 4.6, 12, 0, 0.35], [2, 22, 4, 10, 5, 0.2], [3, 22, 4.4, 16, 3, 0.15], [4, 19, 3.6, 15, 3], [5, 16, 3.4, 10, 2], [7, 13, 3, 12, 6], [8, 10, 2.6, 10, 9]]),
    amid: streaming([-0.95, -0.1], [0.1, -0.5], [[15, 16, 3.4, 12, 3, 0.2], [16, 14, 3.2, 15, 7], [18, 12, 2.8, 12, 1]]),
    climbing: streaming([0.5, -0.85], [0, 0], [[10, 9, 1.9, 12, 2], [11, 10, 2, 15, 7], [12, 8, 1.8, 12, 9], [13, 8, 1.7, 15, 12]]),
    waveX: 0.4,
    waveY: 0.9,
    roof: 3,
  },
  portrait: {
    behind: standing([
      [1, 27, 4.2, 12, 0, -0.1, -0.95, -0.1], [3, 22, 4, 15, 9, -0.35, -0.9, 0.4], [2, 18, 3.6, 10, 4, -0.15, -0.9, 0.2], [5, 16, 3.4, 12, 7, -0.5, -0.8, 0.5],
      [10, 27, 4, 12, 5, 0.05, -0.95, 0.15], [12, 23, 4.2, 15, 2, 0.35, -0.9, -0.35], [11, 18, 3.6, 10, 8, -0.1, -0.95, 0.2], [14, 17, 3.4, 12, 11, 0.5, -0.8, -0.5],
      [24, 11, 3, 10, 2, -0.2, -0.9, 0.1], [25, 11, 3.2, 12, 6, -0.3, -0.9, 0.1], [26, 12, 3.2, 10, 0, -0.45, -0.8, 0.2], [27, 11, 3.4, 12, 5, -0.55, -0.7, 0.1], [28, 10, 3, 10, 7, -0.6, -0.65, 0.1, 0], [29, 10, 3.2, 12, 1, -0.6, -0.65, 0, 0], [30, 11, 3, 10, 4, -0.55, -0.7, 0.1, 0],
    ]),
    amid: standing([[7, 15, 3.4, 12, 3, -0.2, -0.9, 0.1], [9, 13, 3, 15, 10, -0.2, -0.9, -0.1], [17, 17, 3.4, 15, 11, 0.1, -0.95, 0.15], [18, 14, 3.2, 12, 2, 0.2, -0.9, 0.1]]),
    climbing: standing([[20, 11, 2, 12, 2, 0.45, -0.85, 0, 0], [21, 11, 2, 15, 9, 0.35, -0.9, 0.1, 0], [22, 12, 2.2, 12, 5, -0.3, -0.9, 0, 0], [23, 12, 2.2, 15, 1, -0.35, -0.9, 0, 0]]),
    waveX: 1,
    waveY: 0,
    roof: 31,
  },
};

// The fire as it is laid: of each pixel the tongue it is of, the later over the earlier
// (1 and more; the drawn fire is one of them), and what else there is to know of it. The
// last three bits are the heat of the drawn fire, where it is another at every place; of
// a tongue it is one (heats).
const laid = new Uint8Array(192 * 192);
const known = new Uint8Array(192 * 192);
const heats = new Uint8Array(64);
// So far within a tongue that it has a heart there, three rings of it; above its root,
// where its edge is seen before the fire behind it, and near its tip, which is cooler;
// a crimson line of the drawing.
const [INNER, HEART, CORE, HIGH, TIP] = [1, 2, 4, 8, 16];
const LINE = HEART | CORE;
const HEARTS = [1.4, 2.1, 3.2];
// How a tongue narrows from its root to its tip, in sixty-fourths of its length.
const TAPER = Float32Array.from({ length: 65 }, (_, part) => (1 - part / 64) ** 0.6);
// From where to where in each row there is any of it, and the row none goes under.
const starts = new Uint8Array(192);
const ends = new Uint8Array(192);
let lowest = 0;
// The rows it lay in the last time, whoever's it was.
let laidFrom = 0;
let laidTo = laid.length;

/** A round piece of a tongue. @param {number} width of the board @param {number} x @param {number} y @param {number} r @param {number} tongue @param {number} bits */
function piece(width, x, y, r, tongue, bits) {
  const top = Math.max(1, Math.ceil(y - r));
  const bottom = Math.min(lowest, Math.floor(y + r));
  for (let row = top; row <= bottom; row += 1) {
    const half = Math.sqrt(r * r - (row - y) * (row - y));
    const left = Math.max(1, Math.ceil(x - half));
    const right = Math.min(width - 2, Math.floor(x + half));
    if (left < starts[row]) starts[row] = left;
    if (right > ends[row]) ends[row] = right;
    const last = row * width + right;
    for (let n = row * width + left; n <= last; n += 1) {
      if (laid[n] === tongue) known[n] |= bits;
      else {
        laid[n] = tongue;
        known[n] = bits;
      }
    }
  }
}

/**
 * Lays one tongue as it is at a tick. It grows out of its spot to its whole length;
 * then it narrows at its root, lets go of it and is drawn up into its tip, a drop of
 * fire that gets smaller, until the next one sets off; and a wave runs up it.
 * @param {Board} board
 * @param {Tongue} one
 * @param {Float32Array} spots of the picture
 * @param {number} tick
 * @param {number} now within the waking
 * @param {number} seed
 * @param {number} tongue its number
 * @param {number} roof
 */
function lay({ width }, { spot, long, wide, life, late, wayX, wayY, bendX, bendY }, spots, tick, now, seed, tongue, roof) {
  const x0 = spots[3 * spot];
  const y0 = spots[3 * spot + 1];
  if (Number.isNaN(x0)) return;
  const age = (((tick + late) % life) + 0.5) / life;
  const own = chance(spot, Math.floor(((tick + late) % LOOP) / life), seed + 7);
  const blade = spot >= ON_BLADE;
  const since = blown(now, spots[3 * spot + 2], blade);
  const power = since >= POWER.length || since < -BREATH.length ? 1 : since < 0 ? BREATH[-1 - since] : POWER[since];
  const heat = heatAt(since);
  heats[tongue] = heat;
  const tall = Math.min(long * (0.8 + 0.4 * own) * power, ((blade ? OVER_BLADE : roof) - y0) / (wayY + bendY));
  const grown = Math.min(1, age * 2.3);
  const end = grown * (2 - grown);
  const start = age < 0.5 ? 0 : 0.95 * (2 * age - 1) ** 1.4;
  const broad = wide * power ** 0.4 * (1 - 0.45 * start);
  // (The coat's has no outer ring, and while it is calm no inner one: burn.)
  const outer = blade ? 0 : 1;
  const inner = blade || heat ? HEARTS.length : 2;
  for (let s = start; s <= end; ) {
    const sway = 0.14 * tall * s * SWELL[Math.round((s * 0.9 - tick / 6 + own) * 64) & 63];
    const x = x0 + tall * (s * wayX + s * s * bendX) - sway * wayY;
    const y = y0 + tall * (s * wayY + s * s * bendY) + sway * wayX;
    const part = (s - start) / Math.max(0.05, end - start);
    const r = Math.max(0.5, broad * TAPER[Math.floor(part * 64)] * (start > 0 ? Math.min(1, 0.45 + 2.5 * part) : 1));
    const bits = (s > 0.4 ? HIGH : 0) | (part > 0.55 ? TIP : 0);
    if (r < 0.75) piece(width, Math.round(x), Math.round(y), 0, tongue, bits);
    else piece(width, x, y, r, tongue, bits);
    for (let ring = outer; ring < inner && r > HEARTS[ring]; ring += 1) piece(width, x, y, r - HEARTS[ring], tongue, 1 << ring);
    s += Math.max(0.7, 0.6 * r) / Math.max(1, tall);
  }
}

// At a tick, of all that is so far from the coat's nearest fold: how hot the fire is there,
// and how far what is drawn of it is moved, across and down.
const hot = new Uint8Array(128);
const across = new Int8Array(128);
const down = new Int8Array(128);
/**
 * Lays the drawn fire: it waves, the more the farther it is from the cloth, and what
 * of it is before the figure itself stays where it is.
 * @param {Figure} figure
 * @param {number} reach
 * @param {number} frame
 * @param {number} tick
 * @param {number} now
 * @param {Uint8Array} ground
 * @param {Uint32Array} px
 * @param {number} tongue
 */
function layDrawn({ cells: { from, at, a, b }, place, width, height }, reach, frame, tick, now, ground, px, tongue) {
  const { waveX, waveY } = FIRE[place];
  for (let far = 0; far <= reach; far += 1) {
    const wave = 2.6 * upTo((far - 12) / 26, 1.2) * SWELL[Math.round((far / 22 - tick / 6) * 64) & 63];
    across[far] = Math.round(wave * waveX);
    down[far] = Math.round(wave * waveY);
  }
  const last = from[frame * PARTS + PART.flame + 1];
  for (let n = from[frame * PARTS + PART.flame]; n < last; n += 1) {
    const blade = a[n] & BLADE;
    const one = px[at[n]];
    const crimson = (one & 255) > ((one >>> 8) & 255) + 50;
    const free = ground[at[n]] === FREE;
    if (free) px[at[n]] = 0;
    const waves = free && !blade;
    const x = (at[n] % width) + (waves ? across[b[n]] : 0);
    const y = Math.floor(at[n] / width) + (waves ? down[b[n]] : 0);
    if (x < 1 || y < 1 || x > width - 3 || y > height - 2) continue;
    const bits = (blade ? heatAt(blown(now, b[n], true)) : hot[b[n]]) << 5;
    // (A line of a portrait's is too short to wave, but on the blade it is the heart.)
    laid[y * width + x] = tongue;
    known[y * width + x] = bits | (!crimson ? 0 : blade ? LINE | INNER : place === 'portrait' ? 0 : LINE);
    // No holes where it stretches, nor near the cloth.
    const beside = y * width + x + 1;
    if (laid[beside] !== tongue) {
      laid[beside] = tongue;
      known[beside] = bits;
    }
    if (waves && b[n] < 26 && laid[at[n]] !== tongue) {
      laid[at[n]] = tongue;
      known[at[n]] = bits;
      const column = at[n] % width;
      const row = Math.floor(at[n] / width);
      if (column < starts[row]) starts[row] = column;
      if (column > ends[row]) ends[row] = column;
    }
    if (x < starts[y]) starts[y] = x;
    if (x + 1 > ends[y]) ends[y] = x + 1;
  }
}

/**
 * A figure of fire at a tick, with what leaves it.
 * @param {Figure} figure
 * @param {number} frame
 * @param {number} tick within the loop
 * @param {{ seed: number, marks: boolean, cut: boolean, near: boolean }} how `marks`: whether the cut comes down on the road; `cut`: whether it is drawn here, and not by itself (paintCut); `near`: whether the next one is close behind
 * @param {Board} board
 */
export function paintFire(figure, frame, tick, { seed, marks, cut, near }, board) {
  const { cells, place, ramps, fire, width, height } = figure;
  if (!fire) return;
  const { from, at, tone, a, b } = cells;
  const { px } = board;
  const now = mod(tick + ahead(seed), WAKES);
  const ground = fire.grounds[frame];
  const spots = fire.spots[frame];
  const { behind, amid, climbing, roof } = FIRE[place];
  const part = frame * PARTS;

  const { blush, flush, sheen } = ramps;
  if (now < AT.gust || now >= AT.gust + HEAT.length + fire.reach / FAST) hot.fill(0);
  else {
    for (let far = 0; far <= fire.reach; far += 1) hot[far] = heatAt(blown(now, far, false));
    // The light of the fire on the cloth, as far as it is hot.
    for (let n = from[part + PART.hem], end = from[part + PART.hem + 1]; n < end; n += 1) {
      const lit = 2 * hot[b[n]] - a[n];
      if (lit > 0) px[at[n]] = lit > 4 ? blush[upTo(tone[n] - 2, blush.length - 1)] : lit > 2 ? blush[upTo(tone[n] - 1, blush.length - 1)] : flush[tone[n]];
    }
  }

  // Only what was laid the last time has to go.
  laid.fill(0, laidFrom, laidTo);
  starts.fill(width);
  ends.fill(0);
  lowest = height - 2;
  let tongue = 0;
  for (let n = 0; n < behind.length; n += 1) {
    // (Those on the blade are one fire.)
    if (behind[n].spot <= ON_BLADE) tongue += 1;
    lay(board, behind[n], spots, tick, now, seed, tongue, roof);
  }
  const drawn = (tongue += 1);
  layDrawn(figure, fire.reach, frame, tick, now, ground, px, drawn);
  for (let n = 0; n < amid.length; n += 1) lay(board, amid[n], spots, tick, now, seed, (tongue += 1), roof);
  const cloth = tongue + 1;
  for (let n = 0; n < climbing.length; n += 1) lay(board, climbing[n], spots, tick, now, seed, (tongue += 1), roof);
  // Above this row the drawn fire is the blade's, and its tongues are the last of those behind.
  const blade = place === 'portrait' ? spots[3 * ON_BLADE + 1] + 6 : 0;
  burn(px, width, ground, tick, drawn, cloth, blade);
  let highest = 1;
  while (highest < lowest && ends[highest] === 0) highest += 1;
  laidFrom = highest * width;
  laidTo = (lowest + 1) * width;

  for (let n = from[part + PART.lining], end = from[part + PART.lining + 1]; n < end; n += 1) {
    const heat = heatAt(blown(now, b[n], false) + 2);
    const wave = SWELL[Math.round((Math.floor(at[n] / width) / 14 + tick / 8) * 64) & 63];
    px[at[n]] = BLAZE[Math.min(6, upTo(2 + heat + (wave > 0.6 ? 1 : wave < -0.6 ? -1 : 0), WHITE))];
  }
  wake(figure, frame, now, px);
  if (now >= AT.hair && now < AT.hair + GLEAMS) {
    for (let n = from[part + PART.hair], end = from[part + PART.hair + 1]; n < end; n += 1) {
      const more = slid(now - AT.hair, a[n], b[n]);
      if (more) px[at[n]] = sheen[upTo(tone[n] + more, sheen.length - 1)];
    }
  }
  ash(figure, tick, now, seed, board);
  if (place === 'portrait') edge(figure, now, board);
  else if (cut) crescent(CRESCENT[place][near ? 'near' : 'far'], figure.room, now - AT.cut, seed, marks, board);
}

/** The tick of a waking at which the cut falls, and for how many it is seen. @param {number} seed */
export const cutOf = (seed) => ({ from: mod(AT.cut - ahead(seed), WAKES), ticks: CUTS.length });

/**
 * The cut on the way by itself, on a board as large as the figure's: one in a line of
 * others has it behind them all (epic-fx.js).
 * @param {Figure} figure of one on foot
 * @param {number} age how many ticks ago it fell
 * @param {{ seed: number, marks: boolean, near: boolean }} how
 * @param {Board} board
 */
export function paintCut({ room }, age, { seed, marks, near }, board) {
  board.px.fill(0);
  crescent(CRESCENT.walk[near ? 'near' : 'far'], room, age, seed, marks, board);
}

/**
 * All that is laid, as it looks: an edge crimson, brighter below and behind, with a
 * brighter light that runs up along it; within it black, and in the gust with a heart.
 * The fire on the blade is the other way round: crimson within and its tips black.
 * @param {Uint32Array} px
 * @param {number} width
 * @param {Uint8Array} ground
 * @param {number} tick
 * @param {number} drawn the number of the drawn fire
 * @param {number} cloth from which number on a tongue is on the cloth
 * @param {number} blade the row over which that is the blade's, none where there is no blade
 */
function burn(px, width, ground, tick, drawn, cloth, blade) {
  for (let y = 1; y <= lowest; y += 1) {
    for (let n = y * width + starts[y], end = y * width + ends[y]; n <= end; n += 1) {
      const one = laid[n];
      if (one === 0) continue;
      const where = ground[n];
      if (where === BODY || (where === CLOTH && one < cloth)) continue;
      const bits = known[n];
      const heat = one === drawn ? bits >> 5 : heats[one];
      // So far within a tongue there is no edge of anything.
      if (bits & HEART && one !== drawn && !(blade && one === drawn - 1)) {
        px[n] = heat ? blaze(heat + (bits & CORE ? 2 : 0) - (bits & TIP ? 2 : 1)) : COAL[1];
        continue;
      }
      const open = (laid[n - 1] === 0 && ground[n - 1] !== BODY ? 2 : 0) || (laid[n + width] === 0 && ground[n + width] !== BODY ? 2 : 0) || (laid[n + 1] === 0 && ground[n + 1] !== BODY ? 1 : 0) || (laid[n - width] === 0 && ground[n - width] !== BODY ? 1 : 0);
      if (blade && (one === drawn ? y < blade : one === drawn - 1)) {
        const red = bits & CORE ? 4 : bits & HEART ? 3 : bits & INNER ? 2 : 0;
        px[n] = open ? (heat > 1 ? blaze(heat - 1) : COAL[0]) : blaze(red + heat - (bits & TIP ? 2 : 0));
        continue;
      }
      let level = -1;
      if (open) level = 2 + open + (heat >> 1);
      else if (one === drawn) level = (bits & LINE) === LINE ? 3 + (heat >> 1) : -1;
      else if (bits & HIGH && ((laid[n - 1] && laid[n - 1] < one) || (laid[n + 1] && laid[n + 1] < one) || (laid[n - width] && laid[n - width] < one) || (laid[n + width] && laid[n + width] < one))) level = 1 + ((heat + 1) >> 1);
      if (level > 2) {
        const runs = (n - y * width + 2 * y + 10 * tick) % 60;
        level += runs < 8 ? 2 : runs < 16 ? 1 : 0;
      }
      px[n] = level >= 0 ? blaze(level) : COAL[0];
    }
  }
}

// ---- The mask and the blade ----

// How red the eye is at each tick after it has woken, and the hollow round it; its
// heart is white for a moment.
const EYE = [6, 7, 7, 7, 6, 6, 6, 6, 6, 6, 6, 5, 5, 4];
const HOLLOW = [1, 3, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1];

/** The eye flares, and after it the line lights from its top, so many rows in a tick, and cools. @param {Figure} figure @param {number} frame @param {number} now @param {Uint32Array} px */
function wake({ cells: { from, at, a } }, frame, now, px) {
  const age = now - AT.eye;
  if (age < 0) return;
  for (let n = from[frame * PARTS + PART.eyes]; n < from[frame * PARTS + PART.eyes + 1] && age < EYE.length; n += 1) {
    if (a[n] !== 2) px[at[n]] = BLAZE[a[n] === 3 && age < 4 ? WHITE - (age === 0 || age === 3 ? 1 : 0) : EYE[age]];
    else if (age < HOLLOW.length) px[at[n]] = BLAZE[HOLLOW[age]];
  }
  for (let n = from[frame * PARTS + PART.brand]; n < from[frame * PARTS + PART.brand + 1]; n += 1) {
    const past = (now - AT.line + 1) * 2 - a[n];
    if (past > 0 && past < 28) px[at[n]] = BLAZE[past < 4 ? 7 : past < 18 ? 6 : past < 24 ? 5 : 4];
  }
}

// How hot the blade's edge is at each tick after the light has come there, and the
// star on its point when it leaves it: how far its arms reach.
const COOLS = [WHITE, WHITE, WHITE, 8, 7, 6, 5, 4];
const STAR = [3, 6, 4, 2];

/** The cut on a portrait. @param {Figure} figure @param {number} now @param {Board} board */
function edge({ cells: { from, at, a }, width }, now, board) {
  if (now < AT.blade - 1) return;
  // (`point`: the pixel farthest from the hilt.)
  let point = from[PART.edge];
  for (let n = point; n < from[PART.edge + 1]; n += 1) {
    const age = Math.floor(now - AT.blade - a[n] / RUNS) + 1;
    if (age >= 0 && age < COOLS.length) board.px[at[n]] = BLAZE[COOLS[age]];
    if (a[n] > a[point]) point = n;
  }
  if (now < AT.cut || now >= AT.cut + STAR.length) return;
  const reach = STAR[now - AT.cut];
  const x = at[point] % width;
  const y = Math.floor(at[point] / width);
  for (let arm = reach; arm > 0; arm -= 1) {
    const tint = blaze(WHITE - Math.floor((arm * 4) / reach));
    for (const side of [-1, 1]) {
      aside(board, x + side * arm, y, tint);
      aside(board, x, y + side * Math.round(arm * 0.8), tint);
    }
  }
}

// ---- What leaves the figure ----

/** Behind the figure, and never on the rim of the board, where it would look cut off. @param {Board} board @param {number} x @param {number} y @param {number} one */
function aside(board, x, y, one) {
  if (x > 0 && y > 0 && x < board.width - 1) under(board, x, y, one);
}

// How many flakes are in the air and for how many ticks each, which way the wind takes
// them in one, the spots they come from, and how many the gust tears off at once.
// (On a portrait those of the one side keep to it, and those of the other: sideOf.)
/** @type {Record<Place, { many: number, life: number, windX: number, windY: number, spots: number[], torn: number }>} */
const ASH = {
  walk: { many: 9, life: 20, windX: -2, windY: -2.7, spots: [1, 2, 3, 4, 5], torn: 10 },
  ride: { many: 8, life: 15, windX: -2.6, windY: -2.1, spots: [1, 2, 3, 4], torn: 9 },
  portrait: { many: 12, life: 24, windX: 0, windY: -2.6, spots: [1, 3, 2, 5, 10, 12, 11, 14], torn: 12 },
};
/** @param {Place} place @param {number} spot */
const sideOf = (place, spot) => (place !== 'portrait' ? 0 : spot < 10 ? -1 : 1);
// A flake as it burns away: its rim on the side it glows (1), on the other (2), and
// the ash in it (3). Each as its pixels, one after another: how far across, how far down
// and which of the three; and the same turned over.
const FLAKE = [['.112.', '13332', '2332.', '.22..'], ['.11.', '1332', '.322'], ['.12', '132', '22.'], ['11', '32'], ['12'], ['1']].map(shaped).map(({ wide, shades }) => [false, true].map((over) => Int8Array.from(Array.from(shades).flatMap((shade, n) => (shade ? [over ? wide - 1 - (n % wide) : n % wide, Math.floor(n / wide), shade] : [])))));
// How bright a spark of the gust is at each tick.
const SPARK = [8, 8, 7, 7, 6, 6, 5, 5, 3, 3];

/** @param {Figure} figure @param {number} tick @param {number} now @param {number} seed @param {Board} board */
function ash({ place, fire, frames }, tick, now, seed, board) {
  const { many, life, windX, windY, spots: from, torn } = ASH[place];
  if (!fire) return;
  for (let one = 0; one < many; one += 1) {
    const since = tick + Math.floor((one * life) / many) + ((one * 7 + seed) % 3);
    const age = since % life;
    const turn = Math.floor((since % LOOP) / life);
    // (One number, and two more out of its last places.)
    const own = chance(one, turn, seed + 83);
    const other = (own * 64) % 1;
    const spot = from[Math.floor(((own * 4096) % 1) * from.length)];
    const spots = fire.spots[(tick - age + LOOP) % frames];
    const x = spots[3 * spot] + (windX * (0.7 + 0.6 * own) + 0.35 * other * sideOf(place, spot)) * age + 2 * SWELL[Math.round((age / 8 + own) * 64) & 63];
    const y = spots[3 * spot + 1] - 2 - 8 * other + windY * (0.75 + 0.5 * other) * age;
    const old = age / life;
    // It turns over as it flies.
    const flake = FLAKE[Math.min(FLAKE.length - 1, (own < 0.45 ? 0 : own < 0.85 ? 1 : 2) + Math.floor(old * 4.2))][(Math.floor(age / 3) + one) & 1];
    const hot = old < 0.25 ? 6 : old < 0.5 ? 5 : old < 0.75 ? 4 : old < 0.9 ? 3 : 1;
    const left = Math.round(x);
    const top = Math.round(y);
    for (let n = 0; n < flake.length; n += 3) aside(board, left + flake[n], top + flake[n + 1], flake[n + 2] === 3 ? COAL[0] : blaze(hot - (flake[n + 2] === 2 ? 2 : 0)));
  }
  for (let one = 0; one < torn; one += 1) {
    const spot = from[one % from.length];
    const age = now - AT.gust - 1 - Math.floor(fire.spots[0][3 * spot + 2] / FAST) - (one % 3);
    if (age < 0 || age >= SPARK.length) continue;
    const spots = fire.spots[(tick - age + LOOP) % frames];
    const own = chance(one, 85, seed);
    const flies = windX * (0.8 + 1.4 * own) + 3 * (own - 0.3) * sideOf(place, spot);
    const rises = windY * (1.1 + 0.9 * chance(one, 86, seed));
    for (let late = 2; late >= 0; late -= 1) {
      const t = age + 0.5 - 0.4 * late;
      if (SPARK[age] > 2 * late) aside(board, Math.round(spots[3 * spot] + flies * t), Math.round(spots[3 * spot + 1] - 6 + rises * t + 0.09 * t * t), BLAZE[SPARK[age] - 2 * late]);
    }
  }
}

// The crescent: the middle of the ellipse it is a part of and its two half axes, in the
// picture; from which angle to which it goes, a right one being straight down; and how
// wide the red behind its edge is. In a line with the next one close behind (`near`) it
// falls closer to the back, before that one's face, and in the saddle no lower than over
// the head of the next mount.
/** @type {Record<'walk' | 'ride', Record<'far' | 'near', { x: number, y: number, across: number, down: number, from: number, to: number, wide: number }>>} */
const CRESCENT = {
  walk: { far: { x: 32, y: 66, across: 47, down: 58, from: -1.1, to: 1.25, wide: 9 }, near: { x: 66, y: 66, across: 47, down: 58, from: -1.1, to: 1.25, wide: 9 } },
  ride: { far: { x: 21, y: 46, across: 38, down: 46, from: -1.1, to: 0.85, wide: 8 }, near: { x: 33, y: 46, across: 38, down: 46, from: -1.1, to: 0.2, wide: 8 } },
};
// At each tick of it: from which part of its way to which it is seen, how white its edge
// is, how much of its width is left, and how much of its red has gone out.
const CUTS = [{ from: 0, to: 0.72, level: WHITE, wide: 1, gone: 0 }, { from: 0.08, to: 1, level: WHITE, wide: 1, gone: 0 }, { from: 0.4, to: 1, level: 6, wide: 0.5, gone: 0.15 }, { from: 0.72, to: 1, level: 4, wide: 0.3, gone: 0.4 }];

/** The cut on the way: in one beat down behind the back, and its red after it. @param {typeof CRESCENT.walk.far} arc @param {{ left: number, top: number }} room @param {number} age @param {number} seed @param {boolean} marks @param {Board} board */
function crescent({ x, y, across, down, from, to, wide }, room, age, seed, marks, board) {
  if (age < 0 || age >= CUTS.length) return;
  const cut = CUTS[age];
  // (Over a trail from the shop it ends before the road.)
  const last = marks ? cut.to : Math.min(cut.to, 0.86);
  const rowOf = (/** @type {number} */ part) => Math.round(y + down * Math.sin(from + (to - from) * part));
  for (let row = rowOf(cut.from); row <= rowOf(last); row += 1) {
    const angle = Math.asin(upTo((row - y) / down + 1, 2) - 1);
    const part = upTo((angle - from) / (to - from), 1);
    const rim = Math.round(x - across * Math.cos(angle));
    // Widest in its middle, and in the first tick sharp at the end it goes to.
    const broad = wide * cut.wide * Math.sin(Math.PI * part) ** 0.7 * (age === 0 ? Math.min(1, 0.25 + 9 * (cut.to - part)) : 1) * (0.55 + 0.45 * chance(row, age, seed + 91));
    for (let k = 0; k < Math.max(1, broad); k += 1) {
      const level = cut.level - (k < 2 - (age >> 1) ? 0 : Math.round(1 + (5 * k) / Math.max(1, broad)));
      if (level >= 0 && chance(row, k, 92) >= cut.gone) aside(board, room.left + rim + k, room.top + row, BLAZE[level]);
    }
  }
}

/** Where the cut comes down on the road: the tick of the walk and the column on its board. @param {number} seed @param {{ left: number }} room @param {boolean} near */
export function gashOf(seed, { left }, near) {
  const { x, across, to } = CRESCENT.walk[near ? 'near' : 'far'];
  return { tick: mod(AT.cut + 1 - ahead(seed), WAKES), x: left + Math.round(x - across * Math.cos(to)) + 2 };
}
