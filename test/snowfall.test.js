// December's snow (src/client/snowfall.js) beside a scene's clock
// (scene-clock.js): the snow falls with the clock's pictures, so that the
// phone draws the page once for both. Each on a timer of its own, they had
// the page drawn some forty-five times a second during an exploration with
// a mount (0.8.63 to 0.8.66), half of those for the snow alone.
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
  // (A browser counts a timer's wait in whole ms and wakes it a moment late.)
  timers.push({ id: ids, at: time + Math.max(0, Math.floor(ms)) + ((ids * 7) % 10) / 10, callback });
  return ids;
};
globalThis.clearTimeout = (id) => {
  timers = timers.filter((timer) => timer.id !== id);
};
Object.defineProperty(globalThis, 'performance', { value: { now: () => time }, configurable: true });

// Every wake of a timer has a number, so that what was drawn in one run of
// the page's code (and so in one frame of the page) can be told.
let run = 0;
/** @type {{ what: string, run: number }[]} */
let drawn = [];
// The page runs until `until`: each timer in its turn, at its time. While the
// page stands still (`stalls`: from when, till when), the timers due then
// wait for its end.
function runTo(until, stalls = []) {
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const next = timers[0];
    if (!next || next.at > until) break;
    timers.shift();
    const held = stalls.find(([from, till]) => next.at >= from && next.at < till);
    time = Math.max(time, next.at, held ? held[1] : 0);
    run += 1;
    next.callback();
  }
  time = Math.max(time, until);
}

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { innerWidth: 390, innerHeight: 844, addEventListener() {} };
const canvas = () => ({
  width: 0,
  height: 0,
  setAttribute() {},
  remove() {},
  getContext: () => ({
    clearRect: () => drawn.push({ what: 'snow', run }),
    fillRect() {},
  }),
});
globalThis.document = {
  hidden: false,
  documentElement: { classList: { toggle() {} } },
  body: { append() {} },
  createElement: canvas,
  addEventListener() {},
  removeEventListener() {},
};
const watched = new Map();
globalThis.IntersectionObserver = class {
  constructor(told) {
    this.told = told;
  }
  observe(stage) {
    watched.set(stage, this.told);
  }
};
const onScreen = (stage, isIntersecting) => watched.get(stage)([{ target: stage, isIntersecting }]);

const { setMotion } = await import('../src/client/motion.js');
const { evenly, sceneClock } = await import('../src/client/scene-clock.js');
const { setSnow } = await import('../src/client/snowfall.js');

// A scene on the screen whose pictures come `fps` a second, as a mount's (24)
// or a walker's (8), its beats `ahead` ms before the page's; with `beside`,
// something more in the same scene at a pace of its own (a shadow flying
// over, ten pictures a second).
function scene(fps, ahead = 0, beside = 0) {
  const stage = { isConnected: true };
  const clock = sceneClock(stage, { getAnimations: () => [{ startTime: -ahead }] }, 0);
  for (const pace of [fps, beside]) if (pace) clock.add({ ...evenly(24, pace), beats: 24 / pace, draw: () => drawn.push({ what: 'picture', run }) });
  onScreen(stage, true);
  return () => onScreen(stage, false);
}
// What three seconds of the page drew, after its first moments; `stalls`
// gives the spans the page stands still in, from the time the watch starts.
function watch(stalls = () => []) {
  runTo(time + 500);
  drawn = [];
  const from = time;
  runTo(from + 3000, stalls(from));
  const of = (what) => drawn.filter((one) => one.what === what);
  const withPictures = new Set(of('picture').map((one) => one.run));
  return {
    snow: of('snow').length / 3,
    pictures: of('picture').length / 3,
    // How many times a second the page was woken to draw anything.
    frames: new Set(drawn.map((one) => one.run)).size / 3,
    // How many times a second it was woken for the snow alone.
    alone: of('snow').filter((one) => !withPictures.has(one.run)).length / 3,
  };
}
const about = (value, wanted, by = 0.7) => Math.abs(value - wanted) <= by;

test('alone, the snow falls by its own timer, 23 times a second', () => {
  setSnow('light');
  const { snow, frames } = watch();
  setSnow(null);
  assert.ok(about(snow, 23), `${snow.toFixed(1)} pictures of the snow a second`);
  assert.equal(frames, snow, 'each by itself');
});

