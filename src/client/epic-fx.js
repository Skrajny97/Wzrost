// @ts-check
// The epic skins on the page (DECISIONS.md, „Epickie skórki”): the outfits
// whose water and storm live by themselves (`living` in data/cosmetics.json).
// What they look like at each moment is epic-paint.js's and, of the marks on
// the road, epic-ground.js's; here it comes on the screen: over a portrait
// (cosmetics.js) and on the way (scenes.js), walking and riding.
//
// The figure is drawn anew eight times a second on one small canvas over its
// picture, whole, so that its pixels lie on one grid with what lives in them on
// every phone (Safari puts a canvas on whole pixels of the page, a picture
// not). It keeps to the scene's clock, as all that is drawn there, and under a
// rider to the pictures of his mount, so the page is never woken for it alone.
//
// The marks on the road are two canvases that go back with it by one CSS
// animation each, as the road does itself, so they never slide on it: while
// the marks of one drift away, the steps fall on the other.
//
// Until the maps are here, where the browser cannot draw them, and with the
// game's animations off the figure is the picture it was: it stands in its
// first frame. With the economical ones the others on the way are too.

import { h } from './dom.js';
import { LIFE, REACH, paintMark } from './epic-ground.js';
import { LOOP, STEPS, TICKS, figureOf, marksOf, paintFigure } from './epic-paint.js';
import { inSixes } from './far-view.js';
import { motionOn } from './motion.js';
import { evenly, pictureAt, sceneClock } from './scene-clock.js';

/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {import('./epic-paint.js').Living} Living */
/** @typedef {import('./epic-paint.js').Mark} Mark */
/** @typedef {import('./epic-paint.js').Place} Place */
/** @typedef {import('./scene-clock.js').Part} Part */
/** @typedef {ReturnType<typeof sceneClock>} Clock */
/** @typedef {{ living: Living, map: string }} Life what an outfit lives by, and the map of its picture (art.js livingMap) */
/** @typedef {{ width: number, height: number, frames: number }} Size of one picture, and how many stand in the row */

// ---- The figures, read once ----

/** @type {Map<string, Figure>} those that are here, the last used last */
const here = new Map();
/** @type {Map<string, Promise<Figure | null>>} those on their way */
const asked = new Map();
// A figure takes about a megabyte: so many are kept, the player's and those of
// a whole party.
const KEPT = 8;

/** @param {string} src @returns {Promise<Uint32Array>} the pixels of a picture */
async function read(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('no canvas');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = 0;
  return new Uint32Array(data.buffer);
}

/**
 * `then` gets the figure of a picture and its map: at once when it is here, so
 * that a scene drawn anew does not blink.
 * @param {string} src
 * @param {Life} life
 * @param {Place} place
 * @param {Size} size
 * @param {(figure: Figure) => void} then
 */
function withFigure(src, { living, map }, place, size, then) {
  const known = here.get(map);
  if (known) {
    here.delete(map);
    here.set(map, known);
    then(known);
    return;
  }
  let coming = asked.get(map);
  if (!coming) {
    coming = Promise.all([read(src), read(map)])
      .then(([picture, parts]) => {
        const figure = figureOf(living, place, picture, parts, size);
        here.set(map, figure);
        for (const oldest of here.keys()) if (here.size > KEPT) here.delete(oldest);
        return figure;
      })
      // Not here (no connection): the next scene asks again.
      .catch(() => null)
      .finally(() => asked.delete(map));
    asked.set(map, coming);
  }
  coming.then((figure) => figure && then(figure));
}

/**
 * A canvas with its pixels as numbers (epic-paint.js Board); `show` puts them
 * on it.
 * @param {number} width
 * @param {number} height
 * @param {string} className
 */
function boardOf(width, height, className) {
  const canvas = h('canvas', { class: className, width, height, 'aria-hidden': 'true' });
  const context = canvas.getContext?.('2d', { willReadFrequently: true });
  if (!context) return null;
  const image = context.createImageData(width, height);
  return { canvas, width, height, px: new Uint32Array(image.data.buffer), show: () => context.putImageData(image, 0, 0) };
}

/** Sets a part going where it is in its loop now, for the frames until the clock's next beat: one drawn anew goes on from there. @param {Clock} clock @param {Part} part */
function begin(clock, part) {
  part.shown = motionOn() ? pictureAt(part, clock.now()).index : 0;
  part.draw(part.shown);
  clock.add(part);
}

// ---- On the way ----

// Two of one skin side by side do not flash as one: the next one is so many
// ticks ahead, as many as after which the steps and their marks come back.
const APART = STEPS * (TICKS / 2);

/**
 * The figure of an epic skin on the way, alive over its picture.
 * @param {Clock} clock
 * @param {HTMLElement} box the picture's, as large as one of its frames
 * @param {{ src: string, life: Life, size: Size, place: 'walk' | 'ride', seed: number, fps?: number, lag?: number, marks?: boolean, back?: number, hide: (drawn: boolean) => void }} how
 *   `fps`, `lag`: the pictures a second of what carries it and how far they are ahead of the scene (ms);
 *   `marks`, `back`: whether its steps leave marks, and how far the road goes back in a tick;
 *   `hide`: takes the picture itself away while the figure is drawn
 */
