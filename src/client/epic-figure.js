// @ts-check
// What the page and the worker of the flights (flight-worker.js) both need of
// the epic skins (epic-fx.js): the figures read out of their pictures and maps,
// and the painters that put them and the marks of their steps on canvases. No
// page here: only pictures, canvases and numbers.

import { LIFE, lookOf, paintMark } from './epic-ground.js';
import { LOOP, STEPS, TICKS, figureOf, paintFigure, roomOf } from './epic-paint.js';

/** @typedef {import('./epic-pixels.js').Board} Board */
/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {import('./epic-paint.js').Living} Living */
/** @typedef {import('./epic-paint.js').Mark} Mark */
/** @typedef {import('./epic-paint.js').Place} Place */
/** @typedef {HTMLCanvasElement | OffscreenCanvas} Canvas */
/** @typedef {{ living: Living, map: string }} Life what an outfit lives by, and the map of its picture (art.js livingMap) */
/** @typedef {{ width: number, height: number, frames: number }} Size of one picture, and how many stand in the row */

/** How many of a mount's pictures come nearest to a tick. @param {number} fps */
export const everyOf = (fps) => Math.round(fps / TICKS);

// Two of one skin side by side do not flash as one: the next one is so many
// ticks ahead, as many as after which the steps and their marks come back.
export const APART = STEPS * (TICKS / 2);
/** @param {number} tick @param {number} seed */
export const ownTick = (tick, seed) => (tick + seed * APART) % LOOP;

// ---- The figures, read once ----

/** @type {Map<string, Figure>} those that are here, the last used last */
const here = new Map();
/** @type {Map<string, Promise<Figure | null>>} those on their way */
const asked = new Map();
// A figure takes about a megabyte: so many are kept, the player's and those of
// a whole party.
const KEPT = 8;

/** The pixels of a picture. @param {string} src @returns {Promise<Uint32Array>} */
async function read(src) {
  /** @type {ImageBitmap | HTMLImageElement} */
  let image;
  if (typeof Image === 'function') {
    image = new Image();
    image.src = src;
    await image.decode();
  } else image = await createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const [width, height] = 'naturalWidth' in image ? [image.naturalWidth, image.naturalHeight] : [image.width, image.height];
  const canvas = typeof document === 'object' ? document.createElement('canvas') : new OffscreenCanvas(width, height);
  Object.assign(canvas, { width, height });
  const context = contextOf(canvas);
  if (!context) throw new Error('no canvas');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  canvas.width = 0;
  return new Uint32Array(data.buffer);
}

// (By the picture too: it is another one in another skin tone.)
const keyOf = (/** @type {string} */ src, /** @type {Life} */ { map }) => `${src}|${map}`;

/** The figure of a picture and its map, if it is here. @param {string} src @param {Life} life @returns {Figure | undefined} */
export function figureHere(src, life) {
  const key = keyOf(src, life);
  const known = here.get(key);
  if (known) {
    here.delete(key);
    here.set(key, known);
  }
  return known;
}

/**
 * The same once it has come; null when it does not (no connection, a browser
 * that keeps its pictures' pixels to itself): the next scene asks again.
 * @param {string} src
 * @param {Life} life
 * @param {Place} place
 * @param {Size} size
 * @returns {Promise<Figure | null>}
 */
export function figureFor(src, life, place, size) {
  const known = figureHere(src, life);
  if (known) return Promise.resolve(known);
  const key = keyOf(src, life);
  let coming = asked.get(key);
  if (!coming) {
    coming = Promise.all([read(src), read(life.map)])
      .then(([picture, parts]) => {
        const figure = figureOf(life.living, place, picture, parts, size);
        here.set(key, figure);
        for (const oldest of here.keys()) if (here.size > KEPT) here.delete(oldest);
        return figure;
      })
      .catch(() => null)
      .finally(() => asked.delete(key));
    asked.set(key, coming);
  }
  return coming;
}

// ---- On canvases ----

// On the page they stay in its own memory, as a mount's do (strip.js).
const PLAIN = typeof document === 'object' ? { willReadFrequently: true } : undefined;
/** @param {Canvas} canvas */
const contextOf = (canvas) => /** @type {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null} */ (/** @type {HTMLCanvasElement} */ (canvas).getContext?.('2d', PLAIN) ?? null);

