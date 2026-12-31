// @ts-check
// How large an epic skin is drawn where it stands still (DECISIONS.md, „Epickie
// skórki” 18; the author, 25.12.2026: „Skalowanie widzę do poprawy”): the bust cut by a
// small box (art.js portraitSprite) and one picture of a walk. The whole figure on a
// portrait: figure-size.js. On its way: scenes.js.
//
// Such a figure lives (epic-fx.js): its pixels change one by one, and where one
// of them takes two of the screen's and its neighbour three, or its edge is
// smeared (as sharp.js does with a figure that has to fill its box), that shows
// at once. So here the size gives way: each pixel of the drawing takes a whole
// number of the screen's.

import { ratioNow } from './figure-size.js';
import { enlarge, follow } from './sharp.js';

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
