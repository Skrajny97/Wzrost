// @ts-check
// The epic skins that live by themselves (`living` of an outfit in
// data/cosmetics.json), as numbers; epic-fx.js shows them. „Duch Gór” is a
// mountain with a waterfall for a cloak, „Gniew Niebios” a storm in a man's
// shape: what of them moves, and how it looks at a tick of the scene's time.
// („Zmierzchnica”, „Ptak z Wyraju”, „Żywy Witraż” and „Ostatnie Cięcie” have files of
// their own: epic-moth.js, epic-bird.js, epic-glass.js and epic-fire.js.)
// There are eight ticks a second, as many as the walk has pictures, so the
// effects change with the step and never between.
//
// All of it is worked out from the tick and a seed: the same moment looks the
// same on every screen, a scene drawn anew goes on where it was, and nothing is
// kept from one tick to the next or made anew in it (a phone would have to
// tidy it up while the scene moves).
//
// A picture comes with its map (tools/epic-maps.py), which says of every
// pixel that lives what it is a part of and which way that part runs. Such a
// pixel only takes another colour of its own part, so many steps lighter or
// darker; what leaves the figure is drawn in the same colours, on the same
// pixels, a few of them away. No light is blurred, nothing is see-through, the
// face is left alone, and nothing goes round the figure: that place belongs to
// the auras of the Sklep Systemu.

import { paintBird, plumes, turnedOf } from './epic-bird.js';
import { BLAZE, BLUSH, COAL, SHEEN as GLOWING, fireOf, gashOf, paintFire } from './epic-fire.js';
import { paintGlass, panes } from './epic-glass.js';
import { EMBER, SHEEN, isWing, paintMoth, paintWings } from './epic-moth.js';
import { COLLAR, GLOW, OUT, STORM, ahead, footOf, paintStorm } from './epic-storm.js';
import { isHeap, leapOf, paintFall, paintRim, spray, stripesOf } from './epic-water.js';
import { LOOP, PART, PARTS, ROUND, SWELL, TICKS, between, chance, colour, colours, jag, light, like, mod, put, shaped, under, upTo } from './epic-pixels.js';

export { LOOP, TICKS };
// How far the road goes back in a tick (pathSpeed of data/animations.json),
// for one drawn in its own size.
const ROAD = 94 / TICKS;

/** @typedef {'mountain' | 'storm' | 'moth' | 'bird' | 'glass' | 'fire'} Living */
/** @typedef {'portrait' | 'walk' | 'ride'} Place */
/** @typedef {{ left: number, top: number, right: number, bottom: number }} Room pixels round a picture for what leaves the figure */
/** @typedef {import('./epic-pixels.js').Board} Board */
/**
 * What lives in the pictures, pixel by pixel, picture after picture and in
 * each part after part: part p of picture f stands from `from[f * PARTS + p]`
 * on. `at` is its place on the board, `tone` its step of the part's ramp, `a`
 * and `b` the map's numbers, `p` and `q` the phases of the two swells that
 * roll through a cloud.
 * @typedef {{ from: Int32Array, at: Uint16Array, tone: Uint8Array, a: Uint8Array, b: Uint8Array, p: Uint8Array, q: Uint8Array }} Cells
 */
/**
 * Where something starts from, x and y in turns. hem: the lowest rim of the
 * water; lip: the tip of it, which drips; peak: the snow under the sky; tips:
 * of the crown's spikes, from the left; edge: the cloud's rim on the left, from
 * the top; skirt: its lowest rim, from the left; rim: of the bolt on the palm,
 * x as -x - 1 on its left side; sole: of the foot in front, its first and last
 * column and its row; face: about the eyes, its first and last column, first
 * and last row; tail: the last billow of a cloud drawn anew, from the left.
 * @typedef {Record<'hem' | 'lip' | 'peak' | 'tips' | 'edge' | 'skirt' | 'rim' | 'sole' | 'face' | 'tail', Int16Array>} Spots
 */
/** `anew`: drawn anew, a storm with billows in its cloud (epic-storm.js), a moth with veins in its wings (epic-moth.js), a mountain with a waterfall (epic-water.js), whose rider has its `stripes`; a bird has what its feathers turn to (`turned`), a fire where its tongues rise (`fire`). @typedef {{ living: Living, place: Place, anew: boolean, width: number, height: number, room: Room, frames: number, base: Uint32Array[], cells: Cells, ramps: Record<string, Uint32Array>, spots: Spots[], top: number, stripes?: ReturnType<typeof stripesOf>, turned?: Uint32Array, fire?: ReturnType<typeof fireOf> }} Figure */

// The families of colours the parts are painted in: how much lighter each step
// of a family's ramp is than the one before, how large a share of its pixels a
// colour needs to count (the cloud's dark outline does not), and its light (of
// the ice, of the lightning), which a picture may have only in a few.
/** @typedef {'water' | 'snow' | 'gold' | 'cloud' | 'billow' | 'velvet' | 'amber' | 'feather' | 'glass' | 'hair' | 'bone'} Family */
/** @type {Record<Family, { step: number, share: number, light: number }>} */
const FAMILIES = {
  water: { step: 18, share: 0.01, light: colour('f2fbfc') },
  snow: { step: 14, share: 0.01, light: colour('f2fbfc') },
  gold: { step: 16, share: 0.01, light: colour('ffffff') },
  cloud: { step: 14, share: 0.03, light: colour('a4a2bb') },
  billow: { step: 14, share: 0.004, light: colour('d7d4f3') },
  velvet: { step: 12, share: 0.01, light: colour('9a86cf') },
  amber: { step: 18, share: 0.01, light: colour('fffbe6') },
  feather: { step: 16, share: 0.01, light: colour('edf6b0') },
  glass: { step: 18, share: 0, light: colour('fffbe0') },
  hair: { step: 14, share: 0.02, light: colour('f0b27a') },
  bone: { step: 16, share: 0.01, light: colour('faf7f2') },
};
/** The family of each part. @type {('' | Family)[]} */
const FAMILY = ['', 'water', 'water', 'snow', '', 'gold', 'gold', 'gold', 'gold', 'gold', 'cloud', 'velvet', 'amber', 'amber', 'amber', 'amber', 'feather', '', 'gold', '', 'gold', 'glass', 'glass', 'glass', 'glass', 'glass', 'hair', 'billow', 'gold', '', 'bone', 'bone', '', ''];
// The light of the hair where it is not red: violet with the moth, blue with the window, of bone with the fire.
/** @type {Partial<Record<Living, number>>} */
const HAIR = { moth: SHEEN[SHEEN.length - 1], glass: colour('c0d4ec'), fire: colour('a1a097') };
// A cloud lit from within is lighter than any of its own colours.
const LIT = colours('c4bdac dddac6');

