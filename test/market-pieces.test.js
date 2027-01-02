// The Targowisko's offers with "Kup teraz" alone and those sold by the piece
// (the author, 22.12.2026, after a player's idea; src/engine/market.js,
// src/server/market.js, migration 0240; DECISIONS.md, "Targowisko: „Tylko Kup
// teraz” i sprzedaż na sztuki"). In the engine: the prices of a piece, of what
// is left and the fee on all of it together, what is refused, the search's
// order and filter. Through the API: an offer without bids; pieces bought by
// many, one parcel and one line of the Rejestr for each side, the fee, the
// deals, the averages and the Punkty Sławy; the rest back at the end or taken
// back, up again with the same prices; two buyers at once; a sale while the
// seller collects.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { bidBlock, browseOffers, fixedPrice, listBlock, pieceAsk, piecePrice, piecesBlock, piecesCost, piecesShare, sellerShare, wholePrice } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.market;
const HOUR = 3600000;
const NOW = Date.UTC(2026, 11, 22, 11);
const HERB = content.herbs[0].id;

describe('offers with "Kup teraz" alone and by the piece in the engine', () => {
  const offer = { buyNow: 5000, startPrice: 5000, listed: 500, count: 500, piecePrice: 12, state: 'open', endsAt: NOW + HOUR, sellerId: 1, sellerUserId: 10 };

  test('what is left costs its share of the whole, rounded up, never more than its pieces one by one', () => {
    assert.deepEqual([500, 499, 250, 1].map((count) => wholePrice({ ...offer, count })), [5000, 4990, 2500, 10]);
    assert.equal(wholePrice({ ...offer, buyNow: 5001, count: 250 }), 2501);
    // A piece cheaper than its share: nobody pays more for all of them.
    assert.equal(wholePrice({ ...offer, piecePrice: 7 }), 3500);
    assert.equal(wholePrice({ ...offer, buyNow: 1, count: 3 }), 1);
    assert.deepEqual([1, 40, 499, 500].map((pieces) => piecesCost(offer, pieces)), [12, 480, 5988, 5000]);
  });

  // A player's tile said 6000 and the window of the same offer asked 7000 (the author, 2.01.2027).
  test('what its tile says a piece costs is what one piece alone costs, and the lower price of each of all of them stands apart', () => {
    assert.deepEqual(pieceAsk(offer, content), { bid: false, each: 12, all: 10 });
    for (const count of [1, 7, 250, 500]) assert.equal(pieceAsk({ ...offer, count }, content).each, piecesCost({ ...offer, count }, 1), String(count));
    // The last piece is all that is left; and a whole that is no cheaper is not named.
    assert.deepEqual(pieceAsk({ ...offer, count: 1 }, content), { bid: false, each: 10, all: null });
    assert.deepEqual(pieceAsk({ ...offer, buyNow: 6000 }, content), { bid: false, each: 12, all: null });
    // Only all of it at once, or auctioned: one price.
    assert.deepEqual(pieceAsk({ ...offer, piecePrice: null }, content), { bid: false, each: 10, all: null });
    assert.deepEqual(pieceAsk({ ...offer, piecePrice: null, buyNow: null, bid: null, startPrice: 1000 }, content), { bid: true, each: 2, all: null });
  });

  test("the fee is counted on all an offer takes, not rounded up at every piece", () => {
    let takings = 0;
    let paid = 0;
    for (let n = 0; n < 500; n += 1) {
      const share = piecesShare(takings, 12, content);
      assert.ok(share >= 0);
      paid += share;
      takings += 12;
    }
    assert.equal(paid, sellerShare(6000, content));
    assert.equal(paid, 5940);
    // One by one it would have been a gold of each 12.
    assert.equal(500 * sellerShare(12, content), 5500);
  });

  test('an offer goes up by the piece with two pieces of a stack at least, whole prices, all of them within the highest price of an offer', () => {
    const listing = { kind: 'herb', count: 500, startPrice: 5000, buyNow: 5000, piecePrice: 12 };
    const block = (changes) => listBlock({ ...listing, ...changes }, 500, 0, 5, content);
    assert.equal(block({}), null);
    assert.equal(block({ count: 1 }).code, 'invalid_pieces');
    assert.equal(listBlock({ ...listing, kind: 'item', count: 1 }, 1, 0, 5, content).code, 'invalid_pieces');
    for (const price of [0, 2.5, '12', NaN]) assert.equal(block({ piecePrice: price }).code, 'invalid_price', String(price));
    assert.equal(block({ piecePrice: tuning.maxPrice / 500 }), null);
    assert.equal(block({ piecePrice: tuning.maxPrice / 500 + 1 }).code, 'invalid_price');
    // Never with bidding.
    assert.equal(block({ startPrice: 4000 }).code, 'invalid_price');
    assert.equal(block({ startPrice: 4000, buyNow: null }).code, 'invalid_price');
  });

  test('no bids on an offer with "Kup teraz" alone; pieces are bought while they are there, never by the seller\'s account', () => {
    assert.deepEqual([fixedPrice({ startPrice: 50, buyNow: 50 }), fixedPrice({ startPrice: 40, buyNow: 50 }), fixedPrice({ startPrice: 50, buyNow: null })], [true, false, false]);
    const buyer = { characterId: 2, userId: 20, gold: 10000, now: NOW };
    const fixed = { ...offer, piecePrice: null, listed: null };
    assert.equal(bidBlock(fixed, { ...buyer, amount: 5000 }, content).code, 'no_bids');
    assert.equal(bidBlock(fixed, { ...buyer, buyNow: true }, content), null);
    assert.equal(bidBlock(offer, { ...buyer, amount: 6000 }, content).code, 'no_bids');
    assert.equal(piecesBlock(offer, { ...buyer, count: 40 }), null);
    assert.equal(piecesBlock(offer, { ...buyer, count: 501 }).code, 'fewer_left');
    for (const count of [0, -1, 1.5, '3']) assert.equal(piecesBlock(offer, { ...buyer, count }).code, 'invalid_count');
    assert.equal(piecesBlock(offer, { ...buyer, count: 40, gold: 479 }).code, 'not_enough_gold');
    assert.equal(piecesBlock(offer, { ...buyer, count: 500, gold: 5000 }), null);
    assert.equal(piecesBlock(offer, { ...buyer, count: 1, characterId: 1 }).code, 'own_offer');
    assert.equal(piecesBlock(offer, { ...buyer, count: 1, userId: 10 }).code, 'same_account');
    assert.equal(piecesBlock({ ...offer, endsAt: NOW }, { ...buyer, count: 1 }).code, 'ended');
  });

  test('the search orders them by the price of a piece with the auctions, and finds those without bidding', () => {
    const offers = [
      { id: 1, kind: 'herb', key: HERB, count: 10, startPrice: 110, buyNow: null, bid: null, endsAt: 1 },
      { id: 2, kind: 'herb', key: HERB, count: 100, listed: 500, startPrice: 5000, buyNow: 5000, piecePrice: 12, bid: null, endsAt: 2 },
      { id: 3, kind: 'herb', key: HERB, count: 10, startPrice: 90, buyNow: 90, bid: null, endsAt: 3 },
      { id: 4, kind: 'herb', key: HERB, count: 10, startPrice: 10, buyNow: 200, bid: 130, endsAt: 4 },
    ];
    assert.deepEqual(offers.map(piecePrice), [11, 10, 9, 13]);
    const team = { classId: 'warrior', classLevel: 1, companions: [] };
    const found = browseOffers(offers, { kind: 'herb', sort: 'cheap' }, team, content);
    assert.deepEqual([found.ids, found.counts.ways, found.view.way], [[3, 2, 1, 4], { auction: 2, fixed: 2 }, null]);
    assert.deepEqual(browseOffers(offers, { kind: 'herb', sort: 'dear', way: 'fixed' }, team, content).ids, [2, 3]);
    // A way with nothing in it gives way, as every other choice.
    const auctions = browseOffers(offers.slice(0, 1), { kind: 'herb', way: 'fixed' }, team, content);
    assert.deepEqual([auctions.ids, auctions.view.way], [[1], null]);
  });
});

