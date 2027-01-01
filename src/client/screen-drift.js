// What is fixed to the screen kept in its place in Safari on an iPhone (a player's pictures,
// 1.01.2027: the bar at the bottom and the tabs on the edges hung in the middle of the
// screen, with the page going on under them).
//
// A browser has two windows on a page: the one it shows, and the one that fixed things
// stand by. With no keyboard and no zoom they are the same. Safari moves the second after the
// first, and at times leaves it behind: for a moment when the game itself scrolls the page (a
// new screen, the Czat's newest line; seen in Apple's simulator of iOS 18), and now and then
// for good, as after the keyboard, which it may go on counting once it has gone. All that is
// fixed then stands too high by as much as the two differ, which visualViewport tells.
//
// So where they differ for a while with nobody writing, the page is scrolled by a pixel and
// back, for the browser to count anew, and until it has, the fixed parts are moved down by the
// difference (--drift, styles.css, .drifted). Where they do not, as in every other browser,
// nothing here does anything.

import { zoomDrawn } from './zoom.js';

// What a keyboard takes of the page at least (CSS pixels). The bar over one alone takes 45,
// and iOS 26 may leave 24 missing at the bottom, where the fixed parts still stand right.
const KEYBOARD = 120;
// How long the two may differ on their own (ms): as the keyboard comes or goes (up to 800 on
// a slow phone) and as the page is scrolled, by the finger or by the game.
const LATE = 1200;
// (A field of another site's, as of a sign-in, tells only of its frame.)
const WRITES = 'iframe, textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="button"], [type="submit"], [type="checkbox"], [type="radio"], [type="range"], [type="file"])';

// How far too high the fixed parts stand: null while nothing is wrong. `seen`: the window
// shown (visualViewport); `page`: the height of the other one (innerHeight) and of the whole
// page, `writing`, and the scale the game is `drawn` at („Widok” in the Ustawienia).
export function driftOf(seen, { height, whole, writing = false, drawn = 1 }) {
  if (writing || Math.abs(seen.scale - drawn) > 0.01) return null;
  // Pulled past its end by the finger, the page comes back by itself.
  if (seen.pageTop + seen.height > whole + 1) return null;
  const missing = height - seen.height;
  // A keyboard gone that is still counted: the page goes on below what the browser tells of.
  if (missing >= KEYBOARD) return Math.max(0, Math.round(seen.offsetTop));
  const drift = Math.round(seen.offsetTop - Math.max(0, missing));
  return drift > 2 ? drift : null;
}

let late = null;
let drift = null;

const writing = () => Boolean(document.activeElement?.matches?.(WRITES));

function look() {
  const root = document.documentElement;
  const next = driftOf(window.visualViewport, { height: window.innerHeight, whole: root.scrollHeight, writing: writing(), drawn: zoomDrawn() / 100 });
  if (next === drift) return;
  const first = drift === null;
  drift = next;
  root.classList.toggle('drifted', drift !== null);
  if (drift === null) root.style.removeProperty('--drift');
  else root.style.setProperty('--drift', `${drift}px`);
  if (first) nudge();
}

// By a pixel and back, which nobody sees and the browser counts the page anew for.
function nudge() {
  const y = window.scrollY;
  window.scrollTo(window.scrollX, y >= 1 ? y - 1 : y + 1);
  requestAnimationFrame(() => window.scrollTo(window.scrollX, y));
}

// While it lasts, at once, as the page moves under the finger; else only once both have
// had the time to come together.
function soon() {
  if (drift !== null) look();
  clearTimeout(late);
  late = setTimeout(look, LATE);
}

// The phone asked for its keyboard by a field that brings none up, and let go of it: it
// counts the keyboard anew. Only in a tap, as it heeds no other time.
function askAnew() {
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

export function keepFixedInPlace() {
  const seen = window.visualViewport;
  if (!seen) return;
  for (const event of ['resize', 'scroll']) seen.addEventListener(event, soon);
  for (const event of ['focusin', 'focusout', 'visibilitychange']) document.addEventListener(event, soon);
  for (const event of ['scroll', 'pageshow', 'resize']) window.addEventListener(event, soon, { passive: true });
  // After what the tap itself does.
  document.addEventListener('click', () => {
    if (drift === null || writing()) return;
    if (window.innerHeight - seen.height >= KEYBOARD) askAnew();
    else nudge();
  });
}
