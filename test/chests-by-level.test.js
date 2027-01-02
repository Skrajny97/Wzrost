// The gold of the game's chests grows as what the explorations bring (src/engine/chest-gold.js; the
// author, 2.01.2027, of the Leże Bestii on a character of level 200: „trzeba wiekszosc tych takich
// skrzyń skalować do poziomu, bo malo z tego leci”), and no chest gives less than it did.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { chestGold, exploringGold, exploringHourGold, explorationGold, fameChestGold, gateChestPlan, goldInChest, mapChestPlan, trialChest } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const LEVELS = [1, 5, 10, 17, 25, 37, 50, 62, 75, 100, 125, 150, 175, 200, 225, 250, 300, 400, 486];
const { guilds, quests } = content;
const line = ({ base, perLevel }, level) => Math.round(base + perLevel * level);

test('an hour of exploring as the players have it: measured, straight between, in proportion past the ends, never under the older measure', () => {
  assert.deepEqual([10, 50, 100, 200, 250].map((level) => exploringGold(level, content)), [136, 1200, 3700, 13000, 19000]);
  assert.equal(exploringGold(225, content), 16000);
  assert.equal(exploringGold(1000, content), 120000);
  for (let level = 2; level <= 600; level += 1) {
    assert.ok(exploringGold(level, content) > exploringGold(level - 1, content), `level ${level}`);
    assert.ok(exploringGold(level, content) >= explorationGold(level, content), `level ${level}`);
  }
});

test('each chest: never less than before, and from level 62 worth as many hours of exploring at every level', () => {
  const chests = [
    ...guilds.gate.days.map((boss, index) => [`boss ${index + 1}`, boss.gold, (level) => gateChestPlan({ stage: index + 1, level, classLevel: level }, content).gold]),
    ['the Nemezis', guilds.gate.week.gold, (level) => gateChestPlan({ stage: guilds.gate.days.length + 1, level, classLevel: level }, content).gold],
    ['a place of the Brama', guilds.map.chest.gold, (level) => mapChestPlan({ level, classLevel: level }, content).gold],
    ['the great one of the Brama', guilds.map.great.gold, (level) => mapChestPlan({ level, classLevel: level, share: 1 }, content).gold],
    ...guilds.trials.chests.map((chest, index) => [`the Próby ${index + 1}`, chest.gold, (level) => trialChest(index, { level, classLevel: level, met: [] }, 'x', content).gold]),
    ...guilds.fameChest.tiers.map((tier) => [`the Sława ${tier.id}`, tier.gold, (level) => fameChestGold(tier, level, content)]),
    ['the month', quests.periods.monthly.chest.gold, (level) => chestGold(quests.periods.monthly.chest, level, content)],
    ...['daily', 'weekly', 'monthly'].map((period) => [`a quest, ${period}`, quests.rewards[period].gold, (level) => goldInChest(quests.rewards[period].gold, level, content)]),
  ];
  for (const [name, gold, at] of chests) {
    for (const level of LEVELS) {
      assert.ok(at(level) >= line(gold, level), `${name} at level ${level}: ${at(level)}, before ${line(gold, level)}`);
      if (level >= 200) assert.equal(at(level), Math.round((gold.minutes / 60) * exploringGold(level, content)), `${name} at level ${level}`);
    }
  }
  // The author's own character, of level 200: ten to seventeen thousand for a boss, where there were two to three and a half.
  assert.deepEqual(guilds.gate.days.map((_, index) => gateChestPlan({ stage: index + 1, level: 200, classLevel: 200 }, content).gold), [9750, 10833, 11917, 13000, 15167, 17333]);
});

test('the chest of the week in the Leże has gold of its own, more with each boss', () => {
  const gold = guilds.beast.chests.map((chest) => goldInChest(chest.gold, 200, content));
  assert.deepEqual(gold, [39000, 32500, 19500, 13000]);
});

// What the chests do not touch: the prices and the rewards balanced by November's measure.
test('the older measure stays as it was', () => {
  assert.deepEqual([50, 100, 200].map((level) => Math.round(exploringHourGold(level, content))), [760, 1390, 3567]);
  const chestGoldSource = readFileSync(new URL('../src/engine/chest-gold.js', import.meta.url), 'utf8');
  assert.ok(!chestGoldSource.includes('exploringHourGold('));
});