function enliven(clock, box, { src, life, size, place, seed, fps = TICKS, lag = 0, marks = false, back, hide }) {
  withFigure(src, life, place, size, (figure) => {
    const board = boardOf(figure.width, figure.height, 'epic-figure');
    if (!board) return;
    const { canvas } = board;
    Object.assign(canvas.style, { left: `${-figure.room.left}px`, top: `${-figure.room.top}px`, width: `${figure.width}px`, height: `${figure.height}px` });
    canvas.hidden = true;
    box.append(canvas);
    const how = { seed, marks, back };
    let alive = false;
    // As many whole pictures of what carries it as come nearest to a tick.
    const every = Math.round(fps / TICKS);
    begin(clock, {
      ...evenly(LOOP, fps / every),
      beats: (24 / fps) * every,
      lag,
      draw: (tick) => {
        const moves = motionOn();
        if (moves) {
          paintFigure(figure, (tick + seed * APART) % LOOP, board, how);
          board.show();
        }
        if (moves === alive) return;
        alive = moves;
        canvas.hidden = !moves;
        hide(moves);
      },
    });
  });
}

/**
 * A walker (scenes.js member): `element` shows its frames until then. Its steps
 * leave marks on the road where `marks` says so.
 * @param {Clock} clock
 * @param {HTMLElement} holder
 * @param {HTMLElement} element
 * @param {{ src: string, life: Life, size: Size, seed: number, marks: boolean, speed: number, bottom: string }} how
 *   `speed`: how many of its own pixels a second the road goes back; `bottom`: where its box stands over the holder's
 */
export function epicWalk(clock, holder, element, { marks, speed, bottom, ...how }) {
  const { src, life, size } = how;
  const back = speed / TICKS;
  enliven(clock, element, { ...how, place: 'walk', marks, back, hide: (drawn) => (element.style.backgroundImage = drawn ? 'none' : '') });
  if (!marks) return;
  const lay = road(clock, holder, life.living, 'walk', { loop: APART, fps: TICKS, lag: 0, speed });
  withFigure(src, life, 'walk', size, (figure) => lay({ marks: marksOf(figure, back), left: -size.width / 2 - figure.room.left, bottom, ground: figure.room.top + size.height - 1 }));
}

/**
 * A rider (scenes.js ride): the box that goes with the saddle in the place of
 * its picture `person`, which is in it.
 * @param {Clock} clock
 * @param {HTMLImageElement} person
 * @param {{ src: string, life: Life, size: Size, seed: number, fps: number, lag: number }} how
 */
export function epicRide(clock, person, how) {
  const box = h('div', { class: person.className, style: { width: `${how.size.width}px`, height: `${how.size.height}px` } }, person);
  person.className = 'epic-still';
  enliven(clock, box, { ...how, place: 'ride', hide: (drawn) => (person.style.visibility = drawn ? 'hidden' : '') });
  return box;
}

/**
 * Under a mount: what its hooves throw up, each where it comes down.
 * @param {Clock} clock
 * @param {HTMLElement} holder
 * @param {{ living: Living, hooves: { stride: number, falls: number[][] }, fps: number, lag: number, speed: number, left: number, bottom: string, ground: number }} how
 *   `hooves`: walk.mounts.<id>.hooves (data/animations.json): the picture, the column and the row of each fall in a stride
 */
export function epicHooves(clock, holder, { living, hooves: { stride, falls }, fps, lag, speed, left, bottom, ground }) {
  // As many strides on each half of the road as its marks last.
  const strides = Math.ceil((LIFE[living].ride * Math.round(fps / TICKS)) / stride);
  const marks = Array.from({ length: 2 * strides }, (_, turn) => falls.map(([picture, x, y]) => ({ tick: turn * stride + picture, x, y, long: 0, drop: null }))).flat();
  road(clock, holder, living, 'ride', { loop: 2 * strides * stride, fps, lag, speed })({ marks, left, bottom, ground });
}

// ---- The road ----

/**
 * The marks an epic skin leaves on the road, in the holder of the one on the
 * way.
 * @param {Clock} clock
 * @param {HTMLElement} holder
 * @param {Living} living
 * @param {'walk' | 'ride'} place
 * @param {{ loop: number, fps: number, lag: number, speed: number }} time the marks come back after `loop` pictures, `fps` a second
 * @returns {(way: { marks: Mark[], left: number, bottom: string, ground: number }) => void}
 *   lays the marks once they are known, each at the picture (`tick`) it comes at. `left`: how far right of the
 *   holder's middle their x counts from; `ground`: the row that lies at `bottom`
 */
