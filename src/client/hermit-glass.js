// The Pustelnik's hourglass on its side (hermit-quality.js): the room from
// PixelLab (art/hermit/quality-room.png, 168 × 96) with an item in its left
// bulb, and the same item made once more in its right one. While the quality
// is drawn the item runs as sand through the neck, grain by grain, and the
// sand heaps up into it again from the bottom; then the colours come back.
// Everything stands on the scene's own pixels: the grains are its pixels, an
// item's 32 × 32 picture takes ITEM of them. With „Animacje” off (motion.js)
// nothing moves: the scene shows how it stands and no more.

import { hermitArt, itemSprite } from './art.js';
import { h } from './dom.js';
import { motionOn } from './motion.js';

const WIDTH = 168;
const HEIGHT = 96;
// The side of an item in the scene's pixels, the middles of the two bulbs as
// it lies in them, and the two ends of the neck.
const ITEM = 24;
const BULBS = { left: { x: 55.5, y: 55.5 }, right: { x: 113, y: 55 } };
const NECK = { from: { x: 80, y: 58.5 }, to: { x: 88, y: 58.5 } };
// The sand painted in the bulbs, by its colours and where it lies, from the
// row up to which an item sinks in it; and the light on the glass.
const SAND = ['fcd676', 'feec92', 'f7c467', 'ddb06f', 'bc9761', 'a37d47', '8a6c42', '6a5134', '5d442f', 'fdf6ad'];
const SHINE = ['90a292', '6c8075'];
const GLASS = { from: 34, to: 134, top: 40, bottom: 77 };
const SINKS = 65;
// A grain's colours, from the lightest.
const GRAINS = [
  [253, 246, 173],
  [254, 236, 146],
  [252, 214, 118],
  [247, 196, 103],
  [188, 151, 97],
];

// How the draw goes, in ms: the first grain leaves, the last one leaves, how
// long each flies, when the sand takes the item's colours again, and the end.
export const DRAW = { first: 250, last: 1400, flight: 800, colours: 2350, old: 2600, end: 3300 };
// How the one not kept goes back to sand, and when the new one kept, if it is
// that, has come over into the left bulb.
const KEEP = { crumbles: 420, comes: 360, end: 640 };

const clamp = (value) => Math.min(1, Math.max(0, value));
const ease = (share) => share * share * (3 - 2 * share);
const mix = (from, to, share) => from + (to - from) * share;
// A number of its own for a pixel, 0 to 1, always the same.
const noise = (x, y, seed = 0) => {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
};
const hex = (r, g, b) => ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');

const loaded = new Map();
// A picture once it can be drawn, or null when it does not come.
function picture(src) {
  if (!src) return Promise.resolve(null);
  if (!loaded.has(src)) {
    loaded.set(
      src,
      new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = src;
      }),
    );
  }
  return loaded.get(src);
}

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// The pixels of a picture: { x, y, r, g, b, a } each, those not seen left out.
function pixelsOf(image, width, height) {
  const canvas = canvasOf(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  const pixels = [];
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (data[at + 3] > 40) pixels.push({ x, y, r: data[at], g: data[at + 1], b: data[at + 2], a: data[at + 3] });
    }
  return pixels;
}

// The room with what stands before an item in it taken apart: the sand it
// sinks in, the light on the glass, and the top of the sand in each column,
// where the sand glitters and runs.
function partsOf(image) {
  const front = canvasOf(WIDTH, HEIGHT);
  const context = front.getContext('2d');
  const top = new Map();
  for (const { x, y, r, g, b } of pixelsOf(image, WIDTH, HEIGHT)) {
    if (x < GLASS.from || x > GLASS.to || y < GLASS.top || y > GLASS.bottom) continue;
    const colour = hex(r, g, b);
    const sand = y >= 57 && SAND.includes(colour);
    if (sand && r > 180 && !(top.get(x) <= y)) top.set(x, y);
    if ((sand && y >= SINKS) || SHINE.includes(colour)) {
      context.fillStyle = `#${colour}`;
      context.fillRect(x, y, 1, 1);
    }
  }
  return { image, front, top: [...top].sort((a, b) => a[0] - b[0]) };
}

