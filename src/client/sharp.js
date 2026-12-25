// @ts-check
// Sharp scaling of the pixel-art figures (portraits, busts, faces; #547).
//
// A figure scaled with image-rendering: pixelated by a factor that is not a
// whole number of the screen's pixels (a 96 px portrait in a 220 px card, a
// face in a round icon on a phone of 2.625 pixels per CSS pixel) gets
// pixels of two sizes: one eye 2 screen pixels wide, the other 3, a row of
// the face doubled and the next one dropped. Shown smaller than drawn, a
// pixelated figure loses whole rows, often the one with the eyes.
//
// A face in a round icon is cut by its circle anyway, so it is scaled a
// little about the face's middle (the `scale` property) until each pixel of
// the drawing takes a whole number of screen pixels: sharp and even.
//
// A figure in its box keeps its size and is drawn as the emulators' "sharp
// bilinear" does: the picture enlarged without smoothing by the smallest
// whole factor that is at least its size on the screen, then brought down
// to that size smoothly. Every pixel of the drawing gets the same size,
// with at most a screen pixel of soft edge, and a figure shown smaller
// keeps its eyes. The enlarged picture is given to the image as a srcset
// with its density (`3x`), so the image keeps its own size in the layout
// and its `src`.
//
// Where the factor is already a whole number the picture stays as it is.

/** @type {Map<string, Promise<string | null>>} enlarged pictures by src and factor */
const enlarged = new Map();
/** @type {Map<Element, () => void>} what is followed (`follow`), and what draws it anew */
const followed = new Map();
/** @type {ResizeObserver | null} */
let observer = null;

// The picture `src` enlarged `factor` times without smoothing, as an object
// URL, or null where the browser cannot draw it. It is drawn from the file
// itself, never from an image showing an enlarged picture already. `within`:
// a larger sheet it is to lie on, at its top and in the middle of its width.
/** @param {string} src @param {number} factor @param {(side: number) => number} [within] */
export function enlarge(src, factor, within = (side) => side) {
  const key = `${src}@${factor}@${within(1e6)}`;
  let made = enlarged.get(key);
  if (!made) {
    const source = new Image();
    source.src = src;
    made = source
      .decode()
      .then(
        () =>
          new Promise((resolve) => {
            const canvas = document.createElement('canvas');
            const [width, height] = [source.naturalWidth * factor, source.naturalHeight * factor];
            canvas.width = within(width);
            canvas.height = within(height);
            const context = canvas.getContext('2d');
            if (!context) return resolve(null);
            context.imageSmoothingEnabled = false;
            context.drawImage(source, Math.floor((canvas.width - width) / 2), 0, width, height);
            canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/png');
          }),
      )
      .catch(() => null);
    enlarged.set(key, made);
  }
  return made;
}

// How many screen pixels one pixel of the drawing takes in `image` now, or
// 0 while it is not shown.
function screenScale(image) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const boxWidth = image.offsetWidth;
  const boxHeight = image.offsetHeight;
  if (!width || !height || !boxWidth || !boxHeight || !image.isConnected) return 0;
  const box = image.getBoundingClientRect();
  // A transform on the way (a card scaled up on a tap) scales the figure
  // too; the face's own scale (below) does not count.
  const transform = box.width / boxWidth / (Number(image.dataset.sharpScale) || 1) || 1;
  const fit = getComputedStyle(image).objectFit;
  const scale =
    fit === 'none'
      ? 1
      : fit === 'contain' || fit === 'scale-down'
        ? Math.min(boxWidth / width, boxHeight / height, fit === 'scale-down' ? 1 : Infinity)
        : fit === 'cover'
          ? Math.max(boxWidth / width, boxHeight / height)
          : boxWidth / width;
  return scale * transform * (window.devicePixelRatio || 1);
}

// Draws `image` sharp at its present size.
function redraw(image) {
  // One whose size keeps its pixels whole by itself is left as it is.
  if (image.dataset.sharp === 'even') return;
  const scale = screenScale(image);
  if (!scale) return;
  // A face in a circle: scaled about its middle to whole screen pixels.
  if (image.dataset.sharp === 'face') {
    const fit = Math.max(1, Math.round(scale)) / scale;
    if (Math.abs(fit - 1) < 0.01) {
      image.style.removeProperty('scale');
      delete image.dataset.sharpScale;
    } else {
      image.style.scale = fit.toFixed(4);
      image.dataset.sharpScale = fit.toFixed(4);
    }
    return;
  }
  const src = image.dataset.sharpSrc ?? image.getAttribute('src') ?? '';
  // A whole number of screen pixels: the drawing as it is, pixelated.
  const whole = Math.round(scale);
  if (whole >= 1 && Math.abs(scale - whole) < 0.02) {
    if (image.dataset.sharp) {
      image.removeAttribute('srcset');
      image.style.removeProperty('image-rendering');
      delete image.dataset.sharp;
    }
    return;
  }
  const factor = Math.max(1, Math.ceil(scale - 0.02));
  image.style.imageRendering = 'auto';
  if (factor === 1) {
    if (image.dataset.sharp) image.removeAttribute('srcset');
    image.dataset.sharp = '1';
    return;
  }
  if (image.dataset.sharp === String(factor)) return;
  image.dataset.sharp = String(factor);
  image.dataset.sharpSrc = src;
  enlarge(src, factor).then((url) => {
    // The image may have moved on to another size meanwhile.
    if (url && image.dataset.sharp === String(factor) && image.getAttribute('src') === src) image.srcset = `${url} ${factor}x`;
  });
}

// What is followed drawn anew, for as long as it is on the page.
function again(element) {
  if (element.isConnected) followed.get(element)?.();
  else {
    observer?.unobserve(element);
    followed.delete(element);
  }
}

/**
 * Calls `redrawn` whenever the size of `element` changes, or the screen's
 * pixels do, for as long as it is on the page. False where the browser cannot
 * measure sizes (the tests).
 * @param {Element} element
 * @param {() => void} redrawn
 */
export function follow(element, redrawn) {
  if (typeof ResizeObserver !== 'function' || typeof HTMLImageElement !== 'function') return false;
  if (!observer) {
    observer = new ResizeObserver((entries) => {
      for (const entry of entries) again(entry.target);
    });
    // A page zoom or a move to another screen changes the screen's pixels.
    const watchRatio = () => {
      const query = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      query.addEventListener(
        'change',
        () => {
          for (const one of [...followed.keys()]) again(one);
          watchRatio();
        },
        { once: true },
      );
    };
    if (typeof matchMedia === 'function') watchRatio();
  }
  followed.set(element, redrawn);
  observer.observe(element);
  return true;
}

/**
 * Follows a figure's image and keeps it sharp at every size it is shown at.
 * `face`: the face's middle as shares of the picture ([x, y], 0 to 1) for a
 * face in a round icon, which is scaled about it. Returns the image, for
 * use inside h(...). Does nothing where the browser cannot measure sizes
 * (the tests).
 * @template {Element | null} T
 * @param {T} image
 * @param {{ face?: [number, number] }} [options]
 * @returns {T}
 */
export function sharp(image, { face } = {}) {
  if (typeof ResizeObserver !== 'function' || typeof HTMLImageElement !== 'function' || !(image instanceof HTMLImageElement)) return image;
  if (face) {
    image.dataset.sharp = 'face';
    image.style.transformOrigin = `${(face[0] * 100).toFixed(2)}% ${(face[1] * 100).toFixed(2)}%`;
  }
  follow(image, () => redraw(image));
  if (!image.complete) image.addEventListener('load', () => again(image), { once: true });
  return image;
}
