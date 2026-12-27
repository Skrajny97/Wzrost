// Game content loaded from data/ for engine tests.

import { buildContent } from '../../src/engine/index.js';
import { loadData } from '../../tools/validate-data.mjs';

export const content = buildContent(loadData());

export function newCharacter(classId, overrides = {}) {
  const cls = content.classesById[classId];
  return { classId, level: 1, xp: 0, classLevel: 1, classXp: 0, points: {}, position: cls.position, ...overrides };
}

// The game whose trips meet every creature with its numbers from outside
// them (outsideTrips in data/monsters.json), much weaker than on a trip
// since 27.12.2026: for the tests of something else than how hard the
// fights are. `times`: as many times stronger, blows and HP alike (1.1 as on
// every trip from the 30th level until that day).
export const easyCreatures = (game, times = 1) => ({
  ...game,
  monstersById: Object.fromEntries(
    Object.entries(game.monstersById).map(([id, monster]) => {
      const { damageFactor, hpFactor } = monster.outsideTrips ?? { damageFactor: monster.attack.damageFactor, hpFactor: monster.hpFactor };
      return [id, { ...monster, hpFactor: hpFactor * times, attack: { ...monster.attack, damageFactor: damageFactor * times } }];
    }),
  ),
});

// And without the harder explorations from the 10th level
// (balance.challenge).
export const calm = { ...easyCreatures(content), balance: { ...content.balance, challenge: { ...content.balance.challenge, fromLevel: Infinity } } };
