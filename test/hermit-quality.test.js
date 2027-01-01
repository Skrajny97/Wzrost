// The Losowanie jakości in the engine (src/engine/quality.js; DECISIONS.md,
// „Losowanie jakości u Pustelnika”): a draw within the base's own numbers and
// never under the worst one shown, a high quality rare and the worst one
// rising with each draw (the author, 1.01.2027: „Musi być droższe i rzadziej
// sie trafiać lepsze”, „pech słabnie ale pozycja startowa jest gorsza jak
// wyżej”), what it costs beside the Kowadło and the stars, and the choice that
// knows its item wherever it goes.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { choiceOfQuality, createRng, drawQuality, exploringHourGold, generateItem, itemProperties, itemRoll, mainNumber, qualityBlock, qualityCost, qualityDraws, qualityFloor, raiseLevel, raiseRarity, redrawQuality, reforgeCost, regearItem, withQuality } from '../src/engine/index.js';
import { drawsTo, starGold, upgradeGold } from '../tools/quality-worth.mjs';
import { content } from './helpers/content.js';

const { quality } = content.settlement.hermit;
const bases = content.bases.filter((base) => base.bonus);
const make = (base, { level = (base.classLevel ?? 1) + 7, rarityId = 'epic', seed = 'quality' } = {}) => generateItem({ baseId: base.id, level, rarityId }, createRng(seed), content);
const after = (item, times) => ({ ...item, redrawn: { times, mark: 'x' } });
// The draw that the random number `at` (0 to 1) makes.
const drawnAt = (item, at) => drawQuality(item, { next: () => at }, content);
const ofBest = (family, level) => content.bases.filter((base) => (base.family ?? base.id) === family && (base.classLevel ?? 1) <= level).sort((a, b) => (b.classLevel ?? 1) - (a.classLevel ?? 1))[0];

describe('a draw', () => {
  test('gives a quality its base can have, from the worst one shown up to 100%, for every base and after any number of draws', () => {
    for (const base of bases) {
      const steps = base.bonus.max - base.bonus.min;
      for (const times of [0, 1, 3, 7, 10, 40]) {
        const item = after(make(base), times);
        const floor = qualityFloor(item, content);
        const [worst, best] = [drawnAt(item, 0), drawnAt(item, 1 - 1e-12)];
        assert.ok(worst >= floor - 1e-9 && worst < floor + 1 / steps, `${base.id} ${times}: ${worst}`);
        assert.equal(best, 1, base.id);
        for (let at = 0; at < 1; at += 0.07) {
          const share = drawnAt(item, at);
          const drawn = withQuality(item, share, content);
          assert.ok(share >= worst && share <= 1 && Math.abs(itemRoll(drawn, content) - share) < 1e-9, `${base.id} ${times} ${at}: ${share}`);
        }
      }
    }
  });

  test('the first starts from nothing, and the worst one rises by 5% with each draw of the item, up to 50%', () => {
    const item = make(ofBest('sword', 250), { level: 250 });
    assert.equal(qualityDraws(item), 0);
    assert.deepEqual([0, 1, 2, 9, 10, 11, 99].map((times) => Math.round(qualityFloor(after(item, times), content) * 100)), [0, 5, 10, 45, 50, 50, 50]);
  });

  test('a high one is rare: of the first draws about one in twenty comes to 90% and one in ten to 80%, and half of them stay under 25%', () => {
    const item = make(ofBest('sword', 250), { level: 250 });
    const rng = createRng('often');
    const draws = Array.from({ length: 20000 }, () => drawQuality(item, rng, content));
    const often = (want) => draws.filter((share) => share >= want).length / draws.length;
    assert.ok(Math.abs(often(0.9) - 0.05) < 0.01, `${often(0.9)}`);
    assert.ok(Math.abs(often(0.8) - 0.105) < 0.01, `${often(0.8)}`);
    assert.ok(Math.abs(often(0.25) - 0.5) < 0.02, `${often(0.25)}`);
    // An item found has 90% twice as often, and 50% or more every second time.
    const found = Array.from({ length: 4000 }, (_, seed) => itemRoll(make(ofBest('sword', 250), { level: 250, seed }), content));
    assert.ok(found.filter((share) => share >= 0.9).length / found.length > often(0.9) * 1.7);
  });

  test('the same seed gives the same draw', () => {
    const item = make(ofBest('bow', 150), { level: 150 });
    assert.deepEqual(redrawQuality(item, 'a', createRng('seed'), content), redrawQuality(item, 'a', createRng('seed'), content));
  });
});

