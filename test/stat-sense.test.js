// The sense of the statistics, the rules that hold whatever the numbers of
// the balance are (DECISIONS.md, „Statystyki i balans raz a porządnie”; the
// author, 23.12.2026: „Mi chodzi przede wszystkim o to, by wszystko miało
// sens, a nie, że później jakieś leczenie 150% HP albo bezużyteczne
// statystyki, które nic nie zmieniają albo poboczne statystyki dające więcej
// niż główne”): for every class and every line of evolution, from the first
// levels to the last.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  STAT_EFFECTS,
  autoDistribute,
  combatValues,
  computeStats,
  critChance,
  earnedPoints,
  exactPower,
  formHpOf,
  gearKey,
  kValue,
  levelHp,
  ownStatsOf,
  playerCombatant,
  pointSources,
  pointSpreadOf,
  statAsOf,
  statDamageOf,
  statDamagePerPoint,
  statDamageShare,
  statGivesOf,
  statSentence,
  statShares,
  weaponShareOf,
  weaponStatsOf,
} from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const { balance } = content;
const ids = content.statIds;
const EARLY = [2, 5, 10, 20, 30];
const LATE = [50, 90, 130, 200, 300, 400];
// Each class by each of its three lines, as the simulations' player; before
// the first evolution its first line stands for the class.
const players = (level) =>
  content.classes.flatMap((cls) =>
    content.skills
      .filter((skill) => skill.classId === cls.id && !skill.evolution)
      .slice(0, level < 45 ? 1 : 3)
      .map((skill, index) => ({ ...playerOf('realistic', cls.id, level, content, 0, index === 0 ? null : skill.id), name: 'x' })),
  );
const plus = (player, stat, points) => ({ ...player, character: { ...player.character, points: { ...player.character.points, [stat]: (player.character.points[stat] ?? 0) + points } } });
const values = (player) => combatValues(player.character, player.equipped, content);
const nameOf = ({ character }) => `${character.evolution ?? character.classId} ${character.level}`;
const asOf = (character) => statAsOf(gearKey(character.classId, character.evolution, content), content);
const mainOf = (player) => playerCombatant(player, content).weapon.scaling;
// The points of a few levels: of five, at the start of the game of fewer.
const few = (level) => balance.statRule.pointsPerLevel * Math.min(5, Math.ceil(level / 5));
// How much stronger in a fight: the blows and what it stands, together.
const strength = (player) => Math.log(exactPower(values(player), content));

