// @ts-check
// „Średnio w walce” of the Statystyki (DECISIONS.md, „Średnio w walce: druga
// liczba przy „Obrażeniach””): how much HP the character takes on average
// from a usual creature of its level between one move of the creature and the
// next. „Obrażenia” beside it is one plain blow, and players compared their
// classes by it: a player asked whether it was a mistake that a Kleryk had five
// times as much as a Cień. Of two forms of one evolution „Obrażenia” points at
// the one that takes more in the game's own fights no oftener than a tossed
// coin, this number in more than four pairs of five.
//
// It has no formula of its own: it is what simulateFight gives, by the rules
// of balance.realDamage.
//   - The character as its fights take it (playerCombatant), at full HP and
//     mana, and somebody at its side who only stands there and takes a part of
//     the blows, as nearly every fight of the game is fought in company.
//     `alone`: the same with nobody, for the Kleryk's forms with Samotność.
//   - One usual creature of its level: the average armour, resistance, dodge,
//     Will and speed of the creatures of the explorations, of the families as
//     often as they are met, striking with a plain blow. Its blows take the
//     same share of anybody's HP, so a better armour changes nothing here.
//   - Time counts, not blows: who moves twice as often takes twice as much. A
//     blow that misses takes nothing but the time.
//   - The fights last from five to fifteen moves of the creature, about as long
//     as on the Arena. In one of a hundred the mana runs out, for each form at
//     another moment, and half of them strike at least twice weaker.
//   - No luck: every blow is the middle one, and every chance comes over the
//     fights as often as it says (rollsOf). The same character always gets the
//     same number, and what makes it stronger does not lower it by chance.

import { simulateFight } from './combat.js';
import { cappedChance, kValue, reduction } from './formulas.js';
import { createRng, rngOf, shuffled } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Combatant A fighter as playerCombatant makes it. */
/** @typedef {import('./rng.js').Rng} Rng */

// More HP than anybody takes in one of these fights.
const ENDLESS = 1e12;
// How much more HP than the character takes in a fight the creature has in the
// same fight fought to its fall.
const SPARE = 1.02;

// The rating of armour, resistance, dodge or Will that takes `share` at a level:
// `reduction` the other way round.
/**
 * @param {number} share
 * @param {number} level
 * @param {Content} content
 */
const ratingOf = (share, level, content) => (share / (1 - share)) * kValue(level, content.balance);

// The usual creature, as the character meets it. Its blow is as strong as
// takes `loses` of the character's HP in a fight of the middle length, past its
// armour and its dodge and with a part of the blows on the one beside it.
/**
 * @param {Combatant} unit
 * @param {boolean} alone
 * @param {Content} content
 * @returns {Combatant}
 */
function usualCreature(unit, alone, content) {
  const { balance } = content;
  const { combat, realDamage: rule } = balance;
  const { level } = unit;
  const { creature } = rule;
  const drawn = combat.targetWeights[unit.position] * (unit.feat?.aggro ?? 1);
  const aimed = alone ? 1 : drawn / (drawn + combat.targetWeights[MATE.position]);
  const landing = 1 - cappedChance(unit.dodgeRating, level, combat.dodgeCap, balance);
  const blows = ((rule.moves[0] + rule.moves[1]) / 2) * aimed * landing;
  const blow = (rule.loses * unit.maxHp) / blows / (1 - reduction(unit.armor, level, balance));
  return {
    id: 'e0',
    side: 'enemy',
    name: '',
    isPlayer: false,
    monsterId: 'usual',
    elite: false,
    champion: false,
    position: 'front',
    level,
    weapon: { attackName: '', category: 'physical', min: blow, max: blow },
    damageScale: 1,
    armor: ratingOf(creature.armor, level, content),
    magicResist: ratingOf(creature.magicResist, level, content),
    dodgeRating: ratingOf(creature.dodge / combat.dodgeCap, level, content),
    willRating: ratingOf(creature.will / combat.willCap, level, content),
    critRating: 0,
    speed: creature.speed,
  };
}

// The one at its side: a companion as tough as the character, who never gets
// to a move of its own.
const MATE = { id: 'a1', side: 'ally', name: '', isPlayer: false, companion: true, position: 'middle', weapon: { attackName: '', category: 'physical', min: 0, max: 0 }, damageScale: 0, dodgeRating: 0, critRating: 0, willRating: 0, speed: 1e-6 };

