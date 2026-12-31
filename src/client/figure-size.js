// @ts-check
// How large a figure stands on its portrait (cosmetics.js): a part of its height, so that
// the background is seen round it (DECISIONS.md, „Portrety: mniejsza postać, więcej tła”),
// or as large as there is room for. Each pixel of the drawing takes a whole number of the
// screen's, also on a phone with 2.8125 of the screen's pixels to one of the page's: with
// two of them here and three there, or its edge smeared, a figure whose pixels change one
// by one would show it at once. So the size gives way.

import { follow, sharp } from './sharp.js';
import { zoomDrawn } from './zoom.js';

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
 * @param {{ wanted?: number, part?: number }} [size] `wanted`: so many of the page's pixels to each of its own, as near as the screen has them, where the box is as high as the figure needs; `part`: the figure takes about so much of the box's height, the rest is the background's; else as many as there is room for
 * @returns {{ pixels: number, width: number, height: number, left: number, bottom: number } | null}
 */
export function evenPlace(ratio, box, { wanted, part } = {}) {
  const whole = (box.height * ratio) / FIGURE.feet;
  const down = wanted ? Math.round(wanted * ratio) : part ? Math.min(whole, Math.max(1, Math.round(whole * part))) : whole;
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

// How many of the screen's pixels one of the page's takes (the game's own size counted in,
// zoom.js).
export const ratioNow = () => ((window.devicePixelRatio || 1) * zoomDrawn()) / 100;

/**
 * Keeps `figure` even on its portrait, whatever becomes of its box and of the
 * screen. The size and the place go to `layers` (styles.css .portrait-art--even),
 * and all that keeps to the figure takes them from there: its light, the halo of
 * an aura and a pet. The first of the layers is the figure's own box.
 * @param {HTMLImageElement} figure
 * @param {HTMLElement[]} layers
 * @param {{ wanted?: number, part?: number }} [size] evenPlace
 */
export function evenFigure(figure, layers, size) {
  const [art] = layers;
  const followed = follow(art, () => {
    const box = art.getBoundingClientRect();
    if (!box.width || !box.height) return;
    // (A card that grows on a tap is laid out as large as it was.)
    const grown = Math.abs(box.width / art.offsetWidth - 1) > 0.02;
    const place = evenPlace(ratioNow(), grown ? { width: art.offsetWidth, height: art.offsetHeight } : box, size);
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
