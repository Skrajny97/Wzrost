// @ts-check
// The guild's weekly bet with the Czart in its Kącina (data/guilds.json `bet`;
// src/server/guild-bet.js; DECISIONS.md, „Zakład z Czartem”; the author accepted its
// rules and its stakes on 1.01.2027): the week it goes by, the three contracts a guild
// chooses from, its vote, how much one may stake, the catch and what it takes away, what
// the members' deeds bring, who has won and what it pays.
//
// Everything is counted in the deed's own pieces: creatures, herbs, and minutes for the
// contracts of hours (`unit`). Pure: the time, the votes, the signers and the one number
// the catch is drawn with come from the server, which draws it on Friday and not before.

import { challengeOpen } from './combatant.js';
import { weekNumber } from './guild-shrine.js';
import { trialGains } from './guild-trials.js';
import { exploringHourGold } from './pvp-arena.js';
import { questPeriod, zoneClock, zoneMidnight } from './quests.js';
import { createRng, shuffled } from './rng.js';
import { countedForm } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {'easy' | 'medium' | 'hard'} BetLevel */
/** @typedef {{ id: string, kind: string, unit?: number, requires?: string, task: string, done: string, forms: [string, string, string], one: string, none: string, first?: string, contracts: Record<BetLevel, { name: string, part: number, art: string, size?: number }> }} BetDeed What the guild is to do (data/guilds.json, bet.deeds). */
/** @typedef {{ id: string, deed: BetDeed, level: BetLevel, name: string, part: number, art: string, size: number, bonus: number, fame: number }} BetContract A deed at a level; `part`: what one signer takes on, in the deed's pieces. */
/** @typedef {{ id: string, levels: Record<string, { share?: number, text?: string }>, onlyFor?: string[], notFor?: string[], from?: number, text?: string, single?: string }} BetCatch */
/** @typedef {{ total: number, sunday: number, evening: number, hard: number, hell: number }} BetCount What a signer has done in the three days, and how much of it on the Sunday, in the evenings, on Trudne and Piekielne explorations and on Piekielne alone. */
/** @typedef {{ catch: string | null, toll: number, cap: number | null }} BetTerms The catch of a bet that has begun, with its numbers. */

/**
 * @param {Content} content
 * @returns {{ least: number, stake: { least: number, hours: number }, levels: { id: BetLevel, bonus: number, fame: number }[], deeds: BetDeed[], catches: BetCatch[] }}
 */
const rules = (content) => content.guilds.bet;

// The bet's days: Friday, Saturday and Sunday. The data's words name them.
const FRIDAY = 4;
const DAYS = 3;

/**
 * The week of the bets around `now`, on the quests' clock: its key (its Monday), when the
 * signing ends and the bet begins (`betsAt`, Friday's midnight), its end, whether the bet's
 * days are on, and the keys of the weeks beside it.
 * @param {number} now
 * @param {Content} content
 */
export function betWeek(now, content) {
  const { key, startsAt, endsAt } = questPeriod('weekly', now, content);
  const betsAt = zoneMidnight(startsAt, content.quests.timeZone, FRIDAY);
  const beside = (/** @type {number} */ at) => questPeriod('weekly', at, content).key;
  return { key, startsAt, betsAt, endsAt, betting: now >= betsAt, next: beside(endsAt), previous: beside(startsAt - 1) };
}

// --- The contracts ----------------------------------------------------------------

/**
 * A contract by its id („creatures-easy”), or null for one the data no longer has.
 * @param {string | null | undefined} id
 * @param {Content} content
 * @returns {BetContract | null}
 */
export function betContract(id, content) {
  const [deedId, levelId] = String(id ?? '').split('-');
  const deed = rules(content).deeds.find((one) => one.id === deedId);
  const level = rules(content).levels.find((one) => one.id === levelId);
  if (!deed || !level) return null;
  const { name, part, art, size = 32 } = deed.contracts[level.id];
  return { id: `${deed.id}-${level.id}`, deed, level: level.id, name, part: part * (deed.unit ?? 1), art, size, bonus: level.bonus, fame: level.fame };
}

/**
 * The three contracts a guild chooses from for the week `key`, the easiest first: one of
 * each level, each of another deed. The deeds stand in an order of the guild's own, which
 * moves on by three every week, so none of a week's deeds is one of the week before, and
 * each deed comes at every level in its turn. `deeds`: the ids of those this deployment has.
 * @param {number} guildId
 * @param {string} key
 * @param {string[]} deeds
 * @param {Content} content
 * @returns {string[]}
 */
