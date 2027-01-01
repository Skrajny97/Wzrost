// Evolutions that become another class's kind (988; src/engine/gear.js;
// DECISIONS.md, "Ewolucje, które zmieniają broń"): the Nekromanta and the
// Licz take the Mag's kostury and fokusy, count every point of Zręczność as
// Intelekt (from the class, the points, the professions and the gear), have
// their Intelekt give their speed and dodge, hit with the kostur by its
// share of the Mag's damage, spread their points by Intelekt, find their own
// gear, and wear their sztylet and mizerykordia made into a kostur and a
// fokus; their first form, the Truciciel, stays as it was.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  autoDistribute,
  autoPointsOf,
  canUse,
  computeStats,
  createRng,
  firstBase,
  gearKey,
  gearLists,
  gearWearers,
  generateItem,
  itemView,
  playerCombatant,
  randomItem,
  regearItem,
  statBlend,
  statDamageOf,
  statDamagePerPoint,
  statDamageShare,
  upgradedItem,
} from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const necromancer = content.evolutionsById.necromancer;

describe('Ewolucje, które zmieniają broń (988)', () => {
  test('the gear key: the Nekromanta and the Licz have the Mag\'s weapons, off-hands and armour (991 A); the Truciciel and the Cień their own', () => {
    assert.equal(gearKey('shadow', null, content), 'shadow');
    // The Truciciel's daggers hit by a share of their damage since 2.12.2026
    // (weaponDamage, weaponShareOf), and it keeps the Cień's gear; its key is
    // its own since 1.01.2027, for the spread of its points.
    assert.equal(gearKey('shadow', 'poisoner', content), 'shadow:poisoner');
    assert.deepEqual(gearLists('shadow:poisoner', content), gearLists('shadow', content));
    assert.equal(gearKey('warrior', 'bastion', content), 'warrior');
    assert.equal(gearKey('shadow', 'necromancer', content), 'shadow:necromancer');
    assert.equal(gearKey('shadow', 'lich', content), 'shadow:lich');
    assert.deepEqual(gearLists('shadow:necromancer', content), { weapons: ['staff'], offhands: ['focus'], armor: content.classesById.mage.armor });
    const key = gearKey('shadow', 'lich', content);
    for (const [base, usable] of [['staff', true], ['merlin-staff', true], ['grimoire', true], ['dagger', false], ['misericorde', false], ['tunic', false], ['robe', true], ['hood', true], ['boots', true], ['ring', true]]) {
      assert.equal(canUse(base, key, content), usable, base);
    }
    assert.equal(canUse('dagger', 'shadow', content), true);
    assert.equal(canUse('staff', 'shadow', content), false);
    assert.deepEqual(autoPointsOf(key, content), necromancer.autoPoints);
  });

  test('their finds: a weapon of their own gear, never a sztylet', () => {
    const key = gearKey('shadow', 'necromancer', content);
    for (let index = 0; index < 40; index += 1) {
      const item = randomItem(80, createRng(`gear:${index}`), content, { classId: key, maxClassLevel: 150, filled: new Set() });
      assert.equal(item.slot, 'weapon');
      assert.equal(content.basesById[item.base].family ?? item.base, 'staff');
    }
  });

  test('a worn sztylet and mizerykordia made into a kostur and a fokus of the same place in the family, rarity, level, upgrade and affixes', () => {
    const key = gearKey('shadow', 'necromancer', content);
    const dagger = { ...generateItem({ baseId: 'kris', level: 90, rarityId: 'epic' }, createRng('kris'), content), upgrade: 4 };
    const staff = regearItem(dagger, key, content);
    assert.equal(staff.base, 'scepter');
    assert.equal(content.basesById[staff.base].classLevel, content.basesById.kris.classLevel);
    assert.deepEqual([staff.rarity, staff.level, staff.upgrade, staff.affixes, staff.regeared], [dagger.rarity, dagger.level, 4, dagger.affixes, { from: 'kris' }]);
    assert.ok(staff.damage.min > 0 && staff.damage.max >= staff.damage.min);
    assert.ok(content.basesById.scepter.elements.includes(staff.element));
    const parry = generateItem({ baseId: 'stiletto', level: 90, rarityId: 'rare' }, createRng('stiletto'), content);
    const focus = regearItem(parry, key, content);
    assert.equal(focus.base, 'crystal-ball');
    assert.equal(focus.implicit.stat, 'intellect');
    // The same tier's numbers: the same statFactor and bonus range.
    assert.equal(focus.implicit.value, parry.implicit.value);
    // Its kaftan a szata of the same place in the family (991 A), its hood a
    // hood still.
    const caftan = { ...generateItem({ baseId: 'caftan', level: 90, rarityId: 'rare' }, createRng('caftan'), content), upgrade: 2 };
    const robe = regearItem(caftan, key, content);
    assert.deepEqual([robe.base, robe.slot, robe.rarity, robe.upgrade, robe.affixes, robe.regeared], ['rune-cloak', 'chest', 'rare', 2, caftan.affixes, { from: 'caftan' }]);
    assert.ok(robe.armor > 0);
    // What fits stays.
    assert.equal(regearItem(staff, key, content), null);
    assert.equal(regearItem(dagger, 'shadow', content), null);
    assert.equal(regearItem(generateItem({ baseId: 'hood', level: 90 }, createRng('hood'), content), key, content), null);
    assert.equal(regearItem(generateItem({ baseId: 'boots', level: 90 }, createRng('boots'), content), key, content), null);
  });

  test('991 A: the Wielki Inkwizytor\'s komża, kapuza and fokus made into a kolczuga, a hełm and a tarcza; back at a change of evolution', () => {
    const key = gearKey('cleric', 'grand-inquisitor', content);
    assert.equal(gearKey('cleric', 'demon-slayer', content), 'cleric:demon-slayer');
    const made = (baseId) => regearItem(generateItem({ baseId, level: 120, rarityId: 'epic' }, createRng(baseId), content), key, content);
    assert.deepEqual(['cassock', 'halo', 'astrolabe', 'processional-cross'].map((baseId) => made(baseId)?.base), ['gothic-armor', 'great-helm', 'jousting-shield', 'flamberge']);
    // A tarcza is the Wojownik's too: it stays.
    assert.equal(made('jousting-shield'), null);
    // A change to the Arcykapłan, of the Kleryk's gear: the kolczuga and the
    // hełm back to a komża and a kapuza, the tarcza stays.
    const back = gearKey('cleric', 'high-priest', content);
    const mail = made('cassock');
    assert.equal(regearItem(mail, back, content).base, 'cassock');
    assert.equal(regearItem(generateItem({ baseId: 'jousting-shield', level: 120 }, createRng('shield'), content), back, content), null);
  });

  test('every point of Zręczność is Intelekt, which hits with the kostur by its share and gives the speed and dodge', () => {
    const { character, equipped } = playerOf('realistic', 'shadow', 150, content, 0, 'poisoned-blade');
    assert.equal(character.evolution, 'necromancer');
    assert.equal(equipped.find((item) => item.slot === 'weapon').base.includes('staff') || content.basesById[equipped.find((item) => item.slot === 'weapon').base].family === 'staff', true);
    const { totals, sources } = computeStats(character, equipped, content);
    assert.equal(totals.dexterity, 0);
    assert.deepEqual(Object.values(sources.dexterity).filter(Boolean), []);
    // Its points spread by Intelekt.
    const points = autoDistribute({ ...character, points: {} }, content);
    assert.ok((points.intellect ?? 0) > 0 && !points.dexterity, JSON.stringify(points));
    const unit = playerCombatant({ character, equipped, name: 'Mira' }, content);
    assert.equal(unit.weapon.scaling, 'intellect');
    // The Truciciel at the same level hits with Zręczność, as before.
    const poisoner = { ...character, evolution: 'poisoner' };
    const dagger = equipped.map((item) => (item.slot === 'weapon' ? { ...item, base: 'kris', element: undefined } : item));
    assert.equal(playerCombatant({ character: poisoner, equipped: dagger, name: 'Mira' }, content).weapon.scaling, 'dexterity');
    // The speed from Intelekt, as a Cień's from its Zręczność.
    assert.ok(unit.speed > 1.5, String(unit.speed));
    // The kostur hits by weaponDamage of its blow base, its upgrade in it:
    // a part from the kostur's numbers and a part from its Intelekt, its
    // Zręczność in it (balance.combat.statDamage, 28.11.2026), a point of
    // which gives this form's part more than a Cień's (`statDamage`).
    // Since 2.12.2026 its own blows are weaker and its summons stronger
    // (the author: „jej siła ma z nich wynikać”): 0.48 of a Mag's, 0.8 before;
    // 0.45 since 1.01.2027, when each point of its Intelekt began to give the
    // blows more (`blows`), so that they came out as strong as they were.
    const held = upgradedItem(equipped.find((item) => item.slot === 'weapon'), content);
    const share = necromancer.weaponDamage;
    assert.equal(share, 0.45);
    const base = statBlend((held.damage.min + held.damage.max) / 2, totals.intellect, statDamagePerPoint(150, content.classesById.shadow.statDamage) * statDamageOf(gearKey('shadow', 'necromancer', content), content), statDamageShare(150, content.balance));
    // Below its kostur's own numbers since 22.12.2026, when its critical
    // blows got stronger instead (balance.statRule).
    assert.ok(base > 0.6 && base < 1.25, String(base));
    for (const end of ['min', 'max']) assert.ok(Math.abs(unit.weapon[end] / (held.damage[end] * share * base) - 1) < 1e-9, end);
  });
});

