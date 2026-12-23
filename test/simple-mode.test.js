// The simplified mode (1690 A, 1692 B, 1693 A, 1698 A; DECISIONS.md, „Tryb
// uproszczony”): the Moc of the character, of an item and of a companion,
// and the verdict on an item by the Moc alone.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { bestGear, companionPower, companionPowers, createRng, gearPower, generateItem, levelUpMessages, powerGear, powerJudge, powerOf, powerVerdict, upgradedItem } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';

const values = { damage: 100, crit: 0.1, speed: 1, skillPower: 1, reduction: 0.2, magicResist: 0.1, dodge: 0.05, maxHp: 1000 };

const item = (baseId, level, rarityId, seed) => generateItem({ baseId, level, rarityId }, createRng(seed), content);

describe('Moc', () => {
  test('twice the attack adds as much as twice the toughness, more armour raises it, and the share of damage taken has a floor', () => {
    const base = powerOf(values, content);
    assert.ok(base > 0);
    assert.equal(powerOf({ ...values, damage: 200 }, content), powerOf({ ...values, maxHp: 2000 }, content));
    assert.ok(powerOf({ ...values, reduction: 0.4 }, content) > base);
    assert.ok(powerOf({ ...values, crit: 0.3 }, content) > base);
    const untouchable = powerOf({ ...values, reduction: 1, magicResist: 1, dodge: 1 }, content);
    assert.ok(Number.isFinite(untouchable) && untouchable > base);
  });

  test('an item counts with its upgrade and with every attribute, by the combat values it changes (1698 A)', () => {
    const character = newCharacter('warrior', { level: 20, classLevel: 20 });
    const sword = { ...item('sword', 20, 'rare', 'simple-sword'), upgrade: 5 };
    const [counted] = powerGear([sword], content);
    assert.equal(counted.upgrade, 0);
    assert.deepEqual(counted.damage, upgradedItem(sword, content).damage);
    assert.deepEqual(counted.affixes, upgradedItem(sword, content).affixes);
    /** @param {string} id @param {string} stat */
    const plus = (id, stat) => ({ ...sword, affixes: [...sword.affixes, { id, kind: 'suffix', stat, value: 40 }] });
    const now = gearPower(character, [sword], content);
    // Siła, which a warrior develops, and Intelekt, which it does not but
    // which gives it resistance to magic (its sword does not use it): both
    // raise the Moc.
    assert.ok(gearPower(character, [plus('aurochs', 'strength')], content) > now);
    assert.ok(gearPower(character, [plus('spark', 'intellect')], content) > now);
    // Mądrość strengthens a warrior's blows a little, as a stat of another
    // class, and gives it mana, which no combat value of the Moc counts.
    const wise = gearPower(character, [plus('leshy', 'wisdom')], content);
    assert.ok(wise > now && wise < gearPower(character, [plus('aurochs', 'strength')], content));
  });

  test('the verdict on an item goes by the change of the Moc alone, never "coś za coś" (1690 A)', () => {
    const character = newCharacter('warrior', { level: 20, classLevel: 20 });
    const worn = [item('sword', 15, 'common', 'w1'), item('shield', 15, 'common', 'w2'), item('chainmail', 15, 'common', 'w3')];
    const judge = powerJudge(character, worn, content);
    assert.equal(judge.now, gearPower(character, worn, content));
    // What it wears: no change, and its own Moc is what the slot gives.
    const [sword] = worn;
    assert.deepEqual(judge.of(sword), { item: judge.worn('weapon'), change: 0 });
    assert.equal(judge.verdict(sword), 'same');
    // An empty slot: the item's own Moc is all the change.
    const boots = item('boots', 15, 'rare', 'b1');
    assert.equal(judge.worn('feet'), 0);
    assert.equal(judge.of(boots).item, judge.of(boots).change);
    assert.equal(judge.verdict(boots), 'better');
    // A far better sword and a far worse one.
    assert.equal(judge.verdict(item('sword', 40, 'epic', 'w4')), 'better');
    assert.equal(judge.verdict(item('sword', 1, 'common', 'w5')), 'worse');
    // Every verdict is one of three, as its change says.
    for (const [index, baseId] of ['sword', 'shield', 'chainmail', 'helmet', 'boots', 'gloves', 'amulet', 'ring'].entries()) {
      const one = item(baseId, 10 + index * 3, index % 2 ? 'rare' : 'common', `any-${index}`);
      assert.equal(judge.verdict(one), powerVerdict(judge.of(one).change));
      assert.ok(['better', 'worse', 'same'].includes(judge.verdict(one)));
    }
  });
});

