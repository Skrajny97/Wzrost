// @ts-check
// How large an epic skin is drawn where it stands still (DECISIONS.md, „Epickie
// skórki” 18; the author, 25.12.2026: „Skalowanie widzę do poprawy”): the whole
// figure on a portrait (cosmetics.js, epic-card.js) and the bust cut by a small
// box (art.js portraitSprite). On its way: scenes.js.
//
// Such a figure lives (epic-fx.js): its pixels change one by one, and where one
// of them takes two of the screen's and its neighbour three, or its edge is
// smeared (as sharp.js does with a figure that has to fill its box), that shows
// at once. So here the size gives way: each pixel of the drawing takes a whole
// number of the screen's, as many as let the figure stand in its box, also on a
// phone with 2.8125 of the screen's pixels to one of the page's.

import { enlarge, follow, sharp } from './sharp.js';
import { zoomLevel } from './zoom.js';

/** @typedef {{ width: number, height: number }} Size */

/**
 * Their pictures, and what of them has to be seen: from the first row, up to
 * which some of the light goes, to the soles of the feet, over a few empty rows,
 * and so far on both sides of the middle, a hem of the widest cloaks left out.
 */
export const FIGURE = { width: 96, height: 128, half: 41, feet: 122 };
// Between one and two of the screen's pixels to each of its own a figure would
// be lost in its box at one. From here on it has two: the window of a frame cuts
// a little of the cloak and of the feet, as a painting's does.
const NEARLY_TWO = 1.55;
const HAIR = 1e-6;

/**
 * The size of a figure on its portrait and its place there, in the page's
 * pixels: `left` from the box's left edge and `bottom` over its bottom one,
 * where it stands. Where its picture is higher than the box, that goes past the
 * bottom and never past the top. Null in a box with no room for even one of the
 * screen's pixels to each of its own: there it is drawn as any other.
 * @param {number} ratio how many of the screen's pixels one of the page's takes
 * @param {Size} box
 * @param {number} [wanted] so many of the page's pixels to each of its own, as near as the screen has them, where the box is as high as the figure needs; else as many as there is room for
 * @returns {{ pixels: number, width: number, height: number, left: number, bottom: number } | null}
 */
export function evenPlace(ratio, box, wanted) {
  const down = wanted ? Math.round(wanted * ratio) : (box.height * ratio) / FIGURE.feet;
  const room = Math.min(down, (box.width * ratio) / (2 * FIGURE.half)) + HAIR;
  const pixels = room >= NEARLY_TWO && room < 2 ? 2 : Math.floor(room);
  if (pixels < 1) return null;
  const [width, height] = [FIGURE.width, FIGURE.height].map((side) => (side * pixels) / ratio);
  // On the screen's own pixels; where the page's are whole ones of them, on
  // those: Safari paints a canvas on no other.
  const unit = Number.isInteger(ratio) ? 1 : ratio;
  const over = wanted ? 0 : Math.max(0, height - box.height);
  return { pixels, width, height, left: Math.round(((box.width - width) / 2) * unit) / unit, bottom: -Math.ceil(over * unit - HAIR) / unit + 0 };
}

// (The game's own size counted in, zoom.js.)
const ratioNow = () => ((window.devicePixelRatio || 1) * zoomLevel()) / 100;

/**
 * Keeps `figure` even on its portrait, whatever becomes of its box and of the
 * screen. The size and the place go to `layers` (styles.css .portrait-art--even),
 * and all that keeps to the figure takes them from there: its light, the halo of
 * an aura and a pet. The first of the layers is the figure's own box.
 * @param {HTMLImageElement} figure
 * @param {HTMLElement[]} layers
 * @param {number} [wanted] evenPlace
 */
export function evenFigure(figure, layers, wanted) {
  const [art] = layers;
  const followed = follow(art, () => {
    const box = art.getBoundingClientRect();
    if (!box.width || !box.height) return;
    // (A card that grows on a tap is laid out as large as it was.)
    const grown = Math.abs(box.width / art.offsetWidth - 1) > 0.02;
    const place = evenPlace(ratioNow(), grown ? { width: art.offsetWidth, height: art.offsetHeight } : box, wanted);
    for (const layer of layers) {
      layer.classList.toggle('portrait-art--even', Boolean(place));
      for (const side of /** @type {const} */ (['width', 'height', 'left', 'bottom'])) {
        if (place) layer.style.setProperty(`--even-${side}`, `${place[side]}px`);
        else layer.style.removeProperty(`--even-${side}`);
      }
    }
    if (Boolean(place) === (figure.dataset.sharp === 'even')) return;
    if (place) {
      figure.dataset.sharp = 'even';
      figure.removeAttribute('srcset');
      figure.style.removeProperty('image-rendering');
    } else {
      delete figure.dataset.sharp;
      sharp(figure);
    }
  });
  if (followed) figure.dataset.sharp = 'even';
}

/**
 * So many of the screen's pixels, or a few more, as are a whole number of the
 * page's, or as near one as it gets.
 * @param {number} pixels
 * @param {number} ratio
 */
export function wholeSide(pixels, ratio) {
  const off = (/** @type {number} */ side) => Math.abs(side / ratio - Math.round(side / ratio));
  let best = pixels;
  for (let side = pixels; side < pixels + 64 && off(best) > 0.002; side += 1) if (off(side) < off(best)) best = side;
  return best;
}

/**
 * The same of a bust, drawn at the picture's own size and cut by its box
 * (styles.css .sprite--bust). On a screen without a whole number of its pixels
 * to one of the page's the picture is given already enlarged, pixel for pixel of
 * the screen's; on a sheet with sides whole in the page's pixels, to which the
 * browser rounds them.
 * @param {HTMLImageElement} image
 * @param {number} off how far left of the picture's middle its face is moved, in the picture's pixels
 */
export function evenBust(image, off) {
  const src = image.getAttribute('src') ?? '';
  const followed = follow(image, () => {
    const ratio = ratioNow();
    const pixels = Math.max(1, Math.round(ratio));
    const drawn = () => {
      image.style.objectPosition = off ? `calc(50% - ${(off * pixels) / ratio}px) 0` : '';
    };
    if (Number.isInteger(ratio)) {
      image.removeAttribute('srcset');
      return drawn();
    }
    enlarge(src, pixels, (side) => wholeSide(side, ratio)).then((url) => {
      // (The page may have been zoomed meanwhile.)
      if (!url || ratio !== ratioNow()) return;
      image.srcset = `${url} ${ratio}x`;
      drawn();
    });
  });
  if (followed) image.dataset.sharp = 'even';
  return image;
}

/**
 * And of one picture of a walk that stands still, on the preview of a trail
 * (screens/shop.js): as near to `wanted` of the page's pixels as whole ones of
 * the screen's let it be.
 * @param {HTMLElement} element with the sheet as its background, from its first picture on
 * @param {{ size: number, frames: number }} sheet
 * @param {number} wanted
 */
export function evenFrame(element, { size, frames }, wanted) {
  follow(element, () => {
    const ratio = ratioNow();
    const side = (size * Math.max(1, Math.round((wanted / size) * ratio))) / ratio;
    Object.assign(element.style, { left: `calc(50% - ${side / 2}px)`, width: `${side}px`, height: `${side}px`, backgroundSize: `${side * frames}px ${side}px` });
  });
}