/**
 * The pixels of a canvas as numbers (epic-paint.js Board); `show` puts them on
 * it. Null where the browser cannot.
 * @param {Canvas} canvas
 * @returns {(Board & { show: () => void }) | null}
 */
export function boardOn(canvas) {
  const context = contextOf(canvas);
  if (!context) return null;
  const { width, height } = canvas;
  const image = context.createImageData(width, height);
  return { width, height, px: new Uint32Array(image.data.buffer), show: () => context.putImageData(image, 0, 0) };
}

/**
 * The marks on the road: on each of its canvases (epic-fx.js road) those that
 * fall on it, `mark` at picture `at` of the loop, the mark's `number` its own,
 * and it comes so far right (`from`) of the middle of the one who leaves it. The
 * road goes `back` so many pixels a picture, and `room` is how far left of that
 * middle the next one in the line begins, where that matters.
 * @typedef {{ living: Living, place: 'walk' | 'ride', loop: number, every: number, back: number, room?: number, halves: { width: number, height: number, marks: { mark: Mark, at: number, number: number, from: number }[] }[] }} Ground
 * @param {Ground} ground
 * @param {Canvas[]} canvases as many, of their sizes
 * @returns {{ draw: (picture: number) => void }}
 */
export function groundPainter(ground, canvases) {
  const { living, place, loop, every, back, halves } = ground;
  const boards = canvases.map(boardOn);
  const life = LIFE[living][place];
  const clean = halves.map(() => true);
  // The pictures at which some mark looks another way.
  const busy = new Uint8Array(loop);
  for (const { marks } of halves) for (const { at } of marks) for (let age = 0; age <= life; age += 1) busy[(at + age * every) % loop] = 1;
  let shown = false;
  return {
    draw(picture) {
      if (shown && !busy[picture]) return;
      shown = true;
      for (let half = 0; half < halves.length; half += 1) {
        const board = boards[half];
        if (!board) continue;
        const { marks } = halves[half];
        let some = false;
        if (!clean[half]) board.px.fill(0);
        for (let n = 0; n < marks.length; n += 1) {
          const { mark, at, number, from } = marks[n];
          const age = Math.floor(((picture - at + loop) % loop) / every);
          if (age >= life) continue;
          some = true;
          paintMark(board, living, place, mark, number, ground.room === undefined ? age : lookOf(living, place, age, from + ground.room - age * every * back, every * back));
        }
        if (some || !clean[half]) board.show();
        clean[half] = !some;
      }
    },
  };
}

// ---- A rider in a flight ----

/** @typedef {Life & { seed: number, every: number, near?: boolean }} Lives a rider in a flight that is an epic skin (flight.js Rider); `every`: so many pictures to a tick; `near`: as paintFigure has it */

/** Its box, and what the figure needs round it. @param {{ width: number, height: number }} rider @param {Lives} lives */
export const roomFor = ({ width, height }, { living }) => roomOf(living, 'ride', width, height);

/**
 * The rider as a picture that lives: `canvas`, as large as the rider with its
 * room, painted anew where `paint` says so (true) for picture `count` of the
 * flight since its start; less than none for one that stands still.
 * @param {{ src: string, width: number, height: number, lives: Lives }} rider whose figure is here (figureFor)
 * @returns {{ canvas: Canvas, paint: (count: number) => boolean } | null}
 */
export function livingPicture({ src, lives }) {
  const figure = figureHere(src, lives);
  if (!figure) return null;
  const { width, height } = figure;
  const canvas = typeof document === 'object' ? document.createElement('canvas') : new OffscreenCanvas(width, height);
  Object.assign(canvas, { width, height });
  const board = boardOn(canvas);
  if (!board) return null;
  let shown = NaN;
  return {
    canvas,
    paint(count) {
      const tick = count < 0 ? -1 : ownTick(Math.floor(count / lives.every), lives.seed);
      if (tick === shown) return false;
      shown = tick;
      if (tick < 0) board.px.set(figure.base[0]);
      else paintFigure(figure, tick, board, lives);
      board.show();
      return true;
    },
  };
}
