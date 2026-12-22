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
const { WALK_BEATS, evenly, pictureAt, sceneClock, stepsOf } = await import('../src/client/scene-clock.js');
const { columnsOf, placesOf } = await import('../src/client/strip.js');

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

test("a mount's strip shows each picture in turn, on a canvas an older iPhone can draw", () => {
  assert.equal(columnsOf(24, 139), 24, 'one row');
  assert.equal(columnsOf(24, 194), 12, 'two rows, as one would be longer than 4096');
  const places = placesOf({ src: '', frames: 24, width: 194, height: 113 });
  assert.equal(new Set(places).size, 24);
  assert.equal(places[0], 'translate(0px, 0px)');
  assert.equal(places[13], 'translate(-194px, -113px)');
});

test('what the graphics move goes from place to place at once, and stands where two are the same', () => {
  const steps = stepsOf(['a', 'b', 'b', 'c']);
  assert.deepEqual(steps.map(({ transform }) => transform), ['a', 'a', 'b', 'b', 'c', 'c']);
  assert.deepEqual(steps.map(({ offset }) => Math.round(offset * 1000) / 1000), [0, 0.25, 0.25, 0.75, 0.75, 1]);
  for (let i = 1; i < steps.length; i += 1) assert.ok(steps[i].offset > steps[i - 1].offset, 'each keyframe after the one before');
});

test('the graphics move a mount only while its scene is on the screen, and nothing is left behind', () => {
  let left = 0;
  const element = {
    style: {},
    animate: (steps, { duration }) => {
      left += 1;
      return { startTime: null, duration, cancel: () => (left -= 1) };
    },
  };
  const clock = sceneClock({}, { getAnimations: () => [{ startTime: 500 }] }, 200);
  clock.move(element, ['a', 'b'], 2, 125);
  assert.equal(element.style.transform, 'a');
  assert.equal(left, 0, 'nothing before it is on the screen');
  onScreen(true);
  assert.equal(left, 1);
  onScreen(true);
  assert.equal(left, 1, 'still the same one');
  onScreen(false);
  assert.equal(left, 0, 'gone with its scene');
  const still = { style: {}, animate: () => assert.fail('a rider that never rises is not moved') };
  clock.move(still, ['a', 'a'], 2);
  onScreen(true);
  onScreen(false);
});
