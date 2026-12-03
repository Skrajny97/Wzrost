// The effects of actions in the game's other modules (GAME_FX, a mock-up
// for the author; src/client/game-fx.js; DECISIONS.md, "Efekty w innych
// modułach"): the page learns of them from the game's content only where
// they are on, and what each effect shows is worked out from the answers
// (src/client/game-fx-plan.js).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { anvilEffect, bossBlow, claimedQuests, storeEffect } from '../src/client/game-fx-plan.js';
import { useServer } from './helpers/server.js';

for (const [vars, on] of [
  [{}, false],
  [{ GAME_FX: 'on' }, true],
]) {
  describe(`the other modules' effects with ${JSON.stringify(vars)}`, () => {
    const { call } = useServer(vars);
    test(on ? 'are on for the page' : 'are off for the page', async () => {
      const { status, data } = await call('GET', '/api/content');
      assert.equal(status, 200);
      assert.equal(data.gameFx, on);
    });
  });
}

test("a try on the Kowadło: an upgrade done, a failure with the level lost or kept, nothing where the item broke", () => {
  assert.deepEqual(anvilEffect({ result: 'success', from: 2, to: 3 }), { kind: 'success', from: 2, to: 3, dropped: false });
  assert.deepEqual(anvilEffect({ result: 'failure', from: 3, to: 2 }), { kind: 'failure', from: 3, to: 2, dropped: true });
  assert.deepEqual(anvilEffect({ result: 'failure', from: 3, to: 3, kept: true }), { kind: 'failure', from: 3, to: 3, dropped: false });
  assert.equal(anvilEffect({ result: 'broken', from: 5, to: 5 }), null);
  assert.equal(anvilEffect(null), null);
});

test("a store of the Obóz: its resource into its count over the board, the Staw Midasa's gold not; nothing for nothing gathered", () => {
  assert.deepEqual(storeEffect({ resource: 'wood', amount: 180 }, 1200), { resource: 'wood', amount: 180, from: 1200, to: 1380, into: true });
  assert.deepEqual(storeEffect({ resource: 'gold', amount: 240 }, 5000), { resource: 'gold', amount: 240, from: 5000, to: 5240, into: false });
  assert.deepEqual(storeEffect({ resource: 'stone', amount: 10 }), { resource: 'stone', amount: 10, from: 0, to: 10, into: true });
  assert.equal(storeEffect({ resource: 'wood', amount: 0 }, 1200), null);
  assert.equal(storeEffect(null, 1200), null);
});

describe("the narrator's rewards taken", () => {
  const period = (claimed, opened = false) => ({ quests: [0, 1, 2, 3].map((index) => ({ index, claimed: claimed.includes(index) })), chest: { opened } });

  test('the quests taken by the action, in their places on the list', () => {
    assert.deepEqual(claimedQuests(period([0]), period([0, 2])), { places: [2], chest: false });
    assert.deepEqual(claimedQuests(period([]), period([1, 2, 3])), { places: [1, 2, 3], chest: false });
  });

  test("a place on the list, not the quest's number, where the list is in another order", () => {
    const before = { quests: [{ index: 3, claimed: false }, { index: 1, claimed: false }], chest: { opened: false } };
    const after = { quests: [{ index: 3, claimed: true }, { index: 1, claimed: false }], chest: { opened: false } };
    assert.deepEqual(claimedQuests(before, after), { places: [0], chest: false });
  });

  test('the chest opened with them, or on its own', () => {
    assert.deepEqual(claimedQuests(period([0, 1, 2]), period([0, 1, 2, 3], true)), { places: [3], chest: true });
    assert.deepEqual(claimedQuests(period([0, 1, 2, 3]), period([0, 1, 2, 3], true)), { places: [], chest: true });
  });

  test('nothing where nothing was taken, nor without the period before or after', () => {
    assert.equal(claimedQuests(period([0]), period([0])), null);
    assert.equal(claimedQuests(null, period([0])), null);
    assert.equal(claimedQuests(period([0]), null), null);
  });
});

describe('a blow on the Postrach Krainy or the Bestia Gildii', () => {
  test('a Cios: its damage and the bar before and after it, from the blow alone', () => {
    assert.deepEqual(bossBlow({ hp: 600, maxHp: 1000 }, { damage: 150 }), {
      kind: 'strike',
      damage: 150,
      from: 0.75,
      to: 0.6,
      hp: { from: 750, to: 600 },
      fell: false,
    });
  });

  test('a Podcięcie in its own kind', () => {
    assert.equal(bossBlow({ hp: 600, maxHp: 1000 }, { kind: 'undercut', damage: 75 }).kind, 'undercut');
  });

  test('the blow that felled it, the bar from no more than full', () => {
    const blow = bossBlow({ hp: 0, maxHp: 1000 }, { damage: 4000, fell: true });
    assert.equal(blow.fell, true);
    assert.equal(blow.from, 1);
    assert.equal(blow.to, 0);
    assert.deepEqual(blow.hp, { from: 1000, to: 0 });
  });

  test('nothing without the bar or the attack', () => {
    assert.equal(bossBlow(null, { damage: 10 }), null);
    assert.equal(bossBlow({ hp: 10, maxHp: 100 }, null), null);
  });
});
