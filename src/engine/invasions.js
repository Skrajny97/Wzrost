// @ts-check
// Najazdy: an invasion through the Szczelina between two dimensions (the
// author, 22.12.2026: „ktoś komuś zaburza wyprawę i musi z nim stoczyć
// walkę, ale to daje super nagrody, jeśli się wygra z Najeźdźcą”;
// data/invasions.json, src/server/invasions.js; DECISIONS.md, „Najazdy”). A
// character that has opened its Szczelina may invade another open one on an
// exploration. The Najeźdźca is that exploration's last fight, which plays
// by itself (the author: „jako ostatnią, która decyduje, czy i co dostaje
// jeden lub drugi”): it comes alone, with a penalty for its strength, against
// the character and those who went along, as the exploration left them. This
// module has who may invade whom, that penalty, the fight, and what each
// result brings. Pure: the seed and the time are the server's.

import { simulateFight } from './combat.js';
import { combatantView } from './combatant.js';
import { companionCombatant, companionPower } from './companions.js';
import { faintForfeit, placeMaterial } from './hunt.js';
import { randomItem } from './items.js';
import { fightPotions } from './potions.js';
import { gearPower } from './preview.js';
import { arenaRules, duelRules, duelTempo, duelist, exploringHourGold, judgeShare } from './pvp-arena.js';
import { createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ character: Record<string, any>, equipped: Record<string, any>[], name: string }} Fighter A side's character as it is saved (pvp-arena.js). */
/** @typedef {{ gold: number, materials: Record<string, number> }} Toll What a lost defence costs. */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const invasionRules = (content) => content.invasions ?? null;

// The levels a character of `level` may invade: at most target.levelShare of
// the higher of the two levels apart, and at low levels target.levelMin
// levels, as the Arena picks its rivals (1706 A).
/**
 * @param {number} level
 * @param {number} other
 * @param {Content} content
 * @returns {boolean}
 */
export function invasionLevels(level, other, content) {
  const { levelShare, levelMin } = invasionRules(content).target;
  return Math.abs(level - other) <= Math.max(levelMin, levelShare * Math.max(level, other));
}

// Whether an exploration may be invaded at `now`: long enough and not over
// yet. Its last fight comes as it ends, so nobody needs time to answer.
/**
 * @param {{ kind: string, minutes: number, ends_at: number }} activity
 * @param {number} now
 * @param {Content} content
 * @returns {boolean}
 */
export function invasionTime(activity, now, content) {
  const { minutes, secondsLeft } = invasionRules(content).target;
  return activity.kind === 'hunt' && activity.minutes >= minutes && activity.ends_at - now >= secondsLeft * 1000;
}

// How strong a character is for the Kara Najeźdźcy: its Moc (gearPower), as
// its card shows it; and a hired companion's beside it (companionPower).
/**
 * @param {Fighter} fighter
 * @param {Content} content
 * @returns {number}
 */
export const invasionPower = ({ character, equipped }, content) => Math.max(1, gearPower(/** @type {any} */ (character), /** @type {any} */ (equipped), content));

/**
 * @param {Fighter} target
 * @param {Record<string, any>[]} mates As invasionFight's.
 * @param {Content} content
 * @returns {number[]}
 */
export const invasionPowers = (target, mates, content) => [
  invasionPower(target, content),
  ...mates.map((mate) => (mate.companion ? companionPower(mate.companion, /** @type {any} */ (target.character), content) : invasionPower(/** @type {any} */ (mate), content))),
];

// The strength of a side of several against one: `powers`, the Moc of each.
// They fall one after another, so two of the same Moc are worth 1.73 of one
// and three 2.45, not two and three. Work in progress: on the first trial
// fights the plain sum tells the even fight better.
/**
 * @param {number[]} powers
 * @returns {number}
 */
export function sidePower(powers) {
  const sum = powers.reduce((total, one) => total + one, 0);
  const squares = powers.reduce((total, one) => total + one * one, 0);
  return Math.sqrt((sum * sum + squares) / 2);
}

