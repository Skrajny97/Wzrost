// What fills by itself in the camp, as the page tells it (src/client/state.js):
// which answers change nothing but the stores the Zbieracz Systemu took
// (sameButStores), so that a screen in use is not drawn anew for them (app.js; a
// player, 27.12.2026: „lista zwija się sama po kilku sekundach po rozwinięciu”),
// and when the Szklarnia's herbs wait to be collected (fullBeds).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const DAY = 86400000;
const NOW = 1_798_400_000_000;

let state;
before(async () => {
  await page.ready;
  state = await import('../src/client/state.js');
});

const store = (since, amount) => ({ resource: 'wood', perHour: 60, capacity: 600, since, amount });
const character = (more = {}, camp = {}) => ({
  id: 7,
  level: 120,
  xp: 100,
  gold: 500,
  hp: 90,
  regen: { hp: 90, since: NOW, perMinute: 1 },
  timePoints: 3,
  resources: { wood: 10, stone: 4 },
  meal: { id: 'zurek', left: 200 },
  pantry: [{ id: 'zurek', count: 3 }],
  serverTime: NOW,
  camp: {
    level: 9,
    buildings: [{ id: 'sawmill', level: 9, production: store(NOW, 0) }, { id: 'greenhouse', level: 5 }],
    cornerstone: { name: 'Kamień', spirit: { goods: [{ id: 'wood', have: 10 }] } },
    collector: { owned: true, everySeconds: 60 },
    ...camp,
  },
  ...more,
});

describe('an answer that changes nothing but what fills by itself', () => {
  test('a round of the Zbieracz Systemu, the HP at rest and the Punkty Czasu are such a change', () => {
    const later = character(
      { serverTime: NOW + 60000, gold: 540, resources: { wood: 11, stone: 5 }, hp: 91, regen: { hp: 91, since: NOW + 60000, perMinute: 1 }, timePoints: 4 },
      { buildings: [{ id: 'sawmill', level: 9, production: store(NOW + 60000, 0) }, { id: 'greenhouse', level: 5 }], cornerstone: { name: 'Kamień', spirit: { goods: [{ id: 'wood', have: 11 }] } } },
    );
    assert.equal(state.sameButStores(character(), later), true);
  });

  test('anything else is a change of its own, and so is a character changed in its place', () => {
    const before = character();
    for (const more of [{ xp: 101 }, { pantry: [{ id: 'zurek', count: 2 }] }, { meal: null }, { level: 121 }, { activity: { kind: 'hunt' } }]) {
      assert.equal(state.sameButStores(before, character(more)), false, JSON.stringify(more));
    }
    assert.equal(state.sameButStores(before, character({}, { buildings: [{ id: 'sawmill', level: 10, production: store(NOW, 0) }, { id: 'greenhouse', level: 5 }] })), false, 'a build done');
    assert.equal(state.sameButStores(before, before), false);
    assert.equal(state.sameButStores(null, before), false);
  });
});

describe('the herbs of the Szklarnia that wait', () => {
  const herb = (id, days) => ({ herb: id, perDay: 24, limit: 24.5, capacity: 24, since: NOW - days * DAY });
  const with_ = (greenhouse, owned = false) => character({}, { collector: { owned }, buildings: [{ id: 'greenhouse', level: 5, greenhouse }] });

  test('once their store is full, the first herb and the second one, and none with the Zbieracz', () => {
    const beds = (first, second, owned) => state.fullBeds(with_({ current: first, second: second && { slower: 4, current: second } }, owned), NOW);
    assert.deepEqual(beds(herb('sage', 0.99), null), []);
    assert.deepEqual(beds(herb('sage', 1), null), [{ herb: 'sage', second: false }]);
    assert.deepEqual(beds(herb('sage', 0.5), herb('mint', 2)), [{ herb: 'mint', second: true }]);
    assert.deepEqual(beds(herb('sage', 2), herb('mint', 2)).length, 2);
    assert.deepEqual(beds(herb('sage', 2), herb('mint', 2), true), []);
    assert.deepEqual(beds(null, null), []);
  });

  test('a camp without a Szklarnia has none', () => {
    assert.deepEqual(state.fullBeds(character({}, { collector: null, buildings: [] }), NOW), []);
  });
});
