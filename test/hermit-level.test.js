// The Obniżanie poziomu in the engine (src/engine/lowering.js; DECISIONS.md,
// „Obniżanie poziomu u Pustelnika”): an item brought down has the numbers of one
// found at that level and the quality it had; it comes to the level of whom it is
// for, never under its Ranga's; what it costs; and no way round it pays, at the
// scrapper's, on the Stół rozbiórki or back up at the smith's.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, gearKey, gearLists, generateItem, itemLevelCap, itemLines, itemRoll, itemUpgradeCost, itemView, levelOffer, lowerCost, lowerFor, lowerLevel, raiseLevel, raiseRarity, salvageOdds, sellPrice, starCost, wearLevelFor } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const { level: rules } = content.settlement.hermit;
const BEST_SALE = { bonus: 0.6, refund: 1 };
// The same item at any level: its bonus drawn once, its affixes the same.
function twins(base, rarityId, affixIds) {
  const seed = `${base.id}:${rarityId}`;
  const bonus = base.bonus ? createRng(seed).int(base.bonus.min, base.bonus.max) : 0;
  return (level) => {
    const own = createRng(seed);
    const rng = { ...own, int: (min, max) => (min === base.bonus?.min && max === base.bonus?.max ? bonus : own.int(min, max)) };
    return generateItem({ baseId: base.id, level, rarityId, element: base.elements?.[0], affixIds }, rng, content);
  };
}
const made = (baseId, level, rarityId, more = {}) => ({ ...generateItem({ baseId, level, rarityId }, createRng(`poziom:${baseId}`), content), ...more });
const bare = ({ lowered, bound, ...item }) => item;

describe('an item brought down', () => {
  test('has the numbers of the same item found at that level, for every base and rarity; its quality and all else stay, and nothing grows', () => {
    let tried = 0;
    for (const base of content.bases)
      for (const rarity of content.rarities) {
        const affixIds = twins(base, rarity.id)(300).affixes.map((affix) => affix.id);
        const at = twins(base, rarity.id, affixIds);
        for (const [from, to] of [[300, 60], [250, 200], [242, 34], [130, 129], [51, 20]]) {
          const level = Math.max(to, base.classLevel ?? 1);
          if (level >= from) continue;
          const more = { upgrade: 7, stars: 2, gem: 'ruby', reforged: 3, redrawn: { times: 2, mark: 'x' }, crafted: { parts: 20, rarity: 'rare', upgrade: 1 } };
          const before = { ...at(from), ...more };
          const after = lowerLevel(before, level, content);
          assert.deepEqual(bare(after), { ...at(level), ...more }, `${base.id} ${rarity.id} ${from} → ${level}`);
          assert.equal(itemRoll(after, content), itemRoll(before, content));
          const numbers = new Map(itemLines(before, content).map((line) => [line.id, line.value]));
          for (const line of itemLines(after, content)) assert.ok(line.value <= numbers.get(line.id), `${base.id} ${line.id}`);
          tried += 1;
        }
      }
    assert.ok(tried > 5000, `${tried}`);
  });

  test('is bound to the account and remembers every change, what it was upgraded to by then', () => {
    const first = lowerLevel(made('sword', 240, 'mythic', { upgrade: 4 }), 120, content);
    assert.deepEqual([first.bound, first.level, first.lowered], [true, 120, [{ level: 240, upgrade: 4, stars: 0 }]]);
    const second = lowerLevel({ ...first, upgrade: 10, stars: 3 }, 30, content);
    assert.deepEqual([second.level, second.lowered], [30, [{ level: 240, upgrade: 4, stars: 0 }, { level: 120, upgrade: 10, stars: 3 }]]);
    // Down in two steps or at once, the numbers are the same.
    assert.deepEqual(bare(lowerLevel(first, 30, content)), bare(lowerLevel(made('sword', 240, 'mythic', { upgrade: 4 }), 30, content)));
  });

  test('a number made by older rules keeps its share of what an item has now, and never grows', () => {
    const now = made('arkona-sword', 300, 'legendary');
    for (const share of [0.4, 1.9]) {
      const old = { ...now, damage: { min: Math.round(now.damage.min * share), max: Math.round(now.damage.max * share) }, affixes: now.affixes.map((affix) => ({ ...affix, value: Math.round(affix.value * share) })) };
      assert.equal(itemRoll(old, content), null);
      const after = lowerLevel(old, 250, content);
      assert.ok(after.damage.min >= 1 && after.damage.min < old.damage.min && after.damage.max > after.damage.min);
      const found = made('arkona-sword', 250, 'legendary');
      after.affixes.forEach((affix, index) => assert.ok(Math.abs(affix.value / found.affixes[index].value - share) < 0.02, `${affix.stat} ${affix.value}`));
    }
    // A first Ranga, which draws no bonus, from before its numbers were raised.
    const plain = made('chainmail', 242, 'common');
    const after = lowerLevel({ ...plain, armor: 200 }, 34, content);
    assert.ok(after.armor >= 1 && after.armor < 200);
  });

  test('its view tells the card and every list that the Pustelnik brought it down, and that the smith raised it before', () => {
    const view = itemView(lowerLevel(raiseLevel(made('sword', 90, 'epic'), 120, content), 40, content), content);
    assert.deepEqual([view.level, view.bound, view.leveled, view.lowered, view.wearLevel], [40, true, true, true, wearLevelFor(40, content)]);
    assert.deepEqual([itemView(made('sword', 90, 'epic'), content).leveled, itemView(made('sword', 90, 'epic'), content).lowered], [undefined, undefined]);
  });
});

