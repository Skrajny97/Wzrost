// @ts-check
// How smoothly the game runs on this phone, for two things only: to propose
// the economical animations once where the phone clearly does not keep up
// (saving-offer.js, 3066 B), and for the line about it that goes with "Zgłoś
// błąd" when the player sends one (app.js, 3069 A). It stays on this page:
// nothing is kept or sent by itself.
//
// Every ten seconds of play it counts the frames of one second, so that the
// counting itself, which has the browser draw at its full pace, costs
// little; and four times a second it looks whether a timer came late, which
// tells of a pause. The first moments after the game opens or comes back
// from the background are left out, as the loading is no play, and so is
// the first look after a change of screen.

/**
 * @typedef {{ at: number, fps: number, screen: string }} Look
 * @typedef {{ at: number, ms: number }} Pause
 * @typedef {{ usual: number, slowest: Look, pauses: number, longest: number, looks: number } | null} Smoothness
 */

const EVERY = 10000;
const LOOK = 1000;
const BEGINNING = 20000;
const SETTLE = 3000;
// What is told covers the last minutes.
const LAST = 5 * 60000;
const BEAT = 250;
// A pause counts from half a second on; one of ten seconds or more is the
// phone asleep, not a slow game.
const PAUSE = 500;
const ASLEEP = 10000;
// The phone does not keep up: under this many frames a second in most looks
// of two minutes of play. Below the 30 a phone saving its battery limits
// every page to, which is no fault of the game.
const SLOW = 24;
const WINDOW = 12;
const SLOW_LOOKS = 9;

/** @type {Look[]} */
let looks = [];
/** @type {Pause[]} */
let pauses = [];
let quietUntil = 0;
let watching = false;

/** @param {number[]} list */
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/**
 * Whether these looks tell of a phone that does not keep up.
 * @param {Look[]} all
 * @param {number} now
 */
export function strugglesIn(all, now) {
  const recent = all.filter(({ at }) => at > now - LAST).slice(-WINDOW);
  return recent.length === WINDOW && recent.filter(({ fps }) => fps < SLOW).length >= SLOW_LOOKS;
}
export const struggles = (now = performance.now()) => strugglesIn(looks, now);

/**
 * The last minutes in numbers, or null before the first look.
 * @param {Look[]} all
 * @param {Pause[]} stops
 * @param {number} now
 * @returns {Smoothness}
 */
export function smoothnessOf(all, stops, now) {
  const recent = all.filter(({ at }) => at > now - LAST);
  if (recent.length === 0) return null;
  const late = stops.filter(({ at }) => at > now - LAST);
  return {
    usual: Math.round(middle(recent.map(({ fps }) => fps))),
    slowest: recent.reduce((slow, look) => (look.fps < slow.fps ? look : slow)),
    pauses: late.length,
    longest: Math.max(0, ...late.map(({ ms }) => ms)),
    looks: recent.length,
  };
}
export const smoothness = (now = performance.now()) => smoothnessOf(looks, pauses, now);

// The first part of the page's address ("walka"), which names the screen.
const screenNow = () => location.hash.replace(/^#\//, '').split('/')[0] || 'walka';

function look() {
  const started = performance.now();
  if (document.hidden || started < quietUntil) return;
  let first = 0;
  let frames = 0;
  /** @param {number} time */
  const step = (time) => {
    if (!first) first = time;
    else frames += 1;
    if (time - first < LOOK) {
      requestAnimationFrame(step);
      return;
    }
    // Not the look a change of screen or the background came into.
    if (quietUntil > started) return;
    looks.push({ at: performance.now(), fps: (frames * 1000) / (time - first), screen: screenNow() });
    looks = looks.slice(-60);
  };
  requestAnimationFrame(step);
}

// Starts with the game on the screen (app.js), once.
export function watchSmoothness() {
  if (watching) return;
  watching = true;
  /** @param {number} ms */
  const quiet = (ms) => {
    quietUntil = Math.max(quietUntil, performance.now() + ms);
  };
  quiet(BEGINNING);
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const gap = now - last;
    last = now;
    if (document.hidden || now < quietUntil) return;
    // The page stopped somewhere between this beat and the one before: half
    // a beat less than the gap, give or take as much.
    const ms = gap - BEAT / 2;
    if (ms >= PAUSE && ms < ASLEEP) pauses = [...pauses, { at: now, ms }].slice(-100);
  }, BEAT);
  setInterval(look, EVERY);
  document.addEventListener('visibilitychange', () => quiet(BEGINNING));
  window.addEventListener('hashchange', () => quiet(SETTLE));
}

/**
 * The phone and the browser, as far as the page's own words about them go.
 * @param {string} agent
 * @param {number} [touches]
 */
export function deviceWords(agent, touches = 0) {
  const version = (/** @type {RegExp} */ pattern) => pattern.exec(agent)?.[1]?.replaceAll('_', '.').replace(/(\.0)+$/, '') ?? '';
  const named = (/** @type {string} */ name, /** @type {string} */ number) => (number ? `${name} ${number}` : name);
  const phone = /iPhone|iPod/.test(agent)
    ? named('iPhone, iOS', version(/OS (\d+(?:_\d+)*)/))
    : /iPad/.test(agent) || (/Macintosh/.test(agent) && touches > 1)
      ? 'iPad'
      : /Android/.test(agent)
        ? named('Android', version(/Android (\d+(?:\.\d+)*)/))
        : /Windows/.test(agent)
          ? 'Windows'
          : /Macintosh/.test(agent)
            ? 'Mac'
            : /Linux|CrOS/.test(agent)
              ? 'Linux'
              : '';
  const browsers = /** @type {[string, RegExp][]} */ ([
    ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Edge', /Edg(?:A|iOS)?\/(\d+)/],
    ['Opera', /OPR\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', /Version\/(\d+(?:\.\d+)?).*Safari/],
  ]);
  const browser = browsers.find(([, pattern]) => pattern.test(agent));
  return [phone, browser && named(browser[0], version(browser[1]))].filter(Boolean).join(', ');
}
