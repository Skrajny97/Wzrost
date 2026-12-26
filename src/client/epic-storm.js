// @ts-check
// „Gniew Niebios” as he was drawn anew (the author, 26.12.2026: „Ten A jest
// idealny”): a heavy cloak with one bolt down a fold of it, which ends in a storm
// cloud, a collar of the same cloud, a crown of lightning and a bolt embroidered
// on the breast. What of them is alight at a tick of the scene's time; its map
// (tools/epic-maps.py) says of every pixel what it is a part of and how far along
// the light's way.
//
// One storm after another goes through all of it, each in its order: the crown
// gathers it spike by spike, the bolt on the cloak flares up whole and burns down
// along its line, the breast answers a moment later, and where the bolt goes into
// the cloud the light runs on inside, softly, from one billow to the next, until
// it goes out of the last one into the road (epic-ground.js); then the collar has
// a sheet of its own. Nothing leaves the figure's outline, and the hair, the cloth
// and the skin stay calm.

import { PART, PARTS, chance, colours, mod, upTo } from './epic-pixels.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */

/** One storm to so many ticks: as many as after which the steps and their marks come back (epic-paint.js STEPS). */
export const STORM = 48;
// When in it each thing begins, and how long the breath before it is, in which
// what will flare grows darker, so that the flash is the stronger. (On foot the
// bolt is seen whole in five pictures of the eight, and the breast in the others:
// the arm swings before them.)
const AT = { crown: 4, bolt: 10, stitch: 14, hem: 17, again: 22, collar: 34 };
const BREATH = 4;
// The light goes so many pixels at once down the bolt, over the embroidery and up
// a spike of the crown; and so many ticks lie between two billows.
const FAST = 6;
const SEWN = 3;
const CLIMBS = 8;
const NEXT = 2;
// The spikes, and the steps of their gold: from which on it is a spike's core, and
// how many make it white.
const SPIKES = 5;
const CORE = 5;
const WHITE = 5;
// How much light there is within a billow at each tick of its own, as lightning in
// a cloud goes, twice; the collar's is weaker. In the middle it shows as itself,
// lighter than any colour of the cloud and warmer (GLOW), and fades so many steps
// with each one towards the crease.
const SHEET = [0.6, 1, 0.7, 1, 0.9, 0.7, 0.5, 0.3];
const FAINT = [0.5, 0.85, 0.65, 0.95, 0.8, 0.65, 0.45, 0.25];
export const GLOW = colours('e9e3ee f8efc6 fffce6');
const FADES = 1.4;
const SHINES = 0.75;
// And in his iris, which the white beside it outlives.
const GLINT = [7, 8, 8, 7];
// In the map: a billow of the collar, and the rim of a spike, which stays gold.
export const COLLAR = 16;
const RIM = 8;

/** When the light goes out of the cloud's last billow. */
export const OUT = 34;
/** Two side by side are not in the same storm, but in step with it. @param {number} seed */
export const ahead = (seed) => mod(seed, 3) * (STORM / 3);

/**
 * How much lighter a line of lightning is: before its flash darker, then all of it
 * white, and the head that runs down it, with what cools behind.
 * @param {number} since the ticks since it began, less than none before
 * @param {number} far along the line
 * @param {number} fast
 */
function burning(since, far, fast) {
  if (since < 0) return since < -BREATH ? 0 : since < -2 ? -1 : -2;
  if (since === 0) return 6;
  const behind = since * fast - far;
  if (behind < 0) return since === 1 ? 0 : -2;
  return behind < fast ? 7 : behind < 2 * fast ? 4 : behind < 3 * fast ? 2 : behind < 5 * fast ? 0 : behind < 10 * fast ? -2 : behind < 13 * fast ? -1 : 0;
}

/**
 * How much lighter a spike of the crown is as lightning climbs it from the band,
 * two of its lengths at once, and what cools under it.
 * @param {number} age the ticks since it began
 * @param {number} high over the band
 */
function climbing(age, high) {
  const under = (age + 1) * CLIMBS - high;
  return under <= 0 ? 0 : under <= CLIMBS ? WHITE : under <= 2 * CLIMBS ? 4 : under <= 3 * CLIMBS ? 1 : -2;
}

/**
 * @param {Figure} figure
 * @param {number} frame
 * @param {number} tick within the loop
 * @param {number} seed
 * @param {Uint32Array} px
 */
export function paintStorm({ cells, ramps }, frame, tick, seed, px) {
  const { from, at, tone, a, b } = cells;
  const { gold, billow, glow } = ramps;
  const now = mod(tick + ahead(seed), STORM);
  const which = Math.floor((tick + ahead(seed)) / STORM);
  /** @param {number} part @param {(n: number) => number} more */
  const golden = (part, more) => {
    for (let n = from[frame * PARTS + part]; n < from[frame * PARTS + part + 1]; n += 1) {
      const by = more(n);
      if (by) px[at[n]] = gold[upTo(tone[n] + by, gold.length - 1)];
    }
  };
  // The crown: its spikes one after another, before the flash in a hurry, and
  // once more in the middle of the storm; between the two each has its own mood.
  const flash = now - AT.bolt;
  const hurried = now < AT.again;
  const turned = chance(which, 71, seed) < 0.5;
  golden(PART.crown, (n) => {
    const spike = a[n] % RIM;
    // White in their core alone: what is drawn in deeper gold stays gold.
    const most = a[n] >= RIM ? 1 : tone[n] < CORE ? 2 : WHITE;
    if (flash === 0 || flash === 1) return Math.min(WHITE - flash * 2, most + (flash ? 0 : 1));
    if (!spike) return 0;
    const order = turned === hurried ? spike - 1 : SPIKES - spike;
    const age = now - (hurried ? AT.crown + order : AT.again + 3 * order);
    return Math.min(most, age < 0 || age > 6 ? (chance(spike, tick >> 1, seed) < 0.3 ? -1 : 0) : climbing(age, b[n]));
  });
  golden(PART.lightning, (n) => burning(flash, a[n], FAST));
  golden(PART.stitch, (n) => burning(now - AT.stitch, a[n], SEWN));
  // The vein in the face takes only a breath of it, and the eye glints.
  if (flash >= 0 && flash < GLINT.length) {
    golden(PART.vein, () => 1);
    golden(PART.eyes, (n) => (a[n] ? GLINT[flash] : 0));
  }
  for (let n = from[frame * PARTS + PART.billow]; n < from[frame * PARTS + PART.billow + 1]; n += 1) {
    const collar = a[n] >= COLLAR;
    const age = mod(now - (collar ? AT.collar : AT.hem) - NEXT * (a[n] % COLLAR), STORM);
    const sheet = collar ? FAINT : SHEET;
    if (age >= sheet.length) continue;
    // The light is inside: most of a billow's shade goes under in it, and what is
    // left of it keeps the billow round; the creases between them stay dark.
    const most = billow.length + glow.length - 1;
    const more = Math.max(0, most - FADES * b[n] - tone[n]) * SHINES + (b[n] < 5 ? 1 : 0);
    const step = Math.min(most, tone[n] + Math.round(more * sheet[age]));
    if (step > tone[n]) px[at[n]] = step < billow.length ? billow[step] : glow[step - billow.length];
  }
}