describe('whom it is for', () => {
  const archer = { level: 34, classLevel: 36, classId: 'archer' };
  test('it comes to the very level of the character, or to the class level its Ranga asks for', () => {
    const charm = made('fang-charm', 242, 'mythic');
    assert.deepEqual(lowerFor(charm, archer, content), { to: 34 });
    assert.deepEqual(lowerFor(charm, { ...archer, level: 128, classLevel: 141 }, content), { to: 128 });
    // A class level ahead of the character's: the Ranga's own is the least.
    assert.deepEqual(lowerFor(charm, { ...archer, level: 22, classLevel: 27 }, content), { to: 25 });
    for (const base of content.bases)
      for (const [level, classLevel] of [[20, 20], [34, 60], [120, 90], [200, 260]])
        for (const classId of ['warrior', 'mage']) {
          const item = { ...charm, base: base.id, slot: base.slot, level: 400 };
          const { to } = lowerFor(item, { level, classLevel, classId }, content);
          if (to !== undefined) assert.ok(to >= (base.classLevel ?? 1) && to >= level && to < item.level && item.level > itemLevelCap(Math.max(level, classLevel), content), `${base.id} ${level}`);
        }
  });

  test('and it is not for one whose Skrzynia Konta is shut, whose class wears none of it, whose class level is under its Ranga, or who can wear it already', () => {
    const { chestLevel } = content.balance.account;
    assert.deepEqual(lowerFor(made('fang-charm', 242, 'mythic'), { ...archer, level: chestLevel - 1, classLevel: 60 }, content), { why: 'chest' });
    assert.deepEqual(lowerFor(made('longbow', 238, 'epic'), { ...archer, classId: 'mage' }, content), { why: 'class' });
    assert.deepEqual(lowerFor(made('necklace', 224, 'epic'), archer, content), { why: 'rank', from: 75 });
    const cap = itemLevelCap(36, content);
    assert.deepEqual([lowerFor(made('ring', cap, 'epic'), archer, content), lowerFor(made('ring', cap + 1, 'epic'), archer, content)], [{ why: 'wears' }, { to: 34 }]);
  });

  test('a form that wears another class’s gear has that gear brought down, and no longer its own class’s', () => {
    const wearer = { level: 250, classLevel: 260, classId: 'shadow', evolution: 'necromancer' };
    const [its, classes] = [gearLists(gearKey('shadow', 'necromancer', content), content).weapons, content.classesById.shadow.weapons];
    assert.ok(!classes.includes(its[0]) && !its.includes(classes[0]));
    assert.deepEqual([its[0], classes[0]].map((family) => lowerFor(made(family, 400, 'epic'), wearer, content)), [{ to: 250 }, { why: 'class' }]);
    assert.deepEqual([its[0], classes[0]].map((family) => lowerFor(made(family, 400, 'epic'), { ...wearer, evolution: null }, content)), [{ why: 'class' }, { to: 250 }]);
  });
});

