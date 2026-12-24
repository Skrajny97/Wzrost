// Where those on the way stand beside each other (src/client/walk-line.js):
// on foot a step apart, as they always were, and two or three riding with as
// much room between each two of their mounts (3437, 24.12.2026: a player saw
// the rump of the mount ahead hide the head of the next one). Every two and
// every three of the game's mounts are tried, each as wide as it is drawn in
// all its pictures, on the phones and on a computer.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { farView } from '../src/client/far-view.js';
import { walkLine } from '../src/client/walk-line.js';
import { alphaOf } from './helpers/png.js';

const { walk } = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8'));

// What a mount takes in the line, as scenes.js has it (ride).
const place = ({ width, reach: [left, right] = [0, 0], drawn: [from, to] = [left, width - right] }) => {
  const middle = (width + left - right) / 2;
  return { rides: true, half: (width - left - right) / 2, left: middle - from, right: to - middle };
};
const MOUNTS = Object.fromEntries(Object.entries(walk.mounts).map(([id, mount]) => [id, place(mount)]));
const ids = Object.keys(MOUNTS);
const pairs = ids.flatMap((a) => ids.map((b) => [a, b]));
const threes = pairs.flatMap((pair) => ids.map((c) => [...pair, c]));
const foot = (scale = 1) => ({ rides: false, half: 64 * scale, left: 46 * scale, right: 30 * scale });
// The room between each two, in front the first: less than none where they
// are over each other.
const gaps = (walkers, at) => walkers.slice(1).map((one, index) => at[index] - walkers[index].left - (at[index + 1] + one.right));
const near = (actual, wanted, what) => assert.ok(Math.abs(actual - wanted) < 1e-6, `${what}: ${actual}, not ${wanted}`);

test("a mount's columns in the data are those of its pictures", () => {
  for (const [id, { file, width, frames, drawn, flies }] of Object.entries(walk.mounts)) {
    // The Smok's wings may reach over the others; the Turoń and the Bies are
    // put together of layers (flight.test.js).
    assert.equal(drawn === undefined, Boolean(flies), id);
    if (!file) continue;
    const seen = [width, 0];
    for (const row of alphaOf(file)) {
      row.forEach((alpha, x) => {
        if (!alpha) return;
        seen[0] = Math.min(seen[0], x % width);
        seen[1] = Math.max(seen[1], (x % width) + 1);
      });
      assert.equal(row.length, width * frames);
    }
    assert.deepEqual(drawn, seen, id);
  }
});

test('on foot they are a step apart, a fifth of the scene, closer where they would not fit, and in its middle', () => {
  const three = [foot(), foot(), foot()];
  // A phone, a wide scene and the narrowest one, as they stood before 3437.
  assert.deepEqual(walkLine(three, 356).at.map((x) => Math.round(x * 10) / 10), [71.2, 0, -71.2]);
  assert.deepEqual(walkLine(three, 710), { at: [88, 0, -88], half: 152 });
  assert.deepEqual(walkLine(three, 200).at, [30, 0, -30]);
  // One riding among them: longer steps, the others at the height of its back.
  const { at, half } = walkLine([MOUNTS.steed, foot(0.7), foot(0.7)], 356);
  assert.deepEqual(at.map((x) => Math.round(x * 100) / 100), [77.56, -15, -107.56]);
  near(at[0] + 74 - (at[2] - 64 * 0.7), 2 * half, 'the line');
});

test('those riding have as much room between each two, never over each other where they fit, in the middle of the scene', () => {
  for (const width of [274, 346, 480, 534, 710]) {
    for (const party of [...pairs, ...threes]) {
      const walkers = party.map((id) => MOUNTS[id]);
      const { at, half } = walkLine(walkers, width);
      const what = `${party.join(', ')} in ${width} px`;
      const between = gaps(walkers, at);
      const taken = walkers.reduce((sum, { left, right }) => sum + left + right, 0);
      const wanted = Math.min(14, (width - 12 - taken) / (walkers.length - 1));
      // As much as asked for, but for the whole pixels they stand on.
      for (const gap of between) assert.ok(Math.abs(gap - wanted) <= 1, `${what}: ${between}`);
      near(half * 2, taken + wanted * (walkers.length - 1), what);
      assert.ok(half * 2 <= width - 12 + 1e-6, `${what}: out of the scene`);
      assert.ok(Math.abs(at[0] + walkers[0].right - half) <= 1 && Math.abs(at.at(-1) - walkers.at(-1).left + half) <= 1, `${what}: not in the middle`);
      // Their pictures on whole pixels, as far as the scene's middle is.
      walkers.forEach(({ left }, index) => near((at[index] - left) % 1, 0, what));
    }
  }
});

test('on a computer no mount is over another, and on a phone seen from afar hardly the tip of a tail', () => {
  const scene = { height: 192, path: 48, land: { height: 96, scale: 2 } };
  const least = (width, party) => Math.min(...gaps(party.map((id) => MOUNTS[id]), walkLine(party.map((id) => MOUNTS[id]), width).at));
  for (const party of [...pairs, ...threes]) assert.ok(least(694, party) >= 12, `${party.join(', ')} on a computer`);
  // The scene's width on a phone, and how many of the screen's pixels one of
  // the page's takes: the author's, an iPhone, and other Androids.
  for (const [width, ratio] of [[350, 2.8125], [350, 3.75], [356, 3], [326, 3], [378, 2.625], [359, 2.75], [377, 3.5]]) {
    const seen = width / farView(ratio, scene).scale;
    for (const party of pairs) assert.ok(least(seen, party) >= 12, `${party.join(', ')} on ${width} px, ${ratio}`);
    // Three of the longest at once (the Tygrys, the Smok, the Rumak ze
    // Szczeliny with its burning tail) come closest. The Niedźwiedź
    // Przewodnik is long too, but only three of them at once touch.
    const room = (party) => (party.some((id) => ['sabertooth', 'dragon', 'rift'].includes(id)) ? -16 : party.every((id) => id === 'bear') ? -3 : party.includes('bear') ? 0 : 2);
    for (const party of threes) assert.ok(least(seen, party) >= room(party), `${party.join(', ')} on ${width} px, ${ratio}: ${least(seen, party)}`);
  }
});