// ---- A figure out of its picture and its map ----

const NONE = { left: 0, top: 0, right: 0, bottom: 0 };
/** @type {Record<Place, Record<Living, Room>>} */
const ROOMS = {
  portrait: { mountain: NONE, storm: NONE, moth: NONE, bird: NONE, glass: NONE, fire: NONE },
  walk: { mountain: { left: 20, top: 4, right: 0, bottom: 0 }, storm: { left: 34, top: 8, right: 6, bottom: 0 }, moth: NONE, bird: NONE, glass: { left: 0, top: 4, right: 0, bottom: 0 }, fire: { left: 28, top: 0, right: 0, bottom: 0 } },
  ride: { mountain: NONE, storm: { left: 30, top: 0, right: 0, bottom: 4 }, moth: NONE, bird: NONE, glass: NONE, fire: { left: 42, top: 0, right: 0, bottom: 4 } },
};

/**
 * The room a figure needs round it in a place; its canvas's sides come out in
 * whole sixes (far-view.js inSixes).
 * @param {Living} living
 * @param {Place} place
 * @param {number} width of its picture
 * @param {number} height
 * @returns {Room}
 */
export function roomOf(living, place, width, height) {
  const { left, top, right, bottom } = ROOMS[place][living];
  if (place === 'portrait') return { left, top, right, bottom };
  const sixes = (/** @type {number} */ size) => Math.ceil(size / 6) * 6 - size;
  return { left, top, right: right + sixes(left + width + right), bottom: bottom + sixes(top + height + bottom) };
}

/**
 * @param {Living} living
 * @param {Place} place
 * @param {Uint32Array} picture the pictures in a row, as a canvas gives them
 * @param {Uint32Array} map as many of the same size
 * @param {{ width: number, height: number, frames: number }} size of one, and how many
 * @returns {Figure}
 */
export function figureOf(living, place, picture, map, { width: wide, height: high, frames }) {
  /** @param {number} one a pixel of the map */
  const partOf = (one) => (one >>> 24 ? one & 255 : 0);
  /** @param {number} one */
  const newly = (one) => partOf(one) === PART.billow || (partOf(one) === PART.amber && isWing((one >>> 8) & 255)) || (partOf(one) === PART.snow && isHeap((one >>> 8) & 255));
  const anew = map.some(newly);
  const room = roomOf(living, place, wide, high);
  const width = room.left + wide + room.right;
  const height = room.top + high + room.bottom;

  // Counted first, so that every part has its place in the lists at once.
  // (Colours without their last byte, which is the same in all: smaller keys.)
  const from = new Int32Array(frames * PARTS + 1);
  /** @type {Record<string, Map<number, number>>} */
  const seen = Object.fromEntries(Object.keys(FAMILIES).map((family) => [family, new Map()]));
  for (let y = 0, n = 0; y < high; y += 1) {
    for (let frame = 0; frame < frames; frame += 1) {
      for (let x = 0; x < wide; x += 1, n += 1) {
        const part = partOf(map[n]);
        if (!part) continue;
        from[frame * PARTS + part + 1] += 1;
        const counts = seen[FAMILY[part]];
        const one = picture[n] & 0xffffff;
        counts?.set(one, (counts.get(one) ?? 0) + 1);
      }
    }
  }
  for (let n = 1; n < from.length; n += 1) from[n] += from[n - 1];
  /** @type {Record<string, Uint32Array>} */
  const ramps = { lit: LIT, ember: EMBER };
  /** @type {Record<string, Map<number, number>>} the step of each colour */
  const steps = {};
  for (const [family, counts] of Object.entries(seen)) {
    const known = FAMILIES[/** @type {Family} */ (family)];
    const ramp = rampOf(counts, family === 'hair' ? { ...known, light: HAIR[living] ?? known.light } : known);
    ramps[family] = ramp;
    steps[family] = new Map([...counts.keys()].map((one) => [one, nearest(ramp, one)]));
  }
  if (anew && living === 'storm') ramps.glow = GLOW;
  if (anew && living === 'moth') ramps.sheen = SHEEN;
  if (living === 'bird') Object.assign(ramps, plumes(ramps.feather));
  if (living === 'glass') Object.assign(ramps, panes(ramps.glass));

  const bytes = () => new Uint8Array(from[from.length - 1]);
  const cells = { from, at: new Uint16Array(from[from.length - 1]), tone: bytes(), a: bytes(), b: bytes(), p: bytes(), q: bytes() };
  const next = from.slice();
  const base = Array.from({ length: frames }, () => new Uint32Array(width * height));
  let top = height;
  for (let y = 0, n = 0; y < high; y += 1) {
    for (let frame = 0; frame < frames; frame += 1) {
      const row = (y + room.top) * width + room.left;
      base[frame].set(picture.subarray(n, n + wide), row);
      for (let x = 0; x < wide; x += 1, n += 1) {
        const part = partOf(map[n]);
        if (!part) continue;
        const cell = next[frame * PARTS + part]++;
        cells.at[cell] = row + x;
        cells.a[cell] = (map[n] >>> 8) & 255;
        cells.b[cell] = (map[n] >>> 16) & 255;
        if (y + room.top < top) top = y + room.top;
        cells.tone[cell] = steps[FAMILY[part]]?.get(picture[n] & 0xffffff) ?? 0;
        if (part !== PART.cloud) continue;
        cells.p[cell] = mod(Math.round((x * 0.33 + y * 0.21) * ROUND), 64);
        cells.q[cell] = mod(Math.round((x * -0.19 + y * 0.37 + 1.7) * ROUND), 64);
      }
    }
  }
  /** @type {Figure} */
  const figure = { living, place, anew, width, height, room, frames, base, cells, ramps, spots: [], top };
  if (anew && living === 'mountain' && place === 'ride') figure.stripes = stripesOf(cells);
  if (living === 'bird') figure.turned = turnedOf(ramps, place);
  if (living === 'fire') {
    const blush = like(ramps.bone, BLUSH);
    Object.assign(ramps, { blaze: BLAZE, coal: COAL, blush, flush: blush.map((one, n) => between(ramps.bone[n], one, 0.5)), sheen: like(ramps.hair, GLOWING) });
    figure.fire = fireOf(figure);
  }
  for (let frame = 0; frame < frames; frame += 1) figure.spots.push(spotsOf(figure, frame));
  return figure;
}

