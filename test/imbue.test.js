// The Zaklinaczka's zaklęcie żywiołu (the Osada, part III, question 101 A):
// a weapon turns a share of its blows into an element, a body armour gets
// the Odporność na magię whatever the element (#193; the element's
// resistance before), for gold and parts of the item's rarity (#308; up to
// 0.7.36 the element's material, or parts of two rarities in its place).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { computeStats, createRng, generateItem, imbueBlock, imbueCost, imbueEffect, itemProperties, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.imbue;
const sword = generateItem({ baseId: 'sword', level: 20, rarity: 'rare' }, createRng('miecz'), content);
const chainmail = generateItem({ baseId: 'chainmail', level: 20, rarity: 'rare' }, createRng('kolczuga'), content);

describe('the zaklęcie żywiołu in the engine', () => {
  test("it costs gold and parts of the item's rarity, whatever the element (#308)", () => {
    for (const { element } of tuning.elements) assert.ok(content.elementsById[element], element);
    for (const rarity of Object.keys(content.raritiesById)) {
      const cost = imbueCost({ ...sword, rarity }, content);
      assert.equal(content.partsById[cost.part].rarity, rarity);
      assert.equal(cost.count, tuning.partCount);
    }
    // The gold grows with the item's level and its rarity's sale multiplier.
    assert.equal(imbueCost(sword, content).gold, Math.round(tuning.goldPerLevel * sword.level * content.raritiesById[sword.rarity].sell));
  });

  test('a weapon takes a share of its damage in the element, a body armour the Odporność na magię', () => {
    assert.deepEqual(imbueEffect(sword, 'fire', content), { element: 'fire', share: tuning.weaponShare });
    const armour = imbueEffect(chainmail, 'fire', content);
    assert.equal(armour.stat, 'resist.magic');
    assert.ok(armour.value > 0);
    // The same whatever the element.
    for (const { element } of tuning.elements) assert.deepEqual(imbueEffect(chainmail, element, content), { ...armour, element }, element);
    const character = newCharacter('warrior', { level: 20 });
    const before = computeStats(character, [chainmail], content).bonuses.magicResist;
    const after = computeStats(character, [{ ...chainmail, imbue: armour }], content).bonuses.magicResist;
    assert.equal(after - before, armour.value);
    // One kept from before #193 with its element counts the same.
    const kept = computeStats(character, [{ ...chainmail, imbue: { ...armour, stat: 'resist.fire' } }], content).bonuses.magicResist;
    assert.equal(kept, after);
    assert.ok(itemProperties({ ...chainmail, imbue: armour }, content).some((line) => line.includes('Odporność na magię')));
    assert.ok(itemProperties({ ...sword, imbue: imbueEffect(sword, 'fire', content) }, content).some((line) => line.includes('ogień')));
  });

  test('blows of an imbued weapon hit a creature weak to the element harder', () => {
    const blows = (weapon) => {
      const character = newCharacter('warrior', { level: 20, classLevel: 20 });
      const ally = playerCombatant({ character, equipped: [weapon], hp: 5000, name: 'Mira' }, content);
      const enemy = { ...monsterCombatant({ monsterId: 'peatling', level: 20, id: 'e0' }, content), maxHp: 100000, hp: 100000 };
      const fight = simulateFight({ allies: [ally], enemies: [enemy], rng: createRng('ogien'), content, record: true });
      return fight.events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === ally.id).slice(0, 5).map((event) => event.damage);
    };
    const plain = blows(sword);
    const fiery = blows({ ...sword, imbue: imbueEffect(sword, 'fire', content) });
    assert.ok(plain.length === 5 && fiery.length === 5);
    for (let i = 0; i < 5; i++) assert.ok(fiery[i] > plain[i], `${plain[i]} → ${fiery[i]}`);
  });

  // 914: each blow of an imbued weapon names the part its element made,
  // for the number over the target and „w tym N od ognia” in the log.
  test('a blow of an imbued weapon names the part its element made', () => {
    const character = newCharacter('warrior', { level: 20, classLevel: 20 });
    const fight = (weapon) => {
      const ally = playerCombatant({ character, equipped: [weapon], hp: 5000, name: 'Mira' }, content);
      const enemy = { ...monsterCombatant({ monsterId: 'peatling', level: 20, id: 'e0' }, content), maxHp: 100000, hp: 100000 };
      return simulateFight({ allies: [ally], enemies: [enemy], rng: createRng('ogien'), content, record: true }).events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === ally.id);
    };
    assert.ok(fight(sword).every((event) => event.imbued === undefined));
    const share = tuning.weaponShare;
    const blows = fight({ ...sword, imbue: imbueEffect(sword, 'fire', content) }).slice(0, 5);
    assert.equal(blows.length, 5);
    for (const event of blows) {
      assert.equal(event.imbued.element, 'fire');
      assert.ok(event.imbued.damage > 0 && event.imbued.damage < event.damage, JSON.stringify(event.imbued));
      // A creature weak to fire takes more from it than its plain share.
      assert.ok(event.imbued.damage >= Math.round(event.damage * share), `${event.imbued.damage} of ${event.damage}`);
    }
  });

  test("it asks for gold and three parts of the item's rarity, and not twice the same element", () => {
    const cost = imbueCost(sword, content);
    assert.deepEqual([content.partsById[cost.part].rarity, cost.count], [sword.rarity, tuning.partCount]);
    const enough = { gold: cost.gold, parts: { [cost.part]: cost.count } };
    assert.equal(imbueBlock(sword, 'fire', enough, content), null);
    assert.equal(imbueBlock(sword, 'fire', { ...enough, gold: cost.gold - 1 }, content).code, 'not_enough_gold');
    assert.equal(imbueBlock(sword, 'fire', { ...enough, parts: { [cost.part]: cost.count - 1 } }, content).code, 'not_enough_parts');
    // Parts of another rarity do not pay, the rarer ones neither.
    const others = Object.fromEntries(content.parts.filter((part) => part.id !== cost.part).map((part) => [part.id, 99]));
    assert.equal(imbueBlock(sword, 'fire', { ...enough, parts: others }, content).code, 'not_enough_parts');
    assert.equal(imbueBlock({ ...sword, imbue: { element: 'fire' } }, 'fire', enough, content).code, 'same_element');
    // A weapon changes its element, a body armour has the same with another.
    const armourCost = imbueCost(chainmail, content);
    const armourEnough = { gold: armourCost.gold, parts: { [armourCost.part]: armourCost.count } };
    assert.equal(imbueBlock(chainmail, 'lightning', armourEnough, content), null);
    assert.equal(imbueBlock({ ...chainmail, imbue: imbueEffect(chainmail, 'fire', content) }, 'lightning', armourEnough, content).code, 'same_effect');
    assert.equal(imbueBlock(sword, 'frost', enough, content).code, 'invalid_element');
    const talisman = generateItem({ baseId: content.bases.find((base) => base.slot === 'talisman').id, level: 20 }, createRng('t'), content);
    assert.equal(imbueBlock(talisman, 'fire', enough, content).code, 'wrong_slot');
  });
});

