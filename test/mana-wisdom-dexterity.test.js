// Mana ×2, Mądrość and Zręczność (the author, 20.11.2026: „zwiększ jeszcze
// bardziej użycie many by mikstury miały sens, myślę, że dwukrotne
// zwiększenie użycia to minimum” and „Daj też boost jakiś dla statystyki
// Mądrość i chyba Zręczność”). A skill costs its whole cost and 6% of the
// maximum mana, a summon priced in a share of it twice that share; the
// players' duels pay the same since 1495 A (until then as before:
// balance.skills.duelManaCost). Mądrość
// strengthens the healing and mana potions, in every fight, in the threat
// and from the bag, and the stats screen says so: 1% for every 20 points, at
// most 50%, the same for every class (balance.potionWisdom: the potions
// belong to Alchemia, not to the balance of the classes). A point
// of Zręczność gives a Łucznik and a Cień 3 of dodge rating, and the
// creatures keep 2 (balance.monsters.dodgePerDexterity).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  createRng,
  duelist,
  extraValues,
  faintChances,
  monsterCombatant,
  playerCombatant,
  potionBonus,
  simulateFight,
  statShares,
} from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

// A Wojownik of level 12 with `wisdom` points more and the skill asked for.
function wise(wisdom, skills = {}) {
  const { character, equipped } = typicalCharacter('warrior', 12, content);
  const points = { ...character.points, wisdom: (character.points.wisdom ?? 0) + wisdom };
  return { character: { ...character, classLevel: Math.max(character.classLevel, 10), points, skills }, equipped };
}
const unitOf = ({ character, equipped }, hpShare = 1) => {
  const unit = playerCombatant({ character, equipped, name: 'Mira' }, content);
  return { ...unit, hp: Math.round(unit.maxHp * hpShare) };
};
const sturdy = () => ({ ...monsterCombatant({ monsterId: 'boar', level: 12, id: 'e0', name: 'Wróg' }, content), hp: 5000, maxHp: 5000 });
const fight = (seed, ally, foe = sturdy()) => simulateFight({ allies: [ally], enemies: [foe], rng: createRng(seed), content, record: true });
const drunk = (result, effect) => result.events.find((event) => event.kind === 'potion' && event.effect === effect);