/**
 * The ramp of a family in a picture: from the darkest to the lightest of the
 * colours it has there (not of a few pixels), in steps as large as each other,
 * so that an effect is as strong in every picture. A step is one of its own
 * colours, or, where it has none so light, one between the two next to it.
 * @param {Map<number, number>} counts how many pixels of each colour
 * @param {{ step: number, share: number, light: number }} family
 */
function rampOf(counts, { step, share, light: lightest }) {
  const few = [...counts.values()].reduce((sum, count) => sum + count, 0) * share;
  // Of those nearly as light as each other the one it has the most of.
  const own = [...counts].filter(([, count]) => count > few).sort(([, some], [, other]) => other - some).map(([one]) => (one | 0xff000000) >>> 0);
  /** @type {number[]} */
  const kept = [];
  for (const one of own) if (!kept.some((other) => Math.abs(light(one) - light(other)) < step / 3)) kept.push(one);
  if (kept.length === 0) return new Uint32Array(0);
  kept.sort((one, other) => light(one) - light(other));
  if (light(lightest) - light(kept[kept.length - 1]) > step / 3) kept.push(lightest);
  const low = light(kept[0]);
  const high = light(kept[kept.length - 1]);
  const steps = Math.max(1, Math.round((high - low) / step));
  return Uint32Array.from({ length: steps + 1 }, (_, n) => {
    const wanted = low + ((high - low) * n) / steps;
    const near = kept.reduce((best, one) => (Math.abs(light(one) - wanted) < Math.abs(light(best) - wanted) ? one : best));
    if (Math.abs(light(near) - wanted) < step / 3) return near;
    const over = kept.findIndex((one) => light(one) > wanted);
    return between(kept[over - 1], kept[over], (wanted - light(kept[over - 1])) / (light(kept[over]) - light(kept[over - 1])));
  });
}

/** @param {Uint32Array} ramp @param {number} one */
function nearest(ramp, one) {
  let best = 0;
  for (let step = 1; step < ramp.length; step += 1) if (Math.abs(light(ramp[step]) - light(one)) < Math.abs(light(ramp[best]) - light(one))) best = step;
  return best;
}

/** @param {Figure} figure @param {number} frame @returns {Spots} */
function spotsOf({ living, anew, base, cells, width, height, place }, frame) {
  const picture = base[frame];
  const solid = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < width && y < height && picture[y * width + x] !== 0;
  /** The pixels of a part that pass, from the top. @param {number} part @param {(x: number, y: number) => boolean} wanted @returns {number[][]} x, y and the first of the map's numbers */
  const of = (part, wanted = () => true) => {
    const found = [];
    for (let n = cells.from[frame * PARTS + part]; n < cells.from[frame * PARTS + part + 1]; n += 1) {
      const x = cells.at[n] % width;
      const y = Math.floor(cells.at[n] / width);
      if (wanted(x, y)) found.push([x, y, cells.a[n]]);
    }
    return found;
  };
  /** The last row of a part. @param {number} part */
  const lowest = (part) => (cells.from[frame * PARTS + part + 1] > cells.from[frame * PARTS + part] ? Math.floor(cells.at[cells.from[frame * PARTS + part + 1] - 1] / width) : 0);
  /** @param {number[][]} list */
  const kept = (list) => Int16Array.from(list.flatMap(([x, y]) => [x, y]));
  const fromLeft = (/** @type {number[]} */ one, /** @type {number[]} */ other) => one[0] - other[0] || one[1] - other[1];

  // (The water's dark outline, where it has one, is the last row of it.)
  const low = Math.max(lowest(PART.water), lowest(PART.foam));
  const last = (/** @type {number} */ x, /** @type {number} */ y) => y > low - 16 && (!solid(x, y + 1) || !solid(x, y + 2));
  // (Of a waterfall no loose drops in the air.)
  const hem = [...of(PART.water, last), ...of(PART.foam, last).filter(([, , piece]) => !(anew && living === 'mountain' && piece))]
    .map(([x, y]) => [x, solid(x, y + 1) ? y + 1 : y])
    .filter(([x, y], n, all) => all.findIndex((one) => one[0] === x && one[1] === y) === n)
    .sort(fromLeft);
  // The snow under the sky, a dark outline between them or not: in a portrait
  // alone, for on the way nothing leaves the peak (flakes).
  const ridge = place === 'portrait' ? of(PART.snow, (x, y) => !solid(x, y - 1) || !solid(x, y - 2) || !solid(x, y - 3)) : [];
  /** @type {number[][]} the highest pixel of each spike */
  const tips = [];
  // (Drawn anew a crown's spikes have 8 more on their rim, and its cloud is of billows.)
  const billows = of(PART.billow).filter(([, , which]) => which < COLLAR);
  for (const one of of(PART.crown)) {
    const spike = billows.length > 0 ? one[2] % 8 : one[2];
    if (spike) tips[spike] ??= one;
  }
  const tail = Math.max(0, ...billows.map(([, , which]) => which));
  const eyed = of(PART.eyes);
  const [across, down] = [0, 1].map((side) => eyed.map((one) => one[side]));
  const under = lowest(PART.cloud);
  /** @type {number[]} the foot in front stands on the last run of pixels over the lowest rows */
  let sole = [];
  if (place === 'walk') {
    // (The foam of a waterfall lies behind him, a little lower than he stands.)
    const wet = anew && living === 'mountain' ? 3 + Math.max(0, ...of(PART.foam).flatMap(([x, , piece]) => (piece ? [] : [x]))) : 0;
    let ground = height - 1;
    while (ground > 0 && !picture.subarray(ground * width + wet, (ground + 1) * width).some((one) => one !== 0)) ground -= 1;
    let to = width - 1;
    while (to > wet && !solid(to, ground) && !solid(to, ground - 1)) to -= 1;
    let start = to;
    while (start > wet && (solid(start - 1, ground) || solid(start - 1, ground - 1) || solid(start - 1, ground - 2))) start -= 1;
    sole = [start, to, ground];
  }
  return {
    hem: kept(hem),
    lip: kept(hem.filter(([, y]) => y > low - 5)),
    peak: kept(ridge),
    tips: kept(tips.filter(Boolean).sort(fromLeft)),
    edge: kept([...of(PART.cloud), ...billows].filter(([x, y]) => !solid(x - 1, y) || !solid(x - 2, y))),
    tail: kept(billows.filter(([, , which]) => which === tail).sort(fromLeft)),
    skirt: kept(of(PART.cloud, (x, y) => y > under - 12 && (!solid(x, y + 1) || !solid(x, y + 2))).sort(fromLeft)),
    rim: Int16Array.from(of(PART.bolt).flatMap(([x, y]) => (!solid(x + 1, y) ? [x, y] : !solid(x - 1, y) ? [-x - 1, y] : []))),
    sole: Int16Array.from(sole),
    face: Int16Array.from(eyed.length > 0 ? [Math.min(...across) - 5, Math.max(...across) + 5, Math.min(...down) - 7, Math.max(...down) + 10] : []),
  };
}

