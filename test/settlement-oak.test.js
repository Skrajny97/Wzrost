// The oak of the Bractwa in the Osada (DECISIONS.md, „Dąb Bractw w Osadzie”):
// what ripens its acorns and what they buy, in the engine and over the API.
// What each privilege does is test/oak-privileges.test.js. The names are
// synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { acornLines } from '../src/server/oak.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { acorn: ACORN, bonus: BONUS } = content.settlement.oak;
const POINTS = content.settlement.standings.map(({ points }) => points);
const ALL = e.oakPrivileges(content).map(({ id }) => id);

test('an order and a poster are so many percent of an acorn by their worth, a gift, trade and an event by the points of the relation', () => {
  const { orders, wanted, gifts } = content.settlement;
  const worth = [orders.reputation, orders.reputation * orders.pair.reputation, orders.weekly.reputation, wanted.reputation];
  assert.deepEqual(worth.map((one) => e.acornShare(e.worthDrops(one, content), content)), [5, 10, 25, 10]);
  assert.deepEqual([1, gifts.relation[0], gifts.relation.at(-1), 0].map((points) => e.acornShare(e.relationDrops(points, content), content)), [0.1, 1, 4, 0]);
  // By its size alone: a special order, or the week's of quality, brings no more.
  const order = { reputation: 20, special: true };
  assert.deepEqual([order, { ...order, more: [{}] }, { weekly: true, reputation: 100 }, { daily: true, reputation: 10 }].map((one) => e.plainWorth(one, content)), [10, 20, 50, 10]);
});

test('thirty privileges hang on it, six on a bough and six at the roots, each with its words and its number', () => {
  const all = e.oakPrivileges(content);
  assert.deepEqual([all.length, new Set(ALL).size], [30, 30]);
  for (const bough of [...content.settlement.brotherhoods.map(({ id }) => id), 'joints']) assert.equal(all.filter((one) => one.brotherhood === bough).length, 6, bough);
  for (const { id, power, name, text } of all) assert.ok(power > 0 && name && text, id);
  // The one for the creatures' trophies, which come only with the glade, gives way to another of the same Bractwo.
  assert.deepEqual([ALL.includes('sure-trophy'), all.find(({ id }) => id === 'big-game')?.brotherhood], [false, 'hunters']);
});

test('the drops ripen the acorns, those for the standings of before come besides, and each privilege takes one', () => {
  const at = (drops, bonus, taken = []) => e.oakAcorns({ drops, bonus }, taken, content);
  assert.deepEqual([at(2450, 0), at(2450, 3), at(2450, 3, ['more-beds', 'relist'])], [{ left: 2, share: 45 }, { left: 5, share: 45 }, { left: 3, share: 45 }]);
  assert.deepEqual([e.oakAcorns({}, null, content), at(ACORN - 1, 0), at(ACORN, 0)], [{ left: 0, share: 0 }, { left: 0, share: 99 }, { left: 1, share: 0 }]);
  // Never more acorns than there are privileges to take, and none once all are taken.
  assert.equal(at(100 * ACORN, 4, ALL.slice(0, 28)).left, 2);
  assert.deepEqual(at(100 * ACORN, 4, ALL), { left: 0, share: null });
  // More taken than there are acorns for owes nothing, and a privilege the game does not have counts for nothing.
  assert.equal(at(ACORN, 0, ALL.slice(0, 3)).left, 0);
  assert.deepEqual(e.privilegesTaken(['relist', 'sure-trophy', 'no-such'], content), ['relist']);
});

test('the acorns to start with go by the highest standing with any Bractwo before 0.8.85', () => {
  const bonus = (reputation) => e.bonusAcorns(reputation, content);
  assert.deepEqual(POINTS.map((points) => bonus({ smiths: points })), BONUS);
  assert.deepEqual([bonus(null), bonus({}), bonus({ smiths: POINTS[1] - 1 }), bonus({ hunters: 1390, herbalists: 60, merchants: 700 }), bonus({ hunters: 99999 })], [0, 0, 0, 3, 4]);
});

