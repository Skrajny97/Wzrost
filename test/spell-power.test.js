// Moc czarów (1689 A, the author's choice): the armour's parts give about
// as much Odporność na magię as Pancerz (1686 A, balance.items.resistShare:
// a szata and a komża 120%, the lighter parts 100%, a kolczuga, a hełm and a
// tarcza 80%), so the spells of a character, a companion or a pact's echo,
// their summons' and pets' too, hit balance.combat.spellPower (×1,5) times
// harder, instead of skipping a share of the Odporność na magię (the author:
// „to przebicie odporności na magię jednak artificial za bardzo”). The
// creatures strike as before and hold as much more Odporność na magię as
// takes the stronger spells back from a foe of their level
// (creatureMagicResist). The Łucznik's blows pierce the armour by his whole
// dodge chance, the others' by ¾ of it (balance.combat.dexPierceByClass;
// the author: „Łucznik sobie nie radzi na arenie, szczególnie jako Mistrz
// Łuku”). The Statystyki show the power among the Parametry dodatkowe.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  combatValues,
  armorPierce,
  cappedChance,
  companionCombatant,
  createRng,
  creatureMagicResist,
  extraValues,
  kValue,
  monsterCombatant,
  playerCombatant,
  simulateFight,
  spellPower,
} from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const balance = content.balance;
// The same game with the spells as strong as before, to set the blows side
// by side.
const without = { ...content, balance: { ...balance, combat: { ...balance.combat, spellPower: 1 } } };

// A realistic character of a class at a level, on its main path.
const playerAt = (classId, level = 200) => playerOf('realistic', classId, level, content, 0, null);
const plainMonster = Object.values(content.monstersById).find((monster) => !monster.boss && !monster.magicResist).id;
const resistantMonster = Object.values(content.monstersById).find((monster) => !monster.boss && monster.magicResist).id;

// What the character dealt in 60 moves to a creature with HP that never
// runs out: of a level, with its own Odporność na magię or a fixed one.
function dealtBy({ character, equipped }, game, { monsterId = plainMonster, level = 200, magicResist } = {}) {
  const me = playerCombatant({ character, equipped, name: 'Mira', id: 'a1', side: 'ally' }, game);
  const foe = { ...monsterCombatant({ monsterId, level, id: 'e1' }, game), hp: 1e9, maxHp: 1e9, ...(magicResist !== undefined && { magicResist }) };
  return simulateFight({ allies: [me], enemies: [foe], rng: createRng('power'), content: game, maxActions: 60 }).dealt.a1;
}

// What a creature that strikes with magic dealt the character in 60 moves.
function takenBy({ character, equipped }, monsterId, game) {
  const me = { ...playerCombatant({ character, equipped, name: 'Mira', id: 'a1', side: 'ally' }, game), hp: 1e9, maxHp: 1e9 };
  const foe = { ...monsterCombatant({ monsterId, level: 200, id: 'e1' }, game), hp: 1e9, maxHp: 1e9 };
  return simulateFight({ allies: [me], enemies: [foe], rng: createRng('power'), content: game, maxActions: 60 }).dealt.e1;
}

