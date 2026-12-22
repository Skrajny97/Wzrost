// Jewellery taken apart on the Stół rozbiórki (the author's of 4.11.2026:
// „Niech wisiory amulety pierscienie itd. dają też z rozbiórki bardziej
// rzeczy do Jubilerstwa niż do Rzemieślnictwa”): a third of the parts, at
// least one, as many pieces of its setting's ore as it would have given
// parts, and from the second rarity on a gem a rarity below its own; the
// minerals at once, the parts when the table is done.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, craftLuck, craftParts, masteryChance, salvageMinerals, salvageOdds, salvageWork, salvageYield, withRolls } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const ringBase = content.bases.find((base) => base.slot === 'ring');
const amuletBase = content.bases.find((base) => base.slot === 'amulet');
const jewel = (base, rarity, level, upgrade = 0) => ({ base: base.id, slot: base.slot, rarity, level, upgrade, affixes: [] });

describe('jewellery taken apart, in the engine', () => {
  // The gem was one a rarity below until 0.8.50; the author, 22.12.2026:
  // „ogólnie legendarny przedmiot zawsze daje legendarne części […] to samo z
  // jubilerstwem i kruszcami”, in half of the takings apart.
  test('more for Jubilerstwo than for the Warsztat: ore by the parts it would give, half the time a gem of its own rarity, a third of the parts', () => {
    // A common ring of level 5 would give 2 parts: now 1, and 2 silver ore.
    assert.deepEqual(salvageOdds(jewel(ringBase, 'common', 5), content), { partId: 'scraps', count: 1, minerals: { 'silver-ore': 2 }, gem: { id: 'quartz', chance: 0.5 } });
    // A rare ring of level 30 (5 parts): 1 part, 5 silver ore and maybe an agate.
    const falls = (gem) => ({ ...jewel(ringBase, 'rare', 30), rolls: { part: 0, gem } });
    assert.deepEqual(salvageYield(falls(0.49), content), { partId: 'straps', count: 1, minerals: { 'silver-ore': 5, agate: 1 } });
    assert.deepEqual(salvageYield(falls(0.5), content), { partId: 'straps', count: 1, minerals: { 'silver-ore': 5 } });
    // A divine one gives the Diament, never a stronger gem.
    assert.equal(salvageOdds(jewel(ringBase, 'divine', 300), content).gem.id, 'diamond');
    // An epic amulet of level 40 at +2 (8 parts): 2 shards and 8 gold ore.
    const epic = salvageYield(jewel(amuletBase, 'epic', 40, 2), content);
    assert.deepEqual(epic, { partId: 'shards', count: 2, minerals: { 'gold-ore': 8 } });
    for (const yielded of [epic, salvageYield(jewel(amuletBase, 'divine', 150, 10), content)]) {
      const minerals = Object.values(yielded.minerals).reduce((sum, count) => sum + count, 0);
      assert.ok(minerals > yielded.count, 'more minerals than parts');
    }
    // One made in the Szlifiernia took no parts, so it gives one, at any
    // level (3131 A): a Diament was ten divine parts at the 300th before.
    for (const level of [1, 100, 300]) {
      const own = salvageOdds({ ...jewel(ringBase, 'divine', level, 4), jewel: true }, content);
      assert.equal(own.count, 1);
      assert.deepEqual([own.minerals, own.gem], [salvageOdds(jewel(ringBase, 'divine', level, 4), content).minerals, { id: 'diamond', chance: 0.5 }]);
    }
    assert.equal(salvageOdds(jewel(ringBase, 'divine', 300), content).count, 10);
    // Other items as before.
    const sword = content.bases.find((base) => base.slot === 'weapon');
    assert.deepEqual(salvageYield({ base: sword.id, slot: 'weapon', rarity: 'epic', level: 40, upgrade: 2, affixes: [] }, content), { partId: 'shards', count: 8 });
  });
});