// The forms of the Mag's gear and of the Wojownik's: the next forms keep
// what a form changed (the fourth: the Król Nawii, the Mściciel Niebios; the
// fifth: the Cesarz Nawii, the Miecz Niebios).
const MAGES = ['necromancer', 'lich', 'navia-king', 'navia-emperor'];
const WARRIORS = ['grand-inquisitor', 'demon-slayer', 'heaven-avenger', 'heaven-sword'];

describe('Kto nosi jaką broń (988; the author, 15.11.2026: „tak logicznie to przemyśl żeby sie zgadzalo wszystko u każdej ewolucji i klasy”)', () => {
  test('every form wears its class\'s gear but the Nekromanta, the Licz and the Król Nawii, with the Mag\'s, and the Wielki Inkwizytor, the Pogromca Demonów and the Mściciel Niebios, with the Wojownik\'s (991 A; a fourth and a fifth form keep their line\'s gear)', () => {
    const mage = content.classesById.mage;
    const warrior = content.classesById.warrior;
    for (const form of content.evolutions) {
      const lists = gearLists(gearKey(form.classId, form.id, content), content);
      const own = content.classesById[form.classId];
      if (MAGES.includes(form.id)) assert.deepEqual(lists, { weapons: mage.weapons, offhands: mage.offhands, armor: mage.armor }, form.id);
      else if (WARRIORS.includes(form.id)) assert.deepEqual(lists, { weapons: warrior.weapons, offhands: warrior.offhands, armor: warrior.armor }, form.id);
      else assert.deepEqual(lists, { weapons: own.weapons, offhands: own.offhands, armor: own.armor }, form.id);
    }
  });

  test('who else wears a kind, and who of its classes does not: on the cards, in the Warsztat and the Encyklopedia', () => {
    assert.deepEqual(gearWearers('staff', content), { forms: MAGES, without: [] });
    assert.deepEqual(gearWearers('focus', content), { forms: MAGES, without: WARRIORS });
    assert.deepEqual(gearWearers('dagger', content), { forms: [], without: MAGES });
    assert.deepEqual(gearWearers('misericorde', content), { forms: [], without: MAGES });
    assert.deepEqual(gearWearers('sword', content), { forms: WARRIORS, without: [] });
    assert.deepEqual(gearWearers('aspergillum', content), { forms: [], without: WARRIORS });
    assert.deepEqual(gearWearers('robe', content), { forms: MAGES, without: [] });
    assert.deepEqual(gearWearers('tunic', content), { forms: [], without: MAGES });
    for (const family of ['helmet', 'chainmail']) assert.deepEqual(gearWearers(family, content), { forms: WARRIORS, without: [] }, family);
    for (const family of ['cowl', 'surplice']) assert.deepEqual(gearWearers(family, content), { forms: [], without: WARRIORS }, family);
    for (const family of ['shield', 'bow', 'quiver', 'hood']) assert.deepEqual(gearWearers(family, content), { forms: [], without: [] }, family);
    const card = (baseId) => itemView(generateItem({ baseId, level: 30 }, createRng(baseId), content), content);
    const staff = card('staff');
    assert.deepEqual([staff.family, staff.classNames, staff.formNames, staff.exceptNames], ['staff', ['Mag'], ['Nekromanta', 'Licz', 'Król Nawii', 'Cesarz Nawii'], undefined]);
    const dagger = card('dagger');
    assert.deepEqual([dagger.family, dagger.classNames, dagger.formNames, dagger.exceptNames], ['dagger', ['Cień'], undefined, ['Nekromanta', 'Licz', 'Król Nawii', 'Cesarz Nawii']]);
    const ring = card('ring');
    assert.deepEqual([ring.classIds, ring.formNames, ring.exceptNames], [null, undefined, undefined]);
  });
});

