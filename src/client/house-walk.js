// @ts-check
// Whoever looks into a Chata walks about it in his own look, and those who came
// while its host was away walk through it once as he comes back (the author,
// 28.12.2026: „postać odwiedzająca chodzi po tym domu, jej skin w trakcie oglądania
// go, a później też jak posiadacz sprawdza Chatę to widzi jak przechodzi raz po domu
// ten właśnie skin”; DECISIONS.md, „Kto zajrzał do Chaty”). In by the door of the Izba
// główna, along the floors of the rooms the house has, standing for a while here and
// there and turning round, up and down by the stairs behind the outer walls, and home
// by the same door.
//
// The way is worked out beforehand, in the pixels of the house's drawing
// (house-plan.js) and in ms, so that the feet never slip: the picture of the walk goes
// by how far the figure has come, and it stands with its feet together. A pixel
// of the figure is half a pixel of the house's, which makes it a grown-up beside its
// doors and beds. Where that is no whole number of the screen's pixels they are all of
// one size still, with an edge a little soft (as in sharp.js). With the game's
// animations off nobody walks: the figure stands in the Izba główna.

import { walkerSheet } from './art.js';
import { h } from './dom.js';
import { HOUSE } from './house-plan.js';
import { motionOn } from './motion.js';
import { once, pictureFrom, sized } from './pixel-scene.js';
import { sheetUrl } from './scenes.js';
import { state } from './state.js';

/** @typedef {{ kind: 'in' | 'walk' | 'stand' | 'away' | 'out', ms: number, x: number, to: number, face: number, floor: number, picture: number, open?: boolean }} Leg */
/** @typedef {{ x: number, floor: number, face: number, picture: number, alpha: number, open: boolean }} Moment */
/** @typedef {[number, number, number, number]} Box from the left and the top to the right and the bottom */
/** @typedef {{ classId: string, appearance: string, skin?: string | null, evolution?: string | null, outfit?: string | null }} Look */

// ---- The way ----

// The walk's pictures (data/animations.json, walk.walker): how many, how far one of them
// takes the figure, in the house's pixels, and how long it shows. In STILL, the third,
// both feet are on the ground together, so a figure stands in that one, and between two
// stops it walks whole strides.
const PICTURES = 8;
export const STEP = 94 / 8 / 2;
const PACE = 140;
const STILL = 2;
const STRIDE = PICTURES * STEP;

/** @param {string} id */
const boxOf = (id) => HOUSE.rooms[/** @type {keyof typeof HOUSE.rooms} */ (id)].box;
// The row under the feet in a room, as the guests' (HOUSE.guests).
/** @param {string} id */
const floorOf = (id) => boxOf(id)[1] + boxOf(id)[3] + 1;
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
    leg('walk', (Math.abs(to - x) / STEP) * PACE, { to, picture: begins });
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

// ---- The figures ----

// Where the one stands who does not walk, by the table; how long after one the next
// comes in; and how many rows the tallest needs.
/** @type {Moment} */
const STANDING = { x: 150, floor: floorOf('main'), face: 1, picture: STILL, alpha: 1, open: false };
const APART = 6500;
const TALL = 64;

// The walk of a look, once for all of it: its picture, its frames' size, the row under its
// feet, its highest row, the middle of the feet as it stands, so that they stay where they
// are as it turns round, and how far it reaches from there. Null for a look not drawn
// walking.
/** @param {Look} look */
function sheetOf(look) {
  const { walker } = state.content.animations.walk;
  const file = walkerSheet(look.classId, look.appearance, look.skin, look.evolution, look.outfit);
  if (!file) return Promise.resolve(null);
  const { size, frames } = walker;
  return once(`walker:${file}`, async () => {
    const image = await pictureFrom(sheetUrl(file, { frames, width: size, height: size }));
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: size * frames, height: size });
    const paint = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: true }));
    paint.drawImage(image, 0, 0);
    const { data } = paint.getImageData(0, 0, canvas.width, size);
    /** @param {number} row @param {number} [from] @param {number} [to] */
    const drawn = (row, from = 0, to = canvas.width) => {
      const columns = [];
      for (let x = from; x < to; x += 1) if (data[(row * canvas.width + x) * 4 + 3] > 127) columns.push(x - from);
      return columns;
    };
    let [head, feet] = [0, size];
    while (head < size - 1 && drawn(head).length === 0) head += 1;
    while (feet > 1 && drawn(feet - 1).length === 0) feet -= 1;
    const soles = Array.from({ length: 14 }, (_, up) => drawn(Math.max(0, feet - 1 - up), STILL * size, (STILL + 1) * size)).flat();
    const middle = soles.length > 0 ? Math.round((Math.min(...soles) + Math.max(...soles) + 1) / 2) : size / 2;
    let reach = 0;
    for (let row = head; row < feet; row += 1) for (const x of drawn(row)) reach = Math.max(reach, Math.abs((x % size) + 0.5 - middle));
    return { file, image, size, frames, head, feet, middle, reach: Math.ceil(reach / 2) + 1 };
  });
}
/** @typedef {NonNullable<Awaited<ReturnType<typeof sheetOf>>>} Sheet */

