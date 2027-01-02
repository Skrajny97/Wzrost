// The Targowisko's screens and what they brought (the author, 22.12.2026,
// 3173–3175; src/server/market-pages.js, src/engine/market.js; DECISIONS.md,
// "Targowisko od nowa"). In the engine: who sells how many pieces for how much
// (piecesPlan), a tile a good (goodsOnSale), what things like one's own went for
// (similarPrice), the search by slot, better first. Through the API: each
// screen with only its own part, a page at a time; pieces from several sellers
// at once, never dearer than the button said and never more than there is;
// straight into the bag, and an item waiting where it is full; and that more
// than a hundred of anything goes through (D1's bound values).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { browseOffers, createRng, goodsOnSale, itemLevelCap, piecesCost, piecesPlan, sellerShare, similarPrice } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.market;
const HOUR = 3600000;
const NOW = Date.UTC(2026, 11, 22, 11);
const [HERB, OTHER] = content.herbs.map((herb) => herb.id);

describe("the Targowisko's screens in the engine", () => {
  const offer = (id, count, piecePrice, buyNow = count * piecePrice, listed = count) => ({ id, kind: 'herb', key: HERB, count, listed, piecePrice, buyNow, startPrice: buyNow, bid: null, endsAt: id });

  test('pieces from the cheapest sellers together, all of an offer at the price of its whole', () => {
    const offers = [offer(1, 100, 12, 1000), offer(2, 100, 11), offer(3, 20, 10)];
    assert.deepEqual(piecesPlan(offers, 30, content), { parts: [{ id: 3, count: 20, cost: 200 }, { id: 2, count: 10, cost: 110 }], count: 30, gold: 310 });
    // A hundred: the first one's whole is cheaper than any piece.
    assert.deepEqual(piecesPlan(offers, 100, content).parts, [{ id: 1, count: 100, cost: 1000 }]);
    // More than there is: as many as there are.
    assert.deepEqual([piecesPlan(offers, 999, content).count, piecesPlan(offers, 999, content).gold], [220, 2300]);
    assert.deepEqual(piecesPlan([], 5, content), { parts: [], count: 0, gold: 0 });
    // The same price: the one that ends sooner.
    assert.deepEqual(piecesPlan([offer(5, 10, 7), offer(4, 10, 7)], 3, content).parts, [{ id: 4, count: 3, cost: 21 }]);
    // At most so many sellers in one purchase.
    const many = Array.from({ length: tuning.browse.sellers + 3 }, (_, index) => offer(index + 1, 2, 5));
    assert.deepEqual([piecesPlan(many, 100, content).parts.length, piecesPlan(many, 100, content).count], [tuning.browse.sellers, 2 * tuning.browse.sellers]);
  });

  test('a plan never costs more than each of its parts bought alone, and always adds up', () => {
    const rng = createRng('plan');
    for (let round = 0; round < 200; round += 1) {
      const offers = Array.from({ length: 1 + rng.int(0, 7) }, (_, index) => {
        const listed = rng.int(2, 60);
        const piecePrice = rng.int(1, 40);
        return offer(index + 1, rng.int(1, listed), piecePrice, Math.max(1, rng.int(1, listed * piecePrice)), listed);
      });
      const wanted = rng.int(1, 120);
      const plan = piecesPlan(offers, wanted, content);
      assert.equal(plan.count, plan.parts.reduce((sum, part) => sum + part.count, 0));
      assert.equal(plan.gold, plan.parts.reduce((sum, part) => sum + part.cost, 0));
      assert.ok(plan.count <= wanted && new Set(plan.parts.map((part) => part.id)).size === plan.parts.length);
      for (const part of plan.parts) assert.equal(part.cost, piecesCost(offers.find((one) => one.id === part.id), part.count));
    }
  });

  test('a tile a good: the lowest price a piece can be bought for, how many pieces and offers; an auction counts only where there is nothing else', () => {
    const offers = [
      offer(1, 100, 12, 1000, 100),
      { id: 2, kind: 'herb', key: HERB, count: 50, startPrice: 500, buyNow: 450, bid: null, endsAt: 1 },
      { id: 3, kind: 'herb', key: HERB, count: 10, startPrice: 10, buyNow: null, bid: null, endsAt: 1 },
      { id: 4, kind: 'herb', key: OTHER, count: 10, startPrice: 100, buyNow: null, bid: 200, endsAt: 1 },
      { id: 5, kind: 'item', item: { base: 'ring' }, count: 1, startPrice: 1, buyNow: 1, bid: null, endsAt: 1 },
    ];
    assert.deepEqual(goodsOnSale(offers, content), [
      { kind: 'herb', key: HERB, count: 160, offers: 3, from: 9, bid: false },
      { kind: 'herb', key: OTHER, count: 10, offers: 1, from: 21, bid: true },
    ]);
  });

  test('what items like it went for: the same slot and rarity, about its level, the middle price', () => {
    const sold = (slot, rarity, level, gold) => ({ slot, rarity, level, gold });
    const list = [sold('ring', 'rare', 100, 900), sold('ring', 'rare', 108, 1100), sold('ring', 'rare', 95, 99999), sold('ring', 'epic', 100, 5000), sold('amulet', 'rare', 100, 7), sold('ring', 'rare', 130, 1)];
    const ring = { slot: 'ring', rarity: 'rare', level: 100 };
    assert.deepEqual(similarPrice(list, ring, content), { gold: 1100, least: 900, count: 3, from: 90, to: 110 });
    assert.deepEqual(similarPrice(list.slice(0, 2), ring, content).gold, 1000);
    assert.equal(similarPrice(list, { ...ring, slot: 'head' }, content), null);
    // A tenth of a high level reaches farther than ten.
    assert.deepEqual([similarPrice([sold('ring', 'rare', 320, 5)], { ...ring, level: 300 }, content).count, similarPrice([sold('ring', 'rare', 331, 5)], { ...ring, level: 300 }, content)], [1, null]);
  });

  test('the items of one slot, the best for the one they are looked at for first; "near" those better or about its level, "better" those alone', () => {
    const team = { classId: 'warrior', level: 100, classLevel: 100, companions: [] };
    const at = (id, base, level, change) => ({ id, kind: 'item', key: null, count: 1, item: { base, slot: content.basesById[base].slot, rarity: 'rare', level }, startPrice: 1, buyNow: null, bid: null, endsAt: id, myBid: null, change });
    const cap = itemLevelCap(100, content);
    const offers = [at(1, 'ring', 100, -5), at(2, 'ring', 20, 7), at(3, 'ring', 20, -9), at(4, 'ring', cap, 30), at(5, 'ring', cap + 1, undefined), at(6, 'saber', 100, 50)];
    const find = (asked) => browseOffers(offers, { show: 'for-me', slot: 'ring', sort: 'best', ...asked }, team, content);
    assert.deepEqual([find({ fit: 'near' }).ids, find({ fit: 'better' }).ids, find({}).ids], [[4, 2, 1], [4, 2], [4, 2, 1, 3]]);
    assert.deepEqual([find({ fit: 'near' }).counts.all, find({ fit: 'near' }).counts.better, find({ fit: 'near' }).fits], [4, 2, [1, 2, 3, 4, 6]]);
    // All of them, of what nobody here can wear yet too, last.
    assert.deepEqual(browseOffers(offers, { show: 'all', kind: 'item', slot: 'ring', sort: 'best' }, team, content).ids, [4, 2, 1, 3, 5]);
    assert.equal(find({ slot: 'nowhere' }).view.slot, null);
  });
});

