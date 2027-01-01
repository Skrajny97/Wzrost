// Nobody earns on the Koło Fortuny (the author, 4.11.2026: "nigdy nie zarobisz więcej, chyba że
// masz farta dużo"), not even who spins it for gold alone: sees the day's pool, takes the best
// stake every time, stops when it likes and sells every prize, at the Targowisko too. Such a
// player's best play of each pool is worked out whole (bestPlay), and it is not to spin at all.
//
// What the prizes sell for:
// - an item is bound to the account for good, so it goes to the scrapper, or is taken apart, its
//   parts at what the best Skup złomu sells them for and the jewellery's ores and gem at their
//   price. Players hardly trade in parts: in the three weeks counted below 67 epic ones went, in
//   six offers, and none of a higher rarity;
// - materials, potions and dishes at the most an NPC pays, or at the Targowisko's price where
//   players trade in them: the upper quarter of what was sold in the three weeks before
//   2.01.2027, counted on the live game (tools/wheel-census.mjs). The mythic material went for
//   less than the legendary (7667 zł); it is counted as dear as that one;
// - nobody buys Punkty Czasu nor Odłamki Rdzenia.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SHOES_TIER, partPrice, prizeWorth, salvageOdds, shopBuilding, spinExpectation, weakestPlaces, wheelOdds, wheelPrizes, wheelStakes } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const SOLD = {
  'material:unique': 331,
  'material:legendary': 13333,
  'material:mythic': 13333,
  'material:divine': 85000,
  'strength-brew': 10000,
  'bison-hide-brew': 14733,
  zurek: 1448,
  'eel-beans': 2000,
  borscht: 1800,
  'pike-pierogi': 3999,
};
const { casino } = content.settlement;
const MYTHIC = casino.wheel.mythicRarity;

// What a prize brings the one who sells it.
function sale(prize, bonuses) {
  const paid = prizeWorth(prize, bonuses, content);
  if (prize.kind !== 'item') return Math.max(paid, prize.count * (SOLD[prize.key] ?? 0));
  const { partId, count, minerals = {}, gem } = salvageOdds(prize.item, content);
  const ores = Object.entries(minerals).reduce((sum, [id, pieces]) => sum + pieces * content.mineralsById[id].price, 0);
  return Math.max(paid, count * partPrice(partId, shopBuilding(content).maxLevel, content) + ores + (gem ? gem.chance * content.mineralsById[gem.id].price : 0));
}

// The best play of a pool for gold: `start`, what it gives on average from the whole pool, 0 where
// it is best not to spin; `most`, the same from the best of the pools it may be left with.
// From a pool a spin either wins, and the next pool is a prize smaller, or changes nothing; so at a
// stake s with chances p of its tiers still holding prizes w: value = (sum p (w + next) − s) / sum p.
// The chances and the stake go evenly from the lowest stake to the highest, so that is one even
// line over another, which is the highest at one of the ends: the two stakes stand for all.
function bestPlay(prizes, stakes, worthOf) {
  const ends = [stakes[0], stakes.at(-1)];
  const odds = ends.map((stake) => wheelOdds(stake, stakes, content));
  // Prizes of a tier worth the same are alike, so they are counted, not told apart; each worth is
  // rounded up to a tenth of the lowest stake, so that there are few of them.
  const unit = stakes[0] / 10;
  const tiers = odds[0].tiers.map(({ id }) =>
    [...Map.groupBy(prizes.filter((prize) => prize.tier === id), (prize) => Math.ceil(worthOf(prize) / unit) * unit)].map(([worth, list]) => ({ worth, count: list.length })),
  );
  const known = new Map();
  const valueOf = (left) => {
    const key = left.join('|');
    if (known.has(key)) return known.get(key);
    const gains = tiers.map((kinds, tier) => {
      const all = left[tier].reduce((sum, count) => sum + count, 0);
      if (all === 0) return null;
      return kinds.reduce((sum, { worth }, kind) => {
        if (left[tier][kind] === 0) return sum;
        const next = left.map((counts, other) => (other === tier ? counts.map((count, index) => count - (index === kind ? 1 : 0)) : counts));
        return sum + (left[tier][kind] / all) * (worth + valueOf(next));
      }, 0);
    });
    let value = 0;
    ends.forEach((stake, index) => {
      let wins = 0;
      let back = 0;
      odds[index].tiers.forEach(({ chance }, tier) => {
        if (gains[tier] === null) return;
        wins += chance;
        back += chance * gains[tier];
      });
      if (wins > 0) value = Math.max(value, (back - stake) / wins);
    });
    known.set(key, value);
    return value;
  };
  return { start: valueOf(tiers.map((kinds) => kinds.map(({ count }) => count))), most: Math.max(...known.values()) };
}

