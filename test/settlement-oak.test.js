// The oak of the Bractwa in the Osada (DECISIONS.md, „Dąb Bractw w Osadzie”):
// what ripens its acorns and what they buy, in the engine.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { acornShare } from '../src/engine/index.js';
import { content } from './helpers/content.js';

test('reputation is so many percent of an acorn, the same for every place that gives it', () => {
  const { orders, wanted } = content.settlement;
  assert.deepEqual([orders.reputation, orders.weekly.reputation, wanted.reputation].map((points) => acornShare(points, content)), [5, 25, 10]);
  // A trade's few points to a tenth of a percent, a whole acorn and nothing.
  assert.deepEqual([1, 5, 15, 200, 0].map((points) => acornShare(points, content)), [0.5, 2.5, 7.5, 100, 0]);
});
