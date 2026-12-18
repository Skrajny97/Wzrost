// @ts-check
// The Arena in the Osada (data/settlement.json, arena; src/server/pvp-arena.js).
// The author, 10.11.2026: „Musimy zacząć też pracować nad Areną PvP, bo
// rośnie baza graczy”, after a player's „Więcej rywalizacji między
// graczami”; his choice 762 A. Asynchronous: the player never waits for
// the rival. It picks one of three rivals of a similar rating and fights
// the rival's character as it is saved now, with the result at once; the
// rival's character defends itself. Nothing else of either character
// changes: only their ratings. Not to be confused with src/client/arena.js,
// the playback of every fight. Pure: the seed and the time are the
// server's.

import { simulateFight } from './combat.js';
import { classLevelFactor, combatantView, playerCombatant } from './combatant.js';
import { championItemRarityFrom } from './hunt.js';
import { randomItem } from './items.js';
import { explorationGold } from './mining.js';
import { laterPeriod, questPeriod } from './quests.js';
import { createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {'win' | 'loss' | 'draw'} Result A fight's result for the attacker. */
/** @typedef {{ character: Record<string, any>, equipped: Record<string, any>[], name: string }} Fighter A side's character as it is saved. */
/** @typedef {[number, number][]} Curve Points [level, value]. */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const arenaRules = (content) => content.settlement?.arena ?? null;

// A fight's score for its rating: a win, a loss and a draw.
/** @type {Record<Result, number>} */
const SCORES = { win: 1, loss: 0, draw: 0.5 };

// Half away from zero, as SQLite's ROUND, so a season's move of the ratings
// (seasonRating) comes out the same in the engine and in the server's SQL.
/** @param {number} value */
const rounded = (value) => Math.sign(value) * Math.round(Math.abs(value));

// How many times slower a duel goes than a fight on an exploration
// (1495 A): duel.tempo's points [level, factor] at the two characters'
// average level, straight between two points, as the first point below it
// and as the last past it. The author, 7.12.2026: „gracze muszą korzystać z
// dokładnie takiego ekwipunku jaki jest w ich posiadaniu oraz mają mieć
// nieprzeskalowane statystyki tylko takie jakie w rzeczywistości”. Every
// stat counts as it is on the character's card, so a character's skills,
// measured against creatures of several times its HP, take a rival's HP in
// one or two blows from level 100 on and half the duels ended in three
// moves, won by whoever struck first: the duel goes that many times
// slower instead, for both sides alike (duelist), so that it lasts about
// thirty moves at every level (tools/pvp-arena-sim.mjs) and 10% more of a
// stat gives 10% more in it. Since #469 (the author, 18.12.2026: „Ja nie
// rozumiem jaki jest problem z tym żeby to zbalansować tak by wszystkie
// statystyki były rzeczywiste … tak żeby wszystkie ciosy biły troche
// słabiej”) every blow of the duel hits that many times weaker, with the
// HP of the card on the bar; from 1495 A to #469 the HP grew that many
// times instead, which went the same way but showed a bar of several times
// the card's HP.
/**
 * @param {number} levelA
 * @param {number} levelB
 * @param {Content} content
 * @returns {number}
 */
export function duelTempo(levelA, levelB, content) {
  return curveAt(arenaRules(content).duel.tempo, (levelA + levelB) / 2);
}

// A curve's value at a level: its points [level, value], straight between
// two points, as the first point below it and as the last past it.
/**
 * @param {Curve} curve
 * @param {number} level
 * @returns {number}
 */
function curveAt(curve, level) {
  const next = curve.findIndex(([at]) => at > level);
  if (next === 0) return curve[0][1];
  if (next === -1) return curve[curve.length - 1][1];
  const [fromLevel, from] = curve[next - 1];
  const [toLevel, to] = curve[next];
  return from + ((to - from) * (level - fromLevel)) / (toLevel - fromLevel);
}

// One side of a duel: the character as it is saved, with its stats, gear,
// skills and evolution as they are on its card, its HP too (#469), and
// nothing else: no companions or potions (none are given), in no place (no
// place's trait). The duel goes `tempo` times slower (duelTempo, 1495 A):
// its blows hit that many times weaker (`blow`, combat.js: with them its
// summons' HP and its mana shield's points, which count in blows), while
// all it heals, every shield and rise count from its HP, as everywhere
// (#414). Every form fights by the same rules: since 1271 B no form has a
// strength of its own in duels (the author: „trzeba rozwiązać balans
// postaci inaczej niż przez te modyfikatory na arenie”), the forms are
// evened out by their skills and traits, which work alike everywhere. The
// guild wars' battles (guild-wars.js) make their fighters so too.
/**
 * @param {Fighter} fighter
 * @param {string} id
 * @param {'ally' | 'enemy'} side
 * @param {number} tempo
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function duelist({ character, equipped, name }, id, side, tempo, content) {
  // combatant.js is not checked yet: its options are typed by their
  // defaults alone (hp, area).
  const unit = playerCombatant(/** @type {any} */ ({ character, equipped, name, id, side }), content);
  return tempo === 1 ? unit : { ...unit, blow: 1 / tempo };
}

