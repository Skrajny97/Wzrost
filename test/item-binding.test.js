// Bound items (#418, the author 17.12.2026: „Niech każdy przedmiot
// ekwipowalny wytworzony w Profesji będzie przypisany do danej postaci
// nawet nie konta. […] Do tego przedmiot z wypraw czy innych skrzyń niech
// tak samo przypisuje się do postaci po założeniu.”), bound to the account
// since #453 (the author 18.12.2026: „Zmień to gdzie jest przypisanie
// przedmiotu do postaci wszędzie na przypisanie do konta”): an item made in
// the Warsztat or the Szlifiernia is bound at once (`bound`), any other once
// a character or a companion puts it on, and a bound one never leaves the
// account: not by the Wymiana, the Targowisko nor the Skrzynia Gildii
// (guild-chest.test.js), but through the Skrzynia Konta to the account's
// other characters. It stays bound when taken off. DECISIONS.md,
// „Przedmioty przypisane do postaci i Tier XIII tylko z łupów” and
// „Przedmioty przypisane do konta, nie do postaci”.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { craftItems, craftJewels, drawCandidates, itemView, wearOnCompanion } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const BOUND = 'Ten przedmiot jest przypisany do konta i nie może go opuścić.';
const amulet = (level, extra = {}) => ({ base: 'amulet', slot: 'amulet', level, rarity: 'rare', affixes: [], implicit: { stat: 'will', value: 2 }, ...extra });

describe('bound items in the engine', () => {
  test('an item of the Warsztat and a jewel of the Szlifiernia come out bound; the item card says so', () => {
    const made = craftItems({ baseId: 'sword', rarityId: 'common', count: 3, level: 10, professionLevel: 20, seed: 'bound:sword' }, content).filter((one) => one.made);
    assert.ok(made.length > 0);
    assert.ok(made.every((one) => one.item.bound === true));
    const jewels = craftJewels({ baseId: 'ring', rarityId: 'common', count: 3, level: 10, professionLevel: 20, seed: 'bound:ring' }, content).filter((one) => one.made);
    assert.ok(jewels.length > 0);
    assert.ok(jewels.every((one) => one.item.bound === true));
    assert.equal(itemView(made[0].item, content).bound, true);
    // One not bound has no such mark at all.
    assert.equal('bound' in itemView({ ...made[0].item, bound: undefined }, content), false);
  });

  test('a companion binds what it puts on, and comes with its starting gear bound', () => {
    const { companion } = wearOnCompanion({ gear: [] }, amulet(10));
    assert.deepEqual(
      companion.gear.map((item) => [item.slot, item.given, item.bound]),
      [['amulet', true, true]],
    );
    const candidates = drawCandidates({ character: newCharacter('warrior', { level: 30 }), seed: 'bound' }, Date.UTC(2026, 11, 17), content);
    assert.ok(candidates.length > 0 && candidates.every((candidate) => candidate.gear.length > 0 && candidate.gear.every((item) => item.bound === true)));
  });
});