export function betOffers(guildId, key, deeds, content) {
  const order = shuffled(deeds, createRng(`${guildId}:bet`));
  const { levels } = rules(content);
  const start = weekNumber(key) * levels.length;
  return levels.map((level, index) => `${order[(start + index) % order.length]}-${level.id}`);
}

/**
 * How many of `votes` (contracts' ids) each of the three offered has.
 * @param {string[]} votes
 * @param {string[]} offers
 * @returns {Map<string, number>}
 */
export const betVotes = (votes, offers) => new Map(offers.map((id) => [id, votes.filter((vote) => vote === id).length]));

/**
 * The contract the vote chose: the most votes; of two with as many the easier one, and
 * with none at all the easiest.
 * @param {string[]} votes
 * @param {string[]} offers The easiest first.
 * @returns {string}
 */
export function betChosen(votes, offers) {
  const counts = betVotes(votes, offers);
  return offers.reduce((best, id) => ((counts.get(id) ?? 0) > (counts.get(best) ?? 0) ? id : best));
}

// --- The stake --------------------------------------------------------------------

/**
 * Down to whole thousands, and below ten thousand to whole hundreds.
 * @param {number} gold
 */
export function wholeStake(gold) {
  const step = gold < 10000 ? 100 : 1000;
  return Math.floor(gold / step) * step;
}

/**
 * The most a character of `level` may stake: what three days of exploring bring there.
 * @param {number} level
 * @param {Content} content
 */
export function betStakeMost(level, content) {
  const { least, hours } = rules(content).stake;
  return Math.max(least, wholeStake(hours * exploringHourGold(level, content)));
}

/**
 * Whether a character of `level` may stake `gold`: whole hundreds within its limits.
 * @param {unknown} gold
 * @param {number} level
 * @param {Content} content
 * @returns {gold is number}
 */
export const betStakeAllowed = (gold, level, content) =>
  typeof gold === 'number' && Number.isInteger(gold) && gold % 100 === 0 && gold >= rules(content).stake.least && gold <= betStakeMost(level, content);

// --- The catch --------------------------------------------------------------------

/** @param {string} id @param {Content} content */
const catchOf = (id, content) => rules(content).catches.find((one) => one.id === id) ?? null;

/** The explorations a catch leaves, as challengeOpen names them. @type {Record<string, true | 'hell'>} */
const TRIPS = { 'hard-trips': true, 'hell-trips': 'hell' };

/**
 * The catches a contract may have, none for an easy one. Of `signers` each must be able to
 * do its part: where one may not go on Trudne explorations yet, or on Piekielne, the catch
 * that leaves only those is not among them.
 * @param {BetContract} contract
 * @param {Content} content
 * @param {import('./unlocks.js').CharacterLevels[]} [signers]
 * @returns {string[]}
 */
export const betCatches = ({ deed, level }, content, signers = []) =>
  rules(content)
    .catches.filter(({ id, levels, onlyFor, notFor }) => levels[level] && (onlyFor?.includes(deed.id) ?? true) && !notFor?.includes(deed.id) && (!TRIPS[id] || signers.every((who) => challengeOpen(TRIPS[id], who, content))))
    .map(({ id }) => id);

/**
 * The numbers of a contract that `count` have signed, with the catch `id` or none: the goal
 * of all of them, what is not counted of each (`toll`) and the most that is (`cap`). Each a
 * whole number of what the players read (whole hours, not minutes).
 * @param {BetContract} contract
 * @param {number} count
 * @param {string | null} id
 * @param {Content} content
 * @returns {BetTerms & { goal: number }}
 */
export function betTerms({ deed, level, part }, count, id, content) {
  const unit = deed.unit ?? 1;
  const share = (id && catchOf(id, content)?.levels[level]?.share) || 0;
  // A share of `part`, rounded; a hundredth is the finest the data has.
  const whole = (/** @type {number} */ parts) => Math.round(((part / unit) * Math.round(parts * 100)) / 100) * unit;
  return {
    catch: id,
    goal: id === 'extra' ? whole(count * (1 + share)) : part * count,
    toll: id === 'toll' ? whole(share) : 0,
    cap: id === 'cap' ? whole(share) : null,
  };
}

/**
 * A bet begins: its catch, drawn with `roll` (from 0 to 1, the server's own), and its
 * numbers (betTerms).
 * @param {BetContract} contract
 * @param {import('./unlocks.js').CharacterLevels[]} signers
 * @param {number} roll
 * @param {Content} content
 */
export function betStart(contract, signers, roll, content) {
  const catches = betCatches(contract, content, signers);
  return betTerms(contract, signers.length, catches[Math.floor(roll * catches.length)] ?? null, content);
}

