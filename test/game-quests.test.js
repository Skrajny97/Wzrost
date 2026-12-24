// The Stół rozbiórki, the Bestiariusz, Awans, the narrator's quests, the first exploration and the professions through the API: a part of the game's tests split out of
// game.test.js (1.12.2026), so the deploy's eight shards share the
// longest of them and the game reaches the players sooner.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { classXpToNext, createRng, generateItem, itemName, meetingChances, monsterCombatant, notificationsDue, questPeriod, simulateHunt, unknownCreatures, upgradeCost, xpToNext } from '../src/engine/index.js';
import { engineCharacter } from '../src/server/characters.js';
import { skipTime } from '../src/server/testing.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { call, db, signUp: account } = useServer();
// What a new character finds in the abandoned camp (data/balance.json).
const supply = content.balance.startingSupply;

async function signUp(login = 'karol') {
  const { cookie } = await account(login);
  return cookie;
}

// A chapter's words of skipping, whatever else it has (its name in the
// Samouczki, whether it may be told again: 1039).
const skipWords = ({ skipLabel, skippedText }) => ({ skipLabel, skippedText });

async function newCharacter(cookie, classId = 'warrior', name = 'Mira', appearance = 'female') {
  return call('POST', '/api/character', { cookie, body: { name, classId, appearance } });
}

// Moves the current hunt into the past, as if its time had passed. The seed is
// fixed, so the outcome is always the same: a random one now and then starts
// with the elite and brings no XP.
async function finishHunt() {
  await (await db())
    .prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'")
    .bind(Date.now() - 1)
    .run();
}


