// @ts-check
// Whoever looks into a Chata walks about it in his own look, and those who came
// while its host was away walk through it once as he comes back (the author,
// 28.12.2026: „postać odwiedzająca chodzi po tym domu, jej skin w trakcie oglądania
// go, a później też jak posiadacz sprawdza Chatę to widzi jak przechodzi raz po domu
// ten właśnie skin”; DECISIONS.md, „Kto zajrzał do Chaty”), each on his way
// (house-way.js).
//
// A pixel of the figure is half a pixel of the house's, which makes it a grown-up beside
// its doors and beds. Where that is no whole number of the screen's pixels they are all of
// one size still, with an edge a little soft (as in sharp.js). With the game's animations
// off nobody walks: the figure stands in the Izba główna.

import { walkerSheet } from './art.js';
import { h } from './dom.js';
import { EACH, STANDING, STILL, boxOf, floorOf, lengthOf, momentOf, slid, upsOf, walkedOf, wayThrough } from './house-way.js';
import { motionOn } from './motion.js';
import { once, pictureFrom, sized } from './pixel-scene.js';
import { sheetUrl } from './scenes.js';
import { state } from './state.js';

/** @typedef {import('./house-way.js').Leg} Leg */
/** @typedef {import('./house-way.js').Box} Box */
/** @typedef {import('./house-way.js').Place} Place */
/** @typedef {{ classId: string, appearance: string, skin?: string | null, evolution?: string | null, outfit?: string | null }} Look */

// How long after one guest the next comes in, and how many rows the tallest needs.
const APART = 6500;
const TALL = 64;
// How near the names of two may come side by side, in the house's pixels.
const BESIDE = 6;

// The walk of a look, once for all of it: its picture, its frames' size, the row under its
// feet, its highest row, the middle of the feet as it stands, so that they stay where they
// are as it turns round, and how far it reaches from there; and `large`, as the screen
// shows it, while it walks. Null for a look not drawn walking.
/** @param {Look} look */
async function sheetOf(look) {
  const { size, frames } = state.content.animations.walk.walker;
  const file = walkerSheet(look.classId, look.appearance, look.skin, look.evolution, look.outfit);
  if (!file) return null;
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
    return { image, size, frames, head, feet, middle, reach: Math.ceil(reach / 2) + 1, large: /** @type {{ times: number, picture: HTMLCanvasElement } | null} */ (null) };
  });
}
/** @typedef {NonNullable<Awaited<ReturnType<typeof sheetOf>>>} Sheet */

// The same as large as the screen shows it, `times` of its pixels to one of the house's.
/** @param {Sheet} sheet @param {number} times @returns {HTMLCanvasElement} */
function enlarged(sheet, times) {
  if (sheet.large?.times === times) return sheet.large.picture;
  const { image, size, frames } = sheet;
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
  const picture = times % 2 === 0 ? drawn(image, times / 2, false) : drawn(drawn(image, times, false), times / 2, true);
  sheet.large = { times, picture };
  return picture;
}

/**
 * Who walks about a house on the page (house-scene.js): `over(house, places)` gives what
 * lies on its drawing, `begin(guests, { stays })` lets them in one after another, each
 * { look, name }, the name over him where there is one, and never over another's (upsOf);
 * where nothing moves only the last of them stands there. `stays`: he goes round and round
 * instead of once. `opened(open)`: told as the door opens and as it shuts.
 * @param {{ opened?: (open: boolean) => void }} [told]
 */
