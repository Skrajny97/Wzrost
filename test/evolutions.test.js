// Class evolutions: the choices of the two paths, what an evolution asks
// for, the skills and points after it, the growth of the stats, HP and mana
// from the next class level on, the class's new name, and the evolutions'
// skills and traits in fights.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  classNameOf,
  computeStats,
  createRng,
  evolutionChoices,
  evolutionView,
  evolveBlock,
  evolvedSkills,
  learnedSkills,
  monsterCombatant,
  perClassLevelOf,
  playerCombatant,
  raiseBlock,
  simulateFight,
  skillDemo,
  skillParams,
  skillPoints,
  skillView,
  skillsView,
} from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const warrior = (classLevel, skills, extra = {}) => ({ classId: 'warrior', level: 50, xp: 0, classLevel, classXp: 0, points: {}, skills, ...extra });
const ready = (classLevel = 50) => warrior(classLevel, { 'power-strike': 20, unyielding: 20 });

describe('class evolutions in the engine', () => {
  test('every class has an evolution for each of its paths, and a character chooses from those of its two, the main one first', () => {
    for (const cls of content.classes) {
      const paths = content.skills.filter((skill) => skill.classId === cls.id).map((skill) => skill.id);
      assert.deepEqual(content.evolutions.filter((evolution) => evolution.classId === cls.id && !evolution.from).map((evolution) => evolution.path), paths);
    }
    assert.deepEqual(evolutionChoices(ready(), content).map((evolution) => evolution.name), ['Barbarzyńca', 'Strażnik']);
    assert.deepEqual(evolutionChoices(warrior(50, { unyielding: 20, 'wide-sweep': 20 }), content).map((evolution) => evolution.id), ['guardian', 'gladiator']);
    assert.equal(evolutionChoices(ready(), content, { all: true }).length, 3);
  });

  test('an evolution waits for class level 50 and both paths ready, it is one of the two, and it is taken once; the test lifts the level', () => {
    assert.equal(evolveBlock(ready(49), 'barbarian', content).code, 'class_level');
    assert.equal(evolveBlock(warrior(50, { 'power-strike': 20 }), 'barbarian', content).code, 'second_path');
    assert.equal(evolveBlock(warrior(50, { 'power-strike': 20, unyielding: 10 }), 'barbarian', content).code, 'skill_points');
    assert.equal(evolveBlock(ready(), 'gladiator', content).code, 'unknown_evolution');
    assert.equal(evolveBlock(ready(), 'sniper', content).code, 'unknown_evolution');
    assert.equal(evolveBlock(ready(), 'guardian', content), null);
    assert.equal(evolveBlock({ ...ready(), evolution: 'guardian' }, 'barbarian', content).code, 'evolved');
    assert.equal(evolveBlock(warrior(12, { 'power-strike': 3 }), 'gladiator', content, { test: true }), null);
  });

  test('after it the two skills of the evolution start at 0 with the points back, and class levels 50–99 bring 50 more: 45 and 45', () => {
    const evolved = { ...ready(), evolution: 'barbarian', skills: evolvedSkills('barbarian', content) };
    assert.deepEqual(evolved.skills, { 'crushing-blow': 0, 'blood-frenzy': 0 });
    assert.deepEqual(skillPoints(evolved, content), { earned: 41, spent: 0, free: 41 });
    assert.equal(skillPoints({ ...evolved, classLevel: 99 }, content).earned, 90);
    assert.equal(skillPoints({ ...evolved, classLevel: 140 }, content).earned, 90);
    assert.deepEqual(learnedSkills(evolved, content), []);
    assert.equal(raiseBlock(evolved, 'crushing-blow', content), null);
    assert.equal(raiseBlock({ ...evolved, skills: { 'crushing-blow': 45, 'blood-frenzy': 0 } }, 'crushing-blow', content).code, 'max_level');
    const view = skillsView(evolved, content);
    assert.deepEqual(view.pools.map((pool) => pool.options.map((skill) => [skill.name, skill.state, skill.maxLevel])), [
      [
        ['Druzgocący cios', 'main', 45],
        ['Krwawy szał', 'second', 45],
      ],
    ]);
    assert.equal(view.points, 41);
    assert.deepEqual(view.evolution, { level: 100, need: 'skill_points' });
  });

  test('the evolution grows the stats from class level 51 on, and the Arkanista more mana', () => {
    const plain = computeStats(warrior(60, {}), [], content).totals;
    const barbarian = computeStats(warrior(60, {}, { evolution: 'barbarian' }), [], content).totals;
    assert.equal(barbarian.strength - plain.strength, 10);
    assert.equal(barbarian.vitality, plain.vitality);
    assert.equal(computeStats(warrior(50, {}, { evolution: 'barbarian' }), [], content).totals.strength, computeStats(warrior(50, {}), [], content).totals.strength);
    const mage = { classId: 'mage', level: 50, classLevel: 60, points: {}, skills: {}, evolution: 'arcanist' };
    const perLevel = perClassLevelOf(mage, content);
    assert.equal(Math.round(perLevel.mana * 60), 3 * 50 + 4 * 10);
    assert.deepEqual(perClassLevelOf({ ...mage, evolution: 'ice-lord' }, content), content.classesById.mage.perClassLevel);
  });

  test('the class goes by the evolution\'s name, and its card shows the growth, trait and skills at the top level', () => {
    assert.equal(classNameOf(ready(), content), 'Wojownik');
    assert.equal(classNameOf({ ...ready(), evolution: 'barbarian' }, content), 'Barbarzyńca');
    const card = evolutionView(content.evolutionsById.barbarian, content);
    assert.deepEqual(card.growth.map((entry) => `${entry.name} ${entry.value}`), ['Siła 3', 'Wytrzymałość 2']);
    assert.equal(card.trait.name, 'Furia');
    assert.equal(card.pathName, 'Potężny cios');
    assert.equal(card.skills[0].from, 'Potężny cios');
    // 260% until the forms' own multipliers (1495 A, 8.12.2026), which keep
    // the Berserker's Kruszący cios above it.
    assert.match(card.skills[0].effect, /^Cios za \d+% obrażeń, który pomija 50% pancerza celu\. Cel ma 25% szans stracić najbliższy ruch\.$/);
    // The author's words for the ceremony.
    assert.equal(content.evolutionTexts.ceremonyLine, 'Twoja nowa klasa to: {name}. Rozdaj Punkty Umiejętności na nowe zdolności.');
  });
});