describe('Stół rozbiórki', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const craft = (body) => call('POST', '/api/craft/materials', { cookie, body });
  const salvage = (id) => call('POST', `/api/items/${id}/salvage`, { cookie });
  const salvageMany = (ids) => call('POST', '/api/items/salvage', { cookie, body: { ids } });
  const tableAt = async (level) =>
    (await db())
      .prepare(
        "INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', ?, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level",
      )
      .bind(level)
      .run();
  const stockMaterials = async (materials) => (await db()).prepare('UPDATE characters SET materials = ?').bind(JSON.stringify(materials)).run();
  // The table's queue moved `minutes` into the past, as if they had passed.
  async function wait(minutes) {
    const database = await db();
    const { crafting } = await database.prepare('SELECT crafting FROM characters').first();
    const shift = (order) => ({ ...order, startsAt: order.startsAt - minutes * 60000, endsAt: order.endsAt - minutes * 60000 });
    await database.prepare('UPDATE characters SET crafting = ?').bind(JSON.stringify(JSON.parse(crafting).map(shift))).run();
  }
  async function bagItem(rarityId = 'rare', level = 25) {
    const item = generateItem({ baseId: 'helmet', level, rarityId }, createRng('rozbiórka'), content);
    const { meta } = await (await db())
      .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters')
      .bind(JSON.stringify(item))
      .run();
    return { id: meta.last_row_id, item };
  }
  const parts = (view, id) => view.crafting.parts.find((part) => part.id === id).count;

  test('creatures leave materials, which wait at the table', async () => {
    // Four-hour explorations open at level 50.
    await (await db()).prepare('UPDATE characters SET level = 50, class_level = 2').run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    const found = report.summary.materials.map(({ key, count }) => [key, count]).sort();
    assert.ok(found.length > 0);
    assert.deepEqual(after.crafting.materials.map(({ key, count }) => [key, count]).sort(), found);
    assert.equal(after.crafting.pace, 0);
    // The fights name their materials, and items came only in chests.
    assert.deepEqual(report.fights.flatMap((fight) => fight.materials.map(({ key, count }) => [key, count])).length > 0, true);
    assert.ok(report.entries.some((entry) => /skrzyni|skrzynk|kuferek/.test(entry.text)));
  });

  test('the scrapper buys materials, 10 gold a piece times the rarity\'s factor (584 B), more with the Skup złomu', async () => {
    await stockMaterials({ 'material:common': 5, 'material:rare': 2 });
    await (await db()).prepare('UPDATE characters SET gold = 0').run();
    const sell = (body) => call('POST', '/api/materials/sell', { cookie, body });
    const stacks = (view) => view.crafting.materials.map((material) => [material.key, material.count, material.price]);
    assert.deepEqual(stacks(await character()), [
      ['material:common', 5, 10],
      ['material:rare', 2, 20],
    ]);
    assert.equal((await sell({ key: 'material:rare', count: 3 })).data.error.code, 'invalid_count');
    assert.equal((await sell({ key: 'material:rare', count: 0 })).data.error.code, 'invalid_count');
    assert.equal((await sell({ key: 'material:epic', count: 1 })).data.error.code, 'no_materials');
    assert.equal((await sell({ key: 'constructor:common', count: 1 })).data.error.code, 'no_materials');
    // A creature's own material of before #295, as an older page names it.
    assert.equal((await sell({ key: 'wolf-pelt:common', count: 1 })).data.error.code, 'no_materials');
    const sold = await sell({ key: 'material:common', count: 3 });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { count: 3, gold: 30 });
    assert.equal(sold.data.character.gold, 30);
    // The Skup złomu at level 5 pays half as much again.
    await (await db())
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'scrap-bench', 5, 0, 1 FROM characters")
      .run();
    assert.deepEqual(stacks(await character()), [
      ['material:common', 2, 15],
      ['material:rare', 2, 30],
    ]);
    const more = await sell({ key: 'material:rare', count: 2 });
    assert.deepEqual(more.data.sold, { count: 2, gold: 60 });
    assert.equal(more.data.character.gold, 90);
    assert.deepEqual(stacks(more.data.character), [['material:common', 2, 15]]);
  });

  test('without the table nothing is made; with it, materials become parts in time, for free', async () => {
    await stockMaterials({ 'material:common': 60, 'material:rare': 1 });
    const none = await craft({ all: true });
    assert.deepEqual([none.status, none.data.error.code], [409, 'no_table']);
    await tableAt(1);
    const before = await character();
    const { status, data } = await craft({ keys: ['material:common'] });
    assert.deepEqual([status, data.ordered], [200, 1]);
    const view = data.character.crafting;
    assert.deepEqual(view.materials.map((material) => material.key), ['material:rare']);
    // 60 parts of 5 minutes, a twentieth of that (minutesFactor), 10% faster at level 1: 14 minutes.
    const [order] = view.queue;
    assert.deepEqual([order.name, order.count, order.part, order.parts, (order.endsAt - order.startsAt) / 60000], ['Materiał pospolity', 60, 'Ścinki', 60, 14]);
    assert.deepEqual([data.character.gold, data.character.resources], [before.gold, before.resources]);
    assert.equal(parts(data.character, 'scraps'), 0);
    await wait(14);
    const later = await character();
    assert.deepEqual([later.crafting.queue.length, parts(later, 'scraps')], [0, 60]);
    // The next order counts from now, and the parts made stay: one rare
    // piece takes the least, a minute.
    const piece = (await craft({ all: true })).data.character.crafting.queue[0];
    assert.equal(piece.endsAt - piece.startsAt, 60000);
    await wait(1);
    const last = await character();
    assert.deepEqual([parts(last, 'scraps'), parts(last, 'straps'), last.crafting.materials.length], [60, 1, 0]);
  });

  test('the table takes higher rarities with its levels, and a stack too rare waits', async () => {
    await tableAt(1);
    await stockMaterials({ 'material:common': 2, 'material:unique': 1 });
    const rare = await craft({ keys: ['material:unique'] });
    assert.deepEqual([rare.status, rare.data.error.code], [409, 'too_rare']);
    assert.match(rare.data.error.message, /na poziomie 2\./);
    const view = (await character()).crafting;
    assert.deepEqual([view.level, view.maxRarity], [1, 'rare']);
    assert.deepEqual(view.materials.map(({ key, needs, minutes }) => [key, needs, minutes === null]), [
      ['material:common', null, false],
      ['material:unique', 2, true],
    ]);
    const { data } = await craft({ all: true });
    assert.deepEqual([data.ordered, data.skipped], [1, 1]);
    // An item takes the same levels: an epic one from level 3.
    const { id } = await bagItem('epic', 10);
    assert.equal((await character()).bag[0].salvage.needs, 3);
    const early = await salvage(id);
    assert.deepEqual([early.status, early.data.error.code], [409, 'too_rare']);
    await tableAt(3);
    assert.equal((await salvage(id)).status, 200);
  });

  test('from level 6 an order may bring extra parts, which come when it ends and show only then', async () => {
    await tableAt(10);
    await stockMaterials({ 'material:common': 40 });
    const { data } = await craft({ all: true });
    // A quarter of a part for each of the 40 at level 10, drawn with the
    // order but not shown before it ends: taken off and ordered again, it
    // would be drawn anew.
    const [order] = data.character.crafting.queue;
    assert.deepEqual([order.parts, order.bonus], [40, undefined]);
    const { crafting } = await (await db()).prepare('SELECT crafting FROM characters').first();
    assert.equal(JSON.parse(crafting)[0].bonus, 10);
    await wait((order.endsAt - order.startsAt) / 60000);
    assert.equal(parts(await character(), 'scraps'), 50);
  });

  test('the Runy made before the rename become Odłamki (now Okruchy kryształu), kept and on the table', async () => {
    const database = await db();
    const order = { id: 'a1', kind: 'item', name: 'Miecz', rarity: 'epic', partId: 'runes', parts: 2, startsAt: 0, endsAt: Date.now() + 3600000 };
    await database.prepare('UPDATE characters SET parts = ?, crafting = ?').bind(JSON.stringify({ runes: 3, scraps: 1 }), JSON.stringify([order])).run();
    const migration = readFileSync('migrations/0017_shards.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    assert.deepEqual(JSON.parse((await database.prepare('SELECT parts FROM characters').first()).parts), { scraps: 1, shards: 3 });
    const view = await character();
    assert.deepEqual([parts(view, 'shards'), parts(view, 'scraps'), view.crafting.queue[0].part], [3, 1, 'Okruchy kryształu']);
  });

  test('as many pieces of a stack as chosen go on the table, and the rest stays', async () => {
    await tableAt(1);
    await stockMaterials({ 'material:common': 5 });
    // One piece of five (the author: "Powinna być mozliwosc przerobienia
    // pojedynczej sztuki danego materiału").
    const { status, data } = await craft({ key: 'material:common', count: 1 });
    assert.equal(status, 200);
    const [order] = data.character.crafting.queue;
    assert.deepEqual([order.count, order.parts], [1, 1]);
    assert.deepEqual(
      data.character.crafting.materials.map(({ key, count }) => [key, count]),
      [['material:common', 4]],
    );
    // Then three more as a second order; never more than there are, nor none.
    assert.equal((await craft({ key: 'material:common', count: 3 })).data.character.crafting.queue[1].parts, 3);
    for (const count of [2, 0, 1.5, '1', undefined]) {
      const wrong = await craft({ key: 'material:common', count });
      assert.deepEqual([wrong.status, wrong.data.error.code], [400, 'invalid_count'], String(count));
    }
    assert.equal((await craft({ key: 'material:rare', count: 1 })).data.error.code, 'no_materials');
    assert.deepEqual((await character()).crafting.materials.map(({ count }) => count), [1]);
  });

  test('"Przerób wszystko" takes every stack while the queue has room', async () => {
    await tableAt(5);
    const limit = content.balance.crafting.queueLimit;
    await stockMaterials({ 'material:common': limit, 'material:rare': 2, 'material:unique': 2 });
    // The queue two short of full, a common piece in each order (#295: one
    // stack of each rarity, fewer than the queue holds).
    for (let i = 0; i < limit - 2; i++) assert.equal((await craft({ key: 'material:common', count: 1 })).status, 200);
    const { data } = await craft({ all: true });
    assert.equal(data.ordered, 2);
    assert.equal(data.character.crafting.materials.length, 1);
    const full = await craft({ all: true });
    assert.deepEqual([full.status, full.data.error.code], [409, 'queue_full']);
  });

  test('an item from the bag is taken apart into parts of its rarity', async () => {
    await tableAt(1);
    const { id, item } = await bagItem('rare', 25);
    const { status, data } = await salvage(id);
    assert.equal(status, 200);
    // 2 + 25 / 10: 4 Rzemienie, 8 minutes each, a twentieth of that
    // (minutesFactor), 10% faster: 1.45 minutes, a minute.
    assert.deepEqual([data.salvage.name, data.salvage.part, data.salvage.parts], [itemName(item, content), 'Rzemienie', 4]);
    assert.equal(data.character.bag.length, 0);
    assert.equal(data.character.crafting.queue[0].endsAt - data.character.crafting.queue[0].startsAt, 60000);
    assert.equal((await salvage(id)).status, 404);
    await wait(1);
    assert.equal(parts(await character(), 'straps'), 4);
  });

  test('two taps on "Rozbierz" make one order', async () => {
    await tableAt(1);
    const { id } = await bagItem();
    const taps = await Promise.all([salvage(id), salvage(id)]);
    const [won, lost] = taps.sort((a, b) => a.status - b.status);
    assert.equal(won.status, 200);
    assert.ok([404, 409].includes(lost.status), `${lost.status}`);
    const view = await character();
    assert.equal(view.crafting.queue.length, 1);
    assert.equal(view.bag.length, 0);
  });

  test('"Rozbierz kilka": several items at once, one order for each kind of part, the parts and the time as one by one', async () => {
    await tableAt(1);
    const first = await bagItem('rare', 25);
    const common = await bagItem('common', 3);
    const second = await bagItem('rare', 25);
    const { status, data } = await salvageMany([first.id, common.id, second.id]);
    assert.equal(status, 200);
    assert.equal(data.salvaged.count, 3);
    assert.deepEqual(
      data.salvaged.orders.map(({ part, parts }) => [part, parts]),
      [
        ['Rzemienie', 8],
        ['Ścinki', 2],
      ],
    );
    assert.equal(data.character.bag.length, 0);
    const [straps, scraps] = data.character.crafting.queue;
    // Two rare items in one order of 4 + 4 Rzemienie, a minute each as one
    // by one (8 minutes a part, a twentieth of that, 10% faster); the common
    // one alone, with its name: 2 Ścinki, the least, a minute.
    assert.deepEqual([straps.name, straps.count, straps.parts, straps.endsAt - straps.startsAt], ['Przedmioty', 2, 8, 2 * 60000]);
    assert.deepEqual([scraps.name, scraps.count, scraps.parts, scraps.endsAt - scraps.startsAt], [itemName(common.item, content), 1, 2, 60000]);
    assert.equal(scraps.startsAt, straps.endsAt);
    assert.equal((await salvageMany([first.id])).status, 404);
    await wait(3);
    const after = await character();
    assert.deepEqual([parts(after, 'straps'), parts(after, 'scraps'), after.crafting.queue.length], [8, 2, 0]);
  });

  test('"Rozbierz kilka" takes all the marked items or none', async () => {
    await tableAt(1);
    const kept = await bagItem('rare', 25);
    const worn = await bagItem('common', 3);
    await call('POST', `/api/items/${worn.id}/equip`, { cookie });
    const epic = await bagItem('epic', 10);
    const refused = async (ids) => {
      const { status, data } = await salvageMany(ids);
      return [status, data.error.code];
    };
    assert.deepEqual(await refused([kept.id, worn.id]), [409, 'equipped']);
    assert.deepEqual(await refused([kept.id, 999999]), [404, 'item_not_found']);
    assert.deepEqual(await refused([kept.id, epic.id]), [409, 'too_rare']);
    assert.deepEqual(await refused([]), [400, 'invalid_items']);
    assert.deepEqual(await refused(['1']), [400, 'invalid_items']);
    const view = await character();
    assert.deepEqual([view.crafting.queue.length, view.bag.length], [0, 2]);
  });

  test('"Rozbierz kilka" needs the Stół rozbiórki built in the camp', async () => {
    const ids = [(await bagItem()).id, (await bagItem()).id];
    const { status, data } = await salvageMany(ids);
    assert.deepEqual([status, data.error.code], [409, 'no_table']);
    const view = await character();
    assert.deepEqual([view.crafting.pace, view.crafting.queue.length, view.bag.length], [0, 0, 2]);
  });

  test('"Rozbierz kilka" twice at once makes the orders once', async () => {
    await tableAt(1);
    const ids = [(await bagItem()).id, (await bagItem()).id];
    const taps = await Promise.all([salvageMany(ids), salvageMany(ids)]);
    const [won, lost] = taps.sort((a, b) => a.status - b.status);
    assert.equal(won.status, 200);
    assert.ok([404, 409].includes(lost.status), `${lost.status}`);
    const view = await character();
    assert.deepEqual([view.crafting.queue.length, view.crafting.queue[0].count, view.bag.length], [1, 2, 0]);
  });

  test('"Rozbierz kilka" needs a place in the queue for each kind of part', async () => {
    await tableAt(1);
    // One order fewer than the queue takes waiting (29 of 30), each an hour more.
    const hour = 3600000;
    const waiting = Array.from({ length: content.balance.crafting.queueLimit - 1 }, (_, index) => ({
      id: `w${index}`,
      kind: 'material',
      key: 'material:common',
      count: 1,
      partId: 'scraps',
      parts: 1,
      bonus: 0,
      startsAt: Date.now() + index * hour,
      endsAt: Date.now() + (index + 1) * hour,
    }));
    await (await db()).prepare('UPDATE characters SET crafting = ?').bind(JSON.stringify(waiting)).run();
    const rares = [(await bagItem('rare', 25)).id, (await bagItem('rare', 25)).id];
    const common = (await bagItem('common', 3)).id;
    const two = await salvageMany([...rares, common]);
    assert.deepEqual([two.status, two.data.error.code], [409, 'queue_full']);
    assert.match(two.data.error.message, /potrzebują ich: 2, a wolne miejsca w kolejce: 1/);
    assert.equal((await salvageMany(rares)).status, 200);
    const full = await salvageMany([common]);
    assert.deepEqual([full.status, full.data.error.code], [409, 'queue_full']);
    assert.match(full.data.error.message, /pełna/);
    assert.equal((await character()).bag.length, 1);
  });

  test('a worn item cannot be taken apart; one in the bag can, also during an exploration, and the table works on', async () => {
    await tableAt(1);
    const { id } = await bagItem('common', 3);
    await call('POST', `/api/items/${id}/equip`, { cookie });
    assert.equal((await salvage(id)).data.error.code, 'equipped');
    await call('POST', `/api/items/${id}/unequip`, { cookie });
    await stockMaterials({ 'material:common': 1 });
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    assert.equal((await salvage(id)).status, 200);
    assert.equal((await craft({ all: true })).status, 200);
  });

  test('"Pomiń czas" at the table in test mode ends every order', async () => {
    await tableAt(1);
    await stockMaterials({ 'material:common': 2, 'material:rare': 1 });
    await craft({ all: true });
    const skipped = await call('POST', '/api/test/skip-craft', { cookie });
    assert.equal(skipped.status, 200);
    assert.deepEqual([skipped.data.character.crafting.queue.length, parts(skipped.data.character, 'scraps'), parts(skipped.data.character, 'straps')], [0, 2, 1]);
  });
});

