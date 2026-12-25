// #404: the orders of the Tablica zleceń pay more as the character grows (the
// author, 17.12.2026: „Nagrody ze zleceń z tablicy zleceń niech też trochę
// rosną wraz z poziomem postaci”): besides the goods' gold, the gold of some
// hours of exploring at the character's level; from 26.12.2026 an hour for an
// order of one good, three for one of two, forty for the week's of three
// (3546). It is paid for the order, not for its pieces, so the prices of the
// residents stay as they were.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { drawOrder, emptyBoard, exploringHourGold, goodPrice, goodsOf, orderGold, orderHours, orderLevelGold, settleBoard } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';

const { orders } = content.settlement;
const met = Object.values(content.monstersById)
  .filter((monster) => !monster.elite && !monster.champion)
  .map((monster) => monster.id);
const characterAt = (level) => ({ ...newCharacter('warrior'), level, met, professions: {} });

describe('the orders pay more with the character level', () => {
  test('an hour of exploring for one good, three for two, forty for the week of three', () => {
    for (const level of [1, 30, 100, 300, 500]) {
      const hour = exploringHourGold(level, content);
      assert.equal(orderLevelGold(level, orderHours(1, false, content), content), Math.round(hour));
      assert.equal(orderLevelGold(level, orderHours(2, false, content), content), Math.round(3 * hour));
      assert.equal(orderLevelGold(level, orderHours(3, true, content), content), Math.round(40 * hour));
    }
    // Fewer goods of the week for whoever knows fewer: that much less.
    assert.ok(Math.abs(orderHours(2, true, content) - (40 * 2) / 3) < 1e-9);
    assert.ok(orderLevelGold(300, 1, content) > orderLevelGold(100, 1, content));
    assert.ok(orderLevelGold(100, 1, content) > orderLevelGold(10, 1, content));
  });

  test('every order drawn pays each of its goods and the level reward on top', () => {
    for (const level of [10, 100, 300]) {
      const character = characterAt(level);
      for (let index = 0; index < 60; index += 1) {
        for (const weekly of [false, true]) {
          const order = drawOrder({ character, seed: `level-gold:${level}:${index}`, weekly }, content);
          assert.ok(order);
          const goods = goodsOf(order);
          const paid = goods.reduce((sum, good) => {
            const rate = weekly && good.kind !== 'material' ? orders.weekly.reward / orders.weekly.count : 1;
            return sum + Math.max(1, Math.round(good.count * goodPrice(good, content, level) * orders.pay[good.kind] * rate));
          }, 0);
          const reward = orderLevelGold(level, orderHours(goods.length, weekly, content), content);
          assert.equal(order.gold, paid + reward, `${order.kind} ${order.key} at ${level}`);
          assert.equal(order.levelGold, reward);
        }
      }
    }
  });

  test('an order hung before 26.12.2026 is raised once, by what it paid for the level', () => {
    const character = characterAt(100);
    const now = Date.UTC(2026, 11, 26, 12);
    const fresh = settleBoard(emptyBoard(), { character, reputation: {}, seed: 's' }, now, content);
    const { hours: _, more: __, ...old } = { ...fresh.slots[0].order, gold: 100 + 139, levelGold: 139 };
    const week = { ...fresh.weekly.order, more: undefined, gold: 500 + 695, levelGold: 695 };
    delete week.hours;
    const stored = { ...fresh, slots: [{ order: old }, ...fresh.slots.slice(1)], weekly: { ...fresh.weekly, order: week } };
    const board = settleBoard(stored, { character, reputation: {}, seed: 's' }, now, content);
    assert.deepEqual([board.slots[0].order.gold, board.slots[0].order.levelGold, board.slots[0].order.hours], [100 + 1390, 1390, 1]);
    assert.deepEqual([board.weekly.order.gold, board.weekly.order.levelGold], [500 + 6950, 6950]);
    const again = settleBoard(board, { character, reputation: {}, seed: 's' }, now, content);
    assert.deepEqual(again.slots[0], board.slots[0]);
    assert.deepEqual(again.weekly, board.weekly);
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