// The Kara Najeźdźcy: the share taken off a Najeźdźca's blows and HP in the
// other dimension, by how many times stronger it is than the side it meets
// (`power`, its invasionPower; `rival`, the side's sidePower): 1 -
// ratio^-penalty.pull, so it keeps a part of its edge and never gains by
// coming with its gear off (what is left of its Moc still grows with the
// Moc). None for one no stronger.
/**
 * @param {number} power
 * @param {number} rival
 * @param {Content} content
 * @returns {number} A share, in whole percent: 0.18 for −18%.
 */
export function invaderPenalty(power, rival, content) {
  const { pull, most } = invasionRules(content).penalty;
  const ratio = power / Math.max(1, rival);
  return ratio <= 1 ? 0 : Math.min(most, Math.round(100 * (1 - ratio ** -pull)) / 100);
}

// What the exploration left of the potions taken along (`potions`): those
// not drunk.
/**
 * @param {Record<string, any>} hunt
 * @param {Record<string, number>} [potions]
 * @returns {Record<string, number>}
 */
export const potionsAfter = (hunt, potions = {}) =>
  Object.fromEntries(
    Object.entries(potions)
      .map(([id, count]) => /** @type {[string, number]} */ ([id, count - (hunt.potionsUsed?.[id] ?? 0)]))
      .filter(([, count]) => count > 0),
  );

// The last fight of an invaded exploration: the Najeźdźca as it was when it
// attacked, at full HP with its penalty, alone, against the side as the
// exploration left it: the character (`target`: its Fighter with `hp`,
// `mana` and the potions left), and those who went with it (`mates`), each
// a hired companion ({ companion, hp }) or an echo of the Przymierze (a
// Fighter with its `hp` and `mana`), the fallen ones left out by the
// caller. The rules are the Arena's for teams (team-arena.js): the
// characters' blows are made for creatures of several times their HP, so
// without the duels' tempo a fight of characters is short, from level 100 on
// down to a few moves (1495 A); at level 60 it came out the same way in half
// the moves (tools/invasions-sim.mjs), so the exploration's own rules are
// still a choice. Each has the HP of its card, so the HP the
// exploration left goes straight in. When the moves run out, the judge
// looks at the HP bars; a draw is a defence, as the Najeźdźca has not beaten
// its rival. `tempo`: the tool's own.
/**
 * @param {{ target: Fighter & { hp: number, mana?: number | null, potions?: Record<string, number>, healBelow?: number }, mates?: Record<string, any>[], invader: Fighter, penalty: number, seed: unknown, tempo?: number | null }} last
 * @param {Content} content
 * @param {{ record?: boolean }} [options]
 */