// The pools of a character of `level`: on `days` with a legendary great prize, and on as many with
// a mythic one.
function poolsAt(level, { sellBonus, tanneryPremium }, days) {
  const wearer = { classId: 'warrior', classLevel: level + 10 };
  const basis = { ...wearer, level, sellBonus, tanneryPremium, places: weakestPlaces([], wearer, content), core: true };
  const pools = { legendary: [], mythic: [] };
  for (let day = 0; Object.values(pools).some((list) => list.length < days); day += 1) {
    const prizes = wheelPrizes(basis, `${level}:casino`, `dzień ${day}`, content);
    if (pools[prizes[0].item.rarity].length < days) pools[prizes[0].item.rarity].push(prizes);
  }
  return [...pools.legendary, ...pools.mythic];
}
// The character's prices at the camp's Skup and the tanner's: none, and the best there are.
const PRICES = [
  { sellBonus: 0, tanneryPremium: 0.1 },
  { sellBonus: 0.5, tanneryPremium: 0.2 },
  { sellBonus: 1, tanneryPremium: 0.3 },
];
const LEVELS = [32, 50, 80, 99, 100, 119, 120, 150, 159, 160, 199, 200, 220, 270, 400];

test('a spin from the whole pool of the day gives back less than its stake, at every stake, sold at the best prices there are', () => {
  for (const level of LEVELS) {
    for (const bonuses of PRICES) {
      const stakes = wheelStakes(level, bonuses.sellBonus, content);
      for (const prizes of poolsAt(level, bonuses, 4)) {
        for (const stake of [stakes[0], stakes[1] ?? stakes[0], stakes.at(-1)]) {
          const back = spinExpectation(stake, { prizes, won: [] }, wheelOdds(stake, stakes, content), (prize) => sale(prize, bonuses)) + stake;
          assert.ok(back < stake, `level ${level}, stake ${stake}, ${JSON.stringify(bonuses)}: ${Math.round(back)} zł back`);
        }
      }
    }
  }
});

test('whoever plays for gold alone does best not to spin, at every level and whatever the day brings', () => {
  for (const level of LEVELS) {
    for (const bonuses of [PRICES[0], PRICES.at(-1)]) {
      const stakes = wheelStakes(level, bonuses.sellBonus, content);
      for (const prizes of poolsAt(level, bonuses, 1)) {
        const { start, most } = bestPlay(prizes, stakes, (prize) => sale(prize, bonuses));
        assert.equal(start, 0, `level ${level}, ${JSON.stringify(bonuses)}, ${prizes[0].item.rarity}: ${Math.round(start)} zł a day`);
        // From 160 on not even luck leaves a pool worth spinning for gold; below it, on a day with a
        // mythic item and its epic one already won, one may be worth a few stakes.
        assert.ok(most === 0 || (level < 160 && most < 2 * stakes.at(-1)), `level ${level}, ${JSON.stringify(bonuses)}: ${Math.round(most)} zł`);
      }
    }
  }
});

test('up to level 30 only a mythic item taken apart could bring its winner anything, and then less than two of the highest stakes', () => {
  for (const level of [20, 30]) {
    for (const bonuses of [PRICES[0], PRICES.at(-1)]) {
      const stakes = wheelStakes(level, bonuses.sellBonus, content);
      for (const prizes of poolsAt(level, bonuses, 1)) {
        const { start, most } = bestPlay(prizes, stakes, (prize) => sale(prize, bonuses));
        const mythic = prizes[0].item.rarity === MYTHIC;
        assert.ok(mythic ? most < 2 * stakes.at(-1) : start === 0 && most === 0, `level ${level}, ${JSON.stringify(bonuses)}, ${prizes[0].item.rarity}: ${Math.round(start)}, ${Math.round(most)} zł`);
      }
    }
  }
});

test('why the materials lie where they do: sooner, or a divine one where the Wheel stops, and the best play would earn', () => {
  const bonuses = PRICES[0];
  const play = (level, change) => {
    const mythic = poolsAt(level, bonuses, 1).find((prizes) => prizes[0].item.rarity === MYTHIC);
    return bestPlay(change(mythic), wheelStakes(level, 0, content), (prize) => sale(prize, bonuses)).start;
  };
  const piece = (rarity, tier) => ({ kind: 'material', tier, key: `material:${rarity}`, count: 1 });
  // Two legendary ones at level 100, twenty levels too soon.
  assert.ok(play(100, (prizes) => [...prizes, piece('legendary', 'good'), piece('legendary', 'good')]) > 500);
  // A legendary one among the fair prizes, which come five times as often at the lowest stake.
  assert.ok(play(150, (prizes) => [...prizes, piece('legendary', 'fair')]) > 500);
  // A divine one beside the great prize, at level 270 still.
  assert.ok(play(270, (prizes) => [...prizes, piece('divine', 'great')]) > 5000);
});

test('what sells dear is nowhere a spin could win it cheaply: no divine material but for horseshoes, one piece of the others, no food the players trade in', () => {
  const traded = new Set(Object.keys(SOLD).filter((key) => !key.startsWith('material:')));
  for (const id of traded) assert.ok(casino.wheel.goods.food.never.includes(id), id);
  for (const level of [100, 120, 160, 200, 270, 400]) {
    for (const prizes of poolsAt(level, PRICES[0], 8)) {
      for (const { kind, key, tier, count } of prizes) {
        assert.ok(!traded.has(key), `${level} ${key}`);
        if (kind !== 'material') continue;
        assert.deepEqual([count, key === 'material:divine' ? tier === SHOES_TIER : tier === 'good'], [1, true], `${level} ${key} ${tier}`);
      }
    }
  }
});