test('the report says how much of an acorn an event brought, from level 100 on', () => {
  const lines = (level, gives) => acornLines({ level }, gives);
  assert.deepEqual([lines(100, { relation: { tanner: 15 } }), lines(100, { relation: { tanner: 5 }, reputation: { smiths: 20 } }), lines(99, { relation: { tanner: 15 } }), lines(100, undefined), lines(100, { gold: 5 })], [['Dąb Bractw: +1,5% żołędzia.'], ['Dąb Bractw: +2,5% żołędzia.'], [], [], []]);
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
  const build = async (id, level) =>
    (await db()).prepare('INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, ?, ?, 0, 1) ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level').bind((await row()).id, id, level).run();
  // A Tablica by hand, so nothing hangs on what the day draws: the week's order of three goods, the day's of one, and one of the board of
  // two, with the other places empty (settleBoard leaves orders of today's rules as they are).
  const order = (brotherhood, reputation, [first, ...more], own = {}) => ({ ...first, ...(more.length > 0 && { more }), brotherhood, reputation, gold: 500, levelGold: 100, hours: 1, story: '', ...own });
  const good = (kind, key, count) => ({ kind, key, count, gold: 100, ...(kind === 'resource' && { rules: 2 }) });
  const board = (now = Date.now()) => {
    const hung = (period, one) => ({ period: e.questPeriod(period, now, content).key, done: false, order: one });
    const later = now + 5 * 86400000;
    return {
      slots: [{ order: { id: 1, ...order('herbalists', 20, [good('herb', 'mugwort', 8), good('fish', 'carp', 5)]), expiresAt: later } }, { readyAt: later }, { readyAt: later }],
      daily: hung('daily', order('smiths', 10, [good('resource', 'wood', 300)], { daily: true })),
      weekly: hung('weekly', order('merchants', 50, [good('dish', 'fried-carp', 12), good('herb', 'plantain', 30), good('fish', 'zander', 10)], { weekly: true })),
      delivered: 0,
      turn: 3,
    };
  };

  beforeEach(async () => {
    ({ cookie } = await signUp('dab'));
    await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET level = 120, class_level = 120, tutorial = NULL, gold = 5000, herbs = '{}'").run();
  });

  test('it stands on the board, with the acorns ripened and those for the standings of before', async () => {
    assert.deepEqual(await view().then(({ places, oak }) => [places.find(({ id }) => id === 'oak'), oak.left, oak.share, oak.leaves, oak.bonus]), [{ id: 'oak', name: 'Dąb Bractw', x: 50, y: 17, feature: 'oak' }, 0, 0, [], 0]);
    await set({ reputation: { hunters: 300, merchants: 190 }, oak: { drops: 1450 } });
    const { oak } = await view();
    assert.deepEqual([oak.left, oak.share, oak.leaves, oak.bonus], [3, 45, [], 2]);
    // Once the first is spent nothing is said of where they came from.
    assert.equal((await take('relist')).data.settlement.oak.bonus, 0);
    // The page's words of the privileges, and the menu's shortcut to it.
    const page = (await call('GET', '/api/content', { cookie })).data;
    assert.deepEqual(page.oak.boughs.flatMap(({ leaves }) => leaves.map(({ id }) => id)).sort(), [...ALL].sort());
    assert.ok(page.settlementPlaces.some(({ id }) => id === 'oak'));
  });

  test('a privilege takes an acorn, once and only while there is one', async () => {
    await set({ oak: { drops: 2 * ACORN }, relations: { tanner: 40 } });
    const first = await take('more-beds');
    assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 200));
    assert.deepEqual([first.data.leaf, first.data.settlement.oak.leaves, first.data.settlement.oak.left], ['more-beds', ['more-beds'], 1]);
    assert.deepEqual([(await take('more-beds')).data.error.code, (await take('no-such')).status, (await take('sure-trophy')).status, (await take(undefined)).status], ['already_taken', 400, 400, 400]);
    assert.equal((await take('big-game')).status, 200);
    const none = await take('relist');
    assert.deepEqual([none.status, none.data.error.code], [409, 'no_acorn']);
    // Kept with the Osada's state, whatever else changes there, and nothing of it is lost.
    assert.deepEqual([(await osada()).oak.leaves.sort(), (await osada()).oak.drops, (await osada()).relations], [['big-game', 'more-beds'], 2 * ACORN, { tanner: 40 }]);
    const [poster] = (await view()).wanted.posters;
    assert.equal((await call('POST', '/api/settlement/wanted', { cookie, body: { posterId: poster.id } })).status, 200);
    assert.deepEqual((await view()).oak.leaves.sort(), ['big-game', 'more-beds']);
  });

  test('two taps at once spend one acorn once', async () => {
    await set({ oak: { drops: ACORN } });
    const answers = await Promise.all(['more-beds', 'relist', 'shortcut'].map(take));
    assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409, 409]);
    const { oak } = await view();
    assert.deepEqual([oak.leaves.length, oak.left], [1, 0]);
  });

  test('the dot on the Osada: an acorn to spend, or a reward for a new standing with a resident', async () => {
    for (const quiet of [{}, { relations: { smith: 49, tanner: 49 }, oak: { drops: ACORN - 1 } }]) {
      await set(quiet);
      assert.equal(await waits(), false);
    }
    await set({ relations: { smith: 60 } });
    assert.equal(await waits(), true);
    assert.equal((await call('POST', '/api/settlement/brotherhoods/reward', { cookie, body: { brotherhood: 'smiths' } })).status, 200);
    assert.equal(await waits(), false);
    await set({ oak: { drops: 3 * ACORN } });
    assert.equal(await waits(), true);
    for (const leaf of ['more-beds', 'relist', 'shortcut']) assert.equal((await take(leaf)).status, 200);
    assert.equal(await waits(), false);
  });

  test('every order, poster, trade and gift says how much of an acorn it is', async () => {
    await set({ board: board() });
    const { herbalist, forge, tannery, wanted, residents, board: tablica } = await view();
    for (const { trade } of [herbalist, forge, tannery]) assert.deepEqual(trade.acorn, { today: 0, daily: 1 });
    assert.deepEqual([wanted.acorn, tablica.slots[0].order.acorn, tablica.daily.acorn, tablica.weekly.acorn], [10, 10, 5, 25]);
    assert.equal(residents.find(({ id }) => id === 'headman').gift.acorn, 1);
    await (await db()).prepare(`UPDATE characters SET herbs = '{"comfrey":1,"fern-blossom":1}'`).run();
    const { goods } = (await view()).residents.find(({ id }) => id === 'herbalist').gift;
    assert.ok(goods.length === 2 && goods.every(({ relation, acorn }) => acorn === relation / 10), JSON.stringify(goods));
    // The Targowisko's trade of a day, all with Gościwit.
    assert.deepEqual((await call('GET', '/api/market', { cookie })).data.market.trade.acorn, { today: 0, daily: 3 });
  });

  test('all of these ripen it as they said, and a paid service does not', async () => {
    const drops = async () => (await osada()).oak?.drops ?? 0;
    const post = async (path, body) => {
      const { status, data } = await call('POST', `/api/settlement/${path}`, { cookie, body });
      assert.equal(status, 200, JSON.stringify(data).slice(0, 200));
      return data;
    };
    await set({ board: board() });
    await (await db()).prepare(`UPDATE characters SET resources = '{"wood":300}', herbs = '{"comfrey":4000}', gold = 900000`).run();
    await post('deliver', { orderId: 'daily' });
    assert.equal(await drops(), 50);
    await post('residents/gift', { resident: 'headman' });
    assert.equal(await drops(), 60);
    const { sold } = await post('herbalist', { kind: 'herb', id: 'comfrey', count: 4000 });
    assert.equal(sold.points, content.settlement.herbalist.reputation.daily);
    assert.equal(await drops(), 70);
    // A mug at the Karczma raises the relation with Zbylut and brings none.
    const before = (await osada()).relations;
    await post('tavern', {});
    const { relations } = await osada();
    assert.deepEqual([relations.innkeeper - (before.innkeeper ?? 0), await drops()], [content.settlement.tavern.relationGain, 70]);
    assert.deepEqual(await view().then(({ oak }) => [oak.left, oak.share]), [0, 7]);
  });

  test('what brings the next acorn nearest: an order of the board or the day’s, the week’s, a poster and a gift, three at most', async () => {
    const hold = async (stock = {}) => (await db()).prepare('UPDATE characters SET herbs = ?, pantry = ?, resources = ?').bind(...['herbs', 'pantry', 'resources'].map((column) => JSON.stringify(stock[column] ?? {}))).run();
    const soon = async () => (await view()).oak.soon.map(({ kind, ready, acorn }) => [kind, ready, acorn]);
    // A gift, for which there is gold, never takes the place of one of these.
    await set({ board: board() });
    assert.deepEqual((await soon()).map(([kind]) => kind), ['weekly', 'order', 'wanted']);
    // Every gift of the day given, till the end of this test.
    const day = e.questPeriod('daily', Date.now(), content).key;
    await set({ board: board(), gifts: { given: Object.fromEntries(content.settlement.residents.map(({ id }) => [id, day])) } });
    const { oak, wanted } = await view();
    // Nothing at hand: the richest first. An order names all its goods, and its picture is the first one's. Of the posters an ordinary one, never the
    // harsh one, which may be too strong for the character.
    assert.deepEqual(wanted.posters.map((one) => one.harsh === true), [true, false, false, false]);
    assert.deepEqual(
      oak.soon.map(({ kind, ready, acorn, name }) => [kind, ready, acorn, name]),
      [
        ['weekly', false, 25, '12 × Smażony karp z cebulą, 30 × Babka lancetowata, 10 × Sandacz'],
        ['order', false, 10, '8 × Bylica, 5 × Karp'],
        ['wanted', false, 10, wanted.posters[1].name],
      ],
    );
    assert.deepEqual([oak.soon[0].good, oak.soon[1].good], [{ kind: 'dish', key: 'fried-carp' }, { kind: 'herb', key: 'mugwort' }]);
    // The day's order at hand comes before those that give more.
    await hold({ resources: { wood: 300 } });
    assert.deepEqual(await soon(), [['order', true, 5], ['weekly', false, 25], ['wanted', false, 10]]);
    // Two of the week's three goods are not enough; all three are.
    await hold({ herbs: { plantain: 30 }, pantry: { 'fried-carp': 12 } });
    assert.deepEqual((await soon())[0], ['weekly', false, 25]);
    assert.equal(await waits(), false);
    await hold({ herbs: { plantain: 30 }, pantry: { 'fried-carp': 12, zander: 10 }, resources: { wood: 300 } });
    assert.deepEqual(await soon(), [['weekly', true, 25], ['order', true, 5], ['wanted', false, 10]]);
    assert.equal(await waits(), true);
    // Handed over, each ripens the acorn by as much as it said, and the next one takes its tile.
    const deliver = async (orderId) => {
      const { status, data } = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId } });
      assert.equal(status, 200, JSON.stringify(data).slice(0, 200));
      return [data.settlement.oak.share, data.settlement.oak.soon.map(({ kind, ready, acorn }) => [kind, ready, acorn])];
    };
    assert.deepEqual(await deliver('daily'), [5, [['weekly', true, 25], ['order', false, 10], ['wanted', false, 10]]]);
    assert.deepEqual(await deliver('weekly'), [30, [['order', false, 10], ['wanted', false, 10]]]);
    // With the week's order done there is a place for a gift, and as it can be given at once it comes first: gold, and then a rare gem for the
    // Zaklinaczka, worth more.
    await set({ ...(await osada()), gifts: {} });
    await hold();
    assert.deepEqual((await view()).oak.soon.map(({ kind, ready, acorn, name, resident }) => [kind, ready, acorn, name, resident])[0], ['gift', true, 1, 'Bogumił', 'headman']);
    await (await db()).prepare(`UPDATE characters SET minerals = '{"emerald":1}'`).run();
    const [gift, ...others] = (await view()).oak.soon;
    assert.ok(gift.resident === 'enchantress' && gift.acorn > 1, JSON.stringify(gift));
    assert.equal(others.length, 2);
    await (await db()).prepare("UPDATE characters SET minerals = '{}', gold = 0").run();
    // In English the goods are named in English.
    const english = (await (await server.fetch('/api/settlement', { headers: { Cookie: cookie, 'X-Lang': 'en' } })).json()).settlement.oak.soon[0].name;
    assert.match(english, /^8 × [A-Z][a-z]+, 5 × [A-Z][a-z]+$/);
    assert.ok(!english.includes('Bylica'));
  });

  test('what a privilege waits for is said before it is taken and after, and with all of them nothing ripens', async () => {
    await set({ oak: { drops: 40 * ACORN } });
    // The Strażnica tracks from its 2nd level.
    assert.equal((await view()).oak.lacks['second-trail'], 'Strażnica 2. poziomu');
    assert.equal((await take('second-trail')).data.settlement.oak.lacks['second-trail'], 'Strażnica 2. poziomu');
    await build('watchtower', 1);
    assert.equal((await view()).oak.lacks['second-trail'], 'Strażnica 2. poziomu');
    await build('watchtower', 2);
    assert.equal((await view()).oak.lacks['second-trail'], undefined);
    await set({ oak: { drops: 40 * ACORN, leaves: ALL } });
    const { oak } = await view();
    assert.deepEqual([oak.left, oak.share, oak.soon, Object.keys(oak.lacks).sort()], [0, null, [], ['double-scrap', 'quick-scrap', 'second-herb', 'two-blessings']]);
  });

  test('in English', async () => {
    const english = (await (await server.fetch('/api/content', { headers: { Cookie: cookie, 'X-Lang': 'en' } })).json()).oak.boughs.flatMap(({ leaves }) => leaves);
    assert.equal(english.find(({ id }) => id === 'big-game').name, 'Big game');
    assert.ok(english.every(({ name, text }) => !/[ąćęłńóśźż]/i.test(name + text)));
  });

  test('below level 100 it sleeps, and nothing speaks of acorns; at 100 it wakes', async () => {
    const level = async (now) => (await db()).prepare('UPDATE characters SET level = ?').bind(now).run();
    await level(99);
    await set({ reputation: { smiths: POINTS[3] }, board: board(), rewarded: { smiths: 3 } });
    const asleep = await view();
    // Only when it wakes, and the acorns that wait there for the standings of before.
    assert.deepEqual(asleep.oak, { opensAt: 100, bonus: 3 });
    assert.ok(asleep.places.some(({ id }) => id === 'oak'));
    // Not a word on the orders, the posters and the trades, and no dot for an acorn.
    assert.ok(!JSON.stringify({ ...asleep, oak: null }).includes('acorn'));
    assert.equal(await waits(), false);
    const early = await take('relist');
    assert.deepEqual([early.status, early.data.error.code, early.data.error.message], [403, 'locked', 'Dąb Bractw odblokujesz na poziomie postaci 100.']);
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.features.includes('oak'), false);
    await level(100);
    assert.deepEqual([(await view()).oak.leaves, (await take('relist')).status], [[], 200]);
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.features.includes('oak'), true);
    // The System says so in the report of that level.
    const told = content.unlocksById.oak.message;
    assert.deepEqual([e.unlockMessages(100, content), e.unlockMessages(100, { ...content, features: ['oak'] })], [[], [told]]);
  });

  test('the report that brings level 100 says that it wakes', async () => {
    await (await db()).prepare('UPDATE characters SET level = 99, class_level = 99, xp = ?').bind(e.xpToNext(99, content) - 1).run();
    const { status, data } = await call('POST', '/api/hunts/quick', { cookie, body: { areaId: 'windfalls-edge' } });
    assert.equal(status, 200, JSON.stringify(data).slice(0, 200));
    assert.ok(data.report.system.includes(content.unlocksById.oak.message), JSON.stringify(data.report.system));
    assert.equal((await view()).oak.opensAt, undefined);
  });

  test('what is done below level 100 ripens nothing, then or later; the acorns for the standings of before are there at 100', async () => {
    const level = async (now) => (await db()).prepare('UPDATE characters SET level = ?, resources = ?').bind(now, JSON.stringify({ wood: 300 })).run();
    const deliver = async () => assert.equal((await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: 'daily' } })).status, 200);
    await level(99);
    await set({ reputation: { hunters: POINTS[2] }, relations: { groom: 1300 }, board: board() });
    await deliver();
    assert.equal((await call('POST', '/api/settlement/residents/gift', { cookie, body: { resident: 'headman' } })).status, 200);
    assert.deepEqual([(await osada()).oak, (await osada()).reputation], [undefined, { hunters: POINTS[2] }]);
    await level(100);
    assert.deepEqual(await view().then(({ oak }) => [oak.left, oak.share, oak.bonus]), [2, 0, 2]);
    // The next order gives as much as it says.
    await set({ ...(await osada()), board: board() });
    assert.equal((await view()).board.daily.acorn, 5);
    await deliver();
    assert.deepEqual([(await osada()).oak, (await view()).oak.share], [{ drops: 50 }, 5]);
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
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 40, tutorial = NULL, settlement = ?').bind(JSON.stringify({ before: { reputation: {} }, reputation: { smiths: 900 }, oak: { drops: 9 * ACORN, leaves: ['sixth-hunt'] } })).run();
    const { settlement } = (await call('GET', '/api/settlement', { cookie })).data;
    assert.deepEqual([settlement.oak, settlement.places.some(({ id }) => id === 'oak'), settlement.wanted.acorn, settlement.forge.trade.acorn], [undefined, false, undefined, undefined]);
    const page = (await call('GET', '/api/content', { cookie })).data;
    assert.deepEqual([page.oak, page.unlocks.some(({ id }) => id === 'oak')], [null, false]);
    assert.equal((await call('POST', '/api/settlement/oak', { cookie, body: { leaf: 'relist' } })).status, 404);
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.quickHunts.count, 5);
    assert.deepEqual(JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement).oak.leaves, ['sixth-hunt']);
  });
});