describe('Ewolucje, które zmieniają broń (988) through the API', () => {
  const { call, db, signUp } = useServer();

  test('a Nekromanta\'s worn sztylet becomes a kostur at its next look; a sztylet in the bag stays and cannot be worn', async () => {
    const { cookie } = await signUp('nekromanta');
    await call('POST', '/api/character', { cookie, body: { name: 'Nekromanta', classId: 'shadow', appearance: 'male' } });
    const database = await db();
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Nekromanta'").first();
    await database.prepare("UPDATE characters SET level = 110, class_level = 110, evolution = 'necromancer' WHERE id = ?").bind(id).run();
    const dagger = generateItem({ baseId: 'kris', level: 90, rarityId: 'rare' }, createRng('api-kris'), content);
    await database.prepare("DELETE FROM items WHERE character_id = ? AND slot = 'weapon'").bind(id).run();
    await database.prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0), (?, NULL, ?, 0)").bind(id, JSON.stringify(dagger), id, JSON.stringify(dagger)).run();
    const seen = await call('GET', '/api/character', { cookie });
    assert.equal(seen.status, 200, JSON.stringify(seen.data));
    const worn = await database.prepare("SELECT data FROM items WHERE character_id = ? AND slot = 'weapon'").bind(id).first();
    const made = JSON.parse(worn.data);
    assert.deepEqual([made.base, made.rarity, made.level, made.regeared], ['scepter', 'rare', 90, { from: 'kris' }]);
    const bag = await database.prepare('SELECT id, data FROM items WHERE character_id = ? AND slot IS NULL').bind(id).first();
    assert.equal(JSON.parse(bag.data).base, 'kris');
    const refused = await call('POST', `/api/items/${bag.id}/equip`, { cookie });
    assert.equal(refused.data?.error?.code, 'wrong_class', JSON.stringify(refused.data));
    // The page is told so: the kinds its gear takes, and the sztylet's kind
    // and why it cannot be worn (the author, 15.11.2026: „Nekromanta nie
    // moze juz nosic tych przedmiotów sztyletowych… niech gra jakoś
    // informuje”).
    const view = seen.data.character;
    assert.ok(view.gear.includes('staff') && view.gear.includes('focus') && !view.gear.includes('dagger') && !view.gear.includes('misericorde'), JSON.stringify(view.gear));
    const shown = view.bag.find((item) => item.id === bag.id);
    assert.deepEqual([shown.family, shown.classIds.includes('shadow'), shown.equipBlock], ['dagger', true, 'wrong_class']);
    assert.equal(view.equipment.weapon.family, 'staff');
    // A Cień's gear is its class's.
    await database.prepare("UPDATE characters SET evolution = 'poisoner' WHERE id = ?").bind(id).run();
    const shadow = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual([...shadow.gear].sort(), Object.values(gearLists('shadow', content)).flat().sort());
  });
});

