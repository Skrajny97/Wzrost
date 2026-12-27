// The Chata cut open laid out on the page (house-plan.js, house-art.js): the
// whole house with its forest, and a piece of it over the words of a window.
// Both stand on whole pixels of the screen, and what lies over them (the names,
// the places to tap) is told where the drawing's pixels fall.

import { screenPixels } from './crest.js';
import { fill, h } from './dom.js';
import { HOUSE, paintHouse } from './house-art.js';
import { desktopLayout } from './layout-mode.js';

// How many of the screen's pixels one pixel of a drawing takes: as many as let
// the house stand between the screen's edges, on a computer from the cellar to
// the roof as well. `whole`: on a phone too, a step smaller at the most.
export function timesFor(width, height, { phone, whole = false }) {
  const across = Math.max(1, Math.floor(width / HOUSE.narrow));
  const down = Math.max(1, Math.floor(height / HOUSE.height));
  if (!phone) return Math.max(2, Math.min(across, down));
  return whole && across > 3 ? Math.max(across - 1, Math.min(across, down)) : across;
}

// A canvas of so many of the screen's pixels; resizing one clears it, so only
// when it has to change.
function sized(canvas, width, height) {
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
}

/**
 * The house with its forest, on a phone from edge to edge of the screen: its
 * element and `draw(house)`, which lays it out for the width there is and
 * resolves once it is painted. `over(house, { at, box })` makes what lies on
 * it, with the places of a point [x, y] and of a box [x, y, width, height] of
 * the drawing as CSS variables.
 */
export function houseScene({ label, whole = false, over = () => [] }) {
  const canvas = h('canvas', { role: 'img', 'aria-label': label });
  const above = h('div', { class: 'house-over' });
  const element = h('div', { class: 'house-scene' }, canvas, above);
  function draw(house) {
    const phone = !desktopLayout();
    const ratio = screenPixels();
    const frame = element.parentElement;
    if (!frame) return Promise.resolve();
    // On a phone from the screen's own edge, past the page's margin.
    const edge = phone ? -frame.getBoundingClientRect().left : 0;
    const own = Math.round((phone ? document.documentElement.clientWidth : frame.clientWidth) * ratio);
    const bars = phone ? (document.getElementById('nav-main')?.offsetHeight ?? 0) : 24;
    const top = element.getBoundingClientRect().top + window.scrollY;
    const times = timesFor(own, (window.innerHeight - top - bars) * ratio, { phone, whole });
    const px = times / ratio;
    // An even number of columns, as many as fit, the house in their middle.
    const seen = Math.min(HOUSE.width, 2 * Math.floor(own / times / 2));
    const left = (HOUSE.width - seen) / 2;
    for (const [name, value] of Object.entries({ '--w': seen * px, '--h': HOUSE.height * px, '--left': edge + Math.floor((own - seen * times) / 2) / ratio })) element.style.setProperty(name, `${value}px`);
    element.classList.toggle('house-scene--framed', !phone || own - seen * times >= 2 * times);
    sized(canvas, seen * times, HOUSE.height * times);
    const at = ([x, y]) => ({ '--x': `${(x - left) * px}px`, '--y': `${y * px}px` });
    fill(above, over(house, { at, box: ([x, y, width, height]) => ({ ...at([x, y]), '--w': `${width * px}px`, '--h': `${height * px}px` }) }));
    return paintHouse(canvas, house, { left, times });
  }
  return { element, draw };
}

// How many columns of the scene a window has to show, and whether it stops at
// the walls of the house: the cellar is narrower than the house, in the earth.
const NEEDS = { cellar: { need: 158, walls: false }, guest: { need: 110, walls: true } };
const NEED = { need: 196, walls: true };

/**
 * A piece of the scene as wide as its window: that of a room (`id`) or of the
 * guest. It goes on at both sides of what has to be seen, but not by a few
 * columns past a wall of the house, which would be a strip of the forest at
 * the edge. `over({ at, px })` as in the whole scene; `px`: how many CSS pixels
 * a pixel of the drawing takes. `most`: the share of the screen's height it may
 * take, where a list under it has to be seen as well.
 */
export function housePicture(id, { over = () => [], most = 1 } = {}) {
  const [middle, top, height, first = 0] = (HOUSE.rooms[id] ?? HOUSE.guest).view;
  const { need, walls } = NEEDS[id] ?? NEED;
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const above = h('div', { class: 'house-over' });
  const element = h('div', { class: 'house-picture' }, canvas, above);
  function draw(house) {
    const frame = element.parentElement;
    if (!frame) return Promise.resolve();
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
    fill(above, over({ at: ([x, y]) => ({ '--x': `${(x - left) * px}px`, '--y': `${(y - top) * px}px` }), px }));
    return paintHouse(canvas, house, { left, top, times });
  }
  return { element, draw };
}
