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
  buildContent,
  combatValues,
  computeStats,
  critChance,
  earnedPoints,
  exactPower,
  formHpOf,
  gearKey,
  hpGrowth,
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
import { bestPlayerOf, playerOf } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';
import { GROWN, partsOf, usualCharacters } from '../tools/usual-characters.mjs';

const { balance } = content;
const ids = content.statIds;
const EARLY = [2, 5, 10, 20, 30];
const LATE = [50, 90, 130, 200, 300, 400, 450, 500];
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
// How much stronger in a fight: the blows and what it stands, together,
// without the potions, which Mądrość strengthens alike for every class and
// no more past its limit (balance.potionWisdom).
const strength = (player) => Math.log(exactPower({ ...values(player), potions: 0 }, content));
// The summoners whose second statistic strengthens their summons (summonForceOf,
// 26.12.2026): the Arkanista's line by its mana, the Łowca's and the
// Nekromanta's by Percepcja. An Arkanista's mana is its Tarcza many too, so
// it gains up to 10% by more Mądrość than the game advises; in duels, against
// all the lines of its stage, an Arcydruid's best spread is 3% better than
// the advice (18% before the rule) and an Ojciec Puszczy's 11% (9%)
// (DECISIONS.md, „Druga statystyka wzmacnia przywołańców”).
const callsBySecond = (character, data = content) => {
  const form = data.evolutionsById[character.evolution];
  return Boolean(form) && (form.trait.params?.summonMana > 0 || statGivesOf(character, data).perception?.summons > 0);
};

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
          // Since 26.12.2026 the page shows hundredths of a percent (stats.js).
          const most = Math.max(...better.map(more));
          assert.ok(most > 0.0009, `${nameOf(player)} ${stat}: not felt (${most.toFixed(5)})`);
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
          // (Wola gives every class 2 Odporność na magię a point: the author's
          // choice, 1640 D. For a Łucznik that is a little more.)
          assert.ok(gain[stat] <= (level < 25 ? 1 : stat === 'will' ? 0.8 : 0.7) * main, `${nameOf(player)}: ${stat} gives ${(100 * gain[stat]).toFixed(1)}%, ${mainOf(player)} ${(100 * main).toFixed(1)}%`);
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
          // blows and the HP does not count. (Two fifths of the main one at
          // least; past the 250th level, where these players have less of the
          // main one than the game's, a fifth, since it is to give the most:
          // the author, 1.01.2027.)
          assert.ok(gain[stat] >= (level < 250 ? 0.38 : 0.2) * main, `${nameOf(player)}: ${stat} gives ${(100 * gain[stat]).toFixed(1)}%, ${mainOf(player)} ${(100 * main).toFixed(1)}%`);
        }
      }
    }
  });

  // Since 1.01.2027 the main statistic gives the most of all, so whoever puts
  // in it what the advice leaves for Witalność strikes harder still: the
  // advice may lose a little more to that than it did.
  test('„Rozdaj według klasy” is a good advice at every level: nothing much better is to be had', () => {
    for (const [level, most] of [[10, 0.12], [30, 0.1], [50, 0.07], [130, 0.075], [300, 0.12]]) {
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
        assert.ok(top - advised <= (callsBySecond(character) ? 0.1 : most), `${nameOf(player)}: ${(100 * (top - advised)).toFixed(1)}% more with ${JSON.stringify(best)}`);
      }
    }
  });

  // Until 1.01.2027 four, four and two for everybody (the author then: „jak
  // ktoś jest dpsem to powinien sie skupiac na obrazeniach”).
  // The Strażnik's line wins as many duels with either, and the Uzdrowiciel's
  // and the Kapłan's, who heal by their own HP, one or two in a hundred more
  // with the old one.
  // (In two steps, for at the first evolution the HP of who has the points
  // dealt by the game would fall: 4 : 4 : 2 to 6 : 2 : 2 took up to 6% of it.)
  test('it gives four of ten points to the main statistic, four to Witalność and two to the second one; to the forms that live by damage five, three and two, and six, two and two from the second evolution on', () => {
    const firstOf = (form) => (form.from ? firstOf(content.evolutionsById[form.from]) : form.id);
    const partsFor = ({ evolution }) => {
      const form = evolution ? content.evolutionsById[evolution] : null;
      return !form || ['guardian', 'healer', 'priest'].includes(firstOf(form)) ? [4, 4, 2] : form.from ? [6, 2, 2] : [5, 3, 2];
    };
    for (const one of [...content.classes.map((cls) => ({ classId: cls.id })), ...content.evolutions.map((form) => ({ classId: form.classId, evolution: form.id }))]) {
      const parts = pointSpreadOf(one, content);
      const hits = weaponStatsOf(gearKey(one.classId, one.evolution, content), content);
      const [main, vitality, second] = partsFor(one);
      assert.deepEqual(Object.values(parts).sort((a, b) => b - a), [main, vitality, second], `${one.evolution ?? one.classId}`);
      assert.equal(parts.vitality, vitality);
      assert.ok(hits.some((stat) => parts[stat] === main), `${one.evolution ?? one.classId}`);
      const growth = Object.keys((one.evolution ? content.evolutionsById[one.evolution] : content.classesById[one.classId]).growth);
      for (const stat of growth) assert.ok(parts[stat] > 0, `${one.evolution ?? one.classId} grows ${stat}`);
      const points = autoDistribute({ ...one, level: 101, classLevel: 100, points: {} }, content);
      assert.equal(Object.values(points).reduce((sum, value) => sum + value, 0), 1400);
    }
  });
});