// The author, 22.12.2026: „ogólnie legendarny przedmiot zawsze daje legendarne
// części i tak w przypadku każdej rzadkości i każdego przedmiotu” and „Okey,
// póki nie będzie exploitów to trzeba tak zrobić jak mówię”.
describe('an item rarer than it was ordered, taken apart', () => {
  const made = (parts, rarity = 'legendary', ordered = 'epic', upgrade = 0) => ({ base: 'sword', slot: 'weapon', rarity, level: 300, upgrade, affixes: [], crafted: { parts, rarity: ordered, upgrade: 0 } });
  const own = content.partsByRarity.legendary.id;

  test('one part of its own rarity for every 8 it took, and a chance of one more', () => {
    assert.deepEqual(salvageOdds(made(36), content), { partId: own, count: 4, chance: { partId: own, chance: 0.5, otherwise: null } });
    assert.deepEqual(salvageOdds(made(40), content), { partId: own, count: 5 });
    assert.equal(salvageYield({ ...made(36), rolls: { part: 0.49, gem: 0 } }, content).count, 5);
    assert.equal(salvageYield({ ...made(36), rolls: { part: 0.5, gem: 0 } }, content).count, 4);
    // Raised by the smith as by luck.
    assert.equal(salvageOdds({ ...made(36), raised: true }, content).partId, own);
    // One as ordered gives back half, with no chance.
    assert.deepEqual(salvageOdds(made(36, 'epic'), content), { partId: content.partsByRarity.epic.id, count: 18 });
  });

  test('a small one has the chance alone, and gives its ordinary half when it fails: never nothing', () => {
    const five = salvageOdds(made(5), content);
    assert.deepEqual(five, { partId: own, count: 0, chance: { partId: own, chance: 0.625, otherwise: { partId: content.partsByRarity.epic.id, count: 2 } } });
    assert.deepEqual(salvageYield({ ...made(5), rolls: { part: 0.6, gem: 0 } }, content), { partId: own, count: 1 });
    assert.deepEqual(salvageYield({ ...made(5), rolls: { part: 0.7, gem: 0 } }, content), { partId: content.partsByRarity.epic.id, count: 2 });
    for (let parts = 1; parts < 60; parts += 1) for (const roll of [0, 0.999]) assert.ok(salvageYield({ ...made(parts), rolls: { part: roll, gem: roll } }, content).count >= 1, String(parts));
  });

  test('on average never more than an eighth, whatever the upgrade, and the time tells nothing', () => {
    for (let parts = 1; parts < 60; parts += 1) {
      for (const upgrade of [0, 4, 10]) {
        const { count, chance } = salvageOdds(made(parts, 'legendary', 'epic', upgrade), content);
        assert.ok(Math.abs(count + (chance?.chance ?? 0) - parts / 8) < 1e-9, `${parts} +${upgrade}`);
      }
      const works = [0, 0.999].map((part) => salvageWork({ ...made(parts), rolls: { part, gem: 0 } }, content));
      assert.equal(works[0], works[1]);
    }
  });

  test('the draws stay with the item, whatever is changed in it', () => {
    const first = withRolls(made(36), createRng('a'), content);
    assert.ok(first.rolls.part >= 0 && first.rolls.part < 1);
    assert.deepEqual(withRolls({ ...first, affixes: [{ id: 'spark', value: 1 }], upgrade: 3 }, createRng('b'), content).rolls, first.rolls);
    // An item with nothing to draw keeps none.
    assert.equal(withRolls(made(36, 'epic'), createRng('a'), content).rolls, undefined);
    // The chances fall as often as they say.
    const many = Array.from({ length: 4000 }, (_, index) => withRolls({ ...jewel(ringBase, 'epic', 20) }, createRng(`g${index}`), content));
    const share = many.filter((item) => salvageMinerals(item, content).emerald === 1).length / many.length;
    assert.ok(Math.abs(share - 0.5) < 0.03, String(share));
  });

  // Making jewels and taking them apart must stay worse than the przemiana.
  test('a gem that goes round in the Szlifiernia brings less of the next one than ten for one', () => {
    const back = content.jewelcrafting.salvage.gemChance;
    const luck = Math.max(...content.minigame.rarity);
    for (const level of [1, 100, 150, 200]) {
      const again = masteryChance(content.jewelcrafting, level) + back * (1 - luck);
      assert.ok(again < 1);
      assert.ok((back * luck) / (1 - again) < 1 / content.jewelcrafting.transmute.cost, String(level));
    }
    // And the smallest item of the Warsztat takes one part.
    assert.equal(craftParts(content.basesById.gloves, 1, content), 1);
    assert.ok(craftLuck(200, content).twoUp > 0);
  });
});

