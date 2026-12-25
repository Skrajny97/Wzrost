// The oak of the Bractwa in the Osada (DECISIONS.md, „Dąb Bractw w Osadzie”):
// what ripens its acorns and what they buy, in the engine and over the API.
// What each privilege does is test/oak-privileges.test.js. The names are
// synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { acorn: POINTS } = content.settlement.oak;
const ALL = e.oakPrivileges(content).map(({ id }) => id);

test('reputation is so many percent of an acorn, the same for every place that gives it', () => {
  const { orders, wanted } = content.settlement;
  assert.deepEqual([orders.reputation, orders.weekly.reputation, wanted.reputation].map((points) => e.acornShare(points, content)), [5, 25, 10]);
  // A trade's few points to a tenth of a percent, a whole acorn and nothing.
  assert.deepEqual([1, 5, 15, 200, 0].map((points) => e.acornShare(points, content)), [0.5, 2.5, 7.5, 100, 0]);
});

test('thirty privileges hang on it, six on a bough and six at the roots, each with its words and its number', () => {
  const all = e.oakPrivileges(content);
  assert.deepEqual([all.length, new Set(ALL).size], [30, 30]);
  for (const bough of [...content.settlement.brotherhoods.map(({ id }) => id), 'joints']) assert.equal(all.filter((one) => one.brotherhood === bough).length, 6, bough);
  for (const { id, power, name, text } of all) assert.ok(power > 0 && name && text, id);
  // The one for the creatures' trophies, which come only with the glade, gives way to another of the same Bractwo.
  assert.deepEqual([ALL.includes('sure-trophy'), all.find(({ id }) => id === 'big-game')?.brotherhood], [false, 'hunters']);
});

test('the reputation with the four Bractwa together ripens the acorns, and each privilege takes one', () => {
  const reputation = { hunters: 1490, herbalists: 320, smiths: 900, merchants: 70 };
  assert.deepEqual(e.oakAcorns(reputation, [], content), { left: 13, share: 90 });
  assert.deepEqual(e.oakAcorns(reputation, ['more-beds', 'relist'], content), { left: 11, share: 90 });
  assert.deepEqual([e.oakAcorns({}, [], content), e.oakAcorns(null, null, content), e.oakAcorns({ smiths: POINTS - 1 }, null, content)], [{ left: 0, share: 0 }, { left: 0, share: 0 }, { left: 0, share: 99 }]);
  assert.deepEqual(e.oakAcorns({ smiths: POINTS / 2, merchants: POINTS / 2 }, [], content), { left: 1, share: 0 });
  // Never more acorns than there are privileges to take, and none once all are taken.
  assert.equal(e.oakAcorns({ hunters: 100 * POINTS }, ALL.slice(0, 28), content).left, 2);
  assert.deepEqual(e.oakAcorns({ hunters: 100 * POINTS }, ALL, content), { left: 0, share: null });
  // More taken than there are acorns for (a privilege of before) owes nothing, and one the game does not have counts for nothing.
  assert.equal(e.oakAcorns({ hunters: POINTS }, ALL.slice(0, 3), content).left, 0);
  assert.deepEqual(e.privilegesTaken(['relist', 'sure-trophy', 'no-such'], content), ['relist']);
});

