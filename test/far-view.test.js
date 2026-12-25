// From how far the scene of an exploration under way is seen
// (src/client/far-view.js; 3437 B, the author, 24.12.2026: „Chodzi o oddaloną
// scenę wypraw ogólnie”): about a third smaller, and only where a pixel of
// every picture in it stays an even square on the screen.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { farView, inSixes } from '../src/client/far-view.js';

// The scene as scenes.js draws it: 192 px high, the path 48 of them, the
// land's picture of 96 rows at twice their size.
const SCENE = { height: 192, path: 48, land: { height: 96, scale: 2 } };
const seen = (ratio) => farView(ratio, SCENE);

test('on each screen the nearest even size to two thirds, or none', () => {
  // The screen's pixels to one of the page's, and to one of a picture's.
  const wanted = [
    [2.625, 2],
    [2.75, 2],
    // The author's phone, and the same at its full resolution.
    [2.8125, 2],
    [3.75, 2],
    // An iPhone, and others.
    [3, 2],
    [3.5, 2],
    [4, 3],
    // A computer whose system draws everything half as large again.
    [1.5, 1],
    [1.25, 1],
  ];
  for (const [ratio, pixels] of wanted) assert.equal(Math.round((seen(ratio)?.scale ?? 1) * ratio * 1000) / 1000, pixels, `a screen of ${ratio}`);
  assert.equal(seen(3).scale, 2 / 3);
  for (const ratio of [1, 1.1, 2, 2.25]) assert.equal(seen(ratio), null, `a screen of ${ratio} has no even size near two thirds`);
});

test('wherever it is seen from afar, everything has whole pixels, is smaller than from near, and fills the scene', () => {
  const whole = (value) => Math.abs(value - Math.round(value)) < 1e-6;
  let far = 0;
  for (let ratio = 0.75; ratio <= 5; ratio += 1 / 64) {
    const view = seen(ratio);
    if (!view) continue;
    far += 1;
    const what = `a screen of ${ratio}: ${JSON.stringify(view)}`;
    assert.ok(whole(view.scale * ratio) && view.scale * ratio > 0.5, what);
    assert.ok(Math.abs(view.scale - 2 / 3) <= 0.15 + 1e-6, what);
    // The land: even too, or as large as from near.
    assert.ok(whole(view.land * ratio) || view.land === 2, what);
    // It is far away as it is, so it never shrinks more than those before it.
    assert.ok(view.land <= 2 && view.land >= view.scale * 2 - 1e-6, what);
    assert.ok(view.land * 96 + view.scale * 48 >= 192 - 1e-6, `${what}: nothing between the land and the path`);
  }
  assert.ok(far > 100, `${far} of the screens`);
});

// A guild's five beyond the Brama Wypraw (guild-map.js) may have no room at
// that distance: `crowded` says at which scales it has none.
const five = (ratio, crowded = () => false) => farView(ratio, { ...SCENE, low: true }, (scale) => !crowded(scale));

test('where a five has no room it is seen from farther yet, as long as its faces are to be made out', () => {
  const tooNear = (least) => (scale) => scale > least;
  // A phone with two pixels to one: half as large, though no exploration is.
  assert.equal(five(2, tooNear(0.9)).scale, 0.5);
  assert.equal(five(2), null, 'with room enough it stays as near as anybody');
  assert.equal(five(4, tooNear(0.7)).scale, 0.5);
  assert.equal(five(2.25, tooNear(0.6)).scale, 1 / 2.25, 'past a size that is still too large');
  // Here the next even size is a third: too small, so they share the room.
  for (const ratio of [2.625, 2.75, 2.8125, 3, 3.5]) assert.deepEqual(five(ratio, () => true), five(ratio), `a screen of ${ratio}`);
  assert.equal(five(1, () => true), null, 'nothing smaller than a pixel');
});

test("a five's scene is as low as the land and the path are small, each pixel of them whole", () => {
  const whole = (value) => Math.abs(value - Math.round(value)) < 1e-6;
  const heights = [[3, false], [2, true], [2.8125, false], [1.25, false]].map(([ratio, crowded]) => five(ratio, () => crowded).height);
  assert.deepEqual(heights, [160, 120, 170, 192]);
  for (let ratio = 0.75; ratio <= 5; ratio += 1 / 64) {
    for (const crowded of [() => false, () => true]) {
      const view = five(ratio, crowded);
      if (!view) continue;
      const what = `a screen of ${ratio}: ${JSON.stringify(view)}`;
      assert.ok(whole(view.scale * ratio) && view.scale >= 0.4 - 1e-6, what);
      // Never lower for those in it than from near, where everybody fits.
      assert.ok(whole(view.height) && view.height <= 192 && view.height >= 192 * view.scale, what);
      assert.ok(whole(view.land * ratio) || view.land === 2, what);
      assert.ok(view.land * 96 + view.scale * 48 >= view.height - 1e-6, `${what}: nothing between the land and the path`);
    }
  }
});

test("a mount's canvas has room to whole sixes, so that Safari paints it on whole pixels at two thirds and at a half", () => {
  assert.deepEqual([1, 6, 118, 155, 156].map(inSixes), [6, 6, 120, 156, 156]);
  for (const size of [118, 155, 163, 173]) assert.deepEqual([(inSixes(size) * 2) % 3, inSixes(size) % 2], [0, 0]);
});

// Only those on their way are seen from afar, on an exploration and beyond the
// Brama Wypraw: the pets' choice in the Sklep Systemu (pet-picker.js) has the
// same scene as it always was.
test('the screens of an exploration under way ask for the farther scene, a five for the low one too, and no other', () => {
  const source = (file) => readFileSync(new URL(`../src/client/${file}`, import.meta.url), 'utf8');
  const calls = (file) => source(file).match(/walkScene\((?:[^()]|\([^()]*\))*\)/g) ?? [];
  assert.deepEqual(calls('screens/combat.js'), Array(2).fill('walkScene(activity, state.character, { far: true })'));
  assert.equal(calls('guild-map.js').length, 1);
  assert.match(calls('guild-map.js')[0], /\{ far: true, low: true, width: body\.clientWidth \}\)$/);
  assert.equal(calls('pet-picker.js').length, 1);
  assert.doesNotMatch(calls('pet-picker.js')[0], /far/);
});
