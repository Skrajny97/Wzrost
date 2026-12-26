// @ts-check
// „Żywy Witraż” (epic-paint.js), a stained-glass window in a cleric's shape. The
// light lives in his chest and beats there like a heart. With every beat it
// breaks out through the panes, one after another and through each at once: over
// the shoulders to the crown and to the crystal on the staff, down the robe and
// the violet folds of a gown to the hem, and down the long blue panes of the
// cloak to their tips. Every pane takes the light in its own colour, and the
// lead between them stays dark. Just before it comes a pane dims, as if it held
// its breath.
//
// All of it is on the figure: nothing flies off it or round it. Which pixels are
// one pane, and when the light comes to it, its map says (tools/epic-maps.py
// window).

import { PART, PARTS, chance, colours, like, mod, slid, upTo } from './epic-pixels.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {Record<import('./epic-paint.js').Place, number>} Each */

// How many ticks there are from beat to beat.
/** @type {Each} */
export const BEAT = { portrait: 30, walk: 24, ride: 24 };

// The glass from dark to blazing, in the skin's own colours.
/** @typedef {'topaz' | 'ruby' | 'amethyst' | 'sapphire' | 'violet'} Glass */
/** @type {Record<Glass, Uint32Array>} */
const GLASS = {
  topaz: colours('2d0602 5b210c 9a4330 c76530 ef9b35 fbd957 fff68e fffbd5'),
  ruby: colours('1e0101 520810 9a142d d52639 ee6543 f69a40 fdd46b fff7c5'),
  amethyst: colours('130206 391939 712270 8c2d97 bb5aab e89298 fee4ea'),
  sapphire: colours('00031e 1b2456 25367f 295ba8 3788ce 48b7ec 70dcf7 e0f8ff'),
  violet: colours('2a0c2c 471b4d 612471 7b34a5 a862d8 cf9cf2 efdcff'),
};
const KINDS = /** @type {Glass[]} */ (Object.keys(GLASS));
/** The ramp of the panes in each glass. @param {Uint32Array} own @returns {Record<string, Uint32Array>} */
export const panes = (own) => Object.fromEntries(KINDS.map((glass) => [glass, like(own, GLASS[glass])]));

// How many steps lighter a pane is so many ticks after the light has come to it,
// and how many darker in the last ones before.
const AFTER = [3, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1];
// Along a long pane it runs from the root to the tip, with a white front: so its map
// says, with 64 more than the tick. (The spikes of the crown are so light that the
// front would leave nothing of their drawing.)
export const RUNS = 64;
const FRONT = [7, 6];
const SPIKES = [4, 5, 4];
const BEFORE = [-3, -2, -2, -1];
// When the light has come to the mask, a gleam slides through her long hair.
const MASK = 5;
// The gold round the white of the eyes, as steps of it.
const GLOW = [8, 11, 12, 12, 11, 10, 9, 8, 7];

// Between the beats the light still plays behind the glass: now this pane is a
// little lighter, now that one, and in the chest, where the light comes in the
// first ticks, many of them.
const CHEST = 4;

// What a tick has for all panes is counted once: how many steps lighter one is for
// each number of the map (when the light comes, and 64 more if it runs along it),
// where it rests REST; and for each pane how it plays then, and for each in the chest.
const REST = 99;
const NUMBERS = 256;
const lit = new Int8Array(2 * RUNS);
const spikes = new Int8Array(2 * RUNS);
const played = new Uint8Array(2 * NUMBERS);
/** @param {number} tick @param {number} beat */
function counted(tick, beat) {
  for (let comes = 0; comes < RUNS; comes += 1) {
    const age = mod(tick - comes, beat);
    lit[comes] = spikes[comes] = AFTER[age] ?? BEFORE[beat - 1 - age] ?? REST;
    lit[RUNS + comes] = FRONT[age] ?? lit[comes];
    spikes[RUNS + comes] = SPIKES[age] ?? lit[comes];
  }
  for (let pane = 0; pane < NUMBERS; pane += 1) {
    const own = chance(pane, mod(tick + pane * 5, 240) >> 2);
    played[pane] = own < 0.05 ? 2 : own < 0.07 ? 1 : 0;
    played[NUMBERS + pane] = own < 0.05 ? 2 : own < 0.35 ? 1 : 0;
  }
}

/** @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
export function paintGlass({ place, cells, ramps }, frame, tick, px) {
  const { from, at, tone, a, b } = cells;
  const beat = BEAT[place];
  const parts = frame * PARTS;
  counted(tick, beat);
  for (const glass of KINDS) {
    const ramp = ramps[glass];
    const top = ramp.length - 1;
    const topaz = glass === 'topaz';
    const steps = topaz ? spikes : lit;
    for (let n = from[parts + PART[glass]]; n < from[parts + PART[glass] + 1]; n += 1) {
      let more = steps[a[n]];
      if (more === REST) more = played[topaz && a[n] < CHEST ? NUMBERS + b[n] : b[n]];
      if (more) px[at[n]] = ramp[upTo(tone[n] + more, top)];
    }
  }
  const { hair } = ramps;
  for (let n = from[parts + PART.hair]; n < from[parts + PART.hair + 1]; n += 1) {
    const more = slid(mod(tick - MASK, beat), a[n], b[n]);
    if (more) px[at[n]] = hair[upTo(tone[n] + more, hair.length - 1)];
  }
  for (let n = from[parts + PART.eyes]; n < from[parts + PART.eyes + 1]; n += 1) {
    const glow = b[n] ? GLOW[mod(tick - a[n], beat)] : 0;
    if (glow) px[at[n]] = ramps.topaz[glow];
  }
}
