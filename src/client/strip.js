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
// the size of the screen's pixels, nine times as large on a phone.

/**
 * A row (or, by `columns`, rows) of `frames` pictures at `src`, each shown
 * `width` × `height`.
 * @typedef {{ src: string, frames: number, width: number, height: number, columns?: number }} Pictures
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

/**
 * The canvas with all the pictures, drawn once they are here.
 * @param {Pictures} pictures
 * @returns {HTMLCanvasElement}
 */
export function stripOf({ src, frames, width, height, columns = frames }) {
  const across = columnsOf(frames, width);
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-strip';
  Object.assign(canvas.style, { width: `${across * width}px`, height: `${Math.ceil(frames / across) * height}px` });
  load(src).then(
    (image) => {
      const wide = image.naturalWidth / columns;
      const tall = image.naturalHeight / Math.ceil(frames / columns);
      canvas.width = across * wide;
      canvas.height = Math.ceil(frames / across) * tall;
      const context = canvas.getContext('2d');
      if (!context) return;
      for (let index = 0; index < frames; index += 1) {
        context.drawImage(image, (index % columns) * wide, Math.floor(index / columns) * tall, wide, tall, (index % across) * wide, Math.floor(index / across) * tall, wide, tall);
      }
    },
    () => {},
  );
  return canvas;
}