describe("the Targowisko's screens through the API", () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', CARDS: 'on' });
  const cookies = {};
  const clock = { now: NOW };
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const row = (name) => first('SELECT * FROM characters WHERE name = ?', name);
  const act = (name, path, body) => call('POST', `/api/market/${path}`, { cookie: cookies[name], body, now: clock.now });
  const screen = async (name, at, asked = {}) => {
    const answer = await call('GET', `/api/market/screen?${new URLSearchParams({ at, ...asked })}`, { cookie: cookies[name], now: clock.now });
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 400));
    return answer.data.screen;
  };
  const good = (response) => {
    assert.equal(response.status, 200, JSON.stringify(response.data).slice(0, 400));
    return response.data;
  };
  const herbsOf = async (name, key = HERB) => JSON.parse((await row(name)).herbs)[key] ?? 0;
  const piece = (slotBase, level, rarity = 'rare', affixes = [{ stat: 'vitality', value: level * 2 }]) => ({ base: slotBase, slot: content.basesById[slotBase].slot, level, rarity, affixes });
  async function inBag(name, item, slot = null) {
    const made = await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', (await row(name)).id, slot, JSON.stringify(item));
    return made.meta.last_row_id;
  }
  async function player(name, level = 60) {
    const { cookie } = await signUp(name.toLowerCase());
    cookies[name] = cookie;
    await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' }, now: clock.now });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 100000 WHERE name = ?', level, level, name);
    await run('UPDATE sessions SET expires_at = ?', NOW + 60 * 24 * HOUR);
  }
  // An offer put straight into the base, as the seller's.
  async function stands(name, fields) {
    const seller = await row(name);
    const { kind = 'herb', good: key = HERB, count = 1, item = null, start = 100, buy = null, piecePrice = null, listed = piecePrice ? count : null, bid = null, bidder = null, hours = 5, state = 'open', settled = null } = fields;
    const made = await run(
      `INSERT INTO market_offers (seller_id, seller_user_id, seller_name, kind, good, count, item, start_price, buy_now, bid, bidder_id, bids, created_at, ends_at, fee, piece_price, listed, state, settled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.01, ?, ?, ?, ?)`,
      seller.id, seller.user_id, name, kind, item ? null : key, count, item && JSON.stringify(item), start, buy, bid, bidder, bid ? 1 : 0, clock.now - HOUR, clock.now + hours * HOUR, piecePrice, listed, state, settled,
    );
    return made.meta.last_row_id;
  }
  const byPiece = (name, count, piecePrice, whole = count * piecePrice, fields = {}) => stands(name, { count, start: whole, buy: whole, piecePrice, ...fields });

  beforeEach(async () => {
    clock.now = NOW;
    for (const name of ['Kupiec', 'Zielarka', 'Handlarz']) await player(name);
  });

  test('home: with nothing on the Targowisko, then what waits, the offers better than what is worn and the bids', async () => {
    const empty = await screen('Kupiec', 'home');
    assert.deepEqual([empty.at, empty.waiting, empty.offers, empty.better, empty.bids, empty.numbers.open, empty.numbers.limit], ['home', { gold: 0, sold: 0, returned: 0, won: 0, bought: 0 }, 0, 0, { bids: 0, outbid: 0 }, 0, tuning.offers]);
    // An unknown screen is the first one.
    assert.equal((await screen('Kupiec', 'nowhere')).at, 'home');
    await inBag('Kupiec', piece('ring', 50), 'ring');
    await stands('Zielarka', { kind: 'item', item: piece('ring', 60) });
    await stands('Zielarka', { kind: 'item', item: piece('ring', 20) });
    const me = await row('Kupiec');
    const other = await row('Handlarz');
    const outbid = await stands('Zielarka', { count: 5, bid: 200, bidder: other.id });
    const leads = await stands('Zielarka', { count: 6, bid: 300, bidder: me.id });
    for (const id of [outbid, leads]) await run('INSERT INTO market_bids (offer_id, character_id, amount, created_at) VALUES (?, ?, 150, ?)', id, me.id, NOW);
    await run("INSERT INTO market_parcels (character_id, kind, count, reason, price, created_at) VALUES (?, 'gold', 990, 'sold', 1000, 0), (?, 'gold', 10, 'sold', 11, 0)", me.id, me.id);
    await run("INSERT INTO market_parcels (character_id, kind, good, count, reason, created_at) VALUES (?, 'herb', ?, 3, 'returned', 0)", me.id, HERB);
    const home = await screen('Kupiec', 'home');
    assert.deepEqual([home.waiting, home.offers, home.better, home.bids], [{ gold: 1000, sold: 2, returned: 1, won: 0, bought: 0 }, 4, 1, { bids: 2, outbid: 1 }]);
    const bids = await screen('Kupiec', 'bids');
    assert.deepEqual(bids.offers.map((offer) => [offer.id, offer.leading, offer.myBid]), [[outbid, false, 150], [leads, true, 150]]);
    // Its answer holds nothing else: no offers, no bag.
    assert.deepEqual(Object.keys(home).sort(), ['at', 'better', 'bids', 'merchants', 'numbers', 'offers', 'trade', 'waiting']);
  });

  // A square counts what its page lists (market-counts.test.js): a place of the
  // gear what "Dla mnie" opens with (`near`) beside all of the place (`offers`),
  // a kind of goods its goods on sale (`goods`) beside the offers of them.
  test('buy: how many offers each slot and kind has, how many of them its page opens with, and how many are better than what is worn', async () => {
    await inBag('Kupiec', piece('ring', 50), 'ring');
    for (const level of [60, 55, 20]) await stands('Zielarka', { kind: 'item', item: piece('ring', level) });
    await stands('Zielarka', { kind: 'item', item: piece('helmet', 10) });
    await stands('Zielarka', { count: 5 });
    const view = await screen('Kupiec', 'buy');
    const slot = (id) => view.slots.find((one) => one.id === id);
    assert.deepEqual([slot('ring'), slot('head'), slot('weapon')], [{ id: 'ring', base: 'ring', offers: 3, near: 2, better: 2 }, { id: 'head', base: 'helmet', offers: 1, near: 1, better: 1 }, { id: 'weapon', base: 'sword', offers: 0, near: 0, better: 0 }]);
    assert.deepEqual([view.kinds.find((one) => one.id === 'herb'), view.kinds.some((one) => one.id === 'effect-card'), view.better, view.best.length], [{ id: 'herb', offers: 1, goods: 1 }, false, 3, 3]);
    // All the items and all the auctions; what has one price alone is none. A
    // second offer of the same herb is no second good.
    await byPiece('Zielarka', 20, 11);
    await stands('Zielarka', { kind: 'item', item: piece('ring', 30), start: 50, buy: 50 });
    const more = await screen('Kupiec', 'buy');
    assert.deepEqual([view.items, view.auctions, more.items, more.auctions], [4, 5, 5, 5]);
    assert.deepEqual(more.kinds.find((one) => one.id === 'herb'), { id: 'herb', offers: 2, goods: 2 });
  });

  test('auctions: items and goods together, the soonest to end first; by kind with its filters; none that has one price, is the character\'s own or its account\'s', async () => {
    await inBag('Kupiec', piece('ring', 50), 'ring');
    const ids = {
      herbs: await stands('Zielarka', { count: 50, start: 40, hours: 3 }),
      ring: await stands('Zielarka', { kind: 'item', item: piece('ring', 60, 'epic'), start: 200, buy: 900, hours: 1 }),
      low: await stands('Zielarka', { kind: 'item', item: piece('ring', 5), start: 10, hours: 9 }),
      potion: await stands('Zielarka', { kind: 'potion', good: content.potions[0].id, count: 2, start: 7, hours: 2 }),
    };
    await byPiece('Zielarka', 20, 11);
    await stands('Zielarka', { kind: 'item', item: piece('ring', 60), start: 50, buy: 50 });
    await stands('Kupiec', { count: 9 });
    await run('UPDATE market_offers SET seller_user_id = ? WHERE id = ?', (await row('Kupiec')).user_id, await stands('Handlarz', { count: 8 }));
    const seen = async (asked = {}) => (await screen('Kupiec', 'auctions', asked)).offers.map((offer) => offer.id);
    const view = await screen('Kupiec', 'auctions');
    assert.deepEqual(view.offers.map((offer) => offer.id), [ids.ring, ids.potion, ids.herbs, ids.low]);
    assert.deepEqual([view.found, view.counts.all, view.counts.kinds, view.view.kind], [4, 4, { item: 2, herb: 1, potion: 1 }, null]);
    assert.ok(view.offers[0].power.change > 0 && view.offers[1].power === null && view.offers.every((offer) => !offer.fixed));
    assert.deepEqual([await seen({ kind: 'herb' }), await seen({ kind: 'item' }), await seen({ kind: 'item', rarity: 'epic' }), await seen({ kind: 'item', level: 'mine' })], [[ids.herbs], [ids.ring, ids.low], [ids.ring], [ids.ring]]);
    assert.deepEqual([await seen({ kind: 'item', sort: 'cheap' }), await seen({ kind: 'item', sort: 'best' }), await seen({ limit: 2 })], [[ids.low, ids.ring], [ids.ring, ids.low], [ids.ring, ids.potion]]);
    const items = await screen('Kupiec', 'auctions', { kind: 'item' });
    assert.ok(Object.keys(items.counts.tiers).length > 0 && items.tiers.length > 0 && items.near.to > items.near.from);
    // A kind nobody auctions gives way to all; a bid answers with the list.
    assert.equal((await screen('Kupiec', 'auctions', { kind: 'mineral' })).view.kind, null);
    const after = good(await act('Kupiec', 'bid', { offerId: ids.herbs, amount: 40, at: { at: 'auctions', kind: 'herb' } }));
    assert.deepEqual([after.screen.at, after.screen.offers[0].leading, after.screen.offers[0].bid], ['auctions', true, 40]);
  });

  test('items: a slot\'s offers, the best first with its Moc and the change; for a companion; all of them; the filters and the pages', async () => {
    await inBag('Kupiec', piece('ring', 50), 'ring');
    const ids = {};
    for (const [name, level, rarity] of [['best', 70, 'epic'], ['mid', 60, 'rare'], ['worse', 48, 'rare'], ['low', 5, 'common'], ['high', 200, 'legendary']]) ids[name] = await stands('Zielarka', { kind: 'item', item: piece('ring', level, rarity), start: level * 10, buy: name === 'mid' ? 600 : null });
    const near = await screen('Kupiec', 'items', { slot: 'ring' });
    assert.deepEqual(near.offers.map((offer) => offer.id), [ids.best, ids.mid, ids.worse]);
    assert.ok(near.offers[0].power.change > near.offers[1].power.change && near.offers[2].power.change < 0 && near.worn > 0);
    assert.deepEqual([near.view.fit, near.view.sort, near.counts.all, near.counts.better, near.people], ['near', 'best', 5, 2, []]);
    // With nothing here for the one shopping, the page still knows of the rest.
    await stands('Zielarka', { kind: 'item', item: piece('hood', 300), start: 10 });
    const none = await screen('Kupiec', 'items', { slot: 'head' });
    assert.deepEqual([none.offers, none.counts.all], [[], 1]);
    assert.deepEqual((await screen('Kupiec', 'items', { slot: 'ring', fit: 'all' })).offers.map((offer) => offer.id), [ids.best, ids.mid, ids.worse, ids.low, ids.high]);
    // The filters of before, each still there.
    const only = async (asked) => (await screen('Kupiec', 'items', { slot: 'ring', fit: 'all', ...asked })).offers.map((offer) => offer.id);
    assert.deepEqual([await only({ rarity: 'epic' }), await only({ way: 'fixed' }), await only({ from: 40, to: 60 }), await only({ level: 'mine' })], [[ids.best], [ids.mid], [ids.mid, ids.worse], [ids.best, ids.mid, ids.worse]]);
    assert.deepEqual(await only({ sort: 'cheap' }), [ids.low, ids.worse, ids.mid, ids.best, ids.high]);
    assert.equal((await only({ limit: 2 })).length, 2);
    // Better alone, over every slot, with how many each who could shop finds.
    const better = await screen('Kupiec', 'items', { fit: 'better' });
    assert.deepEqual([better.offers.map((offer) => offer.id), better.people], [[ids.best, ids.mid], [{ id: 'me', better: 2 }]]);
    // The character's account's other characters sell it nothing.
    await run('UPDATE market_offers SET seller_user_id = ? WHERE id = ?', (await row('Kupiec')).user_id, ids.best);
    assert.deepEqual((await screen('Kupiec', 'items', { fit: 'better' })).offers.map((offer) => offer.id), [ids.mid]);
  });

  // The author, 1.01.2027: „najlepiej wszędzie domyślnie pokazuj z zaznaczoną tą
  // opcją, że porównuje bez ulepszeń i kamieni”. Up to 0.8.123 a list counted the
  // offers as they are whatever the box said, so one better by itself stood there
  // as a worse one, and its own sheet (/api/market/power) said the opposite.
  test('"Bez ulepszeń i kamieni" as the page has it: what is better, the order, the filter and each Moc as on the offer\'s own sheet; a page that says nothing gets the items as they are', async () => {
    const skills = content.skills.filter((skill) => skill.classId === 'cleric').slice(0, 2).map((skill) => skill.id);
    // She wears a ring with a gem and an amulet; the character a ring at +9 and no amulet.
    const milena = { id: 'm', name: 'Milena', appearance: 'female', classId: 'cleric', level: 1, traits: [], skills, relation: 0, gear: [{ ...piece('ring', 50), gem: 'ruby' }, piece('amulet', 50)] };
    await run('UPDATE characters SET settlement = ? WHERE name = ?', JSON.stringify({ companions: [milena] }), 'Kupiec');
    await inBag('Kupiec', { ...piece('ring', 50), upgrade: 9 }, 'ring');
    const ids = {
      // Better by itself, worse beside the +9.
      plain: await stands('Zielarka', { kind: 'item', item: piece('ring', 55) }),
      // Better with all that was put into it, worse by itself.
      raised: await stands('Zielarka', { kind: 'item', item: { ...piece('ring', 48), upgrade: 10, stars: 2, gem: 'ruby' }, start: 70 }),
      // For the character's empty place: its own either way.
      amulet: await stands('Zielarka', { kind: 'item', item: { ...piece('amulet', 48), upgrade: 7 }, start: 80 }),
    };
    const off = { upgrades: 'off' };
    const sheet = async (id) => (await call('GET', `/api/market/power?offerId=${id}`, { cookie: cookies.Kupiec, now: clock.now })).data;
    const sheets = Object.fromEntries(await Promise.all(Object.values(ids).map(async (id) => [id, await sheet(id)])));
    // Each offer's number beside its sheet's, for whom the list is looked at, the box ticked or not.
    const same = (view, who, bare) => {
      assert.ok(view.offers.length > 0);
      for (const offer of view.offers) {
        const said = sheets[offer.id];
        const counted = bare && said.bare ? said.bare : said;
        const { item, change } = who === 'me' ? counted.power : counted.companions[who];
        assert.deepEqual(offer.power, { item, change }, `${offer.id} ${who} ${bare}`);
      }
      return view.offers.map((offer) => offer.id);
    };
    const look = async (way) => {
      const bare = way === off;
      const list = async (at, asked = {}) => screen('Kupiec', at, { ...asked, ...way });
      const [home, buy, ring, amulets, better, hers, auctions, find] = [
        await list('home'), await list('buy'), await list('items', { slot: 'ring' }), await list('items', { slot: 'amulet' }), await list('items', { fit: 'better' }),
        await list('items', { fit: 'better', who: 'm' }), await list('auctions', { kind: 'item', sort: 'best' }), await list('find', { q: 'piersc' }),
      ];
      for (const one of [home, buy, ring, amulets, better, hers, auctions, find]) assert.equal(one.bare, bare || undefined, one.at);
      const counted = (id) => buy.slots.find((slot) => slot.id === id).better;
      return {
        better: [home.better, buy.better, better.people.map((one) => [one.id, one.better])],
        slots: [counted('ring'), ring.counts.better, counted('amulet'), amulets.counts.better],
        ring: same(ring, 'me', bare),
        worn: ring.worn,
        list: same(better, 'me', bare),
        hers: same(hers, 'm', bare),
        auctions: same(auctions, 'me', bare),
        find: same(find, 'me', bare),
      };
    };
    const { plain, raised, amulet } = ids;
    const before = await look({});
    const now = await look(off);
    assert.deepEqual([before.ring, now.ring], [[raised, plain], [plain, raised]]);
    assert.deepEqual([before.find, now.find], [[raised, plain], [plain, raised]]);
    assert.deepEqual([before.slots, now.slots], [[1, 1, 1, 1], [1, 1, 1, 1]]);
    assert.deepEqual([[...before.list].sort(), [...now.list].sort()], [[raised, amulet].sort(), [plain, amulet].sort()]);
    assert.deepEqual([before.auctions.indexOf(plain), now.auctions.indexOf(raised)], [2, 2]);
    // Her own ring has a gem: for her too the plain one is better by itself alone.
    assert.deepEqual([before.hers.includes(plain), now.hers.includes(plain), now.hers.includes(raised)], [false, true, false]);
    assert.deepEqual(before.better.slice(0, 2), [2, 2]);
    assert.deepEqual(now.better, [2, 2, [['me', 2], ['m', now.hers.length]]]);
    // What is worn there, so too: the ring without its +9, as the sheet has it.
    assert.deepEqual([before.worn, now.worn], [sheets[plain].power.worn, sheets[plain].bare.power.worn]);
    assert.ok(now.worn < before.worn);
    // An amulet for an empty place has nothing to be set beside: its +7 stays, on its sheet too, where the box is there for her.
    assert.deepEqual([sheets[amulet].bare.power.item, sheets[amulet].bare.companions.m.item < sheets[amulet].companions.m.item], [sheets[amulet].power.item, true]);
    // What was counted one way is not given for the other, however they are asked in turn; an action answers as its page asks.
    assert.deepEqual([await look({}), await look(off)], [before, now]);
    const bid = async (offerId, way) => good(await act('Kupiec', 'bid', { offerId, amount: 1000, at: { at: 'items', slot: 'ring', ...way } })).screen.offers.map((offer) => offer.id);
    assert.deepEqual([await bid(amulet, {}), await bid(raised, off)], [before.ring, now.ring]);
  });

  test('goods: a tile an offer, by name, the cheapest or the most first; one offer, and one good with all of its offers, how many one has and the usual price', async () => {
    await run('UPDATE characters SET herbs = ? WHERE name = ?', JSON.stringify({ [HERB]: 7 }), 'Kupiec');
    const many = await byPiece('Zielarka', 100, 12, 1000);
    const few = await byPiece('Handlarz', 20, 11);
    const pack = await stands('Handlarz', { count: 50, start: 700, buy: 700 });
    const auction = await stands('Zielarka', { count: 10, start: 40 });
    const other = await stands('Zielarka', { good: OTHER, count: 3, start: 30, buy: 30 });
    await stands('Zielarka', { count: 200, start: 1, bid: 3000, state: 'sold', hours: -2, settled: NOW - 2 * HOUR });
    const herbs = async (sort) => screen('Kupiec', 'goods', { kind: 'herb', sort });
    const byCount = await herbs('many');
    // The price of one piece, and apart what each comes to for whoever takes all (2.01.2027).
    assert.deepEqual(byCount.goods.map((one) => [one.id, one.goods.key, one.goods.count, one.from, one.all ?? null, one.bid, one.whole]), [
      [many, HERB, 100, 12, 10, false, false],
      [pack, HERB, 50, 14, null, false, true],
      [few, HERB, 20, 11, null, false, false],
      [auction, HERB, 10, 4, null, true, false],
      [other, OTHER, 3, 10, null, false, true],
    ]);
    assert.deepEqual([byCount.found, byCount.view.sort], [5, 'many']);
    assert.deepEqual(byCount.goods.map((one) => one.seller), ['Zielarka', 'Handlarz', 'Handlarz', 'Zielarka', 'Zielarka']);
    // By name the same goods stand together, the cheapest first and the auctions last; by the price whatever is cheaper.
    const ids = async (sort) => (await herbs(sort)).goods.map((one) => one.id);
    const own = [few, many, pack, auction];
    assert.deepEqual(await ids('name'), content.herbsById[HERB].name.localeCompare(content.herbsById[OTHER].name, 'pl') < 0 ? [...own, other] : [other, ...own]);
    assert.deepEqual(await ids('cheap'), [other, few, many, pack, auction]);
    // One of them, by its tile: itself, how many one has and the usual price; an item's, one's own or one gone, none.
    const seen = await screen('Kupiec', 'offer', { id: few });
    assert.deepEqual([seen.offer.id, seen.offer.goods.count, seen.offer.pieces.price, seen.offer.seller, seen.have, seen.usual], [few, 20, 11, 'Handlarz', 7, { gold: 15, count: 200 }]);
    const ring = await stands('Zielarka', { kind: 'item', item: piece('ring', 40) });
    for (const [who, id] of [['Kupiec', ring], ['Handlarz', few], ['Kupiec', 999999], ['Kupiec', 'x']]) assert.equal((await screen(who, 'offer', { id })).offer, null);
    const one = await screen('Kupiec', 'good', { kind: 'herb', key: HERB });
    assert.deepEqual([one.have, one.pieces.length, one.packs.map((offer) => offer.id), one.usual, one.days, one.good.goods.count], [7, 2, [pack, auction], { gold: 15, count: 200 }, tuning.averageDays, 180]);
    // None left, or no such good: nothing, and no error.
    assert.deepEqual([(await screen('Kupiec', 'good', { kind: 'herb', key: 'nothing' })).good, (await screen('Kupiec', 'goods', { kind: 'nothing' })).goods], [null, []]);
  });

  test('find: goods and items by a part of their name, typed without the marks', async () => {
    const { name } = content.herbs[0];
    await stands('Zielarka', { count: 3 });
    await stands('Zielarka', { kind: 'item', item: { ...piece('ring', 40), affixes: [] } });
    const typed = name.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 5);
    assert.deepEqual((await screen('Kupiec', 'find', { q: typed })).goods.map((one) => one.goods.name), [name]);
    const rings = await screen('Kupiec', 'find', { q: 'PIERSC' });
    assert.deepEqual([rings.offers.length, rings.offers[0].goods.item.slot, rings.found], [1, 'ring', 1]);
    assert.deepEqual([(await screen('Kupiec', 'find', { q: 'x' })).found, (await screen('Kupiec', 'find')).found], [0, 0]);
  });

  test('sell and worth: the bag with what each usually goes for, and the cheapest that stands now', async () => {
    await run('UPDATE characters SET herbs = ? WHERE name = ?', JSON.stringify({ [HERB]: 7, [OTHER]: 2 }), 'Kupiec');
    const ring = await inBag('Kupiec', piece('ring', 60));
    const helmet = await inBag('Kupiec', piece('helmet', 60));
    for (const [level, gold] of [[58, 800], [60, 1000], [63, 5000]]) await stands('Zielarka', { kind: 'item', item: piece('ring', level), start: 1, bid: gold, state: 'sold', hours: -2, settled: NOW - 2 * HOUR });
    await stands('Zielarka', { count: 10, start: 1, bid: 125, state: 'sold', hours: -2, settled: NOW - 2 * HOUR });
    await stands('Handlarz', { kind: 'item', item: piece('ring', 62), start: 900, buy: 1200 });
    await byPiece('Handlarz', 20, 11);
    const bag = await screen('Kupiec', 'sell');
    assert.deepEqual([bag.items.find((item) => item.id === ring).usual, bag.items.find((item) => item.id === helmet).usual], [{ gold: 1000, least: 800, count: 3, from: 50, to: 70 }, null]);
    assert.deepEqual(bag.stacks.map((one) => [one.key, one.usual]), [[HERB, { gold: 12.5, count: 10 }], [OTHER, null]]);
    assert.deepEqual([bag.numbers.open, bag.days], [0, tuning.averageDays]);
    assert.deepEqual(await screen('Kupiec', 'worth', { itemId: ring }), { at: 'worth', days: tuning.averageDays, usual: { gold: 1000, least: 800, count: 3, from: 50, to: 70 }, cheapest: 1200 });
    assert.deepEqual(await screen('Kupiec', 'worth', { kind: 'herb', key: HERB }), { at: 'worth', days: tuning.averageDays, usual: { gold: 12.5, count: 10 }, cheapest: 11 });
    assert.deepEqual(await screen('Kupiec', 'worth', { itemId: 999999 }), { at: 'worth', days: tuning.averageDays, usual: null, cheapest: null });
  });

  test('mine: what the gold is for, what came back with its prices, the own offers and the places; merchants', async () => {
    await run('UPDATE characters SET herbs = ? WHERE name = ?', JSON.stringify({ [HERB]: 100 }), 'Zielarka');
    const listed = good(await act('Zielarka', 'list', { kind: 'herb', key: HERB, count: 100, piecePrice: 12, buyNow: null, hours: 3, at: { at: 'mine' } }));
    assert.deepEqual([listed.screen.at, listed.screen.offers.length, listed.screen.numbers.open, listed.market], ['mine', 1, 1, undefined]);
    good(await act('Kupiec', 'buy', { offerId: listed.screen.offers[0].id, count: 40, price: 480, at: { at: 'home' } }));
    clock.now = NOW + 4 * HOUR;
    const mine = await screen('Zielarka', 'mine');
    assert.deepEqual(mine.parcels.map((parcel) => [parcel.reason, parcel.goods.count, parcel.of?.name, parcel.of?.count, parcel.listed, parcel.relist?.piecePrice, parcel.back]), [
      ['sold', 475, content.herbs[0].name, 40, 100, undefined, undefined],
      ['returned', 60, undefined, undefined, undefined, 12, 'rest'],
    ]);
    // "Wystaw znów", with the same prices.
    const { relist } = mine.parcels[1];
    const again = good(await act('Zielarka', 'relist', { parcel: mine.parcels[1].id, piecePrice: relist.piecePrice, buyNow: relist.buyNow, hours: relist.hours, at: { at: 'mine' } }));
    assert.deepEqual([again.screen.offers[0].goods.count, again.screen.offers[0].pieces.price, again.screen.parcels.length], [60, 12, 1]);
    // Taken back by its seller, it does not say that nobody bought it.
    const back = good(await act('Zielarka', 'cancel', { offerId: again.screen.offers[0].id, at: { at: 'mine' } }));
    assert.equal(back.screen.parcels.at(-1).back, 'withdrawn');
    const stall = await screen('Zielarka', 'merchants');
    assert.ok(stall.merchant.goods.length > 0 && 'wanderer' in stall);
  });

  test('pieces from several sellers in one purchase: straight into the bag, the gold taken once, each seller paid and one line of the Rejestr each', async () => {
    const cheap = await byPiece('Zielarka', 20, 11);
    const dear = await byPiece('Handlarz', 100, 12, 1100);
    const bought = good(await act('Kupiec', 'buy-goods', { kind: 'herb', key: HERB, count: 30, price: 340, at: { at: 'good', kind: 'herb', key: HERB } }));
    assert.deepEqual([bought.bought, bought.character.gold, await herbsOf('Kupiec')], [{ price: 340, count: 30, sellers: 2 }, 100000 - 340, 30]);
    assert.deepEqual([bought.screen.have, bought.screen.good.goods.count], [30, 90]);
    assert.deepEqual(await all('SELECT id, state, count, takings FROM market_offers ORDER BY id'), [{ id: cheap, state: 'sold', count: 20, takings: 220 }, { id: dear, state: 'open', count: 90, takings: 120 }]);
    assert.deepEqual(
      await all("SELECT character_id, kind, count, price FROM market_parcels ORDER BY id"),
      [[(await row('Zielarka')).id, 220], [(await row('Handlarz')).id, 120]].map(([id, price]) => ({ character_id: id, kind: 'gold', count: sellerShare(price, content), price })),
    );
    const log = (await call('GET', '/api/market/log', { cookie: cookies.Kupiec, now: clock.now })).data.log;
    assert.deepEqual(log.map((line) => [line.event, line.goods.count, line.price, line.with]).sort(), [['bought', 10, 120, 'Handlarz'], ['bought', 20, 220, 'Zielarka']]);
    // Trade's reputation comes with the goods.
    assert.ok(JSON.parse((await row('Kupiec')).settlement ?? '{}').marketTrade !== undefined);
  });

  test('never more than the button said, never more than there is, never without the gold', async () => {
    await byPiece('Zielarka', 20, 11);
    await byPiece('Handlarz', 100, 12);
    const refused = async (body, code, status = 409) => {
      const answer = await act('Kupiec', 'buy-goods', { kind: 'herb', key: HERB, ...body });
      assert.deepEqual([answer.status, answer.data.error.code], [status, code], JSON.stringify(answer.data));
      return answer.data.error.message;
    };
    // Another one took the cheap ones: thirty now cost more than was shown.
    good(await act('Handlarz', 'buy-goods', { kind: 'herb', key: HERB, count: 15, price: 165 }));
    assert.match(await refused({ count: 30, price: 340 }, 'dearer'), /Teraz to 355 zł/);
    assert.match(await refused({ count: 200, price: 99999 }, 'fewer_left'), /Zostało 105 szt/);
    await refused({ count: 0, price: 10 }, 'invalid_count', 400);
    await refused({ count: 1 }, 'invalid_price', 400);
    await refused({ key: OTHER, count: 1, price: 10 }, 'fewer_left');
    assert.deepEqual([(await row('Kupiec')).gold, await herbsOf('Kupiec')], [100000, 0]);
    // Cheaper than shown: only what it costs.
    assert.equal(good(await act('Kupiec', 'buy-goods', { kind: 'herb', key: HERB, count: 5, price: 999 })).bought.price, 55);
    await run('UPDATE characters SET gold = 11 WHERE name = ?', 'Kupiec');
    await refused({ count: 2, price: 999 }, 'not_enough_gold');
    // The same promise on an offer bought whole and on pieces of one.
    const whole = await stands('Zielarka', { count: 5, start: 500, buy: 500 });
    await run('UPDATE characters SET gold = 100000 WHERE name = ?', 'Kupiec');
    const dearer = await act('Kupiec', 'buy', { offerId: whole, price: 499 });
    assert.deepEqual([dearer.status, dearer.data.error.code], [409, 'dearer']);
    good(await act('Kupiec', 'buy', { offerId: whole, price: 500 }));
  });

  test('two buyers at once for the last pieces: one gets them, nobody pays for nothing', async () => {
    await byPiece('Zielarka', 6, 10);
    await player('Druga');
    const answers = await Promise.all(['Kupiec', 'Druga'].map((name) => act(name, 'buy-goods', { kind: 'herb', key: HERB, count: 4, price: 40 })));
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
    const lost = answers.find((answer) => answer.status === 409);
    assert.ok(['fewer_left', 'character_changed'].includes(lost.data.error.code), lost.data.error.code);
    assert.deepEqual([(await herbsOf('Kupiec')) + (await herbsOf('Druga')), (await row('Kupiec')).gold + (await row('Druga')).gold], [4, 200000 - 40]);
    assert.equal((await first("SELECT SUM(count) AS count FROM market_parcels WHERE kind = 'gold'")).count, sellerShare(40, content));
  });

  test('one buyer\'s two taps at once buy once or twice, but pay exactly for what came', async () => {
    await byPiece('Zielarka', 100, 10);
    const answers = await Promise.all([1, 2, 3].map(() => act('Kupiec', 'buy-goods', { kind: 'herb', key: HERB, count: 4, price: 40 })));
    const done = answers.filter((answer) => answer.status === 200).length;
    assert.ok(done >= 1);
    assert.deepEqual([await herbsOf('Kupiec'), (await row('Kupiec')).gold], [4 * done, 100000 - 40 * done]);
  });

  test('an item bought goes into the bag, and waits where it is full, also when it fills up meanwhile', async () => {
    const one = await stands('Zielarka', { kind: 'item', item: piece('ring', 40), start: 100, buy: 100 });
    const bought = good(await act('Kupiec', 'buy', { offerId: one, price: 100, at: { at: 'items', slot: 'ring' } }));
    assert.deepEqual([bought.bought, bought.character.bag.length, bought.character.bag[0].traded], [{ price: 100, waits: false }, 1, true]);
    const { bagCapacity, bagUsed } = bought.character;
    for (let index = bagUsed; index < bagCapacity - 1; index += 1) await inBag('Kupiec', piece('ring', 5));
    // One place, two offers at once: never two items over the last place.
    const two = [await stands('Zielarka', { kind: 'item', item: piece('ring', 41), start: 100, buy: 100 }), await stands('Handlarz', { kind: 'item', item: piece('ring', 42), start: 100, buy: 100 })];
    const answers = await Promise.all(two.map((offerId) => act('Kupiec', 'buy', { offerId, price: 100 })));
    const done = answers.filter((answer) => answer.status === 200).length;
    const items = (await first('SELECT COUNT(*) AS n FROM items WHERE character_id = ? AND slot IS NULL', (await row('Kupiec')).id)).n;
    const waiting = (await first("SELECT COUNT(*) AS n FROM market_parcels WHERE reason = 'bought'")).n;
    assert.ok(done >= 1 && items <= bagCapacity, `${done} ${items}`);
    assert.equal(items + waiting, bagCapacity - 1 + done);
    assert.equal((await row('Kupiec')).gold, 100000 - 100 - 100 * done);
  });

  test('more than a hundred of everything: offers, sellers\' offers of a good, bids, parcels (D1 takes a hundred bound values a query)', async () => {
    const me = await row('Kupiec');
    for (let n = 0; n < 130; n += 1) {
      await stands('Zielarka', { kind: 'item', item: piece('ring', 40 + (n % 30)), start: 100 + n });
      const id = await byPiece('Handlarz', 2, 10 + (n % 7));
      await run('INSERT INTO market_bids (offer_id, character_id, amount, created_at) VALUES (?, ?, 1, 0)', id, me.id);
    }
    const items = await screen('Kupiec', 'items', { slot: 'ring', fit: 'all', limit: 150 });
    assert.deepEqual([items.found, items.offers.length], [130, 130]);
    assert.equal((await screen('Kupiec', 'auctions', { limit: 150 })).offers.length, 130);
    assert.equal((await screen('Kupiec', 'bids', { limit: 150 })).offers.length, 130);
    assert.equal((await screen('Kupiec', 'good', { kind: 'herb', key: HERB })).pieces.length, 130);
    const { sellers } = tuning.browse;
    const bought = good(await act('Kupiec', 'buy-goods', { kind: 'herb', key: HERB, count: 2 * sellers, price: 10000 }));
    assert.deepEqual([bought.bought.sellers, await herbsOf('Kupiec')], [sellers, 2 * sellers]);
    assert.equal((await screen('Kupiec', 'find', { q: 'piersc', limit: 150 })).offers.length, 130);
  });

  test('before the Osada opens, and below its level, there is no screen', async () => {
    await player('Mloda', 5);
    const answer = await call('GET', '/api/market/screen?at=home', { cookie: cookies.Mloda, now: clock.now });
    assert.equal(answer.status, 403, JSON.stringify(answer.data));
  });
});
