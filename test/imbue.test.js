// The Zaklinaczka's zaklęcie żywiołu (the Osada, part III, question 101 A;
// #342, 16.12.2026): a weapon adds damage of its element on top of every
// blow, physical or magic, a share of what the blow did, more against a
// creature weak to the element and less against a character resistant to
// it; an armour piece gives resistance to its element, a share of its own
// Odporność na magię (up to #342 a weapon turned a share of the blow into
// the element and a body armour gave the Odporność na magię), for gold and
// parts of the item's rarity (#308; up to 0.7.36 the element's material).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  baseResist,
  computeStats,
  createRng,
  duelist,
  generateItem,
  imbuable,
  imbueBlock,
  imbueCost,
  imbueEffect,
  imbueResist,
  itemLines,
  itemProperties,
  monsterCombatant,
  playerCombatant,
  reduction,
  simulateFight,
  upgradedItem,
} from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.imbue;
const sword = generateItem({ baseId: 'sword', level: 20, rarity: 'rare' }, createRng('miecz'), content);
const chainmail = generateItem({ baseId: 'chainmail', level: 20, rarity: 'rare' }, createRng('kolczuga'), content);
const helmet = generateItem({ baseId: 'helmet', level: 20, rarity: 'rare' }, createRng('helm'), content);
const fireSword = { ...sword, imbue: imbueEffect(sword, 'fire', content) };
const percent = Math.round(tuning.weaponShare * 100);

// The blows of a character's weapon, each with the damage the element added.
/**
 * @param {Record<string, any>} weapon
 * @param {Record<string, any>} enemy
 */
