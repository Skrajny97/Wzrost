// Zręczność przebija pancerz (1588 B, the author's choice, 9.12.2026): the
// blows of a character, a companion or a pact's echo skip ¾ of the share of
// the dodge chance their dodge rating gives against the target's level
// (balance.combat.dexPierce), so at most 22,5%; the creatures pierce
// nothing, and neither do the blows of the summons and the pets, which are
// the creatures' own. Everywhere alike: the Arena, the explorations, the
// Towers and the Labirynt. The Statystyki show it among the Parametry
// dodatkowe, the companion's card under its dodge. Since 0.7.26 (1689 A) a
// Łucznik's blows skip the share of its whole dodge chance
// (balance.combat.dexPierceByClass), so at most 30%.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { armorPierce, cappedChance, companionCombatant, companionValues, createRng, extraValues, monsterCombatant, playerCombatant, simulateFight, statShares } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const balance = content.balance;
const tuning = balance.combat;
// The same game without the pierce, to set the blows side by side.
const without = { ...content, balance: { ...balance, combat: { ...tuning, dexPierce: 0, dexPierceByClass: {} } } };

// Equal but for the last bits of a float (0,75 × 0,3 is 0,22499…).
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} ≠ ${expected}`);

// A realistic character of a class at a level, on a path (null: the main one).
const playerAt = (classId, level, path = null) => playerOf('realistic', classId, level, content, 0, path);

// What the character's blows (its summons' too) took in 60 moves from a
// creature of its level with 20 000 of armour and HP that never runs out,
// in the game as it is (`game`).
function dealtBy({ character, equipped }, game) {
  const level = character.level;
  const me = playerCombatant({ character, equipped, name: 'Mira', id: 'a1', side: 'ally' }, game);
  const monsterId = Object.values(content.monstersById).find((monster) => !monster.boss).id;
  const foe = { ...monsterCombatant({ monsterId, level, id: 'e1' }, game), hp: 1e9, maxHp: 1e9, armor: 20000 };
  return simulateFight({ allies: [me], enemies: [foe], rng: createRng('pierce'), content: game, maxActions: 60 }).dealt.a1;
}

describe('Zręczność przebija pancerz (1588 B)', () => {
  test('the numbers in the data: ¾ of the dodge chance, at most 22,5%; a Łucznik\'s whole, at most 30%', () => {
    assert.equal(tuning.dexPierce, 0.75);
    near(tuning.dexPierce * tuning.dodgeCap, 0.225);
    assert.deepEqual(tuning.dexPierceByClass, { archer: 1 });
    near(tuning.dexPierceByClass.archer * tuning.dodgeCap, 0.3);
  });

  test('a character pierces ¾ of its dodge chance against the target\'s level, a Łucznik the whole; a creature nothing', () => {
    const archer = playerAt('archer', 200);
    const unit = playerCombatant({ ...archer, name: 'Mira' }, content);
    const pierce = armorPierce(unit, 200, balance);
    assert.equal(pierce, cappedChance(unit.dodgeRating, 200, tuning.dodgeCap, balance));
    assert.ok(pierce > 0.1 && pierce <= 0.3, String(pierce));
    const shadow = playerCombatant({ ...playerAt('shadow', 200), name: 'Mira' }, content);
    const shade = armorPierce(shadow, 200, balance);
    assert.equal(shade, 0.75 * cappedChance(shadow.dodgeRating, 200, tuning.dodgeCap, balance));
    assert.ok(shade > 0.1 && shade <= 0.225, String(shade));
    // Against a foe of a higher level, less.
    assert.ok(armorPierce(unit, 260, balance) < pierce);
    const monsterId = Object.values(content.monstersById).find((monster) => !monster.boss).id;
    const creature = monsterCombatant({ monsterId, level: 200, id: 'e1' }, content);
    assert.ok(creature.dodgeRating > 0);
    assert.equal(armorPierce(creature, 200, balance), 0);
    assert.equal(armorPierce(unit, 200, without.balance), 0);
  });

  test('a companion pierces as a character does, and its card shows it under the dodge', () => {
    const companion = { id: 'archer-1', name: 'Bogna', appearance: 'female', classId: 'archer', level: 100, xp: 10, traits: [], skills: [], profession: 'gathering', story: 0, gear: [] };
    const unit = companionCombatant(companion, { level: 100, classLevel: 100 }, content);
    assert.equal(unit.companion, true);
    const pierce = armorPierce(unit, 100, balance);
    assert.ok(pierce > 0);
    const values = companionValues(companion, { level: 100, classLevel: 100 }, content);
    assert.equal(values.armorPierce, pierce);
    // A Łucznik, its whole dodge chance; a Cień, ¾ of it.
    near(values.armorPierce, values.dodge);
    const shadow = { ...companion, id: 'shadow-1', classId: 'shadow' };
    const shade = companionValues(shadow, { level: 100, classLevel: 100 }, content);
    assert.ok(shade.armorPierce > 0);
    near(shade.armorPierce, 0.75 * shade.dodge);
  });

  test('the blows of a Łucznik and a Cień take more from an armoured foe; a summoner\'s summons take as much as before', () => {
    for (const [classId, path] of [['archer', null], ['shadow', null], ['shadow', 'shadow-dance']]) {
      const player = playerAt(classId, 200, path);
      const more = dealtBy(player, content) / dealtBy(player, without);
      assert.ok(more > 1.05, `${player.character.evolution}: ×${more}`);
    }
    // A Nekromanta's skeletons and a Druid's beasts strike with their claws
    // and swords, physical blows, and the summoner's own blows are spells:
    // the summoner's Zręczność gives its summons nothing.
    for (const [classId, path, form] of [['shadow', 'poisoned-blade', 'necromancer'], ['mage', 'mana-shield', 'druid']]) {
      const player = playerAt(classId, 100, path);
      assert.equal(player.character.evolution, form);
      assert.ok(armorPierce(playerCombatant({ ...player, name: 'Mira' }, content), 100, balance) > 0);
      assert.equal(dealtBy(player, content), dealtBy(player, without), form);
    }
  });

  test('Postać › Statystyki: the Parametry dodatkowe show the pierce, and Zręczność gives it', () => {
    const { character, equipped } = playerAt('archer', 200);
    const extra = extraValues(character, equipped, content);
    const unit = playerCombatant({ character, equipped, name: 'Mira' }, content);
    assert.equal(extra.armorPierce.chance, armorPierce(unit, character.level, balance));
    assert.equal(extra.armorPierce.share, 1);
    near(extra.armorPierce.cap, 0.3);
    assert.ok(statShares(character, equipped, content).dexterity.armorPierce > 0);
    const shadow = playerAt('shadow', 200);
    const shade = extraValues(shadow.character, shadow.equipped, content).armorPierce;
    assert.equal(shade.share, 0.75);
    near(shade.cap, 0.225);
  });
});