// What a point gives, on the characters of the game as they usually are
// (tools/usual-characters.mjs), from the first levels on, with their
// blows counted fine, so that no rounding hides it. Their gear and
// professions give them more of some statistics than the simulations'
// players have, and a point of a statistic one has much of gives less.
describe('on the characters as they are, a point gives what the game says', () => {
  const FINE = 1000;
  const raw = loadData();
  for (const cls of raw.classes) cls.statDamage = cls.statDamage.map(([level, points]) => [level, points * FINE]);
  const fine = buildContent(raw);
  // What a tenth of all its points more in each statistic adds, from the
  // spread the game advises; the best spread in tenths over the main one,
  // Witalność and the second; and the advice against it.
  const judge = (one) => {
    const { advice, main, second, as } = partsOf(one.character, fine);
    const spread = (parts) => combatValues({ ...one.character, points: Object.fromEntries(ids.map((stat) => [stat, (one.sum * (parts[stat] ?? 0)) / 10])) }, one.equipped, fine);
    const force = (parts) => Math.log(exactPower({ ...spread(parts), potions: 0 }, fine));
    const more = (stat) => ({ ...advice, [stat]: (advice[stat] ?? 0) + 0.5 });
    const advised = force(advice);
    const gain = Object.fromEntries(ids.filter((stat) => !as[stat]).map((stat) => [stat, 2 * (force(more(stat)) - advised)]));
    let best = advised;
    for (let mine = 0; mine <= 10; mine++) for (let life = 0; mine + life <= 10; life++) best = Math.max(best, force({ [main]: mine, vitality: life, [second]: 10 - mine - life }));
    const blow = (stat) => spread(more(stat)).damage / spread(advice).damage - 1;
    return { ...one, name: `${one.character.evolution ?? one.character.classId} ${one.character.level}`, level: one.character.level, main, second, gain, loss: best - advised, allLife: force({ vitality: 10 }) - advised, wiser: blow('wisdom') / blow(main), own: ownStatsOf(one.character, fine) };
  };
  const judged = usualCharacters(fine, FINE).map(judge);
  // Past the two hundredth level the gear gives many times more of the main
  // statistic than the points do, and there nobody looked until 1.01.2027: a
  // player whose Intelekt gave a third of what his Witalność did asked „Myślałem
  // ze to dps a nie tank”, and the author answered „Przecież główna statystyka
  // klasy powinna dawać najwięcej”, „jak ktoś jest dpsem to powinien sie
  // skupiac na obrazeniach”. With the numbers of that day the main one gave the
  // most to 2 of these 45 characters.
  const grown = usualCharacters(fine, FINE, GROWN).map(judge);
  const evolved = [...judged, ...grown].filter(({ character }) => character.evolution);

  test('from the first evolution on a point of the main statistic gives the most, whoever the character is', () => {
    assert.ok(evolved.length >= 90 && evolved.filter(({ level }) => level > 200).length >= 60);
    for (const { name, gain, main, character } of evolved) {
      // (An Arkanista's line has its mana from Mądrość too, and in the mana
      // its summons' HP and blows: there the two come closer, never even.)
      for (const [stat, value] of Object.entries(gain)) if (stat !== main) assert.ok(value <= (callsBySecond(character) ? 0.99 : 0.95) * gain[main], `${name}: ${stat} ${(value / gain[main]).toFixed(2)} of the main one`);
    }
  });

  test('after it Witalność gives from a third to four fifths of the main one, and the second statistic of the class from two fifths', () => {
    for (const { name, gain, main, second, character } of evolved) {
      const [life, other] = [gain.vitality, gain[second]].map((value) => value / gain[main]);
      // (An Arkanista's line lives in its mana and its summons' HP too.)
      assert.ok(life <= 0.8 && life >= (callsBySecond(character) ? 0.28 : 0.4), `${name}: Witalność ${life.toFixed(2)} of the main one`);
      assert.ok(other >= 0.38, `${name}: ${second} ${other.toFixed(2)} of the main one`);
    }
  });

  const young = judged.filter(({ character }) => !character.evolution);

  test('before it the main statistic, Witalność and the second one of the class are worth about as much', () => {
    for (const { name, level, gain, main, second } of young) {
      const [mine, life, other] = [gain[main], gain.vitality, gain[second]];
      // On the first levels the weapon gives most of a blow, so a point of
      // Witalność is worth more there than one of the main statistic.
      assert.ok(life <= (level < 10 ? 1.7 : 1.45) * mine && life >= 0.4 * mine && (life + other) / 2 >= 0.5 * mine, `${name}: Witalność ${(life / mine).toFixed(2)} of the main one, ${second} ${(other / mine).toFixed(2)}`);
      assert.ok(other <= 1.2 * Math.max(mine, life) && other >= 0.38 * mine, `${name}: ${second} ${(other / mine).toFixed(2)} of the main one`);
    }
  });

  test('no other statistic is worth much more than two thirds of the main one, Wola of a Łucznik three quarters, and past the third evolution nine tenths', () => {
    for (const { name, level, gain, main, own } of [...judged, ...grown]) {
      for (const stat of Object.keys(gain).filter((one) => !own.includes(one))) assert.ok(gain[stat] <= (stat === 'will' ? (level > 300 ? 0.92 : level > 200 ? 0.84 : 0.76) : 0.72) * gain[main], `${name}: ${stat} ${(gain[stat] / gain[main]).toFixed(2)} of the main one`);
    }
  });

  test('„Rozdaj według klasy” is within a few hundredths of the best spread there is, and all in Witalność never beats it', () => {
    // Since 1.01.2027 the best after the first evolution is all in the main
    // statistic: the advice, which keeps a part for Witalność, gives some of
    // the strength for the HP (before, 6%, a Licz 8.1%).
    for (const { name, loss, character } of judged) assert.ok(loss <= (!character.evolution ? 0.06 : callsBySecond(character) ? 0.105 : 0.095), `${name}: ${(100 * loss).toFixed(1)}% more elsewhere`);
    // (Before the tenth level the weapon gives most of a blow.)
    for (const { name, level, allLife } of [...judged, ...grown]) if (level >= 10) assert.ok(allLife < 0.002, `${name}: all in Witalność, ${(100 * allLife).toFixed(2)}%`);
    for (const { id } of content.classes) {
      const these = judged.filter(({ character }) => character.classId === id);
      const mean = these.reduce((sum, { loss }) => sum + loss, 0) / these.length;
      assert.ok(mean <= 0.06, `${id}: ${(100 * mean).toFixed(1)}% on average`);
    }
  });

  test('a point of Mądrość never strengthens the blows more than one of the main statistic, not even with the best gear', () => {
    for (const { name, wiser } of [...judged, ...grown]) assert.ok(wiser <= 0.6, `${name}: ${wiser.toFixed(2)}`);
    for (const level of LATE) {
      for (const cls of ['mage', 'cleric']) {
        const { character, equipped } = bestPlayerOf(cls, level, content);
        const points = few(level) * 4;
        const main = mainOf({ character, equipped, name: 'x' });
        const at = (stat) => combatValues({ ...character, points: { ...character.points, [stat]: (character.points[stat] ?? 0) + points } }, equipped, content).damage;
        assert.ok(at('wisdom') <= at(main), `${cls} ${level}`);
      }
    }
  });

  test('a statistic never names an effect that nothing the class has could use', () => {
    const heals = (params) => ['heal', 'hot', 'partyHeal', 'partyShield', 'afterHeal', 'wall', 'chorus', 'afterChorus', 'reflect'].some((key) => params?.[key] !== undefined);
    const uses = (classId) => [...content.skills, ...content.evolutionSkills].some((skill) => (skill.classId ?? content.evolutionsById[skill.evolution]?.classId) === classId && heals(skill.params));
    for (const { id, statGives } of content.classes) if (!uses(id)) for (const [stat, effects] of Object.entries(statGives)) assert.equal(effects.heals, undefined, `${id} ${stat}`);
    // The Strażnik and the Bastion strike with none of their skills: a side
    // Intelekt strengthens what these skills hold back and heal.
    assert.ok(statGivesOf({ classId: 'warrior', evolution: 'guardian' }, content).intellect.heals > 0);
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
      if (id !== 'mage') assert.ok(per('mage', 'wisdom', 'speed') > per(id, 'wisdom', 'speed'), id);
    }
  });

  // The author, 23.12.2026: the Strażnik's line is the shield of a party. A
  // Barbarzyńca and a Gladiator have less than he; before the evolution a
  // Wojownik has the most.
  test("before the evolution a Wojownik has the most HP, after it the Strażnik's line, and a Wojownik the most Pancerz", () => {
    const rootOf = (id) => {
      let form = content.evolutionsById[id];
      while (form.from) form = content.evolutionsById[form.from];
      return form.id;
    };
    for (const level of [...EARLY, 40, 55, 70, ...LATE]) {
      // The middle of six sets of gear: one ring more or less of Witalność
      // is as much as the lines differ by.
      const seen = players(level).map((player) => {
        const { classId, evolution } = player.character;
        const root = evolution ? content.evolutionsById[rootOf(evolution)].path : null;
        const main = content.skills.find((skill) => skill.classId === classId && !skill.evolution).id;
        const units = [0, 1, 2, 3, 4, 5].map((set) => playerCombatant({ ...playerOf('realistic', classId, level, content, set, root === main ? null : root), name: 'x' }, content));
        return { player, unit: { maxHp: units.reduce((sum, unit) => sum + unit.maxHp, 0) / units.length, armor: units.reduce((sum, unit) => sum + unit.armor, 0) / units.length } };
      });
      const evolved = seen.filter(({ player }) => player.character.evolution);
      const strong = evolved.length > 0 ? evolved.find(({ player }) => rootOf(player.character.evolution) === 'guardian') : seen.find(({ player }) => player.character.classId === 'warrior');
      for (const { player, unit } of evolved.length > 0 ? evolved : seen) {
        if (player === strong.player) continue;
        assert.ok(strong.unit.maxHp >= unit.maxHp * 0.99, `${nameOf(player)} has ${Math.round(unit.maxHp)} HP, ${nameOf(strong.player)} ${Math.round(strong.unit.maxHp)}`);
      }
      const armor = Object.fromEntries(content.classes.map(({ id }) => [id, seen.filter(({ player }) => player.character.classId === id).reduce((sum, { unit }) => sum + unit.armor, 0)]));
      for (const id of Object.keys(armor)) if (id !== 'warrior') assert.ok(armor.warrior > armor[id], `${level}: ${id} Pancerz`);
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

  // What a player sees at a new level, in the same gear. The gear gives more
  // of the main statistic from level to level than a level does, so a point
  // of it is worth a little less at a higher level, as it was in the game
  // before (at worst 2.6% of a blow a level); this only may not be noticed.
  // Till the 50th level the weapon's part of a blow gives way to the
  // statistic's, so there a blow waits for the level's points.
  // The same character in the same gear, some levels later: its card with
  // the points given by the game's advice, or with those it had (`points`).
  // (A blow in thousandths, so that its rounding hides nothing.)
  const fine = (() => {
    const raw = loadData();
    for (const cls of raw.classes) cls.statDamage = cls.statDamage.map(([level, points]) => [level, points * 1000]);
    return buildContent(raw);
  })();
  const pace = Array.from({ length: 101 }, (_, step) => typicalCharacter('mage', Math.max(1, step * 5), content).character.classLevel);
  const classLevelAt = (level) => {
    const step = Math.min(99, Math.floor(level / 5));
    return Math.round(pace[step] + ((pace[step + 1] - pace[step]) * (level - step * 5)) / 5);
  };
  const laterOf = (player) => {
    const equipped = player.equipped.map((item) => (item.damage ? { ...item, damage: { min: item.damage.min * 1000, max: item.damage.max * 1000 } } : item));
    return (level, points) => {
      const character = { ...player.character, level, classLevel: Math.max(player.character.classLevel, classLevelAt(level)), points: {} };
      character.points = points ?? autoDistribute(character, content);
      return { points: character.points, ...combatValues(character, equipped, fine) };
    };
  };

  test('a new level lowers nothing: the HP never, the blow and the speed by less than anyone sees once its points are given', () => {
    for (let from = 1; from < 500; from += from < 60 ? 5 : 20) {
      for (const player of players(Math.max(2, from))) {
        const as = laterOf(player);
        for (let level = from; level < Math.min(500, from + (from < 60 ? 5 : 20)); level += from < 60 ? 1 : 5) {
          const now = as(level);
          const [given, waiting] = [as(level + 1), as(level + 1, now.points)];
          const name = `${nameOf(player)} at ${level}`;
          assert.ok(given.maxHp >= now.maxHp && waiting.maxHp >= now.maxHp, `${name}: HP`);
          assert.ok(given.damage >= now.damage * 0.994, `${name}: the blow ${(100 * (given.damage / now.damage - 1)).toFixed(2)}%`);
          // (On the first levels the scale of the level grows faster than
          // the numbers, as it always did; the points give it back.)
          if (level >= 20) assert.ok(waiting.damage >= now.damage * (level < 50 ? 0.984 : 0.991), `${name}: the blow before the points ${(100 * (waiting.damage / now.damage - 1)).toFixed(2)}%`);
          assert.ok(given.speed >= now.speed * 0.995, `${name}: the speed`);
        }
      }
    }
  });

  // „I gain levels and hit more weakly”: in the same gear a blow may fall
  // by about a twentieth over 45 levels at most. Since 1.01.2027 the main
  // statistic gives more of a blow from level to level, and it comes from the
  // gear: who wears the same for 45 levels loses 2% more of it than before, a
  // Łucznik and a Cień the most. (The game before 24.12.2026 lost 8% between
  // the 300th and the 400th level for a Mag and a Kleryk, up to 4% for a
  // Wojownik and a Cień.)
  test('the same character in the same gear strikes hardly any weaker 45 levels later', () => {
    const most = (classId, level) => (classId === 'warrior' ? 0.035 : level < 285 ? { archer: 0.057, shadow: 0.052 }[classId] ?? 0.04 : level < 400 ? 0.055 : 0.04);
    for (let level = 50; level <= 455; level += 9) {
      for (const player of players(level)) {
        const as = laterOf(player);
        const change = as(level + 45).damage / as(level).damage - 1;
        assert.ok(change >= -most(player.character.classId, level) - 0.003, `${nameOf(player)} from ${level}: the blow ${(100 * change).toFixed(1)}%`);
      }
    }
  });

  test('at an evolution no point loses any of its worth', () => {
    const point = (one, level) => statDamageShare(level, balance) * statDamagePerPoint(level, content.classesById[one.classId].statDamage) * statDamageOf(gearKey(one.classId, one.evolution, content), content) * weaponShareOf(one.evolution, content);
    // The forms with summons strike more weakly themselves: their strength
    // comes from what they call (the author, 1386 B and 1392, 2.12.2026).
    const calls = (form) => form.skills.some((id) => content.skillsById[id].kind === 'summon');
    for (const form of content.evolutions.filter((one) => !calls(one))) {
      const before = { classId: form.classId, evolution: form.from ?? null };
      for (const level of LATE) assert.ok(point({ classId: form.classId, evolution: form.id }, level) >= point(before, level) - 1e-9, `${form.id} after ${form.from ?? form.classId}`);
    }
  });

  // What a point gives otherwise from an evolution on: a summoner's Mądrość
  // strengthens its summons' blows by its mana in the place of its own a
  // little (summonForceOf, 26.12.2026), and at the Arcydruid and the Stwórca
  // Żywiołów some of the speed comes from Intelekt, at the Demiurg, who calls
  // nothing, from Mądrość again.
  const INSTEAD = new Set(['arcanist wisdom blows', 'primordial wisdom blows', 'archdruid wisdom speed', 'primordial wisdom speed']);

  // Since 1.01.2027 (the author: „Przecież główna statystyka klasy powinna
  // dawać najwięcej”) an evolution moves a part of what the second statistic
  // of the class gives to the main one, and a part of the HP of Witalność to
  // the level: these two may give less a point, and nothing else may.
  test('no evolution takes any effect of a point away, but what it gives the main statistic and the level instead', () => {
    for (const form of content.evolutions) {
      const [was, is] = [form.from ?? null, form.id].map((evolution) => ({ classId: form.classId, evolution }));
      assert.ok(formHpOf(is, content) >= formHpOf(was, content), `${form.id} HP`);
      const [before, after] = [statGivesOf(was, content), statGivesOf(is, content)];
      const as = asOf(is);
      const { main, second } = partsOf(is, content);
      const mainWas = partsOf(was, content).main;
      for (const [stat, effects] of Object.entries(before)) {
        const at = after[as[stat] ?? stat];
        // The stat that takes another's place gives what that one did.
        if (Object.values(as).includes(stat) && !Object.values(asOf(was)).includes(stat)) continue;
        for (const [effect, value] of Object.entries(effects)) {
          if ((at?.[effect] ?? 0) >= value || INSTEAD.has(`${form.id} ${stat} ${effect}`)) continue;
          if (stat === 'vitality' && effect === 'hp') continue;
          const moved = (after[main]?.[effect] ?? 0) - (before[mainWas]?.[effect] ?? 0);
          assert.ok(stat === second && moved >= 0, `${form.id} ${stat} ${effect}`);
        }
      }
    }
    // A level gives more HP after each evolution than at the end of the one before.
    const { evolutionHp } = balance.statRule;
    evolutionHp.forEach(([first, last], stage) => assert.ok(last > first && first > (evolutionHp[stage - 1]?.[1] ?? 1), `${stage + 1}`));
  });

  // And no number of the character's card falls by it: the same player in the
  // same gear, as the form before and as the one after (the blows of those who
  // call summons apart: test/evolution-ladder.test.js).
  test('no number of the card falls at an evolution', () => {
    const calls = (form) => Boolean(form) && form.skills.some((id) => content.skillsById[id].kind === 'summon');
    // The Gladiator's growth gives Zręczność in the place of Wytrzymałość,
    // the Demiurg calls nothing, and the Arcydruid's speed comes from Intelekt.
    const MOST = { 'gladiator reduction': 0.08, 'gladiator magicResist': 0.055, 'archdruid speed': 0.055, 'demiurge summonForce': 1, 'demiurge mana': 0.04, 'heaven-sword mana': 0.055, 'beast-lord summonForce': 0.05, 'hunt-god summonForce': 0.045 };
    for (const form of content.evolutions) {
      const from = form.from ? content.evolutionsById[form.from] : null;
      if (JSON.stringify(form.as ?? null) !== JSON.stringify(from?.as ?? null)) continue;
      const firstOf = (one) => (one.from ? firstOf(content.evolutionsById[one.from]) : one);
      const own = content.skills.find((skill) => skill.classId === form.classId && !skill.evolution).id;
      const path = firstOf(form).path === own ? null : firstOf(form).path;
      const need = balance.progression.classEvolutionLevels[(form.stage ?? 1) - 1];
      let level = 30;
      while (playerOf('realistic', form.classId, level, content, 0, path).character.classLevel < need && level < 490) level += 5;
      for (const set of [0, 1, 2]) {
        const { character, equipped } = playerOf('realistic', form.classId, level, content, set, path);
        const [before, after] = [from?.id ?? null, form.id].map((evolution) => {
          const one = { ...character, evolution, points: {} };
          return combatValues({ ...one, points: autoDistribute(one, content) }, equipped, content);
        });
        for (const key of ['maxHp', 'damage', 'crit', 'critPower', 'speed', 'dodge', 'reduction', 'magicResist', 'mana', 'wisdomForce', 'recovery', 'summonForce', 'skillPower']) {
          if (!(before[key] > 0.01) || (key === 'damage' && (calls(form) || calls(from)))) continue;
          assert.ok(after[key] >= before[key] * (1 - (MOST[`${form.id} ${key}`] ?? 0.035)), `${form.id} at ${level}: ${key} ${before[key].toFixed(3)} → ${after[key].toFixed(3)}`);
        }
      }
    }
  });

  test('where Intelekt gives some of the speed in the place of Mądrość, nobody slows down at the evolution', () => {
    for (const [id, level] of [['archdruid', 200], ['primordial', 300]]) {
      const form = content.evolutionsById[id];
      const firstOf = (one) => (one.from ? firstOf(content.evolutionsById[one.from]) : one);
      for (const set of [0, 1, 2]) {
        const { character, equipped } = playerOf('realistic', form.classId, level, content, set, firstOf(form).path);
        const [before, after] = [form.from, id].map((evolution) => {
          const one = { ...character, evolution, points: {} };
          return combatValues({ ...one, points: autoDistribute(one, content) }, equipped, content);
        });
        assert.ok(after.speed >= before.speed * 0.98, `${id} (set ${set}): ${before.speed.toFixed(3)} → ${after.speed.toFixed(3)}`);
        assert.ok(after.summonForce > before.summonForce, `${id} (set ${set}): ${before.summonForce} → ${after.summonForce}`);
      }
    }
  });

  test('the HP of the level alone are the same for every class and grow with every level', () => {
    for (let level = 2; level <= 500; level += 1) assert.ok(levelHp(level, balance) > levelHp(level - 1, balance), `${level}`);
    for (const level of [10, 60, 300]) {
      const bare = content.classes.map((cls) => {
        const character = { classId: cls.id, level, classLevel: 1, points: {}, professions: {}, skills: {}, appearance: 'mira', position: cls.position };
        const { totals } = computeStats(character, [], content);
        // (Before the HP grow with the level, all of them alike.)
        return playerCombatant({ character, equipped: [], name: 'x' }, content).maxHp / hpGrowth(level, balance) - cls.perClassLevel.hp - cls.statGives.vitality.hp * totals.vitality;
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