describe('the item after a draw', () => {
  test('only its main number and its draws are changed, whatever its base and its upgrades', () => {
    for (const base of bases) {
      const item = { ...make(base), upgrade: 7, stars: 1, gem: 'ruby', bound: true };
      const { item: drawn } = redrawQuality(item, 'm', createRng(base.id), content);
      const { damage, armor, implicit, redrawn, ...rest } = drawn;
      const { damage: a, armor: b, implicit: c, ...was } = item;
      assert.deepEqual(rest, was, base.id);
      assert.deepEqual(redrawn, { times: 1, mark: 'm' });
      if (damage) assert.equal(damage.max - damage.min, a.max - a.min, base.id);
      assert.deepEqual([damage === undefined, armor === undefined, implicit?.stat], [a === undefined, b === undefined, c?.stat], base.id);
    }
  });

  test('it has the better of the two at once, and the choice keeps both', () => {
    const item = withQuality(make(ofBest('sword', 250), { level: 250 }), 0.5, content);
    const old = itemRoll(item, content);
    const draw = (at, from = item) => redrawQuality(from, `m${at}`, { next: () => at }, content);
    const worse = draw(0.2);
    assert.equal(worse.choice.old, old);
    assert.ok(worse.choice.fresh < old);
    assert.equal(itemRoll(worse.item, content), old);
    const better = draw(0.98, worse.item);
    assert.ok(better.choice.fresh > old);
    assert.equal(itemRoll(better.item, content), better.choice.fresh);
    assert.deepEqual(better.item.redrawn, { times: 2, mark: 'm0.98' });
    // Back to the one it had, if the player says so: the very same item.
    assert.deepEqual(withQuality(better.item, better.choice.old, content).damage, item.damage);
  });

  test('its main number is the one its card writes first, upgraded, with stars and a gem', () => {
    for (const base of bases) {
      const plain = make(base);
      for (const item of [plain, { ...plain, upgrade: 10, stars: 2, gem: 'ruby' }]) {
        const { label, text } = mainNumber(item, content);
        assert.ok(itemProperties(item, content)[0].startsWith(`${label}: ${text}`), `${base.id}: ${label} ${text} / ${itemProperties(item, content)[0]}`);
      }
    }
  });

  test('the choice knows its item upgraded, raised by the Kowal and made into the gear of another form, and no other', () => {
    const wearable = bases.find((base) => base.slot === 'weapon' && regearItem(make(base), 'warrior', content));
    const { item, choice } = redrawQuality(make(wearable), 'mark', createRng('q'), content);
    const raised = raiseLevel({ ...item, upgrade: 5, gem: 'ruby' }, item.level + 40, content);
    const higher = raiseRarity(raised, createRng('r'), content);
    const remade = regearItem(higher, 'warrior', content);
    for (const one of [item, raised, higher, remade]) {
      assert.ok(choiceOfQuality(one, choice, content));
      assert.equal(qualityDraws(one), 1);
    }
    assert.ok(Math.abs(itemRoll(raised, content) - Math.max(choice.old, choice.fresh)) < 1e-9);
    assert.equal(choiceOfQuality(make(wearable), choice, content), false);
    assert.equal(choiceOfQuality(item, null, content), false);
    // Drawn once more, it is another choice's.
    assert.equal(choiceOfQuality(redrawQuality(item, 'other', createRng('s'), content).item, choice, content), false);
  });
});

describe('what it costs', () => {
  const rich = { gold: 1e9, timePoints: 1e6 };
  const sword = make(ofBest('sword', 250), { level: 250, rarityId: 'legendary' });

  test('twice the gold of an affix enchanted, a quarter more with each draw up to twice the first, and the same Punkty Czasu', () => {
    assert.deepEqual(qualityCost(sword, content), { gold: 24000, timePoints: quality.timePoints });
    assert.deepEqual([1, 2, 3, 4, 30].map((times) => qualityCost(after(sword, times), content).gold), [30000, 37500, 46875, 48000, 48000]);
    for (const times of [0, 1, 2, 3, 9]) assert.ok(Math.abs(qualityCost(after(sword, times), content).gold - 2 * reforgeCost(sword, times, content).gold) <= 1);
  });

  test('refused for an item without a quality, one that has the best there is, and without the gold or the points', () => {
    const plain = generateItem({ baseId: 'sword', level: 9, rarityId: 'rare' }, createRng('p'), content);
    const code = (item, held = rich) => qualityBlock(item, held, content)?.code ?? null;
    assert.equal(itemRoll(plain, content), null);
    assert.deepEqual([code(plain), code(withQuality(sword, 1, content)), code(sword)], ['no_quality', 'best_quality', null]);
    assert.deepEqual([code(sword, { ...rich, gold: 23999 }), code(sword, { ...rich, timePoints: quality.timePoints - 1 })], ['not_enough_gold', 'not_enough_time']);
    assert.equal(code(sword, { gold: 24000, timePoints: quality.timePoints }), null);
  });

  // What the author's „droższe” comes to: a legendary's 90% is a matter of a
  // dozen draws, much dearer than a step at the Kowadło and not dearer than the
  // first star (tools/quality-worth.mjs prints it all).
  test('a legendary comes to 90% in about twelve draws, dearer than +8 at the Kowadło and cheaper than the first star', () => {
    for (const level of [150, 250]) {
      const item = make(ofBest('sword', level), { level, rarityId: 'legendary' });
      const { mean, gold } = drawsTo(item, 0.9, content, 4000);
      assert.ok(mean > 11 && mean < 13.5, `${level}: ${mean}`);
      assert.ok(gold > 3 * upgradeGold(item, 8, content) && gold < starGold(item, 1, content), `${level}: ${gold}`);
    }
    const hours = drawsTo(sword, 0.9, content, 4000).gold / exploringHourGold(250, content);
    assert.ok(hours > 90 && hours < 130, `${hours}`);
  });
});