describe('the oak over the API', () => {
  const { server, call, db, signUp } = useServer({ SETTLEMENT: 'on', ENGLISH: 'on' });
  let cookie;
  const row = async () => (await db()).prepare('SELECT * FROM characters').first();
  const osada = async () => JSON.parse((await row()).settlement ?? '{}');
  const set = async (settlement) => (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify(settlement)).run();
  const view = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement;
  const waits = async () => (await call('GET', '/api/character', { cookie })).data.character.settlementWaiting;
  const take = (leaf) => call('POST', '/api/settlement/oak', { cookie, body: { leaf } });

  beforeEach(async () => {
    ({ cookie } = await signUp('dab'));
    await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET level = 40, class_level = 40, tutorial = NULL, gold = 5000, herbs = '{}'").run();
  });

  test('it stands on the board, with the acorns the reputation of before has ripened', async () => {
    assert.deepEqual(await view().then(({ places, oak }) => [places.find(({ id }) => id === 'oak'), oak.left, oak.share, oak.leaves]), [{ id: 'oak', name: 'Dąb Bractw', x: 50, y: 17, feature: 'oak' }, 0, 0, []]);
    await set({ reputation: { hunters: 300, merchants: 190 } });
    const { oak } = await view();
    assert.deepEqual([oak.left, oak.share, oak.leaves], [2, 45, []]);
    // The page's words of the privileges, and the menu's shortcut to it.
    const page = (await call('GET', '/api/content', { cookie })).data;
    assert.deepEqual(page.oak.boughs.flatMap(({ leaves }) => leaves.map(({ id }) => id)).sort(), [...ALL].sort());
    assert.ok(page.settlementPlaces.some(({ id }) => id === 'oak'));
  });

  test('a privilege takes an acorn, once and only while there is one', async () => {
    await set({ reputation: { smiths: 2 * POINTS }, relations: { wszebor: 40 } });
    const first = await take('more-beds');
    assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 200));
    assert.deepEqual([first.data.leaf, first.data.settlement.oak.leaves, first.data.settlement.oak.left], ['more-beds', ['more-beds'], 1]);
    assert.deepEqual([(await take('more-beds')).data.error.code, (await take('no-such')).status, (await take('sure-trophy')).status, (await take(undefined)).status], ['already_taken', 400, 400, 400]);
    assert.equal((await take('big-game')).status, 200);
    const none = await take('relist');
    assert.deepEqual([none.status, none.data.error.code], [409, 'no_acorn']);
    // Kept with the Osada's state, whatever else changes there, and nothing of it is lost.
    assert.deepEqual([(await osada()).oak.leaves.sort(), (await osada()).relations], [['big-game', 'more-beds'], { wszebor: 40 }]);
    const [poster] = (await view()).wanted.posters;
    assert.equal((await call('POST', '/api/settlement/wanted', { cookie, body: { posterId: poster.id } })).status, 200);
    assert.deepEqual((await view()).oak.leaves.sort(), ['big-game', 'more-beds']);
  });

  test('two taps at once spend one acorn once', async () => {
    await set({ reputation: { smiths: POINTS } });
    const answers = await Promise.all(['more-beds', 'relist', 'shortcut'].map(take));
    assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409, 409]);
    const { oak } = await view();
    assert.deepEqual([oak.leaves.length, oak.left], [1, 0]);
  });

  test('the dot on the Osada: an acorn to spend, or a reward for a new standing', async () => {
    const quiet = { reputation: { smiths: 49 }, rewarded: {} };
    await set(quiet);
    assert.equal(await waits(), false);
    await set({ reputation: { smiths: 49, hunters: 49, herbalists: 49, merchants: 49 } });
    assert.equal(await waits(), false);
    await set({ reputation: { smiths: 60 } });
    assert.equal(await waits(), true);
    assert.equal((await call('POST', '/api/settlement/brotherhoods/reward', { cookie, body: { brotherhood: 'smiths' } })).status, 200);
    assert.equal(await waits(), false);
    await set({ reputation: { smiths: 700 }, rewarded: { smiths: 3 } });
    assert.equal(await waits(), true);
    for (const leaf of ['more-beds', 'relist', 'shortcut']) assert.equal((await take(leaf)).status, 200);
    assert.equal(await waits(), false);
  });

  test('every place that gives reputation says how much of an acorn it is', async () => {
    const { herbalist, forge, tannery, wanted, oak } = await view();
    for (const { trade } of [herbalist, forge, tannery]) assert.deepEqual(trade.acorn, { today: 0, daily: 5 });
    assert.equal(wanted.acorn, 10);
    // What brings the next one nearest: the week's order, one of the board and a poster, the richest first.
    assert.deepEqual(oak.soon.map(({ kind, acorn }) => [kind, acorn]), [['weekly', 25], ['wanted', 10], ['order', 5]]);
    // One whose goods are at hand comes first.
    const { board } = await osada();
    const order = board.slots.map((slot) => slot.order).find(Boolean);
    const column = { herb: 'herbs', potion: 'potions', material: 'materials', resource: 'resources', part: 'parts', fish: 'pantry', crop: 'pantry', dish: 'pantry', mineral: 'minerals' }[order.kind];
    if (column && !order.key.startsWith('any:')) {
      await (await db()).prepare(`UPDATE characters SET ${column} = ?`).bind(JSON.stringify({ [order.key]: order.count })).run();
      assert.deepEqual((await view()).oak.soon.slice(0, 1).map(({ kind, ready }) => [kind, ready]), [['order', true]]);
      const before = (await view()).oak.share;
      assert.equal((await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } })).status, 200);
      assert.equal((await view()).oak.share - before, e.acornShare(order.reputation, content));
    }
  });

  test('what a privilege waits for is said before it is taken, and with all of them nothing ripens', async () => {
    await set({ reputation: { smiths: 40 * POINTS } });
    assert.equal((await view()).oak.lacks['second-trail'], 'Strażnica');
    assert.equal((await take('second-trail')).data.settlement.oak.lacks['second-trail'], undefined);
    await set({ reputation: { smiths: 40 * POINTS }, oak: { leaves: ALL } });
    const { oak } = await view();
    assert.deepEqual([oak.left, oak.share, oak.soon, oak.lacks], [0, null, [], {}]);
  });

  test('in English', async () => {
    const english = (await (await server.fetch('/api/content', { headers: { Cookie: cookie, 'X-Lang': 'en' } })).json()).oak.boughs.flatMap(({ leaves }) => leaves);
    assert.equal(english.find(({ id }) => id === 'big-game').name, 'Big game');
    assert.ok(english.every(({ name, text }) => !/[ąćęłńóśźż]/i.test(name + text)));
  });

  test('below its level the Osada answers nothing of it', async () => {
    await (await db()).prepare('UPDATE characters SET level = 12').run();
    assert.equal((await take('relist')).status, 403);
  });
});

describe('where the glade has the oak', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', BROTHERHOODS: 'on' });
  test('the Osada has none of its own, and what was taken there waits', async () => {
    const { cookie } = await signUp('dab');
    await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 40, tutorial = NULL, settlement = ?').bind(JSON.stringify({ before: { reputation: {} }, reputation: { smiths: 900 }, oak: { leaves: ['sixth-hunt'] } })).run();
    const { settlement } = (await call('GET', '/api/settlement', { cookie })).data;
    assert.deepEqual([settlement.oak, settlement.places.some(({ id }) => id === 'oak'), settlement.wanted.acorn, settlement.forge.trade.acorn], [undefined, false, null, undefined]);
    assert.equal((await call('GET', '/api/content', { cookie })).data.oak, null);
    assert.equal((await call('POST', '/api/settlement/oak', { cookie, body: { leaf: 'relist' } })).status, 404);
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.quickHunts.count, 5);
    assert.deepEqual(JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement).oak.leaves, ['sixth-hunt']);
  });
});