describe('Bestiariusz', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const fought = (report) => [...new Set(report.fights.flatMap((fight) => fight.enemies.map((enemy) => enemy.monsterId)))].sort();
  async function hunt() {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    await finishHunt();
    return (await call('POST', '/api/hunts/claim', { cookie })).data;
  }

  test('every inner region lists its creatures, and those fought become known', async () => {
    const { data } = await call('GET', '/api/content');
    const edge = data.regions[0].areas.find((area) => area.id === 'windfalls-edge');
    assert.deepEqual(edge.dangers.map((danger) => danger.monsterId), ['wolf', 'badger', 'squirrel', 'grass-snake', 'wisp']);
    assert.deepEqual([edge.dangers[0].name, edge.dangers[0].minLevel, edge.dangers[0].maxLevel], ['Wilk', 1, 5]);
    assert.deepEqual(edge.dangers.at(-1).elite, true);
    // Each with its chance of coming in a fight, met or not.
    const chances = meetingChances(content.areasById['windfalls-edge'], content);
    assert.deepEqual(edge.dangers.map((danger) => danger.chance), edge.dangers.map((danger) => chances.get(danger.monsterId)));
    assert.ok(data.regions.every((region) => region.areas.every((area) => area.dangers.every((danger) => danger.chance > 0))));
    // The whole land's list: every creature of its inner regions, no chances.
    assert.equal(data.regions[0].dangers.length, 23);
    assert.ok(data.regions[0].dangers.every((danger) => danger.chance === undefined && danger.name));
    // Its weak points and its Odporność na magię (1074 A, #193): the share
    // of more damage and the resistance at the middle of its levels, as in a
    // fight (1689 A); the page turns it into a percent against the
    // character's level with resistK.
    const places = data.regions.flatMap((region) => region.areas);
    const all = places.flatMap((area) => area.dangers);
    for (const danger of all) {
      const monster = content.monstersById[danger.monsterId];
      const middle = Math.round((danger.minLevel + danger.maxLevel) / 2);
      assert.deepEqual(danger.weak, monster.weaknesses);
      const creature = monsterCombatant({ monsterId: danger.monsterId, level: middle, id: 'e1' }, content);
      assert.equal(danger.magicResist, creature.magicResist || undefined);
      assert.equal(danger.armor, creature.armor || undefined);
    }
    assert.ok(all.some((danger) => danger.weak) && all.some((danger) => danger.magicResist > 0));
    assert.deepEqual(data.resistK, { base: content.balance.combat.kBase, perLevel: content.balance.combat.kPerLevel });
    assert.deepEqual((await call('GET', '/api/character', { cookie })).data.character.met, []);
    const { report, character } = await hunt();
    assert.ok(fought(report).length > 0);
    assert.deepEqual([...character.met].sort(), fought(report));
  });

  test('characters made before know the creatures of the reports they keep', async () => {
    const { report } = await hunt();
    const database = await db();
    await database.prepare('ALTER TABLE characters DROP COLUMN met').run();
    const migration = readFileSync('migrations/0018_met_monsters.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    const { character } = (await call('GET', '/api/character', { cookie })).data;
    assert.deepEqual([...character.met].sort(), fought(report));
  });

  test('its chest opens once every creature of the inner region is met, once', async () => {
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.regions[0].areas[0].chest, { gold: 30, timePoints: 5, systemPoints: 20 });
    const open = (area) => call('POST', '/api/bestiary/chest', { cookie, body: { area } });
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual(before.bestiary, []);
    assert.equal((await open('nowhere')).status, 404);
    const database = await db();
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(['wolf', 'badger'])).run();
    const shut = await open('windfalls-edge');
    assert.deepEqual([shut.status, shut.data.error.code], [409, 'not_ready']);
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(['wolf', 'badger', 'squirrel', 'grass-snake', 'wisp'])).run();
    const opened = await open('windfalls-edge');
    assert.equal(opened.status, 200);
    assert.deepEqual(opened.data.chest, { gold: 30, timePoints: 5, systemPoints: 20 });
    assert.equal(opened.data.character.gold, before.gold + 30);
    assert.equal(opened.data.character.timePoints, before.timePoints + 5);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 20);
    assert.deepEqual(opened.data.character.bestiary, ['windfalls-edge']);
    const again = await open('windfalls-edge');
    assert.deepEqual([again.status, again.data.error.code], [409, 'opened']);
    // Another inner region's list is not full with these.
    assert.equal((await open('fox-ravines')).data.error.code, 'not_ready');
  });

  test("a whole land's chest opens once every creature of its inner regions is met, once", async () => {
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.regions[0].chest, { gold: 305, timePoints: 56, systemPoints: 25 });
    const open = (region) => call('POST', '/api/bestiary/chest', { cookie, body: { region } });
    assert.equal((await open('moon')).status, 404);
    const all = data.regions[0].dangers.map((danger) => danger.monsterId);
    const database = await db();
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(all.slice(0, -1))).run();
    const shut = await open('windfalls');
    assert.deepEqual([shut.status, shut.data.error.code], [409, 'not_ready']);
    assert.match(shut.data.error.message, /tej krainy/);
    await database.prepare('UPDATE characters SET met = ?, bestiary = ?').bind(JSON.stringify(all), '[]').run();
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    const opened = await open('windfalls');
    assert.equal(opened.status, 200);
    assert.deepEqual(opened.data.chest, { gold: 305, timePoints: 56, systemPoints: 25 });
    assert.equal(opened.data.character.gold, before.gold + 305);
    assert.equal(opened.data.character.timePoints, before.timePoints + 56);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 25);
    assert.deepEqual(opened.data.character.bestiary, ['windfalls']);
    assert.equal((await open('windfalls')).data.error.code, 'opened');
    // The inner regions' chests stay to open on their own.
    assert.equal((await call('POST', '/api/bestiary/chest', { cookie, body: { area: 'windfalls-edge' } })).status, 200);
  });

  test('a chest opened before new creatures joined its list opens again once they are met', async () => {
    const database = await db();
    const open = () => call('POST', '/api/bestiary/chest', { cookie, body: { area: 'windfalls-edge' } });
    // Opened before the Wiewiórka and the Zaskroniec came: kept by id alone.
    await database.prepare('UPDATE characters SET met = ?, bestiary = ?').bind(JSON.stringify(['wolf', 'badger', 'wisp']), '["windfalls-edge"]').run();
    assert.deepEqual((await call('GET', '/api/character', { cookie })).data.character.bestiary, []);
    assert.equal((await open()).data.error.code, 'not_ready');
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(['wolf', 'badger', 'wisp', 'squirrel', 'grass-snake'])).run();
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    const opened = await open();
    assert.equal(opened.status, 200);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 20);
    assert.deepEqual(opened.data.character.bestiary, ['windfalls-edge']);
    const { bestiary } = await database.prepare('SELECT bestiary FROM characters').first();
    assert.deepEqual(JSON.parse(bestiary), ['windfalls-edge:5']);
    assert.equal((await open()).data.error.code, 'opened');
  });

  test('chests opened before the Punkty Systemu get them once, by the migration', async () => {
    const database = await db();
    await database.prepare(`UPDATE characters SET bestiary = '["windfalls-edge","fox-ravines"]', system_points = 3`).run();
    const migration = readFileSync('migrations/0034_bestiary_system_points.sql', 'utf8').replace(/--.*$/gm, '').trim();
    await database.prepare(migration).run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.systemPoints, 3 + 2 * 20);
  });
});