// ---- Drawing ----

/**
 * A figure at a tick, with all that lives in it and leaves it, on a board of
 * the figure's size.
 * @param {Figure} figure
 * @param {number} moment in ticks
 * @param {Board} board
 * @param {{ seed?: number, marks?: boolean, back?: number, cut?: boolean, near?: boolean }} [how] `marks`: whether the hem
 *   of one on foot drips on the road and the cloud strikes it; `back`: how far the road goes back in a tick; `cut`, `near`:
 *   whether the black fire's cut is drawn with the figure, and whether the next one in the line is close behind (epic-fire.js)
 */
export function paintFigure(figure, moment, board, { seed = 0, marks = true, back = ROAD, cut = true, near = false } = PLAIN) {
  const tick = mod(moment, LOOP);
  const frame = tick % figure.frames;
  const { px } = board;
  px.set(figure.base[frame]);
  if (figure.living === 'mountain') {
    if (figure.anew) {
      paintFall(figure, frame, tick, seed, board);
      paintRim(figure, frame, tick, seed, board);
    } else {
      water(figure, frame, tick, px);
      foam(figure, frame, tick, seed, board);
    }
    snow(figure, frame, tick, seed, board);
    eyes(figure, frame, tick, px);
    if (figure.place === 'portrait') flakes(figure, tick, seed, board);
    if (marks && figure.place === 'walk') for (let step = 0; step < STEPS; step += 1) drip(figure, tick, step, board);
  } else if (figure.living === 'moth') (figure.anew ? paintWings : paintMoth)(figure, frame, tick, px);
  else if (figure.living === 'bird') paintBird(figure, frame, tick, px);
  else if (figure.living === 'glass') paintGlass(figure, frame, tick, px);
  else if (figure.living === 'fire') paintFire(figure, frame, tick, { seed, marks, cut, near }, board);
  else if (figure.anew) paintStorm(figure, frame, tick, { seed, marks, back }, board);
  else {
    cloud(figure, frame, tick, px);
    veins(figure, frame, tick, px);
    crown(figure, frame, tick, seed, px);
    arc(figure, frame, tick, seed, board);
    eyes(figure, frame, tick, px);
    if (figure.place === 'portrait') {
      staff(figure, frame, tick, seed, px);
      palm(figure, frame, tick, seed, board);
    } else if (figure.place === 'ride') tongues(figure, frame, tick, seed, board);
    else shreds(figure, tick, seed, board);
    if (marks && figure.place === 'walk') strike(figure, frame, tick, back, board);
  }
}
const PLAIN = {};

// ---- The mountain ----

// The water runs in strands a pixel wide (the map's), those in the middle of
// the cloak faster, pixels a tick. The speeds and the lengths go into each
// other so that the loop closes.
const SPEED = [2, 2.5, 3, 3.5];
const LONG = 120;
const STRANDS = 64;
// What runs down each strand: gleams with a bright head and a tail that thins
// out, the dark of the trough before each; as steps of the ramp.
const GLEAMS = gleams();
function gleams() {
  const made = new Int8Array(STRANDS * LONG);
  const lay = (/** @type {number} */ strand, /** @type {number} */ deep, /** @type {number} */ step) => {
    const at = mod(strand, STRANDS) * LONG + mod(deep, LONG);
    if (Math.abs(step) > Math.abs(made[at])) made[at] = step;
  };
  for (let strand = 0; strand < STRANDS; strand += 2) {
    for (let one = 0; one < 5; one += 1) {
      const head = one * 24 + (strand % 4 ? 12 : 0) + Math.floor(chance(strand, one, 1) * 9);
      const long = 9 + Math.floor(chance(strand, one, 2) * 8);
      const wide = chance(strand, one, 3) < 0.6 ? 2 : 1;
      for (let side = 0; side < wide; side += 1) for (let back = 0; back < long - side * 3; back += 1) lay(strand + side, head - side * 2 - back, back < long * 0.45 ? 3 : back < long * 0.75 ? 2 : 1);
      for (let side = 0; side < 2; side += 1) for (let on = 1; on < 4; on += 1) lay(strand + side, head - side * 2 + on, on < 3 ? -2 : -1);
    }
  }
  return made;
}
// Under them the whole stream swells and sinks in waves that lead in the
// middle: how long one is, and how fast it comes down.
const WAVE = 40;
const WAVE_SPEED = 3;

