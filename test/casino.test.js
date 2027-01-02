// The Salon Gier in the Osada (answers 523–526 and 542 C): Szczęsny's
// Loteria, a ticket of 50 zł a character a day and the whole pot of 100 zł
// and 50 zł for every ticket to one ticket drawn at Polish midnight, once a
// day, with the System's message in the Globalny; a ticket ×10 or ×100 costs
// that many times more and takes that many times the pot (1453 A); and the
// Koło Fortuny (the author on
// 4.11.2026: "Ma jedną pulę codziennie losowaną niezależnie od stawki,
// stawka zwiększa prawdopodobieństwo trafienia lepszych przedmiotów"), a
// stake of 100 zł or more in hundreds, each character's one pool of prizes a
// day, the same at every stake, 70% of the spins giving nothing at the lowest
// stake and 60% at the highest (586), and a higher stake the likelier to stop
// on a better prize; on average it gives back less than it takes (that nobody
// earns on it at all: casino-earns.test.js). Since 0.8.130 (the author,
// 1.01.2027) its items are for the places where the character wears its
// weakest, from level 100 goods lie in the pool in place of the junk, from
// 120, 160 and 200 the materials from legendary up, and ten horseshoes, one
// for each free spin that gave nothing, take a prize of the day's pool.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  bagCapacity,
  banditHitChance,
  banditReturn,
  banditStakes,
  banditWindow,
  banditWins,
  baseClassLevel,
  bestBases,
  campLevels,
  canUse,
  casinoDay,
  createRng,
  dayStakes,
  forShoes,
  generateItem,
  knownLandMaterials,
  lotteryMultipliers,
  lotteryPot,
  lotteryPrice,
  lotteryPrize,
  lotteryWinner,
  parseStack,
  potionPrice,
  prizesLeft,
  prizeWorth,
  sellPrice,
  shoesBlock,
  SHOES_TIER,
  spinBlock,
  spinExpectation,
  spinWheel,
  ticketBlock,
  weakestPlaces,
  wheelDay,
  wheelOdds,
  wheelPool,
  wheelPrizes,
  wheelSpun,
  wheelStakes,
  wheelTaken,
  wheelWon,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { casino } = content.settlement;
const NOW = Date.parse('2026-11-03T12:00:00Z');
const rarityAt = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
const character = (level, classLevel = level) => ({ level, classId: 'warrior', classLevel });
// The character as the day's Wheel keeps it, wearing nothing, its Rdzeń open.
const basisOf = (level, more = {}) => ({ ...character(level), sellBonus: 0, tanneryPremium: 0.1, places: weakestPlaces([], character(level), content), core: true, ...more });
// An item on a place, for the order of the places.
const worn = (slot, rarity, level, baseId) => ({ base: baseId, slot, rarity, level, affixes: [] });
const MYTHIC = casino.wheel.mythicRarity;
// A day on which the pool of `basis` has a mythic great prize, or has not.
const dayOf = (mythic, basis, seed) => {
  for (let day = 1; ; day += 1) if ((wheelPrizes(basis, seed, `2099-01-${day}`, content)[0].item.rarity === MYTHIC) === mythic) return `2099-01-${day}`;
};

