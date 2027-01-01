// @ts-check
// How the road answers an epic skin's steps (epic-paint.js), as numbers: under
// the heel of „Duch Gór” stone dust rolls out, two pebbles jump, a wet and
// frosty print stays and dries, and the drops from his cloak splash; under the
// hooves of his mount powder snow flies up. Where the lightning of „Gniew Niebios”
// goes into the road there is a flash, crumbs of light and a scorch that cools, and
// behind his cloud embers; the hooves under him strike sparks. An eye opens under the steps of „Zmierzchnica”, a
// feather of light lies where „Ptak z Wyraju” has trodden, and „Żywy Witraż”
// lets the light of his panes fall on the road. The steps of „Ostatnie Cięcie” burn
// black patches into it, whose red rims smoulder out, and his cut gashes it.
//
// Each mark is drawn at its age, in ticks since the step that made it, and
// hangs only on its number. Its place on the board stays; the board goes back
// with the road (epic-fx.js).

import { BLAZE, COAL } from './epic-fire.js';
import { EMBER } from './epic-moth.js';
import { chance, colours, put, shaped, under } from './epic-pixels.js';

/** @typedef {import('./epic-pixels.js').Board} Board */
/** @typedef {import('./epic-paint.js').Living} Living */

// The mountain's stone and ice, and the storm's gold as it cools.
const STONE = colours('5d666c 7b858a 9d9f9a b4b8b5 d4ddde');
const ICE = colours('265274 34698c 5aa0bf 8acee6 b5e1ee e0f1f5 f2fbfc');
const GOLD = colours('8a6a34 a87a2a dca936 f0c040 f9dc62 ffe98e fdfce6 ffffff');

/** For how many ticks a mark is there, on foot and under a mount. @type {Record<Living, { walk: number, ride: number }>} */
export const LIFE = { mountain: { walk: 20, ride: 14 }, storm: { walk: 20, ride: 7 }, moth: { walk: 18, ride: 11 }, bird: { walk: 18, ride: 11 }, glass: { walk: 18, ride: 11 }, fire: { walk: 20, ride: 11 } };
/** How far a mark reaches to each side of its place and over the road, in pixels. */
export const REACH = { back: 30, on: 26, up: 18, down: 4 };

// Where those on the way go clear of each other (a guild's five) no mark goes
// farther than to the next one. Dust, frost and sparks may end anywhere; an eye
// cut in two is no eye, so it closes in the last ticks before, and a feather, a rose
// and a patch that burns go out. How far such a mark reaches back of its place, and how many
// ticks its end takes.
/** @type {Partial<Record<Living, { walk: number, ride: number }>>} */
const WHOLE = { moth: { walk: 11, ride: 7 }, bird: { walk: 12, ride: 6 }, glass: { walk: 12, ride: 7 }, fire: { walk: 13, ride: 9 } };
const CLOSES = 3;
/**
 * How old a mark looks that is `age` ticks old and `far` pixels from there.
 * @param {Living} living
 * @param {'walk' | 'ride'} place
 * @param {number} age
 * @param {number} far
 * @param {number} back how far it goes back in a tick
 */
export function lookOf(living, place, age, far, back) {
  const reach = WHOLE[living]?.[place];
  if (reach === undefined) return age;
  const left = Math.floor((far - reach) / back) + 1;
  return left > CLOSES ? age : Math.max(age, LIFE[living][place] - 2 * Math.max(0, left));
}

/**
 * Draws one mark.
 * @param {Board} board
 * @param {Living} living
 * @param {'walk' | 'ride'} place
 * @param {{ x: number, y: number, long: number, drop?: { x: number, lands: number } | null, faint?: boolean, cut?: boolean }} mark where the back of the sole or the middle of the hoof comes down (epic-paint.js marksOf), the row it stands on, how long the sole is, the drop that splashes there, and whether only embers stay there or the cut came down
 * @param {number} number the mark's own
 * @param {number} age
 */
