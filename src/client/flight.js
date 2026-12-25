// @ts-check
// A long flight in the Walka scene (the Smok: walk.mounts.<id>.layers): its
// body bends in each of its ninety pictures and its wings beat over it, so a
// sheet of them all would take some twelve megabytes of a phone's memory. Here
// the body, the two wings, the shadow and the fire are sheets of their own,
// kept as the numbers of their colours, a byte a pixel (three megabytes), and
// put together on a canvas as each picture comes; the rider is on another over
// it. The light of an aura about them is worked out from their own shapes
// (lightAround), a byte a pixel too, the first time each picture is shown.
//
// The Turoń and the Bies walk the same way (tools/walk-rig.py): what comes
// back with every stride is one sheet, and what goes on for four strides (the
// head and all that hangs from it, the tail) is another.
//
// The same painter works for the scene's clock and, twenty pictures a second
// being more than twice a horse's, in a worker of its own, off the page's
// thread (flight-worker.js, flight-stage.js).
//
// The sheets are PNGs of palette numbers whose rows have no filter
// (tools/flight-frames.py save_plain), so unpacking one gives the numbers at
// once. Safari draws the same pictures from the sheets themselves, on the
// page: there a canvas filled number by number holds the page's thread ten
// times as long as one the browser draws, and the worker's canvases came
// black or brought the whole page down (tools/webkit-cost.mjs, 22.12.2026).
// So does a browser that cannot unpack them. The light is then a sheet too,
// white, coloured as it is laid.

import { inSixes } from './far-view.js';
// [Epickie skórki]
import { figureFor, figureHere, livingPicture, roomFor } from './epic-figure.js';
// [/Epickie skórki]

/**
 * A layer of the flight: rows of `columns` pictures, each `width` × `height`;
 * in frame n of the loop its picture n - `lag`, or `order[n]` (-1: none), lies
 * at `at[n]`. No aura lights an `unlit` one (the shadow on the path, the fire).
 * @typedef {{ file: string, width: number, height: number, columns: number, frames: number, lag?: number, order?: number[], unlit?: boolean, lead?: boolean, at: [number, number][] }} Layer
 * @typedef {{ rows: Uint8Array, stride: number, palette: Uint32Array, spans: Map<number, Int16Array> }} Numbers `spans`: for each picture used, where each of its rows starts and ends
 * @typedef {{ numbers: Numbers } | { image: HTMLImageElement }} Sheet
 * @typedef {{ width: number, height: number, room?: number, layers: Layer[] }} Flight a picture of it is `width` × `height`, with `room` more on the right for what no aura lights
 * @typedef {{ src: string, width: number, height: number, rises: number[] }} Rider in frame n it is `rises[n]` pixels under its highest place
 * @typedef {{ color: string, blurs: number[], pad: number }} Light it reaches `pad` pixels
 * @typedef {{ flight: Flight, rider: Rider | null, light: Light | null }} Flown
 * @typedef {HTMLCanvasElement | OffscreenCanvas} Canvas
 * @typedef {{ lit: boolean, draw: (index: number, since?: number) => void }} Painter `since`: which picture it is since the start, not in the loop alone; less than none for one that stands still
 */

/** Whether a browser of this name draws as Safari: it itself, and each one of an iPhone. @param {string} agent */
export const drawsAsSafari = (agent) => /AppleWebKit\//.test(agent) && !/Chrom(e|ium)\//.test(agent);
export const SAFARI = typeof Image === 'function' && drawsAsSafari(navigator.userAgent);

// [Epickie skórki]
/** What a rider lives by who is an epic skin (epic-figure.js). @param {Rider | null} rider @returns {import('./epic-figure.js').Lives | undefined} */
export const livesOf = (rider) => /** @type {any} */ (rider)?.lives;
// [/Epickie skórki]

/** @type {Map<string, Promise<Sheet | null>>} */
const asked = new Map();
/** @type {Map<string, Sheet>} the sheets that are here */
const here = new Map();
/** @type {Map<string, (Uint8Array | undefined)[]>} the lights worked out, by what they are around and their blurs */
const lights = new Map();
/** @type {Map<string, ImageBitmap | HTMLImageElement>} the riders that are here */
const riders = new Map();

