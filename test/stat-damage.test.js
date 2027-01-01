// The weapon gives less and the main stat more (the author, 28.11.2026:
// „Chodzi o to by broń mniej dawała, czyli obniżyć jej wpływ na obrażenia
// względem głównych statystyk a nie jakieś poziomy”; DECISIONS.md, „Broń
// daje mniej, statystyka główna więcej (28.11.2026)”), and since the
// statistics of 22.12.2026 (3353 C) two thirds of a character's blow base
// from the stat its weapon hits with and a third from the weapon
// (about: more for a Wojownik, less for a Kleryk)
// (balance.combat.statDamage, statDamage of each class): a better weapon
// gives about a third of its extra, the main stat matters more, and with no
// share the numbers of before. How hard a usual character hits is the
// statistics' (test/stat-rule.test.js). Since 23.12.2026 the stat's part
// grows from the first level on, not from the 25th, and since 1.01.2027 past
// the 50th too: there the upgraded weapons had outgrown it, so that it gave
// half of a blow and not two thirds.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  buildContent,
  companionCombatant,
  createRng,
  gearKey,
  generateItem,
  playerCombatant,
  statBlend,
  statDamageOf,
  statDamagePerPoint,
  statDamageShare,
  upgradedItem,
  weaponShareOf,
} from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

// The same game with the whole blow base from the weapon, as before.
const before = (() => {
  const raw = loadData();
  raw.balance.combat.statDamage = { ...raw.balance.combat.statDamage, share: 0 };
  return buildContent(raw);
})();

/**
 * @param {{ character: Record<string, any>, equipped: Record<string, any>[] }} player
 * @param {Record<string, any>} game
 * @param {Record<string, number> | null} [boost]
 */