// The players' duels' own rules for the fight (simulateFight's `duel`,
// 1498 A): the heals and, since #414, the new shields fading from
// duel.healFade.from on; a reflection's cap is every fight's since #414
// (balance.json combat.reflectCap), duel.reflectCap only if a duel ever
// needs its own. The Arena's, its sieges' fights and the guild wars'
// battles. duel.solo: the share of a Kleryk form's Samotność,
// Leczenie razi and Ciosy leczą that works against players too (a quarter,
// 1709 A); duel.summonHp and duel.summonPower: the share of a summon's HP
// or blows and poison in a duel, duel.summonStages: for the summoners of
// the forms up to that stage (blows and poison at 70% for stages 1–3,
// 1711 A; combat.js).
/**
 * @param {Content} content
 * @returns {{ healFade: { from: number, perMove: number } | null, reflectCap?: number, solo?: number, summonHp?: number, summonPower?: number, summonStages?: number }}
 */
export function duelRules(content) {
  const { duel } = arenaRules(content);
  return {
    healFade: duel.healFade ?? null,
    ...(duel.reflectCap ? { reflectCap: duel.reflectCap } : {}),
    ...(duel.solo ? { solo: duel.solo } : {}),
    ...(duel.summonHp ? { summonHp: duel.summonHp } : {}),
    ...(duel.summonPower ? { summonPower: duel.summonPower } : {}),
    ...(duel.summonStages ? { summonStages: duel.summonStages } : {}),
  };
}

// The judge's measure of a side (1632 C, the author, 10.12.2026: „Sędzia
// patrzy tylko na paski HP”): the share of its HP it has left on its bars.
// Healing and shields count, as they kept its HP; the blows its summons took
// do not (1496 A counted them as if they hit the summoner, so that a
// summoner with the longer HP bar could lose). The summoners are weaker by
// their own skills instead (DECISIONS.md, „Sędzia patrzy tylko na paski HP”).
/**
 * @param {Record<string, any>} fight simulateFight's result
 * @param {Record<string, any>[]} side the side's units as they went in
 * @returns {number}
 */
export function judgeShare(fight, side) {
  const left = side.reduce((sum, unit) => sum + Math.max(0, fight.units.find((/** @type {{ id: string }} */ one) => one.id === unit.id)?.hp ?? 0), 0);
  return left / side.reduce((sum, unit) => sum + unit.maxHp, 0);
}