describe('Awans', () => {
  test('a new character or class level heals fully when the report is claimed', async () => {
    const cookie = await signUp();
    await newCharacter(cookie, 'warrior');
    // One XP short of level 2: the fights hurt, and the level heals.
    await (await db()).prepare('UPDATE characters SET xp = ?').bind(xpToNext(1, content) - 1).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    await finishHunt();
    const { report, character } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.ok(character.level >= 2);
    assert.equal(character.hp, character.maxHp);
    assert.ok(report.system.includes('Awansowałaś. Twoje HP i Mana odnowiły się.'));
  });
});

describe('Zadania od narratora', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const claim = (period, index) => call('POST', '/api/quests/claim', { cookie, body: { period, index } });
  const claimAll = (period) => call('POST', '/api/quests/claim-all', { cookie, body: { period } });
  const chest = (period) => call('POST', '/api/quests/chest', { cookie, body: { period } });
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
  const store = async (quests) => (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(quests)).run();
  // The Stół rozbiórki's orders all done a minute ago.
  async function tableDone() {
    const database = await db();
    const { crafting } = await database.prepare('SELECT crafting FROM characters').first();
    const ended = JSON.parse(crafting).map((order) => ({ ...order, endsAt: Date.now() - 60000 }));
    await database.prepare('UPDATE characters SET crafting = ?').bind(JSON.stringify(ended)).run();
  }
  // Every quest of a period done, as if its work had been done.
  async function finishAll(periodId) {
    const quests = await stored();
    quests[periodId].quests = quests[periodId].quests.map((quest) => ({ ...quest, progress: quest.count }));
    await store(quests);
  }

  // Skraj Wiatrołomów has two creatures: a new character gets five quests
  // a day (each creature, creatures of any kind and the time) and three a
  // week, the general ones (creatures of any kind, the time and the inner
  // regions to open).
  test('a new character gets five daily and three general weekly quests, which end at midnight Polish time', async () => {
    const created = await newCharacter(await signUp('ola'), 'mage', 'Ola');
    assert.equal(created.data.character.quests.daily.quests.length, 5);
    const view = (await character()).quests;
    const now = Date.now();
    // The week's general quests before the Stół rozbiórki stands: creatures
    // of any kind, the time and the inner regions.
    assert.deepEqual(view.weekly.quests.map((quest) => quest.kind).sort(), ['explore', 'killAny', 'unlock']);
    for (const periodId of ['daily', 'weekly']) {
      assert.equal(view[periodId].quests.length, periodId === 'daily' ? 5 : 3);
      assert.equal(view[periodId].endsAt, questPeriod(periodId, now, content).endsAt);
      assert.ok(view[periodId].quests.every((quest) => quest.progress === 0 && !quest.done && !quest.claimed && quest.text.endsWith('.')));
      assert.deepEqual(view[periodId].chest, { ...content.quests.periods[periodId].chest, gold: 0, ready: false, opened: false });
    }
    assert.deepEqual([view.daily.name, view.weekly.name, view.monthly.name], ['Dzienne', 'Tygodniowe', 'Miesięczne']);
    // The month's: the general ones without the inner regions, which are
    // the week's, to the end of the month; its chest's gold by the level.
    assert.deepEqual(view.monthly.quests.map((quest) => quest.kind).sort(), ['explore', 'killAny']);
    assert.equal(view.monthly.endsAt, questPeriod('monthly', now, content).endsAt);
    assert.equal(view.monthly.chest.gold, 2000 + 400 * 1);
    // Drawn once and saved: the next request shows the same quests.
    assert.equal((await stored()).daily.period, questPeriod('daily', now, content).key);
    assert.deepEqual((await character()).quests, view);
  });

  test('a quest for a creature the class cannot reach is drawn anew and saved', async () => {
    await character();
    const quests = await stored();
    quests.daily.quests[0] = { kind: 'kill', target: 'she-wolf', count: 2, progress: 0, reward: { kind: 'gold', amount: 9 }, claimed: false };
    await store(quests);
    const view = (await character()).quests;
    assert.ok(view.daily.quests.every((quest) => quest.monsterId !== 'she-wolf'));
    const saved = await stored();
    assert.notEqual(saved.daily.quests[0].target, 'she-wolf');
    assert.deepEqual(saved.daily.quests.slice(1), quests.daily.quests.slice(1));
    assert.deepEqual((await character()).quests, view);
  });

  test('the creatures beaten and the minutes of a claimed exploration move the quests on', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    const beaten = {};
    for (const fight of report.fights.filter((candidate) => candidate.won === true)) {
      for (const enemy of fight.enemies) beaten[enemy.monsterId] = (beaten[enemy.monsterId] ?? 0) + 1;
    }
    for (const quest of [...after.quests.daily.quests, ...after.quests.weekly.quests]) {
      const all = Object.values(beaten).reduce((sum, count) => sum + count, 0);
      const expected = quest.kind === 'kill' ? (beaten[quest.monsterId] ?? 0) : quest.kind === 'killAny' ? all : quest.kind === 'explore' ? 30 : 0;
      assert.equal(quest.progress, Math.min(quest.count, expected), quest.text);
    }
  });

  test("the table's work counts: materials handed over and items taken apart", async () => {
    const quests = await stored();
    const quest = (kind, count) => ({ kind, count, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false });
    quests.daily.quests = [quest('process', 4), quest('salvage', 1)];
    await store(quests);
    const database = await db();
    await database
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters")
      .run();
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ 'material:common': 3 })).run();
    const item = generateItem({ baseId: 'helmet', level: 3, rarityId: 'common' }, createRng('zadanie'), content);
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run();
    await call('POST', '/api/craft/materials', { cookie, body: { all: true } });
    const ordered = (await call('POST', `/api/items/${meta.last_row_id}/salvage`, { cookie })).data.character;
    // Nothing counts until the orders end (the author: „zrób też tak zeby
    // zadania rozbiórki przedmiotów liczyły się po zakończonej rozbiórce”).
    assert.deepEqual(ordered.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[0, false], [0, false]]);
    await tableDone();
    const after = await character();
    assert.deepEqual(after.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[3, false], [1, true]]);
  });

  test('"Rozbierz kilka" counts every item taken apart', async () => {
    const quests = await stored();
    quests.daily.quests = [{ kind: 'salvage', count: 3, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }];
    await store(quests);
    const database = await db();
    await database
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters")
      .run();
    const ids = [];
    for (const seed of ['pierwszy', 'drugi']) {
      const item = generateItem({ baseId: 'helmet', level: 3, rarityId: 'common' }, createRng(seed), content);
      const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run();
      ids.push(meta.last_row_id);
    }
    const ordered = (await call('POST', '/api/items/salvage', { cookie, body: { ids } })).data.character;
    assert.deepEqual(ordered.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[0, false]]);
    await tableDone();
    const after = await character();
    assert.deepEqual(after.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[2, false]]);
  });

  test('a class level that opens an inner region counts toward "Odblokuj dostęp"', async () => {
    // Only a week asks for it. One class XP short of class level 5, which
    // opens Lisie Jary.
    const quests = await stored();
    quests.weekly.quests = [{ kind: 'unlock', count: 2, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }];
    await store(quests);
    await (await db()).prepare('UPDATE characters SET class_level = 4, class_xp = ?').bind(classXpToNext(4, content) - 1).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    await finishHunt();
    const after = (await call('POST', '/api/hunts/claim', { cookie })).data.character;
    assert.equal(after.classLevel, 5);
    assert.ok(after.quests.daily.quests.every((quest) => quest.kind !== 'unlock'));
    const unlock = after.quests.weekly.quests.find((quest) => quest.kind === 'unlock');
    assert.deepEqual([unlock.progress, unlock.count, unlock.done, unlock.text], [1, 2, false, 'Odblokuj dostęp do 2 nowych regionów.']);
  });

  test('a quest done gives its reward once: gold, a resource or parts', async () => {
    const quests = await stored();
    const rewards = [{ kind: 'resource', id: 'iron-ore', amount: 7 }, { kind: 'gold', amount: 40 }, { kind: 'part', id: 'scraps', amount: 2 }];
    quests.daily.quests = quests.daily.quests.map((quest, index) => ({ ...quest, progress: index < 3 ? quest.count : 0, reward: rewards[index] ?? quest.reward }));
    await store(quests);
    const before = await character();
    assert.equal((await claim('daily', 3)).data.error.code, 'not_done');
    const ore = await claim('daily', 0);
    assert.equal(ore.status, 200);
    assert.deepEqual(ore.data.reward, rewards[0]);
    assert.equal(ore.data.character.resources['iron-ore'], before.resources['iron-ore'] + 7);
    assert.equal((await claim('daily', 0)).data.error.code, 'claimed');
    assert.equal((await claim('daily', 1)).data.character.gold, before.gold + 40);
    const parts = (await claim('daily', 2)).data.character.crafting.parts.find((part) => part.id === 'scraps').count;
    assert.equal(parts, 2);
    const after = await character();
    assert.deepEqual(after.quests.daily.quests.map((quest) => quest.claimed), [true, true, true, false, false]);
    assert.equal((await claim('yearly', 0)).status, 400);
    assert.equal((await claim('daily', 9)).status, 404);
    assert.equal((await claim('daily', '0')).status, 404);
  });

  test('#458: herbs, minerals, the land\'s materials, Odłamki Rdzenia and a Zwój utrwalenia go where they belong', async () => {
    const quests = await stored();
    const [material] = Object.values(content.materialsByMonster);
    const piece = `${material.id}:${material.rarity}`;
    const rewards = [
      { kind: 'herb', id: 'comfrey', amount: 5 },
      { kind: 'mineral', id: 'quartz', amount: 3 },
      { kind: 'material', id: piece, amount: 2 },
      { kind: 'shards', amount: 4 },
      { kind: 'scroll', id: content.quests.rewards.scroll, amount: 1 },
    ];
    quests.daily.quests = quests.daily.quests.map((quest, index) => ({ ...quest, progress: quest.count, reward: rewards[index] }));
    await store(quests);
    const row = async () => (await db()).prepare('SELECT herbs, minerals, materials, core, steady_scrolls FROM characters').first();
    const before = await row();
    const response = await claimAll('daily');
    assert.equal(response.status, 200);
    // The message names them.
    for (const reward of response.data.rewards.filter((one) => one.kind !== 'shards')) assert.ok(reward.name && reward.name !== reward.id, JSON.stringify(reward));
    const after = await row();
    const count = (text, id) => JSON.parse(text ?? '{}')[id] ?? 0;
    assert.equal(count(after.herbs, 'comfrey'), count(before.herbs, 'comfrey') + 5);
    assert.equal(count(after.minerals, 'quartz'), count(before.minerals, 'quartz') + 3);
    assert.equal(count(after.materials, piece), count(before.materials, piece) + 2);
    assert.equal(JSON.parse(after.core).shards, (JSON.parse(before.core).shards ?? 0) + 4);
    assert.equal(after.steady_scrolls, before.steady_scrolls + 1);
    // Taken once.
    assert.equal((await claim('daily', 0)).data.error.code, 'claimed');
  });

  test('"Odbierz wszystkie" takes every reward of the period done and not taken yet, summed', async () => {
    const quests = await stored();
    const rewards = [
      { kind: 'resource', id: 'iron-ore', amount: 7 },
      { kind: 'gold', amount: 40 },
      { kind: 'resource', id: 'iron-ore', amount: 3 },
      { kind: 'part', id: 'scraps', amount: 2 },
    ];
    // Five quests, the fifth not done.
    quests.daily.quests = quests.daily.quests.map((quest, index) => ({
      ...quest,
      progress: index < 4 ? quest.count : 0,
      reward: rewards[index] ?? quest.reward,
    }));
    await store(quests);
    const before = await character();
    assert.equal((await claim('daily', 3)).status, 200);
    const all = await claimAll('daily');
    assert.equal(all.status, 200);
    assert.deepEqual(all.data.rewards, rewards.slice(0, 3));
    const after = all.data.character;
    assert.equal(after.resources['iron-ore'], before.resources['iron-ore'] + 10);
    assert.equal(after.gold, before.gold + 40);
    assert.equal(after.crafting.parts.find((part) => part.id === 'scraps').count, 2);
    assert.deepEqual(after.quests.daily.quests.map((quest) => quest.claimed), [true, true, true, true, false]);
    // The week's quests and the chest wait for their own taps.
    assert.ok(after.quests.weekly.quests.every((quest) => !quest.claimed));
    assert.equal(after.quests.daily.chest.opened, false);
    assert.equal((await claimAll('daily')).data.error.code, 'nothing_to_claim');
    assert.equal((await claimAll('weekly')).data.error.code, 'nothing_to_claim');
    assert.equal((await claimAll('yearly')).status, 400);
  });

  test('two taps on "Odbierz wszystkie" give the rewards once', async () => {
    const quests = await stored();
    quests.daily.quests = quests.daily.quests.map((quest) => ({ ...quest, progress: quest.count, reward: { kind: 'gold', amount: 10 } }));
    await store(quests);
    const before = await character();
    const taps = await Promise.all([claimAll('daily'), claimAll('daily')]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    assert.equal((await character()).gold, before.gold + 10 * quests.daily.quests.length);
  });

  test('all the daily quests done open the chest: Punkty Czasu and Punkty Systemu, once', async () => {
    const before = await character();
    assert.equal((await chest('daily')).data.error.code, 'not_ready');
    await finishAll('daily');
    assert.equal((await character()).quests.daily.chest.ready, true);
    const opened = await chest('daily');
    assert.equal(opened.status, 200);
    assert.deepEqual(opened.data.chest, { gold: 0, timePoints: 30, systemPoints: 5, item: null });
    assert.equal(opened.data.character.timePoints, before.timePoints + 30);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 5);
    assert.equal(opened.data.character.quests.daily.chest.opened, true);
    assert.equal((await chest('daily')).data.error.code, 'opened');
    // The quests' own rewards wait to be claimed.
    assert.ok(opened.data.character.quests.daily.quests.every((quest) => quest.done && !quest.claimed));
    // No quest of the week asks for daily chests (the author: "nie rób
    // otwierania skrzynek zadań jako zadania").
    assert.ok(!opened.data.character.quests.weekly.quests.some((quest) => quest.kind === 'dailies'));
  });

  test('the quests not done yet are drawn anew once a day, the week\'s once a week', async () => {
    const rolled = await call('POST', '/api/quests/reroll', { cookie, body: { period: 'daily' } });
    assert.equal(rolled.status, 200, JSON.stringify(rolled.data));
    assert.equal(rolled.data.character.quests.daily.rerolled, true);
    assert.ok(rolled.data.character.quests.daily.quests.every((quest) => quest.progress === 0 && !quest.claimed));
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'daily' } })).data.error.code, 'rerolled');
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'weekly' } })).status, 200);
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'weekly' } })).data.error.code, 'rerolled');
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'monthly' } })).status, 200);
    const again = await call('POST', '/api/quests/reroll', { cookie, body: { period: 'monthly' } });
    assert.equal(again.data.error.code, 'rerolled');
    assert.equal(again.data.error.message, 'Zadania tego miesiąca są już przelosowane.');
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'yearly' } })).data.error.code, 'invalid_period');
  });

  // A player (poz. 48) through the author, 16.11.2026: „będzie opcja, żeby
  // przelosować pojedyncze zadanie?” (1023 B).
  test('one quest not done yet is drawn anew by its die, once a quest; the others keep their progress', async () => {
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 30').run();
    const reroll = (period, index) => call('POST', '/api/quests/reroll', { cookie, body: { period, index } });
    const kept = await stored();
    // Begun but not done, whatever its count (a day can draw a quest of one).
    kept.daily.quests[1].progress = kept.daily.quests[1].count - 1;
    kept.daily.quests[2].progress = kept.daily.quests[2].count;
    await store(kept);
    const before = (await character()).quests.daily.quests;
    const rolled = await reroll('daily', 0);
    assert.equal(rolled.status, 200, JSON.stringify(rolled.data));
    const after = rolled.data.character.quests.daily;
    assert.equal(after.rerolled, false);
    assert.equal(after.quests[0].rerolled, true);
    assert.equal(after.quests[0].progress, 0);
    assert.ok(!before.slice(1).some((quest) => quest.kind === after.quests[0].kind && quest.monsterId === after.quests[0].monsterId), 'a quest the day does not ask for yet');
    assert.deepEqual(after.quests.slice(1).map(({ text, progress, rerolled }) => ({ text, progress, rerolled })), before.slice(1).map(({ text, progress }) => ({ text, progress, rerolled: false })));
    const again = await reroll('daily', 0);
    assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'rerolled', 'To zadanie jest już przelosowane.']);
    assert.equal((await reroll('daily', 2)).data.error.code, 'done');
    for (const index of [9, -1, '1', 1.5]) assert.equal((await reroll('daily', index)).data.error.code, 'no_quest');
    const second = await reroll('daily', 1);
    assert.equal(second.status, 200, JSON.stringify(second.data));
    assert.equal((await reroll('weekly', 0)).status, 200);
    // A page from before asks for the whole day: the quests drawn anew on
    // their own and the one done stay, the rest are drawn anew, and no die
    // is left for the day.
    const dayBefore = (await character()).quests.daily.quests;
    const whole = await call('POST', '/api/quests/reroll', { cookie, body: { period: 'daily' } });
    assert.equal(whole.status, 200, JSON.stringify(whole.data));
    const day = whole.data.character.quests.daily;
    assert.equal(day.rerolled, true);
    assert.deepEqual(day.quests.slice(0, 3).map((quest) => quest.text), dayBefore.slice(0, 3).map((quest) => quest.text));
    assert.equal((await reroll('daily', 3)).data.error.message, 'Dzisiejsze zadania są już przelosowane.');
  });

  test('the monthly chest holds gold by the level, 480 Punktów Czasu and 100 Punktów Systemu (the author, 761 C)', async () => {
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 30').run();
    await finishAll('monthly');
    const before = await character();
    assert.equal(before.quests.monthly.chest.ready, true);
    const opened = await chest('monthly');
    assert.equal(opened.status, 200, JSON.stringify(opened.data).slice(0, 300));
    assert.deepEqual(opened.data.chest, { gold: 2000 + 400 * 40, timePoints: 480, systemPoints: 100, item: null });
    const after = opened.data.character;
    assert.equal(after.gold, before.gold + 2000 + 400 * 40);
    assert.equal(after.timePoints, before.timePoints + 480);
    assert.equal(after.systemPoints, before.systemPoints + 100);
    assert.equal(after.quests.monthly.chest.opened, true);
    assert.equal((await chest('monthly')).data.error.code, 'opened');
  });

  test('the weekly chest also holds an item of the level for the class, with room in the backpack', async () => {
    await (await db()).prepare('UPDATE characters SET level = 14, class_level = 12').run();
    await finishAll('weekly');
    const database = await db();
    const filler = JSON.stringify(generateItem({ baseId: 'ring', level: 1 }, createRng('pełno'), content));
    await database.batch(
      Array.from({ length: content.balance.items.bagSlots }, () => database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(filler)),
    );
    assert.equal((await chest('weekly')).data.error.code, 'bag_full');
    await database.prepare('DELETE FROM items WHERE id = (SELECT MIN(id) FROM items)').run();
    const before = await character();
    const opened = await chest('weekly');
    assert.equal(opened.status, 200);
    const { chest: inside, character: after } = opened.data;
    assert.equal(after.timePoints, before.timePoints + 180);
    assert.equal(after.systemPoints, before.systemPoints + 30);
    const found = after.bag.find((item) => item.name === inside.item.name && item.level === 14);
    assert.ok(found, 'the item is in the backpack');
    assert.ok(Object.keys(content.quests.levels[0].chestRarities).includes(found.rarity));
    assert.ok(found.classIds === null || found.classIds.includes('warrior'));
    assert.equal(after.bag.length, content.balance.items.bagSlots);
  });

  test('two taps on the chest open it once', async () => {
    await finishAll('daily');
    const before = await character();
    const taps = await Promise.all([chest('daily'), chest('daily')]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    assert.equal((await character()).systemPoints, before.systemPoints + 5);
  });

  test("a new day draws new quests and keeps the week's; old characters get theirs on the first request", async () => {
    const quests = await stored();
    const week = quests.weekly;
    await store({ ...quests, daily: { ...quests.daily, period: '2000-01-01', quests: quests.daily.quests.map((quest) => ({ ...quest, progress: quest.count })) } });
    const view = (await character()).quests;
    assert.ok(view.daily.quests.every((quest) => quest.progress === 0));
    const now = await stored();
    assert.equal(now.daily.period, questPeriod('daily', Date.now(), content).key);
    assert.deepEqual(now.weekly, week);
    await (await db()).prepare("UPDATE characters SET quests = '{}'").run();
    assert.equal((await character()).quests.weekly.quests.length, 3);
    assert.ok((await stored()).weekly.period);
  });
});

