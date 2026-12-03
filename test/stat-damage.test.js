// The weapon gives less and the main stat more (the author, 28.11.2026:
// „Chodzi o to by broń mniej dawała, czyli obniżyć jej wpływ na obrażenia
// względem głównych statystyk a nie jakieś poziomy”; DECISIONS.md, „Broń
// daje mniej, statystyka główna więcej (28.11.2026)”): half of a
// character's blow base from its weapon and half from the stat its weapon
// hits with (balance.combat.statDamage, statDamage of each class), the
// usual character of each class hitting as before, a better weapon giving
// about half its extra, the main stat mattering more, and with no share
// the numbers of before.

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
import { GEAR_SETS, companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

// The same game with the whole blow base from the weapon, as before.
const before = (() => {
  const raw = loadData();
  raw.balance.combat.statDamage = { ...raw.balance.combat.statDamage, share: 0 };
  return buildContent(raw);
})();

// The game with the items the curves of statDamage were fitted to
// (28.11.2026), up to Tier XII: Tier XIII (from class level 300,
// 3.12.2026) came after, and its better weapon gives half its extra, as any
// better weapon does (DECISIONS.md, „Tier XIII przedmiotów (3.12.2026)”).
// With `share`, the share of the blow base from the stat.
/** @param {number} [share] */
const upToTierXii = (share) => {
  const raw = loadData();
  if (share !== undefined) raw.balance.combat.statDamage = { ...raw.balance.combat.statDamage, share };
  raw['item-bases'] = raw['item-bases'].filter((/** @type {{ classLevel?: number }} */ base) => !((base.classLevel ?? 0) >= 300));
  return buildContent(raw);
};
const fitted = upToTierXii();
const fittedBefore = upToTierXii(0);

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
  test('the rule: half from the stat from the 50th level, none up to the 25th, straight between', () => {
    const rule = content.balance.combat.statDamage;
    assert.equal(rule.share, 0.5);
    assert.deepEqual([1, 10, 25, 30, 50, 120, 500].map((level) => statDamageShare(level, content.balance)), [0, 0, 0, 0.1, 0.5, 0.5, 0.5]);
    assert.equal(statDamageShare(100, before.balance), 0);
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
    // A form that counts two stats as one has its own part of each point,
    // its next forms too; the other forms their class's.
    const part = (classId, form) => statDamageOf(gearKey(classId, form, content), content);
    assert.deepEqual(
      [part('archer', 'storm-archer'), part('archer', 'thunder-lord'), part('archer', 'hunter'), part('cleric', 'grand-inquisitor'), part('cleric', 'demon-slayer')],
      [0.86, 0.86, 0.87, 1.07, 1.07],
    );
    assert.deepEqual([part('archer', 'sniper'), part('shadow', 'necromancer'), part('warrior', null)], [1, 1, 1]);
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
          const expected = share === 1 ? [item.damage.min, item.damage.max] : [Math.max(1, Math.round(item.damage.min * share)), Math.max(1, Math.round(item.damage.max * share))];
          assert.deepEqual([unit.weapon.min, unit.weapon.max], expected, `${character.evolution ?? cls.id} at ${level}`);
        }
      }
    }
  });

  test('the start of the game as before: up to the 25th level every blow the same', () => {
    for (const cls of content.classes) {
      for (const level of [2, 5, 10, 18, 25]) {
        for (let set = 0; set < 3; set++) {
          const player = playerOf('realistic', cls.id, level, content, set);
          assert.equal(blow(player, content), blow(player, before), `${cls.id} ${level}`);
        }
      }
    }
  });

  test('the usual character of each class hits as before, within 4%, from the 50th level to the 400th, with the items the curves were fitted to', () => {
    for (const level of [50, 100, 150, 200, 300, 400]) {
      for (const cls of fitted.classes) {
        let now = 0;
        let was = 0;
        for (let set = 0; set < GEAR_SETS; set++) {
          const player = playerOf('realistic', cls.id, level, fitted, set);
          now += blow(player, fitted);
          was += blow(player, fittedBefore);
        }
        const change = now / was - 1;
        assert.ok(Math.abs(change) < 0.04, `${cls.id} at ${level}: ${(change * 100).toFixed(1)}%`);
      }
    }
  });

  test('Tier XIII: from the 325th level the usual character hits 8–22% harder than with Tier XII, its better weapon giving half its extra', () => {
    for (const level of [325, 400, 500]) {
      for (const cls of content.classes) {
        let now = 0;
        let xii = 0;
        for (let set = 0; set < GEAR_SETS; set++) {
          now += blow(playerOf('realistic', cls.id, level, content, set), content);
          xii += blow(playerOf('realistic', cls.id, level, fitted, set), fitted);
        }
        const gain = now / xii - 1;
        assert.ok(gain > 0.08 && gain < 0.22, `${cls.id} at ${level}: +${(gain * 100).toFixed(1)}%`);
      }
    }
  });

  test('every evolution path within 7% of its blow before', () => {
    for (const level of [100, 200, 300]) {
      for (const cls of content.classes) {
        const paths = content.skills.filter((skill) => skill.classId === cls.id).map((skill) => skill.id);
        for (const path of paths) {
          let now = 0;
          let was = 0;
          let form = '';
          for (let set = 0; set < GEAR_SETS; set += 2) {
            const player = playerOf('realistic', cls.id, level, content, set, path);
            form = player.character.evolution;
            now += blow(player, content);
            was += blow(player, before);
          }
          const change = now / was - 1;
          assert.ok(Math.abs(change) < 0.07, `${form} at ${level}: ${(change * 100).toFixed(1)}%`);
        }
      }
    }
  });

  test('a better weapon gives about half its extra, the main stat more than before', () => {
    for (const cls of content.classes) {
      for (const level of [100, 200]) {
        const player = playerOf('realistic', cls.id, level, content, 0);
        const better = { ...player, equipped: strongerWeapon(player.equipped, 1.3) };
        const rise = (game) => blow(better, game) / blow(player, game) - 1;
        const ratio = rise(content) / rise(before);
        assert.ok(ratio > 0.4 && ratio < 0.6, `${cls.id} at ${level}: a weapon 30% stronger gives ${(rise(content) * 100).toFixed(1)}% instead of ${(rise(before) * 100).toFixed(1)}%`);
        // 10% more of the stat the weapon hits with: about 3% before, more now.
        const stat = playerCombatant({ ...player, name: 'x' }, content).weapon.scaling;
        const up = (game) => blow(player, game, { [stat]: 0.1 }) / blow(player, game) - 1;
        assert.ok(up(before) < 0.045, `${cls.id} at ${level}: ${(up(before) * 100).toFixed(1)}% before`);
        assert.ok(up(content) > up(before) + 0.035, `${cls.id} at ${level}: +10% ${stat} gives ${(up(content) * 100).toFixed(1)}% instead of ${(up(before) * 100).toFixed(1)}%`);
      }
    }
  });

  test('fists as before; the companions as a character since 1287 B', () => {
    const player = playerOf('realistic', 'warrior', 120, content, 0);
    const bare = { ...player, equipped: player.equipped.filter((item) => item.slot !== 'weapon') };
    assert.equal(blow(bare, content), blow(bare, before));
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
