// Czary przebijają Odporność na magię (1686 A, the author's choice,
// 11.12.2026): the armour's parts give about as much Odporność na magię as
// Pancerz (balance.items.resistShare: a szata and a komża 120%, the lighter
// parts 100%, a kolczuga, a hełm and a tarcza 80%), and the spells of a
// character, a companion or a pact's echo, their summons' too, skip 70% of
// the target's Odporność na magię (balance.combat.spellPierce), as Zręczność
// pierces the armour. The creatures and the pets pierce nothing.
// Everywhere alike: the Arena, the explorations, the Towers, the Labirynt,
// the Postrach Krainy and the Bestia Gildii. The Statystyki show it among
// the Parametry dodatkowe.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { companionCombatant, createRng, extraValues, monsterCombatant, playerCombatant, simulateFight, spellPierce } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const balance = content.balance;
// The same game without the pierce, to set the blows side by side.
const without = { ...content, balance: { ...balance, combat: { ...balance.combat, spellPierce: 0 } } };

// A realistic character of a class at level 200, on its main path.
const playerAt = (classId) => playerOf('realistic', classId, 200, content, 0, null);
const plainMonster = Object.values(content.monstersById).find((monster) => !monster.boss).id;

// What the character dealt in 60 moves to a creature of its level with
// 20 000 Odporności na magię and HP that never runs out.
function dealtBy({ character, equipped }, game) {
  const me = playerCombatant({ character, equipped, name: 'Mira', id: 'a1', side: 'ally' }, game);
  const foe = { ...monsterCombatant({ monsterId: plainMonster, level: 200, id: 'e1' }, game), hp: 1e9, maxHp: 1e9, magicResist: 20000 };
  return simulateFight({ allies: [me], enemies: [foe], rng: createRng('pierce'), content: game, maxActions: 60 }).dealt.a1;
}

// What a creature that strikes with magic dealt the character in 60 moves.
function takenBy({ character, equipped }, monsterId, game) {
  const me = { ...playerCombatant({ character, equipped, name: 'Mira', id: 'a1', side: 'ally' }, game), hp: 1e9, maxHp: 1e9 };
  const foe = { ...monsterCombatant({ monsterId, level: 200, id: 'e1' }, game), hp: 1e9, maxHp: 1e9 };
  return simulateFight({ allies: [me], enemies: [foe], rng: createRng('pierce'), content: game, maxActions: 60 }).dealt.e1;
}

describe('Czary przebijają Odporność na magię (1686 A)', () => {
  test('the numbers in the data: 70% of the Odporność na magię, and the armour gives about as much as its Pancerz', () => {
    assert.equal(balance.combat.spellPierce, 0.7);
    assert.deepEqual(balance.items.resistShare, { robe: 1.2, surplice: 1.2, tunic: 1, hood: 1, cowl: 1, gloves: 1, boots: 1, chainmail: 0.8, helmet: 0.8, shield: 0.8 });
  });

  test('a character and a companion pierce 70%; a creature nothing', () => {
    const { character, equipped } = playerAt('mage');
    assert.equal(spellPierce(playerCombatant({ character, equipped, name: 'Mira' }, content), balance), 0.7);
    const companion = { id: 'mage-1', name: 'Bogna', appearance: 'female', classId: 'mage', level: 100, xp: 10, traits: [], skills: [], profession: 'gathering', story: 0, gear: [] };
    const unit = companionCombatant(companion, { level: 100, classLevel: 100 }, content);
    assert.equal(unit.companion, true);
    assert.equal(spellPierce(unit, balance), 0.7);
    assert.equal(spellPierce(monsterCombatant({ monsterId: plainMonster, level: 200, id: 'e1' }, content), balance), 0);
    assert.equal(spellPierce(playerCombatant({ character, equipped, name: 'Mira' }, content), without.balance), 0);
  });

  test("a Mag's and a Kleryk's spells take more from a foe with much Odporność na magię; a Wojownik's blows as much as before", () => {
    for (const classId of ['mage', 'cleric']) {
      const player = playerAt(classId);
      const more = dealtBy(player, content) / dealtBy(player, without);
      assert.ok(more > 1.5, `${player.character.evolution}: ×${more}`);
    }
    const warrior = playerAt('warrior');
    assert.equal(dealtBy(warrior, content), dealtBy(warrior, without));
  });

  test("a creature's spells pierce nothing, and the armour's Odporność na magię stands about as high as its Pancerz", () => {
    const monsterId = Object.values(content.monstersById).find((monster) => !monster.boss && monsterCombatant({ monsterId: monster.id, level: 200, id: 'e1' }, content).weapon.category === 'magical').id;
    for (const classId of ['warrior', 'mage', 'cleric']) {
      const player = playerAt(classId);
      assert.equal(takenBy(player, monsterId, content), takenBy(player, monsterId, without), classId);
      const unit = playerCombatant({ ...player, name: 'Mira' }, content);
      assert.ok(unit.magicResist > unit.armor * 0.6 && unit.magicResist < unit.armor * 1.6, `${classId}: ${unit.magicResist} / ${unit.armor}`);
    }
  });

  test('Postać › Statystyki: the Parametry dodatkowe show the pierce', () => {
    const { character, equipped } = playerAt('mage');
    assert.equal(extraValues(character, equipped, content).spellPierce, 0.7);
  });
});