// The `roll`-th roll of a kind, a number from 0 to 1 for each of the fights: one
// from each of as many equal parts, shuffled, as the threat estimate draws its
// encounters (threat.js). They hang on nothing of the character's, so a
// better chance turns some misses into hits and never a hit into a miss.
/** @type {Map<string, number[]>} */
const rolls = new Map();
/**
 * @param {string | number} kind
 * @param {number} roll
 * @param {number} fights
 * @returns {number[]}
 */
function rollsOf(kind, roll, fights) {
  const key = `${fights}:${kind}:${roll}`;
  let list = rolls.get(key);
  if (!list) {
    const rng = createRng(`real-damage:${key}`);
    list = shuffled(Array.from({ length: fights }, (_, part) => part), rng).map((part) => (part + rng.next()) / fights);
    rolls.set(key, list);
  }
  return list;
}

// The dice of the `turn`-th of the fights. The chances that differ are rolled
// each apart, in the order they first come, so one roll more or less of one
// moves none of the others.
/**
 * @param {number} turn
 * @param {number} fights
 * @returns {Rng}
 */
function evenDice(turn, fights) {
  /** @type {Map<string | number, number>} */
  const counts = new Map();
  /** @type {Map<number, number>} */
  const chances = new Map();
  const draw = (/** @type {string | number} */ kind) => {
    const roll = counts.get(kind) ?? 0;
    counts.set(kind, roll + 1);
    return rollsOf(kind, roll, fights)[turn];
  };
  return {
    ...rngOf(() => draw('any')),
    weighted: rngOf(() => draw('aim')).weighted,
    float: (min, max) => (min + max) / 2,
    chance: (probability) => {
      if (probability <= 0 || probability >= 1) return probability >= 1;
      if (!chances.has(probability)) chances.set(probability, chances.size);
      return draw(/** @type {number} */ (chances.get(probability))) < probability;
    },
  };
}

// HP taken from the creature for each of its moves, over all the fights.
/**
 * @param {Combatant} unit
 * @param {boolean} alone
 * @param {Content} content
 */
function takenPerMove(unit, alone, content) {
  const { combat, realDamage: rule } = content.balance;
  const { fights, moves: [shortest, longest] } = rule;
  const { families, speed } = rule.creature;
  const creature = usualCreature(unit, alone, content);
  const { level, maxHp, armor, magicResist } = unit;
  const allies = [{ ...unit, hp: maxHp }, ...(alone ? [] : [{ ...MATE, level, armor, magicResist, maxHp, hp: maxHp }])];
  // The time between two moves of the creature.
  const step = combat.moveTime / speed;
  let taken = 0;
  let time = 0;
  for (let turn = 0; turn < fights; turn++) {
    const until = step * (shortest + (longest - shortest) * rollsOf('length', 0, fights)[turn]);
    /** @param {number} hp */
    const fought = (hp) => simulateFight({ allies, enemies: [{ ...creature, family: families[turn % families.length], hp, maxHp: hp }], rng: evenDice(turn, fights), content, until, maxActions: Infinity });
    // First with a creature that never falls, then the same again with one
    // that has just more HP than that took: it goes down as the fight goes on,
    // so the skills for a foe low on HP come to work, and one that finishes
    // it off (Cios ostateczny) ends the fight sooner.
    const life = Math.ceil(fought(ENDLESS).dealt[unit.id] * SPARE);
    const fight = life > 0 ? fought(life) : null;
    taken += fight?.won ? life : (fight?.dealt[unit.id] ?? 0);
    time += fight?.won ? fight.clock : until;
  }
  return (taken / time) * step;
}

/**
 * What of a fighter the number hangs on, as text: not its name, its looks nor
 * the HP it has now. The same text, the same number.
 * @param {Combatant} unit
 */
export const realDamageKey = ({ id, side, name, appearance, skin, outfit, form, hp, recovery, potionBonus, ...fighter }) => JSON.stringify(fighter);

/**
 * What the character takes on average from a usual creature of its level
 * between two moves of it (`average`), and, for a form that strikes harder
 * with nobody at its side (a trait's `alone`, Samotność), what it takes then
 * (`alone`, else null).
 * @param {Combatant} unit the character as it goes into a fight (playerCombatant)
 * @param {Content} content
 * @returns {{ average: number, alone: number | null }}
 */
export function realDamage(unit, content) {
  return {
    average: Math.round(takenPerMove(unit, false, content)),
    alone: unit.feat?.alone ? Math.round(takenPerMove(unit, true, content)) : null,
  };
}