export function paintMark(board, living, place, { x, y, long, drop = null, faint = false, cut = false }, number, age) {
  if (age < 0 || age >= LIFE[living][place]) return;
  if (living === 'mountain') {
    if (place === 'ride') powder(board, x, y, number, age);
    else {
      print(board, x, y, long, number, age);
      stamp(board, x, y, long, number, age);
      if (drop) splash(board, x + drop.x, y, age - drop.lands);
    }
  } else if (living === 'moth') gaze(board, x, y, age, place === 'ride' ? SMALL : LARGE);
  else if (living === 'bird') plume(board, x, y, age, place);
  else if (living === 'glass') rose(board, x, y, age, place);
  else if (living === 'fire') (cut ? gash : sear)(board, x, y, number, age, place);
  else if (place === 'ride') spark(board, x, y, number, age);
  else scorch(board, x, y, number, age, faint);
}

/** How high something thrown up is after `age` ticks; below nothing once it lies. @param {number} age @param {number} speed @param {number} weight */
const height = (age, speed, weight) => speed * age - (weight * age * age) / 2;

/** A shape on the road, its shades by the number of their colour. @param {Board} board @param {import('./epic-pixels.js').Shape} shape @param {number} left @param {number} top @param {Uint32Array} tints */
function lay(board, { wide, shades }, left, top, tints) {
  for (let n = 0; n < shades.length; n += 1) if (shades[n]) put(board, left + (n % wide), top + Math.floor(n / wide), tints[shades[n]]);
}

// ---- The mountain on foot ----

// The sole on the road, heel to the left: how thick the frost lies, of nine;
// where it is thin the road shows between its crystals.
const SOLE = shaped(['...12321....1234443221...', '.25787652.25788888887631.', '3688999876788999999988741', '.3678876545677888887653..', '...1332......12333221....']);

/** @param {Board} board @param {number} x @param {number} y @param {number} long @param {number} number @param {number} age */
function print(board, x, y, long, number, age) {
  const life = LIFE.mountain.walk;
  // It spreads from the heel as the foot comes down, and melts from its rim.
  const grown = age === 0 ? 0.75 : 1;
  const melts = Math.max(0, (age - life * 0.3) / (life * 0.7)) * 8.3;
  const wide = long + 3;
  for (let row = 0; row < SOLE.high; row += 1) {
    for (let k = 0; k < wide * grown; k += 1) {
      const thick = SOLE.shades[row * SOLE.wide + Math.floor((k * SOLE.wide) / wide)];
      const own = chance(number, k, row);
      const left = thick - melts;
      // Every other crystal first, so that a thin place is a mesh and not a crowd.
      if (left < 0.5 || left < (((k + row) & 1 ? 1.5 : 4.5) + own * 3)) continue;
      const step = left > 6.5 ? 4 : left > 4 ? 3 : 2;
      put(board, x - 1 + k, y - 2 + row, ICE[own > 0.9 && age < life / 2 ? 6 : own < 0.2 ? step - 1 : step]);
    }
  }
  // Needles of ice stand up along it for a moment.
  if (age > 0 && age < 8) {
    for (let one = 0; one < 4; one += 1) {
      const k = Math.floor(((one + 0.2 + chance(number, one, 21) * 0.6) * long) / 4);
      const tall = Math.min(age, 1 + Math.floor(chance(number, one, 22) * 3), 8 - age);
      for (let up = 0; up < tall; up += 1) put(board, x + k, y - 2 - up, ICE[up === tall - 1 ? 5 : 3]);
    }
  }
}

// A cloud of dust as it rolls out along the road and thins, in three shades of
// stone.
const DUST = [
  ['.11.', '1122', '2233'],
  ['..11..', '.1112.', '111223', '222333'],
  ['..111..', '.111122', '1111223', '.22233.'],
  ['...11...', '.1111.2.', '11.11222', '.222.33.'],
  ['..1..1..', '.11..12.', '1..12..2', '..2...3.'],
  ['..1.....', '.....1..', '.1....2.', '...2....'],
].map(shaped);