describe('class evolutions in fights', () => {
  // An evolved character of level 60 with the evolution's skills at
  // `skillLevel` (`only`: just these of them).
  function evolved(evolutionId, { skillLevel = 30, hpShare, only, classLevel = 60, id = 'a0', position } = {}) {
    const evolution = content.evolutionsById[evolutionId];
    const { character, equipped } = typicalCharacter(evolution.classId, 60, content);
    const skills = Object.fromEntries(evolution.skills.filter((skill) => !only || only.includes(skill)).map((skill) => [skill, skillLevel]));
    const unit = playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, content);
    return { ...unit, ...(position && { position }), ...(hpShare !== undefined && { hp: Math.round(unit.maxHp * hpShare) }) };
  }
  const foe = (monsterId, level, id) => monsterCombatant({ monsterId, level, id }, content);
  // A foe that does not fall quickly, so a fight lasts many moves.
  const sturdy = (monsterId, level, id) => ({ ...foe(monsterId, level, id), hp: 20000, maxHp: 20000 });
  const fight = (seed, allies, enemies) => simulateFight({ allies, enemies, rng: createRng(seed), content, record: true });
  const blows = (result, actor) => result.events.filter((event) => event.actor === actor && ['hit', 'crit'].includes(event.kind) && !event.counter);

  test('every evolution skill works in fights, and the account has no gaps in its texts', () => {
    for (const evolution of content.evolutions) {
      const used = new Set();
      for (let seed = 0; seed < 10; seed++) {
        const enemies = seed % 2 ? [foe('wolf', 56, 'e0'), foe('wolf', 56, 'e1'), foe('crow', 56, 'e2')] : [foe('boar', 58, 'e0')];
        // Every third fight begins wounded, so the heals that wait for a
        // wound go too: at 35% of HP, as since 0.6.91 the Cudotwórca's Aura
        // życia (1632 C) lifts one at 45% over Wielka odnowa's 60% in one move.
        const result = fight(`ewolucja:${evolution.id}:${seed}`, [evolved(evolution.id, { hpShare: seed % 3 === 2 ? 0.35 : 1 })], enemies);
        for (const event of result.events) {
          if (event.skill) used.add(event.skill);
          assert.doesNotMatch(event.text, /undefined|NaN|\{\w+\}/, `${evolution.id}: ${event.text}`);
        }
      }
      // A summon or a mark waits while one plain blow fells the last foe
      // (useSkill, the skills' audit of 16.12.2026), and these foes fall to
      // one blow soon: the Stwórca Żywiołów called its Żywiołak in 9 of 40
      // such fights, 8 times at a foe its next blow felled. A skill not seen
      // yet goes once more against a sturdy foe.
      if (evolution.skills.some((skill) => !used.has(skill) && content.skillsById[skill].kind !== 'miracle')) {
        for (const event of fight(`ewolucja:${evolution.id}:sturdy`, [evolved(evolution.id)], [sturdy('boar', 58, 'e0')]).events) {
          if (event.skill) used.add(event.skill);
          assert.doesNotMatch(event.text, /undefined|NaN|\{\w+\}/, `${evolution.id}: ${event.text}`);
        }
      }
      // One still not seen goes alone from a fifth of the HP: since #508 the
      // big heals (Wielka odnowa) wait for someone below a quarter of the
      // HP, and the Cudotwórca's Aura życia, sung first at the start of its
      // move, lifts it over that before.
      for (const skill of evolution.skills.filter((one) => !used.has(one) && content.skillsById[one].kind !== 'miracle')) {
        for (const event of fight(`ewolucja:${evolution.id}:${skill}:ranny`, [evolved(evolution.id, { hpShare: 0.2, only: [skill] })], [sturdy('boar', 58, 'e0')]).events) {
          if (event.skill) used.add(event.skill);
          assert.doesNotMatch(event.text, /undefined|NaN|\{\w+\}/, `${evolution.id}: ${event.text}`);
        }
      }
      // A miracle waits for a faint (its own test below).
      for (const id of evolution.skills.filter((skill) => content.skillsById[skill].kind !== 'miracle')) assert.ok(used.has(id), `${evolution.id}: ${id}`);
    }
  });

  test('the author\'s preview shows every evolution skill in its fight', () => {
    for (const skill of content.evolutionSkills) {
      const demo = skillDemo(skill.id, content);
      assert.ok(demo.events.some((event) => event.skill === skill.id), skill.id);
    }
    // The miracle is shown by the fight it turns: the risen character wins.
    assert.equal(skillDemo('miracle', content).won, true);
  });

  test('a summon stands before its summoner and takes the foes\' blows until it falls or goes', () => {
    const result = fight('przywołanie', [evolved('arcanist', { only: ['elemental-summon'] })], [sturdy('wolf', 58, 'e0')]);
    const up = result.events.findIndex((event) => event.kind === 'summon' && event.state === 'up');
    assert.ok(up >= 0);
    const end = result.events.findIndex((event, index) => index > up && event.kind === 'summon' && ['fell', 'gone'].includes(event.state));
    assert.ok(end > up);
    const meanwhile = result.events.slice(up, end);
    assert.ok(meanwhile.some((event) => event.kind === 'summon' && event.state === 'hit' && event.actor === 'e0'));
    assert.ok(!meanwhile.some((event) => ['hit', 'crit', 'dodge'].includes(event.kind) && event.target === 'a0'));
    assert.ok(meanwhile.some((event) => event.kind === 'hit' && event.actor === 'a0' && event.skill === 'elemental-summon'));
  });

  test('934 A: the elemental is called out of mana, half of the maximum (a quarter twice since 20.11.2026), and has 80% of the maximum mana as its HP (40% until 2.12.2026, 45% until the forms\' own multipliers of 8.12.2026, 54% until Zręczność\'s armour pierce of 9.12.2026, 64% until the skills redesign of 17.12.2026)', () => {
    const arcanist = evolved('arcanist', { only: ['elemental-summon'] });
    const skill = arcanist.skills.find((one) => one.id === 'elemental-summon');
    // Its data's quarter, times manaCost.manaShareFactor (2).
    assert.equal(content.skillsById['elemental-summon'].manaShare, 0.25);
    assert.equal(skill.mana, Math.round(arcanist.maxMana * 0.5));
    const result = fight('przywołanie z many', [arcanist], [sturdy('wolf', 58, 'e0')]);
    const up = result.events.find((event) => event.kind === 'summon' && event.state === 'up');
    // 80% since 22.12.2026, when a Mag has less mana than before.
    const { hp } = content.skillsById['elemental-summon'].params;
    assert.equal(hp, 0.8);
    assert.equal(up.summonHp, Math.round(arcanist.maxMana * hp));
    // More Wisdom, more mana: a sturdier elemental, the HP of the summoner
    // aside.
    const wiser = { ...arcanist, maxMana: arcanist.maxMana * 2, mana: arcanist.maxMana * 2 };
    const upWiser = fight('przywołanie z many', [wiser], [sturdy('wolf', 58, 'e0')]).events.find((event) => event.kind === 'summon' && event.state === 'up');
    assert.equal(upWiser.summonHp, Math.round(arcanist.maxMana * 2 * hp));
    // The card: its cost as a share of the maximum mana.
    const card = skillView(content.skillsById['elemental-summon'], 30, content);
    assert.equal(card.cost, 'Koszt: 50% maks. many, najwyżej co 10. ruch.');
    assert.match(card.effect, /z HP równym 80% jej maks\. many/);
  });

  test('a challenge draws every foe\'s blow to the challenger, who throws a share of each back', () => {
    const mage = { ...evolved('ice-lord', { only: [], id: 'a1' }), position: 'back' };
    const result = fight('wyzwanie', [evolved('guardian', { only: ['challenge'] }), mage], [sturdy('wolf', 58, 'e0'), sturdy('crow', 58, 'e1')]);
    const start = result.events.findIndex((event) => event.kind === 'skill' && event.skill === 'challenge');
    const end = result.events.findIndex((event, index) => index > start && event.kind === 'fade' && event.skill === 'challenge');
    assert.ok(start >= 0 && end > start);
    const meanwhile = result.events.slice(start, end).filter((event) => event.actor?.startsWith('e') && ['hit', 'crit', 'dodge'].includes(event.kind));
    assert.ok(meanwhile.length > 0);
    for (const event of meanwhile) assert.equal(event.target, 'a0');
    const reflects = result.events.slice(start, end).filter((event) => event.kind === 'reflect');
    assert.ok(reflects.length > 0 && reflects.every((event) => event.actor === 'a0' && event.damage > 0));
  });

  test('a miracle raises the fainted once a fight, and Riposta answers a dodge with a bleeding blow', () => {
    const raised = fight('cud', [evolved('healer', { only: ['miracle'], hpShare: 0.05 })], [sturdy('boar', 60, 'e0')]);
    const miracles = raised.events.filter((event) => event.skill === 'miracle');
    assert.equal(miracles.length, 1);
    assert.ok(miracles[0].hp > 0);
    assert.ok(raised.events.indexOf(miracles[0]) < raised.events.length - 1);
    // A warrior seldom dodges: the first of a few fights where it does.
    const dodged = (result) => result.events.findIndex((event) => event.kind === 'dodge' && event.target === 'a0');
    const gladiator = Array.from({ length: 10 }, (_, seed) => fight(`riposta${seed}`, [evolved('gladiator', { only: ['riposte'] })], [sturdy('wolf', 58, 'e0')])).find((result) => dodged(result) >= 0);
    const dodge = dodged(gladiator);
    const answer = gladiator.events[dodge + 1];
    assert.equal(answer.actor, 'a0');
    assert.equal(answer.counter, true);
    assert.equal(answer.skill, 'riposte');
    assert.ok(gladiator.events.some((event) => event.kind === 'effect' && event.effect === 'Krwawienie'));
  });

  // By 13 percentage points until 22.12.2026: since then the Gladiator's line
  // lives by Zręczność and dodges much more without it, so it adds less.
  test('Riposta raises the dodge for the whole fight by what its card says', () => {
    // The share of the wolf's blows at the gladiator that miss, over a few fights.
    const missed = (only) => {
      let dodges = 0;
      let blows = 0;
      for (let seed = 0; seed < 20; seed++) {
        for (const event of fight(`riposta-unik${seed}`, [evolved('gladiator', { only })], [sturdy('wolf', 58, 'e0')]).events) {
          if (event.actor !== 'e0' || event.target !== 'a0' || !['dodge', 'hit', 'crit'].includes(event.kind)) continue;
          blows += 1;
          if (event.kind === 'dodge') dodges += 1;
        }
      }
      return dodges / blows;
    };
    const { dodge } = skillParams(content.skillsById.riposte, content.evolutionStages[0].skillMaxLevel, content);
    assert.ok(missed(['riposte']) - missed([]) > 0.3 * dodge);
    const start = fight('riposta-tekst', [evolved('gladiator', { only: ['riposte'] })], [sturdy('wolf', 58, 'e0')]).events.find((event) => event.kind === 'skill' && event.skill === 'riposte');
    assert.match(start.text, new RegExp(`unik rośnie o ${Math.round(dodge * 100)} pkt proc\\.`));
  });

  test('Zimna krew makes the first blow that lands critical; a mark of death strikes its echo', () => {
    for (let seed = 0; seed < 5; seed++) {
      const result = fight(`zimna-krew:${seed}`, [evolved('sniper', { only: [] })], [sturdy('boar', 58, 'e0')]);
      assert.equal(blows(result, 'a0')[0].kind, 'crit');
    }
    const marked = fight('znak', [evolved('assassin', { only: ['death-mark'] })], [sturdy('boar', 58, 'e0')]);
    const echo = marked.events.find((event) => event.skill === 'death-mark' && event.kind === 'hit');
    assert.ok(echo && echo.damage > 0);
  });

  test('Egzekucja and Ścięcie strike every third move of the character, as the other paths\' strikes (772)', () => {
    for (const [evolutionId, skillId] of [
      ['assassin', 'execution'],
      ['kingslayer', 'beheading'],
    ]) {
      assert.equal(content.skillsById[skillId].cooldown, 3);
      const result = fight(`egzekucja:${skillId}`, [evolved(evolutionId, { only: [skillId], classLevel: evolutionId === 'kingslayer' ? 110 : 60 })], [sturdy('boar', 58, 'e0')]);
      // The character's own moves: a blow of the skill or a plain one each.
      const own = blows(result, 'a0').concat(result.events.filter((event) => event.actor === 'a0' && event.kind === 'dodge')).sort((a, b) => a.t - b.t);
      const used = own.map((event) => event.skill === skillId);
      assert.ok(used.length >= 10, `${skillId}: ${used.length} moves`);
      for (let i = 0; i < 10; i++) assert.equal(used[i], i % 3 === 0, `${skillId}: move ${i}`);
    }
  });

  test('traits shape the character too: Opoka\'s armour, Arkana\'s mana, Krok cienia\'s speed, Zimowy oddech\'s shelter', () => {
    const plain = (classId) => {
      const { character, equipped } = typicalCharacter(classId, 60, content);
      return playerCombatant({ character: { ...character, classLevel: 50, skills: {} }, equipped, name: 'Mira' }, content);
    };
    const at50 = (evolutionId) => evolved(evolutionId, { only: [], classLevel: 50 });
    assert.ok(Math.abs(at50('guardian').armor - plain('warrior').armor * 1.1) < 1e-9);
    // (Since 1.01.2027 an Arkanista has a part of its mana from its Intelekt,
    // and less of it from Mądrość.)
    const typical = typicalCharacter('mage', 60, content);
    const { totals } = computeStats({ ...typical.character, classLevel: 50, evolution: 'arcanist' }, typical.equipped, content);
    const mana = (stat) => (content.evolutionsById.arcanist.statGives[stat].mana - (content.classesById.mage.statGives[stat].mana ?? 0)) * totals[stat];
    assert.ok(mana('intellect') > 0 && mana('wisdom') < 0);
    const arkana = (plain('mage').maxMana + mana('intellect') + mana('wisdom')) * 1.15;
    assert.ok(Math.abs(at50('arcanist').maxMana - arkana) <= 1, `${at50('arcanist').maxMana} of ${arkana}`);
    assert.ok(Math.abs(at50('night-dancer').speed - plain('shadow').speed * 1.1) < 1e-9);
    assert.deepEqual(at50('ice-lord').shelter, { frost: 0.15 });
    assert.equal(at50('barbarian').feat.kind, 'fury');
    assert.equal(plain('warrior').feat, undefined);
  });
});

