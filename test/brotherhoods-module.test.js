// The Bractwa module, its first part (#366; DECISIONS.md, „Moduł Bractw:
// plan przyjęty do budowy”): the standings Brat at 3000 points and Mistrz
// at 6000 past Przyjaciel (1788 C; Siostra and Mistrzyni for a woman), the
// ranks every 1000 points from 2400 on (1788 A, 1813), the perks and the
// rewards of the two new standings (1812). Only where BROTHERHOODS is on:
// elsewhere the Osada is as before it, and the residents' relations keep
// their five standings everywhere.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  brotherhoodPerk,
  brotherhoodPerks,
  brotherhoodRank,
  brotherhoodStandingOf,
  brotherhoodStandings,
  herbalistStock,
  offerLimit,
  rankGoods,
  standingName,
  standingOf,
  standingReward,
  standingRewardsDue,
  tanneryRarest,
  withBrotherhoodsModule,
} from '../src/engine/index.js';
import { content as built } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// The content as the server has it with BROTHERHOODS on, and off.
const { brotherhoodsModule, ...before } = built.settlement;
const withModule = { ...built, settlement: withBrotherhoodsModule(built.settlement) };
const without = { ...built, settlement: before };
const { brotherhoods } = built.settlement;

describe('the Bractwa module in the engine', () => {
  test('without it the brotherhoods keep the five standings, and their perks and rewards stop at Przyjaciel', () => {
    assert.deepEqual(
      brotherhoodStandings(without).map((one) => one.id),
      ['stranger', 'acquaintance', 'regular', 'trusted', 'friend'],
    );
    assert.equal(brotherhoodStandingOf(10000, without).id, 'friend');
    assert.equal(brotherhoodPerk('herbYield', { herbalists: 10000 }, without), brotherhoodPerk('herbYield', { herbalists: 1400 }, without));
    assert.equal(standingRewardsDue('merchants', 10000, 4, without), null);
    assert.equal(brotherhoodRank(10000, without), 0);
    assert.equal(rankGoods(10000, without), 0);
    // The data without the module stays as it is.
    assert.equal(withBrotherhoodsModule(before), before);
  });

  test('Brat at 3000 points and Mistrz at 6000 past Przyjaciel, Siostra and Mistrzyni for a woman (1788 C)', () => {
    const standings = brotherhoodStandings(withModule);
    assert.deepEqual(
      standings.map((one) => [one.id, one.points]),
      [
        ['stranger', 0],
        ['acquaintance', 50],
        ['regular', 250],
        ['trusted', 700],
        ['friend', 1400],
        ['brother', 3000],
        ['master', 6000],
      ],
    );
    assert.equal(brotherhoodStandingOf(2999, withModule).id, 'friend');
    const brother = brotherhoodStandingOf(3000, withModule);
    assert.deepEqual([brother.id, brother.index, brother.next.id, brother.toNext], ['brother', 5, 'master', 3000]);
    const master = brotherhoodStandingOf(100000, withModule);
    assert.deepEqual([master.id, master.next, master.toNext], ['master', null, 0]);
    assert.deepEqual(
      standings.slice(4).map((one) => [standingName(one, false), standingName(one, true)]),
      [
        ['Przyjaciel', 'Przyjaciel'],
        ['Brat', 'Siostra'],
        ['Mistrz', 'Mistrzyni'],
      ],
    );
  });

  test('the residents’ relations keep their five standings, and the Targowisko no more offers past Przyjaciel', () => {
    assert.equal(standingOf(10000, withModule).id, 'friend');
    assert.equal(withModule.settlement.standings.length, 5);
    assert.equal(offerLimit({ merchants: 10000 }, withModule), offerLimit({ merchants: 1400 }, withModule));
    const merchants = brotherhoods.find((one) => one.id === 'merchants');
    const offers = (index) => brotherhoodPerks(merchants, index, withModule).find((perk) => perk.startsWith('Na Targowisku'));
    assert.equal(offers(6), offers(4));
  });

  test('the perks grow past Przyjaciel as in 1812', () => {
    // Przyjaciel → Brat → Mistrz.
    const expected = {
      herbYield: [0.2, 0.25, 0.3],
      brewFaster: [0.2, 0.25, 0.3],
      potionFights: [2, 3, 4],
      anvilDiscount: [0.2, 0.25, 0.3],
      workshopFaster: [0.2, 0.25, 0.3],
      workshopLuck: [0.04, 0.05, 0.06],
      materialDrops: [0.2, 0.25, 0.3],
      rareOdds: [0.2, 0.25, 0.3],
      tanneryPremium: [0.08, 0.1, 0.12],
      marketFee: [0.002, 0.001, 0],
      wandererItems: [5, 6, 7],
      auctionHours: [48, 60, 72],
    };
    const perks = Object.keys(withModule.settlement.brotherhoodPerks).filter((id) => id !== '$comment');
    assert.deepEqual(perks.toSorted(), Object.keys(expected).toSorted());
    for (const [id, numbers] of Object.entries(expected)) {
      const { brotherhood } = withModule.settlement.brotherhoodPerks[id];
      assert.deepEqual(
        [1400, 3000, 6000].map((points) => brotherhoodPerk(id, { [brotherhood]: points }, withModule)),
        numbers,
        id,
      );
      // Another brotherhood's reputation gives none of it.
      const other = brotherhoods.find((one) => one.id !== brotherhood).id;
      assert.equal(brotherhoodPerk(id, { [other]: 6000 }, withModule), brotherhoodPerk(id, {}, withModule), id);
    }
  });

  test('the panel says what Brat and Mistrz add, and nothing more at Mistrz', () => {
    for (const brotherhood of brotherhoods) {
      const atFriend = brotherhoodPerks(brotherhood, 4, withModule);
      const atBrother = brotherhoodPerks(brotherhood, 5, withModule);
      assert.ok(atBrother.some((perk) => !atFriend.includes(perk)), brotherhood.id);
      assert.equal(atBrother.length, atFriend.length, brotherhood.id);
    }
    const herbalists = brotherhoods.find((one) => one.id === 'herbalists');
    assert.ok(brotherhoodPerks(herbalists, 6, withModule).includes('Zielarstwo zbiera 30% więcej ziół'));
  });

  test('the rewards of Brat and Mistrz: 8 and 12 Punktów Systemu and the gifts of 1812', () => {
    for (const brotherhood of brotherhoods) {
      assert.deepEqual(
        [5, 6].map((index) => standingReward(brotherhood.id, index, withModule).systemPoints),
        [8, 12],
      );
    }
    assert.deepEqual(standingReward('merchants', 5, withModule).gold, 10000);
    assert.deepEqual(standingReward('merchants', 6, withModule).gold, 20000);
    assert.deepEqual(standingReward('smiths', 5, withModule).parts, { bloodstone: 10 });
    assert.deepEqual(standingReward('smiths', 6, withModule).parts, { 'star-shard': 5 });
    const rarest = tanneryRarest(3000, withModule);
    assert.equal(rarest, tanneryRarest(1400, withModule));
    assert.deepEqual(standingReward('hunters', 5, withModule).materials, { [rarest]: 20 });
    assert.deepEqual(standingReward('hunters', 6, withModule).materials, { [rarest]: 25 });
    // The herbs Przyjaciel put on Jagna's shelf, 30 and 40 of each.
    const standings = withModule.settlement.standings;
    const shelf = (index) => herbalistStock(standings[index].points, 1, withModule).herbs.map((herb) => herb.id);
    const top = shelf(4).filter((id) => !shelf(3).includes(id));
    assert.ok(top.length > 0);
    assert.deepEqual(standingReward('herbalists', 5, withModule).herbs, Object.fromEntries(top.map((id) => [id, 30])));
    assert.deepEqual(standingReward('herbalists', 6, withModule).herbs, Object.fromEntries(top.map((id) => [id, 40])));
    // The standings below stay as they were.
    for (const brotherhood of brotherhoods) {
      for (let index = 1; index <= 4; index += 1) {
        assert.deepEqual(standingReward(brotherhood.id, index, withModule), standingReward(brotherhood.id, index, without), `${brotherhood.id} ${index}`);
      }
    }
    // Brat and Mistrz waiting together, after Przyjaciel taken.
    const due = standingRewardsDue('merchants', 6000, 4, withModule);
    assert.deepEqual([due.standings, due.systemPoints, due.gold], [[5, 6], 20, 30000]);
    assert.equal(standingRewardsDue('merchants', 6000, 6, withModule), null);
  });

  test('a rank every 1000 points from 2400 on, without end, 2% more goods each (1788 A, 1813)', () => {
    assert.deepEqual(
      [0, 1400, 2399, 2400, 3399, 3400, 6000, 10400].map((points) => brotherhoodRank(points, withModule)),
      [0, 0, 0, 1, 1, 2, 4, 9],
    );
    assert.equal(rankGoods(2399, withModule), 0);
    assert.equal(rankGoods(3400, withModule), 0.04);
    assert.equal(rankGoods(10400, withModule), 0.18);
  });
});

