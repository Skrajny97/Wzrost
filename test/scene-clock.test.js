// The clock of the Walka scene's frames (src/client/scene-clock.js): which
// picture stands at a moment and when the next one comes, and the pictures
// drawn only when they change.

import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.localStorage = { getItem: () => null, setItem() {} };
const listeners = new Set();
globalThis.document = {
  hidden: false,
  documentElement: { classList: { toggle() {} } },
  addEventListener: (_, listener) => listeners.add(listener),
  removeEventListener: (_, listener) => listeners.delete(listener),
};
// The page gone to the background, or in view again.
const hide = (hidden) => {
  document.hidden = hidden;
  for (const listener of [...listeners]) listener();
};
// A scene on the screen, or scrolled off it: the last one made, or `target`.
const watched = new Map();
globalThis.IntersectionObserver = class {
  constructor(told) {
    this.told = told;
  }
  observe(stage) {
    watched.set(stage, this.told);
  }
};
const onScreen = (isIntersecting, target = [...watched.keys()].at(-1)) => watched.get(target)([{ target, isIntersecting }]);
const { WALK_BEATS, alongBeats, evenly, pictureAt, sceneClock } = await import('../src/client/scene-clock.js');

test('a loop shows its pictures in turn, at any moment of the page', () => {
  const walk = evenly(8, 8);
  assert.equal(walk.period, 1000);
  assert.deepEqual(pictureAt(walk, 0), { index: 0, next: 125, over: false });
  assert.deepEqual(pictureAt(walk, 124), { index: 0, next: 1, over: false });
  assert.deepEqual(pictureAt(walk, 125), { index: 1, next: 125, over: false });
  assert.deepEqual(pictureAt(walk, 60999), { index: 7, next: 1, over: false });
  assert.equal(pictureAt({ ...walk, lag: 375 }, 0).index, 3, 'ahead by its lag');
  assert.equal(pictureAt(walk, -1).index, 7, 'before the start, the end of the loop before');
});

test('a run of uneven pictures ends on its last one', () => {
  const band = { at: [0, 100, 250], period: 400, once: 1000 };
  assert.equal(pictureAt(band, 990).index, 0);
  assert.deepEqual(pictureAt(band, 1100), { index: 1, next: 150, over: false });
  assert.deepEqual(pictureAt(band, 1300), { index: 2, next: 100, over: false });
  assert.deepEqual(pictureAt(band, 1400), { index: 2, next: Infinity, over: true });
});

test("the clock draws a picture only as it changes, a walk's eight a second, and only on the screen", async () => {
  const drawn = [];
  const run = [];
  const clock = sceneClock({}, {}, performance.now());
  clock.add({ ...evenly(8, 8), draw: (index) => drawn.push(index) });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(200);
  assert.equal(drawn.length, 0, 'nothing before it is on the screen');
  onScreen(true);
  clock.add({ at: [0, 60, 130, 260], period: 300, once: clock.now(), beats: WALK_BEATS, draw: (index) => run.push(index) });
  await wait(1100);
  assert.ok(drawn.length >= 6 && drawn.length <= 11, `${drawn.length} pictures in 1.1 s`);
  for (let i = 1; i < drawn.length; i += 1) assert.notEqual(drawn[i], drawn[i - 1], 'never the same one twice in a row');
  assert.equal(run.at(-1), 3, 'a run ends on its last picture');
  document.hidden = true;
  await wait(200);
  const before = drawn.length;
  await wait(700);
  assert.equal(drawn.length, before, 'nothing while the page is hidden');
  document.hidden = false;
  await wait(700);
  assert.ok(drawn.length > before, 'on again with the page');
  onScreen(false);
  const last = drawn.length;
  await wait(400);
  assert.equal(drawn.length, last, 'nothing off the screen');
});

test('a mount has its canvas only while its scene is seen, and nothing is left behind', async () => {
  let filled = false;
  const stage = { isConnected: true };
  const clock = sceneClock(stage, { getAnimations: () => [{ startTime: 500 }] }, 200);
  clock.hold({ fill: () => (filled = true), empty: () => (filled = false) });
  assert.equal(filled, false, 'nothing before it is on the screen');
  onScreen(true);
  assert.equal(filled, true);
  hide(true);
  assert.equal(filled, false, 'nothing in a hidden page');
  hide(false);
  assert.equal(filled, true, 'on again with the page');
  onScreen(false);
  assert.equal(filled, true, 'scrolled off: the canvas for a moment yet');
  await new Promise((resolve) => setTimeout(resolve, 2100));
  assert.equal(filled, false, 'then no canvas');
  onScreen(true);
  assert.equal(filled, true);
  stage.isConnected = false;
  onScreen(false);
  assert.equal(filled, false, 'gone with its scene at once');
  assert.equal(listeners.size, 0, 'nor does it listen any more, before the page is ever hidden');
  hide(true);
  hide(false);
  assert.equal(filled, false, 'and stays gone');
  assert.equal(listeners.size, 0);
});