function road(clock, holder, living, place, { loop, fps, lag, speed }) {
  const seconds = loop / fps;
  // Both are there from the first, so that they set off with the road; the
  // second half a loop later.
  const layers = [0, 1].map((half) => {
    const layer = h('div', { class: 'epic-road', 'aria-hidden': 'true' });
    layer.style.setProperty('--away', `${-speed * seconds}px`);
    layer.style.animationDuration = `${seconds}s`;
    layer.style.animationDelay = `calc(var(--scene-phase, 0s) - ${(lag / 1000 + seconds - (half * seconds) / 2).toFixed(4)}s)`;
    return layer;
  });
  holder.append(...layers);
  return ({ marks, left, bottom, ground }) => {
    const every = Math.round(fps / TICKS);
    const life = LIFE[living][place];
    const back = speed / fps;
    /** @type {{ board: import('./epic-paint.js').Board, show: () => void, marks: { mark: Mark, at: number, number: number }[], clean: boolean }[]} */
    const halves = [];
    layers.forEach((layer, half) => {
      const from = (half * loop) / 2;
      const own = marks.flatMap((mark, number) => (mark.tick >= from && mark.tick < from + loop / 2 ? [{ mark, number, x: Math.round(mark.x + (mark.tick - from) * back) }] : []));
      if (own.length === 0) return;
      const first = Math.min(...own.map(({ x }) => x)) - REACH.back;
      const last = Math.max(...own.map(({ x, mark }) => x + mark.long)) + REACH.on;
      const high = Math.min(...own.map(({ mark }) => mark.y)) - REACH.up;
      const low = Math.max(...own.map(({ mark }) => mark.y)) + REACH.down;
      const [width, height] = [inSixes(last - first), inSixes(low - high)];
      const board = boardOf(width, height, 'epic-marks');
      if (!board) return;
      Object.assign(board.canvas.style, { left: `calc(50% + ${left + first}px)`, bottom: `calc(${bottom} + ${ground - high - height + 1}px)`, width: `${width}px`, height: `${height}px` });
      layer.append(board.canvas);
      halves.push({ board, show: board.show, clean: true, marks: own.map(({ mark, number, x }) => ({ mark: { ...mark, x: x - first, y: mark.y - high }, at: mark.tick, number })) });
    });
    // The pictures at which some mark looks another way.
    const busy = new Uint8Array(loop);
    for (const { tick } of marks) for (let age = 0; age <= life; age += 1) busy[(tick + age * every) % loop] = 1;
    let shown = false;
    let moves = true;
    begin(clock, {
      ...evenly(loop, fps),
      beats: 24 / fps,
      lag,
      draw: (picture) => {
        if (moves !== motionOn()) {
          moves = !moves;
          for (const layer of layers) layer.hidden = !moves;
        }
        if (!moves || (shown && !busy[picture])) return;
        shown = true;
        for (let half = 0; half < halves.length; half += 1) {
          const one = halves[half];
          let some = false;
          if (!one.clean) one.board.px.fill(0);
          for (let n = 0; n < one.marks.length; n += 1) {
            const { mark, at, number } = one.marks[n];
            const age = Math.floor(((picture - at + loop) % loop) / every);
            if (age >= life) continue;
            some = true;
            paintMark(one.board, living, place, mark, number, age);
          }
          if (some || !one.clean) one.show();
          one.clean = !some;
        }
      },
    });
  };
}

// ---- Over a portrait ----

/**
 * What lives in a portrait: the figure on a canvas over its picture `image`, in
 * the same box and as sharp as it is there (sharp.js: enlarged so many times,
 * then brought to its size).
 * @param {HTMLImageElement} image
 * @param {Life} life
 */
export function epicPortrait(image, life) {
  const canvas = h('canvas', { class: `${image.className.replace(/\baura-figure\b/, '').trim()} epic-portrait`, 'aria-hidden': 'true', hidden: true });
  const context = canvas.getContext?.('2d');
  if (!context) return canvas;
  const [width, height] = ['width', 'height'].map((side) => Number(image.getAttribute(side)));
  withFigure(image.getAttribute('src') ?? '', life, 'portrait', { width, height, frames: 1 }, (figure) => {
    const board = boardOf(width, height, '');
    if (!board) return;
    let times = 0;
    // (By the picture: the canvas itself is on the screen only once it is drawn.)
    begin(sceneClock(image, canvas, 0), {
      ...evenly(LOOP, TICKS),
      beats: 24 / TICKS,
      draw: (tick) => {
        canvas.hidden = !motionOn();
        if (canvas.hidden) return;
        const sharpness = Number(image.dataset.sharp) || 0;
        const now = Math.max(1, sharpness);
        if (times !== now) {
          times = now;
          canvas.width = width * now;
          canvas.height = height * now;
          context.imageSmoothingEnabled = false;
        }
        canvas.classList.toggle('epic-portrait--soft', sharpness > 0);
        paintFigure(figure, tick, board);
        board.show();
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(board.canvas, 0, 0, canvas.width, canvas.height);
      },
    });
  });
  return canvas;
}