/** @param {Board} board @param {number} x @param {number} y @param {number} long @param {number} number @param {number} age */
function stamp(board, x, y, long, number, age) {
  const cloud = DUST[age];
  const slowed = age * (1 - age * 0.07);
  // Two clouds roll back from the heel and one on from the toes.
  for (let one = 0; one < 3 && cloud; one += 1) {
    const { wide, high, shades } = cloud;
    const back = one < 2;
    const speed = back ? -1.2 - one * 2.1 - chance(number, one, 31) * 0.7 : 1.3 + chance(number, one, 31) * 0.6;
    const left = Math.round(x + (back ? 1 + one * 2 : long - 3) + speed * slowed) - (back ? wide - 1 : 0);
    const low = Math.round(y - (0.2 + chance(number, one, 32) * 0.4) * slowed * (one === 1 ? 1.7 : 1));
    for (let n = 0; n < shades.length; n += 1) {
      const k = n % wide;
      if (shades[n]) under(board, left + (back ? k : wide - 1 - k), low - high + 1 + Math.floor(n / wide), STONE[Math.max(0, 5 - shades[n] - (age > 2 ? 1 : 0) - (one === 1 ? 1 : 0))]);
    }
  }
  // Two pebbles jump, one behind him and one ahead, the first the bigger.
  for (let one = 0; one < 2; one += 1) {
    const at = age + 0.5;
    const up = height(at, 3 + chance(number, one, 33) * 1.1, 1.05);
    if (up < 0) continue;
    const left = Math.round(x + (one ? long : -4) + ((one ? 1.6 : -1.9) + chance(number, one, 34) - 0.5) * at);
    const top = Math.round(y - 1 - up);
    for (let k = 0; k < 3 - one; k += 1) {
      put(board, left + k, top, STONE[k === 0 ? 4 : 3]);
      put(board, left + k, top + 1, STONE[k === 0 ? 1 : 0]);
    }
  }
}

// A drop on the road: a small crown of water that opens and falls in; the
// shades of ice by their number.
const SPLASH = [['...', '.6.', '666'], ['5...5', '4...4', '.454.'], ['4.....4', '.......', '.32223.'], ['.......', '.......', '.1.1.1.']].map(shaped);

/** @param {Board} board @param {number} x @param {number} y @param {number} age */
function splash(board, x, y, age) {
  if (age >= 0 && age < SPLASH.length) lay(board, SPLASH[age], x - (SPLASH[age].wide >> 1), y - 2, ICE);
}

// ---- The mountain's mount ----

// Powder snow thrown up and back from a hoof, tick by tick: white where it is
// thick and new, bluer near the road and as it thins.
const POWDER = [
  ['......11..', '....11111.', '..11122222'],
  ['..1...1.......', '...11..1......', '.1.1111.11....', '...1112111....', '..111222221...', '....12233332..'],
  ['.1...1..........', '...1...1..1.....', '1..111..1.......', '..1.1112.11.....', '.1.11222211.1...', '...1.12223221...', '.....22333332...'],
  ['...1.....1......', '1....1..........', '..1.12..1..1....', '.1..112.21......', '...2.1222.12....', '.2...2.33.221...', '......23.3332...'],
  ['.1...2..........', '......1...2.....', '2...2..2........', '...2..2..3.1....', '.2...3..2..2....', '.......3..33....'],
  ['...2............', '.2.......2......', '......3.........', '...3.......3....', '.......3........'],
].map(shaped);
const SNOW = Uint32Array.of(0, ICE[6], ICE[5], ICE[4]);

/** @param {Board} board @param {number} x @param {number} y @param {number} number @param {number} age */
function powder(board, x, y, number, age) {
  // What falls back lies on the road, a small drift that melts from its ends.
  const life = LIFE.mountain.ride;
  const left = 1 - Math.max(0, age - 3) / (life - 3);
  const from = -Math.round((4 + chance(number, 1, 41) * 3) * left);
  const to = Math.round((5 + chance(number, 2, 41) * 3) * left);
  const heap = Math.round((chance(number, 3, 41) - 0.5) * 6 * left);
  for (let k = from; k <= to; k += 1) {
    const rim = Math.min(k - from, to - k);
    put(board, x + k, y, ICE[Math.max(3, (age < 6 ? 6 : age < 10 ? 5 : 4) - (rim > 0 ? 0 : 1))]);
    if (rim > 1) put(board, x + k, y + 1, ICE[age < 8 ? 4 : 3]);
    if (Math.abs(k - heap) < 1 + left * 2 && rim > 1) put(board, x + k, y - 1, ICE[age < 8 ? 6 : 5]);
  }
  if (age >= POWDER.length) return;
  const cloud = POWDER[age];
  // Every hoof throws it a little farther or higher than the last one.
  const back = Math.round(age * (0.7 + chance(number, 4, 41) * 0.8));
  const up = 1 + Math.round(age * (0.3 + chance(number, 5, 41) * 0.5));
  lay(board, cloud, x + 4 - cloud.wide - back, y - cloud.high + 1 - up, SNOW);
}

