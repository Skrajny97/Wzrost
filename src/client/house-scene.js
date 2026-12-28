// The Chata cut open laid out on the page (house-plan.js, house-art.js): the
// whole house with its forest and garden, in the shape of its level, and a piece
// of it over the words of a window. Both stand on whole pixels of the screen
// (pixel-scene.js), and what lies over them (the names, the places to tap) is told
// where the drawing's pixels fall.

import { screenPixels } from './crest.js';
import { fill, h } from './dom.js';
import { HOUSE, paintHouse, shapeOf } from './house-art.js';
import { pixelScene, sized } from './pixel-scene.js';

// How many of the screen's pixels one pixel of a drawing takes: as many as let
// the house (`narrow`: its columns that must be seen) stand between the screen's
// edges, on a computer its `rows` from the cellar to the roof as well. On the
// narrowest phone the outer walls may leave the screen rather than the drawing
// shrink to a pixel (`least`: the columns of the rooms). `whole`: on a phone too,
// a step smaller at the most.
export function timesFor(width, height, rows, { phone, whole = false }) {
  const across = Math.max(1, Math.floor(width / HOUSE.narrow), Math.min(2, Math.floor(width / HOUSE.least)));
  const down = Math.max(1, Math.floor(height / rows));
  if (!phone) return Math.max(2, Math.min(across, down));
  return whole && across > 3 ? Math.max(across - 1, Math.min(across, down)) : across;
}

/**
 * The house with its forest (pixel-scene.js): its element, `draw(house)` and
 * `door(open)`, which opens and shuts its door as it is (house-walk.js).
 * `over(house, { at, box })` makes what lies on it.
 */
export function houseScene({ label, whole = false, over = () => [] }) {
  let shown = null;
  let open = false;
  let painted = null;
  const { element, draw: lay } = pixelScene({ kind: 'house-scene', label, again: () => draw(shown) });
  function draw(house) {
    shown = house;
    const { top, height } = shapeOf(house);
    return lay({
      width: HOUSE.width,
      first: top,
      rows: height,
      fit: (own, room, phone) => ({ times: timesFor(own, room, height, { phone, whole }) }),
      over: (places) => over(house, places),
      paint: (canvas, place) => {
        painted = { canvas, place };
        return paintHouse(canvas, { ...house, open }, place);
      },
    });
  }
  function door(now) {
    open = now;
    if (painted) paintHouse(painted.canvas, { ...shown, open }, painted.place);
  }
  return { element, draw, door };
}

// How many columns of the drawing a wall of the house takes, and how many of the
// scene a person's window has to show.
const WALL = 8;
const CLOSE = 110;

// The piece of the scene for the window of a room (`id`), of the guest at a place
// (`at`) or of the whole house: its middle column, first row and height, the
// columns that have to be seen, and whether it stops at the walls of the house,
// which the garden and the cellar in the earth do not.
function viewOf(house, { id, at = null }) {
  const place = at === null ? null : HOUSE.guests[at];
  if (place) return { middle: place.x + 18, top: place.foot - 76, height: 83, need: CLOSE, walls: true };
  if (!id) return { ...shapeOf(house), middle: HOUSE.width / 2, need: HOUSE.narrow, walls: false };
  const room = HOUSE.rooms[id];
  if (!room) return null;
  const [middle, top, height, first] = room.view;
  return { middle, top, height, first, need: room.box[2] + 2 * WALL, walls: !['garden', 'cellar'].includes(id) };
}

/**
 * A piece of the scene as wide as its window: `of`, a room ({ id }), a guest
 * ({ at }) or the whole house ({}). It goes on at both sides of what has to be
 * seen, but not by a few columns past a wall of the house, which would be a strip
 * of the forest at the edge. `over(house, { at, px })` as in the whole scene.
 * `most`: the share of the screen's height it may take, where a list under it has
 * to be seen as well.
 */
export function housePicture(of, { over = () => [], most = 1 } = {}) {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const above = h('div', { class: 'pixel-over' });
  const element = h('div', { class: 'house-picture' }, canvas, above);
  function draw(house) {
    const view = viewOf(house, of);
    const frame = element.parentElement;
    element.hidden = !view;
    if (!frame || !view) return Promise.resolve();
    const { middle, top, height, first = 0, need, walls } = view;
    const ratio = screenPixels();
    const style = getComputedStyle(frame);
    const wide = Math.floor((frame.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) * ratio);
    const times = Math.max(1, Math.min(Math.floor(wide / need), Math.floor((window.innerHeight * most * ratio) / height)));
    const fits = Math.floor(wide / times);
    const seen = Math.min(HOUSE.width, walls && fits - need < 12 ? need : fits);
    const left = Math.max(first, Math.min(HOUSE.width - seen, middle - Math.floor(seen / 2)));
    const px = times / ratio;
    sized(canvas, seen * times, height * times);
    Object.assign(canvas.style, { width: `${seen * px}px`, height: `${height * px}px` });
    fill(above, over(house, { at: ([x, y]) => ({ '--x': `${(x - left) * px}px`, '--y': `${(y - top) * px}px` }), px }));
    return paintHouse(canvas, house, { left, top, times });
  }
  return { element, draw };
}
