// The statistics' rule in parts (formulas.js; 23.12.2026). A character's
// numbers ask for the rule a few thousand times in one request: the card of
// a character tries every item of the bag on, on the character and on each
// of its companions, and each try counts the fighter anew. Since the rule
// came (0.8.64) every one of those numbers built the whole rule, its three
// tables with it, so the character's card took a fifth more of the server's
// time than the day before. Now each number takes only its part (ruleShare,
// statWorth), and the parts are the rule's own numbers, to the last digit.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { combatValues, kValue, levelHp, playerCombatant, ruleShare, statForce, statParts, statRule, statWorth } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';

const { balance } = content;
const KINDS = /** @type {const} */ (['hp', 'armor', 'magicResist']);
const LEVELS = Array.from({ length: 400 }, (_, index) => index + 1);
// The game before the rule: its data without it.
const before = { ...balance, statRule: undefined };

// The whole rule as it was written when it came, for the parts to be held to.
function written(level, game) {
  const rule = game.statRule;
  const start = {
    hp: { vitality: rule?.hp.vitality ?? game.character.hpPerVitality },
    armor: { endurance: game.combat.armorPerEndurance },
    magicResist: game.combat.magicResistPerStat ?? {},
  };
  if (!rule) return { share: 0, others: 1, ...start };
  const share = Math.min(1, Math.max(0, (level - rule.fromLevel) / Math.max(1, rule.fullLevel - rule.fromLevel)));
  const mix = (from, to) => Object.fromEntries([...new Set([...Object.keys(from), ...Object.keys(to)])].map((stat) => [stat, (from[stat] ?? 0) + share * ((to[stat] ?? 0) - (from[stat] ?? 0))]));
  return { share, others: share === 1 ? rule.others : 1 - share * (1 - rule.others), hp: mix(start.hp, rule.hp), armor: mix(start.armor, rule.armor), magicResist: mix(start.magicResist, rule.magicResist) };
}

describe('the parts of the rule', () => {
  test('the whole rule is what it was at every level, with the rule and before it', () => {
    for (const game of [balance, before]) {
      for (const level of LEVELS) {
        const whole = statRule(level, game);
        assert.deepEqual(whole, written(level, game), `level ${level}`);
        // The stats in the same order too: the stats screen lists them so.
        assert.equal(JSON.stringify(whole), JSON.stringify(written(level, game)), `level ${level}`);
      }
    }
  });

  test('each part is its number of the whole rule', () => {
    for (const game of [balance, before]) {
      for (const level of LEVELS) {
        const whole = written(level, game);
        assert.deepEqual(ruleShare(level, game), { share: whole.share, others: whole.others }, `level ${level}`);
        for (const kind of KINDS) assert.equal(JSON.stringify(statWorth(kind, level, game)), JSON.stringify(whole[kind]), `${kind} at level ${level}`);
      }
    }
  });

  test('the numbers that take a part give what the whole rule gave', () => {
    const acting = { strength: 310, dexterity: 40.5, vitality: 222, endurance: 180, will: 95, wisdom: 12 };
    for (const game of [balance, before]) {
      for (const level of [1, 24, 25, 26, 37, 49, 50, 51, 146, 400]) {
        const whole = written(level, game);
        for (const kind of KINDS) {
          assert.deepEqual(
            statParts(kind, acting, level, game),
            Object.entries(whole[kind]).map(([id, per]) => ({ id, value: (acting[id] ?? 0) * per })),
            `${kind} at level ${level}`,
          );
        }
        for (const points of [-5, 0, 1, 777]) assert.equal(statForce(points, level, game), (whole.share * Math.max(0, points)) / kValue(level, game), `force at level ${level}`);
        for (const cls of content.classes) {
          const rule = game.statRule;
          assert.equal(levelHp(level, cls, game), rule ? whole.share * (cls.levelHp ?? 0) * level * (1 + level / rule.levelHpDouble) : 0, `${cls.id} at level ${level}`);
        }
      }
    }
  });
});

describe('what a fighter costs', () => {
  // The game with its rule counted: how many times each of its three tables
  // is read.
  function counted() {
    const reads = { hp: 0, armor: 0, magicResist: 0 };
    const rule = new Proxy(balance.statRule, {
      get(target, key) {
        if (Object.hasOwn(reads, key)) reads[key] += 1;
        return target[key];
      },
    });
    return { game: { ...content, balance: { ...balance, statRule: rule } }, reads };
  }

  // From 0.8.64 to 0.8.66 one fighter read the HP's table 16 times and the
  // other two 8 times each: every number of it built all three. A number
  // that needs the rule takes its part (ruleShare, statWorth), never the
  // whole of it.
  test("a fighter's numbers build each table of the rule once, not all three for every number", () => {
    for (const cls of content.classes) {
      for (const level of [30, 146]) {
        const character = newCharacter(cls.id, { level, classLevel: Math.min(level, 99), points: { vitality: 50, endurance: 20 }, skills: {}, professions: {} });
        const { game, reads } = counted();
        playerCombatant({ character, equipped: [], name: 'x' }, game);
        assert.ok(reads.armor <= 2 && reads.magicResist <= 2 && reads.hp <= 4, `${cls.id} at level ${level}: ${JSON.stringify(reads)}`);
        const again = counted();
        combatValues(character, [], again.game);
        assert.ok(again.reads.armor <= 2 && again.reads.magicResist <= 2 && again.reads.hp <= 4, `${cls.id} at level ${level}, its card: ${JSON.stringify(again.reads)}`);
      }
    }
  });
});
