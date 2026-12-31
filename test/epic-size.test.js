// How large an epic skin is drawn where it stands still (epic-size.js; the
// author, 25.12.2026: „Skalowanie widzę do poprawy”): whichever the screen and
// the box, each pixel of its drawing takes a whole number of the screen's, the
// head and the light over it stay in the box, and all that keeps to the figure
// has the same size and place. On its way: far-scene-page.test.js. On real pages
// of the game it was measured pixel by pixel in Chrome and in Safari's engine.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import { wholeSide } from '../src/client/epic-size.js';
import { FIGURE, evenPlace } from '../src/client/figure-size.js';
import { narratorPage } from './helpers/narrator-page.js';
import { alphaOf } from './helpers/png.js';

const { items } = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));
// A computer's screen, one zoomed or set larger, and phones; the author's is 2.8125.
const RATIOS = [1, 1.1, 1.25, 1.5, 1.75, 2, 2.25, 2.625, 2.8125, 3, 3.5, 3.75, 4];
const PHONES = RATIOS.filter((ratio) => ratio >= 2);
const portrait = (width) => ({ width, height: (width * 4) / 3 });
const near = (one, other, what) => assert.ok(Math.abs(one - other) < 1e-6, `${what}: ${one}, not ${other}`);

describe('the size of the figure on its portrait', () => {
  test('gives every pixel of the drawing a whole number of the screen’s, and its place too', () => {
    for (const ratio of RATIOS) {
      for (let width = 57; width <= 336; width += 1.5) {
        const place = evenPlace(ratio, portrait(width));
        if (!place) continue;
        const what = `${width} px at ${ratio}`;
        near((place.width * ratio) / FIGURE.width, place.pixels, what);
        near((place.height * ratio) / FIGURE.height, place.pixels, what);
        // Safari puts a canvas on whole pixels of the page alone.
        const unit = Number.isInteger(ratio) ? 1 : ratio;
        for (const side of ['left', 'bottom']) near(place[side] * unit, Math.round(place[side] * unit), `${what}: ${side}`);
      }
    }
  });

  test('keeps the crown and the light over it in the box, and the figure whole wherever it is not small', () => {
    for (const ratio of RATIOS) {
      for (const width of [57, 94, 118, 186, 205, 252, 336]) {
        const box = portrait(width);
        const place = evenPlace(ratio, box);
        if (!place) continue;
        const what = `${width} px at ${ratio}`;
        assert.ok(place.height + place.bottom <= box.height + 1e-6, `${what}: past the top`);
        assert.ok(Math.abs(place.left + place.width / 2 - box.width / 2) <= 0.5 + 1e-6, `${what}: in the middle`);
        if (place.pixels <= 2) continue;
        const pixel = place.pixels / ratio;
        assert.ok(FIGURE.feet * pixel <= box.height + 1e-6 && 2 * FIGURE.half * pixel <= box.width + 1e-6, `${what}: cut`);
      }
    }
  });

  test('fills most of the box on every phone: on the character’s sheet, another player’s card and in the shop', () => {
    for (const ratio of PHONES) for (const width of [118, 186, 205, 208]) assert.ok(evenPlace(ratio, portrait(width)).height > 0.7 * portrait(width).height, `${width} px at ${ratio}`);
  });

  test('in a box with room for nearly two of the screen’s pixels it takes two and its feet stay outside, and with no room for one it is not even', () => {
    // The window of a frame round the character’s sheet on a computer.
    const window = { width: 141, height: 214 };
    const place = evenPlace(1, window);
    assert.equal(place.pixels, 2);
    near(place.height + place.bottom, window.height, 'from the top');
    assert.ok(place.left < 0);
    assert.equal(evenPlace(1, portrait(94)).pixels, 1);
    assert.equal(evenPlace(1, portrait(60)), null);
    assert.equal(evenPlace(2.8125, portrait(20)), null);
  });

  test('leaves room for the background round a figure that takes a part of its portrait: about so much of it, in whole pixels or on a plain screen in halves, and at least one', () => {
    for (const ratio of RATIOS) {
      for (const width of [94, 118, 186, 206, 252, 336]) {
        const [box, what] = [portrait(width), `${width} px at ${ratio}`];
        const [whole, less] = [evenPlace(ratio, box), evenPlace(ratio, box, { part: 0.7 })];
        assert.equal(less === null, whole === null, what);
        if (!less) continue;
        assert.ok(less.pixels <= whole.pixels && less.pixels >= 1, what);
        const wanted = (box.height * ratio * 0.7) / FIGURE.feet;
        const step = ratio < 2 ? 0.5 : 1;
        assert.equal(less.pixels, Math.max(1, Math.round(wanted / step) * step), what);
        // One that lives keeps to whole ones on every screen.
        assert.ok(Number.isInteger(evenPlace(ratio, box, { part: 0.7, whole: true }).pixels), what);
      }
    }
    // The character's sheet on a phone of 2.8125 of the screen's pixels to one of the page's:
    // whole, as cosmetics.js has it (FIGURE_PART), and as it was in 0.8.113.
    assert.deepEqual([undefined, 0.8, 0.66].map((part) => evenPlace(2.8125, portrait(206), { part }).pixels), [6, 5, 4]);
    // On a plain computer's screen: in the window of a frame, where whole pixels go from less
    // than half of it to nearly all, and with no frame.
    const [framed, bare] = [{ width: 184.8, height: 263.7 }, { width: 252, height: 336.7 }];
    assert.deepEqual([framed, bare].map((box) => evenPlace(1, box, { part: 0.74 }).pixels), [1.5, 2]);
    assert.equal(evenPlace(1, framed, { part: 0.74, whole: true }).pixels, 2);
  });

  test('on the shop’s card is as near two of the page’s pixels to each of its own as the screen has it, in a box as high as it needs', () => {
    const wide = { width: 322, height: 1 };
    assert.deepEqual([1, 1.25, 1.5, 2, 2.8125, 3, 3.75].map((ratio) => evenPlace(ratio, wide, { wanted: 2 }).pixels), [2, 3, 3, 4, 6, 6, 8]);
    for (const ratio of RATIOS) {
      const { width, bottom } = evenPlace(ratio, wide, { wanted: 2 });
      assert.ok(width >= 170 && width <= 231, `${width} px at ${ratio}`);
      assert.equal(bottom, 0);
      // The narrowest phone has room for it too.
      assert.ok(evenPlace(ratio, { width: 256, height: 1 }, { wanted: 2 }).width >= 170);
    }
  });

  test('knows the pictures: nothing of them under the feet, and little past its sides', () => {
    for (const { look } of items.filter((item) => item.living)) {
      for (const appearance of ['female', 'male']) {
        const alpha = alphaOf(`art/portraits/${look}-${appearance}.png`);
        assert.deepEqual([alpha[0].length, alpha.length], [FIGURE.width, FIGURE.height]);
        const drawn = alpha.flatMap((row, y) => row.flatMap((value, x) => (value ? [{ x, y }] : [])));
        assert.equal(drawn.filter(({ y }) => y >= FIGURE.feet).length, 0, `${look} ${appearance}`);
        const past = drawn.filter(({ x }) => Math.abs(x + 0.5 - FIGURE.width / 2) > FIGURE.half).length;
        assert.ok(past < 0.025 * drawn.length, `${look} ${appearance}: ${past} of ${drawn.length}`);
      }
    }
  });
});