describe('offers with "Kup teraz" alone and by the piece through the API', () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  const cookies = {};
  const clock = { now: NOW };
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const act = (name, path, body) => call('POST', `/api/market/${path}`, { cookie: cookies[name], body, now: clock.now });
  const market = async (name, query = '') => (await call('GET', `/api/market${query}`, { cookie: cookies[name], now: clock.now })).data.market;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const goldOf = async (name) => (await first('SELECT gold FROM characters WHERE name = ?', name)).gold;
  const herbsOf = async (name) => JSON.parse((await first('SELECT herbs FROM characters WHERE name = ?', name)).herbs)[HERB] ?? 0;
  const dealsOf = async (name) => JSON.parse((await first('SELECT feats FROM characters WHERE name = ?', name)).feats ?? '{}').deals ?? 0;
  const parcels = (name) => all('SELECT kind, count, reason, price FROM market_parcels WHERE character_id = (SELECT id FROM characters WHERE name = ?) ORDER BY id', name);
  const log = async (name) => (await call('GET', '/api/market/log', { cookie: cookies[name], now: clock.now })).data.log;
  const fame = async (name) => (await first('SELECT COALESCE(SUM(points), 0) AS points FROM fame_points WHERE character_id = ?', await idOf(name))).points;
  const good = (response) => {
    assert.equal(response.status, 200, JSON.stringify(response.data).slice(0, 300));
    return response.data;
  };

  async function player(name) {
    const { cookie } = await signUp(name.toLowerCase());
    cookies[name] = cookie;
    await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' }, now: clock.now });
    await run('UPDATE characters SET level = 25, class_level = 25, gold = 10000 WHERE name = ?', name);
    await run('UPDATE sessions SET expires_at = ?', NOW + 60 * 24 * HOUR);
  }
  // Zielarka's 500 herbs up by the piece: 12 gold each, 5000 for all.
  async function pieces(body = {}) {
    await run('UPDATE characters SET herbs = ? WHERE name = ?', JSON.stringify({ [HERB]: 500 }), 'Zielarka');
    good(await act('Zielarka', 'list', { kind: 'herb', key: HERB, count: 500, piecePrice: 12, buyNow: 5000, hours: 10, ...body }));
    return (await first("SELECT id FROM market_offers WHERE state = 'open' ORDER BY id DESC")).id;
  }

  beforeEach(async () => {
    clock.now = NOW;
    for (const name of ['Zielarka', 'Kupiec', 'Handlarz']) await player(name);
  });

  test('"Tylko Kup teraz": an item or a stack with one price, no bids, bought at once as ever, up again the same', async () => {
    await run('UPDATE characters SET herbs = ? WHERE name = ?', JSON.stringify({ [HERB]: 20 }), 'Zielarka');
    good(await act('Zielarka', 'list', { kind: 'herb', key: HERB, count: 20, startPrice: 300, buyNow: 300 }));
    const { offers, counts } = await market('Kupiec', '?kind=herb&way=fixed');
    assert.deepEqual([offers.length, offers[0].fixed, offers[0].pieces, offers[0].buyNow, counts.ways], [1, true, undefined, 300, { fixed: 1 }]);
    const [{ id }] = offers;
    assert.deepEqual([(await act('Kupiec', 'bid', { offerId: id, amount: 300 })).data.error.code, (await act('Kupiec', 'bid', { offerId: id, amount: 400 })).data.error.code], ['no_bids', 'no_bids']);
    clock.now = NOW + 25 * HOUR;
    const [parcel] = (await market('Zielarka')).parcels;
    assert.deepEqual([parcel.relist.startPrice, parcel.relist.buyNow, parcel.relist.piecePrice], [300, 300, undefined]);
    good(await act('Zielarka', 'relist', { parcel: parcel.id, startPrice: 300, buyNow: 300 }));
    const again = (await first("SELECT id FROM market_offers WHERE state = 'open'")).id;
    good(await act('Kupiec', 'buy', { offerId: again }));
    assert.deepEqual([await goldOf('Kupiec'), (await parcels('Zielarka'))[0]], [9700, { kind: 'gold', count: 297, reason: 'sold', price: 300 }]);
  });

  test('pieces bought by many: straight into the bag, one parcel for the seller and one line for each side, the fee on all of it, the averages, a deal each and the Sława once', async () => {
    const id = await pieces();
    const [seen] = (await market('Kupiec', '?kind=herb')).offers;
    assert.deepEqual([seen.goods.count, seen.buyNow, seen.pieces, seen.fixed], [500, 5000, { price: 12, listed: 500 }, true]);
    assert.equal((await act('Kupiec', 'bid', { offerId: id, amount: 6000 })).data.error.code, 'no_bids');
    for (let n = 0; n < 5; n += 1) good(await act('Kupiec', 'buy', { offerId: id, count: 1 }));
    const more = good(await act('Kupiec', 'buy', { offerId: id, count: 35 }));
    assert.deepEqual([more.bought, more.character.gold], [{ price: 420, count: 35, sellers: 1, left: 460 }, 10000 - 480]);
    // Straight into the buyer's bag, as from others (3175).
    assert.deepEqual([await parcels('Kupiec'), await herbsOf('Kupiec')], [[], 40]);
    assert.equal(JSON.parse((await first("SELECT foreign_stacks FROM characters WHERE name = 'Kupiec'")).foreign_stacks)[`herb:${HERB}`], 40);
    // 1% of 480, rounded up once: 475, not six gold for six sales.
    assert.deepEqual(await parcels('Zielarka'), [{ kind: 'gold', count: 475, reason: 'sold', price: 480 }]);
    const [own] = (await market('Zielarka')).mine;
    assert.deepEqual([own.goods.count, own.buyNow, own.pieces], [460, 4600, { price: 12, listed: 500, takings: 480 }]);
    // One line for each, with how many of how many, and who.
    assert.deepEqual((await log('Zielarka')).map((line) => [line.event, line.goods.count, line.listed, line.price, line.gold, line.with]), [['sold', 40, 500, 480, 475, 'Kupiec']]);
    assert.deepEqual((await log('Kupiec')).map((line) => [line.event, line.goods.count, line.price, line.with]), [['bought', 40, 480, 'Zielarka']]);
    assert.deepEqual([await dealsOf('Kupiec'), await dealsOf('Zielarka'), await fame('Zielarka')], [1, 1, 0]);
    // What it has sold so far is in the averages already.
    assert.deepEqual((await call('GET', '/api/market/averages', { cookie: cookies.Kupiec, now: clock.now })).data.prices, { [`herb:${HERB}`]: { gold: 480, pieces: 40 } });

    // The seller collects, and later sales gather in a new parcel.
    good(await act('Zielarka', 'collect', {}));
    assert.equal(await goldOf('Zielarka'), 10475);
    good(await act('Handlarz', 'buy', { offerId: id, count: 60 }));
    assert.deepEqual((await log('Zielarka')).map((line) => [line.goods.count, line.price, line.with, line.many]), [[100, 1200, null, true]]);
    // All that is left, for its share of the whole.
    const rest = good(await act('Handlarz', 'buy', { offerId: id, count: 400 }));
    assert.deepEqual(rest.bought, { price: 4000, count: 400, sellers: 1, left: 0 });
    // 1% of all 5200 together.
    assert.deepEqual((await parcels('Zielarka')).map((parcel) => parcel.count), [sellerShare(5200, content) - 475]);
    assert.equal(await herbsOf('Handlarz'), 460);
    assert.deepEqual(await first('SELECT state, count, bid, listed FROM market_offers WHERE id = ?', id), { state: 'sold', count: 500, bid: 5200, listed: 500 });
    assert.deepEqual([await dealsOf('Handlarz'), await dealsOf('Zielarka'), await fame('Zielarka')], [1, 1, content.fame.sources.find((source) => source.id === 'sale').points]);
    assert.equal((await first('SELECT COUNT(*) AS n FROM market_buyers')).n, 0);
    assert.deepEqual((await call('GET', '/api/market/averages', { cookie: cookies.Kupiec, now: clock.now })).data.prices, { [`herb:${HERB}`]: { gold: 5200, pieces: 500 } });
    assert.equal((await act('Kupiec', 'buy', { offerId: id, count: 1 })).data.error.code, 'ended');
  });

  test('what is left comes back at the end, or taken back, and goes up again with the same prices; the whole left empty is the pieces together', async () => {
    const id = await pieces({ buyNow: null });
    assert.equal((await first('SELECT buy_now FROM market_offers WHERE id = ?', id)).buy_now, 6000);
    good(await act('Kupiec', 'buy', { offerId: id, count: 300 }));
    clock.now = NOW + 11 * HOUR;
    const [parcel] = (await market('Zielarka')).parcels.filter((one) => one.reason === 'returned');
    assert.deepEqual([parcel.goods.count, parcel.relist], [200, { startPrice: 2400, buyNow: 2400, piecePrice: 12, hours: 10 }]);
    assert.deepEqual((await log('Zielarka')).map((line) => [line.event, line.goods.count, line.listed]), [['expired', 200, 500], ['sold', 300, 500]]);
    assert.deepEqual(await first('SELECT state, count, bid FROM market_offers WHERE id = ?', id), { state: 'sold', count: 300, bid: 3600 });
    assert.ok((await fame('Zielarka')) > 0);
    good(await act('Zielarka', 'relist', { parcel: parcel.id, piecePrice: 12, buyNow: 2400, hours: 10 }));
    const again = (await first("SELECT id, count, listed, piece_price, buy_now FROM market_offers WHERE state = 'open'"));
    assert.deepEqual([again.count, again.listed, again.piece_price, again.buy_now], [200, 200, 12, 2400]);
    good(await act('Kupiec', 'buy', { offerId: again.id, count: 199 }));
    good(await act('Zielarka', 'cancel', { offerId: again.id }));
    // A single piece left goes up for its price alone.
    const [last] = (await market('Zielarka')).parcels.filter((one) => one.reason === 'returned');
    assert.deepEqual([last.goods.count, last.relist.startPrice, last.relist.buyNow, last.relist.piecePrice], [1, 12, 12, undefined]);
    assert.deepEqual((await log('Zielarka')).slice(0, 2).map((line) => [line.event, line.goods.count, line.listed]), [['withdrawn', 1, 200], ['sold', 199, 200]]);
    good(await act('Zielarka', 'collect', {}));
    assert.equal(await herbsOf('Zielarka'), 1);
  });

  test("the rest keeps how many of its pieces came from others: the seller's own were sold first (923 A)", async () => {
    await run('UPDATE characters SET foreign_stacks = ? WHERE name = ?', JSON.stringify({ [`herb:${HERB}`]: 200 }), 'Zielarka');
    const id = await pieces();
    assert.equal((await first('SELECT foreign_count FROM market_offers WHERE id = ?', id)).foreign_count, 200);
    good(await act('Kupiec', 'buy', { offerId: id, count: 350 }));
    good(await act('Zielarka', 'cancel', { offerId: id }));
    assert.deepEqual(await first("SELECT count, foreign_count FROM market_parcels WHERE reason = 'returned'"), { count: 150, foreign_count: 150 });
  });

  test('many buyers at once never buy more than there is, and nobody pays for nothing', async () => {
    const id = await pieces({ count: 10, buyNow: 100 });
    const names = ['Kupiec', 'Handlarz'];
    const answers = await Promise.all(Array.from({ length: 6 }, (_, index) => act(names[index % 2], 'buy', { offerId: id, count: 3 })));
    const bought = answers.filter((answer) => answer.status === 200).length;
    assert.ok(bought >= 1 && bought <= 3, `${bought}`);
    for (const answer of answers) if (answer.status !== 200) assert.ok(['fewer_left', 'character_changed'].includes(answer.data.error.code), answer.data.error.code);
    const { count, takings } = await first('SELECT count, takings FROM market_offers WHERE id = ?', id);
    assert.deepEqual([count, takings], [10 - 3 * bought, 36 * bought]);
    assert.equal((await herbsOf('Kupiec')) + (await herbsOf('Handlarz')), 3 * bought);
    assert.equal((await goldOf('Kupiec')) + (await goldOf('Handlarz')), 20000 - 36 * bought);
    // More than is left is refused with how many there are; the whole asked
    // for after a part went, too.
    const fewer = await act('Kupiec', 'buy', { offerId: id, count: 10 });
    assert.deepEqual([fewer.status, fewer.data.error.code], [409, 'fewer_left']);
    assert.match(fewer.data.error.message, new RegExp(`Zostało ${count} szt\\.`));
  });

  test('a sale while the seller collects never loses its gold', async () => {
    const id = await pieces();
    good(await act('Kupiec', 'buy', { offerId: id, count: 10 }));
    const [collected, sold] = await Promise.all([act('Zielarka', 'collect', {}), act('Handlarz', 'buy', { offerId: id, count: 10 })]);
    good(sold);
    assert.ok([200, 409].includes(collected.status));
    const waiting = (await parcels('Zielarka')).reduce((sum, parcel) => sum + parcel.count, 0);
    assert.equal((await goldOf('Zielarka')) - 10000 + waiting, sellerShare(240, content));
  });

  test('no pieces for the characters of one account, nor from an offer by its seller; a removed buyer leaves no trace', async () => {
    const id = await pieces();
    assert.equal((await act('Zielarka', 'buy', { offerId: id, count: 1 })).data.error.code, 'own_offer');
    await run('UPDATE characters SET user_id = (SELECT user_id FROM characters WHERE name = ?), role = ? WHERE name = ?', 'Kupiec', 'aside', 'Handlarz');
    good(await act('Kupiec', 'buy', { offerId: id, count: 2 }));
    await run('UPDATE market_offers SET seller_user_id = (SELECT user_id FROM characters WHERE name = ?) WHERE id = ?', 'Kupiec', id);
    assert.equal((await act('Kupiec', 'buy', { offerId: id, count: 1 })).data.error.code, 'same_account');
  });
});
