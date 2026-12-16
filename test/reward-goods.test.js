// The supplies in rewards and the Wieże's sure items (DECISIONS.md,
// "Zapasy w nagrodach"; the author, 10.12.2026: „Nagrody w Wieżach trzeba
// zdywersyfikować. I nie tylko tam - w próbach gildii itp. również.” and
// „więcej powinno lecieć przedmiotów lepszych … Chodzi szczególnie o
// poziomy elit i czempionów”).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  beastChest,
  beastChestTier,
  expeditionChest,
  expeditionGuardian,
  fameChest,
  guildBeast,
  guildExpedition,
  rewardGoods,
  rewardGoodsEmpty,
  rewardGoodsList,
  rewardGoodsText,
  towerFight,
  towerFloor,
  towerFloorItems,
  towerItemChance,
  towerItemRarities,
  towerItemRaritiesFrom,
  trialChest,
  worldBossChest,
} from '../src/engine/index.js';
import { strongClimber } from './helpers/climb.js';
import { content, newCharacter } from './helpers/content.js';

const rules = content.rewardGoods;
const lists = { herb: content.herbs, fish: content.fish, crop: content.crops, dish: content.dishes, potion: content.potions };
const order = content.rarities.map((rarity) => rarity.id);
const index = (rarityId) => order.indexOf(rarityId);
// The kind of a good by its id, and the store it goes to.
const kindOf = (id) => Object.entries(lists).find(([, goods]) => goods.some((good) => good.id === id))?.[0];
const storeOf = { herb: 'herbs', fish: 'pantry', crop: 'pantry', dish: 'pantry', potion: 'potions' };
const entries = (goods) => Object.entries(goods).flatMap(([store, counts]) => Object.entries(counts).map(([id, count]) => ({ store, id, count })));

describe('the supplies of a reward', () => {
  test('the same seed gives the same supplies, and none are given for no pieces', () => {
    const goods = rewardGoods({ level: 80, pieces: 4, seed: 'zapasy' }, content);
    assert.deepEqual(rewardGoods({ level: 80, pieces: 4, seed: 'zapasy' }, content), goods);
    assert.equal(rewardGoodsEmpty(goods), false);
    assert.ok(rewardGoodsEmpty(rewardGoods({ level: 80, pieces: 0, seed: 'zapasy' }, content)));
  });

  test('a piece is one good of a kind, among the newest the level knows, kept where its kind goes, so many as the kind gives', () => {
    const seen = new Set();
    for (const level of [1, 35, 120, 400]) {
      for (let n = 0; n < 150; n++) {
        const [one, ...more] = entries(rewardGoods({ level, pieces: 1, seed: `${level}:${n}` }, content));
        assert.equal(more.length, 0);
        const kind = kindOf(one.id);
        seen.add(kind);
        const known = lists[kind].filter((good) => good.level <= level).slice(-rules.newest);
        assert.ok(known.some((good) => good.id === one.id), `${level}: ${one.id}`);
        assert.equal(one.store, storeOf[kind]);
        const [least, most] = rules.kinds.find((entry) => entry.kind === kind).count;
        assert.ok(one.count >= least && one.count <= most, `${one.id}: ${one.count}`);
      }
    }
    assert.deepEqual([...seen].sort(), Object.keys(lists).sort());
  });

  test('the supplies in words: each Polish name starts small, as inside a sentence, and the English ones as they are', () => {
    const herb = content.herbs[0];
    const potion = content.potions.at(-1);
    const goods = { herbs: { [herb.id]: 3 }, pantry: {}, potions: { [potion.id]: 1 } };
    const small = (name) => name.charAt(0).toLowerCase() + name.slice(1);
    assert.deepEqual(
      rewardGoodsList(goods, content).map((good) => [good.kind, good.id, good.count]),
      [
        ['herb', herb.id, 3],
        ['potion', potion.id, 1],
      ],
    );
    assert.equal(rewardGoodsText(goods, content), `${small(herb.name)} ×3, ${small(potion.name)}`);
    assert.equal(rewardGoodsText(goods, { ...content, language: 'en' }), `${herb.name} ×3, ${potion.name}`);
  });
});

