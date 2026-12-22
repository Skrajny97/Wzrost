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
  achievementFact,
  achievementOf,
  bookOf,
  brotherhoodPerk,
  brotherhoodPerks,
  brotherhoodRank,
  brotherhoodStandingOf,
  brotherhoodStandings,
  buyCeiling,
  buyoutPrice,
  claimChapter,
  contractOpen,
  contractsOf,
  contractValue,
  craftTable,
  exchangeParts,
  giftsOf,
  giftValue,
  greenhouseStore,
  herbalistStock,
  herbsPerHour,
  mastersOf,
  materialPrice,
  offerLimit,
  openChapters,
  orderFloor,
  orderPrice,
  partPrice,
  playerCombatant,
  questPeriod,
  rankGoods,
  rollUpgrade,
  saleGold,
  shopBuilding,
  shorterRest,
  simulateHunt,
  stackKey,
  standingName,
  standingOf,
  standingReward,
  standingRewardsDue,
  talesOf,
  talesWaiting,
  tanneryPremium,
  tanneryRarest,
  titleOf,
  TRIAL_NEEDS,
  trialFor,
  upgradeChance,
  waitingAchievements,
  withBrotherhoodsModule,
  worldBossChest,
  worldBossChestPlan,
} from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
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
      // The other professions' since 3045 A.
      cropYield: [0.1, 0.12, 0.15],
      mineralYield: [0.2, 0.25, 0.3],
      jewelsFaster: [0.2, 0.25, 0.3],
      fishYield: [0.2, 0.25, 0.3],
      cookFaster: [0.2, 0.25, 0.3],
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

  test('a rank’s share more goes into the Szklarnia’s herbs, the Stół rozbiórki’s parts and the explorations’ gold', () => {
    // The Szklarnia: as many herbs a day as its hours of gathering give.
    const levels = Object.fromEntries(built.buildings.map((building) => [building.id, 10]));
    const herb = built.herbs[0];
    const store = (more) => greenhouseStore(levels, { herb: herb.id, since: 0 }, 50, 3600000, built, more);
    assert.ok(store(0));
    assert.ok(Math.abs(store(0.04).perDay - store(0).perDay * 1.04) < 1e-9);
    assert.ok(Math.abs(herbsPerHour(herb, 50, built, 0.04) - herbsPerHour(herb, 50, built) * 1.04) < 1e-9);
    // The Stół rozbiórki: its chance of an extra part for each part made.
    assert.ok(Math.abs(craftTable(levels, built, 0.04).bonusChance - craftTable(levels, built).bonusChance - 0.04) < 1e-9);
    // The explorations: gold of the fights and the finds, the same draws.
    const calm = { ...built, balance: { ...built.balance, monsters: { ...built.balance.monsters, huntCurve: [], newestPlace: null } } };
    const character = { classId: 'warrior', level: 25, xp: 0, classLevel: 25, classXp: 0, points: {}, position: built.classesById.warrior.position };
    let plain = 0;
    let more = 0;
    for (let index = 0; index < 10; index += 1) {
      const hunt = { character, equipped: [], name: 'Kupiec', areaId: 'boar-thicket', minutes: 60, seed: `gold-${index}` };
      plain += simulateHunt(hunt, calm).gold;
      more += simulateHunt({ ...hunt, goldMore: 0.1 }, calm).gold;
    }
    assert.ok(plain > 0);
    assert.ok(more > plain * 1.08 && more < plain * 1.11, `${more} vs ${plain}`);
  });
});