function blows(weapon, enemy) {
  const character = newCharacter('warrior', { level: 20, classLevel: 20 });
  const ally = playerCombatant({ character, equipped: [weapon], hp: 5000, name: 'Mira' }, content);
  const fight = simulateFight({ allies: [ally], enemies: [enemy], rng: createRng('ogien'), content, record: true });
  return fight.events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === ally.id).slice(0, 6);
}
const creature = (/** @type {string} */ monsterId) => ({ ...monsterCombatant({ monsterId, level: 20, id: 'e0' }, content), maxHp: 100000, hp: 100000 });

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

  test('it goes on a weapon and on every piece of armour, a shield too, and on nothing else (#342)', () => {
    const takes = (/** @type {string} */ id) => imbuable({ base: id, slot: content.basesById[id].slot }, content);
    for (const id of ['sword', 'staff', 'chainmail', 'robe', 'helmet', 'hood', 'gloves', 'boots', 'shield']) assert.equal(takes(id), true, id);
    for (const id of ['focus', 'quiver', 'ring', 'amulet', 'talisman']) assert.equal(takes(id), false, id);
    assert.deepEqual(imbueEffect(sword, 'fire', content), { element: 'fire', share: tuning.weaponShare });
    assert.deepEqual(imbueEffect(helmet, 'frost', content), { element: 'frost' });
  });

  test('an armour piece gives resistance to its element, a share of its own Odporność na magię, and no Odporność na magię', () => {
    const character = newCharacter('warrior', { level: 20 });
    const plain = computeStats(character, [chainmail, helmet], content).bonuses;
    const fiery = computeStats(character, [{ ...chainmail, imbue: imbueEffect(chainmail, 'fire', content) }, { ...helmet, imbue: imbueEffect(helmet, 'fire', content) }], content).bonuses;
    assert.equal(fiery.magicResist, plain.magicResist);
    const mail = imbueResist(upgradedItem(chainmail, content), content);
    assert.equal(mail, Math.round(baseResist(chainmail, content) * tuning.resistShare));
    assert.ok(mail > 0);
    assert.deepEqual(fiery.elementResist, { fire: mail + imbueResist(upgradedItem(helmet, content), content) });
    // Each element its own.
    const mixed = computeStats(character, [{ ...chainmail, imbue: { element: 'fire' } }, { ...helmet, imbue: { element: 'frost' } }], content).bonuses.elementResist;
    assert.deepEqual(Object.keys(mixed).sort(), ['fire', 'frost']);
    // One enchanted before #342, with the Odporność na magię of then, gives
    // the resistance to its element the same way.
    const kept = computeStats(character, [{ ...chainmail, imbue: { element: 'fire', stat: 'resist.magic', value: 50 } }], content).bonuses;
    assert.equal(kept.magicResist, computeStats(character, [chainmail], content).bonuses.magicResist);
    assert.equal(kept.elementResist.fire, mail);
    const unit = playerCombatant({ character, equipped: [{ ...chainmail, imbue: { element: 'fire' } }], hp: 100, name: 'Mira' }, content);
    assert.deepEqual(unit.elementResist, { fire: mail });
    assert.equal(playerCombatant({ character, equipped: [chainmail], hp: 100, name: 'Mira' }, content).elementResist, undefined);
  });

  test("its card lines: the weapon's extra damage of the element, at the game's share, and the armour's resistance", () => {
    assert.ok(itemProperties(fireSword, content).includes(`Obrażenia od ognia: +${percent}%`), itemProperties(fireSword, content).join(' | '));
    // A weapon enchanted when the share was another has the game's.
    assert.ok(itemProperties({ ...sword, imbue: { element: 'fire', share: 0.2 } }, content).includes(`Obrażenia od ognia: +${percent}%`));
    assert.deepEqual(
      itemLines(fireSword, content).find((line) => line.id === 'imbue.damage.fire'),
      { id: 'imbue.damage.fire', label: 'Obrażenia od ognia', value: percent, text: `+${percent}%` },
    );
    const mail = imbueResist(upgradedItem(chainmail, content), content);
    const fireMail = { ...chainmail, imbue: { element: 'fire' } };
    assert.ok(itemProperties(fireMail, content).includes(`Odporność na ogień: +${mail}`), itemProperties(fireMail, content).join(' | '));
    assert.deepEqual(itemLines(fireMail, content).find((line) => line.id === 'imbue.resist.fire'), { id: 'imbue.resist.fire', label: 'Odporność na ogień', value: mail, text: `+${mail}` });
    assert.ok(!itemProperties(fireMail, content).some((line) => line.startsWith('Zaklęcie')));
  });

  test("blows of an enchanted weapon add the element's damage on top: its share, more on a creature weak to it", () => {
    for (const [monsterId, weak] of [['peatling', creature('peatling').weak.fire], ['wolf', 0]]) {
      const plain = blows(sword, creature(monsterId));
      const fiery = blows(fireSword, creature(monsterId));
      assert.equal(fiery.length, 6);
      for (let i = 0; i < 6; i++) {
        assert.equal(fiery[i].imbued.element, 'fire');
        // The blow itself as without the element, the element's part on top.
        assert.equal(fiery[i].damage - fiery[i].imbued.damage, plain[i].damage, monsterId);
        assert.equal(fiery[i].imbued.damage, Math.max(1, Math.round(plain[i].damage * tuning.weaponShare * (1 + weak))), monsterId);
      }
      assert.ok(plain.every((event) => event.imbued === undefined));
    }
    assert.ok(creature('peatling').weak.fire > 0);
  });

  test("against a character, its resistance to the element takes the element's damage down (#342)", () => {
    const character = newCharacter('warrior', { level: 20, classLevel: 20 });
    const duel = (/** @type {Record<string, any>[]} */ gear) => {
      // With so much HP that neither falls before the sixth blow.
      const lasting = (/** @type {Record<string, any>} */ unit) => ({ ...unit, maxHp: 100000, hp: 100000 });
      const ally = lasting(duelist({ character, equipped: [fireSword], name: 'Mira' }, 'a0', 'ally', content));
      const enemy = lasting(duelist({ character, equipped: gear, name: 'Zbyszko' }, 'e0', 'enemy', content));
      const fight = simulateFight({ allies: [ally], enemies: [enemy], rng: createRng('pojedynek'), content, record: true });
      return { enemy, hits: fight.events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === 'a0' && !event.absorbed).slice(0, 6) };
    };
    const bare = duel([chainmail]);
    const warded = duel([{ ...chainmail, imbue: { element: 'fire' } }]);
    assert.equal(bare.enemy.elementResist, undefined);
    assert.ok(warded.enemy.elementResist.fire > 0);
    const kept = 1 - reduction(warded.enemy.elementResist.fire, character.level, content.balance);
    assert.ok(kept < 1);
    assert.equal(bare.hits.length, 6);
    assert.equal(warded.hits.length, 6);
    for (let i = 0; i < 6; i++) {
      const base = bare.hits[i].damage - bare.hits[i].imbued.damage;
      assert.equal(bare.hits[i].imbued.damage, Math.max(1, Math.round(base * tuning.weaponShare)));
      // The same blows, the fire's part taken down by the resistance.
      assert.equal(warded.hits[i].damage - warded.hits[i].imbued.damage, base);
      assert.equal(warded.hits[i].imbued.damage, Math.max(1, Math.round(base * tuning.weaponShare * kept)));
    }
  });

  test("a creature from elementExtra's level adds damage of its blow's element on top, shown as the element's part (#342, 1874 A)", () => {
    const extra = content.balance.monsters.elementExtra;
    const character = newCharacter('warrior', { level: 20, classLevel: 20 });
    const hits = (/** @type {string} */ monsterId, /** @type {number} */ level) => {
      const ally = { ...playerCombatant({ character, equipped: [chainmail], hp: 100000, name: 'Mira' }, content), maxHp: 100000, hp: 100000 };
      const fight = simulateFight({ allies: [ally], enemies: [{ ...monsterCombatant({ monsterId, level, id: 'e0' }, content), maxHp: 100000, hp: 100000 }], rng: createRng('ogniki'), content, record: true });
      return fight.events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === 'e0' && !event.absorbed).slice(0, 6);
    };
    assert.equal(extra.fromLevel, 20);
    assert.ok(extra.share > 0);
    const fiery = hits('wisp', extra.fromLevel);
    assert.equal(fiery.length, 6);
    for (const event of fiery) {
      assert.equal(event.imbued.element, 'fire');
      assert.equal(event.imbued.damage, Math.max(1, Math.round((event.damage - event.imbued.damage) * extra.share)));
    }
    // Below its level, and a creature whose blow has no element, add none.
    assert.ok(hits('wisp', extra.fromLevel - 1).every((event) => event.imbued === undefined));
    assert.ok(hits('wolf', 30).every((event) => event.imbued === undefined));
  });

  test("with `creatureAttacks` the resistance takes a creature's whole blow of the element down, without it the element's part alone", () => {
    const extra = content.balance.monsters.elementExtra;
    const character = newCharacter('warrior', { level: 20, classLevel: 20 });
    const taken = (/** @type {Record<string, any>} */ data, /** @type {Record<string, any>} */ mail) => {
      const ally = { ...playerCombatant({ character, equipped: [mail], hp: 100000, name: 'Mira' }, data), maxHp: 100000, hp: 100000 };
      const fight = simulateFight({ allies: [ally], enemies: [{ ...monsterCombatant({ monsterId: 'wisp', level: 20, id: 'e0' }, data), maxHp: 100000, hp: 100000 }], rng: createRng('ogniki'), content: data, record: true });
      return { ally, hits: fight.events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === 'e0' && !event.absorbed).slice(0, 6) };
    };
    const open = { ...content, settlement: { ...content.settlement, imbue: { ...tuning, creatureAttacks: false } } };
    const fireMail = { ...chainmail, imbue: { element: 'fire' } };
    assert.equal(tuning.creatureAttacks, true);
    assert.equal(monsterCombatant({ monsterId: 'wisp', level: 20, id: 'e0' }, content).weapon.element, 'fire');
    const plain = taken(content, chainmail).hits;
    const guarded = taken(content, fireMail);
    const unguarded = taken(open, fireMail).hits;
    const kept = 1 - reduction(guarded.ally.elementResist.fire, 20, content.balance);
    assert.ok(kept < 1);
    for (const each of [plain, guarded.hits, unguarded]) assert.equal(each.length, 6);
    for (let i = 0; i < 6; i++) {
      const base = plain[i].damage - plain[i].imbued.damage;
      // The whole blow, the fire's part with it, taken down (the engine
      // takes it from the blow before rounding, so it may be 1 off).
      const left = guarded.hits[i].damage - guarded.hits[i].imbued.damage;
      assert.ok(Math.abs(left - Math.max(1, Math.round(base * kept))) <= 1, `${i}: ${left}`);
      assert.equal(guarded.hits[i].imbued.damage, Math.max(1, Math.round(left * extra.share)), `${i}`);
      assert.ok(guarded.hits[i].damage < plain[i].damage);
      // Without creatureAttacks the blow stays, the fire's part is less.
      assert.equal(unguarded[i].damage - unguarded[i].imbued.damage, base);
      assert.equal(unguarded[i].imbued.damage, Math.max(1, Math.round(base * extra.share * kept)));
    }
  });

  test("it asks for gold and three parts of the item's rarity, not twice the same element, and armour changes its element too", () => {
    const cost = imbueCost(sword, content);
    assert.deepEqual([content.partsById[cost.part].rarity, cost.count], [sword.rarity, tuning.partCount]);
    const enough = { gold: cost.gold, parts: { [cost.part]: cost.count } };
    assert.equal(imbueBlock(sword, 'fire', enough, content), null);
    assert.equal(imbueBlock(sword, 'fire', { ...enough, gold: cost.gold - 1 }, content).code, 'not_enough_gold');
    assert.equal(imbueBlock(sword, 'fire', { ...enough, parts: { [cost.part]: cost.count - 1 } }, content).code, 'not_enough_parts');
    // Parts of another rarity do not pay, the rarer ones neither.
    const others = Object.fromEntries(content.parts.filter((part) => part.id !== cost.part).map((part) => [part.id, 99]));
    assert.equal(imbueBlock(sword, 'fire', { ...enough, parts: others }, content).code, 'not_enough_parts');
    assert.equal(imbueBlock(fireSword, 'fire', enough, content).code, 'same_element');
    // An armour piece takes another element in place of its own (#342).
    const helmetCost = imbueCost(helmet, content);
    const helmetEnough = { gold: helmetCost.gold, parts: { [helmetCost.part]: helmetCost.count } };
    assert.equal(imbueBlock(helmet, 'lightning', helmetEnough, content), null);
    assert.equal(imbueBlock({ ...helmet, imbue: { element: 'fire' } }, 'lightning', helmetEnough, content), null);
    assert.equal(imbueBlock({ ...helmet, imbue: { element: 'lightning' } }, 'lightning', helmetEnough, content).code, 'same_element');
    assert.equal(imbueBlock(sword, 'shadow', enough, content).code, 'invalid_element');
    for (const id of ['talisman', 'focus', 'ring']) {
      const item = generateItem({ baseId: id, level: 20 }, createRng(id), content);
      assert.equal(imbueBlock(item, 'fire', enough, content).code, 'wrong_slot', id);
    }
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

  const inBag = async (/** @type {Record<string, any>} */ item) => {
    const { meta } = await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run();
    return meta.last_row_id;
  };

  test('the Zaklinaczka puts fire on a sword for gold and parts of its rarity (#308)', async () => {
    const database = await db();
    const id = await inBag(sword);
    const cost = imbueCost(sword, content);
    const other = content.parts.find((part) => part.id !== cost.part).id;
    assert.equal((await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: id, element: 'fire' } })).data.error.code, 'not_enough_parts');
    await database.prepare('UPDATE characters SET parts = ?, materials = ?').bind(JSON.stringify({ [cost.part]: cost.count + 1, [other]: 3 }), JSON.stringify({ 'material:rare': 5 })).run();
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement.imbue;
    const listed = view.items.find((item) => item.id === id);
    assert.deepEqual([listed.element, listed.gold], [null, cost.gold]);
    assert.deepEqual(listed.part, { id: cost.part, name: content.partsById[cost.part].name, count: cost.count, have: cost.count + 1 });
    assert.deepEqual(listed.gives, { share: tuning.weaponShare });
    assert.deepEqual(view.elements.map((one) => one.element), tuning.elements.map((one) => one.element));
    assert.deepEqual(view.elements[0], { element: 'fire', name: 'ogień', damage: 'Obrażenia od ognia', resist: 'Odporność na ogień' });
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

  test('a helmet takes an element, its resistance shown beforehand, and then another in its place (#342)', async () => {
    const database = await db();
    const id = await inBag(helmet);
    const ring = await inBag(generateItem({ baseId: 'ring', level: 20 }, createRng('pierscien'), content));
    const cost = imbueCost(helmet, content);
    await database.prepare('UPDATE characters SET parts = ?').bind(JSON.stringify({ [cost.part]: cost.count * 2 })).run();
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement.imbue;
    assert.equal(view.items.some((item) => item.id === ring), false);
    const listed = view.items.find((item) => item.id === id);
    assert.deepEqual(listed.gives, { resist: imbueResist(upgradedItem(helmet, content), content) });
    assert.ok(listed.gives.resist > 0);
    for (const element of ['fire', 'frost']) {
      const done = await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: id, element } });
      assert.equal(done.status, 200, JSON.stringify(done.data));
      const item = JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(id).first()).data);
      assert.deepEqual(item.imbue, { element });
    }
    assert.equal((await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: ring, element: 'fire' } })).data.error.code, 'wrong_slot');
  });

  // A page of before #308 may still send the payment it chose (`pay`): it
  // changes nothing, only the parts of the item's rarity pay.
  test("the old choice of payment changes nothing: only parts of the item's rarity pay", async () => {
    const database = await db();
    const id = await inBag(sword);
    await database.prepare('UPDATE characters SET parts = ?').bind(JSON.stringify({ shards: 25, amber: 3 })).run();
    for (const pay of ['shards', 'amber', 'material']) {
      assert.equal((await call('POST', '/api/settlement/imbue', { cookie, body: { itemId: id, element: 'lightning', pay } })).data.error.code, 'not_enough_parts', pay);
    }
    assert.deepEqual(JSON.parse((await database.prepare('SELECT parts FROM characters').first()).parts), { shards: 25, amber: 3 });
  });
});
