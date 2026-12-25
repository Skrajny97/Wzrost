// @ts-check
// „Zmierzchnica” (epic-paint.js), a moth of the dusk in a man's shape. One
// light lives in it and wanders between the golden skull on the wing and the
// eyes in the mask. The skull flares up; the light climbs the wing through ribs
// that show only while it goes through them; the eyes and the feelers flare up.
// The next time it goes the other way. In a portrait, where both wings are
// seen, it goes from one skull through the eyes to the other, and the blades
// catch it on the way. Behind it everything smoulders and cools. And a gleam
// runs down the edge of the wing with every stride.
//
// All of it is on the figure: nothing flies off it or round it. The eyes that
// open on the road under its steps are epic-ground.js's.

import { PART, PARTS, SWELL, colours, upTo } from './epic-pixels.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */

// The light, in the colours of the eyes: from an ember to white heat.
export const EMBER = colours('3a1c12 6b3410 9a540c c06a0e e08414 ffae1e ffc83c ffdf7a fff3b0 fffbe6');
const WHITE = EMBER.length - 1;

// The light's way: how far from the skull the wing's root is, how far it is
// from there past the eyes to the other wing, and how many pixels it goes in a
// tick. The skull burns for a moment before it sets off; and one journey takes
// so many ticks that all has cooled when the next begins.
/** @typedef {Record<import('./epic-paint.js').Place, number>} Each */
/** @type {Each} */
const ROOT = { portrait: 56, walk: 54, ride: 40 };
const NECK = 18;
const FAST = 6;
const LEAD = 3;
/** @type {Each} */
export const JOURNEY = { portrait: 40, walk: 30, ride: 24 };

// How hot a place is, of five, at each tick after the light has come to it; a
// skull and the eyes feel it coming three ticks before.
const COOLS = [5, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
const FLARES = [1, 2, 4, 5, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1];
const FEELS = 3;
/** @param {number} past how many pixels the light is past the place */
const heat = (past) => (past < 0 ? 0 : (COOLS[Math.floor(past / FAST)] ?? 0));
/** @param {number} past */
const flare = (past) => FLARES[Math.floor(past / FAST) + FEELS] ?? 0;

// What the map says of a place in the cloth: under WITHIN how far from a rib it
// is, from it on how far from the skull in the ring (tools/epic-maps.py).
const WITHIN = 8;

// The gleam on the edge of the wing: how many rows it falls in a tick, once a
// stride, and its heat so many rows behind its head. And the step of the light
// that the edge and a rib have at each heat.
const STRIDE = 8;
const FALLS = 9;
const GLEAM = Uint8Array.from({ length: 30 }, (_, row) => (row < 4 ? 5 : row < 8 ? 4 : row < 14 ? 3 : row < 22 ? 2 : 1));
const LINE = [0, 1, 3, 5, 7, 9];

/** @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
export function paintMoth({ place, cells, ramps, width }, frame, tick, px) {
  const { from, at, tone, a, b } = cells;
  const { velvet, amber } = ramps;
  const root = ROOT[place];
  const whole = place === 'portrait' ? 2 * root + NECK : root + NECK;
  // The wing it sets off from; from the side, where only the first is seen,
  // every second journey comes to it.
  const first = Math.floor(tick / JOURNEY[place]) % 2;
  const front = ((tick % JOURNEY[place]) - LEAD) * FAST;
  /** How far along its way a place of a wing is. @param {number} wing @param {number} far from its skull */
  const along = (wing, far) => (wing === first ? far : whole - far);
  const eyes = front - NECK / 2 - (first && place !== 'portrait' ? 0 : root);
  const slow = SWELL[(tick * 4) & 63];
  const parts = frame * PARTS;

  // The cloth of the wing: its ribs, its edge, and the light round the ribs and
  // round the burning skull.
  const top = Math.floor(at[from[parts + PART.velvet]] / width);
  const gleam = (tick % STRIDE) * FALLS - 2;
  for (let n = from[parts + PART.velvet]; n < from[parts + PART.velvet + 1]; n += 1) {
    const near = a[n] & 15;
    const wing = a[n] >> 5;
    const hot = heat(front - along(wing, b[n]));
    const line = Math.max(near === 0 ? hot : 0, a[n] & 16 ? (GLEAM[gleam - Math.floor(at[n] / width) + top] ?? 0) : 0);
    const lit = near < WITHIN ? hot - near + 1 : flare(front - along(wing, 0)) - near + WITHIN;
    if (line) px[at[n]] = EMBER[LINE[line]];
    else if (near === 1 && hot === 5) px[at[n]] = EMBER[3];
    else if (near > 0 && lit > 0) px[at[n]] = velvet[upTo(tone[n] + lit, velvet.length - 1)];
  }

  // The gold and the browns: the ring burns with the skull in it.
  for (let n = from[parts + PART.amber]; n < from[parts + PART.amber + 1]; n += 1) {
    const ring = a[n] & 1;
    const hot = ring ? flare(front - along(a[n] >> 5, 0)) : heat(front - along(a[n] >> 5, b[n]));
    if (hot) px[at[n]] = EMBER[ring ? 4 + hot : upTo(hot + Math.min(tone[n], 5) - 2, WHITE - 1)];
  }

  // The skull: white with fire in its hollows, else it smoulders, paler and
  // darker by turns.
  for (let n = from[parts + PART.skull]; n < from[parts + PART.skull + 1]; n += 1) {
    const hot = flare(front - along(a[n] >> 5, 0));
    if (a[n] & 1) {
      if (hot) px[at[n]] = EMBER[hot === 5 ? 5 : hot - 1];
    } else if (hot > 2) px[at[n]] = EMBER[upTo(5 + hot, WHITE)];
    else if (slow < 0.4) px[at[n]] = EMBER[upTo(tone[n] - amber.length + (slow < -0.5 ? 8 : 9), WHITE - 1)];
  }

  // The eyes, and the hollows of the mask round them; the feelers from their
  // roots up, with their tips always aglow.
  const seen = flare(eyes);
  for (let n = from[parts + PART.eyes]; n < from[parts + PART.eyes + 1] && seen > 1; n += 1) {
    if (a[n] === 0) px[at[n]] = EMBER[upTo(4 + seen, WHITE)];
    else if (seen > a[n]) px[at[n]] = EMBER[seen - a[n]];
  }
  for (let n = from[parts + PART.feeler]; n < from[parts + PART.feeler + 1]; n += 1) {
    const hot = flare(eyes - 1.5 * Math.max(0, 12 - a[n]));
    if (hot > 1) px[at[n]] = EMBER[upTo(2 + hot + (a[n] < 3 ? 2 : 0), WHITE)];
    else if (a[n] < 2) px[at[n]] = EMBER[4 - a[n] + (slow > 0 ? 1 : 0)];
  }

  // The blades.
  for (let n = from[parts + PART.blade]; n < from[parts + PART.blade + 1]; n += 1) {
    const hot = heat(front - along(a[n] >> 5, b[n]));
    if (hot > 1) px[at[n]] = EMBER[upTo((tone[n] >> 1) + hot, WHITE)];
  }
}