// A duel of the attacker's character (`attacker`: { character, equipped,
// name }) with the rival's (`defender`), from the server's `seed`: the same
// characters and seed give the same fight, by the duels' own rules
// (duelRules, 1498 A). A fight may end one-sided or go on and on: after
// duel.maxMoves moves of both sides together the judge ends it, and the
// one with the bigger share of its HP bar left wins (judgeShare, 1632 C;
// 1271 B counted what each dealt instead, so that a healer who held out
// lost nearly every such duel), or it is a draw when the shares differ by
// duel.drawMargin at most; the log then ends with the judge's words.
// `result` is the attacker's: 'win', 'loss' or 'draw'; `shares`, each
// side's judge's share, and `dealt`, the share of the other's HP each
// dealt; `fight` is for the playback (src/client/arena.js), as a report's
// fight. `record: false` skips the log (the simulation).
/**
 * @param {{ attacker: Fighter, defender: Fighter, seed: string | number }} duelists
 * @param {Content} content
 * @param {{ record?: boolean }} [options]
 */
export function arenaDuel({ attacker, defender, seed }, content, { record = true } = {}) {
  const { duel, texts } = arenaRules(content);
  /** @type {[number, number]} */
  const levels = [attacker.character.level, defender.character.level];
  const tempo = duelTempo(...levels, content);
  const ally = duelist(attacker, 'a0', 'ally', tempo, content);
  const enemy = duelist(defender, 'e0', 'enemy', tempo, content);
  // combat.js is not checked yet.
  const fight = simulateFight(/** @type {any} */ ({ allies: [ally], enemies: [enemy], rng: createRng(`arena:${seed}`), content, record, maxActions: duel.maxMoves, duel: duelRules(content) }));
  const shares = { attacker: judgeShare(fight, [ally]), defender: judgeShare(fight, [enemy]) };
  const dealt = { attacker: (fight.dealt[ally.id] ?? 0) / enemy.maxHp, defender: (fight.dealt[enemy.id] ?? 0) / ally.maxHp };
  const limit = fight.won === null;
  /** @type {Result} */
  let result;
  if (!limit) result = fight.won ? 'win' : 'loss';
  else if (Math.abs(shares.attacker - shares.defender) <= duel.drawMargin) result = 'draw';
  else result = shares.attacker > shares.defender ? 'win' : 'loss';
  /** @type {Record<string, any>[]} */
  const events = [...fight.events];
  if (limit && record) {
    const [ahead, mine, theirs] = result === 'win' ? [ally, shares.attacker, shares.defender] : [enemy, shares.defender, shares.attacker];
    /** @param {number} share */
    const percent = (share) => Math.max(0, Math.round(share * 100));
    events.push({
      t: (events.at(-1)?.t ?? 0) + 1,
      kind: 'limit',
      text: say(texts, result === 'draw' ? 'limitDraw' : 'limitWin', 0, { moves: duel.maxMoves, name: ahead.name, mine: percent(mine), theirs: percent(theirs) }),
    });
  }
  return {
    result,
    limit,
    moves: fight.actions,
    shares,
    dealt,
    tempo,
    fight: {
      allies: [combatantView(ally, enemy.level, content)],
      enemies: [combatantView(enemy, ally.level, content)],
      events,
      won: result === 'win' ? true : result === 'loss' ? false : null,
      ...(result === 'draw' && { draw: true }),
    },
  };
}

// The score a side of `rating` is expected to make against `other`, as in
// chess (Elo): 0.5 for two equal ratings, more against a weaker rival.
/**
 * @param {number} rating
 * @param {number} other
 * @param {Content} content
 * @returns {number}
 */
export const expectedScore = (rating, other, content) => 1 / (1 + 10 ** ((other - rating) / arenaRules(content).rating.scale));

// How a fight moves both ratings: K times the score made less the one
// expected (a win against a stronger rival brings more), the attacker's
// with rating.attackK, the defender's with rating.defenceK (a defence moves
// it less, 762 A), rounded, never below rating.floor. `result` is the
// attacker's.
/**
 * @param {number} attackerRating
 * @param {number} defenderRating
 * @param {Result} result
 * @param {Content} content
 * @returns {{ attacker: number, defender: number }}
 */
