// When the scene's clock wakes (src/client/scene-clock.js): once for each
// beat on which a picture changes. A trail's band comes at any moment, so its
// pictures are due at any distance from a beat. One due a hair after a beat
// had the clock set its timer for that same beat, already past, again and
// again without a pause until the next beat came: some thirty wakes in an
// eighth of a second, each for nothing.
//
// The page's time and its timers are the test's own here, run by hand: the
// same every time, whatever else the machine is doing.

import assert from 'node:assert/strict';
import { test } from 'node:test';

let time = 1000;
let ids = 0;
/** @type {{ id: number, at: number, callback: () => void }[]} */
let timers = [];
globalThis.setTimeout = (callback, ms = 0) => {
  ids += 1;
  // (A browser wakes a timer set for now, or for the past, a moment later.)
  timers.push({ id: ids, at: time + Math.max(1, ms), callback });
  return ids;
};
globalThis.clearTimeout = (id) => {
  timers = timers.filter((timer) => timer.id !== id);
};
Object.defineProperty(globalThis, 'performance', { value: { now: () => time }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { hidden: false, documentElement: { classList: { toggle() {} } }, addEventListener() {}, removeEventListener() {} };
const watched = new Map();
globalThis.IntersectionObserver = class {
  constructor(told) {
    this.told = told;
  }
  observe(stage) {
    watched.set(stage, this.told);
  }
};
const { WALK_BEATS, alongBeats, evenly, sceneClock } = await import('../src/client/scene-clock.js');

// What follows the beats hears, after each wake of a clock, in how many ms
// that clock wakes next.
/** @type {number[]} */
let waits = [];
alongBeats((wait) => waits.push(wait));

// The page runs until `until`: each timer in its turn, at its time. How many
// timers woke.
function runTo(until) {
  let wakes = 0;
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const next = timers[0];
    if (!next || next.at > until) break;
    timers.shift();
    time = Math.max(time, next.at);
    wakes += 1;
    next.callback();
  }
  time = Math.max(time, until);
  return wakes;
}

// The walk's beat, eight a second (ms).
const STEP = (1000 / 24) * WALK_BEATS;

// A scene on the screen at a beat of the walk, with a trail's band just come:
// its second picture is due `hair` ms after the next beat. With `mount`, a
// mount of 24 pictures a second walks beside it. What the page did in the
// next three quarters of a second.
function band(hair, mount = false) {
  time = Math.ceil((time + 1) / STEP) * STEP;
  timers = [];
  waits = [];
  const stage = {};
  const clock = sceneClock(stage, {}, 0);
  watched.get(stage)([{ target: stage, isIntersecting: true }]);
  const from = time;
  /** @type {[number, number][]} */
  const shown = [];
  let pictures = 0;
  if (mount) clock.add({ ...evenly(24, 24), draw: () => (pictures += 1) });
  clock.add({ at: [0, STEP + hair], period: 4 * STEP, once: clock.now(), beats: WALK_BEATS, draw: (index) => shown.push([index, time - from]) });
  const wakes = runTo(from + 6 * STEP);
  watched.get(stage)([{ target: stage, isIntersecting: false }]);
  return { wakes, shown, pictures, waits: [...waits] };
}

test("a band's picture due a hair after a beat comes on the next beat, and the clock wakes once for each", () => {
  for (const hair of [0.02, 0.05, 0.1, 0.114]) {
    const { wakes, shown, waits } = band(hair);
    assert.deepEqual(shown, [[0, 0], [1, 2 * STEP]], `due ${hair} ms after the beat: the band's second picture on the beat after`);
    // (The beat it was due after, the beat it came on, and the band's end.)
    assert.ok(wakes <= 3, `due ${hair} ms after the beat: the clock woke ${wakes} times in 0.75 s for a band of two pictures`);
    assert.ok(waits.every((wait) => wait > 0), `due ${hair} ms after the beat: the clock set its timer for the past, ${Math.min(...waits).toFixed(1)} ms ago`);
  }
});

test('beside a mount of 24 pictures a second too', () => {
  const { wakes, shown, pictures, waits } = band(0.05, true);
  assert.deepEqual(shown, [[0, 0], [1, 2 * STEP]]);
  assert.equal(pictures, 19, 'the mount has each of its pictures, the first as it comes and one on each beat after');
  assert.ok(wakes <= 18, `the clock woke ${wakes} times in 0.75 s for the mount's 18 beats`);
  assert.ok(waits.every((wait) => wait > 3), `the next wake is always ahead: ${Math.min(...waits).toFixed(1)} ms`);
});

test('a picture due at any other distance from a beat comes as before', () => {
  for (const hair of [0, 0.005, 0.2, 1, 40, 124.9]) {
    const { wakes, shown, waits } = band(hair);
    // (Due within a hundredth of a ms of the beat, it comes on that beat.)
    assert.deepEqual(shown, [[0, 0], [1, hair <= 0.005 ? STEP : 2 * STEP]], `due ${hair} ms after the beat`);
    assert.ok(wakes <= 3, `due ${hair} ms after the beat: ${wakes} wakes`);
    assert.ok(waits.every((wait) => wait > 0));
  }
});
