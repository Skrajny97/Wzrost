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
import { STANDING, STILL, boxOf, floorOf, lengthOf, momentOf, walkedOf, wayThrough } from './house-way.js';
import { motionOn } from './motion.js';
import { once, pictureFrom, sized } from './pixel-scene.js';
import { sheetUrl } from './scenes.js';
import { state } from './state.js';

/** @typedef {import('./house-way.js').Leg} Leg */
/** @typedef {[number, number, number, number]} Box from the left and the top to the right and the bottom */
/** @typedef {{ classId: string, appearance: string, skin?: string | null, evolution?: string | null, outfit?: string | null }} Look */

// How long after one guest the next comes in, and how many rows the tallest needs.
const APART = 6500;
const TALL = 64;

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
  let stands = '';

  function paint() {
    const brush = canvas.getContext('2d');
    if (!laid || !brush) return;
    const { left, top, px, times } = laid;
    const moments = guests.map(({ way, at }) => (way ? momentOf(way, at) : STANDING));
    // Nothing is drawn anew while nobody moves.
    const says = JSON.stringify(moments.map((now) => now && { ...now, x: Math.round(now.x * times) }));
    if (says === stands) return;
    stands = says;
    brush.clearRect(0, 0, canvas.width, canvas.height);
    let door = false;
    /** @type {Box[]} */
    const named = [];
    for (const [index, { sheet, name }] of guests.entries()) {
      const now = moments[index];
      const floor = now && now.alpha > 0 ? rooms.filter((id) => floorOf(id) === now.floor).map(boxOf) : [];
      if (name) name.hidden = !floor.some(([x, , wide]) => now && now.x > x && now.x < x + wide);
      door ||= now?.open ?? false;
      if (!now || floor.length === 0) continue;
      const { size, feet, middle, head } = sheet;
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
      if (name && !name.hidden) {
        // Over his head, and never past the edge of the rooms.
        const [wide, tall] = [name.offsetWidth, name.offsetHeight];
        const x = Math.max(0, Math.min((canvas.width / times) * px - wide, (now.x - left) * px - wide / 2));
        const y = (now.floor - (feet - head) / 2 - 3 - top) * px - tall;
        name.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        named.push([x, y, x + wide, y + tall]);
      }
    }
    for (const { element, box } of plates) element.classList.toggle('is-crossed', named.some((one) => one[0] < box[2] && one[2] > box[0] && one[1] < box[3] && one[3] > box[1]));
    if (door !== open) opened((open = door));
  }
  // Where the names of the rooms lie on the layer of the figures, once it is laid out.
  function measure() {
    stands = '';
    plates = [];
    if (!canvas.parentElement || names.children.length === 0) return;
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
    if (frame || over || !canvas.isConnected || !guests.some(({ way }) => way)) return;
    if (motionOn()) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
      return;
    }
    // The animations were turned off as they walked: the last of them stands.
    for (const { name } of guests.splice(0, guests.length - 1)) name?.remove();
    guests[0].way = null;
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
        guests.push({ sheet, way: walk ? wayThrough(rooms, { leaves: !stays, reach: sheet.reach }) : null, at: -guests.length * APART, stays, name: plate });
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
