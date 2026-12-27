// The whole rewards from class level 250 too (#456, 18.12.2026; from
// 19.11.2026 until 0.8.7 half of them, balance.rewards.lateRewards): the
// Wieże, the Labirynt and the Portale pay by the floor, the level and the
// stage, never by the class level of who is paid.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { labyrinthGold, portalAmount, portalById, towerGold } from '../src/engine/index.js';
import { content } from './helpers/content.js';

test('the Wieże, the Labirynt and the Portale pay a character of class level 250 and more as one below it', () => {
  assert.equal(content.balance.rewards.lateRewards, undefined);
  const gold = portalById('gold', content);
  for (const classLevel of [250, 500]) {
    for (const stage of [40, 260]) assert.equal(portalAmount(gold, stage, false, content, classLevel), portalAmount(gold, stage, false, content, 249), `stage ${stage}`);
    for (const floor of [3, 230, 600]) assert.equal(towerGold(floor, content, classLevel), towerGold(floor, content, 249), `floor ${floor}`);
    for (const charLevel of [100, 260]) assert.equal(labyrinthGold(60, charLevel, content, classLevel), labyrinthGold(60, charLevel, content, 249), `labyrinth ${charLevel}`);
  }
});