describe('the masters’ tales in the engine (1800 A, 2244–2248)', () => {
  const masters = mastersOf(withModule);
  const all = new Set(Object.values(TRIAL_NEEDS));
  const herbalists = (points, extra = {}) => ({ reputation: { herbalists: points }, ...extra });

  test('four masters of seven chapters, one a standing, the gifts in the chapters of Brat and Mistrz', () => {
    assert.deepEqual(
      masters.map((one) => [one.id, one.brotherhood, one.chapters.length]),
      [
        ['wiesna', 'herbalists', 7],
        ['twardosz', 'smiths', 7],
        ['jarogniew', 'hunters', 7],
        ['sobieslawa', 'merchants', 7],
      ],
    );
    assert.deepEqual(new Set(masters.map((one) => one.brotherhood)), new Set(brotherhoods.map((one) => one.id)));
    for (const master of masters) {
      assert.deepEqual(master.chapters.map((chapter) => Boolean(chapter.gift)), [false, false, false, false, false, true, true], master.id);
      // Each trial's count is in its text, as the player reads it.
      for (const chapter of master.chapters) assert.ok(chapter.trial.text.replace(/\s/g, '').includes(String(chapter.trial.count)) || chapter.trial.fact === 'huntMinutes', chapter.id);
    }
    const reputation = withModule.settlement.brotherhoodsModule.chapterReputation;
    assert.deepEqual([reputation[0], reputation.at(-1)], [25, 300]);
    assert.ok(reputation.every((points, index) => index === 0 || points > reputation[index - 1]));
    assert.deepEqual(giftsOf({ masters: { wiesna: { done: 7 }, twardosz: { done: 7 }, jarogniew: { done: 7 }, sobieslawa: { done: 7 } } }, withModule).length, 8);
  });

  test('a chapter opens at its standing and its trial counts from then on', () => {
    // Nothing is open before a look.
    assert.equal(talesOf(herbalists(0), { herbs: 100 }, withModule)[0].opened, false);
    const opened = openChapters(herbalists(0), { herbs: 100 }, all, withModule, 5);
    assert.deepEqual(opened.wiesna, { done: 0, open: { fact: 'herbs', base: 100, at: 5 } });
    // Every master's first chapter opens at Obcy.
    assert.deepEqual(Object.keys(opened), ['wiesna', 'twardosz', 'jarogniew', 'sobieslawa']);
    const stored = herbalists(0, { masters: opened });
    // An open chapter opens no second time.
    assert.equal(openChapters(stored, { herbs: 500 }, all, withModule, 9), null);
    const at = (feats) => talesOf(stored, feats, withModule)[0];
    assert.deepEqual([at({ herbs: 100 }).progress, at({ herbs: 115 }).progress, at({ herbs: 115 }).ready], [0, 15, false]);
    assert.deepEqual([at({ herbs: 120 }).progress, at({ herbs: 120 }).ready, at({ herbs: 400 }).progress], [20, true, 20]);
    assert.equal(talesWaiting(stored, { herbs: 119 }, withModule), false);
    assert.equal(talesWaiting(stored, { herbs: 120 }, withModule), true);
  });

  test('a trial whose profession is not open yet counts hours on explorations instead', () => {
    const opened = openChapters(herbalists(0), {}, new Set(), withModule, 0);
    assert.deepEqual(opened.wiesna.open, { fact: 'huntMinutes', base: 0, fallback: true, at: 0 });
    const tale = talesOf(herbalists(0, { masters: opened }), { huntMinutes: 90 }, withModule)[0];
    assert.deepEqual([tale.trial.text, tale.trial.count, tale.progress, tale.ready], ['Spędź na wyprawach 2 godziny.', 120, 90, false]);
    // The first chapters of Jarogniew and Sobiesława need nothing more.
    assert.deepEqual([opened.jarogniew.open.fact, opened.sobieslawa.open.fact], ['monsters', 'orders']);
    assert.equal(trialFor(1, masters[1].chapters[1], new Set(['herbalism']), withModule).text, 'Spędź na wyprawach 2 godziny.');
    assert.equal(trialFor(1, masters[1].chapters[1], new Set(['mining']), withModule).text, masters[1].chapters[1].trial.text);
  });

  test('„Odbierz” gives the chapter’s reputation, and the next chapter opens only at its standing', () => {
    const stored = herbalists(0, { masters: openChapters(herbalists(0), { herbs: 0 }, all, withModule, 0) });
    assert.equal(claimChapter(stored, 'wiesna', { herbs: 19 }, all, withModule, 1), null);
    const claimed = claimChapter(stored, 'wiesna', { herbs: 20 }, all, withModule, 1);
    assert.deepEqual([claimed.reputation, claimed.chapter.id, claimed.gift, claimed.next.reputation.herbalists], [25, 'mint', null, 25]);
    // Znajomy comes at 50 points: the second chapter waits for it.
    assert.deepEqual(claimed.next.masters.wiesna, { done: 1 });
    const tale = talesOf(claimed.next, { herbs: 20 }, withModule)[0];
    assert.deepEqual([tale.index, tale.reached, tale.opened, tale.ready], [1, false, false, false]);
    // The other masters' chapters stay as they were.
    assert.deepEqual(claimed.next.masters.jarogniew, stored.masters.jarogniew);
    // At 50 points it opens, counting the potions from then on.
    const later = openChapters({ ...claimed.next, reputation: { herbalists: 50 } }, { herbs: 20, potions: 3 }, all, withModule, 2);
    assert.deepEqual(later.wiesna, { done: 1, open: { fact: 'potions', base: 3, at: 2 } });
    // A chapter whose reward its claim reached opens the next at once.
    const friend = herbalists(1400, { masters: { wiesna: { done: 3, open: { fact: 'harvests', base: 0, at: 0 } } } });
    const next = claimChapter(friend, 'wiesna', { harvests: 3, herbs: 40 }, all, withModule, 7);
    assert.deepEqual([next.reputation, next.next.masters.wiesna], [100, { done: 4, open: { fact: 'herbs', base: 40, at: 7 } }]);
  });

  test('the gifts of Brat and Mistrz, and the Księga Bractw of the chapters read', () => {
    const brother = herbalists(3000, { masters: { wiesna: { done: 5, open: { fact: 'potions', base: 0, at: 0 } } } });
    const claimed = claimChapter(brother, 'wiesna', { potions: 20 }, all, withModule, 1);
    assert.deepEqual([claimed.reputation, claimed.gift.id, claimed.gift.name], [200, 'rue-wreath', 'Wianek z ruty']);
    assert.deepEqual(giftsOf(claimed.next, withModule), ['rue-wreath']);
    // Mistrz comes at 6000: the last chapter waits for it.
    assert.equal(talesOf(claimed.next, { potions: 20 }, withModule)[0].reached, false);
    const book = bookOf(brother, withModule);
    assert.deepEqual(book[0].chapters.map((one) => one.id), ['mint', 'sickle', 'goats', 'kupala', 'zorka', 'rue']);
    assert.deepEqual(book[1].chapters, []);
    // All seven done: nothing more to count.
    const all7 = talesOf({ reputation: { herbalists: 9000 }, masters: { wiesna: { done: 7 } } }, {}, withModule)[0];
    assert.deepEqual([all7.chapter, all7.ready], [null, false]);
  });

  test('without the module there are no masters: nothing opens and nothing waits', () => {
    const friend = { reputation: { herbalists: 9000 }, masters: { wiesna: { done: 5, open: { fact: 'potions', base: 0, at: 0 } } } };
    assert.deepEqual(mastersOf(without), []);
    assert.equal(openChapters({ reputation: {} }, {}, all, without, 0), null);
    assert.equal(talesWaiting(friend, { potions: 100 }, without), false);
    assert.equal(talesWaiting(friend, { potions: 100 }, withModule), true);
  });
});