/** @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
function water({ cells, ramps }, frame, tick, px) {
  const { from, at, tone, a, b } = cells;
  const ramp = ramps.water;
  const top = ramp.length - 1;
  for (let n = from[frame * PARTS + PART.water]; n < from[frame * PARTS + PART.foam + 1]; n += 1) {
    const fast = a[n] >> 6;
    const wave = mod(b[n] - fast * 2 - WAVE_SPEED * tick, WAVE);
    let more = GLEAMS[(a[n] & 63) * LONG + mod(b[n] - Math.floor(SPEED[fast] * tick), LONG)] + (wave < 9 ? 1 : wave > 20 && wave < 30 ? -1 : 0);
    // Under the cloak, in the shade, it only glimmers.
    if (tone[n] < 3 && more > 2) more = 2;
    if (more) px[at[n]] = ramp[upTo(tone[n] + more, top)];
  }
}

/** The foam: the same water broken into bubbles, and the hem where it boils over. @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Board} board */
function foam({ cells, ramps, spots }, frame, tick, seed, board) {
  const { from, at, a, b } = cells;
  const { px, width } = board;
  const ramp = ramps.water;
  const top = ramp.length - 1;
  for (let n = from[frame * PARTS + PART.foam]; n < from[frame * PARTS + PART.foam + 1]; n += 1) {
    const bubble = chance((a[n] & 63) >> 1, mod(b[n] - 2 * tick, LONG) >> 1, seed);
    px[at[n]] = ramp[bubble < 0.55 ? top : bubble < 0.75 ? top - 1 : bubble < 0.9 ? top - 2 : top - 3];
  }
  const { hem } = spots[frame];
  for (let n = 0; n < hem.length; n += 2) {
    const boils = chance(hem[n], tick >> 1, seed + 5);
    if (boils > 0.45) continue;
    // Over its own dark edge, and a pixel or two beyond it.
    px[hem[n + 1] * width + hem[n]] = ramp[top - 1];
    under(board, hem[n], hem[n + 1] + 1, ramp[boils < 0.2 ? top : top - 2]);
    if (boils < 0.12) under(board, hem[n], hem[n + 1] + 2, ramp[top - 1]);
  }
}

// A glint of the snow, one in so many ticks: its arms at each of its four, how
// far they reach and how many steps they are from white.
const GLINT = 15;
const REACHES = [0, 1, 2, 1];
const PALER = [0, 1, 2, 2];

/** A gleam of the sun goes over the peaks, and in a portrait a crystal flashes here and there. @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Board} board */
function snow({ cells, ramps, spots, width, top: high }, frame, tick, seed, board) {
  const { from, at, tone } = cells;
  const ramp = ramps.snow;
  const top = ramp.length - 1;
  const sun = mod(tick, 40) * 5 - 20;
  for (let n = from[frame * PARTS + PART.snow]; n < from[frame * PARTS + PART.snow + 1]; n += 1) {
    const on = (at[n] % width) - width * 0.25 + (Math.floor(at[n] / width) - high) * 0.6 - sun;
    if (on > 0 && on < 7) board.px[at[n]] = ramp[on < 5 ? top : upTo(tone[n] - 2, top)];
  }
  const { peak } = spots[frame];
  const ice = ramps.water;
  for (let one = 0; one < 2 && peak.length > 0; one += 1) {
    const age = mod(tick + one * 7, GLINT);
    if (age > 3) continue;
    const spot = Math.floor(chance(one, Math.floor(mod(tick + one * 7, LOOP) / GLINT), seed + 3) * (peak.length / 2)) * 2;
    const reach = REACHES[age];
    for (let arm = reach; arm > 0; arm -= 1) {
      const tint = ice[upTo(ice.length - 1 - PALER[age] * arm, ice.length - 1)];
      put(board, peak[spot] - arm, peak[spot + 1], tint);
      put(board, peak[spot] + arm, peak[spot + 1], tint);
      put(board, peak[spot], peak[spot + 1] - arm, tint);
      put(board, peak[spot], peak[spot + 1] + arm, tint);
    }
    put(board, peak[spot], peak[spot + 1], ramp[top]);
  }
}

// The flakes that are in the air at once, how many ticks each falls, and how
// many pixels in one.
const FLAKES = { many: 6, life: 40, falls: 1.7 };

/**
 * In a portrait flakes come loose from the peaks and fall over the armour. On
 * the way nothing leaves the peak: the author, 25.12.2026, on the snow the wind
 * blew off it there: „to z czubka góry można wywalić”.
 * @param {Figure} figure
 * @param {number} tick
 * @param {number} seed
 * @param {Board} board
 */
function flakes({ ramps, spots }, tick, seed, board) {
  const { many, life, falls } = FLAKES;
  const { peak, face } = spots[0];
  const { snow: white, water: ice } = ramps;
  for (let one = 0; one < many && peak.length > 0; one += 1) {
    const since = tick + Math.floor(((one + chance(one, 4, seed) * 0.7) * life) / many);
    const age = mod(since, life);
    const turn = Math.floor(mod(since, LOOP) / life);
    const spot = Math.floor(chance(one, turn, seed + 9) * (peak.length / 2)) * 2;
    // No two as light as each other.
    const own = chance(one, turn, seed + 10);
    const x = Math.round(peak[spot] + 1.6 * SWELL[Math.round((age * 0.4 + own * 6) * ROUND) & 63]);
    const y = Math.round(peak[spot + 1] + age * falls * (1.2 - own * 0.4));
    // Never over the face.
    if (x > face[0] - 2 && x < face[1] + 2 && y > face[2] - 2 && y < face[3] + 2) continue;
    const old = age > life - 5;
    const lay = age > 2 ? put : under;
    // Two by two while it is near, less as it melts away.
    lay(board, x, y, old ? ice[ice.length - 5] : white[white.length - 1]);
    if (old && age > life - 3) continue;
    lay(board, x + 1, y, ice[ice.length - (old ? 5 : 3)]);
    if (old || own > 0.7) continue;
    lay(board, x, y + 1, ice[ice.length - 3]);
    lay(board, x + 1, y + 1, ice[ice.length - 5]);
  }
}

