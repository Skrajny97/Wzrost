// The size of the game on the screen: from 75 to 125% in steps of 5, with
// "−" and "+" in the settings, kept in this browser. The page is laid out
// for a wider or a narrower screen and the phone scales it to fit (the
// viewport tag), so the whole game, its dialogs and the narrator's camera
// keep counting in CSS pixels. A browser that shows its pages as a computer
// does passes over the tag, as Chrome on a large tablet until its menu's
// "Desktop site" is unticked: a player's 11-inch one changed the number and
// nothing else (26.12.2026). There the page scales itself (own-zoom.js). A
// computer's browser has its own zoom, so the settings offer this only on a
// touch screen.

import { scaleItself } from './own-zoom.js';

const ZOOM_KEY = 'insight.zoom';
// Kept once this browser was seen to pass over the tag.
const OWN_KEY = 'insight.zoom-own';
export const ZOOM_STEP = 5;
export const ZOOM_MIN = 75;
export const ZOOM_MAX = 125;
const NORMAL = 'width=device-width, initial-scale=1, viewport-fit=cover';
// How long a browser has to lay the page out as the tag says (ms).
const LATE = 300;
// The narrowest page the game is laid out for (CSS pixels): a 360 px phone's
// with its letters set to 130%, for which Chrome on Android gives the page as
// much less room as the letters are larger. Larger letters, a smaller phone or
// a "Widok" above 100% on top of them left the game 240 px and less, where its
// bars and tiles do not fit (27.12.2026). There the page is laid out this wide
// and drawn smaller, still larger than on a phone with nothing set.
export const NARROWEST = 276;

let zoom = readZoom();
let screenWidth = 0; // the width of the screen the tag was set for
let drawn = 100; // the size the tag has the page drawn at
let own = null; // whether the page scales itself; not known before the first size other than 100%

function readZoom() {
  try {
    const stored = Number(localStorage.getItem(ZOOM_KEY) ?? 100);
    return stored >= ZOOM_MIN && stored <= ZOOM_MAX && stored % ZOOM_STEP === 0 ? stored : 100;
  } catch {
    return 100;
  }
}

export const zoomOffered = () => window.matchMedia('(pointer: coarse)').matches;
// The size the player has the game at, in the settings' steps: as much of the
// chosen one as the screen has room for.
export function zoomLevel() {
  if (own) return zoomOffered() ? zoom : 100;
  return Math.min(zoom, zoomMost());
}
// The closest the settings go on this screen.
export function zoomMost() {
  if (own || screenWidth <= 0) return ZOOM_MAX;
  return Math.min(ZOOM_MAX, Math.max(100, Math.floor((screenWidth / NARROWEST) * (100 / ZOOM_STEP)) * ZOOM_STEP));
}
// The size the game is drawn at, for what counts in the screen's own pixels.
export const zoomDrawn = () => (own ? zoomLevel() : drawn);

// One step closer (+1) or farther (−1).
export function stepZoom(direction) {
  zoom = Math.min(zoomMost(), Math.max(ZOOM_MIN, zoomLevel() + direction * ZOOM_STEP));
  try {
    localStorage.setItem(ZOOM_KEY, String(zoom));
  } catch {
    // Without storage the size lasts until the page is closed.
  }
  applyZoom();
}

// The screen's width in CSS pixels at the normal size, whatever the tag
// and a pinch of the fingers did to the page.
const screenNow = () => (window.visualViewport ? window.visualViewport.width * window.visualViewport.scale : window.innerWidth);
const laidOut = () => document.documentElement.clientWidth;
const narrow = () => screenWidth > 0 && screenWidth < NARROWEST;

export function applyZoom() {
  if (own) {
    try {
      scaleItself(zoomLevel() / 100);
    } catch (error) {
      // Whatever the browser, the game has to open.
      console.error(error);
    }
    return;
  }
  const tag = document.querySelector('meta[name="viewport"]');
  if (!tag) return;
  // Whether the browser follows the tag shows by the width it gives the page
  // before and after; a page still without a size (0) shows nothing yet.
  screenWidth = screenNow();
  const asking = own === null && zoomLevel() !== 100;
  if (asking && tag.content !== NORMAL) tag.content = NORMAL;
  const before = asking ? laidOut() : 0;
  drawn = Math.min(zoomLevel(), narrow() ? (100 * screenWidth) / NARROWEST : ZOOM_MAX);
  const scale = drawn / 100;
  tag.content = scale === 1 ? NORMAL : `width=${Math.round(screenWidth / scale)}, initial-scale=${Number(scale.toFixed(4))}, viewport-fit=cover`;
  if (before > 0) watch(tag, before);
}

// A phone's browser lays the page out anew at once. Where the page is as wide as
// before, the browser has LATE ms more: one that followed the tag after all
// would scale a page that scales itself. Seen once to pass over the tag, it is
// not waited for the next time, and the page opens at its size.
function watch(tag, before) {
  const decide = () => {
    if (own !== null || zoomLevel() === 100) return;
    own = Math.abs(laidOut() - before) <= 2;
    try {
      if (own) localStorage.setItem(OWN_KEY, '1');
      else localStorage.removeItem(OWN_KEY);
    } catch {
      // Without storage it is waited for each time.
    }
    if (!own) return;
    tag.content = NORMAL;
    applyZoom();
  };
  if (Math.abs(laidOut() - before) > 2 || passedBefore()) decide();
  else setTimeout(decide, LATE);
}

function passedBefore() {
  try {
    return localStorage.getItem(OWN_KEY) !== null;
  } catch {
    return false;
  }
}

// A turned phone has another width, and the tag follows it. (The scenes ask
// for the zoom, and the tests read them without a page.)
globalThis.window?.addEventListener('resize', () => {
  if (own) return;
  const now = screenNow();
  if ((zoom !== 100 || narrow() || now < NARROWEST) && Math.abs(now - screenWidth) > 1) applyZoom();
});
// A tablet with a mouse or a keyboard put to it is a computer to the game, and
// has its browser's zoom.
globalThis.window?.matchMedia?.('(pointer: coarse)')?.addEventListener?.('change', () => own && applyZoom());
