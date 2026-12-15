// The average price of a piece on the Targowisko (a player's idea passed on
// by the author, 15.12.2026: the average price of herbs, potions and goods
// over the last 30 days): over the offers sold in the last
// settlement.market.averageDays days, the gold their buyers paid and the
// pieces they bought of each good but the items to put on, by "kind:key".
// Offers without a buyer, the test version's own trader and sales older
// than those days do not count.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const DAY = 86400000;
const { averageDays } = content.settlement.market;

describe('the Targowisko average prices through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  const cookies = {};

  async function player(name) {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, gold = 100000 WHERE name = ?').bind(name).run();
    cookies[name] = cookie;
  }
  const act = (name, path, body) => call('POST', `/api/market/${path}`, { cookie: cookies[name], body });
  const averages = async (name) => (await call('GET', '/api/market/averages', { cookie: cookies[name] })).data;
  const seller = async () => (await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind('Zielarka').first()).id;
  // Puts goods up with "Kup teraz" and buys them at once.
  async function sold(body) {
    assert.equal((await act('Zielarka', 'list', body)).status, 200);
    const offer = await (await db()).prepare("SELECT id FROM market_offers WHERE state = 'open' ORDER BY id DESC").first();
    assert.equal((await act('Kupiec', 'buy', { offerId: offer.id })).status, 200);
  }
  // An offer written straight into the table, ended `daysAgo` days ago.
  const written = async ({ seller: sellerId, kind = 'herb', good, count, bid, state = 'sold', daysAgo = 1 }) =>
    (await db())
      .prepare(
        `INSERT INTO market_offers (seller_id, seller_name, kind, good, count, start_price, bid, created_at, ends_at, state, settled_at)
         VALUES (?, 'Zielarka', ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      )
      .bind(sellerId, kind, good, count, bid, Date.now() - (daysAgo + 1) * DAY, Date.now() - daysAgo * DAY, state, Date.now() - daysAgo * DAY)
      .run();

  beforeEach(async () => {
    await player('Zielarka');
    await player('Kupiec');
  });

  test('the gold paid over the pieces sold, by good, from the sales of the last days only', async () => {
    assert.deepEqual(await averages('Kupiec'), { days: averageDays, prices: {} });
    const [herb, other] = content.herbs.map((one) => one.id);
    await (await db()).prepare('UPDATE characters SET herbs = ? WHERE name = ?').bind(JSON.stringify({ [herb]: 10 }), 'Zielarka').run();
    await sold({ kind: 'herb', key: herb, count: 5, startPrice: 100, buyNow: 400 });
    await sold({ kind: 'herb', key: herb, count: 2, startPrice: 50, buyNow: 100 });
    // An item to put on has no average.
    const item = { base: 'amulet', slot: 'amulet', level: 20, rarity: 'rare', affixes: [], implicit: { stat: 'will', value: 2 } };
    const made = await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(await seller(), JSON.stringify(item)).run();
    await sold({ kind: 'item', itemId: made.meta.last_row_id, startPrice: 100, buyNow: 200 });
    // Left out: a sale older than the days counted, an offer that ended
    // without a buyer and the test version's own trader's sale.
    await written({ seller: await seller(), good: other, count: 3, bid: 300, daysAgo: averageDays + 1 });
    await written({ seller: await seller(), good: herb, count: 4, bid: 4000, state: 'expired' });
    await written({ seller: null, good: herb, count: 10, bid: 10000 });
    // Counted: a sale of the days counted written so, of another good.
    await written({ seller: await seller(), good: other, count: 2, bid: 30, daysAgo: averageDays - 1 });
    assert.deepEqual(await averages('Kupiec'), {
      days: averageDays,
      prices: { [`herb:${herb}`]: { gold: 500, pieces: 7 }, [`herb:${other}`]: { gold: 30, pieces: 2 } },
    });
  });
});