describe('the zaklęcie żywiołu through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('zaklinanie'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zaklinacz', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, gold = 100000').run();
  });

  test('the Zaklinaczka puts fire on a sword for gold and parts of its rarity (#308)', async () => {
    const database = await db();
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(sword)).run();
    const id = meta.last_row_id;
    const cost = imbueCost(sword, content);
    const other = content.parts.find((part) => part.id !== cost.part).id;
    assert.equal((await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: id, element: 'fire' } })).data.error.code, 'not_enough_parts');
    await database.prepare('UPDATE characters SET parts = ?, materials = ?').bind(JSON.stringify({ [cost.part]: cost.count + 1, [other]: 3 }), JSON.stringify({ 'material:rare': 5 })).run();
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement.imbue;
    const listed = view.items.find((item) => item.id === id);
    assert.deepEqual([listed.element, listed.gold], [null, cost.gold]);
    assert.deepEqual(listed.part, { id: cost.part, name: content.partsById[cost.part].name, count: cost.count, have: cost.count + 1 });
    assert.deepEqual(view.elements.map((one) => one.element), tuning.elements.map((one) => one.element));
    const imbued = await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: id, element: 'fire' } });
    assert.equal(imbued.status, 200);
    assert.equal(imbued.data.character.gold, 100000 - cost.gold);
    const row = await database.prepare('SELECT materials, parts, settlement FROM characters').first();
    // The parts of its rarity pay; the other parts and the materials stay.
    assert.deepEqual(JSON.parse(row.parts), { [cost.part]: 1, [other]: 3 });
    assert.deepEqual(JSON.parse(row.materials), { 'material:rare': 5 });
    assert.equal(JSON.parse(row.settlement).relations[tuning.resident], tuning.relationGain);
    const item = JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(id).first()).data);
    assert.deepEqual(item.imbue, { element: 'fire', share: tuning.weaponShare });
    assert.equal((await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: id, element: 'fire' } })).data.error.code, 'same_element');
  });
  // A page of before #308 may still send the payment it chose (`pay`): it
  // changes nothing, only the parts of the item's rarity pay.
  test("the old choice of payment changes nothing: only parts of the item's rarity pay", async () => {
    const database = await db();
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(sword)).run();
    const id = meta.last_row_id;
    await database.prepare('UPDATE characters SET parts = ?').bind(JSON.stringify({ shards: 25, amber: 3 })).run();
    for (const pay of ['shards', 'amber', 'material']) {
      assert.equal((await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: id, element: 'lightning', pay } })).data.error.code, 'not_enough_parts', pay);
    }
    assert.deepEqual(JSON.parse((await database.prepare('SELECT parts FROM characters').first()).parts), { shards: 25, amber: 3 });
  });
});
