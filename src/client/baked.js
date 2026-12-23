// @ts-check
// Light and small pictures of the Walka scene drawn once, ahead (scenes.js,
// trail-bands.js), as pictures of their own (blob: addresses): an aura's
// light around a row of a walker's or a mount's frames, and the bands of a
// trail. As CSS (a drop-shadow filter on every aura, a box-shadow for each
// pixel of a band) they were worked out anew each time the figure in them
// changed its picture, many times a second for each member of a Drużyna, and
// on the processor alone in Safari. Null where the browser cannot draw
// them: the CSS stays then.

/** @type {Map<string, Promise<string | null>>} the pictures made, by what they show */
const made = new Map();

/**
 * A canvas's picture as an address, made once for each `key`; the canvas is
 * let go at once, as phones have little room for them.
 * @param {string} key
 * @param {() => HTMLCanvasElement | null | Promise<HTMLCanvasElement | null>} draw
 * @returns {Promise<string | null>}
 */
export function baked(key, draw) {
  let picture = made.get(key);
  if (!picture) {
    picture = (async () => {
      const canvas = await draw();
      if (!canvas) return null;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      canvas.width = 0;
      return blob ? URL.createObjectURL(/** @type {Blob} */ (blob)) : null;
    })().catch(() => null);
    made.set(key, picture);
  }
  return picture;
}

/**
 * @param {number} width
 * @param {number} height
 * @returns {{ canvas: HTMLCanvasElement, context: CanvasRenderingContext2D } | null}
 */
export function drawing(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const context = canvas.getContext?.('2d');
  if (!context) return null;
  context.imageSmoothingEnabled = false;
  return { canvas, context };
}

/**
 * The light alone of `drop-shadow(0 0 <blur>px color)`, for each of `blurs`
 * in turn as a filter lays them (each about the picture with the light
 * before it), without the picture itself.
 * @param {HTMLCanvasElement} source
 * @param {string} color
 * @param {number[]} blurs
 * @returns {HTMLCanvasElement | null}
 */
export function lightOf(source, color, blurs) {
  const { width, height } = source;
  /** @type {HTMLCanvasElement[]} */
  const lights = [];
  // One colour for every blur, or one each: a rim fading into another colour.
  const colors = [color].flat();
  for (const [index, blur] of blurs.entries()) {
    const lit = drawing(width, height);
    if (!lit) return null;
    // The filter's length is the blur's deviation, a canvas's twice that. The
    // picture itself is drawn off the canvas, its shadow moved back onto it.
    lit.context.shadowColor = colors[Math.min(index, colors.length - 1)];
    lit.context.shadowBlur = blur * 2;
    lit.context.shadowOffsetX = width * 2;
    const under = drawing(width, height);
    if (!under) return null;
    for (const light of [...lights].reverse()) under.context.drawImage(light, 0, 0);
    under.context.drawImage(source, 0, 0);
    lit.context.drawImage(under.canvas, -width * 2, 0);
    lights.push(lit.canvas);
  }
  const all = drawing(width, height);
  if (!all) return null;
  for (const light of lights.reverse()) all.context.drawImage(light, 0, 0);
  return all.canvas;
}

/** How far a light of these blurs reaches. @param {number[]} blurs */
export const reachOf = (blurs) => Math.ceil(blurs.reduce((sum, blur) => sum + blur * 3, 0));

/**
 * The light around a row of `frames` pictures of `src`, each drawn
 * `width` × `height`: as many, `columns` in a row, each wider and higher by
 * the light's reach on every side. Of several files, those lie one over the
 * other.
 * @param {string | string[]} src
 * @param {{ frames: number, columns?: number, width: number, height: number, color: string, blurs: number[] }} row
 * @returns {Promise<string | null>}
 */
export function bakedLight(src, { frames, columns = frames, width, height, color, blurs }) {
  const pad = reachOf(blurs);
  return baked(`light:${src}:${width}x${height}:${frames}:${color}:${blurs}`, async () => {
    const images = await Promise.all(
      [src].flat().map(async (one) => {
        const image = new Image();
        image.src = one;
        await image.decode();
        return image;
      }),
    );
    const [cell, tall] = [width + 2 * pad, height + 2 * pad];
    const row = drawing(cell * columns, tall * Math.ceil(frames / columns));
    if (!row) return null;
    const own = images[0].naturalWidth / frames;
    for (const image of images) for (let index = 0; index < frames; index += 1) row.context.drawImage(image, index * own, 0, own, image.naturalHeight, (index % columns) * cell + pad, Math.floor(index / columns) * tall + pad, width, height);
    return lightOf(row.canvas, color, blurs);
  });
}
