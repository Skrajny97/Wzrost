// The size of the game on the screen (zoom.js). A phone's browser follows the
// viewport tag and gets nothing but the tag, as ever. One that passes over it,
// as a tablet's that shows pages as a computer does, has the page scale itself
// (own-zoom.js): its stylesheet, and all that the browser tells the game's
// scripts or takes from them, goes by the game's own pixels then, whichever of
// the browsers' ways this one has. The window here is a stand-in that does
// under CSS `zoom` what Chrome 159 does and what it did before its version 128,
// both measured, and what Safari does by all accounts: there was none to measure.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, mock, test } from 'node:test';

const NORMAL = 'width=device-width, initial-scale=1, viewport-fit=cover';
const near = (one, other, what) => assert.ok(Math.abs(one - other) < 0.01, `${what}: ${one}, not ${other}`);

// What the browser keeps for the game between its openings.
const kept = new Map();
let copies = 0;
beforeEach(() => {
  kept.clear();
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout'] });
});

// Rules of a stylesheet as styles.css has them.
const WORDS = {
  panel: 'min-height: 100dvh;',
  sheet: 'width: min(360px, calc(100vw - 2 * var(--gutter))); margin: -90vmax 0px 0px -90vmax; background: url("/art/50vw/plate-50vw.png");',
  plain: 'width: 140px; --vh-word: 3;',
  within: 'height: clamp(28px, 9vw, 36px);',
  wide: '(min-width: 900px) and (min-height: 560px)',
  narrow: '(max-width: 599px)',
};