// An item ready for the glass: its pixels, in the order they leave as grains
// (the nearest to the neck first) and in the order they are made again (from
// the bottom), and the colour of its rarity.
function grainsOf(image, colour) {
  const pixels = pixelsOf(image, 32, 32);
  const leave = pixels.map((_, index) => index).sort((a, b) => pixels[b].x + noise(pixels[b].x, pixels[b].y) * 12 - pixels[a].x - noise(pixels[a].x, pixels[a].y) * 12);
  const land = pixels.map((_, index) => index).sort((a, b) => pixels[b].y + noise(pixels[b].x, pixels[b].y, 1) * 5 - pixels[a].y - noise(pixels[a].x, pixels[a].y, 1) * 5);
  const went = new Array(pixels.length);
  const came = new Array(pixels.length);
  leave.forEach((pixel, order) => {
    const at = DRAW.first + (DRAW.last - DRAW.first) * (order / Math.max(1, leave.length - 1));
    went[pixel] = at;
    came[land[order]] = at + DRAW.flight * (0.9 + 0.25 * noise(order, 3));
  });
  return { pixels, leave, land, went, came, colour, sheet: canvasOf(32, 32) };
}

// The hourglass: `element` stands in the page, and the page puts its own
// buttons over the bulbs into it. `show` says what lies in the bulbs,
// `draw` plays the quality drawn anew, `keep` the one not kept falling to
// sand; both resolve once they have been seen.
export function createGlass() {
  const canvas = h('canvas', { class: 'glass-canvas', width: WIDTH, height: HEIGHT, 'aria-hidden': 'true' });
  const room = hermitArt('quality-room');
  const element = h('div', { class: 'glass-room', vars: room ? { '--room': `url(${room})` } : {} }, canvas);
  const context = canvas.getContext('2d');
  let parts = null;
  let bulbs = { left: null, right: null };
  // What plays now: the draw (`better`: how it ends) or the choice (`fresh`:
  // whether the new one stays), and since when.
  let run = null;
  let asked = 0;
  let frame = 0;
  let last = -Infinity;

  picture(room).then((image) => {
    if (image) parts = partsOf(image);
    paint(performance.now());
    wake();
  });

  // As many pixels as the screen has for it, once it knows its size.
  function size() {
    const width = Math.round(element.clientWidth * Math.min(3, window.devicePixelRatio || 1));
    if (!width) return false;
    if (canvas.width !== width) {
      canvas.width = width;
      canvas.height = Math.round((width * HEIGHT) / WIDTH);
    }
    return true;
  }

  async function ready(item) {
    if (!item) return null;
    const image = await picture(itemSprite(item)?.getAttribute('src'));
    return image && grainsOf(image, item.color);
  }

  async function show({ left = null, right = null }) {
    asked += 1;
    const mine = asked;
    const [one, two] = await Promise.all([ready(left), ready(right)]);
    if (mine !== asked) return;
    run = null;
    bulbs = { left: one, right: two };
    paint(performance.now());
    wake();
  }

  // `onShare` is told how much of the draw has passed, for the numbers that
  // run beside it; a tap on the scene (`skip`) goes to its end. `gone`: the
  // old one does not come back at the end, it has become the new one
  // (hermit-level.js).
  async function draw({ item, better, gone = false, onShare }) {
    asked += 1;
    const mine = asked;
    const made = await ready(item);
    if (mine !== asked) return;
    if (!made || !parts || !motionOn()) {
      onShare?.(1);
      bulbs = { left: gone ? null : made, right: made };
      paint(performance.now());
      return;
    }
    await new Promise((resolve) => {
      bulbs = { left: made, right: null };
      run = { kind: 'draw', since: performance.now(), better, gone, sparks: better ? sparksOf(made) : [], onShare, resolve };
      wake();
    });
  }

  async function keep(fresh) {
    asked += 1;
    if (!bulbs.left || !bulbs.right || !parts || !motionOn()) {
      bulbs = { left: bulbs.left, right: null };
      paint(performance.now());
      return;
    }
    await new Promise((resolve) => {
      run = { kind: 'keep', since: performance.now(), fresh, resolve };
      wake();
    });
  }

  function skip() {
    if (run) run.since = -Infinity;
  }

  function wake() {
    if (frame || !motionOn()) return;
    const step = (now) => {
      frame = 0;
      if (!canvas.isConnected) {
        // Away from the page: the draw ends where it would have.
        if (run) finish(now);
        return;
      }
      // At rest the sand only glitters, twelve times a second.
      if (run || now - last > 80) {
        last = now;
        paint(now);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function finish(now) {
    const done = run;
    run = null;
    bulbs.right = done.kind === 'draw' ? bulbs.left : null;
    if (done.gone) bulbs.left = null;
    done.onShare?.(1);
    paint(now);
    done.resolve();
  }

  // --- The picture ---------------------------------------------------------

  function paint(now) {
    if (!parts || !size()) return;
    const k = canvas.width / WIDTH;
    context.imageSmoothingEnabled = false;
    context.globalAlpha = 1;
    context.drawImage(parts.image, 0, 0, canvas.width, canvas.height);
    const drawn = run?.kind === 'draw';
    const at = run ? now - run.since : null;
    if (run && at >= (drawn ? DRAW.end : KEEP.end)) return finish(now);
    const pixel = (x, y, colour, alpha = 1) => {
      const [left, top] = [Math.round(Math.round(x) * k), Math.round(Math.round(y) * k)];
      context.globalAlpha = alpha;
      context.fillStyle = colour;
      context.fillRect(left, top, Math.round((Math.round(x) + 1) * k) - left, Math.round((Math.round(y) + 1) * k) - top);
      context.globalAlpha = 1;
    };
    if (run?.kind === 'keep') {
      choice(at, k, pixel);
    } else {
      if (bulbs.left) lay(bulbs.left, 'left', at, k);
      if (drawn) lay(bulbs.left, 'right', at, k);
      else if (bulbs.right) lay(bulbs.right, 'right', null, k);
    }
    context.drawImage(parts.front, 0, 0, canvas.width, canvas.height);
    glitter(now, drawn ? at : null, pixel);
    if (!drawn) return;
    grains(at, pixel);
    flash(at, k);
    for (const spark of run.sparks) {
      const age = (at - DRAW.colours - spark.wait) / spark.life;
      if (age <= 0 || age >= 1) continue;
      pixel(spark.x + spark.dx * age, spark.y + spark.dy * age + 16 * age * age, rgb(GRAINS[spark.tone]), 1 - age * age);
    }
    run.onShare?.(clamp((at - 700) / (DRAW.colours - 700)));
  }

  // The choice: the one not kept falls to sand, and the new one, when it
  // stays, comes over into the left bulb.
  function choice(at, k, pixel) {
    const [stays, goes] = run.fresh ? ['right', 'left'] : ['left', 'right'];
    const over = run.fresh ? ease(clamp((at - KEEP.comes) / (KEEP.end - KEEP.comes))) : 0;
    if (over < 1) lay(bulbs[stays], stays, null, k, 1 - over);
    if (over > 0) lay(bulbs[stays], 'left', null, k, over);
    for (const one of bulbs[goes].pixels) {
      const age = clamp((at - noise(one.x, one.y, 4) * 110) / (KEEP.crumbles - 110));
      if (age >= 1) continue;
      const { x, y } = place(goes, one);
      const gold = GRAINS[Math.floor(noise(one.x, one.y, 2) * 4)];
      const tone = [one.r, one.g, one.b].map((value, index) => Math.round(mix(value, gold[index], clamp(age * 2.5))));
      pixel(x, Math.min(y + 18 * age * age, 68), rgb(tone), 1 - age * age * age);
    }
  }

  // An item in a bulb: whole, with a faint light of its rarity behind it; or,
  // while the draw goes, the old one turning to its own shade as its grains
  // leave, and the new one growing out of the sand.
  function lay(item, side, at, k, shown = 1) {
    const { x, y } = BULBS[side];
    const sheet = item.sheet.getContext('2d');
    const image = sheet.createImageData(32, 32);
    let seen = 0;
    item.pixels.forEach((one, index) => {
      let { r, g, b, a } = one;
      if (at !== null && side === 'left') {
        // A pixel gone as a grain leaves its shade, until the old one stands whole again,
        // or till the shade is gone too.
        const last = ease(clamp((at - DRAW.old - (31 - one.y) * 8) / 260));
        const gone = clamp((at - item.went[index]) / 120) * (run.gone ? 1 : 1 - last);
        const grey = 0.3 * r + 0.59 * g + 0.11 * b;
        [r, g, b] = [r, g, b].map((value, tone) => mix(value, grey * [0.42, 0.4, 0.36][tone], gone));
        a = mix(a, a * (run.gone ? 0.55 * (1 - last) : 0.55), gone);
      } else if (at !== null) {
        if (at < item.came[index]) return;
        const warm = 1 - ease(clamp((at - DRAW.colours - (31 - one.y) * 9) / 220));
        const gold = GRAINS[1 + Math.floor(noise(one.x, one.y, 2) * 3.4)];
        [r, g, b] = [r, g, b].map((value, tone) => mix(value, gold[tone], warm));
      }
      seen += 1;
      const to = (one.y * 32 + one.x) * 4;
      image.data.set([r, g, b, a], to);
    });
    sheet.putImageData(image, 0, 0);
    const light = at === null ? 1 : side === 'right' ? clamp((at - DRAW.colours) / 300) : 1 - (run.gone ? 1 : 0.7 * (1 - clamp((at - DRAW.old) / 500))) * clamp((at - DRAW.first) / 400);
    if (light > 0 && seen > 0) glow(x, y, item.colour, 0.3 * light * shown, 21, k);
    const size = ITEM * k;
    context.globalAlpha = shown;
    context.drawImage(item.sheet, Math.round((x - ITEM / 2) * k), Math.round((y - ITEM / 2) * k), Math.round(size), Math.round(size));
    context.globalAlpha = 1;
  }

  function glow(x, y, colour, alpha, radius, k) {
    const light = context.createRadialGradient(x * k, y * k, 0, x * k, y * k, radius * k);
    light.addColorStop(0, colour);
    light.addColorStop(1, 'transparent');
    context.globalAlpha = alpha;
    context.fillStyle = light;
    context.fillRect((x - radius) * k, (y - radius) * k, radius * 2 * k, radius * 2 * k);
    context.globalAlpha = 1;
  }

  // The sand alive: lights that run over its top from the left bulb to the
  // right one, a few at rest and many while the draw goes.
  function glitter(now, at, pixel) {
    if (!motionOn()) return;
    const [speed, every] = at !== null && at < DRAW.colours ? [0.06, 4] : [0.012, 17];
    for (const [x, y] of parts.top) {
      const place = (((x - now * speed) % every) + every) % every;
      if (place < 1) pixel(x, y, rgb(GRAINS[0]), 0.9);
      else if (place < 2) pixel(x, y, rgb(GRAINS[1]), 0.6);
    }
  }

  // The grains on their way: from where each pixel of the old item was, in an
  // arc into the neck, through it and on to its place in the new one.
  function grains(at, pixel) {
    const { pixels, leave, land, went, came } = bulbs.left;
    leave.forEach((from, order) => {
      const to = land[order];
      const share = (at - went[from]) / (came[to] - went[from]);
      if (share <= 0 || share >= 1) return;
      const [start, goal] = [place('left', pixels[from]), place('right', pixels[to])];
      const seed = noise(order, 7);
      let spot;
      if (share < 0.46) spot = arc(start, { x: mix(start.x, NECK.from.x, 0.55), y: start.y - 5 + seed * 8 }, NECK.from, ease(share / 0.46));
      else if (share < 0.56) spot = { x: mix(NECK.from.x, NECK.to.x, (share - 0.46) / 0.1), y: NECK.from.y + Math.round(seed * 2 - 1) };
      else spot = arc(NECK.to, { x: mix(NECK.to.x, goal.x, 0.45), y: goal.y - 9 + seed * 10 }, goal, ease((share - 0.56) / 0.44));
      pixel(spot.x, spot.y, rgb(GRAINS[Math.floor(seed * 4)]), share < 0.08 ? share / 0.08 : 1);
    });
  }
  const place = (side, { x, y }) => ({ x: BULBS[side].x - ITEM / 2 + (x * ITEM) / 32, y: BULBS[side].y - ITEM / 2 + (y * ITEM) / 32 });
  const arc = (from, over, to, share) => ({
    x: (1 - share) ** 2 * from.x + 2 * (1 - share) * share * over.x + share ** 2 * to.x,
    y: (1 - share) ** 2 * from.y + 2 * (1 - share) * share * over.y + share ** 2 * to.y,
  });

  // The light as the sand takes the item's colours: full for a better one.
  function flash(at, k) {
    const age = (at - DRAW.colours) / 620;
    if (age <= 0 || age >= 1) return;
    glow(BULBS.right.x, BULBS.right.y, '#fdf6ad', (run.better ? 0.85 : 0.35) * (1 - ease(age)), 14 + 14 * age, k);
  }

  return { element, show, draw, keep, skip };
}

const rgb = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;

// The sparks off an item that came out better: from its own pixels, up and out.
function sparksOf({ pixels }) {
  return Array.from({ length: 26 }, (_, index) => {
    const from = pixels[Math.floor(noise(index, 11) * pixels.length)];
    const [x, y] = [BULBS.right.x - ITEM / 2 + (from.x * ITEM) / 32, BULBS.right.y - ITEM / 2 + (from.y * ITEM) / 32];
    return { x, y, dx: (x - BULBS.right.x) * (0.5 + noise(index, 12)), dy: -6 - 12 * noise(index, 13), wait: 260 * noise(index, 14), life: 420 + 320 * noise(index, 15), tone: Math.floor(noise(index, 16) * 3) };
  });
}
