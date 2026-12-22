// The clock of the Walka scene's frames (src/client/scene-clock.js): which
// picture stands at a moment and when the next one comes, and the pictures
// drawn only when they change.

import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { hidden: false, documentElement: { classList: { toggle() {} } } };
// The scene on the screen, or scrolled off it.
let onScreen;
globalThis.IntersectionObserver = class {
  constructor(told) {
    onScreen = (isIntersecting) => told([{ isIntersecting }]);
  }
  observe() {}
};
const { WALK_BEATS, evenly, pictureAt, sceneClock } = await import('../src/client/scene-clock.js');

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