describe('the masters’ gifts in the engine (1812)', () => {
  const allDone = { masters: { wiesna: { done: 7 }, twardosz: { done: 7 }, jarogniew: { done: 7 }, sobieslawa: { done: 7 } } };

  test('each gift gives its effect once its chapter is claimed, and nothing without the module', () => {
    const effects = ['restShorter', 'potionPower', 'tableParts', 'upgradeChance', 'wantedReward', 'worldBossReward', 'sellPrice', 'explorationGold'];
    assert.deepEqual(
      Object.fromEntries(effects.map((effect) => [effect, giftValue(allDone, effect, withModule)])),
      { restShorter: 0.15, potionPower: 0.15, tableParts: 0.1, upgradeChance: 0.03, wantedReward: 0.25, worldBossReward: 0.15, sellPrice: 0.1, explorationGold: 0.05 },
    );
    // Brat's chapter gives the first gift, Mistrz's the second.
    assert.deepEqual(
      [5, 6, 7].map((done) => [giftValue({ masters: { wiesna: { done } } }, 'restShorter', withModule), giftValue({ masters: { wiesna: { done } } }, 'potionPower', withModule)]),
      [[0, 0], [0.15, 0], [0.15, 0.15]],
    );
    assert.deepEqual([giftValue(allDone, 'restShorter', without), giftValue(null, 'sellPrice', withModule), giftValue(allDone, 'anything', withModule)], [0, 0, 0]);
    // Each gift's text names its number, as the player reads it.
    for (const master of mastersOf(withModule)) {
      for (const { gift } of master.chapters.filter((chapter) => chapter.gift)) {
        const number = gift.effect === 'upgradeChance' ? `+${Math.round(gift.value * 100)} pkt` : `${Math.round(gift.value * 100)}%`;
        assert.ok(gift.text.includes(number), gift.id);
      }
    }
  });

  test('Wianek z ruty: the rest 15% shorter, at the Ognisko’s pace and after its change', () => {
    // How long the same HP take at the pace `now` against the pace `was`.
    const shorter = (now, was) => (1 + was) / (1 + now);
    const rest = shorterRest({ bonus: 0.5 }, 0.15);
    assert.ok(Math.abs(shorter(rest.bonus, 0.5) - 0.85) < 1e-9);
    const changed = shorterRest({ bonus: 0, change: { at: 7, bonus: 0.2 } }, 0.15);
    assert.equal(changed.change.at, 7);
    assert.ok(Math.abs(shorter(changed.bonus, 0) - 0.85) < 1e-9 && Math.abs(shorter(changed.change.bonus, 0.2) - 0.85) < 1e-9);
    assert.deepEqual(shorterRest({ bonus: 0.3 }, 0), { bonus: 0.3 });
    // Never shorter than a tenth.
    assert.ok(Math.abs(shorter(shorterRest({ bonus: 0 }, 2).bonus, 0) - 0.1) < 1e-9);
  });

  test('Zielnik Wiesny: the healing and mana potions 15% stronger, on top of Mądrość', () => {
    const { character, equipped } = typicalCharacter('warrior', 40, withModule);
    const unit = (one) => playerCombatant({ character: one, equipped, name: 'Wiesław' }, withModule);
    const stronger = (bonus) => Math.round(((1 + (bonus ?? 0)) * 1.15 - 1) * 10000) / 10000;
    assert.equal(unit({ ...character, potionPower: 0.15 }).potionBonus, stronger(unit(character).potionBonus));
    const wise = { ...character, points: { ...character.points, wisdom: (character.points.wisdom ?? 0) + 400 } };
    assert.ok(unit(wise).potionBonus > 0);
    assert.equal(unit({ ...wise, potionPower: 0.15 }).potionBonus, stronger(unit(wise).potionBonus));
  });

  test('Znak Twardosza: 3 points more chance on every upgrade, never past certain', () => {
    const { chances } = withModule.balance.upgrades;
    assert.deepEqual([upgradeChance(4, withModule, 1, 0.03), upgradeChance(1, withModule, 1, 0.03), upgradeChance(1, withModule, 1.1, 0.03)], [Math.round((chances[3] + 0.03) * 10000) / 10000, Math.round((chances[0] + 0.03) * 10000) / 10000, 1]);
    assert.equal(upgradeChance(4, withModule), chances[3]);
    // A roll between the two chances fails without it and succeeds with it.
    const rng = { chance: (share) => share >= chances[3] + 0.02 };
    assert.equal(rollUpgrade({ upgrade: 3 }, rng, withModule).result, 'failure');
    assert.deepEqual(rollUpgrade({ upgrade: 3 }, rng, withModule, { plus: 0.03 }), { result: 'success', upgrade: 4 });
  });

  test('Róg Jarogniewa: the Postrach Krainy’s chest 15% bigger, the same chest without it', () => {
    const chest = { region: 'silent-wilds', level: 160, classId: 'archer', classLevel: 170, wornSlots: ['weapon'], damage: 1500, part: 1000, fallen: true, lastBlow: true, seed: 'chest' };
    const plain = worldBossChestPlan(chest, withModule);
    const horn = worldBossChestPlan({ ...chest, more: 0.15 }, withModule);
    assert.deepEqual(worldBossChestPlan({ ...chest, more: 0 }, withModule), plain);
    assert.ok(Math.abs(horn.gold / plain.gold - 1.15) < 0.02, `${horn.gold} ${plain.gold}`);
    assert.deepEqual([horn.ordinary, horn.bundles], [Math.round(plain.ordinary * 1.15), Math.round(plain.bundles * 1.15)]);
    assert.ok(horn.elite >= plain.elite && horn.champion >= plain.champion && horn.itemChance >= plain.itemChance);
    const opened = worldBossChest({ ...chest, more: 0.15 }, withModule);
    assert.equal(opened.gold, horn.gold);
    assert.equal(Object.values(opened.materials).reduce((sum, count) => sum + count, 0), horn.elite + horn.champion + horn.ordinary);
    assert.deepEqual(worldBossChest({ ...chest, more: 0 }, withModule), worldBossChest(chest, withModule));
  });

  test('Bursztynowa pieczęć keeps the rule that no resident buys for more than the cheapest one sells', () => {
    // The scrapper's price with the Skup złomu at its top and the seal is at
    // most this much above the ceiling the residents' prices start from
    // (buyCeiling), below every margin they sell at.
    const top = withModule.buildings.filter((building) => building.effect.kind === 'sellPrice').reduce((sum, building) => sum + building.effect.perLevel * building.maxLevel, 0);
    const above = (1 + top + giftValue(allDone, 'sellPrice', withModule)) / (1 + top);
    const { market, herbalist, tannery, relationDiscount } = withModule.settlement;
    const cheapest = Math.min(market.merchant.margin * market.merchant.swing[0], herbalist.sell.margin * (1 - Math.max(...relationDiscount)), tannery.sell.margin * (1 - Math.max(...relationDiscount)));
    assert.ok(above < cheapest, `${above} ${cheapest}`);
  });
});

