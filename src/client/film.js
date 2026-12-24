// @ts-check
// A film with a sound track that comes to its end whatever the browser does
// with it (wigilia.js). Without a tap first many browsers play it only muted,
// and one may end it as soon as it begins (iOS 27 does so with a muted
// <audio>, 23.12.2026), fail or stand still. Heard, it is then tried muted;
// muted, its still picture stays for a moment. `onEnd` always comes, once.

// How long, in seconds, a film may stand still with its data here; for data
// on their way it is the film's own length, its first picture on the screen.
const STUCK = 5;
// How long the still picture stays, in milliseconds.
const STILL = 5000;
// An end this near the film's length, in seconds, is its true end.
const NEAR = 1.5;

/**
 * @param {HTMLVideoElement} film
 * @param {{ src: string, seconds?: number, onStill: () => void, onEnd: () => void, onChange: () => void }} about
 *   `seconds`: its length, which a browser that ends it early says wrongly;
 *   `onStill`: it does not play, time for the still picture; `onChange`:
 *   whether it is heard may have changed.
 */
export function filmPlayer(film, { src, seconds = 0, onStill, onEnd, onChange }) {
  let on = false;
  // Each stop: what the film before it still says comes too late.
  let turn = 0;
  // The place last seen, and for how many seconds the film has not left it.
  let last = -1;
  let waited = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let still;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let watch;

  function stop() {
    on = false;
    turn += 1;
    clearInterval(watch);
    clearTimeout(still);
    still = undefined;
    film.pause();
  }

  function finish() {
    stop();
    onEnd();
  }

  function go() {
    const mine = turn;
    waited = 0;
    clearInterval(watch);
    watch = setInterval(look, 1000);
    film.play().catch((error) => {
      if (mine === turn && error?.name !== 'AbortError') broken();
    });
  }

  function broken() {
    if (!film.muted && !film.error) {
      // No sound without a tap first, or none at all: muted, „Włącz dźwięk”
      // to hear it.
      film.muted = true;
      onChange();
      go();
      return;
    }
    stop();
    onStill();
    still = setTimeout(finish, STILL);
  }

  const atEnd = () => film.currentTime >= seconds - NEAR;

  // Every second: whether the film goes on. Not while the page is hidden,
  // where a phone stops it. A film at its end does not always say so
  // (WebKit, now and then).
  function look() {
    if (document.hidden || film.currentTime !== last) {
      last = film.currentTime;
      waited = 0;
      return;
    }
    waited += 1;
    if (waited >= (seconds > 0 && atEnd() ? 2 : Math.max(20, seconds))) finish();
    else if (waited === STUCK && !film.paused && film.readyState >= 3) broken();
  }

  film.addEventListener('ended', () => {
    if (!on) return;
    if (atEnd()) finish();
    else broken();
  });
  film.addEventListener('error', () => on && broken());
  for (const event of ['play', 'pause']) film.addEventListener(event, onChange);

  /** From the beginning, with its sound or without. @param {boolean} loud */
  function start(loud) {
    stop();
    on = true;
    last = -1;
    film.muted = !loud;
    if (!film.src || film.error) film.src = src;
    else film.currentTime = 0;
    go();
  }

  return {
    start,
    /** Its sound, at a tap; over the still picture it begins anew. @param {boolean} loud */
    sound(loud) {
      if (loud && still !== undefined) start(true);
      else film.muted = !loud;
      onChange();
    },
    /** Back on the page after another app: a phone has stopped the film. */
    back() {
      if (on && film.paused && !film.ended) go();
    },
    stop,
  };
}
