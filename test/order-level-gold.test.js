// #404: the orders of the Tablica zleceń pay a little more as the character
// grows (the author, 17.12.2026: „Nagrody ze zleceń z tablicy zleceń niech
// też trochę rosną wraz z poziomem postaci”): besides the goods' gold, a
// tenth of the gold of an hour of exploring at the character's level, the
// week's order five times that. It is paid for the order, not for its
// pieces, so the prices of the residents stay as they were.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { drawOrder, exploringHourGold, goodPrice, orderGold, orderLevelGold } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';

const { orders } = content.settlement;
const met = Object.values(content.monstersById)
  .filter((monster) => !monster.elite && !monster.champion)
  .map((monster) => monster.id);
const characterAt = (level) => ({ ...newCharacter('warrior'), level, met, professions: {} });

describe('the orders pay more with the character level', () => {
  test('a tenth of an hour of exploring, the week order five times that', () => {
    for (const level of [1, 30, 100, 300, 500]) {
      const hour = exploringHourGold(level, content);
      assert.equal(orderLevelGold(level, false, content), Math.round(orders.levelReward * hour));
      assert.equal(orderLevelGold(level, true, content), Math.round(orders.levelReward * hour * orders.weekly.reward));
    }
    assert.ok(orderLevelGold(300, false, content) > orderLevelGold(100, false, content));
    assert.ok(orderLevelGold(100, false, content) > orderLevelGold(10, false, content));
  });

  test('every order drawn pays its goods and the level reward on top', () => {
    for (const level of [10, 100, 300]) {
      const character = characterAt(level);
      for (let index = 0; index < 60; index += 1) {
        for (const weekly of [false, true]) {
          const order = drawOrder({ character, seed: `level-gold:${level}:${index}`, weekly }, content);
          assert.ok(order);
          const rate = weekly && order.kind !== 'material' ? orders.weekly.reward / orders.weekly.count : 1;
          const goods = Math.max(1, Math.round(order.count * goodPrice(order, content, level) * orders.pay[order.kind] * rate));
          assert.equal(order.gold, goods + orderLevelGold(level, weekly, content), `${order.kind} ${order.key} at ${level}`);
          assert.equal(order.levelGold, orderLevelGold(level, weekly, content));
        }
      }
    }
  });

  test('the scrapper\'s floor for herbs, potions and materials never swallows the level reward', () => {
    // An order whose goods pay below the floor: the floor, and the reward on top.
    const order = { kind: 'material', key: 'any:epic', count: 3, gold: 1 + 500, levelGold: 500 };
    const scrap = Math.ceil(goodPrice(order, content) * order.count * orders.overScrap);
    assert.ok(scrap > 1);
    assert.equal(orderGold(order, 0, content), scrap + 500);
    // An order drawn before #404, without the reward: as it was.
    assert.equal(orderGold({ kind: order.kind, key: order.key, count: order.count, gold: 1 }, 0, content), scrap);
  });
});
