// „Idź dalej sam” in the Labirynt (1492 A, the author's choice, 5.12.2026;
// src/client/labyrinth-walk.js): the room the party goes into next on its
// own, the first of the safest way to the level's guardian (any number of
// easy fights lighter than one even, any number of even ones lighter than
// one deadly, a room without a fight weighing nothing, a strong room never
// taken), and the stops: a choice waiting, the day over, the guardian next,
// and a deadly fight or a strong room on the safest way. From the
// character's level 100 the whole walk (#391, the author, 16.12.2026):
// the guardian and a deadly fight on the safest way entered too, the
// blessing of the data's order taken, the merchant's healing bought while
// a fighter is wounded and its blessing while the gold is there, and a stop
// only when the day's Labirynt is over.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { bestBlessing, partyWounded, safestStep, wholeStep } from '../src/client/labyrinth-walk.js';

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

describe('„Idź dalej sam” through the whole Labirynt (#391)', () => {
  const rules = { whole: true, blessings: ['breath', 'common-cause', 'might'], healBelow: 0.6 };
  const fighters = (...shares) => shares.map((share) => ({ hp: share * 100, maxHp: 100 }));
  const merchant = (fields = {}) => ({ kind: 'merchant', choices: [], heal: false, blessing: false, prices: { heal: 500, blessing: 1000 }, ...fields });
  const choiceOf = (...ids) => ({ kind: 'blessing', choices: ids.map((id) => ({ id })) });

  test('the guardian is entered, and a deadly fight when the safest way goes through one; a strong room still never', () => {
    const map = [[fight([0], 'easy')], [fight([0], 'easy')], guardianRow()];
    assert.deepEqual(safestStep(view(map, 1, [0]), true), { room: 0 });
    assert.deepEqual(wholeStep(view(map, 1, [0], { walk: rules }), 0), { room: 0 });
    const deadly = [[fight([0, 1], 'easy')], [fight([0], 'deadly'), fight([0], 'deadly')], guardianRow()];
    assert.deepEqual(wholeStep(view(deadly, 0, [0, 1], { walk: rules }), 0), { room: 0 });
    // The deadly way only when no other is lighter.
    const around = [[fight([0, 1], 'easy')], [fight([0], 'deadly'), fight([0], 'even')], guardianRow()];
    assert.deepEqual(wholeStep(view(around, 0, [0, 1], { walk: rules }), 0), { room: 1 });
    const strong = [[fight([0, 1], 'easy')], [fight([0], 'easy', true), fight([0], 'deadly')], guardianRow()];
    assert.deepEqual(wholeStep(view(strong, 0, [0, 1], { walk: rules }), 0), { room: 1 });
    const strongOnly = [[fight([0], 'easy')], [fight([0], 'easy', true)], guardianRow()];
    assert.deepEqual(wholeStep(view(strongOnly, 0, [0], { walk: rules }), 0), { stop: 'danger' });
  });

  test('the blessing first in the order of those offered; the first offered when none of them is', () => {
    assert.equal(bestBlessing([{ id: 'might' }, { id: 'common-cause' }, { id: 'mist' }], rules.blessings), 'common-cause');
    assert.equal(bestBlessing([{ id: 'mist' }, { id: 'ward' }], rules.blessings), 'mist');
    const map = [[fight([0], 'easy')], guardianRow()];
    assert.deepEqual(wholeStep(view(map, 0, [], { pending: choiceOf('might', 'breath', 'mist'), walk: rules }), 0), { blessing: 'breath' });
    // The merchant's choice bought: the blessing first, then on.
    assert.deepEqual(wholeStep(view(map, 0, [], { pending: merchant({ blessing: true, choices: [{ id: 'mist' }, { id: 'might' }] }), walk: rules }), 0), { blessing: 'might' });
  });

  test('at the merchant: the healing while a fighter has less than healBelow of its HP and the gold is there, then the choice of a blessing, then on', () => {
    const map = [[room('merchant', [0])], guardianRow()];
    const at = (pending, hp, gold) => wholeStep(view(map, 0, [], { pending, fighters: hp, walk: rules }), gold);
    assert.deepEqual(at(merchant(), fighters(1, 0.5), 2000), { buy: 'heal' });
    // A fallen companion counts as wounded.
    assert.deepEqual(at(merchant(), fighters(1, 0), 2000), { buy: 'heal' });
    // Healthy enough: no healing, the blessing still.
    assert.deepEqual(at(merchant(), fighters(1, 0.6), 2000), { buy: 'blessing' });
    assert.deepEqual(at(merchant({ heal: true }), fighters(0.2), 2000), { buy: 'blessing' });
    // Not enough gold for the healing: the blessing if it is enough for that.
    assert.deepEqual(at(merchant(), fighters(0.2), 400), { leave: true });
    assert.deepEqual(at(merchant({ prices: { heal: 500, blessing: 300 } }), fighters(0.2), 400), { buy: 'blessing' });
    assert.deepEqual(at(merchant({ heal: true, blessing: true }), fighters(0.2), 9999), { leave: true });
    assert.equal(partyWounded(view(map, 0, [], { fighters: fighters(1, 0.59), walk: rules })), true);
    assert.equal(partyWounded(view(map, 0, [], { fighters: fighters(1, 0.6), walk: rules })), false);
  });

  test('stops only when the day\'s Labirynt is over', () => {
    const map = [[fight([0], 'easy')], guardianRow()];
    assert.deepEqual(wholeStep(view(map, 0, [], { over: 'fainted', pending: choiceOf('might'), walk: rules }), 0), { stop: 'over' });
    assert.deepEqual(wholeStep(view(map, 1, [], { over: 'done', walk: rules }), 0), { stop: 'over' });
    // A choice of an unknown kind waits for the player.
    assert.deepEqual(wholeStep(view(map, 0, [], { pending: { kind: 'other', choices: [] }, walk: rules }), 0), { stop: 'choice' });
  });
});
