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
//
// On the way he and she are drawn anew (26.12.2026), with two wings one over the
// other and golden veins that are always seen: there the same light is
// paintWings's.

import { PART, PARTS, SWELL, colours, light, mod, upTo } from './epic-pixels.js';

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

// ---- As it is drawn anew ----

// What of a wing's gold a piece is (tools/epic-maps.py): 32 more on the lower one.
const RING_OF = 1;
const EDGE_OF = 3;
const UNDER = 4;
const LOWER = 32;
// A pixel of the velvet where a twig hides, which only the light shows.
const TWIG = 16;
/** Whether amber of a map is a vein, an edge or an underside, which only the new drawing tells. @param {number} piece */
export const isWing = (piece) => (piece & 15) > RING_OF && (piece & 15) <= UNDER && (piece & 16) === 0;

// How far the veins go from the skull to the shoulder.
/** @type {Record<'walk' | 'ride', number>} */
const VEINS = { walk: 57, ride: 31 };
// How hot a place of the wing is at each tick after the light has come to it: for a
// moment the whole of it burns.
const BURNS = [5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1];
/** @param {number} past how many pixels the light is past the place */
const burn = (past) => (past < 0 ? 0 : (BURNS[Math.floor(past / FAST)] ?? 0));
// The gold at each heat, that of the twigs, and that of the feelers, which are thin
// and take the brighter tone.
const BLAZE = [0, 5, 6, 7, 8, 9];
const NET = [0, 3, 4, 5, 7, 9];
const SHINE = [0, 6, 7, 8, 9, 9];
// With the light a band of the velvet turns to a clear violet: how many steps lighter
// the cloth is at each tick after it, the last of them lighter than any of its own.
const BAND = [7, 6, 4, 3, 2, 2, 1, 1, 1];
export const SHEEN = colours('ad98e6 c3b0f7 d8ccff');
// The lamps on the hem light up one after another as the light sets out: so many
// pixels of it in a tick, and the heat of each from then on.
const STRUNG = 7;
const LAMP = [5, 5, 4, 3, 2, 1];
// The feelers take the light from the brow to their tips, which are always aglow.
const TIP = 3;
// From the eyes a gleam slides on through her long hair, from the temple to the
// tips: how many pixels in a tick, how much later in each lock than in the one over
// it, and how many steps lighter the hair is so many pixels behind its head.
const SLIDES = 5.5;
const LOCK = 0.7;
const SLID = [3, 4, 5, 5, 4, 4, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1];

/** @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
export function paintWings({ place, cells, ramps, width }, frame, tick, px) {
  const { from, at, tone, a, b } = cells;
  const { velvet, amber, sheen } = ramps;
  const root = VEINS[place === 'ride' ? 'ride' : 'walk'];
  // One time from the skull to the eyes, and the next from the eyes to the skull.
  const back = Math.floor(tick / JOURNEY[place]) % 2 === 1;
  const now = mod(tick, JOURNEY[place]);
  const front = (now - LEAD) * FAST;
  /** How far past a place of the wing the light is. @param {number} far from the skull */
  const past = (far) => front - (back ? root + NECK - far : far);
  const eyes = front - NECK / 2 - (back ? 0 : root);
  const slow = SWELL[(tick * 4) & 63];
  const parts = frame * PARTS;
  /** The first and the last pixel of a part. @param {number} part */
  const of = (part) => [from[parts + part], from[parts + part + 1]];

  // The cloth, and the twigs in it.
  const own = velvet.length;
  for (let [n, end] = of(PART.velvet); n < end; n += 1) {
    const by = past(b[n]);
    if (by < 0) continue;
    if (a[n] & TWIG) {
      const hot = burn(by);
      if (hot) px[at[n]] = EMBER[NET[hot]];
      continue;
    }
    const more = BAND[Math.floor(by / FAST)];
    if (!more) continue;
    const step = tone[n] + more;
    px[at[n]] = step < own ? velvet[step] : sheen[upTo(step - own, sheen.length - 1)];
  }

  // The gold: the ring burns with the skull in it, as does the eye of the lower
  // wing, whose underside blazes up whole; the light goes through the veins and
  // along the lamps of the hem, and with every stride a gleam runs down that.
  const [gold, last] = of(PART.amber);
  const top = Math.floor(at[gold] / width);
  const gleam = mod(tick, STRIDE) * FALLS - 2;
  const burning = flare(past(0));
  const lamps = (back ? past(0) / FAST : now) - 1;
  for (let n = gold; n < last; n += 1) {
    const piece = a[n] % LOWER;
    if (piece === UNDER) {
      const hot = burn(past(b[n] >> 1));
      if (hot) px[at[n]] = EMBER[upTo(hot + Math.min(tone[n], 7) - 1, WHITE)];
      continue;
    }
    const hot = piece === RING_OF ? burning : piece === EDGE_OF ? Math.max(LAMP[Math.floor(lamps - b[n] / STRUNG)] ?? 0, (GLEAM[gleam - Math.floor(at[n] / width) + top] ?? 0) - 1) : burn(past(b[n]));
    if (hot < 1) continue;
    // Dim gold glows orange as it cools; what is lighter by itself only shines.
    const shines = amber[upTo(tone[n] + hot, amber.length - 1)];
    const lit = EMBER[BLAZE[hot]];
    px[at[n]] = light(shines) > light(lit) ? shines : lit;
  }

  // The skull: white with fire in its hollows, else it smoulders, a little paler
  // and darker by turns.
  for (let [n, end] = of(PART.skull); n < end; n += 1) {
    if (a[n]) {
      if (burning) px[at[n]] = EMBER[burning === 5 ? 5 : burning - 1];
    } else if (burning > 1) px[at[n]] = EMBER[upTo(5 + burning, WHITE)];
    else if (Math.abs(slow) > 0.5) px[at[n]] = amber[upTo(tone[n] + (slow > 0 ? 1 : -1), amber.length - 1)];
  }

  const seen = flare(eyes);
  // (In the dark hollow round it only an ember.)
  for (let [n, end] = of(PART.eyes); n < end && seen > 1; n += 1) px[at[n]] = a[n] === 2 ? EMBER[seen - 1] : EMBER[upTo((a[n] ? 3 : 4) + seen, WHITE)];
  for (let [n, end] = of(PART.feeler); n < end; n += 1) {
    const hot = flare(eyes - 1.5 * b[n]);
    if (hot > 1) px[at[n]] = EMBER[SHINE[hot]];
    else if (a[n] < TIP) px[at[n]] = EMBER[5 - a[n] + (slow > 0 ? 1 : 0)];
  }
  const { hair } = ramps;
  for (let [n, end] = of(PART.hair); n < end; n += 1) {
    const more = SLID[Math.floor((eyes / FAST - LOCK * a[n]) * SLIDES - b[n])];
    if (more) px[at[n]] = hair[upTo(tone[n] + more, hair.length - 1)];
  }
}