test('a bust given enlarged lies on a sheet whole in the page’s pixels, a little larger than itself', () => {
  assert.deepEqual([wholeSide(288, 2.8125), wholeSide(384, 2.8125), wholeSide(192, 1.5), wholeSide(288, 2.625)], [315, 405, 192, 294]);
  for (const ratio of RATIOS) {
    for (const side of [96, 128].map((own) => own * Math.max(1, Math.round(ratio)))) {
      const whole = wholeSide(side, ratio);
      assert.ok(whole >= side && whole < side + 50, `${side} at ${ratio}`);
      assert.ok(Math.abs(whole / ratio - Math.round(whole / ratio)) < 0.002, `${side} at ${ratio}`);
    }
  }
  // The game set a little larger on such a phone (zoom.js): as near as it gets.
  const [ratio, side] = [2.8125 * 1.05, 288];
  const whole = wholeSide(side, ratio);
  assert.ok(whole > side && whole < side + 64 && Math.abs(whole / ratio - Math.round(whole / ratio)) < 0.03);
});

describe('on the page', () => {
  const page = narratorPage();
  const saved = { ResizeObserver: globalThis.ResizeObserver, HTMLImageElement: globalThis.HTMLImageElement };
  const watched = new Map();
  let client;
  before(async () => {
    await page.ready;
    globalThis.HTMLImageElement = class {};
    globalThis.ResizeObserver = class {
      constructor(tell) {
        this.tell = tell;
      }
      observe(node) {
        watched.set(node, () => this.tell([{ target: node }]));
      }
      unobserve(node) {
        watched.delete(node);
      }
    };
    client = { ...(await import('../src/client/epic-size.js')), ...(await import('../src/client/figure-size.js')) };
  });
  beforeEach(() => watched.clear());
  after(() => {
    for (const [name, one] of Object.entries(saved)) one === undefined ? delete globalThis[name] : (globalThis[name] = one);
    if (globalThis.window) delete globalThis.window.devicePixelRatio;
  });

  /** A portrait of this size on a screen of this ratio, with a pet over its frame. */
  function put(width, ratio) {
    const { document } = globalThis;
    const [figure, art, over] = ['img', 'div', 'div'].map((name) => document.createElement(name));
    art.append(figure);
    document.body.replaceChildren(art, over);
    const box = { ...portrait(width) };
    art.getBoundingClientRect = () => box;
    Object.defineProperty(art, 'offsetWidth', { get: () => Math.round(box.width) });
    globalThis.window.devicePixelRatio = ratio;
    client.evenFigure(figure, [art, over]);
    return { figure, art, over, box, tell: () => watched.get(art)() };
  }
  const sizes = (layer) => ['width', 'height', 'left', 'bottom'].map((side) => layer.style.getPropertyValue(`--even-${side}`));

  test('the figure’s box and the pet’s get the same size and place, and another one when the box changes', () => {
    const { figure, art, over, box, tell } = put(205.2, 2.8125);
    tell();
    assert.equal(figure.dataset.sharp, 'even');
    assert.ok(art.classList.contains('portrait-art--even') && over.classList.contains('portrait-art--even'));
    near(Number.parseFloat(sizes(art)[0]), 204.8, 'width');
    assert.deepEqual(sizes(over), sizes(art));
    Object.assign(box, portrait(118));
    tell();
    near(Number.parseFloat(sizes(over)[0]), 102.4, 'width');
  });

  test('in a box too small for that it is left to be drawn as any other', () => {
    const { figure, art, tell } = put(60, 1);
    tell();
    assert.equal(figure.dataset.sharp, undefined);
    assert.ok(!art.classList.contains('portrait-art--even'));
    assert.ok(sizes(art).every((size) => !size));
  });

  test('a frame of the walk on a trail’s preview is as large as whole pixels let it', () => {
    const element = globalThis.document.createElement('span');
    globalThis.document.body.replaceChildren(element);
    const wide = (ratio) => {
      globalThis.window.devicePixelRatio = ratio;
      client.evenFrame(element, { size: 128, frames: 8 }, 96);
      watched.get(element)();
      return (Number.parseFloat(element.style.width) * ratio) / 128;
    };
    assert.deepEqual([1, 1.25, 1.5, 2, 2.8125, 3, 3.75].map((ratio) => Math.round(wide(ratio) * 1e6) / 1e6), [1, 1, 1, 2, 2, 2, 3]);
  });
});