describe('the Bractwa module through the API', () => {
  for (const on of [true, false]) {
    describe(on ? 'with BROTHERHOODS on' : 'with BROTHERHOODS off', () => {
      const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', ...(on && { BROTHERHOODS: 'on' }) });
      let cookie;

      const start = async (appearance) => {
        ({ cookie } = await signUp(appearance === 'female' ? 'Siostra' : 'Brat'));
        await call('POST', '/api/character', { cookie, body: { name: appearance === 'female' ? 'Wiesława' : 'Wiesław', classId: 'warrior', appearance } });
        await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, tutorial = NULL').run();
      };
      const repute = async (reputation, rewarded) =>
        (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ reputation, ...(rewarded && { rewarded }) })).run();
      const panel = async (id) => (await call('GET', '/api/settlement', { cookie })).data.settlement.brotherhoods.find((one) => one.id === id);
      const row = async () => (await db()).prepare('SELECT * FROM characters').first();

      test('the standing, the rank and the reward past Przyjaciel', async () => {
        await start('male');
        await repute({ merchants: 3400 }, { merchants: 4 });
        const merchants = await panel('merchants');
        if (!on) {
          assert.deepEqual([merchants.standing.id, merchants.standing.next, merchants.rank, merchants.reward], ['friend', null, 0, null]);
          return;
        }
        assert.deepEqual([merchants.standing.id, merchants.standing.name, merchants.standing.next.name, merchants.standing.toNext, merchants.rank], ['brother', 'Brat', 'Mistrz', 2600, 2]);
        assert.deepEqual(merchants.reward.standings, ['Brat']);
        const gold = (await row()).gold;
        const points = (await row()).system_points;
        const taken = await call('POST', '/api/settlement/brotherhoods/reward', { cookie, body: { brotherhood: 'merchants' } });
        assert.equal(taken.status, 200, JSON.stringify(taken.data));
        assert.equal((await row()).gold, gold + 10000);
        assert.equal((await row()).system_points, points + 8);
        assert.equal(JSON.parse((await row()).settlement).rewarded.merchants, 5);
      });

      test('a woman is Siostra and Mistrzyni', async () => {
        await start('female');
        await repute({ hunters: 6000 }, { hunters: 4 });
        const hunters = await panel('hunters');
        if (!on) {
          assert.equal(hunters.standing.name, 'Przyjaciel');
          return;
        }
        assert.deepEqual([hunters.standing.name, hunters.standing.next], ['Mistrzyni', null]);
        assert.deepEqual(hunters.reward.standings, ['Siostra', 'Mistrzyni']);
      });
    });
  }
});
