// The Wymiana between characters of players online: a proposal accepted,
// both offers, the first confirmation freezing them and the second making
// the trade at once; a player offline, proposals turned down too often, a
// player blocked and trades turned off; a potion from a trade waits for its
// level of the character or its recipe (1272), an item for the character's
// level.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem } from '../src/engine/index.js';
import { confirmTrade } from '../src/server/trades.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

describe('Wymiana', () => {
  const { call, db, signUp } = useServer();
  const players = {};

  // An account with a character at `level` (the Wymiana's, 20, by
  // default), 500 gold, online.
  async function player(login, { level = 20 } = {}) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name: login, classId: 'mage', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ?, gold = 500 WHERE name = ?').bind(level, login).run();
    await call('GET', '/api/chat/latest', { cookie });
    return cookie;
  }
  const row = async (name) => (await db()).prepare('SELECT id, gold, herbs, potions FROM characters WHERE name = ?').bind(name).first();
  // An item in a character's bag.
  async function inBag(name, item) {
    const made = await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind((await row(name)).id, JSON.stringify(item)).run();
    return made.meta.last_row_id;
  }
  const amulet = (level) => ({ base: 'amulet', slot: 'amulet', level, rarity: 'common', affixes: [], implicit: { stat: 'will', value: 2 } });
  const trade = (cookie, action, body) => call('POST', `/api/trade/${action}`, { cookie, body });
  const current = async (cookie) => (await call('GET', '/api/trade', { cookie })).data.trade;

  beforeEach(async () => {
    players.ala = await player('Ala');
    players.ola = await player('Ola');
  });

  // Ala proposes, Ola accepts.
  async function opened() {
    const proposed = await trade(players.ala, 'propose', { id: (await row('Ola')).id });
    assert.equal(proposed.status, 200, JSON.stringify(proposed.data));
    const answered = await trade(players.ola, 'answer', { id: proposed.data.trade.id, accept: true });
    assert.equal(answered.data.trade.state, 'open');
    return proposed.data.trade.id;
  }

  test('offers freeze at the first confirmation, and the second moves all of them at once', async () => {
    const herbs = content.herbs[0].id;
    await (await db()).prepare('UPDATE characters SET herbs = ? WHERE name = ?').bind(JSON.stringify({ [herbs]: 7 }), 'Ola').run();
    const given = await inBag('Ala', amulet(10));
    const id = await opened();
    // Ola sees the proposal on the tab's light too.
    assert.equal((await call('GET', '/api/chat/latest', { cookie: players.ola })).data.trade.state, 'open');
    await trade(players.ala, 'offer', { id, offer: { gold: 120, items: [given] } });
    const offered = await trade(players.ola, 'offer', { id, offer: { herbs: { [herbs]: 5 } } });
    assert.deepEqual(offered.data.trade.theirs.items.map(({ id: item }) => item), [given]);
    assert.equal(offered.data.trade.theirs.gold, 120);
    // Ola confirms what she sees; Ala can no longer change her offer.
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    assert.deepEqual([locked.data.trade.state, locked.data.trade.lockedBy], ['locked', 'me']);
    assert.equal((await trade(players.ala, 'offer', { id, offer: { gold: 1 } })).data.error.code, 'locked');
    assert.equal((await trade(players.ola, 'confirm', { id, version: locked.data.trade.version })).data.error.code, 'waiting');
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal(done.data.trade.state, 'done');
    const [ala, ola] = [await row('Ala'), await row('Ola')];
    assert.deepEqual([ala.gold, ola.gold], [380, 620]);
    assert.deepEqual([JSON.parse(ala.herbs), JSON.parse(ola.herbs)], [{ [herbs]: 5 }, { [herbs]: 2 }]);
    const moved = await (await db()).prepare('SELECT character_id, data FROM items WHERE id = ?').bind(given).first();
    assert.equal(moved.character_id, ola.id);
    assert.equal(JSON.parse(moved.data).traded, 1);
    assert.equal(await current(players.ala), null);
  });

  test('the exchange gives exactly the item offered, not one changed after the offer (the code review)', async () => {
    const given = await inBag('Ala', amulet(10));
    const id = await opened();
    const offered = await trade(players.ala, 'offer', { id, offer: { items: [given] } });
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    assert.equal(locked.data.trade.state, 'locked');
    // After Ola's confirmation the item changes (as the Kowadło or the
    // Zaklinaczka, or another item taking its number, would change it).
    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.level', 1) WHERE id = ?").bind(given).run();
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.notEqual(done.status, 200);
    const kept = await (await db()).prepare('SELECT character_id FROM items WHERE id = ?').bind(given).first();
    assert.equal(kept.character_id, (await row('Ala')).id);
  });

  // The code review: the bags were checked before the exchange, not in it,
  // so an item that came into a bag meanwhile took it past its places.
  test('a bag filled while the trade is accepted gets nothing past its places; tried again, the trade says so', async () => {
    const given = await inBag('Ala', amulet(10));
    const id = await opened();
    const offered = await trade(players.ala, 'offer', { id, offer: { items: [given] } });
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    assert.equal(locked.data.trade.state, 'locked');
    // Ola's bag with one place left, for the amulet.
    const view = (await call('GET', '/api/character', { cookie: players.ola })).data.character;
    for (let used = view.bagUsed; used < view.bagCapacity - 1; used += 1) await inBag('Ola', amulet(1));
    const database = await db();
    const ola = (await row('Ola')).id;
    const bag = async () => (await database.prepare('SELECT COUNT(*) AS count FROM items WHERE character_id = ? AND slot IS NULL').bind(ola).first()).count;
    // Another item comes into Ola's bag just before the exchange is
    // written, as one from the Skrzynia Konta would: the version moves with it.
    const racing = meanwhile(database, /UPDATE trades SET state = 'done'/, async () => {
      await inBag('Ola', amulet(2));
      await database.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(ola).run();
    });
    await assert.rejects(
      confirmTrade({ request: posted('/api/trade/confirm', players.ala, { id, version: locked.data.trade.version }), env: { DB: racing }, now: Date.now() }),
      (error) => error.status === 409 && error.code === 'character_changed',
    );
    assert.ok(racing.done);
    assert.equal(await bag(), view.bagCapacity);
    assert.equal((await database.prepare('SELECT character_id FROM items WHERE id = ?').bind(given).first()).character_id, (await row('Ala')).id);
    // The trade waits, and tried again it says why it cannot go.
    const again = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'bag_full', 'W plecaku postaci Ola zabraknie miejsca. Zwolnijcie miejsce albo odrzućcie wymianę.']);
    assert.equal((await current(players.ala)).state, 'locked');
    assert.equal(await bag(), view.bagCapacity);
  });

  test('what a trade brings stays out of the Encyklopedia until the character finds or makes its own', async () => {
    const herb = content.herbs[0].id;
    await (await db()).prepare('UPDATE characters SET herbs = ? WHERE name = ?').bind(JSON.stringify({ [herb]: 7 }), 'Ola').run();
    const given = await inBag('Ala', amulet(10));
    const id = await opened();
    await trade(players.ala, 'offer', { id, offer: { items: [given] } });
    const offered = await trade(players.ola, 'offer', { id, offer: { herbs: { [herb]: 5 } } });
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    assert.equal((await trade(players.ala, 'confirm', { id, version: locked.data.trade.version })).status, 200);
    for (const cookie of [players.ala, players.ola]) await call('GET', '/api/character', { cookie });
    const record = async (name) => {
      const found = await (await db()).prepare('SELECT discovered, foreign_stacks FROM characters WHERE name = ?').bind(name).first();
      return { discovered: JSON.parse(found.discovered), foreign: JSON.parse(found.foreign_stacks) };
    };
    const ala = await record('Ala');
    assert.equal(ala.discovered[`herb:${herb}`], undefined);
    assert.deepEqual(ala.foreign, { [`herb:${herb}`]: 5 });
    // Ola's own herbs count, the amulet from the trade does not.
    const ola = await record('Ola');
    assert.equal(ola.discovered[`herb:${herb}`], 1);
    assert.equal(ola.discovered['item:amulet'], undefined);
    // Ala gathers two of her own, then uses up all but one.
    await (await db()).prepare('UPDATE characters SET herbs = ? WHERE name = ?').bind(JSON.stringify({ [herb]: 7 }), 'Ala').run();
    await call('GET', '/api/character', { cookie: players.ala });
    assert.equal((await record('Ala')).discovered[`herb:${herb}`], 1);
    await (await db()).prepare('UPDATE characters SET herbs = ? WHERE name = ?').bind(JSON.stringify({ [herb]: 1 }), 'Ala').run();
    await call('GET', '/api/character', { cookie: players.ala });
    assert.deepEqual((await record('Ala')).foreign, { [`herb:${herb}`]: 1 });
  });

  test('materials go in a trade too, of any grade, and take no places in the bag', async () => {
    const stock = (name, materials) => db().then((database) => database.prepare('UPDATE characters SET materials = ? WHERE name = ?').bind(JSON.stringify(materials), name).run());
    const materials = async (name) => JSON.parse((await (await db()).prepare('SELECT materials FROM characters WHERE name = ?').bind(name).first()).materials);
    await stock('Ala', { 'material:rare': 4, 'material:common': 2 });
    await stock('Ola', { 'material:rare': 1 });
    const id = await opened();
    assert.equal((await trade(players.ala, 'offer', { id, offer: { materials: { 'material:rare': 5 } } })).data.error.code, 'not_enough');
    assert.equal((await trade(players.ala, 'offer', { id, offer: { materials: { 'constructor:common': 1 } } })).data.error.code, 'invalid_offer');
    assert.equal((await trade(players.ala, 'offer', { id, offer: { materials: { 'wolf-pelt': 1 } } })).data.error.code, 'invalid_offer');
    // A creature's own material, as before #295, is no more.
    assert.equal((await trade(players.ala, 'offer', { id, offer: { materials: { 'wolf-pelt:rare': 1 } } })).data.error.code, 'invalid_offer');
    await trade(players.ala, 'offer', { id, offer: { materials: { 'material:rare': 4 } } });
    const offered = await trade(players.ola, 'offer', { id, offer: { gold: 30 } });
    const [stack] = offered.data.trade.theirs.materials;
    assert.deepEqual([stack.id, stack.materialId, stack.rarity, stack.count], ['material:rare', content.materials[0].id, 'rare', 4]);
    assert.equal(stack.label, 'materiał rzadki');
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.data.trade.state, 'done', JSON.stringify(done.data));
    assert.deepEqual(await materials('Ala'), { 'material:common': 2 });
    assert.deepEqual(await materials('Ola'), { 'material:rare': 5 });
    assert.deepEqual([(await row('Ala')).gold, (await row('Ola')).gold], [530, 470]);
  });

  // An offer kept from before #295 (the author, 12.12.2026: one material
  // per rarity) names its creatures' own materials: it is read as the
  // universal material of each rarity, which the characters hold since
  // (offerOf in src/server/trades.js).
  test('an offer kept with the materials of before #295 shows and moves the universal material of their rarities', async () => {
    await (await db()).prepare('UPDATE characters SET materials = ? WHERE name = ?').bind(JSON.stringify({ 'material:rare': 5 }), 'Ala').run();
    const id = await opened();
    await trade(players.ala, 'offer', { id, offer: { materials: { 'material:rare': 5 } } });
    // As the old version wrote it in the seconds of the deploy.
    const kept = JSON.parse((await (await db()).prepare('SELECT from_offer FROM trades WHERE id = ?').bind(id).first()).from_offer);
    await (await db()).prepare('UPDATE trades SET from_offer = ? WHERE id = ?').bind(JSON.stringify({ ...kept, materials: { 'wolf-pelt:rare': 3, 'fox-pelt:rare': 2 } }), id).run();
    assert.deepEqual((await current(players.ola)).theirs.materials.map((stack) => [stack.id, stack.count]), [['material:rare', 5]]);
    const offered = await trade(players.ola, 'offer', { id, offer: { gold: 10 } });
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.data.trade.state, 'done', JSON.stringify(done.data));
    const materials = async (name) => JSON.parse((await (await db()).prepare('SELECT materials FROM characters WHERE name = ?').bind(name).first()).materials);
    assert.deepEqual([await materials('Ala'), await materials('Ola')], [{}, { 'material:rare': 5 }]);
  });

  // The code review: each kind of goods took three bound values in each of
  // the exchange's statements, and D1 takes at most 100 in one, so a trade
  // of about 17 kinds or more failed every time ("Coś z ofert zmieniło się
  // w ostatniej chwili").
  test('a trade of many kinds of goods goes through, the other stacks untouched', async () => {
    const set = (name, column, value) => db().then((database) => database.prepare(`UPDATE characters SET ${column} = ? WHERE name = ?`).bind(JSON.stringify(value), name).run());
    const held = async (name) => {
      const found = await (await db()).prepare('SELECT materials, herbs, parts, minerals, foreign_stacks FROM characters WHERE name = ?').bind(name).first();
      return Object.fromEntries(['materials', 'herbs', 'parts', 'minerals', 'foreign_stacks'].map((column) => [column, JSON.parse(found[column])]));
    };
    // Forty kinds: since #295 the materials are seven, one of each rarity
    // (up to it forty of them alone), so herbs, parts and minerals make up
    // the rest.
    const goods = {
      materials: content.rarities.map((rarity) => `${content.materials[0].id}:${rarity.id}`),
      herbs: content.herbs.map((herb) => herb.id),
      parts: content.parts.map((part) => part.id),
      minerals: content.minerals.map((mineral) => mineral.id),
    };
    const alaTakes = { materials: 4, herbs: 9, parts: 4, minerals: 5 };
    const olaTakes = { materials: 3, herbs: 8, parts: 3, minerals: 4 };
    const alaKeys = Object.fromEntries(Object.entries(goods).map(([store, keys]) => [store, keys.slice(0, alaTakes[store])]));
    const olaKeys = Object.fromEntries(Object.entries(goods).map(([store, keys]) => [store, keys.slice(alaTakes[store], alaTakes[store] + olaTakes[store])]));
    const kinds = (keys) => Object.values(keys).reduce((sum, list) => sum + list.length, 0);
    assert.deepEqual([kinds(alaKeys), kinds(olaKeys)], [22, 18]);
    // Ala's last herb and last mineral stay out of the trade.
    const [herbKept, mineralKept] = [goods.herbs.at(-1), goods.minerals.at(-1)];
    assert.ok(!alaKeys.herbs.includes(herbKept) && !olaKeys.herbs.includes(herbKept) && !olaKeys.minerals.includes(mineralKept));
    const each = (list, count) => Object.fromEntries(list.map((key) => [key, count]));
    const kept = { herbs: { [herbKept]: 4 }, minerals: { [mineralKept]: 4 } };
    for (const store of Object.keys(goods)) {
      await set('Ala', store, { ...each(alaKeys[store], 3), ...kept[store] });
      await set('Ola', store, each(olaKeys[store], 2));
    }
    const offer = (keys) => Object.fromEntries(Object.entries(keys).map(([store, list]) => [store, each(list, 2)]));
    const id = await opened();
    const mine = await trade(players.ala, 'offer', { id, offer: offer(alaKeys) });
    assert.equal(mine.status, 200, JSON.stringify(mine.data));
    const offered = await trade(players.ola, 'offer', { id, offer: offer(olaKeys) });
    assert.equal(offered.status, 200, JSON.stringify(offered.data));
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.data.trade.state, 'done', JSON.stringify(done.data));
    const ala = await held('Ala');
    const ola = await held('Ola');
    for (const store of Object.keys(goods)) {
      assert.deepEqual(ala[store], { ...each(alaKeys[store], 1), ...kept[store], ...each(olaKeys[store], 2) }, store);
      assert.deepEqual(ola[store], each(alaKeys[store], 2), store);
    }
    // What each got is from a trade, for the Encyklopedia.
    const foreign = { materials: 'material', herbs: 'herb', parts: 'part', minerals: 'mineral' };
    const marked = (keys) => Object.fromEntries(Object.entries(keys).flatMap(([store, list]) => list.map((key) => [`${foreign[store]}:${key}`, 2])));
    assert.deepEqual(ala.foreign_stacks, marked(olaKeys));
    assert.deepEqual(ola.foreign_stacks, marked(alaKeys));
  });

  // The author's 571 ("koniecznie"): the gems and ores of Górnictwo in the
  // Wymiana too.
  test('gems and ores go in a trade too, take no places in the bag and stay out of the Encyklopedia', async () => {
    const stock = (name, minerals) => db().then((database) => database.prepare('UPDATE characters SET minerals = ? WHERE name = ?').bind(JSON.stringify(minerals), name).run());
    const held = async (name) => {
      const found = await (await db()).prepare('SELECT minerals, foreign_stacks, discovered FROM characters WHERE name = ?').bind(name).first();
      return { minerals: JSON.parse(found.minerals), foreign: JSON.parse(found.foreign_stacks), discovered: JSON.parse(found.discovered) };
    };
    await stock('Ala', { sapphire: 2, 'silver-ore': 10 });
    await stock('Ola', { quartz: 3 });
    const id = await opened();
    assert.equal((await trade(players.ala, 'offer', { id, offer: { minerals: { sapphire: 3 } } })).data.error.code, 'not_enough');
    assert.equal((await trade(players.ala, 'offer', { id, offer: { minerals: { glass: 1 } } })).data.error.code, 'invalid_offer');
    await trade(players.ala, 'offer', { id, offer: { minerals: { sapphire: 2, 'silver-ore': 4 } } });
    const offered = await trade(players.ola, 'offer', { id, offer: { minerals: { quartz: 1 }, gold: 40 } });
    assert.deepEqual(
      offered.data.trade.theirs.minerals.map((stack) => [stack.id, stack.name, stack.rarity, stack.count]),
      [
        ['sapphire', 'Szafir', 'legendary', 2],
        ['silver-ore', 'Srebrny kruszec', 'common', 4],
      ],
    );
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.data.trade.state, 'done', JSON.stringify(done.data));
    for (const cookie of [players.ala, players.ola]) await call('GET', '/api/character', { cookie });
    const ala = await held('Ala');
    const ola = await held('Ola');
    assert.deepEqual(ala.minerals, { 'silver-ore': 6, quartz: 1 });
    assert.deepEqual(ola.minerals, { quartz: 2, sapphire: 2, 'silver-ore': 4 });
    assert.deepEqual(ola.foreign, { 'mineral:sapphire': 2, 'mineral:silver-ore': 4 });
    // Ola's own quartz counts in the Encyklopedia, the sapphires from the trade do not.
    assert.deepEqual([ola.discovered['mineral:quartz'], ola.discovered['mineral:sapphire']], [1, undefined]);
    assert.equal(ala.discovered['mineral:quartz'], undefined);
  });

  // A player's question (2.12.2026: „Nie można już części przez trade
  // dać?”) and the author's „dodaj części do wymiany”: the Stół rozbiórki's
  // parts in the Wymiana too, out of the Encyklopedia as the minerals.
  test('parts go in a trade too and stay out of the Encyklopedia', async () => {
    const stock = (name, parts) => db().then((database) => database.prepare('UPDATE characters SET parts = ? WHERE name = ?').bind(JSON.stringify(parts), name).run());
    const held = async (name) => {
      const found = await (await db()).prepare('SELECT parts, foreign_stacks, discovered FROM characters WHERE name = ?').bind(name).first();
      return { parts: JSON.parse(found.parts), foreign: JSON.parse(found.foreign_stacks), discovered: JSON.parse(found.discovered) };
    };
    await stock('Ala', { scraps: 30, amber: 2 });
    await stock('Ola', { straps: 5 });
    const id = await opened();
    assert.equal((await trade(players.ala, 'offer', { id, offer: { parts: { amber: 3 } } })).data.error.code, 'not_enough');
    assert.equal((await trade(players.ala, 'offer', { id, offer: { parts: { glass: 1 } } })).data.error.code, 'invalid_offer');
    await trade(players.ala, 'offer', { id, offer: { parts: { scraps: 10, amber: 2 } } });
    const offered = await trade(players.ola, 'offer', { id, offer: { parts: { straps: 4 } } });
    assert.deepEqual(
      offered.data.trade.theirs.parts.map((stack) => [stack.id, stack.name, stack.rarity, stack.count]),
      [
        ['scraps', 'Ścinki', 'common', 10],
        ['amber', 'Bursztyn', 'legendary', 2],
      ],
    );
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.data.trade.state, 'done', JSON.stringify(done.data));
    for (const cookie of [players.ala, players.ola]) await call('GET', '/api/character', { cookie });
    const ala = await held('Ala');
    const ola = await held('Ola');
    assert.deepEqual(ala.parts, { scraps: 20, straps: 4 });
    assert.deepEqual(ola.parts, { straps: 1, scraps: 10, amber: 2 });
    assert.deepEqual(ala.foreign, { 'part:straps': 4 });
    assert.deepEqual(ola.foreign, { 'part:scraps': 10, 'part:amber': 2 });
    // Ola's own Rzemienie count in the Encyklopedia, the Bursztyn from the trade does not.
    assert.deepEqual([ola.discovered['part:straps'], ola.discovered['part:amber']], [1, undefined]);
    assert.equal(ala.discovered['part:straps'], undefined);
  });

  // The author's "Konieczne" (4.11.2026, after a player's question on the
  // chat): the camp's wood, stone and ore in the Wymiana too, as in the
  // Gildia's Wymiana.
  test('the camp resources go in a trade too, and stay out of the Encyklopedia record', async () => {
    const stock = (name, resources) => db().then((database) => database.prepare('UPDATE characters SET resources = ? WHERE name = ?').bind(JSON.stringify(resources), name).run());
    const held = async (name) => {
      const found = await (await db()).prepare('SELECT resources, foreign_stacks FROM characters WHERE name = ?').bind(name).first();
      return { resources: JSON.parse(found.resources), foreign: JSON.parse(found.foreign_stacks) };
    };
    await stock('Ala', { wood: 120, stone: 5, 'iron-ore': 0 });
    await stock('Ola', { wood: 0, stone: 40, 'iron-ore': 15 });
    const id = await opened();
    assert.equal((await trade(players.ala, 'offer', { id, offer: { resources: { stone: 6 } } })).data.error.code, 'not_enough');
    assert.equal((await trade(players.ala, 'offer', { id, offer: { resources: { gold: 1 } } })).data.error.code, 'invalid_offer');
    assert.equal((await trade(players.ala, 'offer', { id, offer: { resources: { wood: 1.5 } } })).data.error.code, 'invalid_offer');
    await trade(players.ala, 'offer', { id, offer: { resources: { wood: 100 } } });
    const offered = await trade(players.ola, 'offer', { id, offer: { resources: { stone: 30, 'iron-ore': 15 } } });
    assert.deepEqual(
      offered.data.trade.theirs.resources.map((stack) => [stack.id, stack.name, stack.count]),
      [['wood', 'Drewno', 100]],
    );
    assert.deepEqual(
      offered.data.trade.mine.resources.map((stack) => [stack.id, stack.count]),
      [
        ['stone', 30],
        ['iron-ore', 15],
      ],
    );
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    const done = await trade(players.ala, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.data.trade.state, 'done', JSON.stringify(done.data));
    const ala = await held('Ala');
    const ola = await held('Ola');
    assert.deepEqual(ala.resources, { wood: 20, stone: 35, 'iron-ore': 15 });
    assert.deepEqual(ola.resources, { wood: 100, stone: 10 });
    assert.equal(Object.keys(ala.foreign).filter((key) => key.startsWith('resource:')).length, 0);
    assert.equal(Object.keys(ola.foreign).filter((key) => key.startsWith('resource:')).length, 0);
  });

  // A moderator (poz. 265), 4.12.2026: an item a gem is being set in left
  // the bag meanwhile, and the gem came back instead of going in. Such an
  // item is offered only after the setting; one whose setting began after
  // the offer ends the trade at its confirmation, and nothing moves.
  test('an item a gem is being set in is not offered, and a setting begun after the offer ends the trade', async () => {
    const given = await inBag('Ala', amulet(10));
    const id = await opened();
    const setting = async () =>
      (await db())
        .prepare("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'jewels', 'workshop', 60, ?, ?, 'x', 100, ?)")
        .bind((await row('Ala')).id, Date.now(), Date.now() + 3600000, JSON.stringify({ set: true, item: given, gem: 'quartz' }))
        .run();
    await setting();
    const refused = await trade(players.ala, 'offer', { id, offer: { items: [given] } });
    assert.equal(refused.data.error.code, 'setting_under_way');
    assert.equal(refused.data.error.message, 'W tym przedmiocie trwa oprawianie kamienia. Poczekaj, aż się skończy.');
    await (await db()).prepare('DELETE FROM activities').run();
    const offered = await trade(players.ala, 'offer', { id, offer: { items: [given] } });
    assert.equal(offered.status, 200, JSON.stringify(offered.data));
    const locked = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    assert.equal(locked.data.trade.state, 'locked');
    await setting();
    assert.equal((await trade(players.ala, 'confirm', { id, version: locked.data.trade.version })).data.error.code, 'stale');
    const kept = await (await db()).prepare('SELECT character_id FROM items WHERE id = ?').bind(given).first();
    assert.equal(kept.character_id, (await row('Ala')).id);
  });

  test('a confirmation is for the offers as seen, and a trade that lost its items moves nothing', async () => {
    const given = await inBag('Ala', amulet(3));
    const id = await opened();
    const seen = (await trade(players.ala, 'offer', { id, offer: { items: [given] } })).data.trade;
    await trade(players.ola, 'offer', { id, offer: { gold: 50 } });
    assert.equal((await trade(players.ala, 'confirm', { id, version: seen.version })).data.error.code, 'changed');
    const now = await current(players.ala);
    await trade(players.ala, 'confirm', { id, version: now.version });
    // The amulet leaves Ala's bag before Ola confirms.
    await (await db()).prepare('DELETE FROM items WHERE id = ?').bind(given).run();
    const stale = await trade(players.ola, 'confirm', { id, version: now.version });
    assert.equal(stale.data.error.code, 'stale');
    assert.deepEqual([(await row('Ala')).gold, (await row('Ola')).gold], [500, 500]);
    assert.equal(await current(players.ola), null);
  });

  test('goes on while a character is away, on an exploration or at work', async () => {
    // The author: "Niech system pozwala na Wymianę i różne działania na
    // przedmiotach w czasie zbierania ziół itp."
    assert.equal((await call('POST', '/api/hunts', { cookie: players.ola, body: { areaId: 'windfalls-edge', minutes: 5 } })).status, 201);
    const id = await opened();
    await (await db()).prepare('UPDATE characters SET gold = 100').run();
    assert.equal((await trade(players.ola, 'offer', { id, offer: { gold: 5 } })).status, 200);
    const offered = await trade(players.ala, 'offer', { id, offer: { gold: 7 } });
    assert.equal(offered.status, 200);
    const locked = await trade(players.ala, 'confirm', { id, version: offered.data.trade.version });
    assert.equal(locked.status, 200, JSON.stringify(locked.data));
    const done = await trade(players.ola, 'confirm', { id, version: locked.data.trade.version });
    assert.equal(done.data.trade.state, 'done', JSON.stringify(done.data));
    assert.deepEqual([(await row('Ala')).gold, (await row('Ola')).gold], [98, 102]);
  });

  test('only with a player online, who takes trades, and not after too many turned down', async () => {
    const ola = (await row('Ola')).id;
    await (await db()).prepare("UPDATE users SET seen_at = 0 WHERE login = 'Ola'").run();
    const offline = await trade(players.ala, 'propose', { id: ola });
    assert.equal(offline.data.error.code, 'offline');
    assert.equal(offline.data.error.message, 'Gracz Ola nie jest online.');
    await call('GET', '/api/chat/latest', { cookie: players.ola });
    // Turned down rejectionsInRow times in a row: a pause.
    const { rejectionsInRow } = content.community.trade;
    for (let i = 0; i < rejectionsInRow; i += 1) {
      const proposed = await trade(players.ala, 'propose', { id: ola });
      assert.equal(proposed.status, 200, JSON.stringify(proposed.data));
      await trade(players.ola, 'answer', { id: proposed.data.trade.id, accept: false });
    }
    assert.equal((await trade(players.ala, 'propose', { id: ola })).data.error.code, 'paused');
    // Ola blocks Ala, or takes no trades at all.
    await (await db()).prepare('DELETE FROM trades').run();
    const ala = (await row('Ala')).id;
    await trade(players.ola, 'block', { id: ala });
    assert.equal((await trade(players.ala, 'propose', { id: ola })).data.error.code, 'refused');
    // Ala's sheet shows the block, and lifts it.
    assert.equal((await call('GET', '/api/profile/Ala', { cookie: players.ola })).data.profile.tradeBlocked, true);
    await trade(players.ola, 'block', { id: ala, blocked: false });
    assert.deepEqual((await call('GET', '/api/trade/settings', { cookie: players.ola })).data.blocked, []);
    // So does the list in the settings.
    await trade(players.ola, 'block', { id: ala });
    const settings = (await call('GET', '/api/trade/settings', { cookie: players.ola })).data;
    assert.deepEqual(settings.blocked.map(({ name }) => name), ['Ala']);
    await trade(players.ola, 'block', { user: settings.blocked[0].user, blocked: false });
    await trade(players.ola, 'settings', { off: true });
    assert.equal((await trade(players.ala, 'propose', { id: ola })).data.error.code, 'refused');
    // The sheet tells Ola she blocks no one now.
    assert.equal((await call('GET', '/api/profile/Ala', { cookie: players.ola })).data.profile.tradeBlocked, false);
  });

  // 1272 (26.11.2026): the warning under the other side's offer.
  test("the other side's offer tells which potions the character may use, from their level or with their recipes", async () => {
    const offered = { 'lesser-healing': 2, 'greater-healing': 1 };
    await (await db()).prepare("UPDATE characters SET potions = ? WHERE name = 'Ola'").bind(JSON.stringify(offered)).run();
    const id = await opened();
    assert.equal((await trade(players.ola, 'offer', { id, offer: { potions: offered } })).status, 200);
    const seen = async () => Object.fromEntries((await current(players.ala)).theirs.potions.map((potion) => [potion.id, [potion.level, potion.usable]]));
    assert.deepEqual(await seen(), { 'lesser-healing': [1, true], 'greater-healing': [45, false] });
    // Alchemia at the 45th knows its recipe, at the 20th level of the character.
    await (await db()).prepare("UPDATE characters SET professions = ? WHERE name = 'Ala'").bind(JSON.stringify({ alchemy: { level: 45, xp: 0 } })).run();
    assert.deepEqual(await seen(), { 'lesser-healing': [1, true], 'greater-healing': [45, true] });
    // The 45th level of the character, with no Alchemia.
    await (await db()).prepare("UPDATE characters SET professions = '{}', level = 45 WHERE name = 'Ala'").run();
    assert.deepEqual(await seen(), { 'lesser-healing': [1, true], 'greater-healing': [45, true] });
  });

  test('opens at character level 20 for both sides, and a trade begun below it moves nothing', async () => {
    const { minLevel } = content.community.trade;
    const ola = (await row('Ola')).id;
    // Ala below the level: no proposal.
    await (await db()).prepare("UPDATE characters SET level = ? WHERE name = 'Ala'").bind(minLevel - 1).run();
    const early = await trade(players.ala, 'propose', { id: ola });
    assert.equal(early.data.error.code, 'trade_level');
    assert.equal(early.data.error.message, `Wymiana otworzy się na ${minLevel}. poziomie postaci.`);
    // Ola below it: no proposal to her either.
    await (await db()).prepare('UPDATE characters SET level = ?').bind(minLevel).run();
    await (await db()).prepare("UPDATE characters SET level = ? WHERE name = 'Ola'").bind(minLevel - 1).run();
    const other = await trade(players.ala, 'propose', { id: ola });
    assert.equal(other.data.error.code, 'trade_level_other');
    assert.equal(other.data.error.message, `Postać Ola wymieni się dopiero od ${minLevel}. poziomu.`);
    // A trade begun with both at the level, when one is below it (as one
    // begun before the rule): offers wait, a confirmation ends it unmoved.
    await (await db()).prepare('UPDATE characters SET level = ?').bind(minLevel).run();
    const id = await opened();
    const offered = await trade(players.ala, 'offer', { id, offer: { gold: 100 } });
    await (await db()).prepare("UPDATE characters SET level = ? WHERE name = 'Ala'").bind(minLevel - 1).run();
    assert.equal((await trade(players.ala, 'offer', { id, offer: { gold: 50 } })).data.error.code, 'trade_level');
    const confirmed = await trade(players.ola, 'confirm', { id, version: offered.data.trade.version });
    assert.equal(confirmed.data.error.code, 'trade_level_other');
    assert.equal((await (await db()).prepare('SELECT state FROM trades WHERE id = ?').bind(id).first()).state, 'cancelled');
    assert.deepEqual([(await row('Ala')).gold, (await row('Ola')).gold], [500, 500]);
  });

  test('a potion from a trade waits for its level of the character or its recipe, an item for its Tier, whatever its own level', async () => {
    // 1272 (26.11.2026): with no Alchemia at all, below the Profesje's
    // level, the Zwykła mikstura leczenia (10) waits for the 10th level of
    // the character, the Mniejsza (1) is drunk at once.
    await (await db()).prepare("UPDATE characters SET level = 6, hp = 1, hp_at = ?, potions = ? WHERE name = 'Ala'").bind(Date.now(), JSON.stringify({ 'lesser-healing': 3, healing: 2 })).run();
    const character = (await call('GET', '/api/character', { cookie: players.ala })).data.character;
    assert.equal(character.professions, null);
    assert.deepEqual(character.potions.map((potion) => [potion.id, potion.usable]), [['lesser-healing', true], ['healing', false]]);
    const drink = (potionId) => call('POST', '/api/potions/drink', { cookie: players.ala, body: { potionId } });
    const drunk = await drink('healing');
    assert.deepEqual([drunk.data.error.code, drunk.data.error.message], ['potion_level', 'Tej mikstury użyjesz od 10. poziomu postaci albo gdy poznasz jej przepis w Alchemii.']);
    const hunt = await call('POST', '/api/hunts', { cookie: players.ala, body: { areaId: 'windfalls-edge', minutes: 5, potions: { healing: 1 }, healBelow: 0.4 } });
    assert.deepEqual([hunt.data.error.code, hunt.data.error.message], ['potion_level', 'Zwykłą miksturę leczenia zabierzesz na wyprawę od 10. poziomu postaci albo gdy poznasz przepis w Alchemii.']);
    assert.equal((await drink('lesser-healing')).status, 200);
    // An item got in a trade is worn by its Tier, as an own find (the
    // author: "Niech przedmioty z Wymian i Targowiska działają w oparciu o
    // Tiery a nie poziomy samej broni"), and since 24.11.2026 within the
    // level lock: at level 30, items up to level 60.
    await (await db()).prepare("UPDATE characters SET level = 30, class_level = 9 WHERE name = 'Ala'").run();
    const strong = await inBag('Ala', { ...amulet(40), traded: 1 });
    assert.equal((await call('POST', `/api/items/${strong}/equip`, { cookie: players.ala })).status, 200);
    // A Tier II talisman waits for class level 10, from a trade too.
    const stone = await inBag('Ala', { ...generateItem({ baseId: 'holed-stone', level: 5 }, createRng('stone'), content), traded: 1 });
    const early = await call('POST', `/api/items/${stone}/equip`, { cookie: players.ala });
    assert.equal(early.data.error.code, 'class_level');
    assert.equal(early.data.error.message, 'Ten przedmiot założysz od poziomu klasy 10.');
    await (await db()).prepare("UPDATE characters SET class_level = 10 WHERE name = 'Ala'").run();
    assert.equal((await call('POST', `/api/items/${stone}/equip`, { cookie: players.ala })).status, 200);
  });
});
