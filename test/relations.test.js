// One kind of relation: with the residents of the Osada (DECISIONS.md, „Jedne relacje: z mieszkańcami”; src/server/relations.js). Each of the
// four Bractwa speaks through the resident of its trade, so its perks and rewards go by the relation with them; the reputation of before counts
// as at least that relation, and nothing adds to it any more. Where the glade is on each Bractwo keeps a reputation of its own besides. The
// names are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { osadaOf, perksBy, pointsWith } from '../src/server/fresh-start.js';
import { afterEvent, afterGift, afterOrder, afterTrade, relationNow, tradeGain, withRelation } from '../src/server/relations.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { settlement } = content;
const POINTS = settlement.standings.map(({ points }) => points);
const row = (stored, level = 60) => ({ id: 7, level, settlement: JSON.stringify(stored) });

test('each Bractwo has a resident who speaks for it, of its own trade', () => {
  assert.deepEqual(Object.fromEntries(settlement.brotherhoods.map(({ id, resident }) => [id, resident])), { herbalists: 'herbalist', smiths: 'smith', hunters: 'tanner', merchants: 'merchant' });
  for (const { id, brotherhood, resident } of [settlement.herbalist, settlement.forge, settlement.tannery, settlement.market].map((place) => ({ ...place, id: place.brotherhood }))) assert.equal(settlement.brotherhoods.find((one) => one.id === id).resident, resident, brotherhood);
});

test('nobody loses a standing: the relation is at least the reputation of before, however often it is read', () => {
  const stored = { relations: { herbalist: 900, smith: 10, headman: 3 }, reputation: { herbalists: 320, smiths: 900, hunters: 1490 } };
  const read = osadaOf(row(stored));
  assert.deepEqual(read.relations, { herbalist: 900, smith: 900, headman: 3, tanner: 1490 });
  assert.deepEqual([read.reputation, osadaOf(row(read)).relations], [stored.reputation, read.relations]);
  assert.deepEqual(pointsWith(read), { herbalists: 900, smiths: 900, hunters: 1490, merchants: 0 });
  assert.deepEqual(perksBy(read), pointsWith(read));
  // A character that never had any, and one from the glade's hour, whose points of before count too.
  assert.deepEqual([osadaOf(row({})), osadaOf(row({ relations: { smith: 4 } })).relations], [{}, { smith: 4 }]);
  assert.deepEqual(osadaOf(row({ before: { reputation: { smiths: 700 } }, reputation: { smiths: 30 }, relations: { smith: 720 } })).relations, { smith: 730 });
});

test('an order and a poster add to no Bractwo, trade and an event raise the relation with the resident', () => {
  const stored = { relations: { tanner: 5 }, reputation: { hunters: 60 } };
  const day = { points: 4, reputation: 5 };
  assert.equal(afterOrder(row(stored), stored, 10, { hunters: 10 }), stored);
  assert.deepEqual(afterTrade(row(stored), stored, settlement.tannery, day), { relations: { tanner: 10 }, reputation: { hunters: 60 } });
  // The answer tells what was added, the week's share too.
  assert.equal(tradeGain(day), 5);
  assert.deepEqual(afterTrade(row(stored), stored, settlement.market, day, { stall: false }).relations, { tanner: 5, merchant: 5 });
  assert.deepEqual(afterGift(row(stored), stored, 'groom', 10).relations, { tanner: 5, groom: 10 });
  assert.deepEqual(afterEvent(row(stored), stored, { relation: { herbalist: 5, tanner: 1 }, reputation: { hunters: 15 } }), { relations: { tanner: 21, herbalist: 5 }, reputation: { hunters: 60 } });
});

