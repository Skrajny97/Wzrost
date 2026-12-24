// @ts-check
// The clock of the Walka scene's drawn frames (scenes.js): the walkers' and
// the mounts' steps, the riders in their saddles, the pets, a trail's living
// bands. Each is a picture that stands still for a tenth of a second or
// so and then changes at once. As CSS animations with steps() they had the
// browser work out the whole page's styles sixty times a second to change a
// picture eight times; here one timer wakes when the next picture is due and
// changes only that one. What moves smoothly (the land, the path, a
// flying pet, the aura's motes) stays with CSS, by transforms, which the
// phone's graphics do alone. A mount's pictures come twenty-four a second,
// drawn on a small canvas (strip.js).
//
// The clock keeps the time of the scene's CSS animations, read from one of
// them (`anchor`: the land), so a mount's hooves keep to the path. It rests
// while the scene is off the screen or the page hidden, and with the game's
// animations off everything stands on its first picture. A portrait's pet
// (cosmetics.js) has a clock of its own, with no animation to keep to.
//
// Each time the clock wakes, the phone draws the whole page once more: the
// styles of all that moves, the paint, the hand-over to the graphics. That
// costs far more than the pictures themselves, so what else is drawn by a
// timer (the snow, snowfall.js) goes along with the clock's beats instead of
// waking the page between them (alongBeats).

import { motionOn } from './motion.js';

/**
 * Something drawn picture by picture: `at`, the moment each picture comes
 * (ms from the loop's start, the first at 0), over a loop of `period` ms,
 * started `lag` ms ahead of the scene; or, `once` (the scene's time it came
 * at), a run that ends on its last picture. `beats`: it changes only on each
 * so many of the clock's beats.
 * @typedef {{ at: number[], period: number, draw: (index: number) => void, lag?: number, once?: number, beats?: number, shown?: number }} Part
 */

// Pictures change on the beats of the scene's time, 24 to a second, so that
// those due about the same moment change together: the walk's, the trot's
// eight or twelve a second fall on them, the rest come a hair late.
const BEAT = 1000 / 24;
// The beats of the walk's pictures (eight a second), which a part of its own
// uneven time (a trail's band) keeps to as well.
export const WALK_BEATS = 3;
// A timer may wake this many ms before its beat.
const EARLY = 3;
// How often a scene hidden or standing still looks whether it may go on.
const REST = 500;
// How long the canvases of a scene scrolled off the screen are kept.
const KEPT = 2000;

/**
 * The picture `part` shows at `time` (ms of the scene), and in how many ms
 * the next one comes.
 * @param {Part} part
 * @param {number} time
 * @returns {{ index: number, next: number, over: boolean }}
 */
export function pictureAt(part, time) {
  const { at, period, lag = 0, once } = part;
  const from = time + lag - (once ?? 0);
  const over = once !== undefined && from >= period;
  if (over) return { index: at.length - 1, next: Infinity, over };
  const local = once === undefined ? ((from % period) + period) % period : Math.max(0, from);
  let index = at.length - 1;
  while (index > 0 && at[index] > local) index -= 1;
  return { index, next: (at[index + 1] ?? period) - local, over };
}

/**
 * The moments of `frames` pictures of one length, `fps` a second.
 * @param {number} frames
 * @param {number} fps
 * @returns {{ at: number[], period: number }}
 */
export const evenly = (frames, fps) => ({ at: Array.from({ length: frames }, (_, index) => (index * 1000) / fps), period: (frames * 1000) / fps });

/** @typedef {{ fill: () => void, copy?: () => boolean, empty: () => void }} Held */

/** @type {Set<(wait: number) => void>} */
const along = new Set();

/**
 * What draws itself by a timer of its own is told each time a clock has
 * changed its pictures, and in how many ms that clock wakes next: drawn then,
 * it shares the page's frame with them.
 * @param {(wait: number) => void} follow
 */
export function alongBeats(follow) {
  along.add(follow);
}

/**
 * @param {HTMLElement} stage the scene
 * @param {HTMLElement} anchor an element of it with a CSS animation at the scene's phase
 * @param {number} phase the scene's phase (ms): what the animation had behind it as it started
 */
