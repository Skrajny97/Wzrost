// @ts-check
// A long flight on the Walka scene (scenes.js ride; flight.js draws it): on
// two canvases, the mount's and the rider's over it. The scene's clock draws
// it at once, so a screen drawn anew shows it from its first moment. Then a
// worker takes it over on canvases of its own (flight-worker.js), and the
// page's thread rests: with twenty pictures a second and a party of five it
// had more than twice the work it has with horses. Where the worker does not
// do, and in Safari always (flight.js), the clock goes on drawing.

import { h } from './dom.js';
import { SAFARI, fetchFlight, isHere, painterOf, sizesOf } from './flight.js';
import { motionOn } from './motion.js';
import { evenly, pictureAt } from './scene-clock.js';

/** @typedef {import('./flight.js').Flown} Flown */

/** @type {Promise<Worker | null> | undefined} */
let asked;
/** @type {Map<number, () => void>} */
const taken = new Map();
let count = 0;

// The worker, once it has shown that what it draws comes to the page: it
// paints a small canvas red, and the page looks. Null where it does not, or
// not within a few seconds.
const TRY_MS = 4000;
function worker() {
  asked ??= new Promise((resolve) => {
    if (SAFARI || typeof Worker !== 'function' || typeof HTMLCanvasElement.prototype.transferControlToOffscreen !== 'function' || typeof DecompressionStream !== 'function') return resolve(null);
    try {
      const one = new Worker('/flight-worker.js', { type: 'module' });
      const canvas = h('canvas', { width: 4, height: 4 });
      const give = (/** @type {Worker | null} */ found) => {
        if (!found) one.terminate();
        resolve(found);
      };
      const late = setTimeout(() => give(null), TRY_MS);
      one.onerror = () => give(null);
      one.onmessage = () => {
        clearTimeout(late);
        // A moment for the picture to come over.
        setTimeout(() => give(seesRed(canvas) ? one : null), 50);
        one.onmessage = ({ data }) => {
          taken.get(data.id)?.();
          taken.delete(data.id);
        };
      };
      const off = canvas.transferControlToOffscreen();
      one.postMessage({ kind: 'try', canvas: off }, [off]);
    } catch {
      resolve(null);
    }
  });
  return asked;
}

/** `then` after so many frames of the page. @param {number} frames @param {() => void} then */
const later = (frames, then) => void requestAnimationFrame(() => (frames > 1 ? later(frames - 1, then) : then()));

/** @param {HTMLCanvasElement} canvas */
function seesRed(canvas) {
  const context = h('canvas', { width: 4, height: 4 }).getContext('2d');
  context?.drawImage(canvas, 0, 0);
  const pixel = context?.getImageData(1, 1, 1, 1).data;
  return Boolean(pixel && pixel[0] > 200 && pixel[1] < 60 && pixel[3] > 200);
}

/**
 * The flight's canvases, drawn from now on. `under` lies where the flight's
 * picture does and `over` where the rider's highest place is, each `pad`
 * wider on every side (sizesOf). `dark` is told when an aura's light is left
 * to the page's filter.
 * @param {ReturnType<typeof import('./scene-clock.js').sceneClock>} clock
 * @param {Flown} flown
 * @param {{ frames: number, fps: number, lag: number }} loop `lag`: how many pictures ahead of the scene it is
 * @param {{ under: string, over: string }} names the canvases' classes
 * @param {() => void} dark
 */
export function flyOn(clock, flown, { frames, fps, lag }, names, dark) {
  const canvases = () => ({ under: h('canvas', { class: names.under }), over: flown.rider ? h('canvas', { class: names.over }) : null });
  let { under, over } = canvases();
  const lead = (lag * 1000) / fps;
  /** @type {import('./flight.js').Painter | null} */
  let painter = null;
  // A beat of its own keeps its pace even on the scene's clock.
  const part = clock.add({ ...evenly(frames, fps), beats: 24 / fps, lag: lead, draw: (index) => painter?.draw(index) });
  const begin = () => {
    painter = painterOf(flown, under, over);
    if (painter && !painter.lit) dark();
    painter?.draw(part.shown ?? (motionOn() ? pictureAt(part, performance.now()).index : 0));
    if (painter?.lit) worker().then((one) => one && handOver(one));
  };
  /** @param {Worker} one */
  function handOver(one) {
    if (!under.isConnected) return;
    const id = (count += 1);
    const own = canvases();
    const sizes = sizesOf(flown);
    /** @param {HTMLCanvasElement | null} next @param {HTMLCanvasElement | null} before @param {{ width: number, height: number } | null} size */
    const like = (next, before, size) => {
      if (!next || !before || !size) return;
      Object.assign(next, size);
      next.style.cssText = before.style.cssText;
    };
    like(own.under, under, sizes.under);
    like(own.over, over, sizes.over);
    const offs = [own.under, own.over].map((canvas) => canvas?.transferControlToOffscreen() ?? null);
    const state = () => ({ running: true, still: !motionOn() });
    taken.set(id, () => {
      if (!under.isConnected) return one.postMessage({ kind: 'land', id });
      // The canvas a worker has drawn on may come to the screen a frame or two
      // after it says so: the page's own stays under it so long, or the mount
      // was gone for a moment, now and then as the player came back.
      const before = [under, over];
      under.after(own.under);
      if (own.over) over?.after(own.over);
      later(3, () => before.forEach((canvas) => canvas?.remove()));
      ({ under, over } = own);
      clock.drop(part);
      painter = null;
      clock.watch((running) => {
        if (under.isConnected) one.postMessage({ kind: 'state', id, ...state(), running });
        else one.postMessage({ kind: 'land', id });
      });
    });
    one.postMessage({ kind: 'fly', id, flown, under: offs[0], over: offs[1], frames, fps, from: performance.timeOrigin - lead, ...state() }, /** @type {OffscreenCanvas[]} */ (offs.filter(Boolean)));
  }
  if (isHere(flown)) begin();
  else fetchFlight(flown).then((came) => came && begin());
  return { under, over };
}
