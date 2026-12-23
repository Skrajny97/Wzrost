// @ts-check
// A mount's walk as a strip of ready pictures that the phone's graphics step
// alone (scenes.js ride). The pictures of a stride are laid once on a canvas,
// in rows, in the size of their own pixels, and that canvas goes behind a
// window as wide as one of them, a picture at a time, by a transform
// (scene-clock.js move). The page has nothing to do while it walks: a
// background moved picture by picture had it work out styles and draw anew
// each time, which at twenty-four pictures a second would cost twice as much
// as the horse's eight did.
//
// A canvas and not a picture, as the browser keeps a moving picture drawn in
// the size of the screen's pixels, nine times as large on a phone. It is held
// only while its scene is on the screen (scene-clock.js hold): a phone has
// little room for canvases, and drawing one anew takes a moment. The game draws
// the scene anew whenever the character is fetched again (the player back at
// the page, a hunt whose time was skipped), so a strip begins as the copy of
// one like it that stands full: else the mount would be gone for a few frames
// each time, until its pictures were here again.

/**
 * A row (or, by `columns`, rows) of `frames` pictures, each shown
 * `width` × `height`; of several files (`src`) one over the other: a mount and
 * the reins over it. `coarse`: so many times smaller on the canvas, for what
 * is soft anyway (an aura's light).
 * @typedef {{ src: string | string[], frames: number, width: number, height: number, columns?: number, coarse?: number }} Pictures
 * @typedef {{ canvas: HTMLCanvasElement, fill: () => void, copy: () => boolean, empty: () => void }} Strip
 */

// An older iPhone draws nothing on a canvas longer than this.
const LONGEST = 4096;

/** How many pictures of this width stand in a row of a canvas. @param {number} frames @param {number} width */
export const columnsOf = (frames, width) => {
  const rows = Math.ceil((frames * width) / LONGEST);
  return Math.ceil(frames / rows);
};

/** Where the strip goes to show each picture. @param {Pictures} pictures @returns {string[]} */
export function placesOf({ frames, width, height }) {
  const columns = columnsOf(frames, width);
  return Array.from({ length: frames }, (_, index) => `translate(${-(index % columns) * width}px, ${-Math.floor(index / columns) * height}px)`);
}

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
    // Once on its canvases it need not stay unpacked.
    image.finally(() => setTimeout(() => loading.delete(src), 1000)).catch(() => {});
  }
  return image;
}

/** @type {Map<string, Set<HTMLCanvasElement>>} the canvases that stand full, by what is on them */
const full = new Map();

/**
 * The canvas for all the pictures: `fill` draws them on it once they are
 * here, `copy` at once from another that has them, if there is one, and
 * `empty` lets go of its memory.
 * @param {Pictures} pictures
 * @returns {Strip}
 */
export function stripOf({ src, frames, width, height, columns = frames, coarse = 1 }) {
  const across = columnsOf(frames, width);
  const down = Math.ceil(frames / across);
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-strip';
  canvas.width = 0;
  canvas.height = 0;
  Object.assign(canvas.style, { width: `${across * width}px`, height: `${down * height}px` });
  const what = [src, frames, width, height, columns, coarse].join('|');
  let wanted = false;
  const filled = () => {
    if (!full.has(what)) full.set(what, new Set());
    full.get(what)?.add(canvas);
  };
  const draw = (/** @type {HTMLImageElement[]} */ images) => {
    if (!wanted) return;
    const [wide, tall] = [Math.ceil(width / coarse), Math.ceil(height / coarse)];
    // In the pictures' own pixels, or coarser.
    const own = { wide: coarse === 1 ? images[0].naturalWidth / columns : wide, tall: coarse === 1 ? images[0].naturalHeight / Math.ceil(frames / columns) : tall };
    canvas.width = across * own.wide;
    canvas.height = down * own.tall;
    const context = canvas.getContext('2d');
    if (!context) return;
    for (const image of images) {
      const [from, high] = [image.naturalWidth / columns, image.naturalHeight / Math.ceil(frames / columns)];
      for (let index = 0; index < frames; index += 1) {
        context.drawImage(image, (index % columns) * from, Math.floor(index / columns) * high, from, high, (index % across) * own.wide, Math.floor(index / across) * own.tall, own.wide, own.tall);
      }
    }
    filled();
  };
  const copy = () => {
    const [like] = full.get(what) ?? [];
    if (wanted || !like) return false;
    canvas.width = like.width;
    canvas.height = like.height;
    canvas.getContext('2d')?.drawImage(like, 0, 0);
    wanted = true;
    filled();
    return true;
  };
  return {
    canvas,
    copy,
    fill() {
      if (wanted || copy()) return;
      wanted = true;
      // Not here (no connection): it is tried again the next time.
      Promise.all([src].flat().map(load)).then(draw, () => (wanted = false));
    },
    empty() {
      wanted = false;
      full.get(what)?.delete(canvas);
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