/**
 * The numbers of a PNG of palette colours without filters on its rows; null
 * for any other.
 * @param {ArrayBuffer} buffer
 * @returns {Promise<Numbers | null>}
 */
export async function readNumbers(buffer) {
  const view = new DataView(buffer);
  let palette = new Uint32Array(0);
  /** @type {Uint8Array<ArrayBuffer>[]} */
  const packed = [];
  let width = 0;
  for (let at = 8; at + 12 <= buffer.byteLength; ) {
    const length = view.getUint32(at);
    const kind = view.getUint32(at + 4);
    const data = new Uint8Array(buffer, at + 8, length);
    if (kind === 0x49484452) {
      // IHDR: eight bits a pixel, a palette, not interlaced.
      if (data[8] !== 8 || data[9] !== 3 || data[12] !== 0) return null;
      width = view.getUint32(at + 8);
    } else if (kind === 0x504c5445) {
      // PLTE, as a canvas keeps its pixels; the first colour is the clear one.
      palette = new Uint32Array(length / 3);
      const bytes = new Uint8Array(palette.buffer);
      for (let n = 1; n < palette.length; n += 1) bytes.set([data[n * 3], data[n * 3 + 1], data[n * 3 + 2], 255], n * 4);
    } else if (kind === 0x74524e53) {
      // tRNS: how clear the first colours are.
      const bytes = new Uint8Array(palette.buffer);
      for (let n = 1; n < length; n += 1) bytes[n * 4 + 3] = data[n];
    } else if (kind === 0x49444154) packed.push(data);
    at += length + 12;
  }
  const rows = new Uint8Array(await new Response(new Blob(packed).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const stride = width + 1;
  for (let at = 0; at < rows.length; at += stride) if (rows[at] !== 0) return null;
  return { rows, stride, palette, spans: new Map() };
}

/** @param {string} file @returns {Promise<Sheet | null>} */
function sheet(file) {
  let one = asked.get(file);
  if (!one) {
    one = load(file).then((found) => {
      if (found) here.set(file, found);
      else asked.delete(file);
      return found;
    });
    asked.set(file, one);
  }
  return one;
}

/** @param {string} file @returns {Promise<Sheet | null>} */
async function load(file) {
  try {
    if (!SAFARI && typeof DecompressionStream === 'function') {
      const response = await fetch(`/${file}`);
      const numbers = response.ok ? await readNumbers(await response.arrayBuffer()) : null;
      if (numbers) return { numbers };
    }
  } catch {
    // Drawn from the sheet itself, below.
  }
  try {
    return { image: await picture(`/${file}`) };
  } catch {
    return null;
  }
}

/** A picture for a page's canvas (a worker has none). @param {string} src */
async function picture(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** The picture of a layer in frame `index` of the loop, -1 for none. @param {Layer} layer @param {number} index */
const poseAt = ({ order, lag = 0, frames }, index) => order?.[index] ?? (((index - lag) % frames) + frames) % frames;

/**
 * Puts layer `which` as it is in frame `index` of the loop into `out`, whose
 * rows are `wide` long and whose corner is `pad` left of and over the picture's.
 * @param {Layer} layer
 * @param {Numbers} sheet
 * @param {number} index
 * @param {Uint32Array} out
 * @param {number} wide
 * @param {number} [pad]
 */
export function putLayer(layer, sheet, index, out, wide, pad = 0) {
  const { rows, stride, palette } = sheet;
  const pose = poseAt(layer, index);
  if (pose < 0) return;
  const high = out.length / wide;
  const left = layer.at[index][0] + pad;
  const top = layer.at[index][1] + pad;
  const from = Math.max(0, -left);
  const to = Math.min(layer.width, wide - left);
  const column = 1 + (pose % layer.columns) * layer.width;
  const row = Math.floor(pose / layer.columns) * layer.height;
  const spans = sheet.spans.get(pose) ?? spansOf(sheet, pose, column, row, layer);
  for (let y = Math.max(0, -top); y < layer.height && y + top < high; y += 1) {
    const last = Math.min(to, spans[y * 2 + 1]);
    let x = Math.max(from, spans[y * 2]);
    let read = (row + y) * stride + column + x;
    let write = (y + top) * wide + left + x;
    for (; x < last; x += 1, read += 1, write += 1) {
      const colour = rows[read];
      if (colour) out[write] = palette[colour];
    }
  }
}

/**
 * Where each row of a picture has its first colour and after which its last,
 * so that the empty air beside it need not be gone through each time.
 * @param {Numbers} sheet
 * @param {number} pose
 * @param {number} column
 * @param {number} row
 * @param {Layer} layer
 */
function spansOf({ rows, stride, spans }, pose, column, row, { width, height }) {
  const found = new Int16Array(height * 2);
  for (let y = 0; y < height; y += 1) {
    const start = (row + y) * stride + column;
    let first = 0;
    let last = width;
    while (first < last && rows[start + first] === 0) first += 1;
    while (last > first && rows[start + last - 1] === 0) last -= 1;
    found[y * 2] = first;
    found[y * 2 + 1] = last;
  }
  spans.set(pose, found);
  return found;
}

/**
 * The light of an aura around a picture: how strong it is at each pixel
 * (0-255) of the picture's box with `pad` more on every side. As the page's
 * filters draw it, one drop-shadow after another (`blurs`), each around the
 * picture with the lights before it; each blur is three passes of a running
 * mean, as browsers do it themselves.
 * @param {Uint32Array} picture as a canvas keeps it
 * @param {number} width
 * @param {number} height
 * @param {number[]} blurs
 * @param {number} pad
 * @returns {Uint8Array}
 */
export function lightAround(picture, width, height, blurs, pad) {
  const alphas = new Uint8Array(picture.buffer, picture.byteOffset, picture.byteLength);
  const w = width + 2 * pad;
  const h = height + 2 * pad;
  const shape = new Float32Array(w * h);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) shape[(y + pad) * w + x + pad] = alphas[(y * width + x) * 4 + 3] / 255;
  const all = new Float32Array(w * h);
  for (const blur of blurs) {
    // Around the picture with the lights so far under it.
    const light = new Float32Array(w * h);
    for (let n = 0; n < light.length; n += 1) light[n] = shape[n] + (1 - shape[n]) * all[n];
    const other = new Float32Array(w * h);
    for (const size of boxes(blur)) {
      runningMean(light, other, w, h, 1, w, size);
      runningMean(other, light, h, w, w, 1, size);
    }
    for (let n = 0; n < all.length; n += 1) all[n] += (1 - all[n]) * light[n];
  }
  const out = new Uint8Array(w * h);
  for (let n = 0; n < out.length; n += 1) out[n] = Math.round(all[n] * 255);
  return out;
}

/** The widths of three running means that together blur as much as a Gaussian of this deviation. @param {number} deviation */
function boxes(deviation) {
  const ideal = Math.sqrt((12 * deviation * deviation) / 3 + 1);
  let low = Math.floor(ideal);
  if (low % 2 === 0) low -= 1;
  const short = Math.round((12 * deviation * deviation - 3 * low * low - 12 * low - 9) / (-4 * low - 4));
  return [0, 1, 2].map((pass) => (pass < short ? low : low + 2));
}

/**
 * The mean of `size` neighbours along each of `lines` lines of `length`
 * numbers, `step` apart, the lines `next` apart.
 * @param {Float32Array} from
 * @param {Float32Array} to
 * @param {number} length
 * @param {number} lines
 * @param {number} step
 * @param {number} next
 * @param {number} size
 */
function runningMean(from, to, length, lines, step, next, size) {
  const half = (size - 1) / 2;
  for (let line = 0; line < lines; line += 1) {
    const start = line * next;
    let sum = 0;
    for (let n = 0; n < half && n < length; n += 1) sum += from[start + n * step];
    for (let n = 0; n < length; n += 1) {
      if (n + half < length) sum += from[start + (n + half) * step];
      to[start + n * step] = sum / size;
      if (n - half >= 0) sum -= from[start + (n - half) * step];
    }
  }
}

/** @param {Canvas} canvas @param {number} width @param {number} height */
function contextOf(canvas, width, height) {
  canvas.width = width;
  canvas.height = height;
  return /** @type {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null} */ (canvas.getContext('2d'));
}

/** The red, green and blue of "#rrggbb"; null for another colour. @param {string} color */
const partsOf = (color) => /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color)?.slice(1).map((part) => Number.parseInt(part, 16)) ?? null;

/**
 * The size of the two canvases of a flight, with room for its light, and on
 * the right and under it to whole sixes (far-view.js inSixes).
 * @param {Flown} flown
 */
export function sizesOf({ flight, rider, light }) {
  const pad = light?.pad ?? 0;
  const size = (/** @type {number} */ width, /** @type {number} */ height) => ({ width: inSixes(width + 2 * pad), height: inSixes(height + 2 * pad) });
  let over = rider && size(rider.width, rider.height + Math.max(...rider.rises));
  // [Epickie skórki]
  const lives = livesOf(rider);
  if (rider && lives) {
    const { left, top, right, bottom } = roomFor(rider, lives);
    over = size(left + rider.width + right, top + rider.height + bottom + Math.max(...rider.rises));
  }
  // [/Epickie skórki]
  return { pad, under: size(flight.width + (flight.room ?? 0), flight.height), over };
}

/** Whether all a flight is drawn from is here, so it can be drawn at once. @param {Flown} flown */
export function isHere({ flight, rider }) {
  // [Epickie skórki]
  const lives = livesOf(rider);
  if (rider && lives && !figureHere(rider.src, lives)) return false;
  // [/Epickie skórki]
  return flight.layers.every(({ file }) => here.has(file)) && (!rider || riders.has(rider.src));
}

/** Fetches what a flight is drawn from; false when something did not come. @param {Flown} flown */
export async function fetchFlight({ flight, rider }) {
  const sheets = await Promise.all(flight.layers.map(({ file }) => sheet(file)));
  if (rider && !riders.has(rider.src)) {
    try {
      const response = typeof Image === 'function' ? null : await fetch(rider.src);
      riders.set(rider.src, response ? await createImageBitmap(await response.blob()) : await picture(rider.src));
    } catch {
      return false;
    }
  }
  // [Epickie skórki]
  const lives = livesOf(rider);
  if (rider && lives) await figureFor(rider.src, lives, 'ride', { width: rider.width, height: rider.height, frames: 1 });
  // [/Epickie skórki]
  return sheets.every(Boolean);
}

/**
 * Draws a flight that is here (isHere): the mount with its shadow, its fire
 * and its light on the canvas `under`, its rider with a light of its own on
 * `over`. `lit` is false when an aura's light is left to the page's filter (a
 * colour that is not "#rrggbb", from the numbers).
 * @param {Flown} flown
 * @param {Canvas} under
 * @param {Canvas | null} over
 * @returns {Painter | null}
 */
export function painterOf(flown, under, over) {
  const { flight, rider, light } = flown;
  const sizes = sizesOf(flown);
  const found = flight.layers.map(({ file }) => here.get(file));
  const numbers = found.map((one) => (one && 'numbers' in one ? one.numbers : null));
  const read = numbers.every((one) => one !== null);
  const rgb = light && partsOf(light.color);
  const pad = rgb ? sizes.pad : 0;
  const { width, height } = sizes.under;
  const context = contextOf(under, width, height);
  const person = rider && over && sizes.over ? riderOn(rider, over, sizes.over, sizes.pad, light) : null;
  if (!context || (rider && over && !person)) return null;
  const inset = sizes.pad;
  const lit = flight.layers.map((_, which) => which).filter((which) => !flight.layers[which].unlit);
  const first = lit[0] ?? 0;
  if (!read) {
    /** @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} on @param {number} which @param {number} index @param {number} edge */
    const put = (on, which, index, edge) => {
      const layer = flight.layers[which];
      const one = found[which];
      const pose = poseAt(layer, index);
      const [x, y] = layer.at[index];
      if (pose >= 0 && one && 'image' in one) on.drawImage(one.image, (pose % layer.columns) * layer.width, Math.floor(pose / layer.columns) * layer.height, layer.width, layer.height, x + edge, y + edge, layer.width, layer.height);
    };
    const shining = light && lightSheet(flight, light, (on, index) => lit.forEach((which) => put(on, which, index, 0)));
    return {
      lit: true,
      draw(index, since = index) {
        context.clearRect(0, 0, width, height);
        if (light && shining) {
          // The light in its colour, what lies under it (the shadow), and the
          // rest over it.
          shining(context, index);
          context.globalCompositeOperation = 'source-atop';
          context.fillStyle = light.color;
          context.fillRect(0, 0, width, height);
          context.globalCompositeOperation = 'destination-over';
        }
        for (let which = first - 1; which >= 0; which -= 1) put(context, which, index, inset);
        context.globalCompositeOperation = 'source-over';
        for (let which = first; which < flight.layers.length; which += 1) put(context, which, index, inset);
        person?.(index, since);
      },
    };
  }
  const sheets = /** @type {Numbers[]} */ (numbers);
  const image = context.createImageData(width, height);
  const out = new Uint32Array(image.data.buffer);
  const kept = rgb && light ? lightsOf(flight.layers.map(({ file }) => file).join(), light) : null;
  const shape = kept ? new Uint32Array(flight.width * flight.height) : null;
  return {
    lit: !light || rgb !== null,
    draw(index, since = index) {
      out.fill(0);
      // What lies under the mount (its shadow), then the light, then the rest.
      for (let which = 0; which < first; which += 1) putLayer(flight.layers[which], sheets[which], index, out, width, inset);
      if (kept && shape && rgb && light) {
        let around = kept[index];
        if (!around) {
          shape.fill(0);
          for (const which of lit) putLayer(flight.layers[which], sheets[which], index, shape, flight.width);
          around = kept[index] = lightAround(shape, flight.width, flight.height, light.blurs, pad);
        }
        shine(image.data, width, around, flight.width + 2 * pad, rgb);
      }
      for (let which = first; which < flight.layers.length; which += 1) putLayer(flight.layers[which], sheets[which], index, out, width, inset);
      context.putImageData(image, 0, 0);
      person?.(index, since);
    },
  };
}

/** @type {Map<string, (context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, index: number) => void>} */
const lightSheets = new Map();

/**
 * The lights around a flight as a sheet of white pictures on a canvas of the
 * page, one for all the flights with it on the scene, each worked out as it is
 * first laid. `draws` puts what is lit, without room round it.
 * @param {Flight} flight
 * @param {Light} light
 * @param {(on: CanvasRenderingContext2D, index: number) => void} draws
 */
function lightSheet({ layers, width, height }, { blurs, pad }, draws) {
  const key = `${layers.filter(({ unlit }) => !unlit).map(({ file }) => file)}:${blurs}:${pad}`;
  const known = lightSheets.get(key);
  if (known) return known;
  const [wide, high] = [width + 2 * pad, height + 2 * pad];
  const frames = layers[0].at.length;
  const sheet = canvasOf(wide * LIGHTS_ACROSS, high * Math.ceil(frames / LIGHTS_ACROSS));
  const shape = canvasOf(width, height, { willReadFrequently: true });
  /** @type {Set<number>} */
  const done = new Set();
  /** @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} context @param {number} index */
  const lay = (context, index) => {
    const x = (index % LIGHTS_ACROSS) * wide;
    const y = Math.floor(index / LIGHTS_ACROSS) * high;
    if (!done.has(index)) {
      done.add(index);
      shape.clearRect(0, 0, width, height);
      draws(shape, index);
      sheet.putImageData(whiteOf(lightAround(new Uint32Array(shape.getImageData(0, 0, width, height).data.buffer), width, height, blurs, pad), wide, high), x, y);
    }
    context.drawImage(sheet.canvas, x, y, wide, high, 0, 0, wide, high);
  };
  lightSheets.set(key, lay);
  return lay;
}
// A canvas of an iPhone may have sixteen million pixels, and be no longer
// than 4096 on older ones.
const LIGHTS_ACROSS = 10;

/** A canvas of the page's own, never shown. @param {number} width @param {number} height @param {CanvasRenderingContext2DSettings} [how] */
function canvasOf(width, height, how) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', how));
}