describe('The gear made anew at an evolution and at a change of evolution', () => {
  const { call, db, signUp } = useServer();

  // The author, 15.11.2026: „Przy ewolucji w te odmienione formy też broń i
  // druga ręka powinny sie przekształcać automatycznie, żeby postać nie
  // zostawała bez broni”.
  test("a Truciciel evolving into a Nekromanta has its sztylet and mizerykordia made into a kostur and a fokus in the evolution's answer; a change of evolution away from it makes them a sztylet and a mizerykordia again", async () => {
    const { cookie } = await signUp('truciciel');
    await call('POST', '/api/character', { cookie, body: { name: 'Truciciel', classId: 'shadow', appearance: 'female' } });
    const database = await db();
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Truciciel'").first();
    const skills = Object.fromEntries(content.evolutionsById.poisoner.skills.map((skill) => [skill, 45]));
    await database.prepare("UPDATE characters SET level = 80, class_level = 100, evolution = 'poisoner', skills = ? WHERE id = ?").bind(JSON.stringify(skills), id).run();
    const dagger = generateItem({ baseId: 'kindjal', level: 70, rarityId: 'unique' }, createRng('evolve-dagger'), content);
    const parry = generateItem({ baseId: 'parrying-dagger', level: 70, rarityId: 'rare' }, createRng('evolve-parry'), content);
    await database.prepare("DELETE FROM items WHERE character_id = ? AND slot IN ('weapon', 'offhand')").bind(id).run();
    await database
      .prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0), (?, 'offhand', ?, 0)")
      .bind(id, JSON.stringify(dagger), id, JSON.stringify(parry))
      .run();
    const worn = async () =>
      Object.fromEntries((await database.prepare("SELECT slot, data FROM items WHERE character_id = ? AND slot IN ('weapon', 'offhand')").bind(id).all()).results.map((row) => [row.slot, JSON.parse(row.data)]));
    const evolved = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'necromancer' } });
    assert.equal(evolved.status, 200, JSON.stringify(evolved.data));
    // A second form brings a Zwój Niepamięci too.
    assert.deepEqual([evolved.data.oblivionScroll, evolved.data.character.oblivionScrolls], [true, 1]);
    let now = await worn();
    assert.deepEqual([now.weapon.base, now.offhand.base], ['posokh', 'quartz-crystal']);
    assert.deepEqual([now.weapon.rarity, now.weapon.level, now.offhand.implicit.stat], ['unique', 70, 'intellect']);
    // The answer itself shows them.
    const shown = evolved.data.character.equipment ?? evolved.data.character.equipped ?? evolved.data.character.items;
    assert.ok(JSON.stringify(shown ?? evolved.data.character).includes('posokh'), 'the kostur in the answer');
    // A change of evolution at the Pustelnik's to the Królobójca, as it
    // saves it: back to a sztylet and a mizerykordia at the next look.
    await database.prepare("UPDATE characters SET evolution = 'kingslayer' WHERE id = ?").bind(id).run();
    assert.equal((await call('GET', '/api/character', { cookie })).status, 200);
    now = await worn();
    assert.deepEqual([now.weapon.base, now.offhand.base], ['kindjal', 'parrying-dagger']);
    assert.equal(now.offhand.implicit.stat, 'dexterity');
  });
});

