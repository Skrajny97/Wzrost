// The companions by their character's class level (19.11.2026; the author:
// „trzeba też w obliczu zmian wzmocnić towarzyszy jakoś, bo po zmianach -
// bez drużyny ciezko bedzie walczyć” and „to wypadaloby też wzmocnić
// towarzyszy od 100ego”): their blows and HP by
// balance.companions.classLevelCurve, wherever they fight, and their card
// shows it. A Drużyna's players are no companions. Since 1287 B (1.12.2026)
// a companion also counts at its character's level and class level
// (companionAt), so each comparison takes it at the same levels with the
// curve and without it (`flat`). The creatures' own curve by the same class
// level (1207 A) is gone since 27.12.2026: one creature, one strength
// (test/one-strength.test.js).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  classLevelFactor,
  companionBoost,
  companionCombatant,
  labyrinthFighters,
  newLabyrinth,
  portalFight,
  simulateHunt,
  towerFight,
} from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const companionCurve = content.balance.companions.classLevelCurve;
const near = (a, b, within = 1e-9) => Math.abs(a - b) < within;

// The content with the companions' curve empty.
const flat = { ...content, balance: { ...content.balance, companions: { ...content.balance.companions, classLevelCurve: [] } } };

// A hired companion, as the Osada keeps it.
const hired = (id, classId = 'warrior', level = 240) => ({
  id,
  name: `Towarzysz ${id}`,
  appearance: 'male',
  classId,
  level,
  xp: 0,
  traits: [],
  skills: content.skills.filter((skill) => skill.classId === classId).map((skill) => skill.id).slice(0, 2),
  profession: 'gathering',
  story: 0,
  gear: [],
  relation: 0,
});

describe('a curve by class level', () => {
  test('×1 below its first point and with no points, straight between two, as the last past it', () => {
    const curve = [[100, 1], [200, 2], [250, 1]];
    assert.equal(classLevelFactor(50, []), 1);
    assert.equal(classLevelFactor(99, curve), 1);
    assert.equal(classLevelFactor(100, curve), 1);
    assert.ok(near(classLevelFactor(150, curve), 1.5));
    assert.equal(classLevelFactor(200, curve), 2);
    assert.ok(near(classLevelFactor(225, curve), 1.5));
    assert.equal(classLevelFactor(250, curve), 1);
    assert.equal(classLevelFactor(400, curve), 1);
    assert.equal(classLevelFactor(300, [[250, 1.3]]), 1.3);
    assert.equal(classLevelFactor(249, [[250, 1.3]]), 1);
  });
});

