// @ts-check
// The Jednoręki bandyta in the Salon Gier (#350; the author, 15.12.2026:
// „Stwórzmy też jednorękiego bandytę w Salonie Gier, na którym zamiast
// ikonek warzyw i owoców czy czegokolwiek będą wizerunki stworów z typowymi
// zasadami dla jednorękiego bandyty i względnie niską szansą na wygraną z
// możliwością gry wyłącznie złotem i do wygrania odpowiednio skalowanymi
// nagrodami złota w zależności od stawki i ustawienia jednorękiego
// bandyty”), Szczęsny's third game (data/settlement.json, casino.bandit).
//
// Three reels, each a strip of creatures' pictures (`reels`, the same
// pictures as often on each, in an order of its own), stop each at a place
// of its strip, every place as likely, from the spin's own seed, which the
// server gives and nobody knows before. The window shows three pictures of
// each reel: the one at its stop in the middle row, the one before above it
// and the one after below it. The setting is the number of lines played
// (`lineChoices`: 1, 3 or 5): the middle row, then the top and the bottom
// rows, then the two diagonals (`lines`, a row for each reel). Each line
// costs the stake per line, chosen from `stakes` up to the gold of an hour
// of exploring at the character's level (exploringHourGold), at least the
// first. A line wins when its three pictures are one creature's, left to
// right; the wild (Żmij) stands for any of them, and three wilds take the
// wild's own prize, the highest. A winning line takes its creature's
// `pays` times the stake per line, and all of a spin's winning lines add
// up. On average a line gives back less than it takes (banditReturn: about
// 94 gold of every 100 since 0.8.29, #522, the author, 19.12.2026: „Niech
// jednoręki bandyta oddaje 0,94 ze złotówki i niech ten wzrost wynika z
// szansy na trafienie - nie możliwych nagród”; 88 from #470, 77 from
// 0.7.98) and wins about once in 22 spins (banditHitChance). The prizes
// stay those of #470; the higher return comes from the reels alone: since
// 0.8.29 each has 33 places and one Żmij (40 from 0.7.98, after 1863, the
// author: „Troszkę słabiej jeszcze niech wygrywa”, and #441 on 17.12.2026:
// „musi mniej dawać, bo się za często wygrywa”; 36 and two Żmije before).

import { exploringHourGold } from './pvp-arena.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ monster: string, pays: number, wild?: boolean }} Symbol A picture of the reels and what its line takes. */
/** @typedef {{ line: number, monster: string, pays: number }} LineWin A winning line: its place among the lines, its creature and its multiplier. */
/** @typedef {{ stops: number[], window: string[][], wins: LineWin[], win: number }} Spin A spin: each reel's stop, the window (each reel's pictures from the top), the winning lines and the gold they take. */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
const tuning = (content) => content.settlement.casino.bandit;

// The pictures of the reels with what their lines take, from the least.
/**
 * @param {Content} content
 * @returns {Symbol[]}
 */
export const banditSymbols = (content) => tuning(content).symbols;

// The stakes per line at the character's `level`: those of the data's up to
// the gold of an hour of exploring at that level, and always the first.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number[]}
 */
export function banditStakes(level, content) {
  const { stakes } = tuning(content);
  const top = exploringHourGold(level, content);
  const within = stakes.filter((/** @type {number} */ stake) => stake <= top);
  return within.length > 0 ? within : [stakes[0]];
}

// Why a spin cannot go: a stake per line not among the character's
// (banditStakes), a number of lines not among the data's, or less gold than
// the stake on every line.
/**
 * @param {unknown} stake
 * @param {unknown} lines
 * @param {{ gold: number, stakes: number[] }} state
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function banditBlock(stake, lines, { gold, stakes }, content) {
  const { lineChoices } = tuning(content);
  if (!Number.isInteger(stake) || !stakes.includes(/** @type {number} */ (stake))) return { code: 'invalid_stake', message: 'Wybierz jedną ze stawek automatu.' };
  if (!Number.isInteger(lines) || !lineChoices.includes(lines)) return { code: 'invalid_lines', message: 'Graj na 1, 3 albo 5 liniach.' };
  if (gold < /** @type {number} */ (stake) * /** @type {number} */ (lines)) return { code: 'not_enough_gold', message: 'Brakuje złota na taką stawkę.' };
  return null;
}