/**
 * The catch in the Czart's words, after „Drobnym drukiem:”, or null for a bet without one.
 * @param {BetContract | null} contract
 * @param {BetTerms} terms
 * @param {Content} content
 * @returns {string | null}
 */
export function betCatchText(contract, { catch: id, toll, cap }, content) {
  const one = id ? catchOf(id, content) : null;
  if (!one || !contract) return null;
  const { forms, unit = 1, one: single, first = single } = contract.deed;
  const text = one.levels[contract.level]?.text ?? one.text ?? '';
  if (id === 'toll') {
    const count = toll / unit;
    // „Pierwszych” takes the genitive whatever the number: „pierwszych 64 ryb”.
    return count === 1 && one.single ? one.single.replace('{first}', first) : text.replace('{count}', `${count} ${forms[2]}`);
  }
  const most = (cap ?? 0) / unit;
  return text.replace('{count}', `${most} ${countedForm(most, forms)}`);
}

// --- What the deeds bring -----------------------------------------------------------

/**
 * What an action claimed at `now` brings to a bet, by the id of its deed: how many pieces,
 * and with what they count (BetCount). Null outside the bet's days, or when it is no deed of
 * any. Which of it a bet takes follows from its catch (betCounted), which a deed claimed in
 * Friday's first moments may come before.
 * @param {Parameters<typeof trialGains>[0] & { labyrinthLevels?: number, trip?: 'hard' | 'hell' | null }} progress What trialProgress is given; `labyrinthLevels`: levels of the Labirynt passed; `trip`: of a Trudna or a Piekielna exploration.
 * @param {number} now
 * @param {Content} content
 * @returns {{ gains: Record<string, number>, sunday: boolean, evening: boolean, hard: boolean, hell: boolean } | null}
 */
export function betGains(progress, now, content) {
  const { startsAt, betting } = betWeek(now, content);
  if (!betting || !content.guilds.bet) return null;
  const { labyrinthLevels = 0, trip = null, ...rest } = progress;
  const counted = /** @type {Record<string, number>} */ ({ ...trialGains(rest), labyrinth: labyrinthLevels });
  const gains = Object.fromEntries(rules(content).deeds.map(({ id, kind }) => [id, counted[kind] ?? 0]).filter(([, count]) => Number(count) > 0));
  if (Object.keys(gains).length === 0) return null;
  const { timeZone } = content.quests;
  return {
    gains,
    sunday: now >= zoneMidnight(startsAt, timeZone, FRIDAY + DAYS - 1),
    evening: zoneClock(now, timeZone).hour >= (catchOf('evening', content)?.from ?? 24),
    hard: trip !== null,
    hell: trip === 'hell',
  };
}

/**
 * How much of what a signer has done the bet counts, by its catch.
 * @param {BetCount} done
 * @param {BetTerms} terms
 */
export function betCounted(done, { catch: id, toll, cap }) {
  const left =
    id === 'sunday' ? done.total - done.sunday
    : id === 'evening' ? done.evening
    : id === 'hard-trips' ? done.hard
    : id === 'hell-trips' ? done.hell
    : done.total;
  return Math.min(Math.max(0, left - toll), cap ?? Infinity);
}

/**
 * How far the signers have come together, and how many of them have done anything at all.
 * @param {BetCount[]} signers
 * @param {BetTerms} terms
 */
export const betDone = (signers, terms) => ({ done: signers.reduce((sum, one) => sum + betCounted(one, terms), 0), doers: signers.filter((one) => one.total > 0).length });

/**
 * What a signer claims after a bet won: the stake with its winnings, and the stake alone
 * for one that did nothing.
 * @param {{ stake: number, total: number }} signer
 * @param {number} bonus In percent.
 */
export const betPayout = ({ stake, total }, bonus) => stake + (total > 0 ? Math.floor((stake * bonus) / 100) : 0);

/**
 * Whether the guild is ahead of time at `now`: has as much of its goal as of its days.
 * @param {{ done: number, goal: number, startsAt: number, endsAt: number }} bet
 * @param {number} now
 */
export const betAhead = ({ done, goal, startsAt, endsAt }, now) => done * (endsAt - startsAt) >= goal * (now - startsAt);

/**
 * Whether one signer can do its part within the three days with the catch `id`, where
 * `perDay` is the most of the deed that a day gives, in its pieces (data's check,
 * tools/validate-data.mjs).
 * @param {BetContract} contract
 * @param {string} id
 * @param {number} perDay
 * @param {Content} content
 */
export function betWithinReach(contract, id, perDay, content) {
  const terms = betTerms(contract, 1, id, content);
  const total = perDay * DAYS;
  return betCounted({ total, sunday: perDay, evening: total, hard: total, hell: total }, terms) >= terms.goal;
}