export function ratingChanges(attackerRating, defenderRating, result, content) {
  const { attackK, defenceK, floor } = arenaRules(content).rating;
  const miss = SCORES[result] - expectedScore(attackerRating, defenderRating, content);
  /**
   * @param {number} rating
   * @param {number} change
   */
  const moved = (rating, change) => Math.max(floor, rating + Math.round(change)) - rating;
  return { attacker: moved(attackerRating, attackK * miss), defender: moved(defenderRating, -defenceK * miss) };
}

// What a fight with a rival would bring the attacker's rating: a win, a
// loss and a draw.
/**
 * @param {number} rating
 * @param {number} rivalRating
 * @param {Content} content
 * @returns {Record<Result, number>}
 */
export function ratingStakes(rating, rivalRating, content) {
  return /** @type {Record<Result, number>} */ (Object.fromEntries((/** @type {Result[]} */ (Object.keys(SCORES))).map((result) => [result, ratingChanges(rating, rivalRating, result, content).attacker])));
}

// The attacker's chances against a rival (#322): the shares of the wins,
// draws and losses of `samples` fights, `fight(seed)` giving each one's
// result (a duel or a battle without its log), each with its own seed made
// from `seed`. The fights fought for real take seeds of their own.
/**
 * @param {(seed: string) => Result} fight
 * @param {number} samples
 * @param {string} seed
 * @returns {Record<Result, number>}
 */
export function fightOdds(fight, samples, seed) {
  /** @type {Record<Result, number>} */
  const counts = { win: 0, loss: 0, draw: 0 };
  for (let index = 0; index < samples; index += 1) counts[fight(`${seed}:${index}`)] += 1;
  return { win: counts.win / samples, loss: counts.loss / samples, draw: counts.draw / samples };
}

// What a fight with a rival brings the attacker's rating on average
// (#322): what each result brings (`stakes`, ratingStakes) times its share
// of the fights (`odds`, fightOdds).
/**
 * @param {Record<Result, number>} odds
 * @param {Record<Result, number>} stakes
 * @returns {number}
 */
export const expectedChange = (odds, stakes) => odds.win * stakes.win + odds.loss * stakes.loss + odds.draw * stakes.draw;

// The rival each fight after the first of „Walcz {count} razy” takes, of
// those offered then (#322; the author, 13.12.2026: „powinno brać tych z
// którymi masz szanse duzo punktów zgarnąć”): the one a fight with brings
// the rating the most points on average (expectedChange); among as good
// ones, the one with the bigger share of wins, then the one of the lowest
// level, then the lowest id. Null when none is offered.
/**
 * @template {{ id: number, level: number, odds: Record<Result, number>, stakes: Record<Result, number> }} T
 * @param {T[]} rivals
 * @returns {T | null}
 */
export function seriesRival(rivals) {
  const worth = (/** @type {T} */ rival) => expectedChange(rival.odds, rival.stakes);
  return [...rivals].sort((a, b) => worth(b) - worth(a) || b.odds.win - a.odds.win || a.level - b.level || a.id - b.id)[0] ?? null;
}

// The rivals offered: rivals.count of the `candidates` (the server's,
// nearest ratings first, at most rivals.pool of them, none of the player's
// own account), drawn with `seed`, the highest rating first. Those in
// `recent` (the rival of the fight just fought, or the rivals offered
// before "Losuj innych", 874) come in only to fill the places no other
// candidate is left for, so a new draw brings every other one there is.
/**
 * @template {{ id: number, rating: number }} T
 * @param {T[]} candidates
 * @param {string | number} seed
 * @param {Content} content
 * @param {number[]} [recent]
 * @returns {T[]}
 */