describe('Pierwsza wyprawa', () => {
  test('the first exploration brings one plain weapon of the class, worn at once, and nothing else to wear', async () => {
    const cookie = await signUp();
    await newCharacter(cookie, 'mage');
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    await finishHunt();
    const { report, character } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(report.result, 'success');
    assert.equal(report.summary.itemsFound, 1);
    assert.equal(character.equipment.weapon.rarity, 'common');
    assert.ok(content.classesById.mage.weapons.includes(character.equipment.weapon.base));
    assert.deepEqual(character.bag, []);
    assert.ok(report.fights.every((fight) => !fight.elite && !fight.tough));
  });
});

describe('Profesje', () => {
  // In the game Zielarstwo and Alchemia open with the tab at character level
  // 10 (from version 0.0.9), and Rzemiosło has its square there too
  // (from 0.0.27, CRAFTING on in wrangler.jsonc), its Warsztat from level 15.
  test('open at level 10 with Zielarstwo, Alchemia and Rzemiosło', async () => {
    const cookie = await signUp();
    await newCharacter(cookie);
    await (await db()).prepare('UPDATE characters SET level = 9').run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.professions, null);
    await (await db()).prepare('UPDATE characters SET level = 10').run();
    const { professions } = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual(professions.list.map(({ id, soon, locked }) => [id, soon, locked]), [
      ['herbalism', false, false],
      ['alchemy', false, false],
      ['crafting', false, true],
      ['mining', false, true],
      ['jewelcrafting', false, true],
      ['fishing', false, true],
      ['farming', false, true],
      ['cooking', false, true],
    ]);
    assert.equal(professions.workshop, null);
  });
});