describe('what it costs', () => {
  test('a Punkt Czasu and gold by the rarity for each level down, as the author accepted; in two steps as much as at once', () => {
    assert.deepEqual(lowerCost(made('fang-charm', 242, 'mythic'), 34, content), { gold: 39936, timePoints: 208 });
    assert.deepEqual(['legendary', 'mythic', 'divine'].map((rarityId) => lowerCost(made('sword', 101, rarityId), 100, content)), [{ gold: 96, timePoints: 1 }, { gold: 192, timePoints: 1 }, { gold: 384, timePoints: 1 }]);
    const item = made('ring', 300, 'divine');
    const [once, one, two] = [lowerCost(item, 40, content), lowerCost(item, 170, content), lowerCost(lowerLevel(item, 170, content), 40, content)];
    assert.deepEqual([one.gold + two.gold, one.timePoints + two.timePoints], [once.gold, once.timePoints]);
    assert.equal(rules.timePoints, 1);
  });
});

describe('no way round it', () => {
  test('the smith raises its level no more, whether he did before or not, but still its rarity', () => {
    const low = lowerLevel(made('sword', 240, 'epic'), 60, content);
    assert.deepEqual(levelOffer(low, 240, 1e9, content), { reason: 'lowered' });
    assert.deepEqual(levelOffer(lowerLevel(raiseLevel(made('sword', 90, 'epic'), 240, content), 60, content), 240, 0, content), { reason: 'lowered' });
    const rarer = raiseRarity(low, createRng('r'), content);
    assert.deepEqual([rarer.rarity, rarer.level, rarer.lowered], ['legendary', 60, low.lowered]);
    assert.deepEqual(levelOffer(rarer, 240, 0, content), { reason: 'lowered' });
  });

  test('the scrapper never pays more for it than before, on the best terms of sale there are, and pays back each upgrade and star as it was paid', () => {
    for (const rarityId of ['common', 'legendary', 'divine'])
      for (const [upgrade, stars] of [[0, 0], [6, 0], [10, 0], [10, 5]])
        for (const [from, to] of [[300, 200], [242, 34], [130, 129], [60, 20]])
          for (const terms of [0, BEST_SALE]) {
            const item = made('sword', from, rarityId, { upgrade, stars });
            const low = lowerLevel(item, to, content);
            assert.ok(sellPrice(low, content, terms) <= sellPrice(item, content, terms), `${rarityId} +${upgrade} ${stars}★ ${from} → ${to}`);
            // Once more, on the way down: nothing of it is lost either but the item's own price.
            if (to > 21) assert.equal(sellPrice(lowerLevel(low, 20, content), content, BEST_SALE), sellPrice(lowerLevel(item, 20, content), content, BEST_SALE));
          }
    // Raised by the smith at 90 with +3, then upgraded to +8 at 200, brought down to 60 and upgraded there to +10 with two stars.
    const raised = { ...raiseLevel(made('sword', 90, 'mythic', { upgrade: 3 }), 200, content), upgrade: 8 };
    const now = { ...lowerLevel(raised, 60, content), upgrade: 10, stars: 2 };
    const at = (level) => ({ ...now, level });
    const upgrades = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((target) => itemUpgradeCost(at(target <= 3 ? 90 : target <= 8 ? 200 : 60), target, content).gold);
    const stars = [1, 2].map((star) => starCost(at(60), star, content).gold);
    const plain = Math.round(60 * content.balance.items.sellGoldPerLevel * content.raritiesById.mythic.sell);
    assert.equal(sellPrice(now, content, { bonus: 0, refund: 1 }), plain + [...upgrades, ...stars].reduce((sum, gold) => sum + gold, 0));
  });

  test('what is upgraded at the lower level pays back no more than it cost there', () => {
    const low = lowerLevel(made('sword', 300, 'divine'), 200, content);
    for (let target = 1; target <= 10; target += 1) {
      const more = sellPrice({ ...low, upgrade: target }, content, BEST_SALE) - sellPrice({ ...low, upgrade: target - 1 }, content, BEST_SALE);
      assert.ok(more <= itemUpgradeCost(low, target, content).gold + 1, `+${target}: ${more}`);
    }
    const ready = { ...low, upgrade: 10 };
    for (let star = 1; star <= 5; star += 1) {
      const more = sellPrice({ ...ready, stars: star }, content, BEST_SALE) - sellPrice({ ...ready, stars: star - 1 }, content, BEST_SALE);
      assert.ok(more <= starCost(ready, star, content).gold + 1, `${star}★: ${more}`);
    }
  });

  // An upgrade lost at the Kowadło and made again after the level fell counts as the first
  // one did, at the level it was paid at then, so each comes back once at most.
  test('whatever becomes of an item, upgrades won and lost, stars, the smith’s raise and several ways down, the scrapper never gives back more than was paid', () => {
    const rng = createRng('życie przedmiotu');
    let lowered = 0;
    for (let life = 0; life < 400; life += 1) {
      let item = made('sword', rng.int(60, 300), content.rarities[rng.int(0, content.rarities.length - 1)].id);
      let paid = 0;
      for (let step = 0; step < 60; step += 1) {
        const [upgrade, stars] = [item.upgrade ?? 0, item.stars ?? 0];
        const roll = rng.int(1, 100);
        if (roll <= 70 && upgrade < 10) {
          paid += itemUpgradeCost(item, upgrade + 1, content).gold;
          item = { ...item, upgrade: rng.chance(0.65) ? upgrade + 1 : Math.max(0, upgrade - 1) };
        } else if (roll <= 85 && upgrade === 10 && stars < 5) {
          paid += starCost(item, stars + 1, content).gold;
          item = { ...item, stars: stars + 1 };
        } else if (roll <= 90 && levelOffer(item, item.level + 40, 0, content).to) {
          item = raiseLevel(item, item.level + 40, content);
        } else if (roll > 92 && item.level > 30) {
          item = lowerLevel(item, rng.int(20, item.level - 1), content);
          lowered += 1;
        }
        const back = sellPrice(item, content, { bonus: 0, refund: 1 }) - sellPrice({ ...item, upgrade: 0, stars: 0 }, content, { bonus: 0, refund: 1 });
        assert.ok(back <= paid + 1, `${back} > ${paid}: ${JSON.stringify(item)}`);
      }
    }
    assert.ok(lowered > 800, `${lowered}`);
  });

  test('the Stół rozbiórki gives no more parts, ore or chance of a gem than before', () => {
    for (const baseId of ['sword', 'ring', 'talisman'])
      for (const rarityId of ['common', 'legendary', 'divine'])
        for (const more of [{}, { upgrade: 9 }, { crafted: { parts: 40, rarity: rarityId, upgrade: 0 } }, { crafted: { parts: 41, rarity: 'rare', upgrade: 2 }, upgrade: 5, raised: true }]) {
          const item = made(baseId, 260, rarityId, more);
          const [before, after] = [salvageOdds(item, content), salvageOdds(lowerLevel(item, 25, content), content)];
          assert.equal(after.partId, before.partId);
          assert.ok(after.count <= before.count, `${baseId} ${rarityId} ${JSON.stringify(more)}`);
          assert.ok((after.chance?.chance ?? 0) <= (before.chance?.chance ?? 0) && (after.gem?.chance ?? 0) <= (before.gem?.chance ?? 0));
          for (const [id, count] of Object.entries(after.minerals ?? {})) assert.ok(count <= before.minerals[id], `${id} ${count}`);
        }
  });
});