/** A light as a white picture. @param {Uint8Array} light @param {number} width @param {number} height */
function whiteOf(light, width, height) {
  const picture = new ImageData(width, height);
  picture.data.fill(255);
  for (let n = 0; n < light.length; n += 1) picture.data[n * 4 + 3] = light[n];
  return picture;
}

/** The lights known around `what`, one for each of its pictures. @param {string} what @param {Light} light */
function lightsOf(what, { blurs, pad }) {
  const key = `${what}:${blurs}:${pad}`;
  let known = lights.get(key);
  if (!known) lights.set(key, (known = []));
  return known;
}

/**
 * Lays a light of one colour over the pixels there, from their left top
 * corner.
 * @param {Uint8ClampedArray} pixels
 * @param {number} wide how many pixels a row of them has
 * @param {Uint8Array} light
 * @param {number} width how many a row of the light has
 * @param {number[]} rgb
 */
function shine(pixels, wide, light, width, rgb) {
  for (let n = 0; n < light.length; n += 1) {
    if (!light[n]) continue;
    const at = ((n % width) + Math.floor(n / width) * wide) * 4;
    const strong = light[n] / 255;
    const rest = (pixels[at + 3] / 255) * (1 - strong);
    const all = strong + rest;
    for (let part = 0; part < 3; part += 1) pixels[at + part] = (rgb[part] * strong + pixels[at + part] * rest) / all;
    pixels[at + 3] = all * 255;
  }
}

