// The numbers on the Targowisko's squares against what a tap on each of them
// shows (a player's report on 0.8.66, 23.12.2026: „W głównym widoku Kupuję jest
// np. Karty ofert 3, a po kliknięciu w Karty są tylko 2 oferty”;
// src/server/market-pages.js, shelves): a square counts what its page lists.
// A kind of goods has a tile a good, however many offers of it stand, so its
// square counts the goods; a place of the gear opens on "Dla mnie", so its
// square counts what that shows (`near`), and all of the place (`offers`) for
// one who asked for "Wszystkie". Through the API, each number of "Kupuję" and
// of the start against the answer to the very request its tap makes, with "Bez
// ulepszeń i kamieni" ticked on the page (`upgrades=off`) and without it.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { canUse, createRng, generateItem } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const NOW = Date.UTC(2026, 11, 23, 11);
const [HERB, OTHER] = content.herbs.map((herb) => herb.id);
const SLOTS = content.slots.filter((slot) => !slot.locked).map((slot) => slot.id);
// The kinds of goods as "Kupuję" has them: the effect cards under the cards.
const KINDS = content.settlement.market.kinds.filter((kind) => !['item', 'effect-card'].includes(kind));

describe("the numbers on the Targowisko's squares", () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', CARDS: 'on' });
  const cookies = {};
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const row = (name) => first('SELECT * FROM characters WHERE name = ?', name);
  const screen = async (name, at, asked = {}) => {
    const answer = await call('GET', `/api/market/screen?${new URLSearchParams({ at, ...asked })}`, { cookie: cookies[name], now: NOW });
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 400));
    return answer.data.screen;
  };
  // A ring or a helmet with one number, so that a higher level is the better one;
  // and any item as the game makes it (a weapon with its damage and element).
  const piece = (base, level, rarity = 'rare') => ({ base, slot: content.basesById[base].slot, level, rarity, affixes: [{ stat: 'vitality', value: level * 2 }] });
  const made = (base, level, rarity = 'rare', rng = createRng(`${base}:${level}`)) => generateItem({ baseId: base, level, rarityId: rarity }, rng, content);
  async function player(name, level = 60) {
    const { cookie } = await signUp(name.toLowerCase());
    cookies[name] = cookie;
    await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' }, now: NOW });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 100000 WHERE name = ?', level, level, name);
    await run('UPDATE sessions SET expires_at = ?', NOW + 60 * 24 * HOUR);
  }
  // An offer put straight into the base, as the seller's.
  async function stands(name, { kind = 'herb', good = HERB, count = 1, item = null, start = 100, buy = null, piecePrice = null, hours = 5, state = 'open' }) {
    const seller = await row(name);
    const made = await run(
      `INSERT INTO market_offers (seller_id, seller_user_id, seller_name, kind, good, count, item, start_price, buy_now, bids, created_at, ends_at, fee, piece_price, listed, state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0.01, ?, ?, ?)`,
      seller.id, seller.user_id, name, kind, item ? null : good, count, item && JSON.stringify(item), start, buy, NOW - HOUR, NOW + hours * HOUR, piecePrice, piecePrice ? count : null, state,
    );
    return made.meta.last_row_id;
  }
  // What a tap on a square asks the server (asked() in market-screens.js, with
  // nothing chosen), and how many lines or tiles its page then has in all.
  const TAPS = {
    slot: (id) => ['items', { slot: id, fit: 'near', sort: 'best', limit: 10 }],
    slotAll: (id) => ['items', { slot: id, fit: 'all', sort: 'best', limit: 10 }],
    items: () => ['items', { fit: 'all', sort: 'best', limit: 10 }],
    better: () => ['items', { fit: 'better', who: 'me', sort: 'best', limit: 10 }],
    auctions: () => ['auctions', { sort: 'ends', limit: 10 }],
    kind: (id) => ['goods', { kind: id, sort: 'name' }],
  };
  const found = async (name, [at, asked]) => (await screen(name, at, asked)).found;

  beforeEach(async () => {
    for (const name of ['Kupiec', 'Zielarka', 'Handlarz']) await player(name);
  });

  test('the report: three offers of two cards are three on the square of "Karty", as the three tiles a tap shows', async () => {
    await stands('Zielarka', { kind: 'card', good: 'likho', count: 2, start: 100, buy: 300 });
    await stands('Handlarz', { kind: 'card', good: 'likho', count: 1, start: 50 });
    await stands('Zielarka', { kind: 'effect-card', good: 'mist', count: 1, start: 40, buy: 80 });
    const buy = await screen('Kupiec', 'buy');
    const cards = await screen('Kupiec', 'goods', { kind: 'card', sort: 'name' });
    assert.deepEqual([cards.found, cards.goods.map((one) => [one.goods.key, one.goods.count, one.from, one.bid, one.whole]).sort()], [3, [['likho', 1, 50, true, false], ['likho', 2, 150, false, true], ['mist', 1, 80, false, false]]]);
    const square = buy.kinds.find((one) => one.id === 'card');
    assert.deepEqual([square.offers, square.goods, buy.offers, (await screen('Kupiec', 'home')).offers], [3, 3, 3, 3]);
  });

  test('a place of the gear: what "Dla mnie" shows on its square, all of the place for "Wszystkie"; with nothing to wear there, nothing', async () => {
    await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', (await row('Kupiec')).id, 'ring', JSON.stringify(piece('ring', 50)));
    // Rings: two better, one worse of about the level, one far below, one too high to put on.
    for (const level of [60, 55, 49, 5, 300]) await stands('Zielarka', { kind: 'item', item: piece('ring', level) });
    // Helmets: one far below the level, but better than a bare head; and a hood, which a warrior never wears.
    await stands('Zielarka', { kind: 'item', item: piece('helmet', 5, 'common') });
    await stands('Zielarka', { kind: 'item', item: made('hood', 60) });
    // Weapons: a staff alone.
    await stands('Zielarka', { kind: 'item', item: made('staff', 60) });
    assert.ok(!canUse('hood', 'warrior', content) && !canUse('staff', 'warrior', content));
    const buy = await screen('Kupiec', 'buy');
    const slot = (id) => buy.slots.find((one) => one.id === id);
    assert.deepEqual([slot('ring'), slot('head'), slot('weapon'), slot('feet')].map(({ offers, near, better }) => ({ offers, near, better })), [
      { offers: 5, near: 3, better: 2 },
      { offers: 2, near: 1, better: 1 },
      { offers: 1, near: 0, better: 0 },
      { offers: 0, near: 0, better: 0 },
    ]);
    for (const id of ['ring', 'head', 'weapon', 'feet']) {
      const list = await screen('Kupiec', ...TAPS.slot(id));
      assert.deepEqual([list.found, list.offers.length, list.counts.better], [slot(id).near, slot(id).near, slot(id).better], id);
      assert.equal(await found('Kupiec', TAPS.slotAll(id)), slot(id).offers, id);
    }
  });

  test('a market of every kind: each square of "Kupuję" and of the start is what its page lists, both ways "better" is counted; nothing of the character, of its account or past its end is counted or shown', async () => {
    const rng = createRng('squares');
    const pick = (list) => list[rng.int(0, list.length - 1)];
    const me = await row('Kupiec');
    await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', me.id, 'ring', JSON.stringify({ ...piece('ring', 50), upgrade: 9 }));
    const bases = content.bases.filter((base) => (base.classLevel ?? 1) <= 1 && SLOTS.includes(base.slot)).map((base) => base.id);
    const keys = {
      herb: content.herbs.slice(0, 4).map((one) => one.id),
      potion: content.potions.slice(0, 3).map((one) => one.id),
      material: ['material:rare', 'material:epic'],
      part: content.parts.slice(0, 3).map((one) => one.id),
      mineral: content.minerals.slice(0, 3).map((one) => one.id),
      pantry: content.pantry.slice(0, 3).map((one) => one.id),
      card: ['likho', 'wisp'],
      'effect-card': ['mist'],
    };
    // Sold at one price, by the piece, or by an auction with or without "Kup teraz".
    const way = (count) => pick([{ start: 200, buy: 200 }, { start: count * 12, buy: count * 12, piecePrice: 12 }, { start: 40 }, { start: 40, buy: 900 }]);
    const sellers = ['Zielarka', 'Handlarz'];
    for (let n = 0; n < 70; n += 1) {
      if (n % 2 === 0) {
        const { piecePrice, ...price } = way(1);
        await stands(pick(sellers), { kind: 'item', item: made(pick(bases), pick([5, 40, 49, 55, 60, 70, 300]), pick(['common', 'rare', 'epic']), rng), ...price, hours: 1 + (n % 9) });
      } else {
        const kind = pick(Object.keys(keys));
        const count = rng.int(1, 30);
        await stands(pick(sellers), { kind, good: pick(keys[kind]), count, ...way(count), hours: 1 + (n % 9) });
      }
    }
    // A ring better than the one worn by itself alone, not beside its +9.
    await stands('Zielarka', { kind: 'item', item: piece('ring', 53) });
    // What must stay out of every number and every list: the character's own,
    // another character's of its account, and what has ended.
    const out = [
      await stands('Kupiec', { kind: 'item', item: piece('ring', 60) }),
      await stands('Kupiec', { kind: 'card', good: 'likho', count: 1 }),
      await stands('Handlarz', { kind: 'item', item: piece('ring', 61) }),
      await stands('Handlarz', { good: OTHER, count: 3 }),
      await stands('Handlarz', { kind: 'item', item: piece('ring', 62), hours: -1 }),
      await stands('Handlarz', { good: OTHER, count: 4, hours: -1 }),
    ];
    for (const id of out.slice(2, 4)) await run('UPDATE market_offers SET seller_user_id = ? WHERE id = ?', me.user_id, id);

    const rings = [];
    for (const bare of [{}, { upgrades: 'off' }]) {
      const looked = (at, asked = {}) => screen('Kupiec', at, { ...asked, ...bare });
      const buy = await looked('buy');
      const home = await looked('home');
      assert.deepEqual([home.offers, home.better], [buy.offers, buy.better]);
      assert.equal(buy.offers, 71);
      // The places of the gear.
      for (const slot of buy.slots) {
        const list = await looked(...TAPS.slot(slot.id));
        assert.deepEqual([list.found, list.counts.better, list.counts.all], [slot.near, slot.better, slot.offers], slot.id);
        assert.equal((await looked(...TAPS.slotAll(slot.id))).found, slot.offers, slot.id);
        assert.ok(!list.offers.some((offer) => out.includes(offer.id)), slot.id);
      }
      assert.ok(buy.slots.some((slot) => slot.near > 0 && slot.near < slot.offers) && buy.slots.some((slot) => slot.better > 0));
      // The kinds of goods.
      assert.deepEqual(buy.kinds.map((kind) => kind.id).sort(), [...KINDS].sort());
      for (const kind of buy.kinds) {
        const page = await looked(...TAPS.kind(kind.id));
        assert.deepEqual([page.found, page.goods.length, kind.goods], [kind.offers, kind.offers, kind.offers], kind.id);
      }
      assert.ok(buy.kinds.some((kind) => kind.offers > 1));
      // The rest of "Kupuję".
      const [items, better, auctions] = [await looked(...TAPS.items()), await looked(...TAPS.better()), await looked(...TAPS.auctions())];
      assert.deepEqual([items.found, better.found, better.counts.better, auctions.found, auctions.counts.all], [buy.items, buy.better, buy.better, buy.auctions, buy.auctions]);
      assert.equal(buy.items, buy.slots.reduce((sum, slot) => sum + slot.offers, 0));
      assert.equal(buy.offers, buy.items + buy.kinds.reduce((sum, kind) => sum + kind.offers, 0));
      for (const list of [items, better, auctions]) assert.ok(!list.offers.some((offer) => out.includes(offer.id)));
      // The start: the character's own offers are those of "Moje oferty".
      const mine = await looked('mine');
      assert.deepEqual([home.numbers.open, mine.offers.length, mine.numbers.open], [2, 2, 2]);
      rings.push(buy.slots.find((slot) => slot.id === 'ring').better);
    }
    assert.ok(rings[1] > rings[0], rings.join());
  });
});
