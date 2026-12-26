// Food at the Karczma (src/engine/tavern-food.js, src/server/tavern-food.js):
// Zbylut buys the Spiżarnia's goods for more than out of the bag (a player,
// 26.12.2026: „czy możemy też sprzedawać zbędne jedzenie np, w karczmie?”).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { foodPremium, relationGives, relationPerks, saleGold } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.tavern;
const { standings } = content.settlement;
const [soup, crop] = [content.dishes[1], content.pantry.find((good) => good.group === 'crop')];

describe('food at the Karczma in the engine', () => {
  test('he pays more than out of the bag, the more the better the relation', () => {
    const premiums = standings.map((standing) => foodPremium(standing.points, content));
    assert.ok(premiums[0] > 0);
    premiums.forEach((premium, index) => index > 0 && assert.ok(premium > premiums[index - 1]));
  });

  test('the relation with him says what it gives', () => {
    assert.deepEqual(relationPerks(tuning.resident, 1, content).slice(0, 2), ['werbunek 20% taniej', 'za jedzenie płaci o 15% więcej']);
    assert.ok(relationGives(tuning.resident, standings.length - 1, content).includes('za jedzenie płaci o 30% więcej'));
  });
});

describe('food at the Karczma through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('zielarka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kucharka', classId: 'cleric', appearance: 'female' } });
    await (await db())
      .prepare('UPDATE characters SET level = 25, class_level = 25, gold = 0, pantry = ?')
      .bind(JSON.stringify({ [soup.id]: 40, [crop.id]: 5 }))
      .run();
  });
  const food = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement.tavern.food;
  const row = async () => (await db()).prepare('SELECT gold, pantry, foreign_stacks, settlement FROM characters').first();

  test('a dish sells there for more than out of the bag and raises the relation with him alone', async () => {
    const { premium, best, trade } = await food();
    assert.deepEqual([premium, best, trade.today, trade.daily], [tuning.premium[0], false, 0, tuning.reputation.daily]);
    const price = content.pantryById[soup.id].price;
    const sold = await call('POST', '/api/settlement/tavern/sell', { cookie, body: { id: soup.id, count: 30 } });
    assert.equal(sold.status, 200, JSON.stringify(sold.data));
    assert.deepEqual([sold.data.sold.name, sold.data.sold.count, sold.data.sold.gold], [soup.name, 30, saleGold(price * (1 + premium), 30)]);
    assert.ok(sold.data.sold.gold > saleGold(price, 30));
    assert.equal(sold.data.character.gold, sold.data.sold.gold);
    const after = await row();
    assert.equal(JSON.parse(after.pantry)[soup.id], 10);
    const stored = JSON.parse(after.settlement);
    assert.equal(stored.relations[tuning.resident] ?? 0, sold.data.sold.points);
    assert.equal(stored.tavernTrade.points, sold.data.sold.points);
    assert.deepEqual(stored.reputation, {});
    // The last pieces leave no empty stack behind.
    assert.equal((await call('POST', '/api/settlement/tavern/sell', { cookie, body: { id: soup.id, count: 10 } })).status, 200);
    assert.ok(!Object.hasOwn(JSON.parse((await row()).pantry), soup.id));
    // Only what the Spiżarnia holds, and nothing else.
    const refused = async (body) => (await call('POST', '/api/settlement/tavern/sell', { cookie, body })).data.error.code;
    assert.equal(await refused({ id: crop.id, count: 6 }), 'not_enough');
    assert.equal(await refused({ id: crop.id, count: 0 }), 'not_enough');
    assert.equal(await refused({ id: content.herbs[0].id, count: 1 }), 'invalid_goods');
    assert.equal(await refused({ id: 'constructor', count: 1 }), 'invalid_goods');
  });

  test("the day's relation from the trade stops at the limit, the gold does not", async () => {
    await (await db()).prepare('UPDATE characters SET pantry = ?').bind(JSON.stringify({ [soup.id]: 100000 })).run();
    let points = 0;
    for (let i = 0; i < 3; i++) {
      const sold = await call('POST', '/api/settlement/tavern/sell', { cookie, body: { id: soup.id, count: 30000 } });
      assert.equal(sold.status, 200);
      assert.ok(sold.data.sold.gold > 0);
      points += sold.data.sold.points;
    }
    assert.equal(points, tuning.reputation.daily);
    assert.deepEqual([(await food()).trade.today, (await food()).trade.toNext], [tuning.reputation.daily, null]);
  });
});

describe('with the Bractwa module', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', BROTHERHOODS: 'on' });

  test('Zbylut speaks for no Bractwo, so his trade raises the relation alone', async () => {
    const { cookie } = await signUp('zielarka');
    await call('POST', '/api/character', { cookie, body: { name: 'Kucharka', classId: 'cleric', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, pantry = ?').bind(JSON.stringify({ [crop.id]: 5000 })).run();
    const sold = await call('POST', '/api/settlement/tavern/sell', { cookie, body: { id: crop.id, count: 5000 } });
    assert.equal(sold.status, 200, JSON.stringify(sold.data));
    const stored = JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement);
    assert.equal(stored.relations[tuning.resident], sold.data.sold.points);
    assert.ok(sold.data.sold.points > 0);
    assert.deepEqual(stored.reputation, {});
  });
});