// A page of the game in a new window. How that window is: `width` and `height`;
// whether it `follows` the tag, or does so a moment later (`late`); whether a
// finger works it (`touch`); and what it gives under a zoom of the page, the
// boxes of the elements (`boxes`: a new Chrome's, an `older` one's, `safari`)
// and the units of the window (`units`: false for a browser that leaves them
// out of the zoom); `zooms`: false for one that has no zoom.
function openPage({ width, height, follows = true, late = false, touch = true, boxes = 'chrome', units = true, zooms = true }) {
  const screen = { width, height, touch, x: 0, y: 0 };
  const heard = [];
  const scrolls = [];
  const listeners = [];
  const pointers = [];
  const pointer = (coarse) => {
    screen.touch = coarse;
    for (const listener of pointers) listener();
  };
  // The tag the page is laid out by.
  let laid = NORMAL;
  const tag = {
    words: NORMAL,
    get content() {
      return this.words;
    },
    set content(words) {
      this.words = words;
      if (late) setTimeout(() => (laid = words), 50);
      else if (follows) laid = words;
    },
  };
  // As wide as the tag says, and at its scale never narrower than the screen.
  const wide = () => {
    const [, width = 0, scale = 1] = /width=(\d+), initial-scale=([\d.]+)/.exec(laid) ?? [];
    return Math.max(Number(width), Math.round(screen.width / Number(scale)));
  };
  const high = () => (screen.height * wide()) / screen.width;
  const zoom = () => Number(root.style.zoom || 1);

  class DOMRect {
    constructor(x, y, width, height) {
      Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
    }
  }
  // A place on the page, in the game's pixels, as this browser gives its box.
  // Safari has it in the game's pixels too, but takes the scroll off in the
  // window's.
  const boxOf = ({ left, top, width, height, fixed }) => {
    const scale = zoom();
    const [x, y] = [left * scale + (fixed ? screen.x : 0), top * scale + (fixed ? screen.y : 0)];
    if (boxes === 'chrome') return new DOMRect(x - screen.x, y - screen.y, width * scale, height * scale);
    if (boxes === 'older') return new DOMRect((x - screen.x) / scale, (y - screen.y) / scale, width, height);
    return new DOMRect(x / scale - screen.x, y / scale - screen.y, width, height);
  };
  class Element {
    constructor(place) {
      this.place = place;
      this.children = [];
      const more = new Map();
      this.style = { setProperty: (name, value) => more.set(name, value), getPropertyValue: (name) => more.get(name) ?? '' };
    }
    getBoundingClientRect() {
      return boxOf(this.place);
    }
    getClientRects() {
      return [boxOf(this.place)];
    }
    setAttribute() {}
    append(node) {
      this.children.push(node);
    }
  }
  class Range {
    constructor(place) {
      this.place = place;
    }
    getBoundingClientRect() {
      return boxOf(this.place);
    }
    getClientRects() {
      return [boxOf(this.place)];
    }
  }
  // The element own-zoom.js measures with: as wide as it is told, in the
  // game's pixels.
  class Probe extends Element {
    constructor() {
      super({ left: 0, top: 0, width: 100, height: 100, fixed: true });
    }
    get offsetWidth() {
      if (this.style.width === '100vw') return Math.round(units ? wide() : wide() / zoom());
      return this.style.width === '100%' ? Math.round(wide() / zoom()) : Number.parseFloat(this.style.width);
    }
  }
  // The page's root has the window's numbers, in the window's pixels.
  class Root extends Element {
    get clientWidth() {
      return wide();
    }
    get scrollHeight() {
      return Math.round(3000 * zoom());
    }
    get scrollTop() {
      return screen.y;
    }
    set scrollTop(value) {
      screen.y = value;
    }
  }
  class MouseEvent {
    constructor(x, y) {
      this.at = { x, y };
    }
    get clientX() {
      return this.at.x;
    }
    get clientY() {
      return this.at.y;
    }
  }
  class MediaQueryList {
    constructor(media) {
      this.media = media;
    }
    get matches() {
      if (this.media === '(pointer: coarse)') return screen.touch;
      return wide() >= Number(/\(min-width: ([\d.]+)px\)/.exec(this.media)[1]);
    }
    addEventListener(type, listener) {
      pointers.push(listener);
    }
  }
  class IntersectionObserver {
    constructor(told, options) {
      this.options = options;
    }
  }

  const root = new Root();
  const rule = (cssText) => ({ style: { cssText } });
  const rules = { panel: rule(WORDS.panel), sheet: rule(WORDS.sheet), plain: rule(WORDS.plain), within: rule(WORDS.within) };
  rules.wide = { media: { mediaText: WORDS.wide }, cssRules: [rules.within] };
  rules.narrow = { media: { mediaText: WORDS.narrow }, cssRules: [] };
  const window = {
    IntersectionObserver,
    matchMedia: (media) => new MediaQueryList(media),
    addEventListener: (type, listener) => type === 'resize' && listeners.push(listener),
    dispatchEvent: (event) => {
      heard.push(event.type);
      for (const listener of listeners) listener(event);
    },
    scrollTo: (...to) => scrolls.push(to),
    scrollBy: (...to) => scrolls.push(to),
    scroll: (...to) => scrolls.push(to),
    get innerWidth() {
      return wide();
    },
    get innerHeight() {
      return high();
    },
    get scrollX() {
      return screen.x;
    },
    get scrollY() {
      return screen.y;
    },
    visualViewport: Object.create({
      get width() {
        return wide();
      },
      get scale() {
        return wide() ? screen.width / wide() : 1;
      },
    }),
  };
  const document = {
    documentElement: root,
    querySelector: (selector) => (selector.startsWith('link') ? { sheet: { cssRules: [rules.panel, rules.sheet, rules.plain, rules.wide, rules.narrow] } } : tag),
    createElement: () => new Probe(),
    // Nothing past the window's edge, else the place it was asked for.
    elementFromPoint: (x, y) => (x > wide() || y > high() ? null : { x, y }),
    elementsFromPoint: (x, y) => [{ x, y }],
  };
  const localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  const CSS = { supports: (name) => name === 'zoom' && zooms };
  for (const [name, value] of Object.entries({ window, document, localStorage, CSS, Element, Range, MouseEvent, MediaQueryList, IntersectionObserver, DOMRect })) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  return { screen, pointer, wide, root, rules, tag, window, document, heard, scrolls, Element, Range, MouseEvent };
}

// The game opened in such a window, at the size kept there.
async function started(how, size) {
  const page = openPage(how);
  if (size) kept.set('insight.zoom', String(size));
  const zoom = await import(`../src/client/zoom.js?copy=${(copies += 1)}`);
  zoom.applyZoom();
  return { ...page, ...zoom };
}
// The same page scaled by own-zoom.js alone, which measures the browser anew.
async function scaled(how, scale) {
  const page = openPage(how);
  const { scaleItself } = await import(`../src/client/own-zoom.js?copy=${(copies += 1)}`);
  scaleItself(scale);
  return { ...page, scaleItself };
}