export function sceneClock(stage, anchor, phase) {
  /** @type {Set<Part>} */
  const parts = new Set();
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let running = false;
  let ahead = 0;
  /** @type {Animation | undefined} */
  let lead;
  /** @type {Set<Held>} what holds a picture's memory only while it is seen (strip.js) */
  const held = new Set();
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let leaving;

  // The scene's time now, as its CSS animations have it; before they have
  // started, as if they did at once.
  function now() {
    lead ??= anchor.getAnimations?.()[0];
    const start = lead?.startTime;
    if (typeof start === 'number') ahead = phase - start;
    return performance.now() + ahead;
  }

  // The canvases of the mounts are let go at once in a hidden page, whose
  // timers a phone soon stops, and a moment after the scene has gone off the
  // screen, as it may be scrolled back.
  function settle() {
    const seen = running && !document.hidden;
    clearTimeout(leaving);
    if (seen) for (const one of held) one.fill();
    else if (document.hidden || !stage.isConnected) empty();
    else leaving = setTimeout(empty, KEPT);
  }

  function empty() {
    for (const one of held) one.empty();
    // Off the screen with nothing held, the page's hiding is nothing to it.
    if (!running) unlisten();
  }

  /** @param {Part} part @param {number} index */
  function show(part, index) {
    if (part.shown === index) return;
    part.shown = index;
    part.draw(index);
  }

  function tick() {
    clearTimeout(timer);
    if (!running) return;
    const still = !motionOn();
    let wait = still || document.hidden ? REST : Infinity;
    if (still) for (const part of parts) show(part, 0);
    else if (!document.hidden) {
      const time = now();
      let wake = Infinity;
      for (const part of parts) {
        const beat = BEAT * (part.beats ?? 1);
        const here = Math.floor((time + EARLY) / beat);
        const moment = here * beat + 0.01;
        const { index, next, over } = pictureAt(part, moment);
        show(part, index);
        if (over) parts.delete(part);
        // A picture due a hair after this beat (a trail's band comes at any
        // moment) waits for the next one: set for this beat again, the timer
        // woke without a pause until the next beat came.
        else wake = Math.min(wake, Math.max(here + 1, Math.ceil((moment + next) / beat - 0.001)) * beat);
      }
      wait = wake - time;
      if (wait < Infinity) for (const follow of along) follow(wait);
    }
    if (wait < Infinity) timer = setTimeout(tick, wait);
  }

  // Those told when the scene comes on the screen and goes off it, or the page
  // is hidden (a flight a worker draws, flight-stage.js).
  /** @type {Set<(running: boolean) => void>} */
  const watchers = new Set();
  function tell() {
    for (const watcher of watchers) watcher(running && !document.hidden);
  }
  // The page's hiding matters to a scene only while it is on the screen or
  // still holds its canvases. One that listened until the page was next
  // hidden stayed in memory till then, with every scene drawn after it.
  let listening = false;
  function listen() {
    if (listening) return;
    listening = true;
    document.addEventListener('visibilitychange', turned);
  }
  function unlisten() {
    if (!listening) return;
    listening = false;
    document.removeEventListener('visibilitychange', turned);
  }
  function turned() {
    if (held.size > 0) settle();
    tell();
  }

  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver((entries) => {
      running = entries[entries.length - 1].isIntersecting;
      if (running && held.size + watchers.size > 0) listen();
      settle();
      tick();
      tell();
    }).observe(stage);
  }

  return {
    now,
    /** @param {Part} part */
    add(part) {
      parts.add(part);
      if (running) tick();
      return part;
    },
    /**
     * What holds much memory (a strip's canvas), filled while the scene is seen
     * and emptied when it is not. One that can be the copy of another is full
     * from the first, and emptied again should its scene not come to be seen.
     * @param {Held} one
     */
    hold(one) {
      held.add(one);
      if (running) {
        listen();
        settle();
      } else if (!document.hidden && one.copy?.()) {
        listen();
        clearTimeout(leaving);
        leaving = setTimeout(empty, KEPT);
      }
    },
    /** @param {(running: boolean) => void} watcher */
    watch(watcher) {
      watchers.add(watcher);
      if (running) listen();
      watcher(running && !document.hidden);
    },
    /** A part gone from the scene. @param {Part} part */
    drop(part) {
      parts.delete(part);
    },
  };
}
