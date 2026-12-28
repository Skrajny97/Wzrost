// @ts-check
// The way of whoever walks about a Chata (house-walk.js), worked out beforehand in the
// pixels of the house's drawing (house-plan.js) and in ms: in by the door of the Izba
// główna, along the floors of the rooms the house has, standing for a while here and
// there and turning round, up and down by the stairs behind the outer walls, and home by
// the same door. The picture of his walk goes by how far he has come, so that his feet
// never slip.

import { HOUSE } from './house-plan.js';

/** @typedef {{ kind: 'in' | 'walk' | 'stand' | 'away' | 'out', ms: number, x: number, to: number, face: number, floor: number, picture: number, open?: boolean }} Leg */
/** @typedef {{ x: number, floor: number, face: number, picture: number, alpha: number, open: boolean }} Moment */

// The walk's pictures (data/animations.json, walk.walker): how many, how far one of them
// takes the figure, in the house's pixels, and how long it shows. In STILL, the third,
// both feet are on the ground together, so a figure stands in that one, and between two
// stops it walks whole strides.
const PICTURES = 8;
export const STEP = 94 / 8 / 2;
const PACE = 140;
export const STILL = 2;
const STRIDE = PICTURES * STEP;

/** @param {string} id */
export const boxOf = (id) => HOUSE.rooms[/** @type {keyof typeof HOUSE.rooms} */ (id)].box;
// The row under the feet in a room, as the guests' (HOUSE.guests).
/** @param {string} id */
export const floorOf = (id) => boxOf(id)[1] + boxOf(id)[3] + 1;
// The rooms with a floor to walk on, in the order of the way round them. The cellar and
// the attic are too low, and full of things.
const ROOMS = ['main', 'guest', 'common', 'hunter'];
/** @param {string[]} rooms */
export const walkedOf = (rooms) => ROOMS.filter((id) => rooms.includes(id));

// The middle of the open door, and where one stands in each room with the way he faces:
// by the stove or the table, by the candle, by the guest book, by the hearth or the bear.
// On either floor they lie whole strides from each other.
const DOOR = 217;
/** @type {Record<string, [number, number][]>} */
const STOPS = {
  main: [[DOOR - 2 * STRIDE, -1], [DOOR - STRIDE, -1]],
  guest: [[DOOR + 2 * STRIDE, 1]],
  common: [[322, 1]],
  hunter: [[322 - 4 * STRIDE, 1], [322 - 4 * STRIDE, -1]],
};
// The outer walls, how far from one nothing is seen of the widest figure behind it, and
// how long the stairs take there.
const [LEFT, RIGHT] = [boxOf('main')[0], boxOf('guest')[0] + boxOf('guest')[2]];
const WIDEST = 37;
const STAIRS = 500;

/**
 * The way through a house with the rooms `rooms`, as legs one after another: in by the
 * door, or once more round from in front of it (`again`). `leaves`: out by the door in
 * the end. `reach`: how far the figure reaches from the middle of its feet. Everybody
 * stands here and there for a while of his own (`random`).
 * @param {string[]} rooms
 * @param {{ again?: boolean, leaves?: boolean, reach?: number, random?: () => number }} [how]
 * @returns {Leg[]}
 */
export function wayThrough(rooms, { again = false, leaves = false, reach = WIDEST, random = Math.random } = {}) {
  /** @type {Leg[]} */
  const way = [];
  let [x, floor, face, here] = [DOOR, floorOf('main'), -1, 'main'];
  /** @param {Leg['kind']} kind @param {number} ms @param {Partial<Leg>} [more] */
  const leg = (kind, ms, more) => way.push({ kind, ms, x, to: x, face, floor, picture: STILL, ...more });
  // From x to `to`, `begins`: with which picture, to come to a stop there in STILL.
  /** @param {number} to @param {number} [begins] */
  function walk(to, begins = STILL) {
    if (to === x) return;
    face = to < x ? -1 : 1;
    leg('walk', Math.round((Math.abs(to - x) / STEP) * PACE), { to, picture: begins });
    x = to;
  }
  /** @param {string} id @param {number} to */
  function go(id, to) {
    if (floorOf(id) !== floor) {
      // Behind the outer wall of the rooms one over the other, and out of it again up or
      // down there.
      const side = [here, id].includes('common') ? 1 : -1;
      const behind = (side < 0 ? LEFT : RIGHT) + side * reach;
      walk(behind);
      leg('away', STAIRS);
      floor = floorOf(id);
      const pictures = Math.abs(to - behind) / STEP;
      walk(to, STILL + Math.ceil(pictures / PICTURES) * PICTURES - pictures);
    } else walk(to);
    here = id;
  }
  if (!again) {
    leg('in', 700, { open: true });
    leg('stand', 500, { open: true });
  }
  for (const id of walkedOf(rooms)) {
    const [at, turned] = STOPS[id][Math.floor(random() * STOPS[id].length)];
    go(id, at);
    if (face !== turned) leg('stand', 500);
    face = turned;
    leg('stand', 1400 + Math.round(random() * 900));
  }
  go('main', DOOR);
  if (leaves) {
    leg('stand', 300, { open: true });
    leg('out', 600, { open: true });
  } else leg('stand', 1500);
  return way;
}