/** The eyes glint every few seconds; the storm's when it flashes. @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
function eyes({ living, anew, cells, ramps }, frame, tick, px) {
  const age = living === 'storm' ? flashed(tick) : mod(tick - 11, 40);
  if (age < 0 || age > 3) return;
  const ramp = living === 'storm' ? ramps.gold : ramps.water;
  // (Drawn anew only the iris, or the eye would be all white.)
  for (let n = cells.from[frame * PARTS + PART.eyes]; n < cells.from[frame * PARTS + PART.eyes + 1]; n += 1) if (!anew || cells.a[n]) px[cells.at[n]] = ramp[upTo(ramp.length - (age === 1 || age === 2 ? 1 : 3) - (anew ? 2 : 0), ramp.length - 1)];
}

// ---- What the walk leaves on the road ----

// The marks on the road (epic-ground.js) come back after so many steps, two to
// a stride of eight ticks. The figure and the road under it know by a step's
// number which one it is: where its drop falls, where its bolt strikes.
export const STEPS = 12;
const STRIDE = 8;
// A drop falls for four ticks: how much of its way is left at each.
const FALL = [1, 0.72, 0.42, 0.14];

/** How many ticks after step number `step` a drop of the cloak lands; -1 for every third one, which has none. @param {number} step */
const landsAfter = (step) => (step % 3 === 2 ? -1 : 1 + (step % 2));
/** Which pixel of the cloak's tip it leaves, as the cloak hangs when it does: where in the picture's `lip` its x stands. @param {Figure} figure @param {number} step */
function lipOf({ spots, frames }, step) {
  const { lip } = spots[lipFrame(step, frames)];
  return Math.floor(chance(step, 61) * (lip.length / 2)) * 2;
}
/** The picture in which it does. @param {number} step @param {number} frames */
const lipFrame = (step, frames) => mod(step * (STRIDE / 2) + landsAfter(step) - FALL.length, frames);

/** @param {Figure} figure @param {number} tick @param {number} step @param {Board} board */
function drip(figure, tick, step, board) {
  const { spots, frames, ramps } = figure;
  const lands = landsAfter(step);
  const left = mod(step * (STRIDE / 2) + lands - tick, STEPS * (STRIDE / 2));
  if (lands < 0 || left < 1 || left > FALL.length) return;
  if (figure.anew) {
    spray(figure, left, step, mod(step * (STRIDE / 2) + lands, frames), board);
    return;
  }
  const { lip } = spots[lipFrame(step, frames)];
  if (lip.length === 0) return;
  const from = lipOf(figure, step);
  const road = spots[mod(step * (STRIDE / 2) + lands, frames)].sole[2] + 1;
  const y = Math.round(road - (road - lip[from + 1] - 2) * FALL[FALL.length - left]);
  const ramp = ramps.water;
  // Behind his heels, where it falls past them.
  for (let up = 0; up < 3; up += 1) under(board, lip[from], y - up, ramp[ramp.length - 1 - up - (up >> 1)]);
}

/**
 * The marks a walk leaves, in the order of their steps: the tick of the walk
 * each comes at, where (`x`, the back of the sole or the bolt's foot, and the
 * row `y`, on the figure's board at that tick), how long the sole is and, of
 * the mountain's, where from `x` a drop splashes and how many ticks later; of a
 * storm's whether only embers stay there (`faint`). The last of the black fire's is no
 * step's but the gash where its cut comes down (`cut`).
 * @typedef {{ tick: number, x: number, y: number, long: number, drop: { x: number, lands: number } | null, faint?: boolean, cut?: boolean }} Mark
 * @param {Figure} figure
 * @param {number} [back] how far the road goes back in a tick
 * @param {number} [seed] which of those on the way
 * @param {boolean} [near] whether the next one in the line is close behind: then the cut comes down nearer
 * @returns {Mark[]}
 */
export function marksOf(figure, back = ROAD, seed = 0, near = false) {
  const { living, spots, frames, room } = figure;
  const every = living === 'storm' ? STRIDE : STRIDE / 2;
  const marks = Array.from({ length: (STEPS * (STRIDE / 2)) / every }, (_, step) => {
    const tick = step * every + (figure.anew && living === 'storm' ? mod(OUT, STRIDE) : 0);
    const { sole } = spots[mod(tick, frames)];
    // The cloud leaves embers where its tail touches the road, and once in a storm
    // the lightning strikes out of it, behind them.
    if (figure.anew && living === 'storm') {
      const { tail } = spots[mod(tick, frames)];
      const faint = mod(tick + ahead(seed), STORM) !== OUT;
      return { tick, x: faint ? tail[0] + 3 : footOf(tail, seed), y: sole[2] + 1, long: 0, drop: null, faint };
    }
    if (living === 'storm') return { tick, x: room.left + strikesAt(step), y: sole[2] + 1, long: 0, drop: null };
    const lands = landsAfter(step);
    const { lip } = spots[lipFrame(step, frames)];
    // Set down on the heel, the foot lies flat a tick or two later.
    const flat = [0, 1, 2].map((later) => spots[mod(tick + later, frames)].sole);
    const long = Math.max(...flat.map(([from, to]) => to - from + 1));
    // An eye, a feather, a rose or what burns there comes under the middle of it.
    if (living !== 'mountain') return { tick, x: sole[0] + (long >> 1), y: sole[2] + 1, long: 0, drop: null };
    const falls = lands < 0 || lip.length === 0 ? 0 : figure.anew ? leapOf(spots[mod(tick + lands, frames)].hem, step).down : lip[lipOf(figure, step)];
    return { tick, x: sole[0], y: sole[2] + 1, long, drop: falls ? { x: Math.round(falls + back * lands) - sole[0], lands } : null };
  });
  if (living === 'fire') {
    const { tick, x } = gashOf(seed, room, near);
    marks.push({ tick, x, y: marks[0].y, long: 0, drop: null, cut: true });
  }
  return marks;
}

// ---- The storm ----

// A light runs down every vein from the shoulder: once in so many ticks, so
// many pixels a tick, its head white, the vein cooling behind it. (The maps
// count the way down a vein in such stretches, tools/epic-maps.py FAST.)
const RUN = 30;
const FAST = 6;
/** @param {number} far down the vein @param {number} tick */
function pulse(far, tick) {
  const since = mod(tick, RUN) * FAST - far;
  return since < 0 ? -2 : since < FAST ? 5 : since < 2 * FAST ? 3 : since < 4 * FAST ? 1 : since < 9 * FAST ? 0 : -1;
}

// One short flash runs through everything from the crown to the hem, every
// seven or eight seconds, in no time: some thirty pixels a tick.
const FLASH = 60;
/** How many ticks ago it began, less than none before it. @param {number} tick */
const flashed = (tick) => mod(tick, FLASH) - 44;
/** @param {number} down rows under the crown's top @param {number} tick */
function flash(down, tick) {
  const age = flashed(tick);
  if (age < 0 || age > 5) return 0;
  const behind = age * 34 - down;
  return behind < 0 ? 0 : behind < 34 ? 3 : behind < 68 ? 1 : 0;
}