export function drawRivals(candidates, seed, content, recent = []) {
  const { count } = arenaRules(content).rivals;
  const rng = createRng(`arena-rivals:${seed}`);
  /**
   * @param {T[]} list
   * @param {number} many
   */
  const draw = (list, many) => {
    const left = [...list];
    /** @type {T[]} */
    const picked = [];
    while (picked.length < many && left.length > 0) picked.push(...left.splice(rng.int(0, left.length - 1), 1));
    return picked;
  };
  const fresh = draw(candidates.filter((one) => !recent.includes(one.id)), count);
  const again = draw(candidates.filter((one) => recent.includes(one.id)), count - fresh.length);
  return [...fresh, ...again].sort((a, b) => b.rating - a.rating || a.id - b.id);
}

// A duel's fight (arenaDuel's `fight`, the attacker's character among the
// allies) as its defender watches it (875): the defender's character among
// the allies at the bottom of the playback, the attacker's among the foes
// at the top, and the result the defender's own, a won defence a victory.
// The events name the two by their ids, which stay as they are.
/**
 * @param {{ allies: Record<string, any>[], enemies: Record<string, any>[], won: boolean | null } & Record<string, any>} fight
 */
export function defenderFight(fight) {
  /** @param {Record<string, any>} unit */
  const turned = (unit) => ({ ...unit, side: unit.side === 'ally' ? 'enemy' : 'ally' });
  return { ...fight, allies: fight.enemies.map(turned), enemies: fight.allies.map(turned), won: fight.won === null ? null : !fight.won };
}

// The day of the fights (from Polish midnight) and the week of the table
// (from Monday, Polish midnight), as the narrator's quests have them.
// quests.js is not checked yet: its periods are typed here.
/** @typedef {{ key: string, startsAt: number, endsAt: number }} Period */
/**
 * @param {number} now
 * @param {Content} content
 * @returns {Period}
 */
export const arenaDay = (now, content) => /** @type {Period} */ (questPeriod('daily', now, content));
/**
 * @param {number} now
 * @param {Content} content
 * @returns {Period}
 */
export const arenaWeek = (now, content) => /** @type {Period} */ (questPeriod('weekly', now, content));

// What is left today of `perDay` uses counted by the Polish day: `day` is
// the day of the last use and `used` how many fell on it. A use of a later
// day leaves none (laterPeriod in quests.js): a request still of the day
// gone fights no more and writes no day back (the code review, 12.11.2026).
/**
 * @param {number} perDay
 * @param {string | null | undefined} day
 * @param {number | null | undefined} used
 * @param {number} now
 * @param {Content} content
 */
const leftToday = (perDay, day, used, now, content) => {
  const today = arenaDay(now, content).key;
  if (laterPeriod(day, today)) return 0;
  return Math.max(0, perDay - (day === today ? (used ?? 0) : 0));
};

// The fights left today of a record ({ day, fights }: the day of the last
// fight and how many fell on it).
/**
 * @param {{ day?: string | null, fights?: number | null } | null | undefined} record
 * @param {number} now
 * @param {Content} content
 * @returns {number}
 */
export const fightsLeft = (record, now, content) => leftToday(arenaRules(content).fightsPerDay, record?.day, record?.fights, now, content);

// The draws of other rivals ("Losuj innych", 874) left today of a record
// ({ reroll_day, rerolls }: the day of the last draw and how many fell on
// it), rivals.rerollsPerDay a day.
/**
 * @param {{ reroll_day?: string | null, rerolls?: number | null } | null | undefined} record
 * @param {number} now
 * @param {Content} content
 * @returns {number}
 */
export const rerollsLeft = (record, now, content) => leftToday(arenaRules(content).rivals.rerollsPerDay, record?.reroll_day, record?.rerolls, now, content);

// The season around `now`: a month (Polish time), numbered so that the next
// month is one more, and when it ends.
/**
 * @param {number} now
 * @param {Content} content
 * @returns {{ index: number, endsAt: number }}
 */
export function arenaSeason(now, content) {
  const { key, endsAt } = /** @type {Period} */ (questPeriod('monthly', now, content));
  const [year, month] = key.split('-').map(Number);
  return { index: year * 12 + month - 1, endsAt };
}

