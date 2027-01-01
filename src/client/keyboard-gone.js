// Safari on an iPhone at times goes on as if the phone's keyboard were still up after it
// has gone (a player's iPhone, 1.01.2027: the bar at the bottom and the tabs on the edges hung
// in the middle of the screen). The page is then seen through a window as much shorter as the
// keyboard is high, and whatever is fixed to the screen stands by another, which that one
// slides down in: up to the keyboard's height too high, more or less as one scrolls.
//
// It is known by the browser's own numbers: nobody writes, the page is not zoomed, and still
// a good part of its height is missing (visualViewport). Then the fixed parts are moved down by
// as much as they stand too high (--drift, styles.css, .keyboard-gone), and the next tap asks
// for the keyboard anew and lets it go at once, by a field that brings none up
// (inputmode="none"), from which the phone counts the page's height again. Where the numbers
// agree, as in every other browser, nothing here does anything.

import { zoomDrawn } from './zoom.js';

// What the keyboard takes at least (CSS pixels). The bar over it alone takes 45, and
// Safari's own bars change both numbers together.
const KEYBOARD = 120;
// How long the keyboard may take to go, and the page to hear of it (ms).
const LATE = 700;
// (A field of another site's, as of a sign-in, tells only of its frame.)
const WRITES = 'iframe, textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="button"], [type="submit"], [type="checkbox"], [type="radio"], [type="range"], [type="file"])';

// How far too high the fixed parts stand: null while nothing is wrong, and while the
// fingers zoom the page over the size it is `drawn` at („Widok” in the Ustawienia).
export function driftOf({ height, offsetTop, scale }, windowHeight, writing, drawn = 1) {
  if (writing || Math.abs(scale - drawn) > 0.01 || windowHeight - height < KEYBOARD) return null;
  return Math.max(0, Math.round(offsetTop));
}

let late = null;
let drift = null;

const writing = () => Boolean(document.activeElement?.matches?.(WRITES));

function look() {
  const { visualViewport: seen, innerHeight } = window;
  const next = driftOf(seen, innerHeight, writing(), zoomDrawn() / 100);
  if (next === drift) return;
  const root = document.documentElement;
  drift = next;
  root.classList.toggle('keyboard-gone', drift !== null);
  if (drift === null) root.style.removeProperty('--drift');
  else root.style.setProperty('--drift', `${drift}px`);
}

// While it lasts, at once, as the page moves under the finger; else only once the keyboard
// has had the time to go.
function soon() {
  if (drift !== null) look();
  clearTimeout(late);
  late = setTimeout(look, LATE);
}

// The phone asked for its keyboard and let go of it, in a tap, as it heeds no other time.
function askAnew() {
  if (drift === null) return;
  const field = document.createElement('input');
  field.inputMode = 'none';
  field.setAttribute('aria-hidden', 'true');
  field.tabIndex = -1;
  // (16 px, or the phone zooms the page in on it.)
  Object.assign(field.style, { position: 'fixed', top: '0', left: '0', width: '1px', height: '1px', opacity: '0', fontSize: '16px', border: '0', padding: '0', pointerEvents: 'none' });
  // In an open window, which lets nothing outside it have the focus.
  (document.querySelector('dialog[open]') ?? document.body).append(field);
  const before = document.activeElement;
  field.focus({ preventScroll: true });
  field.blur();
  field.remove();
  if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
  soon();
}

export function watchKeyboard() {
  const seen = window.visualViewport;
  if (!seen) return;
  for (const event of ['resize', 'scroll']) seen.addEventListener(event, soon);
  for (const event of ['focusin', 'focusout']) document.addEventListener(event, soon);
  for (const event of ['pageshow', 'resize']) window.addEventListener(event, soon);
  document.addEventListener('visibilitychange', soon);
  // After what the tap itself does.
  document.addEventListener('click', () => drift !== null && !writing() && askAnew());
}
