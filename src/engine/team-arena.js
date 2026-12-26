// @ts-check
// The Arena drużynowa (#233; data/settlement.json, arena.teams;
// src/server/team-arena.js, src/client/team-arena.js), a part of the Arena
// in the Osada beside its duels and its Karty. The author, 10.12.2026:
// „moduł Areny drużynowej, w której gracz walczy z innymi graczami wraz z
// posiadanymi towarzyszami. To da więcej sensu istnienia modułowi
// towarzyszy.” As the duels (pvp-arena.js): asynchronous, three rivals of a
// near level and a similar rating, the rival's team defending itself as it is
// saved, and only the ratings change. A team is the character with the
// companions who go on its explorations (teamCompanions), all at full HP.
// Pure: the seed and the time are the server's.

import { simulateFight } from './combat.js';
import { combatantView } from './combatant.js';
import { companionCombatant, companionsGoingMost, companionStays } from './companions.js';
import { arenaReward, arenaRewardTiers, arenaRules, duelist, duelRules, duelTempo, judgeShare } from './pvp-arena.js';
import { createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./pvp-arena.js').Fighter & { companions: Record<string, any>[] }} TeamFighter A side's character as it is saved, with the companions who fight beside it. */
/** @typedef {{ systemPoints: number, gold: number, itemRarity: string | null }} TeamReward */

/**
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const teamArenaRules = (content) => arenaRules(content)?.teams ?? null;

// The game's data as the duels' helpers (pvp-arena.js) read the Arena
// drużynowa's own numbers from it: its fights a day, its rivals and their
// draws, its rating and its season in place of the duels', so that
// fightsLeft, rerollsLeft, ratingChanges, ratingStakes, drawRivals,
// seasonFactor and seasonRating count its own. The duel's rules (the
// tempo, the fading heals, the reflection's cap) and the rewards' tiers
// stay the duels'.
/**
 * @param {Content} content
 * @returns {Content}
 */
export function teamArenaContent(content) {
  const arena = arenaRules(content);
  const { fightsPerDay, rivals, rating, season } = arena.teams;
  return { ...content, settlement: { ...content.settlement, arena: { ...arena, fightsPerDay, rivals, rating, season } } };
}

// The companions of a character's team, of its hired ones (`companions`,
// as its Osada stores them): those who go on its explorations, not told to
// stay in the Kwatery, at most as many as go there (companionsGoingMost),
// in their order. Their wounds do not count, as the Arena's fights are
// fought at full HP, and a Drużyna keeps none of them home, as it keeps
// them only from its own explorations (the Portals take them so too).
/**
 * @param {Record<string, any>[] | null | undefined} companions
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export const teamCompanions = (companions, content) => (companions ?? []).filter((companion) => !companionStays(companion)).slice(0, companionsGoingMost(content));

// A companion in a battle, beside the character it fights for (`owner`,
// its level and class level, companionCombatant), as slow as a duelist:
// with its own HP, its blows `tempo` times weaker (duelist, #469).
/**
 * @param {Record<string, any>} companion
 * @param {Record<string, any>} owner
 * @param {string} id
 * @param {'ally' | 'enemy'} side
 * @param {number} tempo
 * @param {Content} content
 * @returns {Record<string, any>}
 */
function teamMate(companion, owner, id, side, tempo, content) {
  // companions.js is not checked yet.
  const unit = companionCombatant(/** @type {any} */ (companion), { id, level: owner.level, classLevel: owner.classLevel }, content);
  return { ...unit, side, ...(tempo !== 1 && { blow: 1 / tempo }) };
}

// A battle of the attacker's team (`attacker`: { character, equipped, name,
// companions }) with the rival's (`defender`), from the server's `seed`:
// the same teams and seed give the same battle. The characters fight as at
// the duels (duelist), the companions beside them (teamMate), the battle
// going as many times slower as a duel of the two characters
// (duelTempo), by the duels' own rules (duelRules), the fighters picking
// their targets as players do (`even`). The team with someone still
// standing wins; a battle that goes on and on is ended by the judge after
// battle.movesPerFighter moves for each fighter, the team with the bigger
// share of its fighters' HP bars left together winning (judgeShare), or a
// draw when the shares differ by battle.drawMargin at most, the judge's
// words closing the log. `result` is the attacker's: 'win', 'loss' or
// 'draw'; `shares`, each team's judge's share; `fight`, for the playback
// (src/client/arena.js), the attacker's team at the bottom. `record:
// false` skips the log (the simulation).
/**
 * @param {{ attacker: TeamFighter, defender: TeamFighter, seed: string | number }} teams
 * @param {Content} content
 * @param {{ record?: boolean }} [options]
 */
export function teamBattle({ attacker, defender, seed }, content, { record = true } = {}) {
  const { battle, texts } = /** @type {Record<string, any>} */ (teamArenaRules(content));
  const tempo = duelTempo(attacker.character.level, defender.character.level, content);
  /**
   * @param {TeamFighter} team
   * @param {string} prefix
   * @param {'ally' | 'enemy'} side
   */
  const fighters = (team, prefix, side) => [
    duelist(team, `${prefix}0`, side, tempo, content),
    ...team.companions.map((companion, index) => teamMate(companion, team.character, `${prefix}${index + 1}`, side, tempo, content)),
  ];
  const allies = fighters(attacker, 'a', 'ally');
  const enemies = fighters(defender, 'e', 'enemy');
  const moves = battle.movesPerFighter * (allies.length + enemies.length);
  // combat.js is not checked yet.
  const fight = simulateFight(/** @type {any} */ ({ allies, enemies, rng: createRng(`team-arena:${seed}`), content, record, maxActions: moves, even: true, duel: duelRules(content) }));
  const shares = { attacker: judgeShare(fight, allies), defender: judgeShare(fight, enemies) };
  const limit = fight.won === null;
  /** @type {import('./pvp-arena.js').Result} */
  let result;
  if (!limit) result = fight.won ? 'win' : 'loss';
  else if (Math.abs(shares.attacker - shares.defender) <= battle.drawMargin) result = 'draw';
  else result = shares.attacker > shares.defender ? 'win' : 'loss';
  /** @type {Record<string, any>[]} */
  const events = [...fight.events];
  if (limit && record) {
    const [ahead, mine, theirs] = result === 'win' ? [attacker.name, shares.attacker, shares.defender] : [defender.name, shares.defender, shares.attacker];
    /** @param {number} share */
    const percent = (share) => Math.max(0, Math.round(share * 100));
    events.push({
      t: (events.at(-1)?.t ?? 0) + 1,
      kind: 'limit',
      text: say(texts, result === 'draw' ? 'limitDraw' : 'limitWin', 0, { moves, name: ahead, mine: percent(mine), theirs: percent(theirs) }),
    });
  }
  return {
    result,
    limit,
    moves: fight.actions,
    shares,
    tempo,
    fight: {
      allies: allies.map((unit) => combatantView(unit, defender.character.level, content)),
      enemies: enemies.map((unit) => combatantView(unit, attacker.character.level, content)),
      events,
      won: result === 'win' ? true : result === 'loss' ? false : null,
      ...(result === 'draw' && { draw: true }),
    },
  };
}

// A reward of the duels' table as the Arena drużynowa's table gives it:
// rewards.share of its Punkty Systemu and gold, each rounded (half up), and
// the podium's item as the duels' (an item does not halve).
/**
 * @param {TeamReward} reward
 * @param {Content} content
 * @returns {TeamReward}
 */
function shareOf({ systemPoints, gold, itemRarity }, content) {
  const { share } = /** @type {Record<string, any>} */ (teamArenaRules(content)).rewards;
  return { systemPoints: Math.round(systemPoints * share), gold: Math.round(gold * share), itemRarity };
}

// The reward of a place on a week's table of the Arena drużynowa for a
// character of `level`: the duels' reward of that place (arenaReward) at its
// league's share (`leaguePart`, leagueShare), at rewards.share.
/**
 * @param {number} place
 * @param {number} level
 * @param {Content} content
 * @param {number} [leaguePart]
 * @returns {TeamReward | null}
 */
export function teamArenaReward(place, level, content, leaguePart = 1) {
  const reward = arenaReward(place, level, content, leaguePart);
  return reward && shareOf(reward, content);
}

// The tiers of its table's rewards with the places each covers, for a
// character of `level`: the duels' tiers in a league of that share, at
// rewards.share.
/**
 * @param {number} level
 * @param {Content} content
 * @param {number} [leaguePart]
 * @returns {({ from: number, to: number | null } & TeamReward)[]}
 */
export const teamArenaRewardTiers = (level, content, leaguePart = 1) => arenaRewardTiers(level, content, leaguePart).map((tier) => ({ ...tier, ...shareOf(tier, content) }));