function blow({ character, equipped }, game, boost = null) {
  const unit = playerCombatant({ character, equipped, name: 'x', statBoost: boost }, game);
  return ((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale;
}

/** @param {Record<string, any>[]} equipped @param {number} by */
const strongerWeapon = (equipped, by) =>
  equipped.map((item) => (item.slot === 'weapon' ? { ...item, damage: { min: Math.round(item.damage.min * by), max: Math.round(item.damage.max * by) } } : item));

describe('the blow base from the weapon and the main stat', () => {
  test('the rule: two thirds from the stat at the 50th level, none at the first, straight between, and more and more past it', () => {
    const rule = content.balance.combat.statDamage;
    assert.equal(rule.share, 0.667);
    const shares = (levels, balance = content.balance) => levels.map((level) => Math.round(statDamageShare(level, balance) * 1000) / 1000);
    assert.deepEqual(shares([1, 10, 25, 30, 50]), [0, 0.123, 0.327, 0.395, 0.667]);
    assert.ok(rule.later[0][0] > rule.fullLevel && rule.later.at(-1)[1] <= 0.8);
    for (let level = 51; level <= 500; level += 1) {
      const [was, is] = [level - 1, level].map((one) => statDamageShare(one, content.balance));
      assert.ok(is > was && is - was < 0.001, `${level}: ${is} after ${was}`);
    }
    assert.deepEqual(shares([500, 600]), [rule.later.at(-1)[1], rule.later.at(-1)[1]]);
    // Without the points past the full level it stays as it is there.
    const flat = { ...content.balance, combat: { ...content.balance.combat, statDamage: { ...rule, later: undefined } } };
    assert.deepEqual(shares([50, 120, 500], flat), [0.667, 0.667, 0.667]);
    assert.equal(statDamageShare(100, { ...before.balance, combat: { ...before.balance.combat, statDamage: { ...rule, share: 0 } } }), 0);
    // The curve: as the first point before it, straight between, as the last past it.
    const curve = [
      [25, 0.2],
      [50, 0.3],
    ];
    assert.deepEqual([1, 25, 37.5, 50, 300].map((level) => Math.round(statDamagePerPoint(level, curve) * 1000) / 1000), [0.2, 0.2, 0.25, 0.3, 0.3]);
    assert.equal(statDamagePerPoint(100, []), 0);
    // The blend: as the weapon's damage times it, the stat's part in place of the weapon's.
    assert.equal(statBlend(100, 500, 0.2, 0.5), 1);
    assert.equal(statBlend(100, 1000, 0.2, 0.5), 1.5);
    assert.equal(statBlend(100, 1000, 0.2, 0), 1);
    for (const cls of content.classes) assert.ok(cls.statDamage.length > 0, cls.id);
    // A form that counts two stats as one, or whose strength is in what it
    // calls, has its own part of each point (`statDamage`), its next forms no
    // smaller one; the other forms their class's.
    const part = (classId, form) => statDamageOf(gearKey(classId, form, content), content);
    for (const form of content.evolutions) {
      const own = part(form.classId, form.id);
      assert.ok(own > 0.8 && own < 2, `${form.id}: ${own}`);
      if (form.from) assert.ok(own >= part(form.classId, form.from), `${form.id}: ${own} after ${part(form.classId, form.from)}`);
    }
    for (const [classId, form] of [['archer', 'sniper'], ['shadow', 'assassin'], ['warrior', 'barbarian'], ['mage', 'ice-lord'], ['cleric', 'priest'], ['warrior', null]]) assert.equal(part(classId, form), 1, form ?? classId);
  });

  test('with no share every number as before: the weapon as its item, the form’s share on it', () => {
    for (const cls of before.classes) {
      const paths = before.skills.filter((skill) => skill.classId === cls.id).map((skill, index) => (index === 0 ? null : skill.id));
      for (const path of paths) {
        for (const level of [60, 150, 250]) {
          const { character, equipped } = playerOf('realistic', cls.id, level, before, 0, path);
          const unit = playerCombatant({ character, equipped, name: 'x' }, before);
          const item = upgradedItem(/** @type {Record<string, any>} */ (equipped.find((one) => one.slot === 'weapon')), before);
          // The Nekromanta's kostury and the Wielki Inkwizytor's swords by their
          // share, and since 2.12.2026 every form with summons (weaponDamage).
          const share = weaponShareOf(character.evolution, before);
          const expected = [Math.max(1, item.damage.min * share), Math.max(1, item.damage.max * share)];
          assert.deepEqual([unit.weapon.min, unit.weapon.max], expected, `${character.evolution ?? cls.id} at ${level}`);
        }
      }
    }
  });

  test('at the start of the game the weapon gives most of the blow, and the main stat more with every level', () => {
    for (const cls of content.classes) {
      let last = 0;
      for (const level of [5, 12, 20, 30, 40]) {
        const rises = [0, 1, 2].map((set) => {
          const player = playerOf('realistic', cls.id, level, content, set);
          const share = blow({ ...player, equipped: strongerWeapon(player.equipped, 1.5) }, content) / blow(player, content) - 1;
          return share / 0.5;
        });
        const weapon = rises.reduce((sum, value) => sum + value, 0) / rises.length;
        if (level <= 12) assert.ok(weapon > 0.6, `${cls.id} ${level}: the weapon gives ${weapon.toFixed(2)}`);
        else assert.ok(1 - weapon > last, `${cls.id} ${level}: the stat gives ${(1 - weapon).toFixed(2)}, ${last.toFixed(2)} before`);
        last = 1 - weapon;
      }
    }
  });

  test('a better weapon gives a part of its extra, the main stat more than before', () => {
    for (const cls of content.classes) {
      for (const level of [100, 200]) {
        const player = playerOf('realistic', cls.id, level, content, 0);
        const better = { ...player, equipped: strongerWeapon(player.equipped, 1.3) };
        const rise = (game) => blow(better, game) / blow(player, game) - 1;
        const ratio = rise(content) / rise(before);
        assert.ok(ratio > 0.15 && ratio < 0.6, `${cls.id} at ${level}: a weapon 30% stronger gives ${(rise(content) * 100).toFixed(1)}% instead of ${(rise(before) * 100).toFixed(1)}%`);
        // 10% more of the stat the weapon hits with: about 3% before, more now.
        const stat = playerCombatant({ ...player, name: 'x' }, content).weapon.scaling;
        const up = (game) => blow(player, game, { [stat]: 0.1 }) / blow(player, game) - 1;
        assert.ok(up(before) < 0.045, `${cls.id} at ${level}: ${(up(before) * 100).toFixed(1)}% before`);
        assert.ok(up(content) > up(before) + 0.035, `${cls.id} at ${level}: +10% ${stat} gives ${(up(content) * 100).toFixed(1)}% instead of ${(up(before) * 100).toFixed(1)}%`);
      }
    }
  });

  test('fists as before, by the stat of the class; the companions as a character since 1287 B', () => {
    const player = playerOf('realistic', 'warrior', 120, content, 0);
    const bare = { ...player, equipped: player.equipped.filter((item) => item.slot !== 'weapon') };
    assert.equal(blow(bare, content), blow(bare, before));
    for (const [classId, stat] of [['warrior', 'strength'], ['archer', 'dexterity'], ['mage', 'intellect'], ['cleric', 'intellect'], ['shadow', 'dexterity']]) {
      const one = playerOf('realistic', classId, 5, content, 0);
      assert.equal(playerCombatant({ character: one.character, equipped: one.equipped.filter((item) => item.slot !== 'weapon'), name: 'x' }, content).weapon.scaling, stat, classId);
    }
    // A companion wears all a character wears at the character's levels
    // (1287 B), so its blow takes the main stat's share as a character's
    // (statBase), no longer all from its weapon.
    for (const companion of companionsOf(player.plan, 120, 0, content)) {
      const at = { level: player.character.level, classLevel: player.character.classLevel };
      const now = companionCombatant(companion, at, content);
      const was = companionCombatant(companion, at, before);
      assert.notDeepEqual([now.weapon.min, now.weapon.max], [was.weapon.min, was.weapon.max], companion.classId);
    }
  });

  test('a weapon from an item keeps the ratio of its smallest and largest blow', () => {
    const item = generateItem({ baseId: 'axe', level: 120, rarityId: 'epic' }, createRng('topór-120'), content);
    const player = playerOf('realistic', 'warrior', 120, content, 0);
    const equipped = player.equipped.map((one) => (one.slot === 'weapon' ? item : one));
    const now = playerCombatant({ character: player.character, equipped, name: 'x' }, content).weapon;
    const ratio = item.damage.max / item.damage.min;
    assert.ok(Math.abs(now.max / now.min - ratio) < 0.02, `${now.min}–${now.max} against ${item.damage.min}–${item.damage.max}`);
  });
});