export function invasionFight({ target, mates = [], invader, penalty, seed, tempo: own = null }, content, { record = true } = {}) {
  const { duel, texts } = arenaRules(content);
  const tempo = own ?? duelTempo(target.character.level, invader.character.level, content);
  const left = (/** @type {Record<string, any>} */ unit, /** @type {Record<string, any>} */ state) => ({
    ...unit,
    hp: Math.max(1, Math.min(unit.maxHp, state.hp)),
    ...(state.mana !== null && state.mana !== undefined && { mana: Math.min(unit.maxMana ?? 0, state.mana) }),
  });
  const kit = fightPotions(target.potions ?? {}, target.healBelow ?? content.potionUse?.healBelow, content);
  /** @type {Record<string, any>} */
  const first = { ...left(duelist(target, 'a0', 'ally', tempo, content), target), ...(Object.keys(kit).length > 0 && { potions: kit }) };
  /** @type {Record<string, any>[]} */
  const allies = [
    first,
    ...mates.map((mate, index) => {
      const id = `a${index + 1}`;
      if (!mate.companion) return left(duelist(/** @type {any} */ (mate), id, 'ally', tempo, content), mate);
      const unit = companionCombatant(mate.companion, { id, hp: mate.hp, level: target.character.level, classLevel: target.character.classLevel }, content);
      return { ...unit, side: 'ally', ...(tempo !== 1 && { blow: 1 / tempo }) };
    }),
  ];
  const whole = duelist(invader, 'e0', 'enemy', tempo, content);
  const maxHp = Math.max(1, Math.round(whole.maxHp * (1 - penalty)));
  /** @type {Record<string, any>} */
  const foe = penalty > 0 ? { ...whole, maxHp, hp: maxHp, damageScale: whole.damageScale * (1 - penalty) } : whole;
  const moves = Math.round((duel.maxMoves / 2) * (allies.length + 1));
  // combat.js is not checked yet.
  const fight = simulateFight(/** @type {any} */ ({ allies, enemies: [foe], rng: createRng(`invasion:${seed}`), content, record, maxActions: moves, even: true, duel: duelRules(content) }));
  const shares = { target: judgeShare(fight, allies), invader: judgeShare(fight, [foe]) };
  const limit = fight.won === null;
  const won = limit ? shares.target >= shares.invader - duel.drawMargin : fight.won === true;
  /** @type {Record<string, any>[]} */
  const events = [...fight.events];
  if (limit && record) {
    const [ahead, mine, theirs] = won ? [first, shares.target, shares.invader] : [foe, shares.invader, shares.target];
    const percent = (/** @type {number} */ share) => Math.max(0, Math.round(share * 100));
    events.push({ t: (events.at(-1)?.t ?? 0) + 1, kind: 'limit', text: say(texts, 'limitWin', 0, { moves, name: ahead.name, mine: percent(mine), theirs: percent(theirs) }) });
  }
  return {
    winner: /** @type {'target' | 'invader'} */ (won ? 'target' : 'invader'),
    moves: fight.actions,
    limit,
    drunk: /** @type {string[]} */ (fight.drunk),
    hpAfter: Math.max(0, /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === 'a0')).hp),
    fight: record ? { allies: allies.map((unit) => combatantView(unit, foe.level, content)), enemies: [combatantView(foe, first.level, content)], events, won } : null,
  };
}

// What a lost defence costs: `toll` of the exploration's gold, rounded down,
// and of its creatures' materials all together, to the nearest whole piece,
// the commonest pieces first, so the rare ones stay with who found them (an
// hour's exploration leaves two pieces at most, eight hours' about ten). From the exploration as it was simulated when it
// set out (hunts.js, keptRun), before any event at its end; nothing from one
// that ends in a faint, which brings nothing itself, nor where none is kept.
/**
 * @param {Record<string, any> | null} hunt
 * @param {Content} content
 * @returns {Toll}
 */
export function invasionToll(hunt, content) {
  const share = invasionRules(content).toll;
  const brought = hunt ? faintForfeit(hunt) : null;
  const rank = (/** @type {string} */ key) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === key.split(':')[1]);
  /** @type {[string, number][]} */
  const found = Object.entries(brought?.materials ?? {});
  let left = Math.round(found.reduce((sum, [, count]) => sum + count, 0) * share);
  /** @type {Record<string, number>} */
  const materials = {};
  for (const [key, count] of [...found].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))) {
    const taken = Math.min(left, count);
    if (taken > 0) materials[key] = taken;
    left -= taken;
  }
  return { gold: Math.floor(Math.max(0, brought?.gold ?? 0) * share), materials };
}

// The exploration less the toll its lost defence cost, as its report counts
// it: never below none.
/**
 * @template {Record<string, any>} T
 * @param {T} hunt
 * @param {Toll} toll
 * @returns {T}
 */
export function withToll(hunt, toll) {
  const materials = { ...(hunt.materials ?? {}) };
  for (const [key, count] of Object.entries(toll.materials)) {
    const left = (materials[key] ?? 0) - count;
    if (left > 0) materials[key] = left;
    else delete materials[key];
  }
  return { ...hunt, gold: hunt.gold > 0 ? Math.max(0, hunt.gold - toll.gold) : hunt.gold, materials };
}