describe('where the points come from', () => {
  test('a character level gives everybody 14 to give out, a class level none', () => {
    for (const { character } of players(130)) {
      const one = { ...character, bonusPoints: 3 };
      assert.deepEqual(pointSources(one, content), { character: 14 * 129, class: 0, bonus: 3, total: 14 * 129 + 3 });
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
});

describe('every statistic does something for every class', () => {
  test('the table names all the eight, each with its own effect, for every class and form', () => {
    for (const one of [...content.classes.map((cls) => ({ classId: cls.id })), ...content.evolutions.map((form) => ({ classId: form.classId, evolution: form.id }))]) {
      const gives = statGivesOf(one, content);
      const as = asOf(one);
      const hits = weaponStatsOf(gearKey(one.classId, one.evolution, content), content);
      for (const stat of ids) {
        if (as[stat]) {
          assert.equal(gives[stat], undefined, `${one.evolution} ${stat} counts as ${as[stat]}`);
          continue;
        }
        const effects = Object.entries(gives[stat] ?? {}).filter(([, value]) => value > 0);
        assert.ok(effects.length > 0 || hits.includes(stat), `${one.evolution ?? one.classId}: ${stat} gives nothing`);
        for (const [effect] of effects) assert.ok(STAT_EFFECTS.includes(effect), effect);
      }
    }
  });

  test('the points of a level are felt in every one of them, in a number the page shows, and take nothing away', () => {
    const better = ['damage', 'plain', 'skillPower', 'wisdomForce', 'reduction', 'magicResist', 'dodge', 'crit', 'critPower', 'effectResist', 'speed', 'maxHp', 'mana', 'potions', 'recovery'];
    for (const level of [...EARLY, ...LATE]) {
      for (const player of players(level)) {
        const now = values(player);
        const as = asOf(player.character);
        for (const stat of ids) {
          const then = values(plus(player, stat, few(level)));
          for (const key of better) assert.ok(then[key] >= now[key] - 1e-9, `${nameOf(player)} ${stat}: ${key} falls`);
          if (as[stat]) continue;
          // The Pancerz and the Odporność by how much less of a blow lands.
          const more = (key) => (key === 'maxHp' || key === 'mana' ? then[key] / now[key] - 1 : key === 'reduction' || key === 'magicResist' ? 1 - (1 - then[key]) / (1 - now[key]) : then[key] - now[key]);
          const most = Math.max(...better.map(more));
          assert.ok(most > 0.001, `${nameOf(player)} ${stat}: not felt (${most.toFixed(5)})`);
        }
      }
    }
  });

  test('the page says what each gives, in one sentence and in numbers', () => {
    for (const level of [20, 130, 300]) {
      for (const { character, equipped } of players(level)) {
        const full = { ...character, points: Object.fromEntries(ids.map((stat) => [stat, (character.points[stat] ?? 0) + 200])) };
        const shares = statShares(full, equipped, content);
        for (const stat of ids) {
          assert.ok(statSentence(stat, character, content)?.length > 10, stat);
          if (!asOf(character)[stat]) assert.ok(Object.values(shares[stat]).some((value) => value > 0), `${character.evolution} ${stat}`);
        }
      }
    }
  });
});

describe("the class's own statistics give the most", () => {
  // What a few levels' points in a stat add.
  const worth = (player) => {
    const base = strength(player);
    const points = few(player.character.level);
    const as = asOf(player.character);
    return Object.fromEntries(ids.filter((stat) => !as[stat]).map((stat) => [stat, strength(plus(player, stat, points)) - base]));
  };

  test('no other gives more than the main one, and from the twenty-fifth level on not much over half of it', () => {
    for (const level of [...EARLY, ...LATE]) {
      for (const player of players(level)) {
        const own = ownStatsOf(player.character, content);
        const gain = worth(player);
        const main = gain[mainOf(player)];
        for (const stat of Object.keys(gain).filter((one) => !own.includes(one))) {
          assert.ok(gain[stat] <= (level < 25 ? 1 : 0.7) * main, `${nameOf(player)}: ${stat} gives ${(100 * gain[stat]).toFixed(1)}%, ${mainOf(player)} ${(100 * main).toFixed(1)}%`);
          assert.ok(gain[stat] >= 0, `${nameOf(player)}: ${stat}`);
        }
      }
    }
  });

  test('the second statistic of the class and Witalność are worth the points too', () => {
    for (const level of LATE) {
      for (const player of players(level)) {
        const gain = worth(player);
        const main = gain[mainOf(player)];
        for (const stat of Object.keys(pointSpreadOf(player.character, content))) {
          // A Kleryk's Mądrość heals above all, which the strength of the
          // blows and the HP does not count.
          assert.ok(gain[stat] >= 0.4 * main, `${nameOf(player)}: ${stat} gives ${(100 * gain[stat]).toFixed(1)}%, ${mainOf(player)} ${(100 * main).toFixed(1)}%`);
        }
      }
    }
  });

  test('„Rozdaj według klasy” is a good advice at every level: nothing much better is to be had', () => {
    for (const [level, most] of [[10, 0.12], [30, 0.1], [50, 0.07], [130, 0.07], [300, 0.07]]) {
      for (const player of players(level)) {
        const { character } = player;
        const sum = earnedPoints(character, content);
        const as = asOf(character);
        const spread = (parts) => ({ ...player, character: { ...character, points: Object.fromEntries(ids.map((stat) => [stat, Math.round((sum * (parts[stat] ?? 0)) / 10)])) } });
        let best = Object.fromEntries(ids.map((stat) => [stat, pointSpreadOf(character, content)[stat] ?? 0]));
        const advised = strength(spread(best));
        let top = advised;
        for (let better = true; better; ) {
          better = false;
          for (const from of ids) {
            for (const to of ids) {
              if (from === to || as[to] || best[from] === 0) continue;
              const next = { ...best, [from]: best[from] - 1, [to]: best[to] + 1 };
              const gain = strength(spread(next));
              if (gain > top + 1e-6) [best, top, better] = [next, gain, true];
            }
          }
        }
        assert.ok(top - advised <= most, `${nameOf(player)}: ${(100 * (top - advised)).toFixed(1)}% more with ${JSON.stringify(best)}`);
      }
    }
  });

  test('it gives four of ten points to the main statistic, four to Witalność and two to the second one of the class', () => {
    for (const one of [...content.classes.map((cls) => ({ classId: cls.id })), ...content.evolutions.map((form) => ({ classId: form.classId, evolution: form.id }))]) {
      const parts = pointSpreadOf(one, content);
      const hits = weaponStatsOf(gearKey(one.classId, one.evolution, content), content);
      assert.deepEqual(Object.values(parts).sort((a, b) => b - a), [4, 4, 2], `${one.evolution ?? one.classId}`);
      assert.equal(parts.vitality, 4);
      assert.ok(hits.some((stat) => parts[stat] === 4), `${one.evolution ?? one.classId}`);
      const growth = Object.keys((one.evolution ? content.evolutionsById[one.evolution] : content.classesById[one.classId]).growth);
      for (const stat of growth) assert.ok(parts[stat] > 0, `${one.evolution ?? one.classId} grows ${stat}`);
      const points = autoDistribute({ ...one, level: 101, classLevel: 100, points: {} }, content);
      assert.equal(Object.values(points).reduce((sum, value) => sum + value, 0), 1400);
    }
  });
});

describe('the classes keep their characters', () => {
  test('the Wojownik has the most HP and the Mag the least from a point, a Wojownik the most Pancerz', () => {
    const per = (classId, stat, effect) => content.classesById[classId].statGives[stat][effect] ?? 0;
    for (const { id } of content.classes) {
      if (id !== 'warrior') {
        assert.ok(per('warrior', 'vitality', 'hp') > per(id, 'vitality', 'hp'), id);
        assert.ok(per('warrior', 'endurance', 'armor') > per(id, 'endurance', 'armor'), id);
      }
      if (id !== 'mage') assert.ok(per('mage', 'vitality', 'hp') < per(id, 'vitality', 'hp'), id);
      if (!['archer', 'shadow'].includes(id)) {
        for (const agile of ['archer', 'shadow']) {
          for (const effect of ['speed', 'dodge']) assert.ok(per(agile, 'dexterity', effect) > per(id, 'dexterity', effect), `${agile} ${id} ${effect}`);
          assert.ok(per(agile, 'perception', 'crit') > per(id, 'perception', 'crit'), `${agile} ${id}`);
        }
      }
      if (id !== 'cleric') for (const effect of ['heals', 'recovery']) assert.ok(per('cleric', 'wisdom', effect) > per(id, 'wisdom', effect), `${id} ${effect}`);
      if (id !== 'mage') assert.ok(per('mage', 'wisdom', 'blows') > per(id, 'wisdom', 'blows'), id);
    }
  });

  test('at the same level a Wojownik has more HP than any other class, and more Pancerz', () => {
    for (const level of [...EARLY, ...LATE]) {
      const seen = Object.fromEntries(content.classes.map(({ id }) => [id, { hp: 0, armor: 0 }]));
      for (const player of players(level)) {
        const { maxHp, armor } = playerCombatant(player, content);
        const one = seen[player.character.classId];
        one.hp += maxHp;
        one.armor += armor;
      }
      for (const id of Object.keys(seen)) {
        if (id === 'warrior') continue;
        assert.ok(seen.warrior.hp > seen[id].hp, `${level}: ${id} has ${Math.round(seen[id].hp)} HP, the Wojownik ${Math.round(seen.warrior.hp)}`);
        assert.ok(seen.warrior.armor > seen[id].armor, `${level}: ${id} Pancerz`);
      }
    }
  });
});

describe('nothing goes over the whole and nothing falls', () => {
  // A character with every point in one stat and as much again from the
  // gear: more than anybody has.
  const extreme = (player, stat) => {
    const sum = earnedPoints(player.character, content);
    return { ...player, character: { ...player.character, points: { [stat]: 4 * sum } } };
  };

  test('no chance, no reduction and no HP back over 100%, whatever is put in', () => {
    for (const level of [5, 30, 130, 400]) {
      for (const player of players(level)) {
        for (const stat of ids) {
          const unit = playerCombatant(extreme(player, stat), content);
          const now = values(extreme(player, stat));
          for (const key of ['reduction', 'magicResist', 'dodge', 'crit', 'effectResist', 'recovery']) assert.ok(now[key] >= 0 && now[key] < 1, `${nameOf(player)} ${stat}: ${key} ${now[key]}`);
          assert.ok(critChance(unit, level, balance) < 1);
        }
      }
    }
  });

  // The author, 23.12.2026: „nawet leczenie powyżej 50% wydaje się
  // absurdalne. A wystarczy tak naprawdę zrobić częstsze a mniejsze leczenie
  // i tyle”.
  test('a heal gives back about a third of the HP at most, a shield of a skill used again and again no more, and nobody rises with over half of them', () => {
    const once = ['heal', 'partyHeal', 'partyShield', 'afterHeal', 'hot', 'killHeal'];
    for (const level of [...EARLY, ...LATE]) {
      for (const player of players(level)) {
        const most = (one, limit, who) => {
          for (const { id, params } of playerCombatant(one, content).skills) {
            for (const key of once) if (typeof params?.[key] === 'number') assert.ok(params[key] <= limit, `${nameOf(player)}${who} ${id}: ${key} ${params[key].toFixed(2)}`);
          }
        };
        most(player, 0.35, '');
        // Under a half with every point in Mądrość too.
        most({ ...player, character: { ...player.character, points: { wisdom: earnedPoints(player.character, content) } } }, 0.45, ', all in Mądrość,');
      }
    }
    for (const skill of [...content.skills, ...content.evolutionSkills]) {
      for (const key of ['miracle', ...(skill.kind === 'miracle' ? ['hp'] : [])]) {
        const value = skill.params?.[key];
        if (value !== undefined) assert.ok(Math.max(...[value].flat()) <= 0.5, `${skill.id}: ${key}`);
      }
    }
    for (const { id, trait } of content.evolutions) for (const key of ['revive', 'undyingHeal', 'overheal', 'heal', 'killHeal']) assert.ok((trait.params?.[key] ?? 0) <= 0.5, `${id}: ${key}`);
  });

  test('a mana shield never holds more than the character has HP', () => {
    for (const level of LATE) {
      for (const player of players(level)) {
        const now = values(player);
        assert.ok(now.shield <= now.maxHp, `${nameOf(player)}: a shield of ${Math.round(now.shield)} over ${Math.round(now.maxHp)} HP`);
      }
    }
  });

  test('a point of the main statistic is never worth less damage at a higher level, nor after an evolution', () => {
    const point = (one, level) => statDamageShare(level, balance) * statDamagePerPoint(level, content.classesById[one.classId].statDamage) * statDamageOf(gearKey(one.classId, one.evolution, content), content) * weaponShareOf(one.evolution, content);
    for (const { id } of content.classes) {
      // (The curve is drawn straight between its levels, so a point may lose
      // a few thousandths of its worth on the way, which no page shows.)
      let most = 0;
      for (let level = 1; level <= 500; level += 1) {
        const now = point({ classId: id }, level);
        assert.ok(now >= most * 0.995, `${id} ${level}`);
        most = Math.max(most, now);
      }
    }
    // The forms with summons strike more weakly themselves: their strength
    // comes from what they call (the author, 1386 B and 1392, 2.12.2026).
    const calls = (form) => form.skills.some((id) => content.skillsById[id].kind === 'summon');
    for (const form of content.evolutions.filter((one) => !calls(one))) {
      const before = { classId: form.classId, evolution: form.from ?? null };
      for (const level of LATE) assert.ok(point({ classId: form.classId, evolution: form.id }, level) >= point(before, level) - 1e-9, `${form.id} after ${form.from ?? form.classId}`);
    }
  });

  test('no evolution takes HP or any effect of a point away', () => {
    for (const form of content.evolutions) {
      const [was, is] = [form.from ?? null, form.id].map((evolution) => ({ classId: form.classId, evolution }));
      assert.ok(formHpOf(is, content) >= formHpOf(was, content), `${form.id} HP`);
      const [before, after] = [statGivesOf(was, content), statGivesOf(is, content)];
      const as = asOf(is);
      for (const [stat, effects] of Object.entries(before)) {
        const at = after[as[stat] ?? stat];
        // The stat that takes another's place gives what that one did.
        if (Object.values(as).includes(stat) && !Object.values(asOf(was)).includes(stat)) continue;
        for (const [effect, value] of Object.entries(effects)) assert.ok((at?.[effect] ?? 0) >= value, `${form.id} ${stat} ${effect}`);
      }
    }
  });

  test('the HP of the level alone are the same for every class and grow with every level', () => {
    for (let level = 2; level <= 500; level += 1) assert.ok(levelHp(level, balance) > levelHp(level - 1, balance), `${level}`);
    for (const level of [10, 60, 300]) {
      const bare = content.classes.map((cls) => {
        const character = { classId: cls.id, level, classLevel: 1, points: {}, professions: {}, skills: {}, appearance: 'mira', position: cls.position };
        const { totals } = computeStats(character, [], content);
        return playerCombatant({ character, equipped: [], name: 'x' }, content).maxHp - cls.perClassLevel.hp - cls.statGives.vitality.hp * totals.vitality;
      });
      assert.ok(Math.max(...bare) - Math.min(...bare) <= 1, `${level}: ${bare}`);
    }
  });

  test("the critical chance of a character goes by its own curve past the creatures' cap, a creature's by the cap", () => {
    const { cap, slow } = balance.combat.critCurve;
    const k = kValue(100, balance);
    assert.equal(critChance({ critRating: k, critCurve: { cap, slow } }, 100, balance), cap / (1 + slow));
    assert.equal(critChance({ critRating: k }, 100, balance), balance.combat.critCap / 2);
  });

  test('the effects that go by the points against K of the level are worth as much at every level', () => {
    const cleric = content.classesById.cleric;
    for (const level of [10, 100, 400]) {
      const character = { classId: 'cleric', level, classLevel: 1, points: { wisdom: kValue(level, balance) }, professions: {}, skills: {}, appearance: 'mira', position: cleric.position };
      const { totals } = computeStats(character, [], content);
      const { wisdomForce } = playerCombatant({ character, equipped: [], name: 'x' }, content);
      assert.ok(Math.abs(wisdomForce - (cleric.statGives.wisdom.heals * totals.wisdom) / kValue(level, balance)) < 1e-9);
      assert.ok(wisdomForce > 1.1 && wisdomForce < 1.4, `${level}: ${wisdomForce}`);
    }
  });
});