test('from level 100 on orders, trade, gifts and events ripen the oak’s acorns besides, but a service does not', () => {
  const stored = { relations: {}, oak: { drops: 5, leaves: ['relist'] } };
  const old = row(stored, 100);
  const drops = (next) => (next.oak.drops - 5) / content.settlement.oak.relation;
  assert.deepEqual(afterOrder(old, stored, 20, { hunters: 40 }).oak, { drops: 5 + 20 * content.settlement.oak.worth, leaves: ['relist'] });
  assert.deepEqual([drops(afterTrade(old, stored, settlement.tannery, { points: 4, reputation: 5 })), drops(afterGift(old, stored, 'groom', 10)), drops(afterEvent(old, stored, { relation: { herbalist: 5 }, reputation: { hunters: 15 } }))], [5, 10, 20]);
  assert.equal(drops(withRelation(old, stored, { hermit: 10 }, 0)), 0);
  assert.equal(drops(afterGift(row(stored, 99), stored, 'groom', 10)), 0);
});

test('a service raises the relation, with the week’s share of it made whole fairly', () => {
  const now = Date.UTC(2026, 11, 26, 11);
  assert.deepEqual(withRelation(row({}), {}, { hermit: 10 }, now).relations, { hermit: 10 });
  // The guild's patron of the week, whose share of it counts as a week's.
  const gods = content.guilds.shrine.gods.filter((god) => god.effects?.some((effect) => effect.kind === 'reputation'));
  for (const god of gods) {
    const blessed = { ...row({}), guild_patron: JSON.stringify({ god: god.id, week: e.questPeriod('weekly', now, content).key }) };
    const { value } = god.effects.find((effect) => effect.kind === 'reputation');
    const gains = Array.from({ length: 400 }, (_, i) => relationNow(blessed, 10, now + i, 'x'));
    assert.ok(Math.abs(gains.reduce((sum, gain) => sum + gain, 0) / 400 - 10 * (1 + value / 100)) < 0.2, god.id);
  }
});

const signedIn = async ({ call, db, signUp }) => {
  const { cookie } = await signUp('relacja');
  await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
  await (await db()).prepare("UPDATE characters SET level = 60, class_level = 60, tutorial = NULL, gold = 5000, herbs = '{\"comfrey\":900}'").run();
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement ?? '{}');
  const set = async (osada) => (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify(osada)).run();
  const get = async (path) => (await call('GET', path, { cookie })).data;
  const post = (path, body) => call('POST', path, { cookie, body });
  return { stored, set, get, post, view: async () => (await get('/api/settlement')).settlement };
};
// A special order of one good on the board's first place, worth twice an ordinary one.
const board = (more = {}) => ({
  slots: [{ order: { id: 1, kind: 'herb', key: 'comfrey', count: 5, gold: 700, levelGold: 400, hours: 1, brotherhood: 'herbalists', reputation: 20, special: true, story: '', ...more, expiresAt: Date.now() + 5 * 86400000 } }, { readyAt: Date.now() + 86400000 }, { readyAt: Date.now() + 86400000 }],
  delivered: 0,
  turn: 3,
});