// The same as large as the screen shows it, `times` of its pixels to one of the house's.
/** @param {Sheet} sheet @param {number} times @returns {HTMLCanvasElement} */
function enlarged({ file, image, size, frames }, times) {
  const key = `${file}@${times}`;
  const kept = ENLARGED.get(key);
  if (kept) return kept;
  /** @param {CanvasImageSource} from @param {number} scale @param {boolean} smooth */
  const drawn = (from, scale, smooth) => {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: size * frames * scale, height: size * scale });
    const paint = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    paint.imageSmoothingEnabled = smooth;
    if (smooth) paint.imageSmoothingQuality = 'high';
    paint.drawImage(from, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  const made = times % 2 === 0 ? drawn(image, times / 2, false) : drawn(drawn(image, times, false), times / 2, true);
  ENLARGED.set(key, made);
  return made;
}
/** @type {Map<string, HTMLCanvasElement>} */
const ENLARGED = new Map();

/**
 * Who walks about a house on the page (house-scene.js): `over(house, places)` gives what
 * lies on its drawing, `begin(guests, { stays })` lets them in one after another, each
 * { look, name }, the name over him where there is one; where nothing moves only the last
 * of them stands there. `stays`: he goes round and round instead of once. `opened(open)`:
 * told as the door opens and as it shuts.
 * @param {{ opened?: (open: boolean) => void }} [told]
 */