/** The billows roll, and the light in the veins lights them from within. @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
function cloud({ place, cells, ramps, spots, width, top: high }, frame, tick, px) {
  const { from, at, tone, a, b, p, q } = cells;
  const { cloud: ramp, lit } = ramps;
  const own = ramp.length - 1;
  const slow = Math.round((tick * 6 * 64) / LOOP);
  const slower = Math.round((tick * 9 * 64) / LOOP);
  const flashing = flashed(tick) >= 0 && flashed(tick) <= 5;
  // Where a bolt leaves it for the road (strike), it is lit too.
  const struck = place === 'walk' && mod(tick, STRIDE) < 2 && spots[frame].skirt.length > 0 ? rootOf(spots[frame].skirt, tick) : -1;
  for (let n = from[frame * PARTS + PART.cloud]; n < from[frame * PARTS + PART.cloud + 1]; n += 1) {
    const swell = SWELL[(p[n] - slow) & 63] + SWELL[(q[n] - slower) & 63];
    let step = tone[n] + (swell > 1.1 ? 2 : swell > 0.45 ? 1 : swell < -1.1 ? -2 : swell < -0.45 ? -1 : 0);
    const near = a[n];
    let glow = 0;
    if (near < 10) {
      const runs = pulse(b[n], tick);
      if (runs === 5) glow = near < 2 ? 5 : near < 4 ? 4 : near < 6 ? 3 : near < 8 ? 2 : 1;
      else if (runs === 3) glow = near < 3 ? 3 : near < 5 ? 2 : near < 7 ? 1 : 0;
      else if (runs === 1) glow = near < 3 ? 2 : near < 5 ? 1 : 0;
    }
    if (flashing) {
      // (Its front keeps to the billows, not to a row.)
      const flare = flash(Math.floor(at[n] / width) - high + (SWELL[p[n]] + SWELL[q[n]]) * 5, tick);
      if (flare) glow = Math.max(glow, near < 4 ? flare * 2 : near < 8 ? flare + 2 : flare);
    }
    if (struck >= 0) {
      const away = Math.abs((at[n] % width) - spots[frame].skirt[struck]) + Math.abs(Math.floor(at[n] / width) - spots[frame].skirt[struck + 1]);
      if (away < 12) glow = Math.max(glow, (away < 4 ? 5 : away < 8 ? 3 : 1) - (mod(tick, STRIDE) ? 1 : 0));
    }
    step += glow;
    // Lighter than itself only close to the vein, so that the billows are
    // still seen in the light.
    const most = own + (glow && near < 4 ? Math.min(lit.length, near < 2 ? 2 : 1) : 0);
    if (step > most) step = most;
    if (step !== tone[n]) px[at[n]] = step > own ? lit[step - own - 1] : ramp[step < 0 ? 0 : step];
  }
}

/** The veins; those of the face only glow a little. @param {Figure} figure @param {number} frame @param {number} tick @param {Uint32Array} px */
function veins({ cells, ramps, width, top: high }, frame, tick, px) {
  const { from, at, tone, a } = cells;
  const ramp = ramps.gold;
  const face = from[frame * PARTS + PART.vein];
  for (let n = from[frame * PARTS + PART.lightning]; n < from[frame * PARTS + PART.vein + 1]; n += 1) {
    const flare = flash(Math.floor(at[n] / width) - high, tick);
    let more = Math.max(pulse(a[n], tick), flare ? flare * 2 : -2);
    if (n >= face) more = more > 0 ? 1 : 0;
    if (more) px[at[n]] = ramp[upTo(tone[n] + more, ramp.length - 1)];
  }
}

/** The crown crackles: each spike has a mood of its own for a tick or two, and a light that shoots up it. @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Uint32Array} px */
function crown({ cells, ramps, width }, frame, tick, seed, px) {
  const { from, at, tone, a, b } = cells;
  const ramp = ramps.gold;
  const flare = flash(0, tick);
  for (let n = from[frame * PARTS + PART.crown]; n < from[frame * PARTS + PART.crown + 1]; n += 1) {
    const shot = mod(tick * 5 + a[n] * 17, 60) - b[n];
    let more = a[n] ? Math.floor(chance(a[n], tick >> 1, seed) * 4) - 2 + (shot >= 0 && shot < 5 ? 4 : 0) : Math.floor(chance((at[n] % width) >> 2, tick, seed) * 3) - 1;
    if (flare) more = Math.max(more, flare > 1 ? 2 : 1);
    if (more) px[at[n]] = ramp[upTo(tone[n] + more, ramp.length - 1)];
  }
}

/** Now and then a spark jumps between two spikes. @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Board} board */
function arc({ spots, ramps }, frame, tick, seed, board) {
  const { tips } = spots[frame];
  const age = mod(tick, 10);
  if (age > 2 || tips.length < 4) return;
  const turn = Math.floor(mod(tick, LOOP) / 10);
  const one = Math.floor(chance(turn, 7, seed) * (tips.length / 2 - 1)) * 2;
  const { gold } = ramps;
  jag(board, tips[one], tips[one + 1], tips[one + 2], tips[one + 3], turn * 3 + age, gold[upTo(gold.length - (age === 2 ? 5 : 1), gold.length - 1)], 0, 2);
}

// A shred of cloud as it thins out: its shades, the lightest first.
const SHRED = [['..111...', '.1112222', '11222233', '.223333.', '...33...'], ['..1111..', '11122223', '.2222333', '...333..'], ['.1111...', '11222233', '...2333.'], ['.11122..', '..222333'], ['.112....', '...2233.'], ['.12..2..']].map(shaped);

/**
 * On foot the cloak leaves shreds of itself hanging in the air as it swings:
 * two at every tick come off the trailing edge, thin out on the wind and are
 * gone within a few pixels.
 * @param {Figure} figure
 * @param {number} tick
 * @param {number} seed
 * @param {Board} board
 */
