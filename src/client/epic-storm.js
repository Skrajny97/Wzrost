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
// the last one strikes the road behind him (epic-ground.js); then the collar has a
// sheet of its own. Lightning jumps between the spikes, crumbs of it leap off them
// when the crown fires, and the cloud leaves puffs of itself in the air, or under a
// rider streams in tongues. The hair, the cloth and the skin stay calm.

import { LOOP, PART, PARTS, ROUND, SWELL, chance, colours, jag, mod, put, shaped, under, upTo } from './epic-pixels.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {import('./epic-pixels.js').Board} Board */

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

/** When the cloud's last billow strikes the road. */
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
 * @param {{ seed: number, marks: boolean, back: number }} how `marks`: whether it strikes the road; `back`: how far that goes back in a tick
 * @param {Board} board
 */
export function paintStorm(figure, frame, tick, { seed, marks, back }, board) {
  const { cells, ramps, place } = figure;
  const { px } = board;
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
  crackle(figure, frame, now, which, turned, seed, board);
  if (place === 'ride') tongues(figure, frame, tick, seed, board);
  else {
    puffs(figure, tick, seed, board);
    if (marks) strike(figure, frame, now, seed, back, board);
  }
}

// ---- What leaves him ----

// How many crumbs leap off the crown, and for how many ticks they are there.
const CRUMBS = 3;
const LEAPS = 6;

/** @param {Figure} figure @param {number} frame @param {number} now within the storm @param {number} which storm it is @param {boolean} turned which way it goes through the crown @param {number} seed @param {Board} board */
function crackle({ spots, ramps }, frame, now, which, turned, seed, board) {
  const { tips } = spots[frame];
  const { gold } = ramps;
  const top = gold.length - 1;
  if (tips.length < 2 * SPIKES) return;
  // From the spike the light has climbed to the one it climbs next.
  const next = (now - AT.again + 1) / 3;
  const step = Math.floor(next);
  if (step > 0 && step < SPIKES && next - step < 0.5) {
    const [one, other] = [step - 1, step].map((order) => 2 * (turned ? SPIKES - 1 - order : order));
    const age = Math.round((next - step) * 3);
    jag(board, tips[one], tips[one + 1], tips[other], tips[other + 1], which * 5 + step + age, gold[upTo(top - 3 * age, top)], 0, 2);
  }
  const age = now - AT.bolt;
  for (let one = 0; one < CRUMBS && age >= 0 && age < LEAPS; one += 1) {
    const tip = 2 * Math.floor(((one + chance(one, which, seed + 61)) * SPIKES) / CRUMBS);
    const aside = -2.4 + 3 * chance(one, which, seed + 62);
    const rise = 2.2 + 1.3 * chance(one, which, seed + 63);
    for (let late = 1; late >= 0; late -= 1) {
      const at = age + 0.7 - late * 0.45;
      const hot = gold[upTo(top - Math.floor(age * 0.8) - 3 * late, top)];
      (late ? under : put)(board, Math.round(tips[tip] + aside * at), Math.round(tips[tip + 1] - 1 - (rise * at - at * at * 0.42)), hot);
    }
  }
}

/** Where the strike comes down, behind the cloud's tail (epic-paint.js Spots). @param {Int16Array} tail @param {number} seed */
export const footOf = (tail, seed) => tail[0] - 13 - Math.floor(chance(seed, 33) * 4);

/** Once in a storm: out of the top of the cloud, over its tail and down into the road behind him. @param {Figure} figure @param {number} frame @param {number} now within the storm @param {number} seed @param {number} back @param {Board} board */
function strike({ spots, ramps, frames }, frame, now, seed, back, board) {
  const age = now - OUT;
  if (age < 0 || age > 1) return;
  const { gold } = ramps;
  const top = gold.length - 1;
  // (Its foot goes back with the road, but only from tick to tick: it stands where
  // its scorch is in the middle of one.)
  const { edge, tail, sole } = spots[mod(frame - age, frames)];
  const [x, y] = [edge[0] - 1, edge[1] + 1];
  const [overX, overY] = [tail[0] - 2 - Math.round((age * back) / 2), y + 5];
  const bright = gold[upTo(top - 2 * age, top)];
  const rim = age ? 0 : gold[upTo(top - 3, top)];
  if (age === 0) {
    jag(board, overX, overY, overX - 9, overY + 7, seed * 7 + 5, gold[upTo(top - 2, top)], 0, 2);
    jag(board, x, y, overX, overY, seed * 7, bright, rim, 2);
  }
  jag(board, overX, overY, footOf(tail, seed) - Math.round((age + 0.5) * back), sole[2] + 1, seed * 7 + age + 3, bright, rim, 3);
}

