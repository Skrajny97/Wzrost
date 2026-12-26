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

let zoom = readZoom();
let screenWidth = 0; // the width of the screen the tag was set for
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
// The size the game is drawn at.
export const zoomLevel = () => (own && !zoomOffered() ? 100 : zoom);

// One step closer (+1) or farther (−1).
export function stepZoom(direction) {
  zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom + direction * ZOOM_STEP));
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
  const asking = own === null && zoom !== 100;
  if (asking && tag.content !== NORMAL) tag.content = NORMAL;
  const before = asking ? laidOut() : 0;
  screenWidth = screenNow();
  const scale = zoom / 100;
  tag.content = zoom === 100 ? NORMAL : `width=${Math.round(screenWidth / scale)}, initial-scale=${scale}, viewport-fit=cover`;
  if (before > 0) watch(tag, before);
}

// A phone's browser lays the page out anew at once. Where the page is as wide as
// before, the browser has LATE ms more: one that followed the tag after all
// would scale a page that scales itself. Seen once to pass over the tag, it is
// not waited for the next time, and the page opens at its size.
function watch(tag, before) {
  const decide = () => {
    if (own !== null || zoom === 100) return;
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
  if (!own && zoom !== 100 && Math.abs(screenNow() - screenWidth) > 1) applyZoom();
});
// A tablet with a mouse or a keyboard put to it is a computer to the game, and
// has its browser's zoom.
globalThis.window?.matchMedia?.('(pointer: coarse)')?.addEventListener?.('change', () => own && applyZoom());
