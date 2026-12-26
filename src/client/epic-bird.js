// @ts-check
// „Ptak z Wyraju” (epic-paint.js), a bird of the land of spring in an archer's
// shape. One light goes round in him. The eyes of the mask flare up, and it runs
// over his feathers, along the crest to its tips, out over the shoulders and
// down the cloak as its barbs lie; behind it they turn turquoise and blue, as a
// peacock's do, and are green again. The spots at their ends open to it like the
// eyes of the mask. Then the string, a ray of light itself, is plucked: a flash
// runs up it, the gold of the bow catches it, and the eyes flare up anew. Down
// long hair, which hangs before the feathers, a gleam of it slides to the tips.
//
// All of it is on the figure: nothing flies off it or round it. When the light
// comes to a place its map says (tools/epic-maps.py plumage).

import { PART, PARTS, colours, like, mod, upTo } from './epic-pixels.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {Record<import('./epic-paint.js').Place, number>} Each */

// How many ticks the light goes round in, and at which the string is plucked.
/** @type {Each} */
export const TRIP = { portrait: 40, walk: 40, ride: 24 };
/** @type {Each} */
const PLUCKED = { portrait: 33, walk: 24, ride: 19 };

// What the feathers turn to, from dark to light, in the skin's own colours: of
// its gold, of the string, and of the spots.
const TURNS = {
  gleam: colours('2b1804 563f1c 936934 c9a24e edce79 f5e48b fbf6cf'),
  sea: colours('020c06 0a2f33 0d5a58 1a8f80 30c4ac 57edcd c4fbee'),
  sky: colours('010505 12183c 2f2a6a 4a55b4 6b7cdb 9db0f2 dfe8ff'),
  dusk: colours('010505 21244d 2f2a6a 4d53a2 7580bb a9b4e2 dfe8ff'),
};
// So many ticks after the light has come to a feather: what it has turned to,
// how many steps lighter it is, and how light at least.
/** @type {[keyof typeof TURNS, number, number][]} */
const AFTER = [['gleam', 4, 10], ['sea', 4, 7], ['sea', 2, 0], ['sky', 2, 0], ['sky', 1, 0], ['sky', 1, 0], ['dusk', 1, 0], ['dusk', 0, 0], ['dusk', 0, 0], ['sky', 0, 0], ['sea', 0, 0]];
// A spot feels it coming: from two ticks before on, how many steps lighter its
// ring is, and the colours of its blue and of its heart.
const FEELS = 2;
const RING = [1, 2, 4, 5, 5, 5, 4, 3, 2, 2, 1];
const BLUE = colours('7f90e6 7fc4e8 57edcd 57edcd 57edcd 57edcd 57edcd 6fb8e0 7f9ae6 7f90e6');
const HEART = colours('2f2a6a 4a55b4 c4fbee ffffff ffffff ffffff ffffff c4fbee c4fbee 7fc4e8 4a8ac0 4a55b4');
// And so do the eyes of the mask, round their white.
const GLOW = colours('57edcd c4fbee ffffff ffffff c4fbee c4fbee 57edcd');

// So many steps lighter is the hair, tick after tick, as the gleam slides over it.
const GLEAM = [1, 2, 3, 3, 2, 1];

// The flash on the string: how many pixels it runs in a tick, and how many are
// white and how many pale behind its head; on the bow, how many steps lighter
// the gold is there. And by itself the string shimmers, a pale stretch in so
// many pixels.
const RUNS = 12;
const WHITE = 18;
const PALE = 36;
const SHIMMER = { every: 24, long: 5, runs: 2 };
const [PALE_LIGHT, WHITE_LIGHT] = colours('c4fbee ffffff');

/** The colours a bird has besides its own: the ramp of its feathers in each of what they turn to, and the lights. @param {Uint32Array} own @returns {Record<string, Uint32Array>} */
export const plumes = (own) => ({ ...Object.fromEntries(Object.entries(TURNS).map(([name, turn]) => [name, like(own, turn)])), lights: Uint32Array.from(new Set([...BLUE, ...HEART, ...GLOW])) });

// On the way, where the feathers are drawn finer, the light makes them so many
// steps less light, or it would hide how they lie.
const SPARED = 3;
/** What each step of the feathers has turned to, one tick after the other from the light on. @param {Record<string, Uint32Array>} ramps @param {import('./epic-paint.js').Place} place */
export const turnedOf = ({ feather, ...ramps }, place) => Uint32Array.from(AFTER.flatMap(([name, more, least]) => Array.from(feather, (_, step) => ramps[name][upTo(Math.max(step + more, least - (place === 'portrait' ? 0 : SPARED)), feather.length - 1)])));

/** @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
export function paintBird({ place, cells, ramps, turned }, frame, tick, px) {
  const { from, at, tone, a, b } = cells;
  const { feather, gold } = ramps;
  const trip = TRIP[place];
  const parts = frame * PARTS;
  /** The first and the last pixel of a part. @param {number} part */
  const of = (part) => [from[parts + part], from[parts + part + 1]];

  // (The gold's last step is the white of lightning.)
  const bright = gold.length - 2;
  for (let [n, end] = of(PART.feather); n < end; n += 1) {
    const age = mod(tick - a[n], trip);
    if (turned && age < AFTER.length) px[at[n]] = turned[age * feather.length + tone[n]];
  }

  for (let [n, end] = of(PART.spot); n < end; n += 1) {
    const lit = b[n] ? HEART : BLUE;
    const age = mod(tick - a[n] + FEELS, trip);
    if (age < lit.length) px[at[n]] = lit[age];
  }
  for (let [n, end] = of(PART.ring); n < end; n += 1) {
    const more = RING[mod(tick - a[n] + FEELS, trip)];
    if (more) px[at[n]] = gold[upTo(tone[n] + more, bright)];
  }

  const since = mod(tick, trip) - PLUCKED[place];
  /** How far the flash is past a place of the string or of the bow beside it. @param {number} n */
  const past = (n) => (since < 0 ? -1 : (since + 1) * RUNS - a[n]);
  for (let [n, end] = of(PART.string); n < end; n += 1) {
    const by = past(n);
    if (by >= 0 && by < WHITE) px[at[n]] = WHITE_LIGHT;
    else if ((by >= 0 && by < PALE) || mod(a[n] - SHIMMER.runs * tick, SHIMMER.every) < SHIMMER.long) px[at[n]] = PALE_LIGHT;
  }
  for (let [n, end] = of(PART.bow); n < end; n += 1) {
    const by = past(n);
    if (by >= 0 && by < 2 * RUNS) px[at[n]] = gold[upTo(tone[n] + (by < RUNS ? 6 : 3), bright)];
  }

  for (let [n, end] = of(PART.hair); n < end; n += 1) {
    const age = mod(tick - a[n], trip);
    const more = age < GLEAM.length ? GLEAM[age] : 0;
    if (more) px[at[n]] = ramps.hair[upTo(tone[n] + more, ramps.hair.length - 1)];
  }

  const glow = GLOW[mod(tick + FEELS, trip)];
  if (glow) for (let [n, end] = of(PART.eyes); n < end; n += 1) if (b[n]) px[at[n]] = glow;
}