describe('Mana ×2, Mądrość and Zręczność (20.11.2026)', () => {
  test('the numbers in the data', () => {
    const { skills, potionWisdom, combat, monsters } = content.balance;
    assert.deepEqual(skills.manaCost, { base: 1, share: 0.06, manaShareFactor: 2 });
    assert.equal(skills.duelManaCost, undefined);
    assert.deepEqual(potionWisdom, { per: 20, step: 0.01, cap: 0.5 });
    for (const agile of ['archer', 'shadow']) assert.equal(content.classesById[agile].statGives.dexterity.dodge, 3);
    assert.equal(combat.dodgeCap, 0.3);
    assert.equal(monsters.dodgePerDexterity, 2);
  });

  test('Mądrość: 1% more of what the potions restore for every whole 20 points, at most 50%, for every class', () => {
    const at = (wisdom) => potionBonus(wisdom, content.balance);
    assert.deepEqual([at(0), at(19), at(20), at(39), at(245), at(999), at(1000), at(5000)], [0, 0, 0.01, 0.01, 0.12, 0.49, 0.5, 0.5]);
    assert.equal(potionBonus(500, { ...content.balance, potionWisdom: undefined }), 0);
    for (const { statGives } of content.classes) assert.ok(Object.values(statGives).every((effects) => effects.potions === undefined));
  });

  test('a healing potion heals and a mana potion restores a share more with Mądrość, in the fight', () => {
    const heal = { id: 'lesser-healing', accusative: 'Mniejszą miksturę leczenia', amount: 0.2, below: 0.4 };
    const plain = unitOf(wise(0), 0.6);
    const sage = unitOf(wise(400), 0.6);
    assert.ok(sage.potionBonus > (plain.potionBonus ?? 0) + 0.1);
    assert.equal(drunk(fight('lecz', { ...plain, potions: { heal } }), 'heal').amount, Math.round(0.2 * (1 + (plain.potionBonus ?? 0)) * plain.maxHp));
    assert.equal(drunk(fight('lecz', { ...sage, potions: { heal } }), 'heal').amount, Math.round(0.2 * (1 + sage.potionBonus) * sage.maxHp));
    // However late it is drunk: since 26.12.2026 the heals of the skills fade
    // in a fight that drags on and give nothing from its 70th move on
    // (balance.combat.healFade), but a potion is used up, so it gives all it
    // says. Against a foe striking a third as hard it is drunk after that.
    const weak = { ...sturdy(), damageScale: sturdy().damageScale * 0.3 };
    const long = fight('lecz', { ...plain, potions: { heal } }, weak);
    const late = drunk(long, 'heal');
    const { from, perMove } = content.balance.combat.healFade;
    const moves = new Set(long.events.slice(0, long.events.indexOf(late)).filter(({ kind }) => ['hit', 'crit', 'dodge'].includes(kind)).map(({ actor, t }) => `${actor} ${t}`));
    assert.ok(moves.size > from + 1 / perMove, `drunk after ${moves.size} moves`);
    assert.equal(late.amount, Math.round(0.2 * (1 + (plain.potionBonus ?? 0)) * plain.maxHp));
    // A mana potion when Potężny cios lacks mana, as much more.
    const mana = { id: 'lesser-mana', accusative: 'Mniejszą miksturę many', amount: 0.3 };
    const striker = unitOf(wise(400, { 'power-strike': 1 }));
    const restored = drunk(fight('mana', { ...striker, potions: { mana } }), 'mana');
    assert.ok(restored, 'drunk');
    assert.ok(restored.amount <= Math.round(0.3 * (1 + striker.potionBonus) * striker.maxMana));
    assert.ok(restored.amount > Math.round(0.3 * striker.maxMana));
  });

  test('the threat counts the healing potions as strong as Mądrość makes them', () => {
    const { character, equipped } = wise(800);
    // The place above its level: in its own none is lost either way.
    const areaId = 'viper-heaps';
    const healing = { count: 3, amount: 0.2, below: 0.4, potions: { 'lesser-healing': 3 } };
    const input = { character, equipped, areaId, healing };
    // The same character with stronger potions (`potionPower`).
    const weak = faintChances(input, content);
    const strong = faintChances({ ...input, character: { ...character, potionPower: 0.6 } }, content);
    assert.ok(Object.keys(strong).every((minutes) => strong[minutes] <= weak[minutes] + 1e-12));
    assert.ok(Object.keys(strong).some((minutes) => strong[minutes] < weak[minutes]), JSON.stringify([weak, strong]));
  });

  test('Postać › Statystyki: what Mądrość gives the potions', () => {
    const { character, equipped } = wise(400);
    const shares = statShares(character, equipped, content);
    const unit = unitOf({ character, equipped });
    assert.equal(shares.wisdom.potions, unit.potionBonus);
    for (const stat of content.statIds.filter((id) => id !== 'wisdom')) assert.equal(shares[stat].potions, undefined, stat);
    const extra = extraValues(character, equipped, content);
    assert.deepEqual(extra.potions, { bonus: unit.potionBonus });
  });

  test('a skill costs its whole cost and 6%, a summon twice its share; in the players\' duels the same (1495 A)', () => {
    const { character, equipped } = typicalCharacter('mage', 60, content);
    const arcanist = { ...character, classLevel: 60, evolution: 'arcanist', skills: { fireball: 1, 'elemental-summon': 1 } };
    const fighter = playerCombatant({ character: arcanist, equipped, name: 'Mira' }, content);
    const cost = (unit, id) => unit.skills.find((skill) => skill.id === id).mana;
    const fireball = content.skillsById.fireball.mana;
    assert.equal(cost(fighter, 'fireball'), fireball + Math.round(fighter.maxMana * 0.06));
    assert.equal(cost(fighter, 'elemental-summon'), Math.round(fighter.maxMana * 0.5));
    const inDuel = duelist({ character: arcanist, equipped, name: 'Mira' }, 'a0', 'ally', content);
    assert.equal(inDuel.maxMana, fighter.maxMana);
    assert.equal(cost(inDuel, 'fireball'), cost(fighter, 'fireball'));
    assert.equal(cost(inDuel, 'elemental-summon'), cost(fighter, 'elemental-summon'));
  });

  test('Zręczność: 3 of dodge rating a point for a Łucznik, 2 for the creatures as before', () => {
    const { character, equipped } = typicalCharacter('archer', 60, content);
    const rating = (points) => playerCombatant({ character: { ...character, points: { ...character.points, dexterity: points } }, equipped, name: 'Mira' }, content).dodgeRating;
    assert.ok(Math.abs(rating(500) - rating(400) - 300) < 1e-9);
    // The creatures keep their number, not the characters'.
    const wolf = monsterCombatant({ monsterId: 'wolf', level: 60, id: 'e0' }, content);
    const shared = monsterCombatant({ monsterId: 'wolf', level: 60, id: 'e0' }, { ...content, balance: { ...content.balance, monsters: { ...content.balance.monsters, dodgePerDexterity: 3 } } });
    assert.ok(wolf.dodgeRating > 0);
    assert.ok(Math.abs(shared.dodgeRating / wolf.dodgeRating - 1.5) < 1e-9);
  });
});