// The window at the reels' stops: for each reel its three pictures from the
// top, the one before its stop, at it and after it, round its strip.
/**
 * @param {number[]} stops
 * @param {Content} content
 * @returns {string[][]}
 */
export function banditWindow(stops, content) {
  return tuning(content).reels.map((/** @type {string[]} */ strip, /** @type {number} */ reel) =>
    [-1, 0, 1].map((shift) => strip[(((stops[reel] + shift) % strip.length) + strip.length) % strip.length]),
  );
}

// The picture a line of three wins with: one creature's three, the wild
// standing for any; three wilds are the wild's own. None for a line of two
// creatures or more.
/**
 * @param {string[]} pictures
 * @param {Content} content
 * @returns {Symbol | null}
 */
export function lineWin(pictures, content) {
  const symbols = banditSymbols(content);
  const wild = symbols.find((one) => one.wild)?.monster;
  const others = pictures.filter((one) => one !== wild);
  const monster = others.length === 0 ? wild : others.every((one) => one === others[0]) ? others[0] : null;
  return symbols.find((one) => one.monster === monster) ?? null;
}

// The winning lines of the window among the first `lines` of the data's.
/**
 * @param {string[][]} window
 * @param {number} lines
 * @param {Content} content
 * @returns {LineWin[]}
 */
export function banditWins(window, lines, content) {
  return tuning(content)
    .lines.slice(0, lines)
    .flatMap((/** @type {number[]} */ rows, /** @type {number} */ line) => {
      const symbol = lineWin(
        rows.map((row, reel) => window[reel][row]),
        content,
      );
      return symbol ? [{ line, monster: symbol.monster, pays: symbol.pays }] : [];
    });
}

// A spin on `lines` lines at `stake` gold each, from its own `seed`: each
// reel stops at a place of its strip, each as likely; the winning lines take
// their creature's multiplier times the stake each.
/**
 * @param {number} lines
 * @param {number} stake
 * @param {string | number} seed
 * @param {Content} content
 * @returns {Spin}
 */
export function spinBandit(lines, stake, seed, content) {
  const rng = createRng(seed);
  const stops = tuning(content).reels.map((/** @type {string[]} */ strip) => rng.int(0, strip.length - 1));
  const window = banditWindow(stops, content);
  const wins = banditWins(window, lines, content);
  return { stops, window, wins, win: wins.reduce((sum, one) => sum + one.pays * stake, 0) };
}

// The chance of each picture winning a line: on every reel the picture or
// the wild, less three wilds, which are the wild's own. A line's three
// places lie on three reels, each stopping on its own, so every line has
// the same chances.
/**
 * @param {Content} content
 * @returns {{ monster: string, pays: number, chance: number }[]}
 */
export function banditChances(content) {
  const { reels } = tuning(content);
  const symbols = banditSymbols(content);
  const wild = symbols.find((one) => one.wild)?.monster;
  /** @param {(picture: string) => boolean} counted */
  const all = (counted) => reels.reduce((/** @type {number} */ product, /** @type {string[]} */ strip) => product * (strip.filter(counted).length / strip.length), 1);
  const wilds = all((picture) => picture === wild);
  return symbols.map((symbol) => ({
    monster: symbol.monster,
    pays: symbol.pays,
    chance: symbol.monster === wild ? wilds : all((picture) => picture === symbol.monster || picture === wild) - wilds,
  }));
}

// The chance that a line wins anything (about 4.5%).
/**
 * @param {Content} content
 * @returns {number}
 */
export const banditHitChance = (content) => banditChances(content).reduce((sum, one) => sum + one.chance, 0);

// What a line gives back on average for each gold staked on it: below 1, so
// the bandit takes more than it gives (about 0.94).
/**
 * @param {Content} content
 * @returns {number}
 */
export const banditReturn = (content) => banditChances(content).reduce((sum, one) => sum + one.chance * one.pays, 0);