describe('jewellery taken apart, through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('jubiler'));
    await call('POST', '/api/character', { cookie, body: { name: 'Jubiler', classId: 'warrior', appearance: 'male' } });
    const database = await db();
    await database.prepare(`UPDATE characters SET level = 40, xp = 0, minerals = '{"silver-ore":1}'`).run();
    await database
      .prepare(
        "INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 10, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level",
      )
      .run();
  });

  const addItem = async (item) =>
    (await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run()).meta.last_row_id;
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT minerals FROM characters').first()).minerals);

  // The draws as they fall (withRolls): with the gem, or without.
  const [falls, fails] = [0, 0.99].map((roll) => ({ rolls: { part: roll, gem: roll } }));

  test('one jewel: the card says what it gives, the gem and the ore come at once and the parts with the table', async () => {
    const ring = await addItem({ ...jewel(ringBase, 'rare', 30), ...falls });
    const card = (await character()).bag.find((item) => item.id === ring).salvage;
    assert.deepEqual([card.part, card.parts], ['Rzemienie', 1]);
    assert.deepEqual(
      card.minerals.map((one) => [one.id, one.count]),
      [['silver-ore', 5]],
    );
    // The chance, and never how it will fall.
    assert.deepEqual(card.gem, { name: 'Agat', percent: 50 });
    const { status, data } = await call('POST', `/api/items/${ring}/salvage`, { cookie });
    assert.equal(status, 200, JSON.stringify(data));
    assert.deepEqual(
      data.salvage.minerals.map((one) => [one.name, one.count]),
      [
        ['Srebrny kruszec', 5],
        ['Agat', 1],
      ],
    );
    assert.deepEqual(await stored(), { 'silver-ore': 6, agate: 1 });
    assert.equal(data.salvage.parts, 1);
  });

  test('several at once: the minerals of every jewel add up, and a sword gives only its parts', async () => {
    const ring = await addItem({ ...jewel(ringBase, 'common', 5), ...falls });
    const amulet = await addItem({ ...jewel(amuletBase, 'rare', 30), ...fails });
    const sword = content.bases.find((base) => base.slot === 'weapon');
    const blade = await addItem({ base: sword.id, slot: 'weapon', rarity: 'common', level: 20, affixes: [], damage: { min: 6, max: 10 } });
    const { status, data } = await call('POST', '/api/items/salvage', { cookie, body: { ids: [ring, amulet, blade] } });
    assert.equal(status, 200, JSON.stringify(data));
    assert.deepEqual(Object.fromEntries(data.salvaged.minerals.map((one) => [one.id, one.count])), { 'silver-ore': 7, quartz: 1 });
    assert.deepEqual(await stored(), { 'silver-ore': 8, quartz: 1 });
    // Without jewellery nothing changes in the minerals.
    const another = await addItem({ base: sword.id, slot: 'weapon', rarity: 'common', level: 20, affixes: [], damage: { min: 6, max: 10 } });
    const plain = await call('POST', `/api/items/${another}/salvage`, { cookie });
    assert.equal(plain.status, 200, JSON.stringify(plain.data));
    assert.equal(plain.data.salvage.minerals, undefined);
    assert.deepEqual(await stored(), { 'silver-ore': 8, quartz: 1 });
  });

  // An order called off gives the item back, so a chance drawn anew each time
  // would let a player try until the gem falls.
  test('called off and ordered again, the chances fall the same way, also after a change in the item; the page never tells them', async () => {
    const free = async () => { const row = await (await db()).prepare('SELECT id, data FROM items WHERE slot IS NULL').first(); return { id: row.id, data: JSON.parse(row.data) }; };
    await addItem(jewel(ringBase, 'rare', 30));
    const outcomes = [];
    let rolls = null;
    for (let round = 0; round < 6; round += 1) {
      const { id } = await free();
      const { status, data } = await call('POST', `/api/items/${id}/salvage`, { cookie });
      assert.equal(status, 200, JSON.stringify(data));
      outcomes.push(data.salvage.minerals.some((one) => one.name === 'Agat'));
      const back = await call('POST', '/api/craft/cancel', { cookie, body: { all: true } });
      assert.equal(back.status, 200, JSON.stringify(back.data));
      assert.deepEqual(await stored(), { 'silver-ore': 1 });
      const again = await free();
      rolls ??= again.data.rolls;
      assert.deepEqual(again.data.rolls, rolls);
      assert.ok(!JSON.stringify(await character()).includes('"rolls"'));
      // As the smith's reforging would.
      await (await db()).prepare('UPDATE items SET data = ? WHERE id = ?').bind(JSON.stringify({ ...again.data, affixes: [{ id: 'spark', kind: 'suffix', stat: 'intellect', value: round + 1 }] }), again.id).run();
    }
    assert.equal(new Set(outcomes).size, 1, outcomes.join());
  });
});
