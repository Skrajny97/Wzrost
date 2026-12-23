// @ts-check
// The clock of the Walka scene's drawn frames (scenes.js): the walkers' and
// the mounts' steps, the riders in their saddles, the pets, a trail's living
// bands. Each is a picture that stands still for a tenth of a second or
// so and then changes at once. As CSS animations with steps() they had the
// browser work out the whole page's styles sixty times a second to change a
// picture eight times; here one timer wakes when the next picture is due and
// changes only that one. What moves smoothly (the land, the path, a
// flying pet, the aura's motes) stays with CSS, by transforms, which the
// phone's graphics do alone. A mount's pictures, twenty-four a second, go the
// same way (`move`, strip.js): from place to place at once, on the scene's
// time, with nothing for the page to do.
//
// The clock keeps the time of the scene's CSS animations, read from one of
// them (`anchor`: the land), so a mount's hooves keep to the path. It rests
// while the scene is off the screen or the page hidden, and with the game's
// animations off everything stands on its first picture. A portrait's pet
// (cosmetics.js) has a clock of its own, with no animation to keep to.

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

/**
 * The keyframes of an element that stands in each of `places` (transforms) for
 * as long and goes to the next at once, without end: the one it leaves and the
 * one it comes to are at the very same moment, so there is nothing between
 * them that a screen could show. (A ten-thousandth of the loop between them
 * showed halves of two mounts about once in four hundred frames; and steps of
 * an animation's own timing WebKit leaves to the page's thread, at three times
 * the cost: measured 23.12.2026.)
 * @param {string[]} places
 * @returns {{ transform: string, offset: number }[]}
 */
export function stepsOf(places) {
  const steps = [{ transform: places[0], offset: 0 }];
  for (let index = 1; index < places.length; index += 1) {
    if (places[index] === places[index - 1]) continue;
    steps.push({ transform: places[index - 1], offset: index / places.length }, { transform: places[index], offset: index / places.length });
  }
  steps.push({ transform: places[places.length - 1], offset: 1 });
  return steps;
}

/** @typedef {{ fill: () => void, copy?: () => boolean, empty: () => void }} Held */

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
  let stood = false;
  let ahead = 0;
  /** @type {Animation | undefined} */
  let lead;
  /** @type {Set<{ element: HTMLElement, steps: Keyframe[], first: string, period: number, lag: number, animation?: Animation }>} what the phone's graphics move, each `lag` ms ahead of the scene */
  const moved = new Set();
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

  // Those moved keep the scene's time while it is seen; else they stand in
  // their first place, and nothing of them is left behind: unlike an animation
  // of the styles, one of ours would go on after its element has left the
  // page, sixty times a second on the page's thread. Their canvases are let go
  // at once in a hidden page, whose timers a phone soon stops, and a moment
  // after the scene has gone off the screen, as it may be scrolled back.
  function settle() {
    const seen = running && !document.hidden;
    const moving = seen && motionOn();
    now();
    clearTimeout(leaving);
    if (seen) for (const one of held) one.fill();
    else if (document.hidden || !stage.isConnected) empty();
    else leaving = setTimeout(empty, KEPT);
    for (const one of moved) {
      if (!moving) {
        one.animation?.cancel();
        one.animation = undefined;
        if (!motionOn()) one.element.style.transform = one.first;
        continue;
      }
      one.animation ??= one.element.animate?.(one.steps, { duration: one.period, iterations: Infinity });
      if (one.animation && one.animation.startTime !== -ahead - one.lag) one.animation.startTime = -ahead - one.lag;
    }
  }

  function empty() {
    for (const one of held) one.empty();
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
    if (still !== stood) settle();
    stood = still;
    if (still) for (const part of parts) show(part, 0);
    else if (!document.hidden) {
      const time = now();
      let wake = Infinity;
      for (const part of parts) {
        const beat = BEAT * (part.beats ?? 1);
        const moment = Math.floor((time + EARLY) / beat) * beat + 0.01;
        const { index, next, over } = pictureAt(part, moment);
        show(part, index);
        if (over) parts.delete(part);
        else wake = Math.min(wake, Math.ceil((moment + next) / beat - 0.001) * beat);
      }
      wait = wake - time;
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
  let listening = false;
  function listen() {
    if (listening) return;
    listening = true;
    document.addEventListener('visibilitychange', turned);
  }
  function turned() {
    if (moved.size + held.size > 0) settle();
    tell();
    if (!stage.isConnected) document.removeEventListener('visibilitychange', turned);
  }

  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver((entries) => {
      running = entries[entries.length - 1].isIntersecting;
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
     * An element stepped through `places`, `fps` a second, `lag` ms ahead of
     * the scene, by the phone's graphics.
     * @param {HTMLElement} element @param {string[]} places @param {number} fps @param {number} [lag]
     */
    move(element, places, fps, lag = 0) {
      const period = (places.length * 1000) / fps;
      // Where it stands now, for the frames until it is moved: the scene drawn
      // anew goes on in the middle of a step.
      const at = motionOn() ? Math.floor(((((now() + lag) % period) + period) % period) / (1000 / fps)) : 0;
      element.style.transform = places[Math.min(at, places.length - 1)];
      if (places.every((place) => place === places[0])) return;
      moved.add({ element, steps: stepsOf(places), first: places[0], period, lag });
      listen();
      if (running) settle();
    },
    /**
     * What holds much memory (a strip's canvas), filled while the scene is seen
     * and emptied when it is not. One that can be the copy of another is full
     * from the first, and emptied again should its scene not come to be seen.
     * @param {Held} one
     */
    hold(one) {
      held.add(one);
      listen();
      if (running) settle();
      else if (!document.hidden && one.copy?.()) {
        clearTimeout(leaving);
        leaving = setTimeout(empty, KEPT);
      }
    },
    /** @param {(running: boolean) => void} watcher */
    watch(watcher) {
      listen();
      watchers.add(watcher);
      watcher(running && !document.hidden);
    },
    /** A part gone from the scene. @param {Part} part */
    drop(part) {
      parts.delete(part);
    },
  };
}