// ---- The storm ----

// Where a bolt strikes: white in its middle, by the steps of the gold.
const HIT = shaped(['.....5.....', '....576....', '...57765...', '..5777776..', '56777777765', '.567777765.']);

// How far a scorch reaches to each side, in its middle row and beside it, how hot
// it is and how old it looks from the first; the second one where the cloud has
// only touched the road, a thin and broken line.
const SCORCH = [{ halves: [10, 7], heat: 7.6, old: 0 }, { halves: [8, 4], heat: 6.4, old: 5 }];

/** @param {Board} board @param {number} x @param {number} y @param {number} number @param {number} age @param {boolean} faint */
function scorch(board, x, y, number, age, faint) {
  const { halves, heat, old } = SCORCH[faint ? 1 : 0];
  const life = LIFE.storm.walk;
  for (let row = -1; row < 2; row += 1) {
    const half = halves[Math.abs(row)];
    for (let k = -half; k <= half; k += 1) {
      const rim = Math.abs(k) / (half + 1);
      if (chance(number, k, row + 51) < ((age + (row ? 2 * old : old)) / life) * (0.3 + rim * 0.8)) continue;
      const hot = Math.floor(heat - rim * 3 - (row ? 1.5 : 0) - age * 0.36 + (chance(number, k, (age >> 1) + 60) - 0.5) * 1.6);
      if (hot >= 0) put(board, x + k, y + row, GOLD[Math.min(7, hot)]);
    }
  }
  if (faint) return;
  if (age === 0) lay(board, HIT, x - 5, y - 5, GOLD);
  crawl(board, x, y, number, age, 19);
  crumbs(board, x, y, number, age, 10, 0);
}

/** Crumbs of light thrown up, each with a tail that cools. @param {Board} board @param {number} x @param {number} y @param {number} number @param {number} age @param {number} many @param {number} lean */
function crumbs(board, x, y, number, age, many, lean) {
  for (let one = 0; one < many && age < 7; one += 1) {
    const speed = lean + (chance(number, one, 71) - 0.5) * 6.5;
    const rise = 1.6 + chance(number, one, 72) * 3.2;
    for (let back = 2; back >= 0; back -= 1) {
      const at = age + 0.6 - back * 0.3;
      const up = height(at, rise, 1.05);
      if (up < 0) continue;
      const hot = GOLD[Math.max(0, (age < 2 ? 7 : age < 4 ? 5 : 3) - back * 2)];
      if (back > 0) under(board, Math.round(x + speed * at), Math.round(y - 1 - up), hot);
      else put(board, Math.round(x + speed * at), Math.round(y - 1 - up), hot);
    }
  }
}

/**
 * What is left of the light runs along the road to both sides, a broken line
 * low over it: a few pixels farther each tick, thinner and cooler.
 * @param {Board} board
 * @param {number} x
 * @param {number} y
 * @param {number} number
 * @param {number} age
 * @param {number} far how far it gets
 */
function crawl(board, x, y, number, age, far) {
  if (age < 1 || age > 4) return;
  for (let side = -1; side <= 1; side += 2) {
    const reach = far * (0.7 + chance(number, side, 91) * 0.5) * (side < 0 ? 1 : 0.7);
    const from = age < 3 ? 1 : Math.round(reach * (age - 2) * 0.33);
    const to = Math.round(reach * CRAWLS[age]);
    let last = 0;
    for (let k = 1; k <= to; k += 1) {
      // It leaves the ground and comes back to it.
      const up = Math.floor(chance(number * 2 + side, k >> 1, 92 + (age >> 1)) * 3.4);
      const hot = GOLD[Math.max(0, 8 - age * 2 - (k > to - 3 ? 1 : 0))];
      if (k >= from) for (let row = Math.min(last, up); row <= Math.max(last, up); row += 1) put(board, x + side * k, y - row, hot);
      last = up;
    }
  }
}
const CRAWLS = [0, 0.55, 0.85, 1, 1];

// The flash under a hoof.
const FLINT = shaped(['.....5.....', '....555....', '..5577755..', '55777777755', '.555777555.']);

