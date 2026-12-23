// What the statistics give and who gives them (balance.statRule; the author,
// 22.12.2026: „weź to wszystko ustaw dobrze, bo klasy dostają bazowe
// statystyki, które im nic nie dają”; 3335 A, 3336, 3337): the class's own
// stats act in full, any other for a tenth, every point adds and none takes
// away, and the start of the game stays as it was.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { autoDistribute, classSpans, combatValues, computeStats, critChance, earnedPoints, gearKey, levelHp, ownStatsOf, playerCombatant, pointSources, statAsOf, statForce, statRule } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const LEVELS = [50, 100, 200, 300, 400];
const { balance } = content;
const ids = content.statIds;
// Each class by each of its paths, at a level, as the simulations' player.
const players = (level) =>
  content.classes.flatMap((cls) =>
    content.skills
      .filter((skill) => skill.classId === cls.id && !skill.evolution)
      .map((skill, index) => ({ ...playerOf('realistic', cls.id, level, content, 0, index === 0 ? null : skill.id), name: 'x' })),
  );
const plus = (player, stat, points) => ({ ...player, character: { ...player.character, points: { ...player.character.points, [stat]: (player.character.points[stat] ?? 0) + points } } });
// The stats its form counts as another.
const asOf = (character) => statAsOf(gearKey(character.classId, character.evolution, content), content);
const values = (player) => combatValues(player.character, player.equipped, content);

describe('the points', () => {
  test('a character level gives everybody 14 to give out, a class level none', () => {
    for (const player of players(120)) {
      const character = { ...player.character, bonusPoints: 3 };
      assert.deepEqual(pointSources(character, content), { character: 14 * 119, class: 0, bonus: 3, total: 14 * 119 + 3 });
      assert.equal(earnedPoints(character, content), 14 * 119 + 3);
    }
  });

  test('a class level gives two stats of the class, as many points to each class, more with each evolution', () => {
    const sums = [4, 5, 6, 7, 8, 9];
    const stage = (form) => (form.from ? 1 + stage(content.evolutionsById[form.from]) : 1);
    for (const one of [...content.classes, ...content.evolutions]) {
      const growth = Object.values(one.growth);
      assert.equal(growth.length, 2, one.id);
      assert.equal(growth.reduce((sum, value) => sum + value, 0), sums[one.classId ? stage(one) : 0], one.id);
    }
  });

  test('the spread of every form takes the stats its levels give, so none of them goes to waste', () => {
    for (const level of LEVELS) {
      for (const { character } of players(level)) {
        const own = ownStatsOf(character, content);
        const { owner } = classSpans(character, content).at(-1);
        const as = asOf(character);
        for (const stat of Object.keys(owner.growth)) assert.ok(own.includes(as[stat] ?? stat), `${owner.id} ${stat}`);
      }
    }
  });
});