describe('the Salon Gier in the engine', () => {
  test("the author's numbers and Szczęsny, the Salon's host, in a place of his own on the board", () => {
    assert.deepEqual([casino.lottery.ticket, casino.lottery.base], [50, 100]);
    // 1453 A: "opcja wejścia wyższym losem, ale za to za zwielokrotnioną
    // sumę jeśli się wygra".
    assert.deepEqual(lotteryMultipliers(content), [1, 10, 100]);
    // 586: "nie 50/50 tylko 70/30 gdzie 70% to nic nietrafione na
    // najniższej stawce i rośnie wraz ze stawką do 60/40".
    assert.deepEqual([casino.wheel.step, casino.wheel.none], [100, { low: 0.7, high: 0.6 }]);
    // The author: "dominuje gówno (powiedzmy 10 z 15 przedmiotów - nawet
    // zasoby), ze 3 okey przedmioty, 1 spoko i 1 super i duża szansa też na
    // nic nie trafienie. Na maksymalnej stawce mogłoby być to 10 procent na
    // jakieś legendarne przedmioty czy czasem i mityczne".
    assert.deepEqual(
      casino.wheel.tiers.map(({ id, count, high }) => [id, count, high]),
      [
        ['weak', 10, 0.11],
        ['fair', 3, 0.11],
        ['good', 1, 0.08],
        ['great', 1, 0.1],
      ],
    );
    assert.deepEqual([casino.wheel.greatRarity, casino.wheel.mythicRarity, casino.wheel.mythicChance], ['legendary', 'mythic', 0.1]);
    const host = content.settlement.residents.find((resident) => resident.id === casino.resident);
    assert.deepEqual([host.name, host.title], ['Szczęsny', 'gospodarz Salonu Gier']);
    assert.equal(host.greetings.length, content.settlement.standings.length);
    const place = content.settlement.places.find((one) => one.resident === casino.resident);
    assert.deepEqual([place.id, place.name], ['casino', 'Salon Gier']);
  });

  test('the pot is 100 zł from the System and 50 zł for every ticket; the day ends at Polish midnight', () => {
    assert.deepEqual([0, 1, 2, 11].map((tickets) => lotteryPot(tickets, content)), [100, 150, 200, 650]);
    const day = casinoDay(NOW, content);
    assert.equal(day.key, '2026-11-03');
    // Midnight in Warsaw, an hour ahead of UTC in November.
    assert.equal(new Date(day.endsAt).toISOString(), '2026-11-03T23:00:00.000Z');
    assert.equal(casinoDay(day.endsAt, content).key, '2026-11-04');
    assert.equal(casinoDay(day.endsAt - 1, content).key, '2026-11-03');
  });

  test('a ticket a day, ×1, ×10 or ×100, for its price', () => {
    assert.equal(ticketBlock({ gold: 50, has: false }, content), null);
    assert.equal(ticketBlock({ gold: 49, has: false }, content).code, 'not_enough_gold');
    assert.equal(ticketBlock({ gold: 1000, has: true }, content).code, 'has_ticket');
    // Without a multiplier the ticket is ×1; a higher one costs that many
    // times more.
    assert.equal(ticketBlock({ gold: 50, has: false, multiplier: 1 }, content), null);
    assert.equal(ticketBlock({ gold: 500, has: false, multiplier: 10 }, content), null);
    assert.equal(ticketBlock({ gold: 499, has: false, multiplier: 10 }, content).code, 'not_enough_gold');
    assert.equal(ticketBlock({ gold: 5000, has: false, multiplier: 100 }, content), null);
    assert.equal(ticketBlock({ gold: 4999, has: false, multiplier: 100 }, content).code, 'not_enough_gold');
    assert.equal(ticketBlock({ gold: 100000, has: true, multiplier: 100 }, content).code, 'has_ticket');
    // Only the data's multipliers.
    for (const multiplier of [0, 2, 5, 1000, -10, 1.5, '10', null, NaN]) {
      assert.deepEqual(ticketBlock({ gold: 1e9, has: false, multiplier }, content), { code: 'invalid_multiplier', message: 'Nie ma takiego losu.' }, String(multiplier));
    }
  });

  test('a ticket ×10 or ×100 costs the ticket that many times and takes the pot that many times; the pot grows by 50 zł a ticket whatever its multiplier', () => {
    assert.deepEqual([1, 10, 100].map((multiplier) => lotteryPrice(multiplier, content)), [50, 500, 5000]);
    // Twenty tickets of the day: a pot of 1100 zł.
    const pot = lotteryPot(20, content);
    assert.equal(pot, 1100);
    assert.deepEqual([1, 10, 100].map((multiplier) => lotteryPrize(pot, multiplier)), [1100, 11000, 110000]);
  });

  // The gold flow (1453 A): the pot counts every ticket as one ×1's price,
  // and a ticket's price and prize are both its multiplier times a ×1's, so
  // on average each ticket gives back the same share of its price, whatever
  // its multiplier: the pot over the tickets' count times a ×1's price.
  test('on average every ticket gives back the same share of its price, whatever its multiplier', () => {
    for (const tickets of [[1], [1, 10], [1, 1, 1, 10, 10, 100], [100, 100, 100], [...Array(17).fill(1), 10, 10, 100]]) {
      const pot = lotteryPot(tickets.length, content);
      // Each ticket wins with the same chance, one in the tickets' count.
      const shares = tickets.map((multiplier) => lotteryPrize(pot, multiplier) / tickets.length / lotteryPrice(multiplier, content));
      for (const share of shares) assert.ok(Math.abs(share - pot / (tickets.length * lotteryPrice(1, content))) < 1e-12, `${tickets} ${shares}`);
      // The System adds to the gold paid on average its base times the
      // tickets' mean multiplier.
      const paid = tickets.reduce((sum, multiplier) => sum + lotteryPrice(multiplier, content), 0);
      const given = tickets.reduce((sum, multiplier) => sum + lotteryPrize(pot, multiplier), 0) / tickets.length;
      const mean = tickets.reduce((sum, multiplier) => sum + multiplier, 0) / tickets.length;
      assert.ok(Math.abs(given - paid - casino.lottery.base * mean) < 1e-9, String(tickets));
    }
    // Drawn over and over, each ticket's gold back over its gold paid comes
    // out about the same for ×1, ×10 and ×100: on average 4/3 here.
    const tickets = [1, 1, 1, 10, 10, 100];
    const pot = lotteryPot(tickets.length, content);
    const back = tickets.map(() => 0);
    const draws = 30000;
    for (let i = 0; i < draws; i += 1) {
      const winner = lotteryWinner(tickets.length, `obieg:${i}`);
      back[winner] += lotteryPrize(pot, tickets[winner]);
    }
    for (const [index, multiplier] of tickets.entries()) {
      const share = back[index] / (draws * lotteryPrice(multiplier, content));
      assert.ok(Math.abs(share - 4 / 3) < 0.05, `×${multiplier}: ${share}`);
    }
  });

  test('the draw picks one of the tickets, the same for the same seed, each about as often', () => {
    assert.equal(lotteryWinner(0, 'x'), null);
    assert.equal(lotteryWinner(1, 'x'), 0);
    assert.equal(lotteryWinner(7, 'losowanie'), lotteryWinner(7, 'losowanie'));
    const wins = [0, 0, 0];
    for (let i = 0; i < 3000; i += 1) wins[lotteryWinner(3, `draw:${i}`)] += 1;
    for (const count of wins) assert.ok(Math.abs(count / 3000 - 1 / 3) < 0.04, String(wins));
  });

  test('70% of the spins give nothing at the lowest stake, 60% at the top; nothing and the tiers go evenly from their chances at the lowest stake to those at the top', () => {
    // At level 50 the stakes are 100 to 700 zł.
    const stakes = wheelStakes(50, 0, content);
    const chances = (stake) => {
      const odds = wheelOdds(stake, stakes, content);
      return [odds.none, ...odds.tiers.map((tier) => tier.chance)].map((chance) => Number(chance.toFixed(4)));
    };
    assert.deepEqual(chances(100), [0.7, 0.24, 0.048, 0.009, 0.003]);
    assert.deepEqual(chances(400), [0.65, 0.175, 0.079, 0.0445, 0.0515]);
    assert.deepEqual(chances(700), [0.6, 0.11, 0.11, 0.08, 0.1]);
    assert.deepEqual(wheelOdds(400, stakes, content).tiers.map((tier) => tier.id), ['weak', 'fair', 'good', 'great']);
    for (const stake of stakes) {
      const odds = wheelOdds(stake, stakes, content);
      assert.ok(Math.abs(odds.none + odds.tiers.reduce((sum, tier) => sum + tier.chance, 0) - 1) < 1e-9, String(stake));
    }
    // Nothing less likely at a higher stake, and the better tiers likelier.
    const nothing = stakes.map((stake) => wheelOdds(stake, stakes, content).none);
    assert.ok(nothing.every((chance, index) => index === 0 || chance < nothing[index - 1]));
    for (const tier of ['fair', 'good', 'great']) {
      const along = stakes.map((stake) => wheelOdds(stake, stakes, content).tiers.find((one) => one.id === tier).chance);
      assert.ok(along.every((chance, index) => index === 0 || chance > along[index - 1]), tier);
    }
    // A single stake of the day is the top one.
    assert.deepEqual(wheelOdds(100, [100], content), wheelOdds(700, stakes, content));
  });

  test('a spin gives nothing at `none`, or else a tier at its chance and one of its prizes left, each as likely; a tier all won gives nothing', () => {
    const prizes = [...Array(10).fill('weak'), ...Array(3).fill('fair'), 'good', 'great'].map((tier) => ({ tier }));
    const pool = { prizes, won: [] };
    const odds = wheelOdds(700, wheelStakes(50, 0, content), content);
    const tiers = new Map();
    const places = new Map();
    let none = 0;
    const spins = 20000;
    for (let i = 0; i < spins; i += 1) {
      const spin = spinWheel(pool, odds, `spin:${i}`);
      assert.deepEqual(spinWheel(pool, odds, `spin:${i}`), spin);
      if (!spin.win) {
        assert.deepEqual([spin.tier, spin.prize], [null, null]);
        none += 1;
        continue;
      }
      assert.equal(prizes[spin.prize].tier, spin.tier);
      tiers.set(spin.tier, (tiers.get(spin.tier) ?? 0) + 1);
      places.set(spin.prize, (places.get(spin.prize) ?? 0) + 1);
    }
    assert.ok(Math.abs(none / spins - 0.6) < 0.015, String(none));
    for (const tier of odds.tiers) assert.ok(Math.abs((tiers.get(tier.id) ?? 0) / spins - tier.chance) < 0.012, `${tier.id} ${tiers.get(tier.id)}`);
    // The weak prizes come about equally often.
    for (let place = 0; place < 10; place += 1) assert.ok(Math.abs(places.get(place) / tiers.get('weak') - 0.1) < 0.03, String(place));
    // The great prize won: a spin that stops on its tier gives nothing.
    const gone = { prizes, won: [14] };
    let empty = 0;
    for (let i = 0; i < 2000; i += 1) {
      const spin = spinWheel(gone, odds, `bez:${i}`);
      if (spin.tier === 'great') {
        assert.deepEqual([spin.win, spin.prize], [false, null]);
        empty += 1;
      } else if (spin.win) assert.notEqual(spin.prize, 14);
    }
    assert.ok(empty > 100 && empty < 300, String(empty));
    // Nothing left, nothing won.
    for (let i = 0; i < 50; i += 1) assert.equal(spinWheel({ prizes, won: prizes.map((_, index) => index) }, odds, `pusto:${i}`).win, false);
  });

  test("a spin needs one of the day's stakes, the gold, a prize left, and room in the bag for an item", () => {
    const fine = { gold: 100000, stakes: [100, 200, 300], left: 5, itemLeft: true, bagFree: 3 };
    assert.equal(spinBlock(100, fine, content), null);
    assert.equal(spinBlock(300, fine, content), null);
    for (const stake of [0, 50, 150, 400, 2.5, '100', null, -100]) assert.equal(spinBlock(stake, fine, content).code, 'invalid_stake', String(stake));
    assert.equal(spinBlock(400, fine, content).message, 'Postaw od 100 do 300 zł, setkami.');
    assert.equal(spinBlock(300, { ...fine, gold: 299 }, content).code, 'not_enough_gold');
    assert.equal(spinBlock(100, { ...fine, left: 0 }, content).code, 'empty');
    assert.equal(spinBlock(100, { ...fine, bagFree: 0 }, content).code, 'bag_full');
    // Only materials left: they take no place in the bag.
    assert.equal(spinBlock(100, { ...fine, itemLeft: false, bagFree: 0 }, content), null);
  });

  // A player via the author (12.11.2026): one free spin a day.
  test("the day's free spin: at the lowest stake, without gold, once a day", () => {
    const fine = { gold: 0, left: 15, itemLeft: true, bagFree: 3, stakes: [100, 200, 300] };
    assert.equal(spinBlock(100, { ...fine, free: true }, content), null);
    assert.equal(spinBlock(100, { ...fine, free: true, used: true }, content).code, 'free_used');
    assert.equal(spinBlock(200, { ...fine, free: true }, content).code, 'invalid_stake');
    assert.equal(spinBlock(100, fine, content).code, 'not_enough_gold');
    assert.equal(spinBlock(100, { ...fine, free: true, left: 0 }, content).code, 'empty');
    assert.equal(spinBlock(100, { ...fine, free: true, bagFree: 0 }, content).code, 'bag_full');
    // The day's Wheel keeps the free spin used until midnight, not after.
    const basis = basisOf(30);
    const used = { ...wheelWon(wheelDay(null, basis, NOW, content), 4), free: true };
    assert.deepEqual(wheelDay(JSON.parse(JSON.stringify(used)), basis, NOW + 3600000, content), { day: '2026-11-03', basis, won: [4], free: true });
    assert.equal(wheelDay(used, basis, NOW + 86400000, content).free, undefined);
  });

  test('the stakes go in hundreds from 100 zł, 100 more every 40 levels, to the last below a legendary item at the scrapper', () => {
    assert.deepEqual(wheelStakes(25, 0, content), [100, 200, 300]);
    assert.deepEqual(wheelStakes(30, 0, content), [100, 200, 300, 400]);
    assert.equal(wheelStakes(50, 0, content).at(-1), 700);
    // The prizes grow with the level, and a spin at the lowest stake must
    // still give back less than it takes: from level 80 the Wheel starts at
    // 200 zł, from 120 at 300 zł.
    assert.deepEqual([79, 80, 119, 120].map((level) => wheelStakes(level, 0, content)[0]), [100, 200, 200, 300]);
    assert.equal(wheelStakes(100, 0, content).at(-1), 1500);
    // With the Skup złomu at its top the scrapper pays twice as much.
    assert.equal(wheelStakes(150, 1, content).at(-1), 4700);
    for (const [level, bonus] of [[25, 0], [50, 0.3], [80, 0], [150, 1]]) {
      const stakes = wheelStakes(level, bonus, content);
      assert.deepEqual(stakes, stakes.map((_, index) => stakes[0] + index * 100));
      // The great prize is worth more than any stake.
      const legendary = sellPrice({ level, rarity: 'legendary' }, content, bonus);
      assert.ok(stakes.at(-1) < legendary && stakes.at(-1) + 100 >= legendary, String(level));
    }
    // Before a legendary item is worth more than 100 zł, the first stake
    // alone; never past 100 steps.
    assert.deepEqual(wheelStakes(5, 0, content), [100]);
    const top = wheelStakes(1000, 1, content);
    assert.deepEqual([top[0], top.at(-1)], [2500, 10000]);
  });

  test('the lands the character knows: every ordinary creature of a land with an inner region open to its class', () => {
    // One for each creature (since #295 each the universal material).
    const early = knownLandMaterials(character(20), content).map((material) => material.monster);
    assert.ok(early.includes('wolf'));
    // Deeper in the same land, not met yet.
    assert.ok(early.includes('bear'));
    // Torfowiska opens at class level 50.
    assert.ok(!early.includes('crocodile'));
    assert.ok(knownLandMaterials(character(50), content).some((material) => material.monster === 'crocodile'));
    // No elite's or champion's trophy; each the universal material at its
    // creature's species rarity.
    for (const level of [20, 50, 125]) {
      for (const material of knownLandMaterials(character(level), content)) {
        const monster = content.monstersById[material.monster];
        assert.ok(monster && !monster.elite && !monster.champion, material.monster);
        assert.deepEqual([material.id, material.rarity], ['material', monster.rarity], material.monster);
      }
    }
  });

  test("the day's pool up to level 100: fifteen prizes, ten weak, three fair, one good and one great, the best first, for the character's class and level and lands", () => {
    const bonusSets = [
      { sellBonus: 0, tanneryPremium: 0.1 },
      { sellBonus: 1, tanneryPremium: 0.3 },
    ];
    const index = (id) => content.rarities.findIndex((one) => one.id === id);
    const kinds = {};
    let mythic = 0;
    let pools = 0;
    for (const level of [20, 30, 50, 80, 99]) {
      const lands = new Set(knownLandMaterials(character(level), content).map((material) => material.id));
      for (const bonuses of bonusSets) {
        const basis = { ...character(level), ...bonuses };
        for (let i = 0; i < 20; i += 1) {
          const prizes = wheelPrizes(basis, `postac:${i}`, '2026-11-03', content);
          pools += 1;
          assert.deepEqual(
            prizes.map((prize) => prize.tier),
            ['great', 'good', 'fair', 'fair', 'fair', ...Array(10).fill('weak')],
          );
          const materials = [];
          const resources = [];
          for (const prize of prizes) {
            kinds[`${prize.tier}:${prize.kind}`] = (kinds[`${prize.tier}:${prize.kind}`] ?? 0) + 1;
            if (prize.kind === 'item') {
              assert.equal(prize.item.level, level);
              assert.ok(canUse(prize.item.base, 'warrior', content, level), prize.item.base);
              assert.deepEqual([prize.item.bound, prize.item.wheel], [true, true]);
              const rarity = prize.item.rarity;
              if (prize.tier === 'great') {
                assert.ok(['legendary', 'mythic'].includes(rarity), rarity);
                if (rarity === 'mythic') mythic += 1;
              } else assert.equal(rarity, { good: 'epic', fair: rarity === 'unique' ? 'unique' : 'rare', weak: 'common' }[prize.tier], `${prize.tier} ${rarity}`);
            } else if (prize.kind === 'material') {
              const { materialId, rarityId } = parseStack(prize.key);
              assert.ok(lands.has(materialId), materialId);
              materials.push(materialId);
              // A grade of its tier, of a species no rarer than that.
              assert.ok((prize.tier === 'weak' ? ['common'] : ['rare', 'unique']).includes(rarityId), prize.key);
              assert.ok(index(content.materialsById[materialId].rarity) <= index(rarityId), prize.key);
              const [least, most] = prize.tier === 'weak' ? casino.wheel.weakMaterials : casino.wheel.fairMaterials;
              assert.ok(Number.isInteger(prize.count) && prize.count >= least && prize.count <= most, `${prize.key} ${prize.count}`);
            } else {
              assert.equal(prize.kind, 'resource');
              assert.equal(prize.tier, 'weak');
              assert.ok(content.resourcesById[prize.key], prize.key);
              assert.equal(prize.count, 5 * level);
              resources.push(prize.key);
            }
          }
          // A camp resource comes once in a pool, and a creature's material
          // too while the lands have one of their common ones left.
          assert.equal(new Set(resources).size, resources.length, resources.join(', '));
          if (new Set(materials).size < materials.length) {
            const commons = [...lands].filter((id) => content.materialsById[id].rarity === 'common');
            assert.ok(commons.every((id) => materials.includes(id)), materials.join(', '));
          }
          // A fresh pool gives back less than it takes at every stake.
          const stakes = wheelStakes(level, bonuses.sellBonus, content);
          for (const stake of stakes) {
            const back = spinExpectation(stake, { prizes, won: [] }, wheelOdds(stake, stakes, content), (prize) => prizeWorth(prize, bonuses, content));
            assert.ok(back < 0, `${level} ${stake} ${back}`);
          }
        }
      }
    }
    // Every kind of a weak prize, and a fair one now an item, now materials.
    for (const kind of ['weak:resource', 'weak:material', 'weak:item', 'fair:item', 'fair:material']) assert.ok(kinds[kind] > 0, kind);
    assert.deepEqual([kinds['good:item'], kinds['great:item']], [pools, pools]);
    // A mythic item in about one pool of ten.
    assert.ok(mythic > pools * 0.03 && mythic < pools * 0.2, `${mythic} of ${pools}`);
  });

  test('what a prize is worth to the character: an item at the scrapper, materials at the Garbarnia, resources at the Duch budowniczego', () => {
    const item = { kind: 'item', tier: 'good', item: { level: 50, rarity: 'epic' } };
    assert.equal(prizeWorth(item, {}, content), sellPrice(item.item, content, 0));
    assert.equal(prizeWorth(item, { sellBonus: 0.5 }, content), sellPrice(item.item, content, 0.5));
    // A rare piece at 20 zł at the scrapper, with the Skup złomu and the tanner's premium.
    assert.equal(prizeWorth({ kind: 'material', key: 'material:rare', count: 2 }, {}, content), 40);
    assert.ok(Math.abs(prizeWorth({ kind: 'material', key: 'material:rare', count: 2 }, { sellBonus: 0.5, tanneryPremium: 0.2 }, content) - 72) < 1e-9);
    // The spirit pays 12 zł for 100 pieces of wood, 24 for as much ore
    // (twice as much since #353, 0.7.60).
    assert.equal(prizeWorth({ kind: 'resource', key: 'wood', count: 250 }, { sellBonus: 1 }, content), 30);
    assert.equal(prizeWorth({ kind: 'resource', key: 'iron-ore', count: 250 }, {}, content), 60);
  });

  test("the same pool for the same character and day at every stake; the day keeps the character as it was", () => {
    const basis = basisOf(30);
    const one = wheelPrizes(basis, '7:casino', '2026-11-03', content);
    assert.deepEqual(wheelPrizes(basis, '7:casino', '2026-11-03', content), one);
    assert.notDeepEqual(wheelPrizes(basis, '7:casino', '2026-11-04', content), one);
    assert.notDeepEqual(wheelPrizes(basis, '8:casino', '2026-11-03', content), one);
    // The day's Wheel: the character at its first look, and nothing won.
    const wheel = wheelDay(null, basis, NOW, content);
    assert.deepEqual(wheel, { day: '2026-11-03', basis, won: [] });
    // Kept until midnight with the character as it was, and the places won:
    // neither a level up nor another item put on changes the stakes or the
    // pool.
    const grown = { ...basis, level: 60, classLevel: 60, places: [...basis.places].reverse() };
    const kept = wheelDay(JSON.parse(JSON.stringify(wheelWon(wheelWon(wheel, 2), 0))), grown, NOW + 3600000, content);
    assert.deepEqual(kept, { day: '2026-11-03', basis, won: [2, 0] });
    assert.deepEqual(dayStakes(kept, content), [100, 200, 300, 400]);
    assert.deepEqual(wheelPool(kept, '7:casino', content), { prizes: one, won: [2, 0] });
    assert.deepEqual(prizesLeft(wheelPool(kept, '7:casino', content)), [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    // A day kept with a pool at each stake (up to 0.1.34) starts its one pool anew.
    assert.deepEqual(wheelDay({ day: '2026-11-03', basis, won: { 100: [2, 0] } }, grown, NOW, content).won, []);
    // A new day starts from the character now.
    const next = wheelDay(kept, grown, NOW + 86400000, content);
    assert.deepEqual(next, { day: '2026-11-04', basis: grown, won: [] });
    assert.equal(dayStakes(next, content).at(-1), 900);
    // On the day of 0.8.130 a Wheel kept without its places starts its pool
    // anew, whole, from the character now; the free spin used stays used.
    const { places, core, ...before } = basis;
    assert.deepEqual(wheelDay({ day: '2026-11-03', basis: before, won: [2, 0], free: true }, grown, NOW, content), { day: '2026-11-03', basis: grown, won: [], free: true });
  });

  // The author's answer 1 (1.01.2027): the great prize for the weakest place.
  test('the places from the one with the weakest item: an empty one, then by rarity and level, then by an older Ranga, in the order of the places', () => {
    const classLevel = 120;
    const open = content.slots.filter((slot) => !slot.locked).map((slot) => slot.id);
    const best = (slot) => bestBases(slot, 'warrior', classLevel, content)[0].id;
    // Nothing worn: every open place the class has gear for, in their order.
    const all = weakestPlaces([], { classId: 'warrior', classLevel }, content);
    assert.deepEqual(all, open.filter((slot) => bestBases(slot, 'warrior', classLevel, content).length > 0));
    const gear = all.map((slot) => worn(slot, 'legendary', 120, best(slot)));
    const order = (...changed) => weakestPlaces(gear.map((item) => changed.find((one) => one.slot === item.slot) ?? item), { classId: 'warrior', classLevel }, content);
    assert.deepEqual(order(), all, 'all the same: as they stand');
    // An item of a lower rarity before one of a lower level, by what each
    // has to give; upgrades, gems and „Jakość” put into one change nothing.
    assert.deepEqual(order(worn('head', 'rare', 120, best('head')), worn('ring', 'legendary', 110, best('ring'))).slice(0, 2), ['head', 'ring']);
    assert.deepEqual(order({ ...worn('head', 'rare', 120, best('head')), upgrade: 12, stars: 5 }).slice(0, 1), ['head']);
    // An empty place is the weakest of all.
    assert.equal(weakestPlaces(gear.filter((item) => item.slot !== 'feet').map((item) => (item.slot === 'head' ? worn('head', 'common', 1, best('head')) : item)), { classId: 'warrior', classLevel }, content)[0], 'feet');
    // Alike by rarity and level, the older Ranga first.
    const older = content.bases.find((base) => base.slot === 'chest' && canUse(base.id, 'warrior', content) && baseClassLevel(base.id, content) === 25);
    assert.equal(order(worn('chest', 'legendary', 120, older.id))[0], 'chest');
    // What it wears for another class counts too: it is a place to fill.
    assert.equal(weakestPlaces([worn('weapon', 'common', 10, 'staff')], { classId: 'warrior', classLevel }, content).at(-1), 'weapon');
  });

  test('each item of the pool is for the next place from the weakest, of the best Ranga the class level opens, at the level of the character; the class may lag behind', () => {
    for (const [level, classLevel] of [[60, 60], [99, 60], [99, 1], [150, 90], [150, 177], [270, 299]]) {
      const wearer = { classId: 'warrior', classLevel };
      const places = [...weakestPlaces([], wearer, content)].reverse();
      const basis = { ...wearer, level, sellBonus: 0, tanneryPremium: 0.1, places, core: true };
      for (let i = 0; i < 10; i += 1) {
        const items = wheelPrizes(basis, `miejsca:${i}`, '2027-01-02', content).filter((prize) => prize.kind === 'item');
        assert.deepEqual(items.map((prize) => prize.item.slot), items.map((_, index) => places[index % places.length]), `${level}/${classLevel}`);
        for (const { item } of items) {
          const best = Math.max(...content.bases.filter((base) => base.slot === item.slot && canUse(base.id, 'warrior', content, classLevel)).map((base) => baseClassLevel(base.id, content)));
          assert.deepEqual([item.level, baseClassLevel(item.base, content)], [level, best], `${level}/${classLevel} ${item.base}`);
        }
      }
    }
  });

  // The author's answer 2 (1.01.2027), and in place of the Kołacz: "Zamiast
  // tego materiały od legendarnego w górę można wrzucić (większa ilość
  // nagród)".
  test('from level 100 goods in place of the junk, and the materials from legendary up, more prizes with each step', () => {
    const { goods, materials, shoes } = casino.wheel;
    assert.deepEqual([goods.from, ...materials.map((one) => [one.rarity, one.from, one.prizes]), shoes.material], [100, ['mythic', 160, 1], ['legendary', 120, 2], { rarity: 'divine', from: 200 }]);
    const counts = { 99: 15, 100: 15, 119: 15, 120: 17, 159: 17, 160: 18, 199: 18, 200: 19, 400: 19 };
    for (const [level, count] of Object.entries(counts)) assert.equal(wheelPrizes(basisOf(Number(level)), 'liczba', '2027-01-02', content).length, count, level);
    for (const level of [100, 130, 170, 230, 400]) {
      const basis = basisOf(level);
      const [lowest] = wheelStakes(level, 0, content);
      for (let i = 0; i < 20; i += 1) {
        const prizes = wheelPrizes(basis, `dobra:${i}`, '2027-01-02', content);
        const of = (tier) => prizes.filter((prize) => prize.tier === tier);
        const told = (list) => list.map(({ key, count: pieces }) => [key, pieces]);
        assert.deepEqual([...new Set(prizes.map((prize) => prize.tier))], ['great', 'good', 'fair', 'weak', ...(level >= 200 ? [SHOES_TIER] : [])]);
        // A piece of each material after the epic item, the rarest first.
        assert.deepEqual([of('great').length, of('good')[0].item.rarity], [1, 'epic']);
        assert.deepEqual(told(of('good').slice(1)), [...(level >= 160 ? [['material:mythic', 1]] : []), ...(level >= 120 ? Array(2).fill(['material:legendary', 1]) : [])]);
        assert.deepEqual(told(of(SHOES_TIER)), level >= 200 ? [['material:divine', 1]] : []);
        assert.deepEqual(told(of('fair')), [['shards', 12], ['shards', 8], ['time', 30]]);
        assert.deepEqual(told(of('weak').slice(0, 6)), [['time', 15], ['time', 10], ['time', 5], ['shards', 3], ['shards', 2], ['shards', 1]]);
        // Then potions and dishes by turns, each another, usable at the
        // level, for no more at an NPC than a part of the lowest stake.
        const food = of('weak').slice(6);
        assert.deepEqual(food.map((prize) => prize.kind), ['potion', 'dish', 'potion', 'dish']);
        assert.equal(new Set(food.map((prize) => prize.key)).size, 4);
        for (const { kind, key, count: pieces } of food) {
          const own = kind === 'potion' ? content.potionsById[key] : content.dishesById[key];
          const price = kind === 'potion' ? potionPrice(own, content) : content.pantryById[key].price;
          assert.equal(pieces, 1);
          assert.ok(own.level <= level && price <= goods.food.ofStake * lowest && !goods.food.never.includes(key), `${level} ${key} ${price}`);
        }
      }
    }
  });

  test('a character whose Rdzeń is still shut has prizes of before in place of the Odłamki', () => {
    const prizes = wheelPrizes(basisOf(150, { core: false }), 'zamkniety', '2027-01-02', content);
    assert.equal(prizes.length, 17);
    assert.ok(!prizes.some((prize) => prize.kind === 'shards'));
    assert.deepEqual([...Map.groupBy(prizes, (prize) => prize.tier)].map(([tier, list]) => [tier, list.length]), [['great', 1], ['good', 3], ['fair', 3], ['weak', 10]]);
    assert.ok(prizes.filter((prize) => prize.tier === 'fair' && prize.kind !== 'time').every((prize) => prize.kind === 'item' || prize.kind === 'material'));
  });

  test('the Wheel never stops on what only horseshoes buy, and is empty once the rest is won', () => {
    const prizes = wheelPrizes(basisOf(230), 'boski', '2027-01-02', content);
    const divine = prizes.length - 1;
    assert.deepEqual([prizes[divine].tier, prizes[divine].key], [SHOES_TIER, 'material:divine']);
    assert.ok(!prizesLeft({ prizes, won: [] }).includes(divine));
    const rest = prizes.map((_, index) => index).filter((index) => index !== divine);
    assert.deepEqual(prizesLeft({ prizes, won: rest }), []);
    const odds = wheelOdds(600, wheelStakes(230, 0, content), content);
    for (let i = 0; i < 200; i += 1) assert.equal(spinWheel({ prizes, won: rest }, odds, `boski:${i}`).win, false);
  });

  // The author's answer 4 (1.01.2027): ten horseshoes for a prize of his choice.
  test('a horseshoe for each free spin that gave nothing, never for a paid one; they stay from day to day, and more than ten may be kept', () => {
    const basis = basisOf(230);
    const start = wheelDay(null, basis, NOW, content);
    assert.equal(start.shoes, undefined);
    const nothing = { win: false, tier: null, prize: null };
    const once = wheelSpun(start, nothing, true);
    assert.deepEqual([once.shoes, once.free, once.won], [1, true, []]);
    // A tier with nothing left in it is an empty spin too.
    assert.equal(wheelSpun(start, { win: false, tier: 'great', prize: null }, true).shoes, 1);
    assert.deepEqual(wheelSpun(once, nothing, false), once, 'a paid one');
    const won = wheelSpun(start, { win: true, tier: 'weak', prize: 9 }, true);
    assert.deepEqual([won.shoes, won.free, won.won], [undefined, true, [9]]);
    // Kept over midnight, over days missed, and with a pool started anew.
    const kept = JSON.parse(JSON.stringify({ ...once, shoes: 11 }));
    for (const days of [1, 2, 30]) assert.deepEqual(wheelDay(kept, basis, NOW + days * 86400000, content), { day: casinoDay(NOW + days * 86400000, content).key, basis, won: [], shoes: 11 });
    assert.equal(wheelDay({ ...kept, basis: { ...basis, places: undefined } }, basis, NOW, content).shoes, 11);
    assert.equal(wheelSpun(wheelDay(kept, basis, NOW + 86400000, content), nothing, true).shoes, 12);
    // Nothing that is not a count of them.
    for (const shoes of [-1, 0, 1.5, '11', null]) assert.equal('shoes' in wheelDay({ ...kept, shoes }, basis, NOW, content), false, String(shoes));
  });

  test('ten horseshoes take any prize still in the pool but a mythic item; those over ten stay', () => {
    const basis = basisOf(230);
    const [plain, mythic] = [false, true].map((one) => ({ prizes: wheelPrizes(basis, 'podkowy', dayOf(one, basis, 'podkowy'), content), won: [] }));
    const fine = { shoes: 10, pool: plain, bagFree: 1 };
    for (const place of plain.prizes.keys()) assert.equal(shoesBlock(place, fine, content), null, String(place));
    assert.equal(shoesBlock(0, { ...fine, pool: mythic }, content).code, 'mythic_item');
    assert.ok(forShoes(mythic.prizes.find((prize) => prize.key === 'material:mythic'), content), 'a mythic material may be taken');
    for (const place of [-1, 19, 1.5, '1', null, undefined]) assert.equal(shoesBlock(place, fine, content).code, 'invalid_prize', String(place));
    assert.equal(shoesBlock(4, { ...fine, pool: { ...plain, won: [4] } }, content).code, 'prize_gone');
    assert.equal(shoesBlock(4, { ...fine, shoes: 9 }, content).code, 'not_enough_shoes');
    // Only an item needs a place in the bag.
    assert.equal(shoesBlock(0, { ...fine, bagFree: 0 }, content).code, 'bag_full');
    assert.equal(shoesBlock(2, { ...fine, bagFree: 0 }, content), null);
    const day = { day: '2026-11-03', basis, won: [3], free: true };
    assert.deepEqual(wheelTaken({ ...day, shoes: 10 }, 18, content), { ...day, won: [3, 18] });
    assert.deepEqual(wheelTaken({ ...day, shoes: 23 }, 0, content), { ...day, won: [3, 0], shoes: 13 });
  });

  // The code review (0.2.71): a request begun before midnight and done after
  // another one of the new day wrote the day before over the new day's Wheel.
  test("a Wheel kept for a later day stays when a request's clock is earlier", () => {
    const basis = basisOf(30);
    const tomorrow = wheelWon(wheelDay(null, basis, NOW + 86400000, content), 3);
    assert.equal(tomorrow.day, '2026-11-04');
    assert.deepEqual(wheelDay(JSON.parse(JSON.stringify(tomorrow)), { ...basis, level: 60 }, NOW, content), tomorrow);
  });
});

describe('the Salon Gier through the API', () => {
  const { server, call, db, signUp } = useServer({ SETTLEMENT: 'on' });
  let cookie;

  async function player(login, { level = 30, gold = 100000 } = {}) {
    const answer = await signUp(login);
    await call('POST', '/api/character', { cookie: answer.cookie, body: { name: login, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ?, class_level = ?, gold = ? WHERE name = ?').bind(level, level, gold, login).run();
    return answer.cookie;
  }

  beforeEach(async () => {
    cookie = await player('Gracz');
  });

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql} WHERE name = 'Gracz'`).bind(...binds).run();
  const row = async (name = 'Gracz') => (await db()).prepare('SELECT * FROM characters WHERE name = ?').bind(name).first();
  const stored = async (name = 'Gracz') => JSON.parse((await row(name)).settlement ?? '{}');
  const salon = async (who = cookie, stake = null) => (await call('GET', `/api/settlement/casino${stake === null ? '' : `?stake=${stake}`}`, { cookie: who })).data.casino;
  const ticket = (who = cookie, multiplier) => call('POST', '/api/settlement/casino/ticket', { cookie: who, ...(multiplier !== undefined && { body: { multiplier } }) });
  // Each names the day of the pool it has seen, as the page does.
  const spin = (stake, who = cookie, day = today().key) => call('POST', '/api/settlement/casino/spin', { cookie: who, body: { stake, day } });
  const freeSpin = (who = cookie, day = today().key) => call('POST', '/api/settlement/casino/spin', { cookie: who, body: { free: true, stake: 100, day } });
  const take = (prize, who = cookie, day = today().key) => call('POST', '/api/settlement/casino/shoes', { cookie: who, body: { prize, stake: 100, day } });
  // The day's Wheel kept in the Osada, changed.
  const wheelWith = async (more) => {
    const osada = await stored();
    await set('settlement = ?', JSON.stringify({ ...osada, casino: { ...osada.casino, ...more } }));
  };
  const run = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  const today = () => casinoDay(Date.now(), content);
  const all = async (sql) => (await (await db()).prepare(sql).all()).results;

  test("the Salon opens with the Osada: the Loteria, and the Wheel with the day's stakes, their chances and the day's one pool, kept for the day", async () => {
    await set('level = 19');
    const locked = await call('GET', '/api/settlement/casino', { cookie });
    assert.deepEqual([locked.status, locked.data.error.code], [403, 'locked']);
    await set('level = 30');
    const view = await salon();
    assert.deepEqual(view.lottery, {
      name: 'Loteria',
      how: casino.lottery.how,
      ticket: 50,
      base: 100,
      tickets: 0,
      pot: 100,
      // The tickets on sale (1453 A), each with its price and what it takes
      // when it wins with today's pot.
      multipliers: [
        { multiplier: 1, price: 50, win: 100 },
        { multiplier: 10, price: 500, win: 1000 },
        { multiplier: 100, price: 5000, win: 10000 },
      ],
      players: [],
      mine: false,
      myTicket: null,
      endsAt: today().endsAt,
      last: null,
    });
    const { wheel } = view;
    assert.deepEqual([wheel.stakes, wheel.stake, wheel.step, wheel.none, wheel.left], [[100, 200, 300, 400], 100, 100, { low: 0.7, high: 0.6 }, 15]);
    assert.deepEqual(
      wheel.tiers.map((tier) => [tier.id, tier.name, tier.names, tier.count]),
      [
        ['weak', 'Słaba', 'Słabe', 10],
        ['fair', 'Niezła', 'Niezłe', 3],
        ['good', 'Dobra', 'Dobre', 1],
        ['great', 'Świetna', 'Świetne', 1],
      ],
    );
    assert.deepEqual([wheel.day, wheel.free, wheel.shoes, wheel.need, wheel.from], [today().key, true, 0, 10, { goods: 100, mythic: 160, legendary: 120, divine: 200 }]);
    // The chances at each stake, the lowest's and the top's as in the data.
    assert.equal(wheel.odds.length, 4);
    assert.deepEqual([wheel.odds[0].none, ...wheel.odds[0].tiers.map((tier) => tier.chance)], [0.7, 0.24, 0.048, 0.009, 0.003]);
    assert.deepEqual([wheel.odds[3].none, ...wheel.odds[3].tiers.map((tier) => tier.chance)].map((chance) => Number(chance.toFixed(4))), [0.6, 0.11, 0.11, 0.08, 0.1]);
    assert.equal(wheel.prizes.length, 15);
    assert.deepEqual(
      wheel.prizes.map((prize) => prize.tier),
      ['great', 'good', 'fair', 'fair', 'fair', ...Array(10).fill('weak')],
    );
    assert.ok(wheel.prizes.every((prize) => !prize.won && prize.worth >= 0 && prize.name));
    assert.deepEqual([wheel.prizes[0].kind, wheel.prizes[1].kind, wheel.prizes[1].rarity], ['item', 'item', 'epic']);
    // Each item with its mark against the one worn, bound from the start.
    for (const { item } of wheel.prizes.filter((prize) => prize.kind === 'item')) assert.ok('verdict' in item && item.bound && item.wheel, item.name);
    for (const prize of wheel.prizes.filter((one) => one.kind === 'resource')) {
      assert.deepEqual([prize.count, prize.name], [150, content.resourcesById[prize.key].name]);
    }
    assert.equal(view.texts.announce, casino.texts.announce);
    // Another stake: the same pool, the stake shown.
    const higher = await salon(cookie, 300);
    assert.equal(higher.wheel.stake, 300);
    assert.deepEqual(higher.wheel.prizes, wheel.prizes);
    // A stake that is not one of the day's shows the lowest.
    for (const asked of [250, 5000, 'abc']) assert.equal((await salon(cookie, asked)).wheel.stake, 100);
    // The day's Wheel is kept in the Osada with the character as it was:
    // grown, it has the same stakes and pool until midnight.
    const kept = (await stored()).casino;
    assert.deepEqual([kept.day, kept.basis.level, kept.basis.classId, kept.won, kept.basis.places.length > 5], [today().key, 30, 'warrior', [], true]);
    await set('level = 60, class_level = 60');
    const later = await salon();
    assert.deepEqual([later.wheel.stakes, later.wheel.prizes], [wheel.stakes, wheel.prizes]);
    // Szczęsny stands among the residents.
    const host = (await call('GET', '/api/settlement', { cookie })).data.settlement.residents.find((resident) => resident.id === casino.resident);
    assert.equal(host.greeting, host.greetings[0]);
  });

  test('a ticket a day for 50 zł, into the pot, and the relation with Szczęsny grows', async () => {
    const bought = await ticket();
    assert.equal(bought.status, 200);
    assert.equal(bought.data.character.gold, 100000 - 50);
    assert.deepEqual(bought.data.ticket, { day: today().key, gold: 50, multiplier: 1 });
    assert.deepEqual([bought.data.casino.lottery.tickets, bought.data.casino.lottery.pot, bought.data.casino.lottery.mine], [1, 150, true]);
    // A ticket without a multiplier is ×1, and it takes the whole pot.
    assert.deepEqual(bought.data.casino.lottery.myTicket, { multiplier: 1, win: 150 });
    assert.equal((await stored()).relations[casino.resident], casino.relationGain);
    const again = await ticket();
    assert.deepEqual([again.status, again.data.error.code], [409, 'has_ticket']);
    assert.equal((await row()).gold, 100000 - 50);
    // Another character's ticket grows the same pot, and everyone sees who
    // plays today, in the order the tickets were bought, with their guilds'
    // tags (the author: "Dodaj do loterii możliwość dla gracza, żeby widzieć
    // kto bierze w niej udział").
    const other = await player('Ala');
    const second = (await ticket(other)).data.casino.lottery;
    assert.deepEqual([second.pot, second.players], [
      200,
      [
        { name: 'Gracz', guildTag: null, multiplier: 1 },
        { name: 'Ala', guildTag: null, multiplier: 1 },
      ],
    ]);
    assert.deepEqual((await salon()).lottery.players.map((one) => one.name), ['Gracz', 'Ala']);
    assert.deepEqual(await all('SELECT day FROM lottery_tickets ORDER BY character_id'), [{ day: today().key }, { day: today().key }]);
    // Without the gold, no ticket.
    const poor = await player('Ola', { gold: 49 });
    assert.equal((await ticket(poor)).data.error.code, 'not_enough_gold');
  });

  // 1453 A: "opcja wejścia wyższym losem, ale za to za zwielokrotnioną sumę
  // jeśli się wygra".
  test('a ticket ×10 for 500 zł and ×100 for 5000 zł: the pot grows by 50 zł for each, and each wins that many times the pot', async () => {
    const bought = await ticket(cookie, 10);
    assert.equal(bought.status, 200);
    assert.deepEqual(bought.data.ticket, { day: today().key, gold: 500, multiplier: 10 });
    assert.equal(bought.data.character.gold, 100000 - 500);
    assert.equal((await row()).gold, 100000 - 500);
    const mine = bought.data.casino.lottery;
    assert.deepEqual([mine.tickets, mine.pot, mine.mine, mine.myTicket], [1, 150, true, { multiplier: 10, win: 1500 }]);
    assert.deepEqual(mine.multipliers.map((one) => one.win), [150, 1500, 15000]);
    assert.equal((await stored()).relations[casino.resident], casino.relationGain);
    // One ticket a day, whatever its multiplier.
    const again = await ticket(cookie, 1);
    assert.deepEqual([again.status, again.data.error.code], [409, 'has_ticket']);
    // Only the data's multipliers.
    const other = await player('Ala');
    for (const multiplier of [0, 5, 1000, '10', -1, 2.5]) {
      const wrong = await ticket(other, multiplier);
      assert.deepEqual([wrong.status, wrong.data.error.code], [400, 'invalid_multiplier'], String(multiplier));
    }
    assert.equal((await row('Ala')).gold, 100000);
    // A ×100 grows the pot by 50 zł as any ticket, and its win grows with
    // every ticket after it.
    assert.equal((await ticket(other, 100)).status, 200);
    assert.equal((await row('Ala')).gold, 100000 - 5000);
    const third = await player('Ola');
    assert.equal((await ticket(third, 1)).status, 200);
    const view = await salon(other);
    assert.deepEqual([view.lottery.tickets, view.lottery.pot, view.lottery.myTicket], [3, 250, { multiplier: 100, win: 25000 }]);
    assert.deepEqual((await salon()).lottery.myTicket, { multiplier: 10, win: 2500 });
    assert.deepEqual(
      view.lottery.players.map((one) => [one.name, one.multiplier]),
      [
        ['Gracz', 10],
        ['Ala', 100],
        ['Ola', 1],
      ],
    );
    assert.deepEqual(await all('SELECT multiplier FROM lottery_tickets ORDER BY character_id'), [{ multiplier: 10 }, { multiplier: 100 }, { multiplier: 1 }]);
    // Without the gold for a ×100, no ticket and no gold gone.
    const poor = await player('Ewa', { gold: 4999 });
    assert.equal((await ticket(poor, 100)).data.error.code, 'not_enough_gold');
    assert.equal((await row('Ewa')).gold, 4999);
    assert.equal((await ticket(poor, 10)).status, 200);
    assert.equal((await row('Ewa')).gold, 4499);
  });

  test('two taps buy one ticket', async () => {
    const taps = await Promise.all([ticket(), ticket()]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    assert.equal((await row()).gold, 100000 - 50);
    assert.equal((await all('SELECT * FROM lottery_tickets')).length, 1);
    // Taps for tickets of different multipliers at once buy one of them,
    // paid once.
    const other = await player('Ala');
    const mixed = await Promise.all([ticket(other, 100), ticket(other, 10)]);
    assert.deepEqual(mixed.map((tap) => tap.status).sort(), [200, 409]);
    const { multiplier } = (await all(`SELECT multiplier FROM lottery_tickets WHERE character_id = ${(await row('Ala')).id}`))[0];
    assert.equal((await row('Ala')).gold, 100000 - 50 * multiplier);
  });

  test('at midnight the System draws once: the winner takes the whole pot, the Globalny hears it in Polish and the English channel in English', async () => {
    const others = { Ala: await player('Ala'), Ola: await player('Ola') };
    for (const who of [cookie, ...Object.values(others)]) assert.equal((await ticket(who)).status, 200);
    const { endsAt, key } = today();
    // Not before midnight.
    await run(endsAt - 60000);
    assert.deepEqual(await all('SELECT * FROM lottery_draws'), []);
    await run(endsAt + 30000);
    const draws = await all('SELECT day, tickets, pot, name FROM lottery_draws');
    assert.equal(draws.length, 1);
    const [draw] = draws;
    assert.deepEqual([draw.day, draw.tickets, draw.pot], [key, 3, 250]);
    assert.ok(['Gracz', 'Ala', 'Ola'].includes(draw.name));
    for (const name of ['Gracz', 'Ala', 'Ola']) assert.equal((await row(name)).gold, 100000 - 50 + (name === draw.name ? 250 : 0), name);
    assert.deepEqual(await all('SELECT * FROM lottery_tickets'), []);
    const text = `Loterię wygrała ${draw.name}: 250 zł.`;
    // 922 A: each channel in its own language, whatever the minute speaks.
    assert.deepEqual(await all('SELECT channel, text, system FROM chat_messages ORDER BY id'), [
      { channel: 'global', text, system: 1 },
      { channel: 'english', text: `${draw.name} won the Lottery: 250 gold.`, system: 1 },
    ]);
    // Once a day: the next minutes draw nothing more.
    await run(endsAt + 90000);
    await run(endsAt + 3600000);
    assert.equal((await all('SELECT * FROM lottery_draws')).length, 1);
    assert.equal((await row(draw.name)).gold, 100000 - 50 + 250);
    // The Salon shows the draw, and whose win it was.
    const cookies = { Gracz: cookie, ...others };
    const mine = (await salon(cookies[draw.name])).lottery.last;
    assert.deepEqual([mine.pot, mine.tickets, mine.name, mine.text, mine.own], [250, 3, draw.name, text, true]);
    const loser = Object.keys(cookies).find((name) => name !== draw.name);
    assert.equal((await salon(cookies[loser])).lottery.last.own, false);
    // The day drawn takes no more tickets, nor anyone's gold for one.
    const late = await ticket(cookies[loser]);
    assert.equal(late.status, 409);
    assert.equal((await row(loser)).gold, 100000 - 50);
  });

  test("the System's message in the chat: everyone's to read, nobody's to report or hide, and it keeps nobody from writing", async () => {
    const ala = await player('Ala');
    for (const who of [cookie, ala]) {
      assert.equal((await ticket(who)).status, 200);
      assert.equal((await call('POST', '/api/chat/rules', { cookie: who })).status, 200);
    }
    await run(today().endsAt + 30000);
    const [draw] = await all('SELECT name FROM lottery_draws');
    for (const who of [cookie, ala]) {
      const { messages } = (await call('GET', '/api/chat?channel=global', { cookie: who })).data;
      assert.deepEqual(
        messages.map(({ system, text, own }) => ({ system, text, own })),
        [{ system: true, text: `Loterię wygrała ${draw.name}: 200 zł.`, own: false }],
      );
      // It lights the chat for everyone, the winner too.
      assert.equal((await call('GET', '/api/chat/latest', { cookie: who })).data.latest, messages[0].id);
      assert.equal((await call('POST', '/api/chat/report', { cookie: who, body: { messageId: messages[0].id } })).data.error.code, 'system');
      assert.equal((await call('POST', '/api/chat/block', { cookie: who, body: { messageId: messages[0].id } })).data.error.code, 'system');
    }
    // The winner writes at once.
    const winner = draw.name === 'Gracz' ? cookie : ala;
    assert.equal((await call('POST', '/api/chat', { cookie: winner, body: { channel: 'global', text: 'Dziękuję!' } })).status, 201);
  });

  // 1453 A: the winning ticket takes the pot times its multiplier, and the
  // System says so.
  test('at midnight a ticket ×10 or ×100 that wins takes that many times the pot, and the chat and the Salon name its multiplier', async () => {
    const tickets = { Gracz: 10, Ala: 100, Ola: 1 };
    const cookies = { Gracz: cookie, Ala: await player('Ala'), Ola: await player('Ola') };
    for (const [name, multiplier] of Object.entries(tickets)) assert.equal((await ticket(cookies[name], multiplier)).status, 200);
    await run(today().endsAt + 30000);
    const [draw] = await all('SELECT day, tickets, pot, multiplier, name FROM lottery_draws');
    assert.deepEqual([draw.tickets, draw.pot, draw.multiplier], [3, 250, tickets[draw.name]]);
    const prize = 250 * draw.multiplier;
    for (const [name, multiplier] of Object.entries(tickets)) {
      assert.equal((await row(name)).gold, 100000 - 50 * multiplier + (name === draw.name ? prize : 0), name);
    }
    const gold = new Intl.NumberFormat('pl-PL').format(prize);
    const golden = new Intl.NumberFormat('en-GB').format(prize);
    const text = draw.multiplier > 1 ? `Loterię wygrała ${draw.name}: ${gold} zł losem ×${draw.multiplier}.` : `Loterię wygrała ${draw.name}: ${gold} zł.`;
    const english = draw.multiplier > 1 ? `${draw.name} won the Lottery: ${golden} gold with a ×${draw.multiplier} ticket.` : `${draw.name} won the Lottery: ${golden} gold.`;
    assert.deepEqual(await all('SELECT channel, text FROM chat_messages ORDER BY id'), [
      { channel: 'global', text },
      { channel: 'english', text: english },
    ]);
    const last = (await salon(cookies[draw.name])).lottery.last;
    assert.deepEqual([last.pot, last.multiplier, last.prize, last.text, last.own], [250, draw.multiplier, prize, text, true]);
    // Each multiplier's words, whoever won: a draw of a ticket ×10 written
    // down as the System says it.
    await (await db()).prepare("UPDATE lottery_draws SET multiplier = 10, name = 'Dobromira', appearance = 'female'").run();
    assert.equal((await salon()).lottery.last.text, 'Loterię wygrała Dobromira: 2500 zł losem ×10.');
    await (await db()).prepare("UPDATE lottery_draws SET multiplier = 100, name = 'Bogumił', appearance = 'male'").run();
    assert.deepEqual(
      [(await salon()).lottery.last.text, (await salon()).lottery.last.prize],
      [`Loterię wygrał Bogumił: ${new Intl.NumberFormat('pl-PL').format(25000)} zł losem ×100.`, 25000],
    );
  });

  test('no ticket, no draw, and nothing carries over', async () => {
    await run(today().endsAt + 30000);
    assert.deepEqual(await all('SELECT * FROM lottery_draws'), []);
    assert.deepEqual(await all('SELECT * FROM chat_messages'), []);
    assert.deepEqual((await salon()).lottery.last, null);
  });

  test("the Wheel: one of the day's stakes, gone whatever comes, and a win takes a prize of the day's pool until it is empty", async () => {
    const before = await salon();
    assert.equal((await spin(0)).status, 400);
    for (const stake of [50, 150, 500, '100', null]) assert.equal((await spin(stake)).data.error.code, 'invalid_stake', String(stake));
    await set('gold = 399');
    assert.equal((await spin(400)).data.error.code, 'not_enough_gold');
    await set('gold = 1000000');
    const start = await row();
    const items = (await all('SELECT COUNT(*) AS count FROM items WHERE slot IS NULL')).at(0).count;
    const tiers = new Set(before.wheel.tiers.map((tier) => tier.id));
    // At the top stake, where the best prizes come likeliest.
    let view = before.wheel;
    let spins = 0;
    let wins = 0;
    let last = null;
    while (spins < 400) {
      const answer = await spin(400);
      if (answer.status !== 200) {
        last = answer;
        break;
      }
      spins += 1;
      const { spin: result, casino: now } = answer.data;
      assert.deepEqual([result.stake, now.wheel.stake], [400, 400]);
      assert.ok(result.tier === null || tiers.has(result.tier), String(result.tier));
      if (result.win) {
        wins += 1;
        assert.equal(result.prize.tier, result.tier);
        assert.equal(now.wheel.left, 15 - wins);
      } else if (result.tier) {
        // It stopped on a tier with nothing left in the pool.
        assert.ok(view.prizes.every((prize) => prize.tier !== result.tier || prize.won), result.tier);
      }
      view = now.wheel;
    }
    assert.equal(wins, 15);
    assert.deepEqual([last.status, last.data.error.code], [409, 'empty']);
    const after = await salon();
    assert.equal(after.wheel.left, 0);
    assert.ok(after.wheel.prizes.every((prize) => prize.won));
    const end = await row();
    assert.equal(end.gold, 1000000 - 400 * spins);
    // The items in the bag as from a trade, the materials as bought ones (the
    // Encyklopedia leaves both out), the resources in the camp.
    const won = before.wheel.prizes;
    const wonItems = won.filter((prize) => prize.kind === 'item');
    const bag = await all('SELECT data FROM items WHERE slot IS NULL ORDER BY id');
    assert.equal(bag.length - items, wonItems.length);
    for (const { data } of bag.slice(items)) {
      const { traded, bound, wheel: fromWheel } = JSON.parse(data);
      assert.deepEqual([traded, bound, fromWheel], [1, true, true]);
    }
    const held = JSON.parse(end.materials);
    const foreign = JSON.parse(end.foreign_stacks);
    const wanted = {};
    for (const prize of won.filter((one) => one.kind === 'material')) wanted[prize.key] = (wanted[prize.key] ?? 0) + prize.count;
    for (const [key, count] of Object.entries(wanted)) {
      assert.equal(held[key], count, key);
      assert.equal(foreign[`material:${key}`], count, key);
    }
    const resources = JSON.parse(end.resources);
    const had = JSON.parse(start.resources ?? '{}');
    const gained = {};
    for (const prize of won.filter((one) => one.kind === 'resource')) gained[prize.key] = (gained[prize.key] ?? 0) + prize.count;
    for (const [key, count] of Object.entries(gained)) assert.equal(resources[key], (had[key] ?? 0) + count, key);
    // The pool is gone at every stake.
    assert.equal((await spin(100)).data.error.code, 'empty');
  });

  test('two taps with the gold for one spin spin once, and taps at once never pay without a spin nor win a prize twice', async () => {
    await salon();
    await set('gold = 100');
    const taps = await Promise.all([spin(100), spin(100)]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    assert.equal((await row()).gold, 0);
    // With gold for all: each spin that goes through pays its stake, once.
    await set('gold = 100000');
    const more = await Promise.all([spin(100), spin(400), spin(400), spin(200)]);
    assert.ok(more.every((tap) => tap.status === 200 || tap.status === 409), JSON.stringify(more.map((tap) => tap.status)));
    const done = [...taps, ...more].filter((tap) => tap.status === 200);
    const paid = done.slice(1).reduce((sum, tap) => sum + tap.data.spin.stake, 0);
    assert.equal((await row()).gold, 100000 - paid);
    const { won } = (await stored()).casino;
    assert.equal(won.length, done.filter((tap) => tap.data.spin.win).length);
    assert.equal(new Set(won).size, won.length);
  });

  test('one free spin a day at the lowest stake: no gold taken, the day keeps it used, two taps spin once', async () => {
    const view = await salon();
    assert.equal(view.wheel.free, true);
    await set('gold = 0');
    const taps = await Promise.all([freeSpin(), freeSpin()]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    const done = taps.find((tap) => tap.status === 200).data;
    assert.deepEqual([done.spin.free, done.spin.stake, done.casino.wheel.free], [true, 100, false]);
    assert.equal((await row()).gold, 0);
    assert.equal((await stored()).casino.free, true);
    // One that gave nothing leaves a horseshoe, and one that won does not.
    assert.deepEqual([done.spin.shoe, done.casino.wheel.shoes, (await stored()).casino.shoes ?? 0], [!done.spin.win, done.spin.win ? 0 : 1, done.spin.win ? 0 : 1]);
    const again = await freeSpin();
    assert.deepEqual([again.status, again.data.error.code], [409, 'free_used']);
    // A paid spin still takes its stake.
    await set('gold = 300');
    assert.equal((await spin(100)).status, 200);
    assert.equal((await row()).gold, 200);
    // A new day brings the free spin back.
    const kept = (await stored()).casino;
    await set('settlement = ?', JSON.stringify({ ...(await stored()), casino: { ...kept, day: '2026-01-01' } }));
    assert.equal((await salon()).wheel.free, true);
  });

  test('a full bag waits while an item is in the pool; a new day brings a new Wheel', async () => {
    const view = await salon();
    const { id } = await row();
    const places = bagCapacity(campLevels({}, Date.now(), content), content);
    const item = generateItem({ baseId: 'sword', level: 30, rarityId: 'unique' }, createRng('plecak'), content);
    const database = await db();
    await database.batch(Array.from({ length: places }, () => database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify(item))));
    const full = await salon();
    assert.deepEqual([full.wheel.itemLeft, full.wheel.bagFree], [true, 0]);
    assert.equal((await spin(100)).data.error.code, 'bag_full');
    // No item left: the Wheel turns with a full bag.
    const itemPlaces = view.wheel.prizes.map((prize, index) => (prize.kind === 'item' ? index : null)).filter((index) => index !== null);
    const kept = (await stored()).casino;
    await set('settlement = ?', JSON.stringify({ ...(await stored()), casino: { ...kept, won: itemPlaces } }));
    assert.equal((await salon()).wheel.itemLeft, false);
    assert.equal((await spin(100)).status, 200);
    // The next day's Wheel is new, with nothing won, and the character as it is.
    await set('level = 60, class_level = 60');
    await set('settlement = ?', JSON.stringify({ ...(await stored()), casino: { ...kept, day: '2026-01-01', won: view.wheel.prizes.map((_, index) => index) } }));
    const fresh = await salon();
    assert.deepEqual([fresh.wheel.left, fresh.wheel.prizes.length, fresh.wheel.stakes.at(-1)], [15, 15, 900]);
    const next = (await stored()).casino;
    assert.deepEqual([next.day, next.basis.level, next.won], [today().key, 60, []]);
  });

  // What the character puts on makes another place its weakest, which must
  // not change the pool under the player's finger.
  test('the pool stays as first seen till midnight, whatever the character puts on', async () => {
    const before = (await salon()).wheel;
    const place = before.prizes[0].item.slot;
    const { id } = await row();
    const better = generateItem({ baseId: before.prizes[0].item.base, level: 30, rarityId: 'mythic' }, createRng('lepszy'), content);
    await (await db()).prepare('DELETE FROM items WHERE character_id = ? AND slot = ?').bind(id, place).run();
    await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)').bind(id, place, JSON.stringify(better)).run();
    const after = (await salon()).wheel;
    const names = (wheel) => wheel.prizes.map((prize) => `${prize.tier} ${prize.name} ${prize.count ?? ''}`);
    assert.deepEqual(names(after), names(before));
    assert.equal(after.prizes[0].item.slot, place);
    // What is better than the one worn is marked anew all the same.
    assert.notEqual(after.prizes[0].item.verdict, 'better');
    // The next day's pool is for the place that is the weakest by then.
    await wheelWith({ day: '2026-01-01' });
    assert.notEqual((await salon()).wheel.prizes[0].item.slot, place);
  });

  test('a spin and a prize for horseshoes name the day of the pool: another one is refused, and a page from before 0.8.130 is asked to reload', async () => {
    await salon();
    await wheelWith({ shoes: 10 });
    for (const [path, body] of [['spin', { stake: 100 }], ['spin', { free: true, stake: 100 }], ['shoes', { prize: 3, stake: 100 }]]) {
      const post = (more) => call('POST', `/api/settlement/casino/${path}`, { cookie, body: { ...body, ...more } });
      for (const day of ['2026-11-03', null, 20270102]) {
        const other = await post({ day });
        assert.deepEqual([other.status, other.data.error.code], [409, 'new_day'], `${path} ${day}`);
      }
      const old = await post({});
      assert.deepEqual([old.status, old.data.error.code, old.data.error.message], [409, 'old_page', 'Koło Fortuny się zmieniło. Odśwież stronę, a zobaczysz nową pulę.']);
    }
    // Nothing was spent.
    const { casino: kept } = await stored();
    assert.deepEqual([(await row()).gold, kept.free, kept.won, kept.shoes], [100000, undefined, [], 10]);
    // The words an open page of before reads are still there, or it would not draw the Salon.
    const { texts } = await salon();
    for (const key of ['wheelAbout', 'wheelPoolAbout', 'wheelFreeAbout']) assert.equal(typeof texts[key], 'string', key);
  });

  test('on the day of 0.8.130 a Wheel kept without its places starts its pool anew, whole, and the free spin used stays used', async () => {
    await salon();
    const { casino: kept } = await stored();
    const { places, core, ...before } = kept.basis;
    await wheelWith({ basis: before, won: [0, 1, 2], free: true });
    const { wheel } = await salon();
    assert.deepEqual([wheel.left, wheel.free, wheel.prizes.some((prize) => prize.won)], [15, false, false]);
    assert.deepEqual((await stored()).casino.basis.places, places);
    assert.equal((await spin(100)).status, 200);
  });

  // Every kind of a prize of the Wheel, taken one by one, so each is paid for certain.
  test('each prize of a pool goes where it belongs: items to the bag, the rest to the character, out of the Encyklopedia', async () => {
    await set("level = 230, class_level = 230, core = '{\"open\":true,\"shards\":7}', time_points = 40, gold = 0");
    // A day whose great prize is no mythic item, which horseshoes do not take.
    const { id } = await row();
    await salon();
    const { basis } = (await stored()).casino;
    const day = dayOf(false, basis, `${id}:casino`);
    await wheelWith({ day, shoes: 200 });
    const { wheel } = await salon();
    assert.deepEqual([wheel.day, wheel.prizes.length, wheel.left, wheel.shoes], [day, 19, 18, 200]);
    const kinds = new Set(wheel.prizes.map((prize) => prize.kind));
    assert.deepEqual([...kinds].sort(), ['item', 'material', 'pantry', 'potion', 'shards', 'time']);
    const had = await row();
    const bag = async () => (await all(`SELECT data FROM items WHERE slot IS NULL AND character_id = ${id} ORDER BY id`)).map((one) => JSON.parse(one.data));
    const items = (await bag()).length;
    const held = (one) => JSON.parse(one ?? '{}');
    const sums = { materials: {}, potions: {}, pantry: {} };
    let [time, shards] = [0, 0];
    for (const [index, prize] of wheel.prizes.entries()) {
      const answer = await take(index, cookie, day);
      assert.equal(answer.status, 200, JSON.stringify(answer.data.error));
      assert.deepEqual([answer.data.taken.name, answer.data.casino.wheel.shoes, answer.data.casino.wheel.prizes[index].won], [prize.name, 200 - 10 * (index + 1), true]);
      if (prize.kind === 'time') time += prize.count;
      if (prize.kind === 'shards') shards += prize.count;
      const column = { material: 'materials', potion: 'potions', pantry: 'pantry' }[prize.kind];
      if (column) sums[column][prize.key] = (sums[column][prize.key] ?? 0) + prize.count;
      const again = await take(index, cookie, day);
      assert.deepEqual([again.status, again.data.error.code], [409, 'prize_gone']);
    }
    const now = await row();
    assert.deepEqual([now.gold, now.time_points, held(now.core).shards, held(now.core).open], [0, 40 + time, 7 + shards, true]);
    assert.deepEqual([time, shards], [60, 26]);
    const names = { materials: 'material', potions: 'potion', pantry: 'pantry' };
    for (const [column, gained] of Object.entries(sums)) {
      for (const [key, count] of Object.entries(gained)) {
        assert.equal(held(now[column])[key], (held(had[column])[key] ?? 0) + count, key);
        assert.equal(held(now.foreign_stacks)[`${names[column]}:${key}`], (held(had.foreign_stacks)[`${names[column]}:${key}`] ?? 0) + count, key);
      }
    }
    assert.deepEqual(sums.materials, { 'material:mythic': 1, 'material:legendary': 2, 'material:divine': 1 });
    const won = (await bag()).slice(items);
    assert.deepEqual(won.map((item) => [item.rarity, item.level, item.bound, item.wheel, item.traded]), [['legendary', 230, true, true, 1], ['epic', 230, true, true, 1]]);
    // All but the divine one: nothing to spin for.
    assert.deepEqual([(await salon()).wheel.left, (await spin(500, cookie, day)).data.error.code], [0, 'empty']);
  });

  test('a horseshoe comes with each empty free spin, also one that stops on a prize already won, and never with a paid one', async () => {
    const { wheel } = await salon();
    // The great prize alone left, which 3 free spins in 1000 stop on.
    const won = wheel.prizes.map((_, index) => index).slice(1);
    await wheelWith({ won });
    let empty = 0;
    for (let i = 0; i < 12; i += 1) {
      await wheelWith({ free: undefined });
      const answer = await freeSpin();
      assert.equal(answer.status, 200);
      const { spin: result, casino: now } = answer.data;
      if (result.win) return;
      empty += 1;
      assert.deepEqual([result.shoe, now.wheel.shoes, now.wheel.free], [true, empty, false]);
    }
    assert.equal((await stored()).casino.shoes, 12);
    for (let i = 0; i < 5; i += 1) {
      const answer = await spin(100);
      if (answer.status !== 200) break;
      assert.deepEqual([answer.data.spin.shoe, answer.data.casino.wheel.shoes], [false, 12]);
    }
    // A new day keeps them.
    await wheelWith({ day: '2026-01-01' });
    assert.deepEqual([(await salon()).wheel.shoes, (await salon()).wheel.free], [12, true]);
  });

  test('ten horseshoes take one prize, two taps at once too; the eleventh stays, nine are too few, and a mythic item is not for them', async () => {
    await salon();
    await wheelWith({ shoes: 9 });
    assert.deepEqual([(await take(3)).status, (await take(3)).data.error.code], [409, 'not_enough_shoes']);
    await wheelWith({ shoes: 11 });
    const taps = await Promise.all([take(3), take(3)]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    let kept = (await stored()).casino;
    assert.deepEqual([kept.won, kept.shoes], [[3], 1]);
    // With enough for two, two taps on two prizes: each that goes through takes its ten and its prize.
    await wheelWith({ shoes: 20 });
    const two = await Promise.all([take(4), take(5)]);
    const through = two.filter((tap) => tap.status === 200).length;
    kept = (await stored()).casino;
    assert.ok(through >= 1);
    assert.deepEqual([kept.won.length, kept.shoes ?? 0], [1 + through, 20 - 10 * through]);
    // A tap of a spin and one for the horseshoes at once: neither is lost nor done twice.
    await wheelWith({ shoes: 10, won: [], free: undefined });
    const gold = (await row()).gold;
    const both = await Promise.all([spin(100), take(6)]);
    kept = (await stored()).casino;
    const [spun, took] = both.map((tap) => tap.status === 200);
    assert.ok(spun || took);
    assert.deepEqual([(await row()).gold, kept.shoes ?? 0], [gold - (spun ? 100 : 0), took ? 0 : 10]);
    assert.equal(kept.won.length, (took ? 1 : 0) + (spun && both[0].data.spin.win ? 1 : 0));
    assert.equal(new Set(kept.won).size, kept.won.length);
    for (const prize of [15, -1, '0', null, 1.5]) assert.deepEqual([(await take(prize)).status, (await take(prize)).data.error.code], [400, 'invalid_prize'], String(prize));
    // A day with a mythic item.
    const day = dayOf(true, kept.basis, `${(await row()).id}:casino`);
    await wheelWith({ day, won: [], shoes: 30 });
    assert.deepEqual([(await salon()).wheel.prizes[0].rarity, (await salon()).wheel.prizes[0].onlyWon], [MYTHIC, true]);
    const refused = await take(0, cookie, day);
    assert.deepEqual([refused.status, refused.data.error.code, (await stored()).casino.shoes], [409, 'mythic_item', 30]);
  });

  test('with a full bag horseshoes still take what needs no place in it', async () => {
    const { wheel } = await salon();
    await wheelWith({ shoes: 20 });
    const { id } = await row();
    const item = JSON.stringify(generateItem({ baseId: 'sword', level: 30, rarityId: 'unique' }, createRng('plecak'), content));
    const database = await db();
    await database.batch(Array.from({ length: bagCapacity(campLevels({}, Date.now(), content), content) }, () => database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, item)));
    assert.equal((await take(0)).data.error.code, 'bag_full');
    const other = wheel.prizes.findIndex((prize) => prize.kind !== 'item');
    assert.equal((await take(other)).status, 200);
  });

  // An item made to measure stays with the account for good (casino.js, itemPrize): otherwise a
  // great prize would sell for more than it takes to win it.
  test('an item of the Wheel cannot be sold to a player nor unbound in the Komora Czasu', async () => {
    await set('level = 60, class_level = 60');
    await salon();
    await wheelWith({ shoes: 10 });
    assert.equal((await take(0)).status, 200);
    const [{ id }] = await all("SELECT id FROM items WHERE slot IS NULL AND json_extract(data, '$.wheel') = 1");
    const offer = await call('POST', '/api/market/list', { cookie, body: { kind: 'item', itemId: id, startPrice: 100, buyNow: 300 } });
    assert.deepEqual([offer.status, offer.data.error.code], [409, 'item_bound']);
    const chamber = await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'chamber-put', itemId: id } });
    assert.deepEqual([chamber.status, chamber.data.error.code], [409, 'wheel']);
    assert.equal((await all(`SELECT id FROM items WHERE id = ${id}`)).length, 1);
  });

  test("in the simplified mode a prize's window asks for its Moc, for the character and its companions", async () => {
    await set(`prefs = '{"simple":true}'`);
    await salon();
    const power = (prize, day = today().key) => call('GET', `/api/settlement/casino/power?prize=${prize}&day=${day}`, { cookie });
    const { status, data } = await power(0);
    assert.equal(status, 200);
    assert.ok(data.power && typeof data.power.change === 'number' && data.companions, JSON.stringify(data).slice(0, 200));
    const material = (await salon()).wheel.prizes.findIndex((prize) => prize.kind !== 'item');
    for (const prize of [material, 40, 'x']) assert.equal((await power(prize)).data.error.code, 'invalid_prize', String(prize));
    assert.equal((await power(0, '2026-11-03')).data.error.code, 'new_day');
  });

  test('a character that goes takes its ticket along', async () => {
    assert.equal((await ticket()).status, 200);
    assert.equal((await call('DELETE', '/api/me', { cookie, body: { login: 'Gracz' } })).status, 200);
    assert.deepEqual(await all('SELECT * FROM lottery_tickets'), []);
    // The draw finds nothing.
    await run(today().endsAt + 30000);
    assert.deepEqual(await all('SELECT * FROM lottery_draws'), []);
  });

  // The Jednoręki bandyta (#350, bandit.test.js): a spin of `lines` lines at
  // `stake` gold each.
  const pull = (stake, lines, who = cookie) => call('POST', '/api/settlement/casino/bandit', { cookie: who, body: { stake, lines } });

  test("the Jednoręki bandyta: the stakes per line at the character's level, 1, 3 or 5 lines; each spin takes the stake on every line and gives its winning lines' prizes", async () => {
    await set('level = 100, gold = 0');
    const { bandit } = await salon();
    const stakes = banditStakes(100, content);
    assert.deepEqual(bandit.stakes, stakes);
    assert.deepEqual([bandit.lineChoices, bandit.lines, bandit.reels], [casino.bandit.lineChoices, casino.bandit.lines, casino.bandit.reels]);
    assert.deepEqual(
      bandit.symbols.map((one) => [one.monster, one.pays, one.wild]),
      casino.bandit.symbols.map((one) => [one.monster, one.pays, one.wild === true]),
    );
    assert.equal(bandit.symbols.find((one) => one.wild).name, 'Żmij');
    assert.deepEqual([bandit.hit, bandit.back], [banditHitChance(content), banditReturn(content)]);
    // The rule with both numbers goes by its id: the iPhone app has it on the page, not in the window.
    assert.match(bandit.how.find(({ id }) => id === 'odds').text, /\{chance\}%.*\{back\} zł/);
    // Only the character's stakes, 1, 3 or 5 lines, and the gold for the
    // stake on every line.
    for (const stake of [0, 15, stakes.at(-1) * 2, '10', null]) {
      const answer = await pull(stake, 1);
      assert.deepEqual([answer.status, answer.data.error.code], [400, 'invalid_stake'], String(stake));
    }
    for (const lines of [0, 2, 4, 6, '5', null]) {
      const answer = await pull(10, lines);
      assert.deepEqual([answer.status, answer.data.error.code], [400, 'invalid_lines'], String(lines));
    }
    await set('gold = 49');
    const short = await pull(10, 5);
    assert.deepEqual([short.status, short.data.error.code], [409, 'not_enough_gold']);
    assert.equal((await row()).gold, 49);
    // A hundred spins at 100 zł on each of 5 lines.
    await set('gold = 1000000');
    let gold = 1000000;
    let won = 0;
    for (let index = 0; index < 100; index += 1) {
      const answer = await pull(100, 5);
      assert.equal(answer.status, 200);
      const { bandit: spin, character } = answer.data;
      assert.deepEqual([spin.stake, spin.lines, spin.total], [100, 5, 500]);
      // The window the reels stopped on goes with the answer (#443).
      assert.deepEqual(spin.window, banditWindow(spin.stops, content));
      assert.deepEqual(spin.wins, banditWins(spin.window, 5, content));
      assert.equal(
        spin.win,
        spin.wins.reduce((sum, line) => sum + line.pays * 100, 0),
      );
      gold += spin.win - 500;
      if (spin.win > 0) won += 1;
      assert.equal(character.gold, gold);
    }
    assert.equal((await row()).gold, gold);
    assert.ok(won > 0);
  });

  test('taps at once on the Jednoręki bandyta: each spin that goes through takes its stake and gives its win once, and none takes gold without a spin', async () => {
    await salon();
    await set('level = 100, gold = 500');
    const taps = await Promise.all([pull(100, 5), pull(100, 5)]);
    assert.ok(
      taps.every((tap) => tap.status === 200 || tap.status === 409),
      JSON.stringify(taps.map((tap) => tap.status)),
    );
    const net = (done) => done.reduce((sum, tap) => sum + tap.data.bandit.win - tap.data.bandit.total, 0);
    const first = taps.filter((tap) => tap.status === 200);
    assert.ok(first.length >= 1);
    assert.equal((await row()).gold, 500 + net(first));
    // With gold for all.
    await set('gold = 100000');
    const more = await Promise.all([pull(10, 1), pull(20, 3), pull(50, 5), pull(100, 1)]);
    assert.ok(
      more.every((tap) => tap.status === 200 || tap.status === 409),
      JSON.stringify(more.map((tap) => tap.status)),
    );
    assert.equal((await row()).gold, 100000 + net(more.filter((tap) => tap.status === 200)));
  });
});