test("beside a mount's twenty-four pictures a second the snow falls with them, in the same frames", () => {
  setSnow('light');
  const leave = scene(24);
  const { snow, pictures, frames, alone } = watch();
  leave();
  assert.ok(about(pictures, 24), `${pictures.toFixed(1)} pictures of the mount a second`);
  assert.equal(frames, pictures, `the page is woken ${frames.toFixed(1)} times a second for the mount's ${pictures.toFixed(1)} pictures and the snow, not twice as often`);
  assert.equal(alone, 0, 'and never for the snow alone');
  assert.ok(about(snow, 24), `${snow.toFixed(1)} pictures of the snow a second: none left out, none twice`);
  // The scene gone, the snow is on its own again.
  const after = watch();
  setSnow(null);
  assert.ok(about(after.snow, 23), `${after.snow.toFixed(1)} pictures a second once the scene is gone`);
});

test("beside a walker's eight pictures a second the snow keeps its own pace, and shares the walker's frames", () => {
  setSnow('light');
  const leave = scene(8);
  const { snow, pictures, frames } = watch();
  leave();
  setSnow(null);
  assert.ok(about(pictures, 8), `${pictures.toFixed(1)} pictures of the walker a second`);
  assert.ok(snow >= 22 && snow <= 25, `${snow.toFixed(1)} pictures of the snow a second`);
  assert.equal(frames, snow, `the page is woken ${frames.toFixed(1)} times a second for ${snow.toFixed(1)} pictures of the snow and the walker's ${pictures.toFixed(1)}: no more than for the snow alone`);
});

test('two clocks side by side do not have the snow drawn twice', () => {
  for (const ahead of [0, 5, 12, 20, 25, 30, 38]) {
    setSnow('light');
    const leaves = [scene(24), scene(24, ahead)];
    const { snow, alone } = watch();
    for (const leave of leaves) leave();
    setSnow(null);
    assert.equal(alone, 0, `the page is woken for the snow alone ${alone.toFixed(1)} times a second beside two scenes ${ahead} ms apart`);
    assert.ok(about(snow, 24), `${snow.toFixed(1)} pictures of the snow a second beside two scenes ${ahead} ms apart`);
  }
});

test("a slower clock beside a mount's does not take the snow from it", () => {
  // A pet on a portrait steps eight times a second, at beats of its own.
  for (const ahead of [0, 10, 20, 30, 40]) {
    setSnow('light');
    const leaves = [scene(24), scene(8, ahead)];
    const { snow, alone } = watch();
    for (const leave of leaves) leave();
    setSnow(null);
    assert.equal(alone, 0, `the page is woken for the snow alone ${alone.toFixed(1)} times a second beside a pet ${ahead} ms apart`);
    assert.ok(about(snow, 24), `${snow.toFixed(1)} pictures of the snow a second beside a pet ${ahead} ms apart`);
  }
});

test('pictures at another pace in the same scene do not have the snow fall by itself', () => {
  // Ten pictures a second do not fall on the beats of twenty-four: the clock
  // then wakes between its beats too, now just after one, now just before.
  for (const beside of [10, 20]) {
    setSnow('light');
    const leave = scene(24, 0, beside);
    const { snow, alone } = watch();
    leave();
    setSnow(null);
    assert.equal(alone, 0, `the page is woken for the snow alone ${alone.toFixed(1)} times a second beside ${beside} more pictures`);
    assert.ok(snow >= 23 && snow <= 26, `${snow.toFixed(1)} pictures of the snow a second beside ${beside} more pictures`);
  }
});

test('after the page has stalled, the snow is back with the scene at the next beat', () => {
  // A slow phone is late with a beat now and then: here the page stands for
  // 60 ms four times a second.
  setSnow('light');
  const leave = scene(24);
  const stalls = (from) => Array.from({ length: 12 }, (_, index) => [from + 100 + index * 250, from + 160 + index * 250]);
  const { snow, pictures, alone } = watch(stalls);
  leave();
  setSnow(null);
  assert.ok(pictures > 17, `${pictures.toFixed(1)} pictures of the mount a second`);
  assert.ok(snow > 17 && snow <= 25, `${snow.toFixed(1)} pictures of the snow a second`);
  assert.ok(alone <= 4, `the page is woken for the snow alone ${alone.toFixed(1)} times a second: at most once after each stall`);
});

test('with the economical animations no snow falls, whatever a scene does', () => {
  setMotion('saving');
  setSnow('light');
  const leave = scene(24);
  const { snow, pictures } = watch();
  leave();
  setSnow(null);
  setMotion('on');
  assert.ok(about(pictures, 24), 'the mount goes on');
  assert.ok(snow <= 2.5, `the snow only looks twice a second whether it may fall again (${snow.toFixed(1)})`);
});