describe('Zwój Niepamięci (989)', () => {
  const { call, db, signUp } = useServer();

  test('past the free reset\'s level a Zwój Niepamięci resets the points once, and goes', async () => {
    const { cookie } = await signUp('niepamiec');
    await call('POST', '/api/character', { cookie, body: { name: 'Niepamiec', classId: 'mage', appearance: 'female' } });
    const database = await db();
    const set = (sql, ...binds) => database.prepare(`UPDATE characters SET ${sql} WHERE name = 'Niepamiec'`).bind(...binds).run();
    await set('level = 40, class_level = 40');
    await call('POST', '/api/character/points/auto', { cookie });
    let view = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual([view.canResetPoints, view.oblivionScrolls, view.resetWithScroll], [false, 0, false]);
    assert.equal((await call('POST', '/api/character/points/reset', { cookie })).data.error.code, 'reset_locked');
    // One scroll, as every character got one.
    await set('oblivion_scrolls = 1');
    view = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual([view.canResetPoints, view.oblivionScrolls, view.resetWithScroll], [true, 1, true]);
    const reset = await call('POST', '/api/character/points/reset', { cookie });
    assert.equal(reset.status, 200, JSON.stringify(reset.data));
    assert.deepEqual([reset.data.character.oblivionScrolls, reset.data.character.canResetPoints], [0, false]);
    const row = await database.prepare("SELECT points, oblivion_scrolls FROM characters WHERE name = 'Niepamiec'").first();
    assert.deepEqual([JSON.parse(row.points), row.oblivion_scrolls], [{}, 0]);
    // Once.
    await call('POST', '/api/character/points/auto', { cookie });
    assert.equal((await call('POST', '/api/character/points/reset', { cookie })).data.error.code, 'reset_locked');
    // Up to the free reset's level the scroll stays.
    await set('level = 10, class_level = 10, oblivion_scrolls = 1');
    await call('POST', '/api/character/points/auto', { cookie });
    const free = await call('POST', '/api/character/points/reset', { cookie });
    assert.deepEqual([free.status, free.data.character.oblivionScrolls], [200, 1]);
  });
});