export function houseWalk({ opened = () => {} } = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (h('canvas', { class: 'house-walk', 'aria-hidden': 'true' }));
  /** @type {{ sheet: Sheet, way: Leg[] | null, at: number, stays: boolean, name: HTMLElement | null }[]} */
  let guests = [];
  /** @type {string[]} */
  let rooms = [];
  /** @type {{ left: number, top: number, px: number, times: number } | null} */
  let laid = null;
  /** @type {{ element: HTMLElement, box: Box }[]} the names of the rooms on the beams, which give way to a guest's */
  let plates = [];
  let frame = 0;
  let last = 0;
  let open = false;
  let over = false;

  function paint() {
    const brush = canvas.getContext('2d');
    if (!laid || !brush) return;
    const { left, top, px, times } = laid;
    brush.clearRect(0, 0, canvas.width, canvas.height);
    let door = false;
    /** @type {Box[]} */
    const named = [];
    for (const guest of guests) {
      const { sheet, name, way, at } = guest;
      const now = way ? momentOf(way, at) : STANDING;
      const floor = now && now.alpha > 0 ? rooms.filter((id) => floorOf(id) === now.floor).map(boxOf) : [];
      if (name) name.hidden = !floor.some(([x, , wide]) => now && now.x > x && now.x < x + wide);
      door ||= now?.open ?? false;
      if (!now || floor.length === 0) continue;
      const { size, feet, middle, head } = sheet;
      const scale = times / 2;
      // Only inside the rooms: a wall between two of them, cut across, stands in front.
      brush.save();
      brush.beginPath();
      for (const [x, , wide] of floor) brush.rect((x - left) * times, 0, wide * times, canvas.height);
      brush.clip();
      brush.globalAlpha = now.alpha;
      brush.translate(Math.round((now.x - left) * times), (now.floor - top) * times);
      brush.scale(now.face, 1);
      brush.drawImage(enlarged(sheet, times), now.picture * size * scale, 0, size * scale, feet * scale, -middle * scale, -feet * scale, size * scale, feet * scale);
      brush.restore();
      if (name && !name.hidden) {
        // Over his head, and never past the edge of the rooms.
        const [wide, high] = [name.offsetWidth, name.offsetHeight];
        const x = Math.max(0, Math.min((canvas.width / times) * px - wide, (now.x - left) * px - wide / 2));
        const y = (now.floor - (feet - head) / 2 - 3 - top) * px - high;
        name.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        named.push([x, y, x + wide, y + high]);
      }
    }
    for (const { element, box } of plates) element.classList.toggle('is-crossed', named.some((one) => one[0] < box[2] && one[2] > box[0] && one[1] < box[3] && one[3] > box[1]));
    if (door !== open) opened((open = door));
  }
  // Where the names of the rooms lie on the layer of the figures.
  function measure() {
    plates = [];
    if (!canvas.parentElement || !names.hasChildNodes()) return;
    const { offsetLeft: x, offsetTop: y } = canvas;
    for (const element of /** @type {NodeListOf<HTMLElement>} */ (canvas.parentElement.querySelectorAll('.house-plate'))) {
      const [wide, high] = [element.offsetWidth / 2 + 2, element.offsetHeight / 2];
      const [middle, row] = [element.offsetLeft - x, element.offsetTop - y];
      plates.push({ element, box: [middle - wide, row - high, middle + wide, row + high] });
    }
  }

  /** @param {number} now */
  function tick(now) {
    frame = 0;
    if (over || !canvas.isConnected) return;
    // A page that was hidden goes on where it was left.
    const passed = Math.min(100, now - last);
    last = now;
    for (const guest of guests) {
      guest.at += passed;
      if (guest.way && guest.at >= lengthOf(guest.way)) {
        guest.at -= lengthOf(guest.way);
        guest.way = guest.stays ? wayThrough(rooms, { again: true, reach: guest.sheet.reach }) : [];
      }
    }
    guests = guests.filter(({ way, name }) => way === null || way.length > 0 || name?.remove());
    paint();
    run();
  }
  function run() {
    if (frame || over || guests.length === 0 || !canvas.isConnected || !motionOn()) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  const names = h('div', { class: 'house-walk-names' });
  return {
    /** @param {{ levels: Record<string, unknown> }} house @param {{ at: (place: number[]) => Record<string, string>, px: number, times: number }} places */
    over(house, { at, px, times }) {
      rooms = walkedOf(Object.keys(house.levels));
      const boxes = rooms.map(boxOf);
      const [left, right] = [Math.min(...boxes.map(([x]) => x)), Math.max(...boxes.map(([x, , wide]) => x + wide))];
      const [top, bottom] = [Math.min(...rooms.map(floorOf)) - TALL, floorOf('main')];
      laid = { left, top, px, times };
      sized(canvas, (right - left) * times, (bottom - top) * times);
      const place = { ...at([left, top]), '--w': `${(right - left) * px}px`, '--h': `${(bottom - top) * px}px` };
      for (const layer of [canvas, names]) for (const [name, value] of Object.entries(place)) layer.style.setProperty(name, value);
      // Drawn once it lies on the page again.
      queueMicrotask(() => {
        if (over) return;
        measure();
        paint();
        run();
      });
      return [canvas, names];
    },
    /** @param {{ look: Look, name?: string }[]} come @param {{ stays?: boolean }} [how] */
    async begin(come, { stays = false } = {}) {
      const walk = motionOn();
      const found = await Promise.all((walk ? come : come.slice(-1)).map(async ({ look, name = '' }) => ({ name, sheet: await sheetOf(look).catch(() => null) })));
      if (over) return;
      for (const { name, sheet } of found) {
        if (!sheet) continue;
        const plate = name ? h('span', { class: 'house-walk-name', text: name, hidden: true }) : null;
        if (plate) names.append(plate);
        guests.push({ sheet, way: walk ? wayThrough(rooms, { leaves: !stays, reach: sheet.reach }) : null, at: -guests.length * APART, stays, name: plate });
      }
      measure();
      paint();
      run();
    },
    // Nobody is there any more.
    end() {
      over = true;
      cancelAnimationFrame(frame);
    },
  };
}