describe('where the browser follows the tag', () => {
  const PHONE = { width: 390, height: 844 };
  const untouched = ({ wide, root, rules, window, heard }) => {
    assert.equal(root.style.zoom, undefined);
    assert.equal(root.children.length, 0);
    assert.equal(rules.panel.style.cssText, WORDS.panel);
    assert.equal(rules.wide.media.mediaText, WORDS.wide);
    assert.equal(window.innerWidth, wide());
    assert.deepEqual(heard, []);
    assert.equal(kept.has('insight.zoom-own'), false);
  };

  test('the tag lays the page out wider or narrower, a step at a time, and nothing else is done', async () => {
    const page = await started(PHONE, 80);
    const { tag, stepZoom, zoomLevel } = page;
    assert.equal(tag.content, 'width=488, initial-scale=0.8, viewport-fit=cover');
    stepZoom(-1);
    assert.equal(tag.content, 'width=520, initial-scale=0.75, viewport-fit=cover');
    stepZoom(-1);
    assert.equal(zoomLevel(), 75);
    for (let step = 0; step < 12; step += 1) stepZoom(1);
    assert.equal(zoomLevel(), 125);
    assert.equal(tag.content, 'width=312, initial-scale=1.25, viewport-fit=cover');
    assert.equal(kept.get('insight.zoom'), '125');
    mock.timers.tick(1000);
    untouched(page);
    for (let step = 0; step < 5; step += 1) stepZoom(-1);
    assert.equal(tag.content, NORMAL);
  });

  test('a turned phone gets the tag of its other width', async () => {
    const page = await started(PHONE, 75);
    Object.assign(page.screen, { width: 844, height: 390 });
    page.window.dispatchEvent({ type: 'resize' });
    assert.equal(page.tag.content, 'width=1125, initial-scale=0.75, viewport-fit=cover');
    page.heard.length = 0;
    untouched(page);
  });

  test('a browser that lays the page out a moment later is waited for', async () => {
    const page = await started({ ...PHONE, late: true }, 125);
    mock.timers.tick(1000);
    assert.equal(page.tag.content, 'width=312, initial-scale=1.25, viewport-fit=cover');
    untouched(page);
  });

  test('a page that has no size yet as it starts is not taken for one the tag does nothing to', async () => {
    const page = await started({ width: 0, height: 0 }, 75);
    mock.timers.tick(1000);
    Object.assign(page.screen, PHONE);
    page.window.dispatchEvent({ type: 'resize' });
    mock.timers.tick(1000);
    assert.equal(page.tag.content, 'width=520, initial-scale=0.75, viewport-fit=cover');
    page.heard.length = 0;
    untouched(page);
  });

  test('one that passed over the tag before and follows it now has only the tag again', async () => {
    kept.set('insight.zoom-own', '1');
    untouched(await started(PHONE, 90));
  });

  test('a screen narrower than the game is laid out for has the narrowest page, drawn smaller', async () => {
    // A 360 px phone with its letters set to 150%, at the game's usual size.
    const page = await started({ width: 240, height: 520 });
    assert.equal(page.tag.content, 'width=276, initial-scale=0.8696, viewport-fit=cover');
    assert.deepEqual([page.zoomLevel(), page.zoomMost()], [100, 100]);
    near(page.zoomDrawn(), (100 * 240) / page.NARROWEST, 'what the pictures count with');
    // On its side it has the room, and turned back it has not.
    for (const [screen, tag] of [
      [{ width: 520, height: 240 }, NORMAL],
      [{ width: 240, height: 520 }, 'width=276, initial-scale=0.8696, viewport-fit=cover'],
    ]) {
      Object.assign(page.screen, screen);
      page.window.dispatchEvent({ type: 'resize' });
      assert.equal(page.tag.content, tag);
    }
    // One just wide enough is left alone.
    const enough = await started({ width: 277, height: 600 });
    assert.equal(enough.tag.content, NORMAL);
    assert.equal(enough.zoomDrawn(), 100);
  });

  test('the settings go no closer than the narrowest page allows', async () => {
    // Kept at 125% from a wider phone.
    const page = await started({ width: 320, height: 568 }, 125);
    assert.equal(page.tag.content, 'width=278, initial-scale=1.15, viewport-fit=cover');
    assert.deepEqual([page.zoomLevel(), page.zoomMost(), page.zoomDrawn()], [115, 115, 115]);
    page.stepZoom(1);
    assert.equal(page.zoomLevel(), 115);
    page.stepZoom(-1);
    assert.equal(page.tag.content, 'width=291, initial-scale=1.1, viewport-fit=cover');
    assert.equal(kept.get('insight.zoom'), '110');
  });
});