// The author, 22.12.2026, on the Targowisko: „najlepiej Tier I danej klasy”.
test('each class, and a form that takes another class’s gear, has its Tier I item for every slot', () => {
  const slots = content.slots.filter((slot) => !slot.locked).map((slot) => slot.id);
  const of = (key) => Object.fromEntries(slots.map((slot) => [slot, firstBase(slot, key, content)]));
  const jewels = { hands: 'gloves', feet: 'boots', amulet: 'amulet', ring: 'ring', talisman: 'talisman' };
  assert.deepEqual(of('warrior'), { head: 'helmet', chest: 'chainmail', weapon: 'sword', offhand: 'shield', ...jewels });
  assert.deepEqual(of('archer'), { head: 'hood', chest: 'tunic', weapon: 'bow', offhand: 'quiver', ...jewels });
  assert.deepEqual(of('mage'), { head: 'hood', chest: 'robe', weapon: 'staff', offhand: 'focus', ...jewels });
  assert.deepEqual(of('cleric'), { head: 'cowl', chest: 'surplice', weapon: 'aspergillum', offhand: 'shield', ...jewels });
  assert.deepEqual(of('shadow'), { head: 'hood', chest: 'tunic', weapon: 'dagger', offhand: 'misericorde', ...jewels });
  assert.deepEqual([of('shadow:necromancer').weapon, of('shadow:necromancer').offhand], ['staff', 'focus']);
  for (const key of ['warrior', 'archer', 'mage', 'cleric', 'shadow']) for (const base of Object.values(of(key))) assert.equal(content.basesById[base].classLevel ?? 1, 1, base);
});