test('scenes drawn anew one after another leave nothing listening', async () => {
  // The game draws the scene anew whenever the character is fetched again:
  // until 0.8.66 each scene with a mount listened for the page's hiding until
  // the page was next hidden, and so stayed in memory with all it held.
  assert.equal(listeners.size, 0);
  let full = 0;
  for (let turn = 0; turn < 30; turn += 1) {
    const stage = { isConnected: true };
    const clock = sceneClock(stage, { getAnimations: () => [] }, 0);
    clock.hold({ fill: () => (full += 1), empty: () => (full -= 1) });
    clock.watch(() => {});
    onScreen(true, stage);
    assert.equal(listeners.size, 1, 'the scene on the screen listens');
    stage.isConnected = false;
    onScreen(false, stage);
    assert.equal(listeners.size, 0, `scene ${turn} listens no more once it is gone`);
  }
  assert.equal(full, 0, 'and no canvas is left full');
});

test('a scene scrolled off the screen listens while it holds its canvases, and again when it is back', async () => {
  let filled = false;
  const told = [];
  const stage = { isConnected: true };
  const clock = sceneClock(stage, { getAnimations: () => [] }, 0);
  clock.hold({ fill: () => (filled = true), empty: () => (filled = false) });
  assert.equal(listeners.size, 0, 'nothing to hear before it is seen');
  clock.watch((running) => told.push(running));
  assert.equal(listeners.size, 0);
  onScreen(true);
  assert.equal(listeners.size, 1);
  onScreen(false);
  assert.equal(listeners.size, 1, 'its canvases are still full');
  hide(true);
  assert.equal(filled, false, 'a hidden page empties them at once');
  assert.equal(listeners.size, 0, 'and then there is nothing more to hear');
  hide(false);
  onScreen(true);
  assert.equal(filled, true, 'back on the screen');
  assert.equal(listeners.size, 1);
  onScreen(false);
  await new Promise((resolve) => setTimeout(resolve, 2100));
  assert.equal(filled, false);
  assert.equal(listeners.size, 0, 'off the screen with nothing held, it does not listen');
  assert.deepEqual(told.filter((running, index) => running !== told[index - 1]), [false, true, false, true, false], 'its watcher heard of each turn');
});

test('what follows the beats is told after each change of pictures, and when the next comes', async () => {
  const waits = [];
  const order = [];
  alongBeats((wait) => {
    waits.push(wait);
    order.push('follower');
  });
  const stage = { isConnected: true };
  const clock = sceneClock(stage, { getAnimations: () => [] }, 0);
  clock.add({ ...evenly(24, 24), draw: () => order.push('picture') });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(waits.length, 0, 'not while the scene is off the screen');
  onScreen(true);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  onScreen(false);
  assert.ok(waits.length >= 12 && waits.length <= 27, `${waits.length} beats in a second`);
  // (A timer may wake a few ms before its beat.)
  assert.ok(waits.every((wait) => wait > 0 && wait <= 1000 / 24 + 3.1), `the next beat is about a twenty-fourth of a second away: ${Math.max(...waits)}`);
  assert.equal(order[0], 'picture', 'the pictures first');
  for (let index = 1; index < order.length; index += 1) assert.ok(order[index] !== 'follower' || order[index - 1] === 'picture', 'told once after each change');
  const before = waits.length;
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(waits.length, before, 'nothing off the screen');
});

test('a scene drawn anew has its mount at once', async () => {
  const clock = sceneClock({ isConnected: false }, { getAnimations: () => [] }, 1750);
  // A strip that can take the sheet of one like it is full before the scene
  // is seen, and empty again when it is not.
  const calls = [];
  clock.hold({ fill: () => calls.push('fill'), copy: () => calls.push('copy') > 0, empty: () => calls.push('empty') });
  clock.hold({ fill: () => calls.push('fill'), copy: () => false, empty: () => {} });
  assert.deepEqual(calls, ['copy']);
  await new Promise((resolve) => setTimeout(resolve, 2100));
  assert.deepEqual(calls, ['copy', 'empty'], 'its scene never came on the screen');
});