export function houseWalk({ opened = () => {} } = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (h('canvas', { class: 'house-walk', 'aria-hidden': 'true' }));
  /** @typedef {{ sheet: Sheet, way: Leg[] | null, at: number, stays: boolean, name: HTMLElement | null, size: number[], ups: number[], since: number, up: number | null }} Guest `size`: his name's; `ups`: how far up it goes turn by turn from where he was `since` (upsOf), and `up` how far it is, null while it is out of sight */
  /** @type {Guest[]} */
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
  let stands = '';

  // Where the name of a guest lies alone in so many ms: over his head and never past the
  // edge of the rooms, also as he goes through a wall between two of them.
  /** @param {Guest} guest @param {number} ms @returns {Place} */
  function nameAt({ sheet: { head, feet }, way, at, size: [wide, tall] }, ms) {
    const now = way ? momentOf(way, at + ms) : STANDING;
    if (!laid || !now || now.alpha === 0) return null;
    const floor = rooms.filter((id) => floorOf(id) === now.floor).map(boxOf);
    if (!floor.some(([x]) => now.x > x) || !floor.some(([x, , across]) => now.x < x + across)) return null;
    const { left, top, px, times } = laid;
    const x = Math.max(0, Math.min((canvas.width / times) * px - wide, (now.x - left) * px - wide / 2));
    const y = (now.floor - (feet - head) / 2 - 3 - top) * px - tall;
    return { floor: now.floor, box: [x, y, x + wide, y + tall] };
  }
  // How far up it belongs now.
  /** @param {Guest} guest */
  const upNow = ({ ups, at, since }) => ups[Math.min(ups.length - 1, Math.round((at - since) / EACH))] ?? 0;

  // `passed`: how many ms after the last time; none as it is laid out anew.
  /** @param {number} [passed] */
  function paint(passed = Infinity) {
    const brush = canvas.getContext('2d');
    if (!laid || !brush) return;
    const { left, top, px, times } = laid;
    const moments = guests.map(({ way, at }) => (way ? momentOf(way, at) : STANDING));
    // Nothing is drawn anew while nobody moves.
    const says = JSON.stringify([moments.map((now) => now && { ...now, x: Math.round(now.x * times) }), guests.map(upNow)]);
    if (says === stands) return;
    stands = says;
    brush.clearRect(0, 0, canvas.width, canvas.height);
    let door = false;
    for (const [index, { sheet }] of guests.entries()) {
      const now = moments[index];
      const floor = now && now.alpha > 0 ? rooms.filter((id) => floorOf(id) === now.floor).map(boxOf) : [];
      door ||= now?.open ?? false;
      if (!now || floor.length === 0) continue;
      const { size, feet, middle } = sheet;
      const [side, high, half] = [size, feet, middle].map((length) => Math.round((length * times) / 2));
      // Only inside the rooms: a wall between two of them, cut across, stands in front.
      brush.save();
      brush.beginPath();
      for (const [x, , wide] of floor) brush.rect((x - left) * times, 0, wide * times, canvas.height);
      brush.clip();
      brush.globalAlpha = now.alpha;
      brush.translate(Math.round((now.x - left) * times), (now.floor - top) * times);
      brush.scale(now.face, 1);
      brush.drawImage(enlarged(sheet, times), now.picture * side, 0, side, high, -half, -high, side, high);
      brush.restore();
    }
    /** @type {Box[]} */
    const named = [];
    for (const guest of guests) {
      const { name } = guest;
      if (!name) continue;
      const place = nameAt(guest, 0);
      name.hidden = !place;
      guest.up = place && slid(guest.up, upNow(guest), passed);
      if (!place || guest.up === null) continue;
      // Drawn anew till it is there, though nobody moves.
      if (guest.up !== upNow(guest)) stands = '';
      const [x, y, right, bottom] = place.box;
      name.style.transform = `translate(${x.toFixed(1)}px, ${(y - guest.up).toFixed(1)}px)`;
      named.push([x, y - guest.up, right, bottom - guest.up]);
    }
    for (const { element, box } of plates) element.classList.toggle('is-crossed', named.some((one) => one[0] < box[2] && one[2] > box[0] && one[1] < box[3] && one[3] > box[1]));
    if (door !== open) opened((open = door));
  }
  // How large the names of the guests are and how high they go, and where those of the rooms
  // lie on the layer of the figures, once it is laid out.
  function measure() {
    stands = '';
    plates = [];
    if (!laid || !canvas.parentElement || names.children.length === 0) return;
    const named = guests.filter(({ name }) => name);
    for (const guest of named) {
      if (!guest.name) continue;
      guest.name.hidden = false;
      guest.size = [guest.name.offsetWidth, guest.name.offsetHeight];
    }
    const turns = Math.ceil(Math.max(0, ...named.map(({ way, at }) => (way ? lengthOf(way) - at : 0))) / EACH) + 1;
    const all = upsOf(named.map((guest) => Array.from({ length: turns }, (_, turn) => nameAt(guest, turn * EACH))), BESIDE * laid.px);
    for (const [index, guest] of named.entries()) Object.assign(guest, { ups: all[index], since: guest.at });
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
    paint(passed);
    run();
  }
  function run() {
    if (frame || over || !canvas.isConnected || !guests.some(({ way }) => way)) return;
    if (motionOn()) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
      return;
    }
    // The animations were turned off as they walked: the last of them stands.
    for (const { name } of guests.splice(0, guests.length - 1)) name?.remove();
    guests[0].way = null;
    measure();
    paint();
  }

  const names = h('div', { class: 'house-walk-names', 'aria-hidden': 'true' });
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
        guests.push({ sheet, way: walk ? wayThrough(rooms, { leaves: !stays, reach: sheet.reach }) : null, at: -guests.length * APART, stays, name: plate, size: [0, 0], ups: [0], since: 0, up: null });
      }
      measure();
      paint();
      run();
    },
    // Nobody is there any more.
    end() {
      over = true;
      if (frame) cancelAnimationFrame(frame);
      for (const { sheet } of guests) sheet.large = null;
    },
  };
}
