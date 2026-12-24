// @ts-check
// A mount's walk, drawn picture by picture on a small canvas that never moves
// (scenes.js ride): the scene's clock (scene-clock.js) says which picture is
// due, twenty-four a second, and `show` puts it there from a sheet kept off
// the page. All the pictures of a stride lie on that sheet, in rows, in the
// size of their own pixels, and those on the same mount share it.
//
// Until 0.8.65 the whole stride lay on one long canvas that the phone's
// graphics moved behind a window. It cost the page nothing, but a phone keeps
// so long a layer (twelve thousand of an iPhone's pixels) only in part: the
// end of the row was not there when its turn came, and the mount lost its
// head for a moment or flickered. A canvas of one picture is whole on every
// phone.
//
// The sheet is held only while a scene with it is on the screen
// (scene-clock.js hold): a phone has little room for canvases, and drawing one
// anew takes a moment. The game draws the scene anew whenever the character is
// fetched again (the player back at the page, a hunt whose time was skipped),
// so a strip takes over the sheet of one like it at once: else the mount would
// be gone for a few frames each time, until its pictures were here again.

import { inThrees } from './far-view.js';

/**
 * A row (or, by `columns`, rows) of `frames` pictures, each shown
 * `width` × `height`; of several files (`src`) one over the other: a mount and
 * the reins over it. `coarse`: so many times smaller on the canvas, for what
 * is soft anyway (an aura's light).
 * @typedef {{ src: string | string[], frames: number, width: number, height: number, columns?: number, coarse?: number }} Pictures
 * @typedef {{ canvas: HTMLCanvasElement, show: (index: number) => void, fill: () => void, copy: () => boolean, empty: () => void }} Strip
 * @typedef {{ canvas: HTMLCanvasElement, across: number, wide: number, tall: number, users: Set<HTMLCanvasElement> }} Sheet
 */

// An older iPhone draws nothing on a canvas longer than this.
const LONGEST = 4096;
// Both canvases stay in the page's own memory: a picture taken from the
// graphics' memory to a small canvas outside it would wait for them each time.
const PLAIN = { willReadFrequently: true };

/** How many pictures of this width stand in a row of a canvas. @param {number} frames @param {number} width */
export const columnsOf = (frames, width) => {
  const rows = Math.ceil((frames * width) / LONGEST);
  return Math.ceil(frames / rows);
};

/** @type {Map<string, Promise<HTMLImageElement>>} the pictures being loaded; those in one Drużyna share them */
const loading = new Map();

/** @param {string} src @returns {Promise<HTMLImageElement>} */
function load(src) {
  let image = loading.get(src);
  if (!image) {
    const picture = new Image();
    picture.src = src;
    image = picture.decode().then(() => picture);
    loading.set(src, image);
    // Once on its sheet it need not stay unpacked.
    image.finally(() => setTimeout(() => loading.delete(src), 1000)).catch(() => {});
  }
  return image;
}

/** @type {Map<string, Sheet>} the sheets that stand full, by what is on them */
const sheets = new Map();

/**
 * The pictures of these files, one file over the other, on a sheet of their own.
 * @param {HTMLImageElement[]} images
 * @param {Required<Pick<Pictures, 'frames' | 'width' | 'height' | 'columns' | 'coarse'>>} pictures
 * @returns {Sheet | null}
 */
function sheetOf(images, { frames, width, height, columns, coarse }) {
  const across = columnsOf(frames, width);
  // In the pictures' own pixels, or coarser.
  const wide = coarse === 1 ? images[0].naturalWidth / columns : Math.ceil(width / coarse);
  const tall = coarse === 1 ? images[0].naturalHeight / Math.ceil(frames / columns) : Math.ceil(height / coarse);
  const canvas = document.createElement('canvas');
  canvas.width = across * wide;
  canvas.height = Math.ceil(frames / across) * tall;
  const context = canvas.getContext('2d', PLAIN);
  if (!context) return null;
  for (const image of images) {
    const [from, high] = [image.naturalWidth / columns, image.naturalHeight / Math.ceil(frames / columns)];
    for (let index = 0; index < frames; index += 1) {
      context.drawImage(image, (index % columns) * from, Math.floor(index / columns) * high, from, high, (index % across) * wide, Math.floor(index / across) * tall, wide, tall);
    }
  }
  return { canvas, across, wide, tall, users: new Set() };
}

/**
 * The canvas that shows one of the pictures: `show` draws it, `fill` fetches
 * the sheet, `copy` takes the one another strip like it has, if there is one,
 * and `empty` lets go of the memory.
 * @param {Pictures} pictures
 * @returns {Strip}
 */
export function stripOf({ src, frames, width, height, columns = frames, coarse = 1 }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-strip';
  canvas.width = 0;
  canvas.height = 0;
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
  // With room to whole threes (far-view.js), which the mount's window cuts
  // off; of what is coarse, and soft, nobody sees the pixels.
  const whole = coarse === 1 ? inThrees : (/** @type {number} */ size) => size;
  const what = [src, frames, width, height, columns, coarse].join('|');
  let wanted = false;
  let at = 0;
  /** @type {Sheet | null | undefined} */
  let sheet;
  const paint = () => {
    const context = sheet && canvas.getContext('2d', PLAIN);
    if (!sheet || !context) return;
    const { across, wide, tall } = sheet;
    if (canvas.width === whole(wide) && canvas.height === whole(tall)) context.clearRect(0, 0, wide, tall);
    else {
      Object.assign(canvas, { width: whole(wide), height: whole(tall) });
      Object.assign(canvas.style, { width: `${(whole(wide) * width) / wide}px`, height: `${(whole(tall) * height) / tall}px` });
    }
    context.drawImage(sheet.canvas, (at % across) * wide, Math.floor(at / across) * tall, wide, tall, 0, 0, wide, tall);
  };
  const take = (/** @type {Sheet} */ one) => {
    sheet = one;
    one.users.add(canvas);
    paint();
  };
  const copy = () => {
    const like = sheets.get(what);
    if (wanted || !like) return false;
    wanted = true;
    take(like);
    return true;
  };
  return {
    canvas,
    copy,
    show(index) {
      at = index;
      paint();
    },
    fill() {
      if (wanted || copy()) return;
      wanted = true;
      // Not here (no connection): it is tried again the next time.
      Promise.all([src].flat().map(load)).then(
        (images) => {
          if (!wanted || sheet) return;
          const one = sheets.get(what) ?? sheetOf(images, { frames, width, height, columns, coarse });
          if (!one) return;
          sheets.set(what, one);
          take(one);
        },
        () => (wanted = false),
      );
    },
    empty() {
      wanted = false;
      sheet?.users.delete(canvas);
      if (sheet?.users.size === 0) {
        sheets.delete(what);
        Object.assign(sheet.canvas, { width: 0, height: 0 });
      }
      sheet = null;
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