describe('Moc czarów (1689 A)', () => {
  test('the numbers in the data: spells ×1,5, the Łucznik pierces by his whole dodge chance, the armour gives about as much as its Pancerz', () => {
    assert.equal(balance.combat.spellPower, 1.5);
    assert.equal(balance.combat.dexPierce, 0.75);
    assert.deepEqual(balance.combat.dexPierceByClass, { archer: 1 });
    assert.equal(/** @type {Record<string, unknown>} */ (balance.combat).spellPierce, undefined);
    assert.deepEqual(balance.items.resistShare, { robe: 1.2, surplice: 1.2, tunic: 1, hood: 1, cowl: 1, gloves: 1, boots: 1, chainmail: 0.8, helmet: 0.8, shield: 0.8 });
  });

  test('a character and a companion strike ×1,5; a creature as it is', () => {
    const { character, equipped } = playerAt('mage');
    assert.equal(spellPower(playerCombatant({ character, equipped, name: 'Mira' }, content), balance), 1.5);
    const companion = { id: 'mage-1', name: 'Bogna', appearance: 'female', classId: 'mage', level: 100, xp: 10, traits: [], skills: [], profession: 'gathering', story: 0, gear: [] };
    const unit = companionCombatant(companion, { level: 100, classLevel: 100 }, content);
    assert.equal(unit.companion, true);
    assert.equal(spellPower(unit, balance), 1.5);
    assert.equal(spellPower(monsterCombatant({ monsterId: plainMonster, level: 200, id: 'e1' }, content), balance), 1);
    assert.equal(spellPower(playerCombatant({ character, equipped, name: 'Mira' }, content), without.balance), 1);
  });

  test("a Mag's and a Kleryk's spells take half as much more from the same Odporność na magię; a Wojownik's blows as much as before", () => {
    for (const classId of ['mage', 'cleric']) {
      const player = playerAt(classId);
      const more = dealtBy(player, content, { magicResist: 20000 }) / dealtBy(player, without, { magicResist: 20000 });
      assert.ok(more > 1.4 && more < 1.6, `${player.character.evolution}: ×${more}`);
    }
    const warrior = playerAt('warrior');
    assert.equal(dealtBy(warrior, content), dealtBy(warrior, without));
  });

  test("a creature's Odporność na magię takes the stronger spells back from a foe of its level: power × (own + K) − K", () => {
    for (const monsterId of [plainMonster, resistantMonster]) {
      const monster = content.monstersById[monsterId];
      for (const level of [1, 100, 300, 500]) {
        const own = monster.magicResist ? monster.magicResist.base + monster.magicResist.perLevel * (level - 1) : 0;
        const k = kValue(level, balance);
        assert.equal(creatureMagicResist(monster, level, balance), Math.round(1.5 * (own + k) - k), `${monsterId} ${level}`);
        assert.equal(creatureMagicResist(monster, level, without.balance), Math.round(own), `${monsterId} ${level}`);
        assert.equal(monsterCombatant({ monsterId, level, id: 'e1' }, content).magicResist, creatureMagicResist(monster, level, balance));
      }
    }
  });

  test("a Mag's and a Kleryk's spells hurt a creature of their level as before; one far below them harder, one far above softer", () => {
    for (const classId of ['mage', 'cleric']) {
      const player = playerAt(classId);
      for (const monsterId of [plainMonster, resistantMonster]) {
        const same = dealtBy(player, content, { monsterId }) / dealtBy(player, without, { monsterId });
        assert.ok(Math.abs(same - 1) < 0.02, `${classId} ${monsterId} 200: ×${same}`);
        const below = dealtBy(player, content, { monsterId, level: 100 }) / dealtBy(player, without, { monsterId, level: 100 });
        assert.ok(below > 1.03, `${classId} ${monsterId} 100: ×${below}`);
        const above = dealtBy(player, content, { monsterId, level: 300 }) / dealtBy(player, without, { monsterId, level: 300 });
        assert.ok(above < 0.97, `${classId} ${monsterId} 300: ×${above}`);
      }
    }
  });

  test("a creature's spells hit as before, and the armour's Odporność na magię stands about as high as its Pancerz", () => {
    const monsterId = Object.values(content.monstersById).find((monster) => !monster.boss && monsterCombatant({ monsterId: monster.id, level: 200, id: 'e1' }, content).weapon.category === 'magical').id;
    for (const classId of ['warrior', 'mage', 'cleric']) {
      const player = playerAt(classId);
      assert.equal(takenBy(player, monsterId, content), takenBy(player, monsterId, without), classId);
      const unit = playerCombatant({ ...player, name: 'Mira' }, content);
      assert.ok(unit.magicResist > unit.armor * 0.6 && unit.magicResist < unit.armor * 1.6, `${classId}: ${unit.magicResist} / ${unit.armor}`);
    }
  });

  test("the Łucznik's blows pierce the armour by his whole dodge chance, the others' by ¾ of it", () => {
    for (const classId of ['archer', 'warrior', 'mage']) {
      const { character, equipped } = playerAt(classId);
      const unit = playerCombatant({ character, equipped, name: 'Mira' }, content);
      const chance = cappedChance(unit.dodgeRating, 200, balance.combat.dodgeCap, balance);
      assert.ok(chance > 0, classId);
      assert.equal(armorPierce(unit, 200, balance), (classId === 'archer' ? 1 : 0.75) * chance, classId);
    }
    assert.equal(armorPierce(monsterCombatant({ monsterId: plainMonster, level: 200, id: 'e1' }, content), 200, balance), 0);
  });

  test('Postać › Statystyki: the Obrażenia have the power in them, with nothing told apart (25.12.2026)', () => {
    for (const [classId, times] of [['mage', 1.5], ['cleric', 1.5], ['warrior', 1], ['archer', 1], ['shadow', 1]]) {
      const { character, equipped } = playerAt(classId);
      const values = combatValues(character, equipped, content);
      assert.equal(values.spell, times, classId);
      assert.ok(Math.abs((values.damageMin + values.damageMax) / 2 / values.damage - times) < 0.02, `${classId}: ${values.damageMin}–${values.damageMax}, ${values.damage}`);
      assert.equal('spellPower' in extraValues(character, equipped, content), false);
    }
  });
});