describe('what a point gives', () => {
  test('nothing of the rule up to its first level, all of it at its last', () => {
    const { fromLevel, fullLevel, others, hp } = balance.statRule;
    const start = statRule(fromLevel, balance);
    assert.equal(start.share, 0);
    assert.equal(start.others, 1);
    assert.equal(start.hp.vitality, balance.statRule.hp.vitality);
    assert.equal(start.hp.endurance, 0);
    assert.deepEqual(start.armor, { endurance: balance.combat.armorPerEndurance, will: 0 });
    assert.deepEqual(start.magicResist, { will: balance.combat.magicResistPerStat.will, endurance: 0 });
    assert.equal(levelHp(fromLevel, content.classes[0], balance), 0);
    assert.equal(statForce(1000, fromLevel, balance), 0);
    const full = statRule(fullLevel, balance);
    assert.equal(full.share, 1);
    assert.equal(full.others, others);
    assert.equal(full.hp.vitality, hp.vitality);
    assert.deepEqual(statRule(400, balance), full);
  });

  test("a stat of the class acts in full, any other for a tenth, and the stats screen's totals stay whole", () => {
    for (const level of LEVELS) {
      for (const player of players(level)) {
        const { totals, acting } = computeStats(player.character, player.equipped, content);
        const own = ownStatsOf(player.character, content);
        for (const stat of ids) assert.equal(acting[stat], own.includes(stat) ? totals[stat] : totals[stat] * statRule(level, balance).others, `${level} ${player.character.evolution} ${stat}`);
      }
    }
  });

  test('every point adds: more of a stat never lowers a number of the fight, at any level', () => {
    const worse = ['damage', 'speed', 'maxHp', 'mana', 'reduction', 'magicResist', 'crit', 'critPower', 'dodge', 'effectResist'];
    for (const level of [10, 26, 40, ...LEVELS]) {
      for (const player of players(level)) {
        const before = values(player);
        for (const stat of ids) {
          const after = values(plus(player, stat, 200));
          for (const key of worse) assert.ok(after[key] >= before[key] - 1e-9, `${level} ${player.character.evolution ?? player.character.classId} ${stat} ${key}`);
        }
      }
    }
  });

  test('Mądrość strengthens blows, heals and shields alike, Percepcja the critical blows, each point as the one before', () => {
    const cleric = players(300).find(({ character }) => character.classId === 'cleric' && character.evolution === 'archangel');
    const unit = (points) => playerCombatant(plus(cleric, 'wisdom', points), content);
    const [none, one, two] = [unit(0), unit(500), unit(1000)];
    const params = (fighter, id) => fighter.skills.find((skill) => skill.id === id).params;
    const shield = (fighter) => params(fighter, 'wings-of-light').partyShield;
    assert.ok(Math.abs(two.damageScale - one.damageScale - (one.damageScale - none.damageScale)) < 1e-9);
    assert.ok(Math.abs(shield(one) / shield(none) - one.damageScale / none.damageScale) < 1e-9);
    // A heal with Mądrość in it already („oraz 1 HP za każde 8 Mądrości”)
    // goes by its own number, and never heals more than the full HP.
    assert.equal(params(two, 'divine-healing').heal, params(none, 'divine-healing').heal);
    for (const skill of content.skills) if (skill.params?.wisdomPerHp !== undefined) assert.ok([skill.params.heal].flat().every((share) => share <= 1), skill.id);
    const archer = players(300).find(({ character }) => character.classId === 'archer');
    const power = (points) => playerCombatant(plus(archer, 'perception', points), content).critPower;
    assert.ok(power(500) > power(0));
    assert.ok(Math.abs(power(1000) - 2 * power(500) + power(0)) < 1e-9);
  });

  test("the critical chance of a character goes by its own curve past the creatures' cap, a creature's by the cap", () => {
    const { cap, slow } = balance.combat.critCurve;
    const k = balance.combat.kBase + balance.combat.kPerLevel * 100;
    assert.equal(critChance({ critRating: k, critCurve: { cap, slow } }, 100, balance), cap / (1 + slow));
    assert.equal(critChance({ critRating: k }, 100, balance), balance.combat.critCap / 2);
  });
});

// The author's measure, in a number a test can hold: how much stronger a
// character gets (its blows and what it stands, together) from three average
// affixes of a stat. The duels say it better (DECISIONS.md), this keeps it.
describe('no stat is worth nothing to its class, none is the one answer', () => {
  const strength = (player) => {
    const now = values(player);
    const attack = now.damage * now.speed * (1 + now.crit * now.critPower);
    const taken = 0.5 * (1 - now.reduction) * (1 - now.dodge) + 0.5 * (1 - now.magicResist);
    return Math.log(attack) / 2 + Math.log(now.maxHp / taken) / 2;
  };
  for (const level of LEVELS) {
    test(`level ${level}`, () => {
      const points = Math.round(2.2 * level);
      for (const player of players(level)) {
        const own = ownStatsOf(player.character, content);
        const as = asOf(player.character);
        const base = strength(player);
        const worth = Object.fromEntries(ids.filter((stat) => !as[stat]).map((stat) => [stat, strength(plus(player, stat, points)) - base]));
        const who = `${level} ${player.character.evolution} ${JSON.stringify(Object.fromEntries(Object.entries(worth).map(([stat, value]) => [stat, +(100 * value).toFixed(1)])))}`;
        const mine = own.map((stat) => worth[stat]).sort((a, b) => b - a);
        const others = ids.filter((stat) => !own.includes(stat) && !as[stat]).map((stat) => worth[stat]);
        assert.ok(mine[0] <= 2.2 * mine[1], `one answer: ${who}`);
        assert.ok(mine.at(-1) >= mine[0] / 4, `a stat of the class not felt: ${who}`);
        // A Mag's Zręczność alone goes a little over a third from the 200th
        // level (0.34–0.40), since the forms' balance of 22.12.2026.
        const share = (stat) => (stat === 'dexterity' && player.character.classId === 'mage' && level >= 200 ? 0.41 : 1 / 3);
        assert.ok(ids.filter((stat) => !own.includes(stat) && !as[stat]).every((stat) => worth[stat] <= mine[0] * share(stat)), `a stat outside the class too strong: ${who}`);
        assert.ok(Math.max(...others) < mine.at(-1), `a stat outside the class over the class's own: ${who}`);
      }
    });
  }
});

test('the suggested spread gives everything out', () => {
  for (const { character } of players(300)) {
    const points = autoDistribute({ ...character, points: {} }, content);
    assert.equal(Object.values(points).reduce((sum, value) => sum + value, 0), earnedPoints(character, content));
  }
});