/**
 * The rider on a canvas as high as it and its way up and down together.
 * @param {Rider} rider
 * @param {Canvas} canvas
 * @param {{ width: number, height: number }} size
 * @param {number} inset
 * @param {Light | null} light
 * @returns {((index: number, since: number) => void) | null}
 */
function riderOn(rider, canvas, size, inset, light) {
  const { src, width, height, rises } = rider;
  const image = riders.get(src);
  const context = contextOf(canvas, size.width, size.height);
  const rgb = light && partsOf(light.color);
  if (!image || !context) return null;
  /** @type {ImageData | null} */
  let around = null;
  /** @type {HTMLCanvasElement | null} the same, on the page */
  let drawn = null;
  if (light && rgb) {
    context.drawImage(image, 0, 0, width, height);
    const known = lightsOf(src, light);
    known[0] ??= lightAround(new Uint32Array(context.getImageData(0, 0, width, height).data.buffer), width, height, light.blurs, light.pad);
    around = context.createImageData(width + 2 * light.pad, height + 2 * light.pad);
    shine(around.data, around.width, known[0], around.width, rgb);
    if (typeof document === 'object') {
      const kept = canvasOf(around.width, around.height);
      kept.putImageData(around, 0, 0);
      drawn = kept.canvas;
    }
  }
  let shown = -1;
  // Where its own picture stands in the canvas.
  let [left, top] = [0, 0];
  // [Epickie skórki]
  // An epic skin is painted anew over its picture, as large as it and its room.
  const lives = livesOf(rider);
  const living = lives && livingPicture({ src, width, height, lives });
  if (lives) ({ left, top } = roomFor(rider, lives));
  // [/Epickie skórki]
  return (index, since) => {
    let changed = shown !== rises[index];
    // [Epickie skórki]
    if (living?.paint(since)) changed = true;
    // [/Epickie skórki]
    if (!changed) return;
    shown = rises[index];
    context.clearRect(0, 0, size.width, size.height);
    if (drawn) context.drawImage(drawn, left, top + shown);
    else if (around) context.putImageData(around, left, top + shown);
    context.drawImage(image, inset + left, inset + top + shown, width, height);
    // [Epickie skórki]
    if (living) context.drawImage(living.canvas, inset, inset + shown);
    // [/Epickie skórki]
  };
}