// The duels' season around `now` (1708 A, 12.12.2026): from a month's first
// Monday to the next month's (Polish time), numbered as arenaSeason, by the
// month of its first Monday. So a season is whole weeks, and a new one
// starts together with a new week's table: since every rating goes back to
// the start at once (season.share 1), a season begun in the middle of a
// week would leave that week's table ranked by the few fights after it.
// The Karty and the Arena drużynowa keep arenaSeason.
/**
 * @param {number} now
 * @param {Content} content
 * @returns {{ index: number, endsAt: number }}
 */
export function duelSeason(now, content) {
  const [year, month] = arenaWeek(now, content).key.split('-').map(Number);
  let endsAt = arenaWeek(now, content).endsAt;
  while (Number(arenaWeek(endsAt, content).key.split('-')[1]) === month) endsAt = arenaWeek(endsAt, content).endsAt;
  return { index: year * 12 + month - 1, endsAt };
}

// The share of the way back to rating.start a rating keeps after `months`
// new seasons: each moves it season.share of the way (762 A: halfway; the
// duels since 1708 A, 12.12.2026, the whole way, so each of their seasons
// starts from rating.start; the Arena drużynowa keeps its own share).
/**
 * @param {number} months
 * @param {Content} content
 * @returns {number}
 */
export const seasonFactor = (months, content) => (1 - arenaRules(content).season.share) ** months;

// A rating after `months` new seasons.
/**
 * @param {number} rating
 * @param {number} months
 * @param {Content} content
 * @returns {number}
 */
export function seasonRating(rating, months, content) {
  const { start } = arenaRules(content).rating;
  return start + rounded((rating - start) * seasonFactor(months, content));
}

// The gold of an hour of exploring for a character of `level`: the measured
// hour (veins.explorationGold) at the higher levels' trip gold
// (rewards.huntGold), as an exploration pays it.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const exploringHourGold = (level, content) => explorationGold(level, content) * classLevelFactor(level, content.balance.rewards.huntGold);

// The reward of a place on a week's table for a character of `level`: the
// first tier the place is within (upTo; the last, without it, for the rest
// of the table), its Punkty Systemu, the gold of its goldHours hours of
// exploring at that level, and for the podium the least rarity of its item
// (`item`; null without one). Since 0.7.11; before, gold.base +
// gold.perLevel × level, from about 11 hours of exploring for the first
// place at level 30 down to about 6 at level 300. The author, 11.12.2026:
// „Można też dać większe nagrody w złocie za Tabelę tygodnia w Arenie a za
// najwyższe miejsca może nawet jakiś losowy przedmiot co najmniej epicki a
// za pierwsze co najmniej legendarny”.
/** @typedef {{ upTo?: number, systemPoints: number, goldHours: number, item?: string }} Tier A tier of the week's rewards. */
/** @typedef {{ systemPoints: number, gold: number, itemRarity: string | null }} PlaceReward A place's reward for a character. */
// A place in a league (`league`, 1 for League I; 1707 B, 12.12.2026) brings
// that league's share of the Punkty Systemu (leagues.systemPointShares),
// rounded; the gold and the item as in League I. Without a league (the
// weeks before the leagues, the Karty, the Arena drużynowa) the whole.
/**
 * @param {Tier} tier
 * @param {number} level
 * @param {Content} content
 * @param {number | null} [league]
 * @returns {PlaceReward}
 */
const tierReward = (tier, level, content, league = null) => ({
  systemPoints: league ? Math.round(tier.systemPoints * (arenaRules(content).leagues.systemPointShares[league - 1] ?? 1)) : tier.systemPoints,
  gold: Math.round(tier.goldHours * exploringHourGold(level, content)),
  itemRarity: tier.item ?? null,
});

/**
 * @param {number} place
 * @param {number} level
 * @param {Content} content
 * @param {number | null} [league]
 * @returns {PlaceReward | null}
 */