describe('the Wieże: more items, the sure ones of the elites\' and the champions\' floors, and supplies', () => {
  test('the chance of an item grows with the floor', () => {
    const steps = content.towers.loot.items;
    assert.equal(towerItemChance(1, content), steps[0].chance);
    assert.equal(towerItemChance(2000, content), steps.at(-1).chance);
    for (let floor = 2; floor < 1200; floor++) assert.ok(towerItemChance(floor, content) >= towerItemChance(floor - 1, content), `${floor}`);
  });

  test('an elite\'s floor leaves a sure unique item at least, a champion\'s an epic one, several champions\' two, and one more every moreEvery floors', () => {
    const { moreEvery } = content.towers.loot.floorItems;
    assert.equal(towerFloorItems(1, content), null);
    assert.deepEqual(towerFloorItems(10, content), { count: 1, atLeast: 'unique' });
    assert.deepEqual(towerFloorItems(25, content), { count: 1, atLeast: 'epic' });
    // The 50th is an elite's floor too, but a champion's first.
    assert.deepEqual(towerFloorItems(50, content), { count: 1, atLeast: 'epic' });
    assert.deepEqual(towerFloorItems(100, content), { count: 2, atLeast: 'epic' });
    assert.deepEqual(towerFloorItems(moreEvery + 10, content), { count: 2, atLeast: 'unique' });
    assert.deepEqual(towerFloorItems(moreEvery, content), { count: 3, atLeast: 'epic' });
  });

  // Since 0.7.80 the rarer ones a bit more often (#383, the author:
  // „dosłownie troszkę - rzadszych przedmiotów z wież, szczególnie na
  // istotniejszych poziomach”): floorItems.rarer times their weight.
  test('a sure item\'s rarity: the floor\'s weights, those below the least given to it, the rarer ones floorItems.rarer times theirs', () => {
    const { rarer } = content.towers.loot.floorItems;
    assert.ok(rarer > 1 && rarer < 1.5, `${rarer}`);
    for (const [floor, atLeast] of [
      [10, 'unique'],
      [25, 'epic'],
      [1010, 'unique'],
      [1100, 'epic'],
    ]) {
      const floorWeights = towerItemRarities(floor, content);
      const weights = towerItemRaritiesFrom(floor, atLeast, content);
      const below = Object.entries(floorWeights)
        .filter(([id]) => index(id) <= index(atLeast))
        .reduce((sum, [, weight]) => sum + weight, 0);
      assert.ok(Math.abs(weights[atLeast] - below) < 1e-9, `${floor}`);
      assert.ok(Object.keys(weights).every((id) => index(id) >= index(atLeast)), `${floor}: ${Object.keys(weights)}`);
      for (const [id, weight] of Object.entries(floorWeights)) if (index(id) > index(atLeast)) assert.ok(Math.abs(weights[id] - weight * rarer) < 1e-9, `${floor} ${id}`);
    }
  });

  // Since 0.7.80 half a bundle on a regular floor (#383, the author: „Za
  // dużo wypada ziół, potraw i wszystkich innych przedmiotów z Wież”): a
  // win brings one about every other time, from its own seed.
  test('a won regular floor brings a bundle of supplies about every other time', () => {
    const { character, equipped } = strongClimber();
    assert.equal(content.towers.loot.goods.regular, 0.5);
    let wins = 0;
    let bundles = 0;
    for (let n = 0; n < 40; n++) {
      const won = towerFight({ character, equipped, name: 'Wspinacz', floor: 11, seed: `zwykle${n}` }, content);
      if (!won.tower.won) continue;
      wins += 1;
      if (won.goods) bundles += 1;
    }
    assert.ok(wins >= 30, `${wins}`);
    assert.ok(bundles > wins * 0.25 && bundles < wins * 0.75, `${bundles} of ${wins}`);
  });

  test('a won elite\'s floor brings its sure item and supplies of the floor\'s level at most; a lost one nothing', () => {
    const { character, equipped } = strongClimber();
    const level = towerFloor(10, content).level;
    for (let n = 0; n < 5; n++) {
      const won = towerFight({ character, equipped, name: 'Wspinacz', floor: 10, seed: `pewny${n}` }, content);
      assert.equal(won.tower.won, true);
      assert.equal(won.tower.sureItems, 1);
      assert.equal(won.items.length, Number(won.tower.lootItem) + 1);
      const sure = won.items.at(-1);
      assert.ok(index(sure.rarity) >= index('unique'), sure.rarity);
      assert.equal(sure.level, character.level);
      assert.ok(!rewardGoodsEmpty(won.goods));
      for (const { id } of entries(won.goods)) assert.ok(lists[kindOf(id)].find((good) => good.id === id).level <= level, id);
      assert.ok(won.entries.some((entry) => entry.text.includes(rewardGoodsText(won.goods, content))));
    }
    const lost = towerFight({ character: newCharacter('mage', { level: 1, classLevel: 1 }), equipped: [], name: 'Słaby', floor: 60, seed: 'd' }, content);
    assert.equal(lost.tower.won, false);
    assert.equal(lost.goods, undefined);
  });
});

describe('the guild\'s chests hold supplies too', () => {
  const character = { level: 52, classId: 'archer', classLevel: 45, wornSlots: ['weapon'], seed: 'zapasy' };
  const pieces = (goods) => entries(goods).length;

  test('every Próby Gildii chest, by its data', () => {
    content.guilds.trials.chests.forEach((chest, at) => {
      const goods = trialChest(at, newCharacter('warrior', { level: 52, classLevel: 45 }), 'zapasy', content).goods;
      assert.ok(chest.goods > 0 && pieces(goods) >= 1 && pieces(goods) <= chest.goods, `${at}`);
    });
  });

  test('the Bestia Gildii\'s, the Wyprawa\'s, the Skrzynia Sławy\'s and the Postrach Krainy\'s', () => {
    const beast = guildBeast({ seed: 'c', levels: [50] }, content);
    assert.ok(pieces(beastChest({ ...character, beast, tier: beastChestTier({ hp: 0, maxHp: 1 }, content) }, content).goods) >= 1);
    const route = guildExpedition({ levels: [50] }, content);
    const guardian = expeditionGuardian({ stage: 1, level: route.level, members: 2, guardians: route.guardians }, content);
    assert.ok(pieces(expeditionChest({ ...character, stage: 1, guardian }, content).goods) >= 1);
    for (const tier of content.guilds.fameChest.tiers) assert.ok(pieces(fameChest({ ...character, level: 100, tier }, content).goods) >= 1, tier.id);
    const boss = { ...character, region: 'stone-glade', level: 52, part: 1 };
    const fallen = worldBossChest({ ...boss, damage: 1, fallen: true }, content);
    assert.equal(fallen.bundles, fallen.tier.goods);
    assert.ok(pieces(fallen.goods) >= 1);
    // A boss left standing: its share of them, rounded up.
    const standing = worldBossChest({ ...boss, damage: 1, fallen: false }, content);
    assert.equal(standing.bundles, Math.ceil(standing.tier.goods * content.worldBosses.unbeaten));
  });
});
