// „Idź dalej sam” in the Labirynt (1492 A, the author's choice, 5.12.2026;
// src/client/labyrinth-walk.js): the room the party goes into next on its
// own, the first of the safest way to the level's guardian (any number of
// easy fights lighter than one even, any number of even ones lighter than
// one deadly, a room without a fight weighing nothing, a strong room never
// taken), and the stops: a choice waiting, the day over, the guardian next,
// and a deadly fight or a strong room on the safest way.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { safestStep } from '../src/client/labyrinth-walk.js';

// A room of a level's map as the page has it.
const room = (type, links, danger = null, strong = false) => ({ type, links, danger, strong });
const fight = (links, danger, strong = false) => room('fight', links, danger, strong);
const guardianRow = () => [room('guardian', [], 'even')];
// The Labirynt as the page has it: the map, the party's row (-1 at the
// level's entrance) and the rooms of the next row it may enter.
const view = (map, row, reachable, extra = {}) => ({ map, row, reachable, over: null, pending: null, ...extra });

describe('„Idź dalej sam” in the Labirynt (1492 A)', () => {
  test('the room of the lighter way to the guardian: easy fights before an even one, a room without a fight before them', () => {
    const map = [[fight([0, 1], 'easy'), fight([0, 1], 'even')], [fight([0], 'easy'), room('treasure', [0])], guardianRow()];
    assert.deepEqual(safestStep(view(map, -1, [0, 1])), { room: 0 });
    // From the first room: the treasure (nothing) before the easy fight.
    assert.deepEqual(safestStep(view(map, 0, [0, 1])), { room: 1 });
  });

  test('the whole way counts, not only the next room: an even fight before a way of deadly ones', () => {
    const map = [
      [fight([0], 'easy'), fight([1], 'even')],
      [fight([0], 'deadly'), fight([0], 'easy')],
      [fight([0], 'easy')],
      guardianRow(),
    ];
    assert.deepEqual(safestStep(view(map, -1, [0, 1])), { room: 1 });
    // Six easy fights weigh less than one even.
    const easyWay = [
      [fight([0], 'easy'), fight([1], 'even')],
      ...Array.from({ length: 5 }, () => [fight([0], 'easy'), room('spring', [1])]),
      guardianRow(),
    ];
    assert.deepEqual(safestStep(view(easyWay, -1, [0, 1])), { room: 0 });
  });

  test('a strong room is never taken, however easy its fight', () => {
    const map = [[fight([0, 1], 'easy')], [fight([0], 'easy', true), fight([0], 'even')], guardianRow()];
    assert.deepEqual(safestStep(view(map, 0, [0, 1])), { room: 1 });
    // Only strong rooms ahead: the party stops.
    const strongOnly = [[fight([0], 'easy')], [fight([0], 'easy', true)], guardianRow()];
    assert.deepEqual(safestStep(view(strongOnly, 0, [0])), { stop: 'danger' });
  });

  test('of rooms whose ways weigh the same, the first on the board', () => {
    const map = [[fight([0, 1, 2], 'easy')], [room('altar', [0]), room('spring', [0]), room('merchant', [0])], guardianRow()];
    assert.deepEqual(safestStep(view(map, 0, [0, 1, 2])), { room: 0 });
    assert.deepEqual(safestStep(view(map, 0, [1, 2])), { room: 1 });
  });

  test('stops before the guardian, at a choice waiting, after the day is over and before a deadly fight on the safest way', () => {
    const map = [[fight([0], 'easy')], [fight([0], 'easy')], guardianRow()];
    assert.deepEqual(safestStep(view(map, 1, [0])), { stop: 'guardian' });
    assert.deepEqual(safestStep(view(map, 0, [0], { pending: { kind: 'blessing' } })), { stop: 'choice' });
    assert.deepEqual(safestStep(view(map, 0, [0], { pending: { kind: 'merchant' } })), { stop: 'choice' });
    assert.deepEqual(safestStep(view(map, 0, [], { over: 'fainted' })), { stop: 'over' });
    const deadly = [[fight([0, 1], 'easy')], [fight([0], 'deadly'), fight([0], 'deadly')], guardianRow()];
    assert.deepEqual(safestStep(view(deadly, 0, [0, 1])), { stop: 'danger' });
  });
});
