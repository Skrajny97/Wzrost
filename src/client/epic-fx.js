// @ts-check
// The epic skins on the page (DECISIONS.md, „Epickie skórki”): the outfits
// whose water, storm and light live by themselves (`living` in data/cosmetics.json).
// What they look like at each moment is epic-paint.js's and, of the marks on
// the road, epic-ground.js's; here it comes on the screen: over a portrait
// (cosmetics.js) and on the way (scenes.js), walking and riding.
//
// The figure is drawn anew eight times a second on one small canvas over its
// picture, whole, so that its pixels lie on one grid with what lives in them on
// every phone (Safari puts a canvas on whole pixels of the page, a picture
// not). It keeps to the scene's clock, as all that is drawn there, and under a
// rider to the pictures of his mount, so the page is never woken for it alone.
// On a mount drawn off the page's thread (flight-stage.js) the page rests: there
// the flight's own painter draws the rider (flight.js, epic-figure.js), and the
// worker the marks too.
//
// The marks on the road are two canvases that go back with it by one CSS
// animation each, as the road does itself, so they never slide on it: while
// the marks of one drift away, the steps fall on the other. What goes through the
// air behind one on foot has a canvas of its own under everybody (behind).
//
// Until the maps are here, where the browser cannot draw them, and with the
// game's animations off the figure is the picture it was: it stands in its
// first frame. With the economical ones the others on the way are too.

import { h } from './dom.js';
import { APART, boardOn, everyOf, figureFor, figureHere, groundPainter, ownTick, roomFor } from './epic-figure.js';
import { WAKES, cutOf, paintCut } from './epic-fire.js';
import { LIFE, REACH } from './epic-ground.js';
import { LOOP, TICKS, marksOf, paintFigure } from './epic-paint.js';
import { inSixes } from './far-view.js';
import { drawOffPage } from './flight-stage.js';
import { motionOn } from './motion.js';
import { evenly, pictureAt, sceneClock } from './scene-clock.js';

/** @typedef {import('./epic-figure.js').Ground} Ground */
/** @typedef {import('./epic-figure.js').Life} Life */
/** @typedef {import('./epic-figure.js').Size} Size */
/** @typedef {import('./epic-paint.js').Figure} Figure */
/** @typedef {import('./epic-paint.js').Living} Living */
/** @typedef {import('./epic-paint.js').Mark} Mark */
/** @typedef {import('./epic-paint.js').Place} Place */
/** @typedef {import('./scene-clock.js').Part} Part */
/** @typedef {ReturnType<typeof sceneClock>} Clock */

/**
 * `then` gets the figure of a picture and its map: at once when it is here, so
 * that a scene drawn anew does not blink.
 * @param {string} src
 * @param {Life} life
 * @param {Place} place
 * @param {Size} size
 * @param {(figure: Figure) => void} then
 */
function withFigure(src, life, place, size, then) {
  const known = figureHere(src, life);
  if (known) then(known);
  else figureFor(src, life, place, size).then((figure) => figure && then(figure));
}

/** Sets a part going where it is in its loop now, for the frames until the clock's next beat: one drawn anew goes on from there. @param {Clock} clock @param {Part} part */
function begin(clock, part) {
  part.shown = motionOn() ? pictureAt(part, clock.now()).index : 0;
  part.draw(part.shown);
  clock.add(part);
}

// ---- On the way ----

/**
 * The figure of an epic skin on the way, alive over its picture.
 * @param {Clock} clock
 * @param {HTMLElement} box the picture's, as large as one of its frames
 * @param {{ src: string, life: Life, size: Size, place: 'walk' | 'ride', seed: number, fps?: number, lag?: number, marks?: boolean, back?: number, cut?: boolean, near?: boolean, pixels?: () => number, hide: (drawn: boolean) => void }} how
 *   `fps`, `lag`: the pictures a second of what carries it and how far they are ahead of the scene (ms);
 *   `marks`, `back`: whether its steps leave marks, and how far the road goes back in a tick;
 *   `cut`: false where the cut of the black fire has a canvas of its own (behind); `near`: whether the next one is close behind;
 *   `pixels`: how many of the screen's pixels one of its own takes, where that may be no whole number (evenly drawn, `soften`);
 *   `hide`: takes the picture itself away while the figure is drawn
 */