/** @param {Leg[]} way */
export const lengthOf = (way) => way.reduce((sum, { ms }) => sum + ms, 0);

/**
 * Where on his way one is after `ms` of it, or null before it and once it is over: the
 * middle of his feet and the row under them, which way he faces, the picture of the walk,
 * how much of him is seen, and whether the door stands open.
 * @param {Leg[]} way
 * @param {number} ms
 * @returns {Moment | null}
 */
export function momentOf(way, ms) {
  if (ms < 0) return null;
  let left = ms;
  for (const { kind, ms: long, x, to, face, floor, picture, open = false } of way) {
    if (left >= long) {
      left -= long;
      continue;
    }
    const share = left / long;
    const come = (to - x) * share;
    const alpha = kind === 'away' ? 0 : kind === 'in' ? Math.min(1, Math.max(0, share * 1.6 - 0.5)) : kind === 'out' ? Math.min(1, Math.max(0, 1.1 - share * 1.6)) : 1;
    return { x: x + come, floor, face, picture: Math.floor(picture + Math.abs(come) / STEP) % PICTURES, alpha, open };
  }
  return null;
}

// Where the one stands who does not walk, by the table (the game's animations off).
/** @type {Moment} */
export const STANDING = { x: 150, floor: floorOf('main'), face: 1, picture: STILL, alpha: 1, open: false };

// The names over the heads, looked at every EACH ms. SOON: how many such turns before two
// would meet the later guest's begins to slide over the other, and by when it is there
// (SLIDE, in ms, most of the way in three of them). LEAST: for how many it stays there, and
// LATER: for how many none may come near before it slides back. BETWEEN: what stays between
// two lines, in the page's pixels.
export const EACH = 60;
const [SOON, LEAST, LATER] = [5, 20, 30];
const SLIDE = 60;
const BETWEEN = 2;

/** @typedef {[number, number, number, number]} Box from the left and the top to the right and the bottom */
/** @typedef {{ floor: number, box: Box } | null} Place where a name lies alone and on which floor, null while it is out of sight */

/**
 * How far up each of the names over the heads goes, turn by turn, so that none ever lies
 * over another nor nearer than `beside` to its side: those of the guests who came later go
 * over the others', as every way is known beforehand. One height for as long as they are
 * near and where they part only for a moment, so that none goes up and down beside another.
 * @param {Place[][]} places of each name, turn by turn
 * @param {number} beside
 */
export function upsOf(places, beside) {
  /** @type {number[][]} */
  const all = [];
  for (const own of places) {
    // Between which heights over its place it would meet each of the others in a turn, with
    // where that one has just been and goes next, as it may be sliding.
    const near = own.map((place, turn) =>
      all.flatMap((ups, index) => {
        // One out of sight now may have gone or come a moment ago, between two turns.
        const its = places[index][turn] ?? places[index][turn - 1] ?? places[index][turn + 1];
        if (!place || !its || place.floor !== its.floor || place.box[0] >= its.box[2] + beside || place.box[2] <= its.box[0] - beside) return [];
        const lately = ups.slice(Math.max(0, turn - SOON), turn + 2);
        return [{ from: place.box[1] - its.box[3] + Math.min(...lately), to: place.box[3] - its.box[1] + Math.max(...lately) }];
      }),
    );
    const ups = own.map(() => 0);
    for (let turn = 0; turn < own.length; turn += 1) {
      if (near[turn].length === 0) continue;
      let last = Math.min(own.length - 1, turn + LEAST);
      for (let next = last; next < own.length && next - last <= LATER; next += 1) if (near[next].length > 0) last = next;
      const met = near.slice(turn, last + 1).flat();
      let over = 0;
      for (let one; (one = met.find(({ from, to }) => over > from && over < to)); ) over = one.to + BETWEEN;
      // A turn more: they may part between two.
      ups.fill(over, Math.max(0, turn - SOON), last + 2);
      turn = last;
    }
    all.push(ups);
  }
  return all;
}

/**
 * How far up a name is `passed` ms later on its way to `target`: there at once when it only
 * comes into sight (`up` null).
 * @param {number | null} up @param {number} target @param {number} passed
 */
export function slid(up, target, passed) {
  const rest = target - (up ?? target);
  return Math.abs(rest) < 0.5 ? target : target - rest * Math.exp(-passed / SLIDE);
}