describe('bound items on the server', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  const cookies = {};

  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  async function player(name) {
    const { cookie } = await signUp(name.toLowerCase());
    const made = await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' } });
    assert.equal(made.status, 201, JSON.stringify(made.data));
    await run('UPDATE characters SET level = 30, class_level = 30, gold = 100000 WHERE name = ?', name);
    await call('GET', '/api/chat/latest', { cookie });
    cookies[name] = cookie;
  }
  // An item in the character's bag (or worn in `slot`); its id.
  const give = async (name, item, slot = null) =>
    (await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', await idOf(name), slot, JSON.stringify(item))).meta.last_row_id;
  const dataOf = async (id) => JSON.parse((await first('SELECT data FROM items WHERE id = ?', id)).data);
  const as = (name, method, path, body) => call(method, path, { cookie: cookies[name], body });

  beforeEach(async () => {
    await player('Wiazka');
    await player('Kupcowa');
  });

  test('putting an item on binds it, and taking it off leaves it bound; the bag shows the mark', async () => {
    const id = await give('Wiazka', amulet(20));
    assert.equal((await dataOf(id)).bound, undefined);
    const worn = await as('Wiazka', 'POST', `/api/items/${id}/equip`, {});
    assert.equal(worn.status, 200, JSON.stringify(worn.data).slice(0, 300));
    assert.equal((await dataOf(id)).bound, true);
    const off = await as('Wiazka', 'POST', `/api/items/${id}/unequip`, {});
    assert.equal(off.status, 200, JSON.stringify(off.data).slice(0, 300));
    assert.equal((await dataOf(id)).bound, true);
    assert.equal(off.data.character.bag.find((item) => item.id === id).bound, true);
  });

  test('a bound item goes neither onto the Targowisko nor into the Wymiana; an unbound one still does', async () => {
    const bound = await give('Wiazka', amulet(20, { bound: true }));
    // The Targowisko: not among the goods to put up, and refused.
    const market = (await as('Wiazka', 'GET', '/api/market')).data.market;
    assert.ok(!market.sellable.items.some((item) => item.id === bound));
    const listed = await as('Wiazka', 'POST', '/api/market/list', { kind: 'item', itemId: bound, startPrice: 100, hours: 24 });
    assert.deepEqual([listed.status, listed.data.error.code], [409, 'item_bound']);
    assert.equal((await first("SELECT COUNT(*) AS count FROM market_offers WHERE kind = 'item'")).count, 0);
    // The Wymiana: refused in the offer.
    const proposed = await as('Wiazka', 'POST', '/api/trade/propose', { id: await idOf('Kupcowa') });
    assert.equal(proposed.status, 200, JSON.stringify(proposed.data).slice(0, 300));
    const tradeId = proposed.data.trade.id;
    assert.equal((await as('Kupcowa', 'POST', '/api/trade/answer', { id: tradeId, accept: true })).data.trade.state, 'open');
    const offered = await as('Wiazka', 'POST', '/api/trade/offer', { id: tradeId, offer: { items: [bound] } });
    assert.deepEqual([offered.status, offered.data.error.code], [409, 'item_bound']);
    // Still in the bag, bound.
    assert.equal((await dataOf(bound)).bound, true);
    assert.equal((await first('SELECT character_id FROM items WHERE id = ?', bound)).character_id, await idOf('Wiazka'));
  });

  test('a bound item goes through the Skrzynia Konta to another character of the account and stays bound (#453)', async () => {
    const bound = await give('Wiazka', amulet(20, { bound: true }));
    const one = await as('Wiazka', 'POST', '/api/chest/put', { itemId: bound });
    assert.equal(one.status, 200, JSON.stringify(one.data).slice(0, 300));
    assert.deepEqual(one.data.chest.items.map((item) => item.bound), [true]);
    // Another character of the same account takes it out, bound.
    const made = await as('Wiazka', 'POST', '/api/character', { name: 'Druga', classId: 'warrior', appearance: 'female' });
    assert.equal(made.status, 201, JSON.stringify(made.data).slice(0, 300));
    await run('UPDATE characters SET level = 30, class_level = 30 WHERE name = ?', 'Druga');
    const seen = (await as('Wiazka', 'GET', '/api/chest')).data.chest;
    const taken = await as('Wiazka', 'POST', '/api/chest/take', { id: seen.items[0].id });
    assert.equal(taken.status, 200, JSON.stringify(taken.data).slice(0, 300));
    const item = taken.data.character.bag.find((one) => one.base === 'amulet');
    assert.equal(item.bound, true);
    assert.equal((await dataOf(item.id)).bound, true);
    assert.equal((await first('SELECT character_id FROM items WHERE id = ?', item.id)).character_id, await idOf('Druga'));
    // Among the marked and with „Włóż wszystko” too.
    const free = await give('Druga', amulet(21));
    const marked = await as('Wiazka', 'POST', '/api/chest/put-many', { items: [item.id] });
    assert.equal(marked.status, 200, JSON.stringify(marked.data).slice(0, 300));
    const another = await give('Druga', amulet(22, { bound: true }));
    const everything = await as('Wiazka', 'POST', '/api/chest/put-many', { all: 'items' });
    assert.equal(everything.status, 200, JSON.stringify(everything.data).slice(0, 300));
    assert.deepEqual(everything.data.put, { count: 2, of: 2 });
    assert.deepEqual(everything.data.character.bag.filter((one) => [free, another].includes(one.id)), []);
  });

  test('an item bound after it went into a Wymiana offer does not change hands', async () => {
    const id = await give('Wiazka', amulet(20));
    const proposed = await as('Wiazka', 'POST', '/api/trade/propose', { id: await idOf('Kupcowa') });
    const tradeId = proposed.data.trade.id;
    await as('Kupcowa', 'POST', '/api/trade/answer', { id: tradeId, accept: true });
    const offered = await as('Wiazka', 'POST', '/api/trade/offer', { id: tradeId, offer: { items: [id] } });
    assert.equal(offered.status, 200, JSON.stringify(offered.data).slice(0, 300));
    // Bound in the meantime, as by another tab putting it on and off.
    await run("UPDATE items SET data = json_set(data, '$.bound', json('true')) WHERE id = ?", id);
    const locked = await as('Kupcowa', 'POST', '/api/trade/confirm', { id: tradeId, version: offered.data.trade.version });
    const done = await as('Wiazka', 'POST', '/api/trade/confirm', { id: tradeId, version: locked.data.trade.version });
    assert.notEqual(done.data?.trade?.state, 'done');
    assert.equal((await first('SELECT character_id FROM items WHERE id = ?', id)).character_id, await idOf('Wiazka'));
  });
});
