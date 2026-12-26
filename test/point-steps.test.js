// Every point of a stat adds as much as the one before it (a player's film,
// 26.12.2026: „Procenty się nie zgadzają”, 4, 5 and 6 points of Intelekt read
// +0,1%, +0,3% and +0,5% damage). Until 0.8.86 the weapon's damage was
// rounded to whole numbers once the main stat was counted in, and the armour
// with it, so some points gave nothing and the next one as much as six.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { combatValues, nextPointGains, pointGains } from '../src/engine/index.js';
import { linesOf, playerAs } from '../tools/form-power.mjs';
import { content } from './helpers/content.js';

const POINTS = 12;
const LEVELS = [12, 40, 75, 130, 240, 380];
const players = linesOf(content).flatMap((line) => LEVELS.map((level) => ({ line, level, player: playerAs(line, level, 0, content) })).filter(({ player }) => player));
// What each of the next points of `stat` adds to a value of the card.
const stepsOf = ({ character, equipped }, stat, key) => {
  const at = (more) => combatValues({ ...character, points: { ...character.points, [stat]: (character.points?.[stat] ?? 0) + more } }, equipped, content)[key];
  const values = Array.from({ length: POINTS + 1 }, (_, more) => at(more));
  return values.slice(1).map((value, index) => value - values[index]);
};

describe('every point adds as much as the one before', () => {
  // The armour counts against a constant: each point takes off a little less.
  for (const [key, stats] of [
    ['damage', content.statIds],
    ['reduction', ['endurance']],
  ]) {
    test(`${key}, for every form at ${LEVELS.length} levels`, () => {
      let seen = 0;
      for (const { line, level, player } of players) {
        for (const stat of stats) {
          const steps = stepsOf(player, stat, key);
          if (!(Math.max(...steps) > 1e-9)) continue;
          seen += 1;
          const even = steps.every((step, index) => index === 0 || Math.abs(step / steps[index - 1] - 1) < 0.02);
          assert.ok(even, `${line.id} ${level}, ${stat}: ${steps.map((step) => step.toPrecision(3)).join(' ')}`);
        }
      }
      assert.ok(seen >= players.length, `${seen} of ${players.length}`);
    });
  }

  test('what the page counts on between two answers is what the next answer says', () => {
    for (const { line, level, player } of players.filter((_, index) => index % 7 === 0)) {
      const { character, equipped } = player;
      const stats = Object.fromEntries(content.statIds.map((stat) => [stat, 1]));
      const now = pointGains(character, equipped, stats, content);
      const each = nextPointGains(character, equipped, stats, content);
      const later = pointGains(character, equipped, Object.fromEntries(content.statIds.map((stat) => [stat, 6])), content);
      for (const stat of content.statIds) {
        for (const [key, value] of Object.entries(later[stat])) {
          if (['potions', 'resources', 'professionXp'].includes(key)) {
            assert.equal(each[stat][key], undefined, `${key} goes up by steps`);
            continue;
          }
          const counted = (now[stat][key] ?? 0) + (each[stat][key] ?? 0) * 5;
          // The HP, the mana and the resistance are whole numbers, and the
          // regeneration goes by the HP.
          const whole = ['maxHp', 'mana', 'resist'].includes(key);
          assert.ok(Math.abs(counted - value) <= (whole ? 1.5 : 0.12 * value), `${line.id} ${level}, ${stat} ${key}: ${counted} against ${value}`);
        }
      }
    }
  });
});
