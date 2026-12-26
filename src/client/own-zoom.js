// The size of the game where the browser passes over the viewport tag
// (zoom.js): the page scales itself, by CSS `zoom` on its root. The browser
// lays it out in the game's own pixels, as a phone does with the tag, and
// draws each of them larger or smaller. What still goes by the window's pixels
// then is put right here, so that nothing else in the game has to know of it:
//
// - in the stylesheet the units of the window (vw, dvh and the rest) and the
//   sizes @media asks for. They are written anew in the page's copy of the
//   rules: styles.css is written as ever, and a phone reads it as it stands;
// - for the scripts the window's size, how far the page is scrolled, the place
//   of a finger and, in some browsers, the boxes of the elements. They are told
//   and taken in the game's pixels.
//
// Browsers do not agree about these (Chrome changed the boxes in its version
// 128, Safari has a way of its own), so what this one does is measured, on an
// element kept on the page for it, and never told by its name.

// The side of that element, in the game's pixels.
const SIDE = 100;

let scale = 1;
let probe = null;
// What the browser itself has under the names told anew below.
let browser = null;
// The page's @media rules, each with what it asks for in styles.css.
const queries = [];
// Whether under a zoom the browser goes by the window's pixels in the units of
// the window, in the window's numbers, in the place of a finger and in the
// boxes of the elements, as the standard has it, or counts the zoom in.
let byWindow = { units: true, window: true, points: true, boxes: true };
// How many of the browser's pixels one of the game's takes there.
const takes = (kind) => (byWindow[kind] ? scale : 1);

// The game drawn `next` times as large as it is laid out, from now on. (Not in
// a browser that has no zoom, as a Firefox before 126.)
export function scaleItself(next) {
  if (!probe && (next === 1 || !CSS.supports('zoom', '0.5'))) return;
  const root = document.documentElement;
  const first = !probe;
  const scrolled = window.scrollY;
  if (first) prepare(root);
  scale = next;
  // All of it at once: laid out with a part of it, an open sheet would lose
  // its place, and the "+" would go from under the finger.
  draw(root);
  if (first) {
    byWindow = measured();
    if (!byWindow.units || !byWindow.window) draw(root);
  }
  // What the player looks at stays where it was.
  if (window.scrollY !== scrolled) window.scrollTo(window.scrollX, scrolled);
  // As a browser says that its window has another size.
  window.dispatchEvent(new Event('resize'));
}

function draw(root) {
  root.style.zoom = scale === 1 ? '' : String(scale);
  root.style.setProperty('--own-zoom', String(takes('units')));
  for (const { list, words } of queries) list.mediaText = inWindow(words);
}

function prepare(root) {
  probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  Object.assign(probe.style, { position: 'fixed', top: '0', left: '0', width: `${SIDE}px`, height: `${SIDE}px`, visibility: 'hidden', pointerEvents: 'none' });
  root.append(probe);
  browser = {
    width: found(window, 'innerWidth').get,
    box: Element.prototype.getBoundingClientRect,
    at: document.elementFromPoint,
    matches: found(MediaQueryList.prototype, 'matches').get,
  };
  // (The page has this one stylesheet. Another would be the browser's own, as
  // its translator's, and may not be read.)
  fitRules(document.querySelector('link[rel="stylesheet"]').sheet.cssRules);
  tellTheScripts(root);
}

// What this browser does under the zoom now on the page.
function measured() {
  // The width the probe has with `width`: offsetWidth is in the game's pixels
  // in every browser.
  const own = (width) => {
    probe.style.width = width;
    return probe.offsetWidth;
  };
  const wide = browser.width.call(window);
  const [vw, page] = [own('100vw'), own('100%')];
  own(`${SIDE}px`);
  // By the window's pixels, unless it lies nearer to the number of the game's.
  const windows = (value, games) => Math.abs(value - games * scale) <= Math.abs(value - games);
  // Nothing is at a point past the window's edge. One between that edge in the
  // window's pixels and in the game's tells in which the browser takes a point.
  const there = (x) => browser.at.call(document, x, 1) !== null;
  const games = there(1) && there((wide + wide / scale) / 2) === scale < 1;
  return { units: windows(vw, page), window: windows(wide, page), points: !games, boxes: windows(browser.box.call(probe).width, SIDE) };
}

// --- The stylesheet -----------------------------------------------------------

// (Not in an address, as "/art/plate-50vw.png".)
const WINDOW_UNITS = /(^|[^\w./-])(-?(?:\d+\.?\d*|\.\d+)[sdl]?v(?:w|h|min|max|i|b))(?![\w.-])/g;
const PIXELS = /(max-(?:width|height): *)?(\d+\.?\d*|\.\d+)px/g;

