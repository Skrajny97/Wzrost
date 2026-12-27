// One creature, one strength: the same creature at the same level has the same
// HP and the same blow, whoever fights it. The author, 27.12.2026: „Nie można
// zwiększać trudności jakimiś współczynnikami, musiałbyś działać na bazie
// stworów samych w sobie”, „możesz edytować stwory, możesz zmieniać ich
// statystyki to jak biją” and, of the rules that made a place's creatures
// stronger for whom it was the newest: „Nie chcemy takich sztucznych
// mnożników, serio. I to jest ważna zasada do wszystkiego na przyszłość co
// robimy i co ruszymy w kwestiach balansu”. Only the difficulty the player
// chooses and sees (Trudna, Piekielna) makes a creature stronger.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { areaOpenFor, challengeStrength, combatantView, encounterCombatants, monsterCombatant, simulateHunt } from '../src/engine/index.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const CLASS_LEVELS = [1, 12, 31, 60, 99, 100, 130, 199, 249, 250, 300, 400];
const CLASSES = content.classes.map((cls) => cls.id);

// A realistic player of about that class level, with exactly it; each made
// once.
const players = new Map();
function player(classLevel, index = 0) {
  const classId = CLASSES[index % CLASSES.length];
  const key = `${classId}:${classLevel}`;
  if (!players.has(key)) {
    const level = Math.max(1, Math.round(classLevel * 0.95) - (classLevel > 20 ? 5 : 0));
    const { character, equipped } = playerOf('realistic', classId, level, content);
    players.set(key, { character: { ...character, classLevel }, equipped, level });
  }
  return players.get(key);
}

// The creature as the data makes it, alone or one of `count`, and as a
// report shows it: its HP and the span of its blow.
const own = (monsterId, level, count, strength) => {
  const members = Array.from({ length: count }, () => ({ monsterId, level }));
  const view = combatantView(encounterCombatants({ elite: false, members }, content, strength ? { strength } : {})[0], 1, content);
  return `${view.maxHp} HP, ${view.damage}`;
};

// Every creature met on a trip as it stood there, with its own numbers.
function met(options) {
  const hunt = simulateHunt({ name: 'Próba', hp: null, minutes: 15, ...options }, content);
  return hunt.fights.flatMap((fight) =>
    fight.enemiesView.map((view) => ({ id: view.monsterId, level: view.level, count: fight.enemiesView.length, is: `${view.maxHp} HP, ${view.damage}` })),
  );
}

describe('one creature, one strength', () => {
  test('on a trip: whatever the class level, alone, with companions or in a Drużyna of 2–5, in the highest place and in lower ones', () => {
    let seen = 0;
    for (const [index, classLevel] of CLASS_LEVELS.entries()) {
      const one = player(classLevel, index);
      const open = content.areas.filter((area) => areaOpenFor(area, classLevel, null, content));
      const places = [...new Set([open.at(-1), open.at(-4) ?? open[0], open[0]])];
      const companions = companionsOf({ companions: 2, bond: 2, variant: 'realistic' }, one.level, index, content);
      for (const area of places) {
        const base = { character: one.character, equipped: one.equipped, areaId: area.id };
        const ways = [
          { ...base, seed: `sam:${classLevel}` },
          { ...base, seed: `towarzysze:${classLevel}`, companions },
          ...[2, 3, 4, 5].map((count) => ({
            ...base,
            seed: `drużyna:${count}:${classLevel}`,
            self: 'p0',
            // The others of the highest class level there is: nobody makes a
            // creature stronger by coming along.
            roster: Array.from({ length: count }, (_, k) => {
              const other = k === 0 ? one : player(400, index + k);
              return { id: `p${k}`, name: `Gracz ${k}`, character: other.character, equipped: other.equipped, hp: null, windows: {}, trophies: {} };
            }),
          })),
        ];
        for (const way of ways) {
          for (const creature of met(way)) {
            seen += 1;
            assert.equal(creature.is, own(creature.id, creature.level, creature.count), `${creature.id}, poziom ${creature.level}: ${way.seed}, ${area.id}`);
          }
        }
      }
    }
    assert.ok(seen > 300, `${seen}`);
  });

  test('a Trudna and a Piekielna wyprawa make every creature as much stronger as they say, for everyone alike', () => {
    for (const [hard, mode] of /** @type {const} */ ([[true, content.balance.challenge.hard], ['hell', content.balance.challenge.hell]])) {
      for (const classLevel of [60, 130, 250, 400]) {
        const one = player(classLevel);
        const strength = challengeStrength(hard, one.level, content);
        assert.deepEqual(strength, [mode.damage, mode.hp]);
        const open = content.areas.filter((area) => areaOpenFor(area, classLevel, null, content));
        for (const area of [open.at(-1), open.at(-4)]) {
          const creatures = met({ character: one.character, equipped: one.equipped, areaId: area.id, seed: `trudna:${classLevel}`, hard });
          for (const creature of creatures) assert.equal(creature.is, own(creature.id, creature.level, creature.count, strength), `${creature.id}: ${hard}, ${area.id}`);
        }
      }
    }
    assert.deepEqual(challengeStrength(false, 300, content), [1, 1]);
  });

  test('nothing about the player reaches a creature, and the data holds no rule that would', () => {
    for (const monster of Object.values(content.monstersById).filter((_, index) => index % 9 === 0)) {
      const plain = monsterCombatant({ monsterId: monster.id, level: 120, id: 'e0' }, content);
      for (const about of [{ classLevel: 300 }, { players: 5 }, { growth: 0.5 }]) {
        assert.deepEqual(monsterCombatant({ monsterId: monster.id, level: 120, id: 'e0', ...about }, content), plain, `${monster.id} ${Object.keys(about)}`);
      }
    }
    for (const rule of ['newestPlace', 'huntCurve', 'classLevelCurve', 'mythGame', 'perPlayer', 'soloGrowth']) assert.equal(content.balance.monsters[rule], undefined, rule);
    assert.equal(content.balance.challenge.strength, undefined);
  });
});