describe('the Kontrakty Kupców and the titles in the engine (2250)', () => {
  const at = (merchants) => ({ merchants });
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ${expected}`);
  const titled = { ...withModule, achievements: { ...built.achievements, groups: [...built.achievements.groups, withModule.settlement.brotherhoodsModule.achievements] } };

  test('four contracts, each from a standing in the Kompania Kupców, none without the module', () => {
    const standings = brotherhoodStandings(withModule);
    assert.deepEqual(
      contractsOf(withModule).map((one) => [one.id, standings[one.standing].name]),
      [
        ['buyout', 'Znajomy'],
        ['order', 'Stały klient'],
        ['caravan', 'Zaufany'],
        ['exchange', 'Przyjaciel'],
      ],
    );
    assert.deepEqual(['buyout', 'order', 'caravan', 'exchange'].map((id) => contractOpen(at(250), id, withModule)), [true, true, false, false]);
    assert.deepEqual([contractOpen(at(49), 'buyout', withModule), contractOpen(at(1400), 'exchange', withModule)], [false, true]);
    // Another brotherhood's standing opens none, and without the module none.
    assert.equal(contractOpen({ herbalists: 6000 }, 'buyout', withModule), false);
    assert.deepEqual([contractsOf(without), contractOpen(at(6000), 'buyout', without)], [[], false]);
    assert.deepEqual([contractValue(at(700), 'caravan', withModule), contractValue(at(699), 'caravan', withModule), contractValue(at(6000), 'caravan', without)], [0.05, 0, 0]);
  });

  test('the Kontrakt skupu pays 10% more, a part never more than the orders pay for it', () => {
    near(buyoutPrice({ kind: 'material', key: 'material:rare' }, 100, withModule), 110);
    const part = { kind: 'part', key: built.parts[0].id };
    const ceiling = buyCeiling(part, withModule);
    near(buyoutPrice(part, ceiling / 2, withModule), (ceiling / 2) * 1.1);
    assert.equal(buyoutPrice(part, ceiling, withModule), ceiling);
  });

  test('the Kompania never pays as much as anyone sells for: its best price is below Gościwit’s cheapest, its own and the counter’s', () => {
    // What the Garbarnia pays at its best: the Skup złomu at its top with the
    // Bursztynowa pieczęć, Wszebor's top premium with the Łowcy's top perk.
    const allDone = { masters: Object.fromEntries(withModule.settlement.brotherhoodsModule.masters.map((master) => [master.id, { done: 7 }])) };
    const skup = withModule.buildings.filter((building) => building.effect.kind === 'sellPrice').reduce((sum, building) => sum + building.effect.perLevel * building.maxLevel, 0);
    const bonus = skup + giftValue(allDone, 'sellPrice', withModule);
    const premium = Math.max(...withModule.settlement.tannery.premium) + Math.max(...withModule.settlement.brotherhoodPerks.tanneryPremium.byStanding);
    const { margin, swing } = withModule.settlement.market.merchant;
    for (const rarity of withModule.rarities) {
      const good = { kind: 'material', key: stackKey(withModule.materials[0].id, rarity.id) };
      const best = buyoutPrice(good, materialPrice(rarity.id, withModule) * (1 + bonus) * (1 + premium), withModule);
      assert.ok(best < buyCeiling(good, withModule) * margin * swing[0], `${rarity.id} ${best}`);
      assert.ok(best < orderFloor(good, withModule), `${rarity.id} ${best}`);
    }
    const shop = shopBuilding(withModule);
    for (const part of withModule.parts) {
      const good = { kind: 'part', key: part.id };
      const best = buyoutPrice(good, Number.MAX_SAFE_INTEGER, withModule);
      assert.ok(best < partPrice(part.id, shop.maxLevel, withModule), `${part.id} ${best}`);
      assert.ok(best < orderFloor(good, withModule), `${part.id} ${best}`);
    }
  });

  test('the Kontrakt na zamówienie: the average price and half more, rounded up, never below Gościwit’s cheapest', () => {
    const herb = { kind: 'herb', key: built.herbs[0].id };
    const floor = orderFloor(herb, withModule);
    const { margin, swing } = withModule.settlement.market.merchant;
    assert.equal(floor, Math.ceil(buyCeiling(herb, withModule) * margin * swing[0]));
    assert.deepEqual([orderPrice(herb, null, withModule), orderPrice(herb, 0, withModule)], [null, null]);
    assert.equal(orderPrice(herb, floor * 10, withModule), floor * 15);
    assert.equal(orderPrice(herb, floor * 10 + 0.3, withModule), Math.ceil((floor * 10 + 0.3) * 1.5));
    assert.equal(orderPrice(herb, 1, withModule), floor);
    // A mineral of Górnictwo: the scrapper and the orders pay for it.
    for (const mineral of withModule.minerals) {
      const good = { kind: 'mineral', key: mineral.id };
      assert.ok(buyCeiling(good, withModule) >= mineral.price, mineral.id);
      assert.ok(orderFloor(good, withModule) > buyCeiling(good, withModule), mineral.id);
    }
  });

  test('the Kontrakt wymienny: 3 parts for a material, none without the module', () => {
    assert.deepEqual([exchangeParts(1, withModule), exchangeParts(5, withModule), exchangeParts(5, without)], [3, 15, 0]);
  });

  test('the titles of Brat and Mistrz count each brotherhood’s reputation, Siostra and Mistrzyni for a woman', () => {
    const titles = withModule.settlement.brotherhoodsModule.achievements.list;
    assert.equal(titles.length, 8);
    assert.ok(titles.every((one) => one.count === 'brotherhood' && Object.keys(one.reward).length === 0));
    const master = achievementOf('hunters-master', titled);
    assert.equal(achievementFact(master), 'brotherhood:hunters');
    const waiting = waitingAchievements({ 'brotherhood:hunters': 6000, 'brotherhood:herbalists': 2999 }, {}, titled).map((one) => one.id);
    assert.deepEqual(
      waiting.filter((id) => titles.some((one) => one.id === id)),
      ['hunters-brother', 'hunters-master'],
    );
    assert.deepEqual([titleOf(master, 'male'), titleOf(master, 'female'), titleOf(achievementOf('herbalists-brother', titled), 'female')], ['Mistrz Łowców', 'Mistrzyni Łowców', 'Siostra Zielarzy']);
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

      test('the ranks as an exploration and a gathering set out: Łowcy materials, Kupcy gold, Zielarze herbs', async () => {
        await start('male');
        await repute({ hunters: 3400, merchants: 3400, herbalists: 3400 });
        const options = async () => JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
        const area = built.regions[0].areas?.[0]?.id ?? built.areas[0].id;
        const started = await call('POST', '/api/hunts', { cookie, body: { areaId: area, minutes: 30 } });
        assert.equal(started.status, 201, JSON.stringify(started.data));
        // Brat's 25% and two ranks' 4%, or Przyjaciel's 20% without the
        // module; Kupcy's gold with the Kontrakt karawanowy's 5% of Zaufany.
        assert.deepEqual([(await options()).materialsMore, (await options()).goldMore], on ? [0.29, 0.09] : [0.2, undefined]);
        await (await db()).prepare('DELETE FROM activities').run();
        const gathered = await call('POST', '/api/professions/gather', { cookie, body: { herbs: [built.herbs[0].id], minutes: 60 } });
        assert.equal(gathered.status, 201, JSON.stringify(gathered.data));
        assert.equal((await options()).more, on ? 0.29 : 0.2);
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

      test('the masters’ chapters: a look opens them, the trial counts from then on, „Odbierz” gives the reputation', async () => {
        await start('male');
        const feats = (value) => db().then((one) => one.prepare('UPDATE characters SET feats = ?').bind(JSON.stringify(value)).run());
        const stored = async () => JSON.parse((await row()).settlement);
        const claim = (master) => call('POST', '/api/brotherhoods/chapter', { cookie, body: { master } });
        const waiting = async () => (await call('GET', '/api/character', { cookie })).data.character.settlementWaiting;
        await feats({ herbs: 7 });
        await repute({ herbalists: 0 });
        const look = await call('GET', '/api/brotherhoods', { cookie });
        if (!on) {
          // Without the module there is no Teren Bractw, and the Osada's look
          // opens no chapter.
          assert.equal(look.status, 404);
          assert.equal((await claim('wiesna')).status, 404);
          await call('GET', '/api/settlement', { cookie });
          assert.equal((await stored()).masters, undefined);
          return;
        }
        assert.equal(look.status, 200, JSON.stringify(look.data));
        const { masters } = look.data.brotherhoods;
        assert.deepEqual(masters.map((one) => [one.id, one.done, one.chapters]), [['wiesna', 0, 7], ['twardosz', 0, 7], ['jarogniew', 0, 7], ['sobieslawa', 0, 7]]);
        const first = masters[0].chapter;
        assert.deepEqual([first.title, first.trial.text, first.trial.count, first.trial.progress, first.reputation, first.ready], ['Mięta czy melisa', 'Zbierz 20 ziół.', 20, 0, 25, false]);
        assert.match(first.scene, /^Wiesna wysypuje na stół/);
        assert.deepEqual((await stored()).masters.wiesna.open, { fact: 'herbs', base: 7, at: (await stored()).masters.wiesna.open.at });
        assert.equal((await claim('wiesna')).data.error.code, 'trial_not_done');
        assert.equal((await claim('nobody')).data.error.code, 'no_master');
        // 20 herbs gathered since: the dot at the Osada, and „Odbierz”.
        await feats({ herbs: 27 });
        assert.equal(await waiting(), true);
        const claimed = await claim('wiesna');
        assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
        assert.deepEqual([claimed.data.claimed.title, claimed.data.claimed.reputation, claimed.data.claimed.gift], ['Mięta czy melisa', 25, null]);
        assert.match(claimed.data.claimed.scene, /^Wiesna wysypuje na stół/);
        assert.equal((await stored()).reputation.herbalists, 25);
        assert.deepEqual((await stored()).masters.wiesna, { done: 1 });
        // The second chapter waits for Znajomy, its scene unread.
        const next = claimed.data.brotherhoods.masters[0];
        assert.deepEqual([next.done, next.chapter.index, next.chapter.reached, next.chapter.scene, next.chapter.standing.name], [1, 1, false, null, 'Znajomy']);
        assert.deepEqual(claimed.data.brotherhoods.book.map((page) => [page.master, page.chapters.map((one) => one.title)]), [
          ['wiesna', ['Mięta czy melisa']],
          ['twardosz', ['Obcęgi']],
          ['jarogniew', ['Cicho']],
          ['sobieslawa', ['Cudzy towar']],
        ]);
        assert.equal(await waiting(), false);
        assert.equal((await claim('wiesna')).status, 409);
        // At Znajomy the Osada's look opens it, counting from then on.
        await (await db()).prepare("UPDATE characters SET settlement = json_set(settlement, '$.reputation.herbalists', 50)").run();
        await feats({ herbs: 27, potions: 4 });
        await call('GET', '/api/settlement', { cookie });
        assert.deepEqual([(await stored()).masters.wiesna.done, (await stored()).masters.wiesna.open.fact, (await stored()).masters.wiesna.open.base], [1, 'potions', 4]);
      });

      test('the Świat: the glade for the page, the Teren Bractw’s dot apart from the Osada’s, the seats’ words', async () => {
        await start('male');
        const glade = (await call('GET', '/api/content')).data.brotherhoodsGlade;
        const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
        if (!on) {
          // Without the module the Osada's tab stays as it was.
          assert.equal(glade, null);
          const plain = await character();
          assert.deepEqual(['brotherhoodsWaiting' in plain, 'osadaWaiting' in plain], [false, false]);
          return;
        }
        // Each seat named after its master's, with the master for its chapter.
        assert.deepEqual(
          glade.places.map((one) => [one.id, one.name, one.master ?? null]),
          [
            ['hunting-ground', 'Łowisko', null],
            ['hunters', 'Strażnica Łowców', 'jarogniew'],
            ['merchants', 'Faktoria Kompanii', 'sobieslawa'],
            ['circle', 'Krąg Bractw', null],
            ['herbalists', 'Ogród Zielarzy', 'wiesna'],
            ['smiths', 'Huta Kowali', 'twardosz'],
          ],
        );
        await (await db()).prepare('UPDATE characters SET feats = ?').bind(JSON.stringify({ herbs: 3 })).run();
        await repute({ herbalists: 0 });
        const look = await call('GET', '/api/brotherhoods', { cookie });
        // The seat's words say the chapters give reputation too.
        assert.match(look.data.brotherhoods.panel.how, /rozdziały opowieści mistrza/);
        assert.deepEqual([(await character()).brotherhoodsWaiting, (await character()).osadaWaiting], [false, false]);
        // Wiesna's first trial done: the Teren Bractw's dot, not the Osada's own, and the tab's.
        await (await db()).prepare('UPDATE characters SET feats = ?').bind(JSON.stringify({ herbs: 23 })).run();
        const ready = await character();
        assert.deepEqual([ready.brotherhoodsWaiting, ready.osadaWaiting, ready.settlementWaiting], [true, false, true]);
      });

      test('a trial counts what the character can do: below Górnictwo’s level, hours on explorations', async () => {
        await start('male');
        await (await db()).prepare('UPDATE characters SET level = 20, class_level = 20, settlement = ?').bind(JSON.stringify({ reputation: { smiths: 50 }, masters: { twardosz: { done: 1 } } })).run();
        const look = await call('GET', '/api/brotherhoods', { cookie });
        if (!on) {
          assert.equal(look.status, 404);
          return;
        }
        const twardosz = look.data.brotherhoods.masters.find((one) => one.id === 'twardosz');
        assert.deepEqual(
          [twardosz.chapter.title, twardosz.chapter.trial.text, twardosz.chapter.trial.count, twardosz.chapter.trial.fallback, twardosz.chapter.trial.minutes],
          ['Broda', 'Spędź na wyprawach 2 godziny.', 120, true, true],
        );
        // Górnictwo opening later leaves the trial as it opened.
        await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25').run();
        const again = (await call('GET', '/api/brotherhoods', { cookie })).data.brotherhoods.masters.find((one) => one.id === 'twardosz');
        assert.equal(again.chapter.trial.text, 'Spędź na wyprawach 2 godziny.');
      });

      test('what the trials count: the gold of sales to Jagna and an exploration’s minutes and creatures', async () => {
        await start('male');
        await repute({ herbalists: 0 });
        const herb = built.herbs[0].id;
        await (await db()).prepare('UPDATE characters SET herbs = ?').bind(JSON.stringify({ [herb]: 10 })).run();
        const sold = await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb, count: 4 } });
        assert.equal(sold.status, 200, JSON.stringify(sold.data));
        assert.equal(JSON.parse((await row()).feats).sales, sold.data.sold.gold);
        // A sale refused counts nothing.
        assert.equal((await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb, count: 40 } })).status, 409);
        assert.equal(JSON.parse((await row()).feats).sales, sold.data.sold.gold);
        const area = built.regions[0].areas?.[0]?.id ?? built.areas[0].id;
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: area, minutes: 30 } })).status, 201);
        await (await db()).prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'").bind(Date.now() - 1).run();
        const report = await call('POST', '/api/hunts/claim', { cookie });
        assert.equal(report.status, 200, JSON.stringify(report.data));
        const after = JSON.parse((await row()).feats);
        assert.equal(after.huntMinutes, 30);
        assert.ok(after.monsters > 0, JSON.stringify(after));
        assert.equal(after.rare ?? 0, report.data.report.fights.filter((fight) => fight.won === true && (fight.elite || fight.champion)).length);
      });
      test('the masters’ gifts at work: the rest, the scrapper’s price and an exploration’s gold', async () => {
        await start('male');
        const all = { wiesna: { done: 7 }, twardosz: { done: 7 }, jarogniew: { done: 7 }, sobieslawa: { done: 7 } };
        const hold = async (masters) => (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ reputation: { merchants: 3400 }, masters })).run();
        // Wianek z ruty: the same HP in 85% of the time.
        const pace = async () => (await call('GET', '/api/character', { cookie })).data.character.regen.perMinute;
        await hold({});
        const plain = await pace();
        await hold(all);
        const held = await pace();
        assert.ok(Math.abs(held / plain - (on ? 1 / 0.85 : 1)) < 1e-9, `${held} ${plain}`);
        // Bursztynowa pieczęć: the scrapper pays 10% more.
        const herb = built.herbs[0];
        const sell = async () => {
          await (await db()).prepare('UPDATE characters SET herbs = ?').bind(JSON.stringify({ [herb.id]: 10 })).run();
          const gold = (await row()).gold;
          const sold = await call('POST', '/api/herbs/sell', { cookie, body: { herbId: herb.id, count: 10 } });
          assert.equal(sold.status, 200, JSON.stringify(sold.data));
          return (await row()).gold - gold;
        };
        assert.equal(await sell(), saleGold(herb.price * (on ? 1.1 : 1), 10));
        await hold({});
        assert.equal(await sell(), saleGold(herb.price, 10));
        // Szlak Sobiesławy: 5% more gold on top of Kupcy’s two ranks and the
        // Kontrakt karawanowy.
        await hold(all);
        const area = built.regions[0].areas?.[0]?.id ?? built.areas[0].id;
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: area, minutes: 30 } })).status, 201);
        const options = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
        assert.equal(options.goldMore, on ? 0.14 : undefined);
      });

      test('Rysi pazur: the posters show and the sołtys pays 25% more gold and Time Points', async () => {
        await start('male');
        await (await db()).prepare('UPDATE characters SET level = 120, class_level = 30').run();
        const all = { wiesna: { done: 7 }, twardosz: { done: 7 }, jarogniew: { done: 7 }, sobieslawa: { done: 7 } };
        const day = questPeriod('daily', Date.now(), built).key;
        const target = { kind: 'creature', areaId: 'spider-gully', monsterId: 'tarantula', name: 'Krwawa Tarantula', female: true, level: 36 };
        const taken = { id: `${day}:${target.areaId}:${target.monsterId}`, ...target, gold: 1900, beaten: true };
        await (await db())
          .prepare('UPDATE characters SET settlement = ?')
          .bind(JSON.stringify({ masters: all, wanted: { day, basis: { classLevel: 30, early: null }, done: [], taken } }))
          .run();
        const look = await call('GET', '/api/settlement', { cookie });
        assert.equal(look.status, 200, JSON.stringify(look.data).slice(0, 300));
        const { wanted } = look.data.settlement;
        const shown = [...wanted.posters, wanted.earlier].filter(Boolean).find((poster) => poster.id === taken.id);
        assert.equal(shown.gold, on ? 2375 : 1900);
        const { time_points: before, gold } = await row();
        const paid = await call('POST', '/api/settlement/wanted/claim', { cookie });
        assert.equal(paid.status, 200, JSON.stringify(paid.data).slice(0, 300));
        assert.deepEqual([paid.data.claimed.gold, paid.data.claimed.timePoints], on ? [2375, 13] : [1900, 10]);
        assert.deepEqual([(await row()).gold - gold, (await row()).time_points - before], [paid.data.claimed.gold, paid.data.claimed.timePoints]);
      });

      test('Kontrakty Kupców: the Kompania buys, brings and exchanges from its standings on', async () => {
        await start('male');
        const look = () => call('GET', '/api/brotherhoods/contracts', { cookie });
        const part = built.parts.find((one) => one.rarity === 'rare');
        await repute({ merchants: 60 });
        if (!on) {
          assert.equal((await look()).status, 404);
          assert.equal((await call('POST', '/api/brotherhoods/contracts/sell', { cookie, body: { kind: 'material', key: 'material:rare', count: 1 } })).status, 404);
          return;
        }
        await (await db()).prepare('UPDATE characters SET materials = ?, parts = ?, gold = 100000').bind(JSON.stringify({ 'material:rare': 10 }), JSON.stringify({ [part.id]: 7 })).run();
        const first = await look();
        assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 300));
        assert.deepEqual(
          first.data.contracts.contracts.map((one) => [one.id, one.standing.name, one.open]),
          [
            ['buyout', 'Znajomy', true],
            ['order', 'Stały klient', false],
            ['caravan', 'Zaufany', false],
            ['exchange', 'Przyjaciel', false],
          ],
        );
        assert.deepEqual([first.data.contracts.order, first.data.contracts.exchange], [null, null]);
        // A contract not held yet names the standing that opens it.
        const locked = await call('POST', '/api/brotherhoods/contracts/exchange', { cookie, body: { key: part.id, count: 1 } });
        assert.deepEqual([locked.status, locked.data.error.code], [403, 'contract_locked']);
        assert.match(locked.data.error.message, /„Przyjaciel”/);
        // The Kontrakt skupu: 10% more than Wszebor pays the character.
        const material = first.data.contracts.buyout.find((good) => good.kind === 'material');
        const base = materialPrice('rare', built) * (1 + tanneryPremium(0, built));
        assert.ok(Math.abs(material.base - base) < 1e-9 && Math.abs(material.price - base * 1.1) < 1e-9, JSON.stringify(material));
        let gold = (await row()).gold;
        const sold = await call('POST', '/api/brotherhoods/contracts/sell', { cookie, body: { kind: 'material', key: 'material:rare', count: 4 } });
        assert.equal(sold.status, 200, JSON.stringify(sold.data).slice(0, 300));
        assert.equal((await row()).gold - gold, saleGold(base * 1.1, 4));
        assert.equal(JSON.parse((await row()).materials)['material:rare'], 6);
        // A part: the scrapper's price of a material of its rarity and 10%,
        // never past what the orders pay.
        const shown = sold.data.contracts.buyout.find((good) => good.kind === 'part');
        assert.equal(shown.price, Math.min(materialPrice('rare', built) * 1.1, buyCeiling({ kind: 'part', key: part.id }, withModule)));
        gold = (await row()).gold;
        assert.equal((await call('POST', '/api/brotherhoods/contracts/sell', { cookie, body: { kind: 'part', key: part.id, count: 2 } })).status, 200);
        assert.equal((await row()).gold - gold, saleGold(shown.price, 2));
        assert.equal((await call('POST', '/api/brotherhoods/contracts/sell', { cookie, body: { kind: 'part', key: part.id, count: 6 } })).status, 409);
        // From Przyjaciel all four, the Kontrakt na zamówienie from the
        // Targowisko's sales of the last 30 days.
        await repute({ merchants: 1400 });
        const herb = built.herbs[0];
        const me = (await row()).id;
        await (await db())
          .prepare(
            `INSERT INTO market_offers (seller_id, seller_name, kind, good, count, start_price, bid, created_at, ends_at, state, settled_at)
             VALUES (?, 'Zielarka', 'herb', ?, 4, 1, 1000, ?, ?, 'sold', ?)`,
          )
          .bind(me, herb.id, Date.now() - 2 * 86400000, Date.now() - 86400000, Date.now() - 86400000)
          .run();
        const all = (await look()).data.contracts;
        assert.ok(all.contracts.every((one) => one.open));
        assert.equal(all.order.days, 30);
        const offered = all.order.goods.find((good) => good.kind === 'herb' && good.key === herb.id);
        assert.deepEqual([offered.average, offered.price], [250, Math.max(375, orderFloor({ kind: 'herb', key: herb.id }, withModule))]);
        gold = (await row()).gold;
        const bought = await call('POST', '/api/brotherhoods/contracts/order', { cookie, body: { kind: 'herb', key: herb.id, count: 3 } });
        assert.equal(bought.status, 200, JSON.stringify(bought.data).slice(0, 300));
        assert.equal(gold - (await row()).gold, offered.price * 3);
        assert.equal(JSON.parse((await row()).herbs)[herb.id], 3);
        // Bought, not found: the Encyklopedia leaves it out.
        assert.equal(JSON.parse((await row()).foreign_stacks)[`herb:${herb.id}`], 3);
        // Nothing sold on the Targowisko: nothing to bring.
        const other = built.herbs[1].id;
        const none = await call('POST', '/api/brotherhoods/contracts/order', { cookie, body: { kind: 'herb', key: other, count: 1 } });
        assert.deepEqual([none.status, none.data.error.code], [404, 'no_average']);
        // The Kontrakt wymienny: 3 parts for a material of their rarity.
        assert.deepEqual(all.exchange.goods.map((good) => [good.key, good.most, good.material.key]), [[part.id, 1, 'material:rare']]);
        const exchanged = await call('POST', '/api/brotherhoods/contracts/exchange', { cookie, body: { key: part.id, count: 1 } });
        assert.equal(exchanged.status, 200, JSON.stringify(exchanged.data).slice(0, 300));
        assert.deepEqual([JSON.parse((await row()).parts)[part.id] ?? 0, JSON.parse((await row()).materials)['material:rare']], [2, 7]);
        assert.equal((await call('POST', '/api/brotherhoods/contracts/exchange', { cookie, body: { key: part.id, count: 1 } })).status, 409);
      });

      test('the Kontrakt karawanowy and the titles of Brat and Mistrz', async () => {
        await start('female');
        await repute({ merchants: 700, hunters: 6000 });
        const area = built.regions[0].areas?.[0]?.id ?? built.areas[0].id;
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: area, minutes: 30 } })).status, 201);
        const options = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
        assert.equal(options.goldMore, on ? 0.05 : undefined);
        await (await db()).prepare('DELETE FROM activities').run();
        const view = (await call('GET', '/api/achievements', { cookie })).data.achievements;
        const group = view.groups.find((one) => one.id === 'brotherhoods');
        if (!on) {
          assert.equal(group, undefined);
          assert.equal((await call('POST', '/api/achievements/claim', { cookie, body: { id: 'hunters-master' } })).status, 404);
          return;
        }
        assert.deepEqual(
          group.list.filter((one) => one.ready).map((one) => [one.id, one.title]),
          [
            ['hunters-brother', 'Siostra Łowców'],
            ['hunters-master', 'Mistrzyni Łowców'],
          ],
        );
        const claimed = await call('POST', '/api/achievements/claim', { cookie, body: { id: 'hunters-master' } });
        assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
        assert.deepEqual(claimed.data.reward, { timePoints: 0, systemPoints: 0 });
        const worn = await call('POST', '/api/achievements/title', { cookie, body: { id: 'hunters-master' } });
        assert.equal(worn.data.achievements.worn, 'Mistrzyni Łowców');
      });
    });
  }
});
