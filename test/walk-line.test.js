// Where those on the way stand beside each other (src/client/walk-line.js):
// on foot a step apart, as they always were, and two or three riding with as
// much room between each two of their mounts (3437, 24.12.2026: a player saw
// the rump of the mount ahead hide the head of the next one). Every two and
// every three of the game's mounts are tried, each as wide as it is drawn in
// all its pictures, on the phones and on a computer. Then the four and five of
// a guild's five beyond the Brama Wypraw (guild-map.js), of whom some ride and
// some do not.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { farView } from '../src/client/far-view.js';
import { roomFor, walkLine } from '../src/client/walk-line.js';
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

// The mounts of a five that differ most: the narrowest, a usual one, the
// longest, and the one that flies; and somebody on foot (null).
const KINDS = ['pony', 'horse', 'sabertooth', 'dragon', null];
const every = (count) => (count === 0 ? [[]] : every(count - 1).flatMap((party) => KINDS.map((id) => [...party, id])));
const walkersOf = (party) => party.map((id) => (id ? MOUNTS[id] : foot(party.some(Boolean) ? 0.7 : 1)));

test('four and five go as those riding do, whoever of them rides: each in its place, nobody hidden behind a mount, all of them in the scene', () => {
  for (const width of [429, 492, 534, 572, 694, 760]) {
    for (const party of [...every(4), ...every(5)]) {
      const walkers = walkersOf(party);
      const { at } = walkLine(walkers, width);
      const what = `${party.map((id) => id ?? 'on foot').join(', ')} in ${width} px`;
      const between = gaps(walkers, at);
      const both = (_, index) => walkers[index].rides && walkers[index + 1].rides;
      const [riding, others] = [between.filter(both), between.filter((gap, index) => !both(gap, index))];
      // As much room between each two riders, and between each two others (but
      // for the whole pixels they stand on), and never far from one another.
      for (const some of [riding, others]) if (some.length > 0) assert.ok(Math.max(...some) - Math.min(...some) <= 2 && Math.max(...some) <= 15, `${what}: ${between}`);
      // Where they lack it, somebody on foot is covered less than half as much
      // as a mount.
      if (riding.length > 0 && others.length > 0 && Math.min(...riding) < 0) assert.ok(Math.min(...others) >= 0.4 * Math.min(...riding) - 1.5, `${what}: ${between}`);
      // Everybody in the scene, one on foot with all of its box: some have wings.
      const [first, last] = [walkers[0], walkers.at(-1)];
      const right = at[0] + (first.rides ? first.right : first.half);
      const left = at.at(-1) - (last.rides ? last.left : last.half);
      assert.ok(right <= width / 2 - 5 && left >= 5 - width / 2, `${what}: ${left} to ${right}`);
      // Every picture on whole pixels.
      walkers.forEach(({ left: reach }, index) => near(at[index] - reach, Math.round(at[index] - reach), what));
    }
  }
});

test('five riding on a phone with two pixels to one are seen from farther away, and on no phone is anybody covered whole', () => {
  const scene = { height: 192, path: 48, land: { height: 96, scale: 2 }, low: true };
  const seen = (width, ratio, walkers) => farView(ratio, scene, (scale) => roomFor(walkers, width / scale));
  const horses = walkersOf(['horse', 'horse', 'horse', 'horse', 'horse']);
  // The narrowest phone, an older iPhone, and an iPad's or a Mac's page.
  assert.deepEqual([286, 380, 710].map((width) => seen(width, 2, horses)?.scale ?? 1), [0.5, 0.5, 1]);
  // Two or three never are for this, an exploration's (3437 B).
  for (const party of threes) assert.equal(roomFor(party.map((id) => MOUNTS[id]), 260), true);
  // Every five on the phones: the scene's width, and the screen's pixels to one of the page's.
  for (const [width, ratio] of [[286, 2], [326, 2], [380, 2], [326, 3], [350.6, 2.8125], [356, 3], [378.7, 2.625], [326, 4], [396, 3]]) {
    for (const party of every(5)) {
      const walkers = walkersOf(party);
      const view = seen(width, ratio, walkers);
      const { at } = walkLine(walkers, width / (view?.scale ?? 1));
      const what = `${party.map((id) => id ?? 'on foot').join(', ')} on ${width} px, ${ratio}`;
      gaps(walkers, at).forEach((gap, index) => {
        const narrower = Math.min(...[walkers[index], walkers[index + 1]].map(({ left, right }) => left + right));
        assert.ok(-gap < 0.75 * narrower, `${what}: ${gap} of ${narrower}`);
      });
    }
  }
});