describe('the relations over the API', () => {
  const server = useServer({ SETTLEMENT: 'on' });
  let player;
  beforeEach(async () => (player = await signedIn(server)));

  test('the perks, the prices and the rewards of a Bractwo go by the relation with its resident', async () => {
    await player.set({ relations: { smith: POINTS[3], tanner: POINTS[1] } });
    const shown = await player.view();
    const [, smiths, hunters, merchants] = shown.brotherhoods;
    assert.deepEqual([smiths.resident, smiths.points, smiths.standing.name, hunters.standing.name, merchants.points], ['smith', POINTS[3], 'Zaufany', 'Znajomy', 0]);
    assert.equal(shown.forge.discount, settlement.forge.discount[3]);
    assert.deepEqual(smiths.perks.now, e.brotherhoodPerks(settlement.brotherhoods[1], 3, content));
    // The rewards of the standings reached wait, and what the next one will bring is known.
    assert.deepEqual([smiths.reward.standings, hunters.reward.standings, merchants.reward], [['Znajomy', 'Stały klient', 'Zaufany'], ['Znajomy'], null]);
    const goods = (reward) => reward.map(({ kind, count }) => [kind, count]);
    assert.deepEqual(goods(smiths.nextReward), [['systemPoints', settlement.standingRewards.systemPoints[4]], ['part', settlement.standingRewards.gifts.smiths.parts[4].amber]]);
    const claimed = await player.post('/api/settlement/brotherhoods/reward', { brotherhood: 'smiths' });
    assert.equal(claimed.status, 200);
    assert.equal(claimed.data.character.systemPoints, 1 + 2 + 3);
    assert.equal((await player.post('/api/settlement/brotherhoods/reward', { brotherhood: 'smiths' })).data.error.code, 'no_reward');
  });

  test('a reward taken for a standing of before is not given again, and none is promised twice', async () => {
    await player.set({ relations: { smith: POINTS[3] }, reputation: { smiths: POINTS[2] + 9 }, rewarded: { smiths: 2, hunters: 4 } });
    const [, smiths, hunters] = (await player.view()).brotherhoods;
    assert.deepEqual([smiths.reward.standings, hunters.reward, hunters.nextReward], [['Zaufany'], null, null]);
    // At the highest standing there is no next one.
    await player.set({ relations: { tanner: POINTS[4] }, rewarded: { hunters: 4 } });
    assert.equal((await player.view()).brotherhoods[2].nextReward, null);
  });

  test('trade raises the relation alone, and a special order pays its level’s gold once more', async () => {
    await player.set({ board: board(), reputation: { herbalists: 40 } });
    const sold = await player.post('/api/settlement/herbalist', { kind: 'herb', id: 'comfrey', count: 800 });
    assert.ok(sold.data.sold.points > 0);
    assert.deepEqual([(await player.stored()).relations.herbalist, (await player.stored()).reputation], [40 + sold.data.sold.points, { herbalists: 40 }]);
    const { gold } = await player.get('/api/character').then(({ character }) => character);
    const [{ order }] = (await player.view()).board.slots;
    assert.equal(order.gold, e.orderGold({ ...board().slots[0].order }, 0, content) + 400);
    const done = await player.post('/api/settlement/deliver', { orderId: 1 });
    assert.deepEqual([done.status, done.data.delivered.gold, done.data.delivered.reputation, done.data.character.gold - gold], [200, order.gold, undefined, order.gold]);
    const after = await player.stored();
    assert.deepEqual([after.relations.headman, after.relations.herbalist, after.reputation], [settlement.orders.relationGain, 40 + sold.data.sold.points, { herbalists: 40 }]);
  });
});

describe('where the glade is on', () => {
  const server = useServer({ SETTLEMENT: 'on', BROTHERHOODS: 'on' });
  test('a Bractwo has its reputation as before, beside the relation', async () => {
    const player = await signedIn(server);
    await player.set({ before: { reputation: {}, paid: 5 }, reputation: { herbalists: 40, smiths: 300 }, relations: { smith: 5 }, board: board() });
    const shown = await player.view();
    const [herbalists, smiths] = shown.brotherhoods;
    assert.deepEqual([smiths.points, shown.residents.find(({ id }) => id === 'smith').relation.points, herbalists.points], [300, 5, 40]);
    // An order gives its reputation, twice an ordinary one's, and no gold besides.
    assert.equal(shown.board.slots[0].order.gold, e.orderGold(board().slots[0].order, 0, content));
    const done = await player.post('/api/settlement/deliver', { orderId: 1 });
    assert.deepEqual(done.data.delivered.reputation, { herbalists: 20 });
    const sold = await player.post('/api/settlement/herbalist', { kind: 'herb', id: 'comfrey', count: 800 });
    const { points } = sold.data.sold;
    const after = await player.stored();
    assert.deepEqual([after.reputation.herbalists, after.relations.herbalist], [60 + points, points]);
  });
});