describe('class evolutions through the API', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('ewolucja'));
    await call('POST', '/api/character', { cookie, body: { name: 'Ewolucja', classId: 'warrior', appearance: 'male' } });
  });

  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;

  test('at class level 50 with both paths ready the character sees its two evolutions, takes one for good and gets the points back', async () => {
    await set(`level = 50, class_level = 49, skills = '{"power-strike":20,"unyielding":20}'`);
    assert.deepEqual((await character()).evolution, { current: null, choices: [] });
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'barbarian' } })).data.error.code, 'class_level');
    assert.equal((await character()).features.includes('evolution'), false);
    await set('class_level = 50');
    const before = await character();
    // The Ewolucja tab opens at class level 50.
    assert.equal(before.features.includes('evolution'), true);
    assert.deepEqual(before.evolution.choices.map((choice) => choice.name), ['Barbarzyńca', 'Strażnik']);
    assert.equal(before.skills.evolution.need, 'evolve');
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'gladiator' } })).status, 400);
    const taken = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'barbarian' } });
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    const after = taken.data.character;
    assert.equal(after.className, 'Barbarzyńca');
    // The Zwój Niepamięci every evolution brings (the author, 15.11.2026).
    assert.deepEqual([taken.data.oblivionScroll, after.oblivionScrolls], [true, 1]);
    assert.equal(after.baseClassName, 'Wojownik');
    assert.equal(after.evolution.current.trait.name, 'Furia');
    assert.equal(after.skills.points, 41);
    assert.deepEqual(after.skills.pools[0].options.map((skill) => [skill.id, skill.level]), [
      ['crushing-blow', 0],
      ['blood-frenzy', 0],
    ]);
    assert.equal(after.evolutionUndo, false);
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'guardian' } })).data.error.code, 'evolved');
    const raised = await call('POST', '/api/skills/raise', { cookie, body: { skillId: 'crushing-blow' } });
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.equal(raised.data.character.skills.points, 40);
    const raisedTen = await call('POST', '/api/skills/raise', { cookie, body: { skillId: 'crushing-blow', count: 10 } });
    assert.equal(raisedTen.status, 200, JSON.stringify(raisedTen.data));
    assert.equal(raisedTen.data.character.skills.points, 30);
    assert.equal(raisedTen.data.character.skills.pools[0].options[0].level, 11);
    assert.equal((await call('POST', '/api/skills/raise', { cookie, body: { skillId: 'crushing-blow', count: 0 } })).data.error.code, 'invalid_count');
    assert.equal((await call('POST', '/api/evolution/undo', { cookie })).data.error.code, 'no_test_evolution');
  });

  test('on the test version any evolution of the class can be tried at any level and undone, back to the skills it had', async () => {
    await set(`level = 20, class_level = 15, skills = '{"wide-sweep":6}'`);
    const tried = await call('GET', '/api/evolution/test', { cookie });
    assert.deepEqual(tried.data.evolutions.map((evolution) => evolution.id), ['barbarian', 'gladiator', 'guardian']);
    const taken = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'guardian', test: true } });
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.equal(taken.data.character.className, 'Strażnik');
    assert.equal(taken.data.character.evolutionUndo, true);
    // A test, which can be undone, brings no Zwój Niepamięci.
    assert.deepEqual([taken.data.oblivionScroll, taken.data.character.oblivionScrolls], [false, 0]);
    // A test evolution below class level 50 opens its tab as well.
    assert.equal(taken.data.character.features.includes('evolution'), true);
    const undone = await call('POST', '/api/evolution/undo', { cookie });
    assert.equal(undone.status, 200, JSON.stringify(undone.data));
    assert.equal(undone.data.character.className, 'Wojownik');
    assert.deepEqual(JSON.parse((await (await db()).prepare('SELECT skills FROM characters').first()).skills), { 'wide-sweep': 6 });
  });

  test('on the test version the character gets the class level of the first evolution at once, a test evolution undone first', async () => {
    await set(`level = 20, class_level = 15, class_xp = 7, skills = '{"wide-sweep":6}'`);
    const taken = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'guardian', test: true } });
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    const raised = await call('POST', '/api/evolution/test-level', { cookie });
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.equal(raised.data.character.classLevel, 50);
    assert.equal(raised.data.character.className, 'Wojownik');
    assert.equal(raised.data.character.evolutionUndo, false);
    const row = await (await db()).prepare('SELECT class_xp, skills, evolution FROM characters').first();
    assert.deepEqual([row.class_xp, JSON.parse(row.skills), row.evolution], [0, { 'wide-sweep': 6 }, null]);
  });

  const points = async () => JSON.parse((await (await db()).prepare('SELECT points FROM characters').first()).points);
  const decide = (reset) => call('POST', '/api/evolution/points', { cookie, body: { reset } });

  test('after an evolution the stat points can be reset once, for free, and the answer is final', async () => {
    await set(`level = 50, class_level = 50, skills = '{"power-strike":20,"unyielding":20}', points = '{"strength":3,"vitality":2}'`);
    const before = await character();
    assert.equal(before.evolutionReset, null);
    const taken = await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'barbarian' } });
    // Everything comes back: the points of the character's 49 levels, given
    // out by hand or by class alike (14 a level, none a class level: 3335 A).
    assert.deepEqual(taken.data.character.evolutionReset, { character: 686, class: 0, bonus: 0, total: 686 });
    const reset = await decide(true);
    assert.equal(reset.status, 200, JSON.stringify(reset.data));
    assert.equal(reset.data.reset, true);
    assert.equal(reset.data.character.evolutionReset, null);
    assert.equal(reset.data.character.freePoints, before.freePoints + 5);
    assert.deepEqual(await points(), {});
    // Once: points spent again stay, asked again (from another device, say).
    assert.equal((await call('POST', '/api/character/points', { cookie, body: { points: { strength: 2 } } })).status, 200);
    const again = await decide(true);
    assert.equal(again.status, 200, JSON.stringify(again.data));
    assert.equal(again.data.reset, false);
    assert.deepEqual(await points(), { strength: 2 });
  });

  test('keeping the stat points ends the offer too, and without points spent there is none', async () => {
    await set(`level = 50, class_level = 50, skills = '{"power-strike":20,"unyielding":20}', points = '{"agility":4}'`);
    await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'guardian' } });
    const kept = await decide(false);
    assert.equal(kept.data.reset, false);
    assert.equal(kept.data.character.evolutionReset, null);
    assert.equal((await decide(true)).data.reset, false);
    assert.deepEqual(await points(), { agility: 4 });
    await set(`evolution = NULL, skills = '{"power-strike":20,"unyielding":20}', points = '{}'`);
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'guardian' } })).data.character.evolutionReset, null);
  });

  test('on the test version undoing an evolution gives back the stat points it reset', async () => {
    await set(`level = 20, class_level = 15, skills = '{"wide-sweep":6}', points = '{"strength":4}'`);
    await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'gladiator', test: true } });
    assert.equal((await decide(true)).data.reset, true);
    assert.deepEqual(await points(), {});
    const undone = await call('POST', '/api/evolution/undo', { cookie });
    assert.equal(undone.status, 200, JSON.stringify(undone.data));
    assert.equal(undone.data.character.evolutionReset, null);
    assert.deepEqual(await points(), { strength: 4 });
  });
});

describe('class evolutions where the deployment has them off (the live game in 0.0.58)', () => {
  const { call, db, signUp } = useServer({ EVOLUTIONS: 'off' });

  test('the class grows past class level 50 as before them, with no Ewolucja tab, choice or evolution to take', async () => {
    const { cookie } = await signUp('bezewolucji');
    await call('POST', '/api/character', { cookie, body: { name: 'Bezewolucji', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare(`UPDATE characters SET level = 50, class_level = 50, skills = '{"power-strike":20,"unyielding":20}'`).run();
    const character = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(character.features.includes('evolution'), false);
    assert.deepEqual(character.evolution, { current: null, choices: [] });
    // Nothing for the class to wait for at class level 50: it grows on.
    assert.equal(character.skills.evolution.need, null);
    assert.equal((await call('GET', '/api/content')).data.unlocks.some((unlock) => unlock.id === 'evolution'), false);
    assert.equal((await call('POST', '/api/evolution', { cookie, body: { evolutionId: 'barbarian' } })).status, 404);
    assert.equal((await call('GET', '/api/evolution/test', { cookie })).status, 404);
  });
});