export function arenaReward(place, level, content, league = null) {
  /** @type {Tier | undefined} */
  const tier = arenaRules(content).rewards.find((/** @type {Tier} */ one) => one.upTo === undefined || place <= one.upTo);
  return tier ? tierReward(tier, level, content, league) : null;
}

// The tiers of the rewards with the places each covers ({ from, to }; `to`
// null for the rest of the table), for a character of `level`, in
// `league` (1707 B) or without one.
/**
 * @param {number} level
 * @param {Content} content
 * @param {number | null} [league]
 * @returns {({ from: number, to: number | null } & PlaceReward)[]}
 */
export function arenaRewardTiers(level, content, league = null) {
  let from = 1;
  return arenaRules(content).rewards.map((/** @type {Tier} */ tier) => {
    const places = { from, to: tier.upTo ?? null };
    from = (tier.upTo ?? from) + 1;
    return { ...places, ...tierReward(tier, level, content, league) };
  });
}

// The leagues of a week's table (1707 B, 12.12.2026; the author's choice of
// the Arena review): its characters by level, the highest first (at equal
// level the older character, of the lower id), split into parts as even as
// can be, the first ones a character larger, League I the highest levels.
// As many leagues as leagues.systemPointShares names, fewer on a small
// table, so that each holds leagues.minSize characters at least (one
// league however small). In a league the places go by rating, at equal
// rating the older character first, as the one table's did. Gives each
// character's league (1 for League I) and place in it, by its id.
/**
 * @param {{ id: number, level: number, rating: number }[]} rows
 * @param {Content} content
 * @returns {Map<number, { league: number, place: number }>}
 */
export function weekLeagues(rows, content) {
  const { minSize, systemPointShares } = arenaRules(content).leagues;
  const count = Math.max(1, Math.min(systemPointShares.length, Math.floor(rows.length / minSize)));
  const byLevel = [...rows].sort((a, b) => b.level - a.level || a.id - b.id);
  /** @type {Map<number, { league: number, place: number }>} */
  const leagues = new Map();
  let from = 0;
  for (let league = 1; league <= count; league += 1) {
    const size = Math.floor(rows.length / count) + (league <= rows.length % count ? 1 : 0);
    byLevel
      .slice(from, from + size)
      .sort((a, b) => b.rating - a.rating || a.id - b.id)
      .forEach((one, index) => leagues.set(one.id, { league, place: index + 1 }));
    from += size;
  }
  return leagues;
}

// The league a character of `level` not yet on the week's table (`rows`,
// its `leagues` by weekLeagues) would play in: that of the first character
// there, by level from the highest, whose level is not above its own, or
// the last league when every level there is above it.
/**
 * @param {{ id: number, level: number }[]} rows
 * @param {Map<number, { league: number, place: number }>} leagues
 * @param {number} level
 * @returns {number}
 */
export function leagueOfLevel(rows, leagues, level) {
  const below = [...rows].sort((a, b) => b.level - a.level || a.id - b.id).find((one) => one.level <= level);
  return below ? (leagues.get(below.id)?.league ?? 1) : Math.max(1, ...[...leagues.values()].map((one) => one.league));
}

// The item of a podium place's reward: one of the character's class (its
// gear's, `classId`) it can wear at its class level, at its level, of the
// slots it wears favouring the empty ones, as the Skrzynia Sławy's, and at
// least as rare as `itemRarity`, on the weights of a champion's item
// (championItemRarityFrom). The same seed, the same item.
/**
 * @param {{ level: number, classId: string, classLevel: number, wornSlots?: string[], itemRarity: string, seed: unknown }} reward
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function arenaRewardItem({ level, classId, classLevel, wornSlots = [], itemRarity, seed }, content) {
  const rng = createRng(`${seed}:arena-item`);
  const rarityId = championItemRarityFrom(itemRarity, level, rng, content);
  return randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId, filled: new Set(wornSlots) }));
}