describe('Moc of a companion', () => {
  const skills = content.skills.filter((skill) => skill.classId === 'cleric' && !skill.evolution).slice(0, 2).map((skill) => skill.id);
  const aspergillum = item('aspergillum', 30, 'rare', 'c1');
  const companion = { id: 'c-1', name: 'Bogna', appearance: 'female', classId: 'cleric', level: 30, xp: 0, traits: [], skills, profession: 'gathering', story: 0, gear: [aspergillum] };
  const owner = { level: 30, classLevel: 30 };

  test("what an item gives a companion in place of what it wears, as the character's (Towarzysze, 12.12.2026)", () => {
    const powers = companionPowers(companion, owner, content);
    assert.equal(powers.now, companionPower(companion, owner, content));
    assert.ok(powers.now > 0);
    assert.deepEqual(powers.of(aspergillum), { item: powers.worn('weapon'), change: 0 });
    assert.equal(powers.worn('weapon'), powers.now - powers.empty('weapon'));
    assert.ok(powers.worn('weapon') > 0);
    // Nothing on its head: the hood's own Moc is all the change.
    const hood = item('hood', 30, 'rare', 'c2');
    assert.equal(powers.of(hood).item, powers.of(hood).change);
    assert.ok(powers.of(hood).change > 0);
    assert.ok(powers.of(item('aspergillum', 60, 'epic', 'c3')).change > 0);
    assert.ok(powers.of(item('aspergillum', 1, 'common', 'c4')).change < 0);
  });
});

describe('the report in the simplified mode', () => {
  test('the line of the stat points of new levels says they went out by the class (1692 B)', () => {
    const character = { ...newCharacter('warrior'), level: 10, classLevel: 10 };
    const lines = (one) => levelUpMessages(one, { level: 12 }, content).join('\n');
    const points = String(content.balance.statRule.pointsPerLevel * 2);
    assert.match(lines(character), new RegExp(`Zdobyto wolne punkty statystyk: \\+${points}`));
    assert.match(lines({ ...character, simple: true }), new RegExp(`Zdobyto punkty statystyk: \\+${points}\\. Rozdały się same według klasy\\.`));
    assert.doesNotMatch(lines({ ...character, simple: true }), /wolne punkty/);
  });
});

describe('„Załóż najlepsze” (#287)', () => {
  // A wearer whose worth is its items' values, doubled by a magic weapon,
  // with a helmet worth 10 beside a magic weapon and 1 without.
  /** @param {any[]} gear */
  const judgeOf = (gear) => {
    /** @param {any[]} items */
    const value = (items) => {
      const magic = items.some((one) => one.slot === 'weapon' && one.magic);
      return items.reduce((sum, one) => sum + (one.wantsMagic && magic ? 10 : one.value), 0) * (magic ? 2 : 1);
    };
    return { now: value(gear), power: (/** @type {any} */ item) => value([...gear.filter((one) => one.slot !== item.slot), item]) };
  };
  const worn = [
    { slot: 'weapon', value: 5 },
    { slot: 'head', value: 3 },
  ];
  const plain = { slot: 'weapon', value: 6 };
  const magic = { slot: 'weapon', value: 4, magic: true };
  const weak = { slot: 'head', value: 2 };
  const good = { slot: 'head', value: 4 };
  const charmed = { slot: 'head', value: 1, wantsMagic: true };
  const boots = { slot: 'feet', value: 1 };

  test('in each slot what raises the Moc most, counted with what the slots before took; the shares add up to the rise', () => {
    const { picks, before, after } = bestGear(judgeOf, /** @type {any} */ (worn), /** @type {any} */ ([plain, magic, weak, good, charmed, boots]), ['weapon', 'head', 'feet']);
    assert.deepEqual(
      picks.map(({ item, change }) => [item, change]),
      [
        [magic, 6],
        [charmed, 14],
        [boots, 2],
      ],
    );
    assert.equal(before, 8);
    assert.equal(after, 30);
  });

  test('a pick that pays only after a later slot changed is found on the next round', () => {
    const { picks, before, after } = bestGear(judgeOf, /** @type {any} */ (worn), /** @type {any} */ ([plain, magic, weak, good, charmed]), ['head', 'weapon']);
    // Round one: the better helmet, then the magic weapon; round two: the
    // helmet that wants it. The head's share: 1 and then 12.
    assert.deepEqual(
      picks.map(({ item, change }) => [item, change]),
      [
        [charmed, 13],
        [magic, 7],
      ],
    );
    assert.equal(after - before, 20);
  });

  test('nothing better: no picks, and the Moc stays', () => {
    const { picks, before, after } = bestGear(judgeOf, /** @type {any} */ (worn), /** @type {any} */ ([weak, { slot: 'weapon', value: 5 }]), ['weapon', 'head']);
    assert.deepEqual(picks, []);
    assert.equal(after, before);
  });

  test("on a real character, by powerJudge: the bag's better weapon goes on, a worse one stays", () => {
    const character = newCharacter('warrior');
    character.level = 30;
    const old = { ...item('sword', 10, 'common', 'best-old'), slot: 'weapon' };
    const better = item('sword', 30, 'epic', 'best-better');
    const worse = item('sword', 2, 'common', 'best-worse');
    const { picks, before, after } = bestGear((gear) => powerJudge(character, gear, content), [old], [worse, better], ['weapon']);
    assert.deepEqual(
      picks.map(({ item: one }) => one),
      [better],
    );
    assert.equal(after, powerJudge(character, [better], content).now);
    assert.equal(picks[0].change, after - before);
  });
});
