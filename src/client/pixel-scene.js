// A drawing painted from its pieces in whole pixels of the screen: each of its own
// takes the same whole number of them, so that none comes out wider than the one
// beside it: the Chata cut open, the boards of the camp and of the places, and the
// horses of the Stajnia (stable.js).

import { screenPixels } from './crest.js';
import { fill, h } from './dom.js';
import { desktopLayout } from './layout-mode.js';

async function load(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
// Each picture once, and asked for anew after it failed to come.
const kept = new Map();
export function once(key, make) {
  if (!kept.has(key)) {
    const made = make();
    kept.set(key, made);
    made.catch(() => kept.delete(key));
  }
  return kept.get(key);
}
export const pictureFrom = (src) => once(src, () => load(src));

// A canvas of so many of the screen's pixels; resizing one clears it, so only
// when it has to change.
export function sized(canvas, width, height) {
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
}

/**
 * The pieces, from the back to the front, on a canvas already as large as it needs,
 * each pixel of a drawing `times` of the screen's. A piece is a promise of [its
 * picture, its first column and row]; `left` and `top`: the first column and row in
 * sight. On an empty canvas the backmost one shows as soon as it has come, the rest
 * together, with the `light` over them (lightOn, board-light.js) where there is one.
 * `says`: what is painted, in words: what already stands on the canvas is not painted
 * again. Resolves once it is painted, or at once when something else was asked for on the
 * same canvas meanwhile.
 */
export async function paintPieces(canvas, pieces, { left = 0, top = 0, times }, { light = null, says = null } = {}) {
  const whole = says && JSON.stringify([says, left, top, times, canvas.width, canvas.height]);
  if (whole && canvas.stands === whole) return;
  const turn = (canvas.turn = (canvas.turn ?? 0) + 1);
  canvas.stands = null;
  function show(come) {
    const paint = canvas.getContext('2d');
    paint.imageSmoothingEnabled = false;
    paint.clearRect(0, 0, canvas.width, canvas.height);
    for (const [picture, x, y] of come) {
      const [width, height] = [picture.naturalWidth ?? picture.width, picture.naturalHeight ?? picture.height];
      paint.drawImage(picture, (x - left) * times, (y - top) * times, width * times, height * times);
    }
  }
  if (pieces.length > 1) pieces[0].then((back) => canvas.turn === turn && !canvas.dataset.painted && show([back]), () => {});
  // A picture that does not come leaves its place empty.
  const come = (await Promise.allSettled(pieces)).filter((one) => one.status === 'fulfilled').map((one) => one.value);
  const lay = await Promise.resolve(light).catch(() => null);
  if (canvas.turn !== turn) return;
  show(come);
  lay?.(canvas.getContext('2d'), { left, top, times });
  if (come.length === pieces.length) canvas.stands = whole;
  canvas.dataset.painted = 'yes';
}

// A small picture alone, `times` of the screen's pixels to one of its own.
export async function paintAlone(canvas, picture, times) {
  const image = await picture;
  const [width, height] = [image.naturalWidth * times, image.naturalHeight * times];
  sized(canvas, width, height);
  Object.assign(canvas.style, { width: `${width / screenPixels()}px`, height: `${height / screenPixels()}px` });
  const paint = canvas.getContext('2d');
  paint.imageSmoothingEnabled = false;
  paint.drawImage(image, 0, 0, width, height);
}

// How large a pixel of a board comes out: on a phone as many of the screen's as let the
// columns with the places on them (`narrow`) stand between its edges, on a computer
// one of the page's. A screen of few pixels, where that would leave a small board in the
// middle of it or no room for those columns, has the whole of it drawn a step larger and
// shrunk to its width, a little softer.
const LEAST = 0.6;
const WIDEST = 620;
/** @param {{ width: number, narrow: number }} plan */
export function fitBoard({ width, narrow }, own, phone, ratio) {
  if (!phone) return { times: Math.max(1, Math.min(Math.floor(own / narrow), Math.floor(ratio + 0.4))) };
  const wide = Math.min(own, WIDEST * ratio);
  const times = Math.floor(wide / narrow);
  return times / ratio >= LEAST ? { times } : { times: times + 1, px: wide / ratio / width };
}

/**
 * A scene from edge to edge of a phone, on a computer in a frame: its element and
 * `draw`, which lays it out for the room there is and resolves once it is painted.
 * It takes the columns of the drawing (`width`), the first row shown and how many;
 * `fit(own, room, phone, ratio)`: how many of the screen's pixels one of the drawing
 * takes (`times`), where there are `own` across, `room` down to the screen's bottom
 * and `ratio` to one of the page's, and where the page then has to shrink it, how
 * many of the page's it takes (`px`); `paint(canvas, place)` (paintPieces); and
 * `over(places)`: what lies on it, told where a point [x, y] and a box [x, y,
 * columns, rows] of the drawing fall, as CSS variables (`at`, `box`), how large its
 * pixels are and which columns are in sight (styles.css has their width in `--across`).
 * `again()` is called when the room across has changed since, also with no resize of
 * the window: a page may still be settling as it is first drawn.
 */
export function pixelScene({ kind, label, again = () => {} }) {
  const canvas = h('canvas', { role: 'img', 'aria-label': label });
  const above = h('div', { class: 'pixel-over' });
  const element = h('div', { class: `pixel-scene ${kind}` }, canvas, above);
  let laid = { frame: null, across: null };
  const watch = globalThis.ResizeObserver ? new ResizeObserver(() => element.isConnected && laid.frame.clientWidth !== laid.across && again()) : null;
  function draw({ width, first = 0, rows, fit, paint, over = () => [] }) {
    const frame = element.parentElement;
    if (!frame) return Promise.resolve();
    if (frame !== laid.frame) {
      watch?.disconnect();
      watch?.observe(frame);
    }
    laid = { frame, across: frame.clientWidth };
    const phone = !desktopLayout();
    const ratio = screenPixels();
    // On a phone from the screen's own edge, past the page's margin.
    const edge = phone ? -frame.getBoundingClientRect().left : 0;
    const own = Math.round((phone ? document.documentElement.clientWidth : frame.clientWidth) * ratio);
    const bars = phone ? (document.getElementById('nav-main')?.offsetHeight ?? 0) : 24;
    const start = element.getBoundingClientRect().top + window.scrollY;
    const { times, px = times / ratio } = fit(own, (window.innerHeight - start - bars) * ratio, phone, ratio);
    // An even number of columns, as many as fit, the middle of the drawing in theirs.
    const seen = Math.min(width, 2 * Math.floor(own / (px * ratio) / 2 + 1e-6));
    const left = (width - seen) / 2;
    const beside = own - seen * px * ratio;
    for (const [name, value] of Object.entries({ '--w': seen * px, '--h': rows * px, '--across': seen * px, '--px': px, '--left': edge + Math.floor(beside / 2) / ratio })) element.style.setProperty(name, `${value}px`);
    element.classList.toggle('pixel-scene--framed', !phone || beside >= 2 * times);
    element.classList.toggle('pixel-scene--soft', px * ratio < times);
    sized(canvas, seen * times, rows * times);
    const at = ([x, y]) => ({ '--x': `${(x - left) * px}px`, '--y': `${(y - first) * px}px` });
    fill(above, over({ at, box: ([x, y, wide, high]) => ({ ...at([x, y]), '--w': `${wide * px}px`, '--h': `${high * px}px` }), px, times, left, seen }));
    return paint(canvas, { left, top: first, times });
  }
  return { element, draw };
}