/** @param {Board} board @param {number} x @param {number} y @param {number} number @param {number} age */
function spark(board, x, y, number, age) {
  if (age === 0) lay(board, FLINT, x - 4, y - 4, GOLD);
  crawl(board, x + 1, y, number, age, 15);
  crumbs(board, x + 1, y, number, age, 9, -1.2);
}

// ---- The moth ----

// The eye of a moth's wing opens on the road where a foot has stood, looks, and
// closes. How far it reaches to each side and up and down, and how wide its
// iris is; and at each tick how far open it is and how hot (epic-moth.js EMBER).
const LARGE = { long: 11, tall: 3, iris: 1.9, open: [0.2, 0.6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.75, 0.6, 0.45, 0.3, 0.15, 0], hot: [9, 9, 9, 8, 8, 7, 7, 6, 6, 5, 5, 5, 4, 4, 3, 3, 2, 1] };
const SMALL = { long: 7, tall: 2, iris: 0.9, open: [0.3, 1, 1, 1, 1, 1, 1, 0.8, 0.6, 0.3, 0], hot: [9, 9, 8, 8, 7, 6, 6, 5, 4, 3, 2] };
const DUSK = colours('231932 342a52');

/** @param {Board} board @param {number} x its middle @param {number} y @param {number} age @param {typeof LARGE} eye */
function gaze(board, x, y, age, { long, tall, iris, open, hot }) {
  for (let k = -long; k <= long; k += 1) {
    const high = Math.round(tall * open[age] * (1 - (k * k) / ((long + 1) * (long + 1))));
    for (let row = -high; row <= high; row += 1) {
      const lid = Math.abs(row) === high;
      const far = Math.hypot(k / 1.7, row);
      const step = lid ? hot[age] - (Math.abs(k) > long - 3 ? 2 : 0) : far < 0.9 ? hot[age] + 1 : far < iris ? hot[age] - 2 : -1;
      if (step >= 0) put(board, x + k, y + row, EMBER[Math.min(EMBER.length - 1, step)]);
      else if (!lid) put(board, x + k, y + row, DUSK[far < iris + 1 ? 0 : 1]);
    }
  }
}

// ---- The bird of Vyraj ----

// Where a foot has stood a peacock's feather of light lies on the road, its
// quill behind and its spot ahead. The light draws it as it runs along it, the
// way it does over his own feathers (epic-bird.js): it is gold, turquoise, blue
// and green again, and its spot opens. Then it fades, the barbs from without and
// the spot last. By the numbers: the quill, the barbs by turns, the ring of the
// spot, its blue and its heart.
const FEATHER = {
  walk: shaped(['............23232323.....', '.......2.3232444443232...', '...2.2323232455555542323.', '1111111111145566665543232', '...2.2323232455555542323.', '.......2.3232444443232...', '............23232323.....']),
  ride: shaped(['......2323...', '..2.23444432.', '1111145665432', '..2.23444432.', '......2323...']),
};
// The barbs, two shades each: of the light, of what it leaves, and as they fade;
// and the spot's three the same way.
const BARBS = ['f5e48b edce79', '57edcd 30c4ac', '9db0f2 6b7cdb', '6b7cdb 4a55b4', '57edcd 1a8f80', '82ca71 2ba66b', '2ba66b 1a7b61', '1a7b61 0d4f48'].map(colours);
const SPOTS = ['f5e48b 57edcd c4fbee', 'f5e48b 57edcd ffffff', 'edce79 6b7cdb c4fbee', 'c9a24e 6b7cdb 2f2a6a', '936934 4a55b4 21244d'].map(colours);
// At each tick after the light has come there: which of them, and at each tick
// of the whole how many rows of barbs are left to a side.
const FADES = {
  walk: { barbs: [0, 1, 2, 3, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 7, 7, 7, 7], spot: [0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4], rows: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 1, 1, 0], runs: 9 },
  ride: { barbs: [0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7], spot: [0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4], rows: [2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0], runs: 7 },
};