// A puff of the cloud as it comes off and thins out: 4 its dark line, and of which
// step of the cloud each shade is.
const PUFF = [
  ['..4444...', '.411124..', '41111224.', '411122234', '422223334', '.4444444.'],
  ['..444...', '.411124.', '41112224', '42223334', '.444444.'],
  ['.1112..', '1112223', '1222333', '.33333.'],
  ['.112..', '111223', '.23333'],
  ['.112.', '12233', '..3..'],
  ['12.', '.23'],
].map(shaped);
const SHADES = [0, 12, 9, 6, 1];
const EVERY = 4;

/** On foot the cloud leaves a puff of itself in the air twice a second, which thins out on the wind. @param {Figure} figure @param {number} tick @param {number} seed @param {Board} board */
function puffs({ frames, ramps, spots }, tick, seed, board) {
  const { billow } = ramps;
  for (let age = PUFF.length - 1; age >= 0; age -= 1) {
    const born = mod(tick - age, LOOP);
    const { edge } = spots[born % frames];
    if (born % EVERY || edge.length === 0) continue;
    const spot = Math.floor(chance(born, 1, seed + 21) * (edge.length / 2)) * 2;
    const { wide, high, shades } = PUFF[age];
    const left = Math.round(edge[spot] - 2 - age * 2.6);
    const top = Math.round(edge[spot + 1] - high / 2 - age * (0.3 + chance(born, 2, seed + 22) * 0.6));
    for (let n = 0; n < shades.length; n += 1) if (shades[n]) under(board, left + (n % wide), top + Math.floor(n / wide), billow[upTo(SHADES[shades[n]], billow.length - 1)]);
  }
}

const TONGUES = { long: 20, thick: 5, apart: 5, from: 0.15, lift: 2 };

/**
 * Under a rider the cloud streams: tongues of it fly off its trailing edge, thin
 * out and come apart at their ends, and the pieces go on with the wind. Each hangs
 * on one place of the edge.
 * @param {Figure} figure
 * @param {number} frame
 * @param {number} tick
 * @param {number} seed
 * @param {Board} board
 */
function tongues({ ramps, spots }, frame, tick, seed, board) {
  const { edge } = spots[frame];
  if (edge.length === 0) return;
  const { long, thick, apart, from, lift } = TONGUES;
  const { billow } = ramps;
  const own = billow.length - 3;
  const first = edge[1];
  const tall = edge[edge.length - 1] - first;
  for (let one = 0; one * apart <= tall * (1 - from); one += 1) {
    const middle = Math.round(first + tall * from + one * apart);
    let root = Infinity;
    for (let n = 0; n < edge.length; n += 2) if (Math.abs(edge[n + 1] - middle) < 2 && edge[n] < root) root = edge[n];
    if (root === Infinity) continue;
    // In sixty-fourths of a circle: how fast its length breathes, where in it
    // it is, and the wave that runs along it.
    const pace = 9 + (one % 3) * 4;
    const phase = Math.floor(chance(one, 3, seed) * 64);
    const breath = (tick * pace * 64) / LOOP + phase;
    const far = long * (0.62 + 0.38 * SWELL[Math.round(breath) & 63]) * (one % 2 ? 0.7 : 1);
    const runs = phase - (tick * (pace + 21) * 64) / LOOP;
    for (let out = -3; out < far; out += 1) {
      const part = Math.max(0, out) / far;
      if (part > 0.55 && mod(out - 2 * tick, 6) < 1 + 3 * (part - 0.55)) continue;
      const wide = Math.max(1, Math.round(thick * (1 - part) ** 0.8));
      const y = Math.round(middle + SWELL[Math.round(out * 0.42 * ROUND + runs) & 63] * (0.4 + part * 1.8) - part * lift - wide / 2);
      for (let k = 0; k < wide; k += 1) {
        const step = (k === 0 && wide > 1 ? own - 1 : k === wide - 1 && wide > 2 ? own - 5 : own - 3) - (part > 0.75 ? 1 : 0);
        under(board, root - 1 - out, y + k, billow[upTo(step, own)]);
      }
    }
  }
}
