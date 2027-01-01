// The Pustelnik's Komora Czasu and the price of his Punkty Czasu (#548).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chamberEntries, chamberHours, chamberReady, chamberRefusal, chamberSkip, chamberTaken, putInChamber, timePointPrice, exploringHourGold } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const HOUR = 3600000;
const item = (rarity, bound = true) => ({ base: 'sword', slot: 'weapon', level: 50, rarity, affixes: [], ...(bound && { bound: true }) });

test('each rarity lies in the chamber for the hours the author gave', () => {
  const hours = Object.fromEntries(content.rarities.map((rarity) => [rarity.id, chamberHours(rarity.id, content)]));
  assert.deepEqual(hours, { common: 6, rare: 12, unique: 18, epic: 24, legendary: 48, mythic: 96, divine: 168 });
  assert.equal(chamberHours('nothing', content), null);
});

test('only an item bound to the account goes in, while a place is free', () => {
  assert.equal(chamberRefusal([], item('epic', false), content), 'not_bound');
  // One the Pustelnik brought down to a lower level stays with the account for good (4043).
  assert.equal(chamberRefusal([], { ...item('epic', true), lowered: [{ level: 90, upgrade: 0, stars: 0 }] }, content), 'lowered');
  assert.equal(chamberRefusal([], { ...item('epic', true), wheel: true }, content), 'wheel');
  assert.equal(chamberRefusal([], item('epic'), content), null);
  assert.equal(chamberRefusal([], { ...item('epic'), rarity: 'nothing' }, content), 'unknown_rarity');
  let entries = [];
  for (let id = 1; id <= content.settlement.hermit.chamber.places; id += 1) entries = putInChamber(entries, id, item('common'), 0, content);
  assert.equal(chamberRefusal(entries, item('common'), content), 'chamber_full');
});

test('the binding comes off only once the time is up', () => {
  const now = 1_000_000;
  const [entry] = putInChamber([], 7, item('legendary'), now, content);
  assert.deepEqual({ id: entry.id, since: entry.since, until: entry.until }, { id: 7, since: now, until: now + 48 * HOUR });
  assert.deepEqual(chamberTaken(entry, now + 47 * HOUR), { item: item('legendary'), unbound: false });
  const taken = chamberTaken(entry, now + 48 * HOUR);
  assert.equal(taken.unbound, true);
  assert.equal('bound' in taken.item, false);
  assert.equal(taken.item.rarity, 'legendary');
  assert.equal(chamberReady([entry], now + 47 * HOUR), false);
  assert.equal(chamberReady([entry], now + 48 * HOUR), true);
});

test('Punkty Czasu move the end back a minute each, at once when all are paid', () => {
  const now = 0;
  const [entry] = putInChamber([], 1, item('common'), now, content);
  assert.deepEqual(chamberSkip(entry, now, 60), { minutes: 360, spent: 60, until: 5 * HOUR });
  assert.deepEqual(chamberSkip(entry, now, 1000), { minutes: 360, spent: 360, until: now });
  assert.deepEqual(chamberSkip(entry, now + 6 * HOUR - 30000, 5), { minutes: 1, spent: 1, until: now + 6 * HOUR - 30000 });
  assert.equal(chamberSkip(entry, now, 0).spent, 0);
});

test('entries that are not ones are dropped', () => {
  assert.deepEqual(chamberEntries(null), []);
  assert.deepEqual(chamberEntries([{ id: 1 }, { id: 2, item: {}, since: 0, until: 1 }, 'x']), [{ id: 2, item: {}, since: 0, until: 1 }]);
});

test('a Punkt Czasu costs more the higher the character, never under the minimum', () => {
  const { hours, minGold } = content.settlement.hermit.timePoints;
  assert.equal(timePointPrice(1, content), Math.max(minGold, Math.round(hours * exploringHourGold(1, content))));
  assert.equal(timePointPrice(1, content), minGold);
  const prices = [10, 50, 100, 150, 200, 300, 450].map((level) => timePointPrice(level, content));
  for (let i = 1; i < prices.length; i += 1) assert.ok(prices[i] > prices[i - 1], `price at step ${i}`);
  // About the 3000 gold everyone paid before at level 150.
  assert.ok(prices[3] > 2500 && prices[3] < 3500, String(prices[3]));
});