/** @param {Board} board @param {number} x its middle @param {number} y @param {number} age @param {'walk' | 'ride'} place */
function plume(board, x, y, age, place) {
  const { wide, high, shades } = FEATHER[place];
  const { barbs, spot, rows, runs } = FADES[place];
  for (let n = 0; n < shades.length; n += 1) {
    const one = shades[n];
    const k = n % wide;
    const row = Math.floor(n / wide) - (high >> 1);
    const since = age - Math.floor(k / runs);
    if (one === 0 || since < 0 || (one < 4 && Math.abs(row) > rows[age])) continue;
    put(board, x - (wide >> 1) + k, y + row, one > 3 ? SPOTS[spot[since]][one - 4] : BARBS[barbs[since]][one === 2 ? 1 : 0]);
  }
}

// ---- The window ----

// The light he lets fall on the road: a rose of coloured panes, seen from the
// side, gold in its middle and with two rings round it. It lights up from the
// middle, and goes out from the rim. The lead between them is the road.
const ROSE = { walk: { long: 12, tall: 3 }, ride: { long: 7, tall: 2 } };
// The panes, each from its last glow to the light itself; and of which glass
// they are from the top of a ring to its foot, on both sides the same.
const PANES = { gold: colours('8b362a ef9b35 fbd957 fffbd5'), red: colours('520810 bc1930 e7553f f69a40'), blue: colours('25367f 3073c0 48b7ec 70dcf7'), violet: colours('571c55 8c2d97 bb5aab e89298') };
const RINGS = [
  [PANES.red, PANES.blue, PANES.red, PANES.blue, PANES.red],
  [PANES.blue, PANES.violet, PANES.gold, PANES.violet, PANES.blue],
];

/** @param {Board} board @param {number} x its middle @param {number} y @param {number} age @param {'walk' | 'ride'} place */
function rose(board, x, y, age, place) {
  const { long, tall } = ROSE[place];
  const left = Math.min(1, (2 * (LIFE.glass[place] - age)) / LIFE.glass[place]);
  const reach = Math.min((age + 1.4) / 3.4, 0.25 + 0.75 * left);
  for (let row = -tall; row <= tall; row += 1) {
    for (let k = -long; k <= long; k += 1) {
      const [across, down] = [Math.abs(k) / (long + 0.4), row / (tall + 0.4)];
      const far = Math.hypot(across, down);
      if (far > reach || (place === 'walk' && (Math.abs(far - 0.3) < 0.05 || Math.abs(far - 0.68) < 0.05))) continue;
      const turn = Math.min(4, Math.floor((Math.atan2(down, across) / Math.PI + 0.5) * 5));
      const glass = far < 0.3 ? PANES.gold : RINGS[far < 0.68 ? 0 : 1][turn];
      put(board, x + k, y + row, glass[age < 2 ? 3 : age < 6 || (left > 0.5 && far < 0.68) ? 2 : left > 0.25 ? 1 : 0]);
    }
  }
}

// ---- The black fire ----

// What a step burns into the road.
const SEAR = {
  walk: { halves: [6, 10, 12, 10, 6], tongues: [{ k: -7, tall: 8, late: 1 }, { k: -1, tall: 12, late: 0 }, { k: 5, tall: 10, late: 2 }, { k: 9, tall: 6, late: 1 }], dies: 13 },
  ride: { halves: [3, 6, 7, 5], tongues: [{ k: -3, tall: 7, late: 0 }, { k: 2, tall: 9, late: 1 }, { k: 5, tall: 5, late: 0 }], dies: 8 },
};

// (A look into a table for each pixel: five patches burn at once.)
const GRAIN = Float32Array.from({ length: 512 }, (_, n) => chance(n, 7, 113));
/** @param {number} number @param {number} k @param {number} row */
const grain = (number, k, row) => GRAIN[(number * 61 + k * 7 + row * 47) & 511];
// How a tongue narrows, in sixteenths of its height.
const THIN = Float32Array.from({ length: 16 }, (_, part) => (1 - part / 16) ** 0.7);