describe('the companions by their character\'s class level', () => {
  const companion = hired('c1', 'cleric');

  test('as it stands: from class level 100 their blows and HP ×1.4, from 330 less, to ×1 at 390, about as well as a Drużyna of three of the same level', () => {
    assert.deepEqual(companionCurve, [[100, 1.4], [330, 1.4], [390, 1]]);
    const boosts = [99, 100, 249, 250, 300, 330, 360, 390, 400].map((classLevel) => companionBoost(classLevel, content));
    [1, 1.4, 1.4, 1.4, 1.4, 1.4, 1.2, 1, 1].forEach((boost, index) => assert.ok(near(boosts[index], boost), `${boosts[index]} for ${boost}`));
  });

  test('class 249 and 250 (and 99, 100): their blows and HP as the curve says, nothing else', () => {
    for (const classLevel of [1, 99, 100, 150, 200, 249, 250, 300]) {
      const at = { level: 230, classLevel };
      const plain = companionCombatant(companion, at, flat);
      const boost = companionBoost(classLevel, content);
      assert.equal(boost, classLevelFactor(classLevel, companionCurve));
      const unit = companionCombatant(companion, at, content);
      // (To a point of HP: each of the two is a whole number, and a form has
      // its own times for a companion too, `companionHp`.)
      assert.ok(Math.abs(unit.maxHp - plain.maxHp * boost) <= 1.5, `HP at class ${classLevel}: ${unit.maxHp} of ${plain.maxHp} × ${boost}`);
      // Exact, as a character's (test/point-steps.test.js).
      assert.ok(near(unit.weapon.min, plain.weapon.min * boost), `blows at class ${classLevel}`);
      assert.ok(near(unit.weapon.max, plain.weapon.max * boost), `blows at class ${classLevel}`);
      assert.deepEqual([unit.armor, unit.speed, unit.dodgeRating, unit.skills], [plain.armor, plain.speed, plain.dodgeRating, plain.skills]);
    }
    assert.equal(companionBoost(99, content), 1);
    // Without its character's levels (a candidate's card), at the levels it
    // has, with their boost.
    assert.deepEqual(companionCombatant(companion, {}, content), companionCombatant(companion, { level: 240, classLevel: 240 }, content));
  });

  test('in an exploration they fight with the boost of the character\'s class level', () => {
    const fought = (classLevel, data = content) =>
      simulateHunt(
        { character: newCharacter('warrior', { level: 120, classLevel }), equipped: [], hp: null, name: 'Wędrowiec', areaId: 'mossy-boulders', minutes: 60, seed: 'towarzysze', companions: [companion] },
        data,
      );
    for (const classLevel of [99, 150, 249, 250, 300]) {
      const mate = fought(classLevel).fights[0].allies.find((unit) => unit.companion);
      assert.equal(mate.maxHp, companionCombatant(companion, { level: 120, classLevel }, content).maxHp, `class ${classLevel}`);
    }
    // Below the curve the exploration goes as before.
    assert.deepEqual(fought(99), fought(99, flat));
  });

  test('in the Labirynt they fight with it too, its HP shares kept', () => {
    const state = newLabyrinth({ day: '2026-11-19', charLevel: 230, companions: [companion], seed: 'l' });
    const team = (classLevel) =>
      labyrinthFighters({ ...state, hp: { ...state.hp, [state.team[0]]: 0.5 } }, { character: newCharacter('mage', { level: 230, classLevel }), equipped: [], name: 'Magini', companions: [companion] }, content);
    for (const classLevel of [249, 250]) {
      const mate = team(classLevel).find((fighter) => fighter.key !== 'me').unit;
      const full = companionCombatant(companion, { level: 230, classLevel }, content).maxHp;
      assert.equal(mate.maxHp, full, `class ${classLevel}`);
      assert.equal(mate.hp, Math.round(full * 0.5));
    }
  });

  test('in the Wieża Drużyn and the Portale by their own character\'s class level, not a partner\'s', () => {
    const tower = (climber, partner) =>
      towerFight(
        {
          character: newCharacter('warrior', { level: 230, classLevel: climber }),
          equipped: [],
          name: 'Wspinacz',
          floor: 3,
          seed: 'moc',
          partners: [{ character: newCharacter('cleric', { level: 230, classLevel: partner }), equipped: [], name: 'Druh' }],
          companions: [companion],
        },
        content,
      ).fights[0].allies.find((unit) => unit.companion).maxHp;
    assert.equal(tower(250, 240), companionCombatant(companion, { level: 230, classLevel: 250 }, content).maxHp);
    assert.equal(tower(240, 250), companionCombatant(companion, { level: 230, classLevel: 240 }, content).maxHp);
    const portal = portalFight({ character: newCharacter('warrior', { level: 120, classLevel: 249 }), equipped: [], name: 'Wędrowiec', portalId: 'gold', stage: 40, seed: 'p', companions: [companion] }, content);
    assert.equal(portal.fights[0].allies.find((unit) => unit.companion).maxHp, companionCombatant(companion, { level: 120, classLevel: 249 }, content).maxHp);
  });

  test('a Drużyna\'s trip has no companions: its players fight as before, whatever the companions\' curve', () => {
    const player = (classId, id, classLevel) => ({ id, name: id, character: newCharacter(classId, { level: 245, classLevel }), equipped: [], hp: null, windows: {}, trophies: {} });
    const trip = (data) => {
      const roster = [player('warrior', 'lead', 260), player('cleric', 'p1', 255), player('mage', 'p2', 252)];
      return simulateHunt({ character: roster[0].character, equipped: [], hp: null, name: 'lead', areaId: 'mossy-boulders', minutes: 60, seed: 'druzyna', lootSeed: 'lupy', roster, self: 'lead' }, data);
    };
    assert.deepEqual(trip({ ...content, balance: { ...content.balance, companions: { ...content.balance.companions, classLevelCurve: [[1, 5]] } } }), trip(content));
    assert.ok(trip(content).fights[0].allies.every((unit) => !unit.companion));
  });
});

describe('the companion\'s card shows the HP it fights with', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });
  let cookie;
  const companion = hired('w1:0', 'archer', 245);

  beforeEach(async () => {
    ({ cookie } = await signUp('kwatermistrzyni'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kwatermistrzyni', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 250, settlement = ?').bind(JSON.stringify({ companions: [companion] })).run();
  });

  test('in the Kwatery, by the character\'s class level', async () => {
    const shown = {};
    for (const classLevel of [99, 100, 249, 250]) {
      await (await db()).prepare('UPDATE characters SET class_level = ?').bind(classLevel).run();
      const answer = await call('GET', '/api/settlement', { cookie });
      assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
      const [card] = answer.data.settlement.companions.hired;
      const unit = companionCombatant(companion, { level: 250, classLevel }, content);
      assert.deepEqual([card.maxHp, card.armor], [unit.maxHp, Math.round(unit.armor)], `class ${classLevel}`);
      shown[classLevel] = [card.maxHp, companionCombatant(companion, { level: 250, classLevel }, flat).maxHp];
    }
    for (const classLevel of [99, 100, 249, 250]) assert.ok(Math.abs(shown[classLevel][0] - shown[classLevel][1] * companionBoost(classLevel, content)) <= 1.5, `class ${classLevel}: ${shown[classLevel]}`);
  });
});