function shreds({ frames, ramps, spots }, tick, seed, board) {
  const ramp = ramps.cloud;
  const own = ramp.length - 1;
  for (let age = SHRED.length - 1; age >= 0; age -= 1) {
    const { edge } = spots[mod(tick - age, frames)];
    for (let one = 0; one < 2 && edge.length > 0; one += 1) {
      const born = mod(tick - age, LOOP);
      const share = 0.3 + (one + chance(one, born, seed + 21)) * 0.35;
      const spot = Math.min(edge.length / 2 - 1, Math.floor(share * (edge.length / 2))) * 2;
      const { wide, high, shades } = SHRED[age];
      const left = Math.round(edge[spot] - 4 - age * 2.2);
      const top = Math.round(edge[spot + 1] - high / 2 - age * (0.15 + chance(one, born, seed + 22) * 0.6));
      for (let n = 0; n < shades.length; n += 1) {
        if (!shades[n]) continue;
        const tint = ramp[upTo(own - 1 - shades[n] * 1.5 - (age >> 1), own) | 0];
        const y = top + Math.floor(n / wide);
        if (age === 0) put(board, left + (n % wide), y, tint);
        else under(board, left + (n % wide), y, tint);
      }
    }
  }
}

const TONGUES = { long: 22, thick: 6, apart: 11, from: 0.35, lift: 2 };

/**
 * Under a rider the cloud's own rim streams: tongues of it fly off the trailing
 * edge, thin out and come apart at their ends, and the pieces go on with the
 * wind. Each hangs on one place of the edge.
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
  const ramp = ramps.cloud;
  const own = ramp.length - 1;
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
        // It grows out of the cloak, over its dark outline.
        if (out < 2) put(board, root - 1 - out, y + k, ramp[upTo(step, own)]);
        else under(board, root - 1 - out, y + k, ramp[upTo(step, own)]);
      }
    }
  }
}

/** Which of the marks on the road a tick of the walk is over: a bolt to a stride. @param {number} tick */
const strideOf = (tick) => Math.floor(mod(tick, STEPS * (STRIDE / 2)) / STRIDE);
/** Which pixel of the cloak's lowest rim it leaves from. @param {Int16Array} skirt @param {number} tick */
const rootOf = (skirt, tick) => Math.floor((0.12 + 0.2 * chance(strideOf(tick), 31)) * (skirt.length / 2)) * 2;
/** Where it strikes, in columns of the walk's picture. @param {number} stride */
const strikesAt = (stride) => 10 + Math.floor(chance(stride, 33) * 7);

/** Every second step a bolt strikes from the cloak into the road behind the heel. @param {Figure} figure @param {number} frame @param {number} tick @param {number} back @param {Board} board */
function strike({ spots, ramps, room }, frame, tick, back, board) {
  const age = mod(tick, STRIDE);
  const { skirt, sole } = spots[frame];
  if (age > 1 || skirt.length === 0) return;
  const { gold } = ramps;
  const top = gold.length - 1;
  const stride = strideOf(tick);
  const root = rootOf(skirt, tick);
  // A tick later its foot has gone back with the road.
  const x = room.left + strikesAt(stride) - Math.round(age * back);
  const road = sole[2] + 1;
  jag(board, skirt[root], skirt[root + 1] - 1, x, road, stride * 7 + age, gold[upTo(age ? top - 2 : top, top)], gold[upTo(top - (age ? 6 : 3), top)], 4);
  if (age === 0) {
    const fromX = Math.round((skirt[root] + x) / 2);
    const fromY = Math.round((skirt[root + 1] + road) / 2);
    jag(board, fromX, fromY, fromX - 5, fromY + 6, stride * 5 + 2, gold[upTo(top - 3, top)], 0, 2);
  }
}

// How far from its middle the ball of the staff is lit at each tick of a beat.
const BEAT = [0, 1, 2, 3, 2, 1, 0, -1];

/** @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Uint32Array} px */
function staff({ cells, ramps }, frame, tick, seed, px) {
  const { from, at, tone, a, b } = cells;
  const ramp = ramps.gold;
  const flare = flash(0, tick);
  const lit = BEAT[mod(tick, BEAT.length)];
  for (let n = from[frame * PARTS + PART.staff]; n < from[frame * PARTS + PART.staff + 1]; n += 1) {
    const on = a[n] ? chance(a[n], tick >> 1, seed + 51) : 0;
    let more = a[n] ? (on < 0.3 ? 4 : on < 0.6 ? 0 : -3) : b[n] <= lit ? 3 : b[n] === lit + 1 ? 1 : 0;
    if (flare) more = Math.max(more, 2);
    if (more) px[at[n]] = ramp[upTo(tone[n] + more, ramp.length - 1)];
  }
}

/** The bolt on the open palm: light shoots up it, its rim crackles, and a twig of it jumps out. @param {Figure} figure @param {number} frame @param {number} tick @param {number} seed @param {Board} board */
function palm({ cells, ramps, spots, width }, frame, tick, seed, board) {
  const { from, at, tone, a, b } = cells;
  const ramp = ramps.gold;
  const top = ramp.length - 1;
  const flare = flash(0, tick);
  for (let n = from[frame * PARTS + PART.bolt]; n < from[frame * PARTS + PART.bolt + 1]; n += 1) {
    const x = at[n] % width;
    const y = Math.floor(at[n] / width);
    let more = (mod(tick * 9 - b[n], 36) < 7 ? 3 : 0) + (a[n] ? Math.floor(chance(x, y, tick) * 4) - 3 : Math.floor(chance(x >> 1, y >> 1, tick) * 3) - 1);
    if (flare) more = Math.max(more, 2);
    if (more) board.px[at[n]] = ramp[upTo(tone[n] + more, top)];
  }
  const { rim } = spots[frame];
  for (let one = 0; one < 2 && rim.length > 0; one += 1) {
    const age = mod(tick + one * 3, 6);
    if (age > 1) continue;
    const turn = Math.floor(mod(tick + one * 3, LOOP) / 6);
    const spot = Math.floor(chance(one, turn, seed + 41) * (rim.length / 2)) * 2;
    const side = rim[spot] < 0 ? -1 : 1;
    const x = side < 0 ? -rim[spot] - 1 : rim[spot];
    const long = 5 + Math.floor(chance(one, turn, 42) * 5);
    jag(board, x + side, rim[spot + 1], x + side * long, rim[spot + 1] - 3 - Math.floor(chance(one, turn, 43) * 5), turn * 11 + one, ramp[upTo(age ? top - 3 : top, top)], 0, 2);
  }
}