/** @param {Board} board @param {number} x its middle @param {number} y @param {number} number @param {number} age @param {'walk' | 'ride'} place */
function sear(board, x, y, number, age, place) {
  const { halves, tongues, dies } = SEAR[place];
  const life = LIFE.fire[place];
  const high = halves.length >> 1;
  const left = 1 - Math.max(0, age - life * 0.35) / (life * 0.65);
  const grown = Math.min(1, (age + 1.5) / 3);
  for (let row = 0; row < halves.length; row += 1) {
    const half = halves[row] * grown * (0.35 + 0.65 * left);
    const from = -Math.round(half - 1.6 * grain(number, 31, row));
    const to = Math.round(half - 1.6 * grain(number, 32, row));
    for (let k = from; k <= to; k += 1) {
      const rim = Math.min(k - from, to - k, row === 0 || row === halves.length - 1 ? 0 : 9);
      const own = grain(number, k, row);
      if (own > left * 1.25) continue;
      const glows = rim === 0 || (rim > 1 && own < 0.16 * left);
      const hot = (age < 2 ? 7 : age < 4 ? 6 : 2 + 3.6 * left) - (rim === 0 ? 0 : 1) + (grain(number + (age >> 1), k, row + 9) - 0.5) * 2.2;
      put(board, x + k, y - high + 1 + row, glows && hot > 0.5 ? BLAZE[Math.min(9, Math.round(hot))] : COAL[1]);
    }
  }
  // Tongues of the same black fire stand up out of it, and sink.
  for (let n = 0; n < tongues.length; n += 1) {
    const { k, tall, late } = tongues[n];
    const since = age - late;
    if (since < 0 || since >= dies) continue;
    const rises = Math.min(1, (since + 1) / 3) * (1 - Math.max(0, since - 3) / (dies - 3)) ** 0.8;
    const flickers = 0.8 + 0.35 * chance(number, k, age + 105);
    const reach = Math.round(tall * rises * flickers);
    for (let up = 0; up < reach; up += 1) {
      const part = up / reach;
      const wide = Math.round((tall > 9 ? 2.2 : 1.6) * THIN[Math.floor(part * 16)]);
      const lean = Math.round(Math.sin((age + k) * 1.1 - up * 0.55) * part * 1.8);
      for (let side = -wide; side <= wide; side += 1) {
        const edge = Math.abs(side) === wide || up === reach - 1;
        put(board, x + k + lean + side, y - 1 - up, edge ? BLAZE[Math.max(1, (since < 3 ? 6 : since < 7 ? 5 : 4) - (part > 0.7 ? 0 : 1))] : COAL[1]);
      }
    }
  }
  sparks(board, x, y, number, age, place === 'walk' ? 5 : 6);
}

/** Sparks skip back over the road. @param {Board} board @param {number} x @param {number} y @param {number} number @param {number} age @param {number} many */
function sparks(board, x, y, number, age, many) {
  for (let one = 0; one < many && age < 7; one += 1) {
    const speed = -1 - chance(number, one, 111) * 3;
    const rise = 1.4 + chance(number, one, 112) * 2;
    for (let late = 1; late >= 0; late -= 1) {
      const at = age + 0.6 - late * 0.35;
      // It falls back, and hops once more.
      const up = Math.abs(height(at, rise, 1)) * (height(at, rise, 1) < 0 ? 0.4 : 1);
      const hot = (age < 2 ? 8 : age < 4 ? 6 : 4) - late * 2;
      if (hot > 0 && up < 14) (late ? under : put)(board, Math.round(x + speed * at), Math.round(y - 1 - up), BLAZE[hot]);
    }
  }
}

/** The gash the cut leaves. @param {Board} board @param {number} x @param {number} y @param {number} number @param {number} age */
function gash(board, x, y, number, age) {
  const life = LIFE.fire.walk;
  const left = 1 - age / life;
  const half = Math.round(13 * Math.min(1, 0.5 + age * 0.4) * (0.25 + 0.75 * left));
  const hot = age < 2 ? 9 : age < 4 ? 8 : age < 6 ? 7 : Math.round(1 + 6 * left);
  for (let k = -half; k <= half; k += 1) {
    const rim = Math.abs(k) / (half + 1);
    const level = Math.round(hot - rim * 3);
    if (level > 0) put(board, x + k, y + Math.round(k * 0.12), BLAZE[level]);
    if (rim < 0.75) {
      put(board, x + k, y + 1 + Math.round(k * 0.12), age < 3 ? BLAZE[6] : COAL[1]);
      if (age > 1) put(board, x + k, y - 1 + Math.round(k * 0.12), COAL[1]);
      else put(board, x + k, y - 1 + Math.round(k * 0.12), BLAZE[5]);
    }
  }
  sparks(board, x, y, number + 40, age, 9);
}