function fitRules(rules) {
  for (const rule of rules) {
    if (rule.media) queries.push({ list: rule.media, words: rule.media.mediaText });
    const words = rule.style?.cssText ?? '';
    const fitted = words.replace(WINDOW_UNITS, '$1calc($2 / var(--own-zoom))');
    if (fitted !== words) rule.style.cssText = fitted;
    if (rule.cssRules) fitRules(rule.cssRules);
  }
}

// Sizes of the window written in the game's pixels, in its own. (The game's
// window may have a part of a pixel over, and "at most 599" means up to 600.)
const inWindow = (words) => (takes('window') === 1 ? words : words.replace(PIXELS, (all, most, size) => `${most ?? ''}${(Number(size) + (most ? 0.99 : 0)) * scale}px`));

// --- The scripts --------------------------------------------------------------

// `name` as `object` has it: its own, or of what it is made after.
function found(object, name) {
  for (let one = object; one; one = Object.getPrototypeOf(one)) {
    const property = Object.getOwnPropertyDescriptor(one, name);
    if (property) return property;
  }
  return null;
}

function tellTheScripts(root) {
  // `names` of `object` read in the game's pixels, and set in them.
  const tell = (object, names, kind, turn = (value) => value) => {
    for (const name of names) {
      const { get, set, enumerable } = found(object, name) ?? {};
      if (!get) continue;
      Object.defineProperty(object, name, {
        configurable: true,
        enumerable,
        get() {
          return turn(get.call(this ?? object) / takes(kind));
        },
        set: set && function to(value) {
          set.call(this ?? object, value * takes(kind));
        },
      });
    }
  };
  // A size is a whole number, as a browser has it, and never past the window.
  const whole = (value) => Math.floor(value + 1e-6);
  tell(window, ['innerWidth', 'innerHeight'], 'window', whole);
  tell(root, ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight'], 'window', whole);
  tell(window, ['scrollX', 'scrollY', 'pageXOffset', 'pageYOffset'], 'window');
  tell(root, ['scrollLeft', 'scrollTop'], 'window');
  if (window.visualViewport) tell(window.visualViewport, ['width', 'height', 'offsetLeft', 'offsetTop', 'pageLeft', 'pageTop'], 'window');
  tell(MouseEvent.prototype, ['clientX', 'clientY', 'x', 'y', 'pageX', 'pageY'], 'points');

  // scrollTo(x, y) and scrollTo({ left, top, behavior }), of the window and of
  // the root, which scrolls the same.
  const way = (value) => (typeof value === 'number' ? value * takes('window') : value);
  const ways = (to) => (to instanceof Object ? Object.fromEntries(Object.entries(to).map(([key, value]) => [key, way(value)])) : way(to));
  for (const name of ['scrollTo', 'scrollBy', 'scroll']) {
    const scroll = window[name];
    window[name] = (...to) => scroll.apply(window, to.map(ways));
    root[name] = window[name];
  }

  for (const name of ['elementFromPoint', 'elementsFromPoint']) {
    const at = document[name];
    document[name] = (x, y) => at.call(document, x * takes('points'), y * takes('points'));
  }

  // A box is told from the window's corner, as the probe there has it: Safari
  // takes the page's scroll off in the window's pixels, so once the page is
  // scrolled its corner is elsewhere.
  const boxed = (box, corner, by = takes('boxes')) => new DOMRect((box.x - corner.x) / by, (box.y - corner.y) / by, box.width / by, box.height / by);
  for (const { prototype } of [Element, Range]) {
    const { getBoundingClientRect, getClientRects } = prototype;
    prototype.getBoundingClientRect = function box() {
      return boxed(getBoundingClientRect.call(this), browser.box.call(probe));
    };
    prototype.getClientRects = function boxes() {
      const corner = browser.box.call(probe);
      return Array.from(getClientRects.call(this), (box) => boxed(box, corner));
    };
  }

  // What a script asks of the window's width (layout-mode.js, side.js), and how
  // far from its edges a thing comes into sight (guild-fx.js).
  Object.defineProperty(MediaQueryList.prototype, 'matches', {
    configurable: true,
    enumerable: true,
    get() {
      const words = inWindow(this.media);
      return browser.matches.call(words === this.media ? this : window.matchMedia(words));
    },
  });
  window.IntersectionObserver = class extends IntersectionObserver {
    constructor(told, { rootMargin = '0px', ...options } = {}) {
      super(told, { ...options, rootMargin: inWindow(rootMargin) });
    }
  };
}