function enliven(clock, box, { src, life, size, place, seed, fps = TICKS, lag = 0, marks = false, back, cut, near, pixels, hide }) {
  withFigure(src, life, place, size, (figure) => {
    const { width, height } = figure;
    const canvas = h('canvas', { class: 'epic-figure', width, height, 'aria-hidden': 'true' });
    const small = pixels ? h('canvas', { width, height }) : canvas;
    const board = boardOn(small);
    if (!board) return;
    Object.assign(canvas.style, { left: `${-figure.room.left}px`, top: `${-figure.room.top}px`, width: `${width}px`, height: `${height}px` });
    canvas.hidden = true;
    box.append(canvas);
    const how = { seed, marks, back, cut, near };
    let alive = false;
    const every = everyOf(fps);
    begin(clock, {
      ...evenly(LOOP, fps / every),
      beats: (24 / fps) * every,
      lag,
      draw: (tick) => {
        const moves = motionOn();
        if (moves) {
          paintFigure(figure, ownTick(tick, seed), board, how);
          board.show();
          if (pixels) soften(small, canvas, pixels());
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
 * One whose pixels take no whole number of the screen's, as of those on foot,
 * who walk smaller beside riders: the picture `small` enlarged on its `canvas` to
 * the next whole number of them and brought down from there by the browser,
 * softly, so that all its pixels are alike (as sharp.js does).
 * @param {HTMLCanvasElement} small
 * @param {HTMLCanvasElement} canvas
 * @param {number} pixels
 */
function soften(small, canvas, pixels) {
  const whole = Math.abs(pixels - Math.round(pixels)) < 0.01;
  const times = whole ? 1 : Math.max(1, Math.ceil(pixels));
  canvas.classList.toggle('epic-figure--soft', !whole);
  if (canvas.width !== small.width * times) Object.assign(canvas, { width: small.width * times, height: small.height * times });
  const context = canvas.getContext('2d');
  if (!context) return;
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(small, 0, 0, canvas.width, canvas.height);
}

/**
 * A walker (scenes.js member): `element` shows its frames until then. Its steps
 * leave marks on the road where `marks` says so.
 * @param {Clock} clock
 * @param {HTMLElement} holder
 * @param {HTMLElement} element
 * @param {{ src: string, life: Life, size: Size, seed: number, marks: boolean, speed: number, bottom: string, apart?: boolean, near?: boolean, pixels?: () => number }} how
 *   `speed`: how many of its own pixels a second the road goes back; `bottom`: where its box stands over the holder's;
 *   `apart`: in a line where they go clear of each other (road); `near`: with the next one close behind;
 *   `pixels`: enliven, for one who walks smaller
 */
export function epicWalk(clock, holder, element, { marks, speed, bottom, apart, near = false, ...how }) {
  const { src, life, size } = how;
  const back = speed / TICKS;
  const cuts = life.living === 'fire';
  enliven(clock, element, { ...how, place: 'walk', marks, back, cut: !cuts, hide: (drawn) => (element.style.backgroundImage = drawn ? 'none' : '') });
  if (cuts) withFigure(src, life, 'walk', size, (figure) => behind(clock, holder, figure, { ...how, marks, bottom, near }));
  if (!marks) return;
  const lay = road(clock, holder, life.living, 'walk', { loop: APART, fps: TICKS, lag: 0, speed, apart });
  withFigure(src, life, 'walk', size, (figure) => lay({ marks: marksOf(figure, back, how.seed, near), left: -size.width / 2 - figure.room.left, bottom, ground: figure.room.top + size.height - 1 }));
}

/**
 * What one on foot sends through the air behind its back: the cut of the black fire. In a
 * line that is where the next one walks, so it goes under all the figures, in a holder of
 * its own that keeps to the walker's (`holder`), and is never over a face.
 * @param {Clock} clock
 * @param {HTMLElement} holder
 * @param {Figure} figure
 * @param {{ size: Size, seed: number, marks: boolean, bottom: string, near: boolean, pixels?: () => number }} how as epicWalk has them
 */
function behind(clock, holder, figure, { size, seed, marks, bottom, near, pixels }) {
  const { width, height, room } = figure;
  const canvas = h('canvas', { class: 'epic-figure', width, height, 'aria-hidden': 'true' });
  const small = pixels ? h('canvas', { width, height }) : canvas;
  const board = boardOn(small);
  if (!board) return;
  Object.assign(canvas.style, { left: `calc(50% - ${size.width / 2 + room.left}px)`, bottom: `calc(${bottom} - ${room.bottom}px)`, width: `${width}px`, height: `${height}px` });
  const under = h('div', { class: 'scene-member scene-member--afoot epic-under' }, canvas);
  under.hidden = true;
  holder.parentNode?.append(under);
  const how = { seed, marks, near };
  const { from, ticks } = cutOf(seed);
  // A picture to each tick of it, and one of nothing until the next.
  begin(clock, {
    at: Array.from({ length: ticks + 1 }, (_, age) => (age * 1000) / TICKS),
    period: (WAKES * 1000) / TICKS,
    lag: (-from * 1000) / TICKS,
    beats: 24 / TICKS,
    draw: (age) => {
      const falls = motionOn() && age < ticks;
      if (falls) {
        paintCut(figure, age, how, board);
        board.show();
        if (pixels) soften(small, canvas, pixels());
        under.style.left = holder.style.left;
      }
      under.hidden = !falls;
    },
  });
}

/**
 * A rider (scenes.js ride): the box that goes with the saddle in the place of
 * its picture `person`, which is in it.
 * @param {Clock} clock
 * @param {HTMLImageElement} person
 * @param {{ src: string, life: Life, size: Size, seed: number, fps: number, lag: number, near?: boolean }} how
 */
export function epicRide(clock, person, how) {
  const box = h('div', { class: person.className, style: { width: `${how.size.width}px`, height: `${how.size.height}px` } }, person);
  person.className = 'epic-still';
  enliven(clock, box, { ...how, place: 'ride', hide: (drawn) => (person.style.visibility = drawn ? 'hidden' : '') });
  return box;
}

/** The same in a flight, whose painter draws its riders itself (flight.js): what it is told of one. @param {Life} life @param {number} seed @param {number} fps @param {boolean} near */
export const epicFlown = (life, seed, fps, near) => ({ ...life, seed, every: everyOf(fps), near });

/**
 * Where that one's canvas stands: as any rider's (scenes.js fly), with the room
 * the figure needs round it.
 * @param {{ width: number, height: number, lives: import('./epic-figure.js').Lives }} rider
 * @param {number} pad of the light of its aura
 * @param {number} lower how far under its highest place it sits in the first picture
 */
export function epicSeat(rider, pad, lower) {
  const { left, top } = roomFor(rider, rider.lives);
  return { left: `calc(var(--rider-x) - ${pad + left}px)`, top: `calc(var(--rider-y) - ${lower + pad + top}px)` };
}

/**
 * Under a mount: what its hooves throw up, each where it comes down.
 * @param {Clock} clock
 * @param {HTMLElement} holder
 * @param {{ living: Living, hooves: { stride: number, falls: number[][] }, fps: number, lag: number, speed: number, left: number, bottom: string, ground: number, off: boolean, apart?: boolean }} how
 *   `hooves`: walk.mounts.<id>.hooves (data/animations.json): the picture, the column and the row of each fall in a stride;
 *   `off`: whether its pictures are drawn off the page's thread (flight-stage.js), and so are these then
 */
export function epicHooves(clock, holder, { living, hooves: { stride, falls }, fps, lag, speed, left, bottom, ground, off, apart }) {
  // As many strides on each half of the road as its marks last.
  const strides = Math.ceil((LIFE[living].ride * everyOf(fps)) / stride);
  const marks = Array.from({ length: 2 * strides }, (_, turn) => falls.map(([picture, x, y]) => ({ tick: turn * stride + picture, x, y, long: 0, drop: null }))).flat();
  road(clock, holder, living, 'ride', { loop: 2 * strides * stride, fps, lag, speed, off, apart })({ marks, left, bottom, ground });
}

// ---- The road ----

/**
 * The marks an epic skin leaves on the road, in the holder of the one on the
 * way; in a line where they go clear of each other (`apart`, scenes.js
 * standClear) as far as to the next one.
 * @param {Clock} clock
 * @param {HTMLElement} holder
 * @param {Living} living
 * @param {'walk' | 'ride'} place
 * @param {{ loop: number, fps: number, lag: number, speed: number, off?: boolean, apart?: boolean }} time the marks come back after `loop` pictures, `fps` a second
 * @returns {(way: { marks: Mark[], left: number, bottom: string, ground: number }) => void}
 *   lays the marks once they are known, each at the picture (`tick`) it comes at. `left`: how far right of the
 *   holder's middle their x counts from; `ground`: the row that lies at `bottom`
 */
function road(clock, holder, living, place, { loop, fps, lag, speed, off = false, apart = false }) {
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
  holder.append(...(apart ? [h('div', { class: 'epic-ground' }, layers)] : layers));
  return ({ marks, left, bottom, ground }) => {
    const back = speed / fps;
    /** @type {HTMLCanvasElement[]} */
    const canvases = [];
    /** @type {Ground} */
    const marked = { living, place, loop, every: everyOf(fps), back, halves: [] };
    layers.forEach((layer, half) => {
      const from = (half * loop) / 2;
      const own = marks.flatMap((mark, number) => (mark.tick >= from && mark.tick < from + loop / 2 ? [{ mark, number, x: Math.round(mark.x + (mark.tick - from) * back) }] : []));
      if (own.length === 0) return;
      const first = Math.min(...own.map(({ x }) => x)) - REACH.back;
      const last = Math.max(...own.map(({ x, mark }) => x + mark.long)) + REACH.on;
      const high = Math.min(...own.map(({ mark }) => mark.y)) - REACH.up;
      const low = Math.max(...own.map(({ mark }) => mark.y)) + REACH.down;
      const [width, height] = [inSixes(last - first), inSixes(low - high)];
      const canvas = h('canvas', { class: 'epic-marks', width, height, 'aria-hidden': 'true' });
      Object.assign(canvas.style, { left: `calc(50% + ${left + first}px)`, bottom: `calc(${bottom} + ${ground - high - height + 1}px)`, width: `${width}px`, height: `${height}px` });
      layer.append(canvas);
      canvases.push(canvas);
      marked.halves.push({ width, height, marks: own.map(({ mark, number, x }) => ({ mark: { ...mark, x: x - first, y: mark.y - high }, at: mark.tick, number, from: left + mark.x })) });
    });
    const painter = groundPainter(marked, canvases);
    let moves = true;
    let away = off;
    /** @type {Part} */
    const part = {
      ...evenly(loop, fps),
      beats: 24 / fps,
      lag,
      draw: (picture) => {
        if (moves !== motionOn()) {
          moves = !moves;
          for (const layer of layers) layer.hidden = !moves;
        }
        // (Known once the line stands: scenes.js standClear.)
        if (apart) marked.room = Number.parseFloat(holder.style.getPropertyValue('--trail-room')) || undefined;
        if (moves) painter.draw(picture);
        if (!away || (apart && !marked.room)) return;
        away = false;
        drawOffPage(clock, part, canvases, { ground: marked, fps, lag });
      },
    };
    begin(clock, part);
  };
}

// ---- Over a portrait ----

/**
 * What lives in a portrait: the figure on a canvas over its picture `image`,
 * where it stands and as large (figure-size.js), with a few empty rows over it, so
 * that Safari has whole pixels for it (inSixes); in a box too small for that, as
 * sharp as the picture is there (sharp.js: enlarged so many times, then brought
 * to its size).
 * @param {HTMLImageElement} image
 * @param {Life} life
 */
export function epicPortrait(image, life) {
  const canvas = h('canvas', { class: `${image.className.replace(/\baura-figure\b/, '').trim()} epic-portrait`, 'aria-hidden': 'true', hidden: true });
  const context = canvas.getContext?.('2d');
  if (!context) return canvas;
  const [width, height] = ['width', 'height'].map((side) => Number(image.getAttribute(side)));
  withFigure(image.getAttribute('src') ?? '', life, 'portrait', { width, height, frames: 1 }, (figure) => {
    const small = h('canvas', { width, height });
    const board = boardOn(small);
    if (!board) return;
    let room = -1;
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
        const over = image.dataset.sharp === 'even' ? inSixes(height) - height : 0;
        if (times !== now || room !== over) {
          times = now;
          room = over;
          canvas.width = width * now;
          canvas.height = height * now + over;
          context.imageSmoothingEnabled = false;
        }
        canvas.classList.toggle('epic-portrait--soft', sharpness > 0);
        paintFigure(figure, tick, board);
        board.show();
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(small, 0, over, width * now, height * now);
      },
    });
  });
  return canvas;
}
