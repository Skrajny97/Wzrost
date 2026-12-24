// Poboczne statystyki (1218 B and D, the author 20.11.2026, both marked on
// the review page at once; src/engine/side-stats.js): Siła or Intelekt the
// weapons of a class or a form do not hit with. Outside the fights (D) side
// Siła gives 1% more of the explorations' resources for every 50 points and
// side Intelekt 1% more of the professions' XP, each share at most 10%
// (balance.sideStats). In the fights (B) they gave HP and the Odporność na
// magię until 23.12.2026; now side Siła strengthens the blows without a skill
// and side Intelekt the skills (the class's table, stat-gives.js). By the
// class or the form, never by the weapon held; a stat a form counts as
// another (`as`) or its skills' stat (skillStat) is none.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { computeStats, createRng, extraValues, generateItem, givenShare, monsterCombatant, playerCombatant, sideStatIds, sideStats, simulateFight, simulateHunt, statGivesOf, statShares } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// The game's data with the side stats giving nothing outside the fights (D).
const noShares = { ...content, balance: { ...content.balance, sideStats: { ...content.balance.sideStats, step: 0 } } };

const points = { strength: 300, intellect: 300, vitality: 200 };
const hero = (classId, overrides = {}) => newCharacter(classId, { level: 60, classLevel: 60, points, ...overrides });
const unitOf = (character, data = content, equipped = [], extra = {}) => playerCombatant({ character, equipped, name: 'Mira', ...extra }, data);
// The share more a character's points give of an effect that goes by them.
const forceOf = (effect, character) => givenShare(effect, computeStats(character, [], content).totals, statGivesOf(character, content), character.level, content);