describe('where the browser passes over the tag', () => {
  const TABLET = { width: 1180, height: 820, follows: false };

  test('the page scales itself after a moment, and at once the next time it opens', async () => {
    const first = await started(TABLET, 75);
    assert.equal(first.root.style.zoom, undefined);
    mock.timers.tick(300);
    assert.equal(first.root.style.zoom, '0.75');
    // (The tag as at 100%: a browser that heeded it later would scale the page twice.)
    assert.equal(first.tag.content, NORMAL);
    assert.deepEqual(first.heard, ['resize']);

    const next = await started(TABLET, 125);
    assert.equal(next.root.style.zoom, '1.25');
    next.stepZoom(-1);
    assert.equal(next.root.style.zoom, '1.2');
    for (let step = 0; step < 4; step += 1) next.stepZoom(-1);
    assert.equal(next.root.style.zoom, '');
  });

  test('with a mouse it is a computer, whose browser has its own zoom: a size kept there scales nothing', async () => {
    const { root, zoomLevel, pointer } = await started({ ...TABLET, touch: false }, 125);
    mock.timers.tick(300);
    assert.equal(root.style.zoom || '', '');
    assert.equal(zoomLevel(), 100);
    // The keyboard with its touchpad taken off, and put to it again.
    pointer(true);
    assert.deepEqual([root.style.zoom, zoomLevel()], ['1.25', 125]);
    pointer(false);
    assert.deepEqual([root.style.zoom, zoomLevel()], ['', 100]);
  });

  test('its stylesheet has the window’s units and the sizes @media asks for in the game’s pixels', async () => {
    const { rules, root, window, scaleItself } = await scaled(TABLET, 0.75);
    assert.equal(rules.panel.style.cssText, 'min-height: calc(100dvh / var(--own-zoom));');
    assert.equal(rules.sheet.style.cssText, 'width: min(360px, calc(calc(100vw / var(--own-zoom)) - 2 * var(--gutter))); margin: calc(-90vmax / var(--own-zoom)) 0px 0px calc(-90vmax / var(--own-zoom)); background: url("/art/50vw/plate-50vw.png");');
    assert.equal(rules.within.style.cssText, 'height: clamp(28px, calc(9vw / var(--own-zoom)), 36px);');
    assert.equal(rules.plain.style.cssText, WORDS.plain);
    assert.equal(root.style.getPropertyValue('--own-zoom'), '0.75');
    // 900 of the game's pixels are 675 of the window's.
    assert.equal(rules.wide.media.mediaText, '(min-width: 675px) and (min-height: 420px)');
    near(Number(/[\d.]+/.exec(rules.narrow.media.mediaText)[0]), 599.99 * 0.75, 'at most 599, and a part of the next');
    // The same for the scripts: the window's 1180 are the game's 1573.
    assert.equal(window.matchMedia('(min-width: 1500px)').matches, true);
    assert.equal(window.matchMedia('(min-width: 1600px)').matches, false);
    assert.equal(window.matchMedia('(pointer: coarse)').matches, true);
    assert.equal(new window.IntersectionObserver(() => {}, { rootMargin: '-100px 0px -40px 0px' }).options.rootMargin, '-75px 0px -30px 0px');
    // Whatever the size, from the rules as they were written.
    scaleItself(1.25);
    assert.equal(rules.wide.media.mediaText, '(min-width: 1125px) and (min-height: 700px)');
    scaleItself(1);
    assert.deepEqual([rules.wide.media.mediaText, rules.narrow.media.mediaText, root.style.getPropertyValue('--own-zoom')], [WORDS.wide, WORDS.narrow, '1']);
  });

  test('a browser that leaves the units of the window out of the zoom has them as they are', async () => {
    const { root, scaleItself } = await scaled({ ...TABLET, units: false }, 0.75);
    assert.equal(root.style.getPropertyValue('--own-zoom'), '1');
    scaleItself(1.1);
    assert.equal(root.style.getPropertyValue('--own-zoom'), '1');
  });

  for (const [boxes, name] of Object.entries({ chrome: 'Chrome', older: 'a Chrome before 128', safari: 'Safari' })) {
    test(`all that ${name} tells the scripts is in the game’s pixels, and so is what they ask of it`, async () => {
      for (const first of [0.75, 1.05, 1.25]) {
        const { screen, root, window, document, scrolls, Element, Range, MouseEvent, scaleItself } = await scaled({ ...TABLET, boxes }, first);
        for (const scale of [first, 0.95, 1.2, 1]) {
          screen.y = 0;
          scaleItself(scale);
          const what = `${name}, first at ${first}, now at ${scale}`;
          assert.equal(window.innerWidth, Math.floor(1180 / scale + 1e-6), what);
          assert.equal(window.innerHeight, Math.floor(820 / scale + 1e-6), what);
          assert.equal(root.clientWidth, Math.floor(1180 / scale + 1e-6), what);
          near(root.scrollHeight, 3000, what);
          near(window.visualViewport.width, 1180 / scale, what);

          // The page scrolled by 300 of the game's pixels.
          screen.y = 300 * scale;
          near(window.scrollY, 300, what);
          near(root.scrollTop, 300, what);
          const place = { left: 200, top: 700, width: 100, height: 40 };
          for (const one of [new Element(place), new Range(place)]) {
            for (const box of [one.getBoundingClientRect(), one.getClientRects()[0]]) {
              for (const [side, value] of Object.entries({ left: 200, top: 400, right: 300, bottom: 440, width: 100, height: 40 })) near(box[side], value, `${what}, ${side}`);
            }
          }
          near(new Element({ left: 0, top: 600, width: 50, height: 50, fixed: true }).getBoundingClientRect().top, 600, `${what}, a bar that stays in its place`);

          // A finger on the middle of that place, and what lies under it.
          const finger = new MouseEvent(250 * scale, 420 * scale);
          near(finger.clientX, 250, what);
          near(finger.clientY, 420, what);
          near(document.elementFromPoint(finger.clientX, finger.clientY).x, 250 * scale, what);
          near(document.elementsFromPoint(finger.clientX, finger.clientY)[0].y, 420 * scale, what);

          scrolls.length = 0;
          window.scrollTo(0, 500);
          window.scrollBy({ top: 60, behavior: 'smooth' });
          root.scrollTo({ top: 100 });
          near(scrolls[0][1], 500 * scale, what);
          near(scrolls[1][0].top, 60 * scale, what);
          assert.deepEqual([scrolls[1][0].behavior, 'left' in scrolls[1][0]], ['smooth', false]);
          near(scrolls[2][0].top, 100 * scale, what);
          root.scrollTop = 200;
          near(screen.y, 200 * scale, what);
        }
        // One element is kept on the page to measure with.
        assert.equal(root.children.length, 1);
      }
    });
  }

  test('a browser that has no zoom is left as it was', async () => {
    const { root, rules, window, heard } = await scaled({ ...TABLET, zooms: false }, 1.25);
    assert.equal(root.style.zoom, undefined);
    assert.equal(root.children.length, 0);
    assert.equal(rules.panel.style.cssText, WORDS.panel);
    assert.equal(window.innerWidth, 1180);
    assert.deepEqual(heard, []);
  });

  test('what the player looks at stays where it was', async () => {
    const { screen, scrolls, scaleItself } = await scaled(TABLET, 0.8);
    screen.y = 400;
    scaleItself(1.2);
    near(scrolls.at(-1)[1], (400 / 0.8) * 1.2, 'the page');
  });
});

// Other names for the same numbers go by the window's pixels, which shows
// neither on a phone nor on a computer: only on such a tablet, at another size.
test('the game’s scripts ask the browser for nothing that own-zoom.js leaves in the window’s pixels', () => {
  const others = /\.(?:touches|changedTouches|targetTouches|offsetX|offsetY|layerX|layerY|movementX|movementY|screenX|screenY|outerWidth|outerHeight|getScreenCTM|getBoxQuads|caretPositionFromPoint|caretRangeFromPoint)\b/;
  const folder = new URL('../src/client/', import.meta.url);
  const scripts = readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.js') && !/^(?:ios|joined)\//.test(name));
  assert.ok(scripts.length > 200);
  assert.deepEqual(scripts.filter((name) => others.test(readFileSync(new URL(name, folder), 'utf8'))), []);
});