describe('Poboczne statystyki (1218)', () => {
  test('the numbers in the data', () => {
    assert.deepEqual(content.balance.sideStats, { per: 50, step: 0.01, cap: 0.1 });
  });

  test('by the class or the form: the weapon\'s stat, a stat counted as another and the skills\' stat are none', () => {
    const ids = (classId, evolution = null) => sideStatIds({ classId, evolution }, content);
    assert.deepEqual(ids('warrior'), ['intellect']);
    assert.deepEqual(ids('archer'), ['strength', 'intellect']);
    assert.deepEqual(ids('shadow'), ['strength', 'intellect']);
    assert.deepEqual(ids('mage'), ['strength']);
    assert.deepEqual(ids('cleric'), ['strength']);
    // Strzelec Burzy hits with Intelekt, its Zręczność counts as Intelekt.
    assert.deepEqual(ids('archer', 'storm-archer'), ['strength']);
    assert.deepEqual(ids('archer', 'thunderer'), ['strength']);
    // Łowca hits with Siła, its Zręczność counts as Siła.
    assert.deepEqual(ids('archer', 'hunter'), ['intellect']);
    assert.deepEqual(ids('archer', 'beast-lord'), ['intellect']);
    // Wielki Inkwizytor's Intelekt counts as its Siła: none, in its line too.
    for (const form of ['grand-inquisitor', 'demon-slayer', 'heaven-avenger']) assert.deepEqual(ids('cleric', form), [], form);
    // Nekromanta takes a Mag's kostury, its Zręczność counts as Intelekt.
    assert.deepEqual(ids('shadow', 'necromancer'), ['strength']);
    assert.deepEqual(ids('shadow', 'navia-king'), ['strength']);
    // An evolution whose skills grow with Intelekt (986 B) keeps it.
    const marked = { ...content.evolutionsById.barbarian, skillStat: 'intellect' };
    const data = { ...content, evolutionsById: { ...content.evolutionsById, barbarian: marked } };
    assert.deepEqual(sideStatIds({ classId: 'warrior', evolution: 'barbarian' }, data), []);
    assert.deepEqual(ids('warrior', 'barbarian'), ['intellect']);
  });

  test('B: side Siła strengthens the blows without a skill, side Intelekt the skills, a point as much as the one before', () => {
    for (const classId of ['warrior', 'archer', 'mage', 'cleric', 'shadow']) {
      const character = hero(classId, { skills: Object.fromEntries(content.skills.filter((skill) => skill.classId === classId && !skill.evolution).slice(0, 1).map((skill) => [skill.id, 5])) });
      const side = sideStatIds(character, content);
      const unit = unitOf(character);
      assert.equal(unit.plainPower ?? 1, 1 + forceOf('plain', character), classId);
      assert.equal(unit.skillPower, 1 + forceOf('skills', character), classId);
      assert.equal((unit.plainPower ?? 1) > 1, side.includes('strength'), classId);
      assert.equal(unit.skillPower > 1, side.includes('intellect'), classId);
      // The weapon's own stat gives as before, and none of them HP or
      // resistance.
      const without = unitOf({ ...character, points: { ...character.points, ...Object.fromEntries(side.map((stat) => [stat, 0])) } });
      for (const key of ['damageScale', 'maxHp', 'magicResist', 'armor']) assert.equal(unit[key], without[key], `${classId} ${key}`);
    }
  });

  test('B: in a fight the plain blows alone are as much stronger with side Siła, the skills alone with side Intelekt', () => {
    const dealt = (points) => {
      const character = hero('archer', { classLevel: 60, points: { dexterity: 300, vitality: 200, ...points }, skills: { 'aimed-shot': 1 } });
      const foe = { ...monsterCombatant({ monsterId: 'boar', level: 60, id: 'e0', name: 'Wróg' }, content), hp: 1e7, maxHp: 1e7 };
      const { events } = simulateFight({ allies: [unitOf(character)], enemies: [foe], rng: createRng('boczne'), content, record: true });
      const hits = events.filter((event) => event.kind === 'hit' && event.actor === 'a0' && event.damage > 0);
      const sum = (list) => list.reduce((all, event) => all + event.damage, 0) / list.length;
      return { plain: sum(hits.filter((event) => !event.skill)), skill: sum(hits.filter((event) => event.skill)) };
    };
    const [none, strong, clever] = [dealt({}), dealt({ strength: 600 }), dealt({ intellect: 600 })];
    assert.ok(strong.plain > 1.15 * none.plain, `${strong.plain} ${none.plain}`);
    assert.ok(Math.abs(strong.skill / none.skill - 1) < 0.02, `${strong.skill} ${none.skill}`);
    assert.ok(clever.skill > 1.12 * none.skill, `${clever.skill} ${none.skill}`);
    assert.ok(Math.abs(clever.plain / none.plain - 1) < 0.02, `${clever.plain} ${none.plain}`);
  });

  test('B: the Wielki Inkwizytor, whose Intelekt is its Siła, gets nothing', () => {
    const unit = unitOf(hero('cleric', { level: 150, classLevel: 150, evolution: 'grand-inquisitor' }));
    assert.equal(unit.plainPower, undefined);
    assert.equal(unit.skillPower, 1);
  });

  // The fists hit with the stat of the class's weapons since 23.12.2026, with
  // Siła for everybody until then.
  test('B: taking the weapon off changes nothing, the fists hit with the same stat', () => {
    const base = content.bases.find((one) => (one.family ?? one.id) === 'staff' && one.slot === 'weapon');
    const staff = { ...generateItem({ baseId: base.id, level: 60 }, createRng('kostur'), content), implicit: null, affixes: [], imbue: null };
    const character = hero('mage');
    const armed = unitOf(character, content, [staff]);
    const bare = unitOf(character);
    assert.equal(armed.weapon.scaling, 'intellect');
    assert.equal(bare.weapon.scaling, 'intellect');
    assert.equal(armed.maxHp, bare.maxHp);
    assert.equal(armed.magicResist, bare.magicResist);
    assert.equal(armed.plainPower, bare.plainPower);
    assert.ok(bare.plainPower > 1);
  });

  test('the resistance is the points\' of Wola with the potions\' shares, before the trait raises it', () => {
    const boosted = hero('warrior', { points: { ...points, will: 200 } });
    const near = (one, other) => assert.ok(Math.abs(one - other) <= 3, `${one} ${other}`);
    const own = (character, times = 1) => {
      const { totals } = computeStats(character, [], content);
      return Object.entries(statGivesOf(character, content)).reduce((sum, [stat, gives]) => sum + (gives.magicResist ?? 0) * totals[stat] * (stat === 'will' ? times : 1), 0);
    };
    near(unitOf(boosted).magicResist, own(boosted));
    near(unitOf(boosted, content, [], { statBoost: { will: 0.5 } }).magicResist, own(boosted, 1.5));
    // Opoka (the Strażnik's bulwark) raises all of it.
    const guardian = hero('warrior', { evolution: 'guardian', points: { ...points, will: 200 } });
    near(unitOf(guardian).magicResist, own(guardian) * (1 + content.evolutionsById.guardian.trait.params.resist));
  });

  test('D: 1% for every whole 50 points, at most 10%; nothing from a stat that is no side stat', () => {
    const at = (classId, value) => sideStats({ classId }, { strength: value, intellect: value }, content);
    assert.deepEqual([at('archer', 49).resources, at('archer', 50).resources, at('archer', 499).resources, at('archer', 500).resources, at('archer', 5000).resources], [0, 0.01, 0.09, 0.1, 0.1]);
    assert.deepEqual([at('archer', 49).professionXp, at('archer', 450).professionXp, at('archer', 9000).professionXp], [0, 0.09, 0.1]);
    assert.equal(at('warrior', 5000).resources, 0);
    assert.equal(at('warrior', 5000).professionXp, 0.1);
    assert.equal(at('mage', 5000).professionXp, 0);
    assert.equal(at('mage', 5000).resources, 0.1);
  });

  test('D: side Siła brings more of the resources from an exploration, finds and gathering alike', () => {
    const { character, equipped } = typicalCharacter('mage', 60, content);
    const strong = { ...character, points: { ...character.points, strength: (character.points.strength ?? 0) + 600 } };
    // A place easy enough for the whole four hours.
    const area = content.areas.findLast((one) => one.maxLevel <= 50);
    const run = (who, data) => simulateHunt({ character: who, equipped, hp: null, name: 'Mira', areaId: area.id, minutes: 240, seed: 'zasoby' }, data);
    const sum = (hunt) => Object.values(hunt.resources).reduce((total, amount) => total + amount, 0);
    const more = run(strong, content);
    const plain = run(strong, noShares);
    // The same fights, as the share changes nothing in them.
    assert.deepEqual(more.fights, plain.fights);
    assert.equal(more.result, 'success');
    assert.ok(sum(plain) > 200, String(sum(plain)));
    const ratio = sum(more) / sum(plain);
    assert.ok(ratio > 1.08 && ratio < 1.12, String(ratio));
    // A Wojownik's Siła is its weapon's: no more resources.
    const warrior = typicalCharacter('warrior', 60, content);
    const mighty = { ...warrior.character, points: { ...warrior.character.points, strength: (warrior.character.points.strength ?? 0) + 600 } };
    const own = (data) => sum(simulateHunt({ character: mighty, equipped: warrior.equipped, hp: null, name: 'Mira', areaId: area.id, minutes: 240, seed: 'zasoby' }, data));
    assert.equal(own(content), own(noShares));
  });

  test('the stats screen: what each side stat gives, and none for the Wielki Inkwizytor', () => {
    // With a skill for the Intelekt to strengthen.
    const blow = content.skills.find((skill) => skill.classId === 'warrior' && !skill.evolution);
    const warrior = hero('warrior', { points: { strength: 300, intellect: 600 }, skills: { [blow.id]: 1 } });
    const shares = statShares(warrior, [], content);
    const { totals } = computeStats(warrior, [], content);
    assert.ok(Math.abs(shares.intellect.skillPower - forceOf('skills', warrior)) < 1e-9);
    assert.equal(shares.intellect.professionXp, 0.1);
    assert.equal(shares.intellect.resist, undefined);
    assert.equal(shares.strength.resources, undefined);
    assert.equal(shares.strength.plain, undefined);
    const side = extraValues(warrior, [], content).side;
    assert.deepEqual(side, { ids: ['intellect'], strength: 0, intellect: totals.intellect, resources: 0, professionXp: 0.1, rule: content.balance.sideStats });
    const inquisitor = hero('cleric', { level: 150, classLevel: 150, evolution: 'grand-inquisitor' });
    assert.deepEqual(extraValues(inquisitor, [], content).side.ids, []);
  });
});

describe('Poboczny Intelekt i doświadczenie profesji (1218 D)', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const age = async (minutes) => (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run();
  let cookie;
  const gathered = async (classId) => {
    await call('POST', '/api/character', { cookie, body: { name: 'Zielarka', classId, appearance: 'female' } });
    await set('level = 10, xp = 0, points = ?', JSON.stringify({ intellect: 600 }));
    assert.equal((await call('POST', '/api/professions/gather', { cookie, body: { herbs: ['comfrey'], minutes: 60 } })).status, 201);
    await age(60);
    return (await call('POST', '/api/hunts/claim', { cookie })).data.report.profession.xp;
  };

  beforeEach(async () => {
    ({ cookie } = await signUp('zielarka'));
  });

  test('a Wojownik with 600 Intelekt gets 10% more of the profession\'s XP', async () => {
    assert.equal(await gathered('warrior'), 66);
  });

  test('a Mag\'s Intelekt is its weapon\'s: no more', async () => {
    assert.equal(await gathered('mage'), 60);
  });
});
