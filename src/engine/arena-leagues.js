// @ts-check
// The leagues of the Arena's three week tables: the duels', the teams' and
// the cards' (data/settlement.json, arena.leagues; src/server/arena-leagues.js;
// DECISIONS.md, „Węższe ligi na Arenie, także w drużynach i kartach”). The
// duels had four, each a quarter of the table, since 1707 B; a player,
// 23.12.2026: „Może by tak mniejszy zasięg poziomów poszczególnych lig?
// Obecnie jest 47–88 (u mnie), a myślę że lepiej pasowałoby maksymalnie 20
// poziomów różnicy, a jak będzie więcej graczy to co 10. No i w grach
// karcianych też przydałoby się jakiekolwiek rozdzielenie graczy ze względu
// na poziom”, and the author: „W drużynach podobnie”.
//
// A week's leagues are kept as their floors: the lowest level of each,
// League I (the highest levels) first, the last always 1. They are cut once
// for the whole week, on Monday, from the characters of the week before
// (cutLeagues), and in the week a league is only ever cut further, when
// enough characters came to it: its bounds never move. Pure.

import { arenaRules } from './pvp-arena.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */

// The leagues of a table whose characters have these `levels`, as narrow as
// they can be: the ladder of levels is cut at its tens (leagues.step), so
// that every league holds leagues.minSize characters at least and each
// character has the fewest levels around it (the levels each league spans,
// times its characters, all summed, the least). A league of leagues.span
// levels (20) is narrow enough: ten levels count as twenty unless
// leagues.crowd characters are in them, so only a crowd is split by tens.
// Where the levels are thin, as above 200, a league takes ten after ten
// until it holds minSize characters. Of cuts as good, the one of fewer
// leagues. `floors`: the leagues there are already, each cut further alone
// by its own characters or left as it is. Gives the floors.
/**
 * @param {number[]} levels
 * @param {Content} content
 * @param {number[]} [floors]
 * @returns {number[]}
 */
export function cutLeagues(levels, content, floors = [1]) {
  return floors.flatMap((floor, index) => cutLeague(levels.filter((level) => leagueOf(level, floors) === index + 1), floor, content));
}

// One league of these `levels` from `floor` up, cut or left whole.
/**
 * @param {number[]} levels
 * @param {number} floor
 * @param {Content} content
 * @returns {number[]}
 */
function cutLeague(levels, floor, content) {
  const { minSize, step, span, crowd } = arenaRules(content).leagues;
  if (levels.length < 2 * minSize) return [floor];
  /** @param {number} level */
  const stepOf = (level) => Math.ceil(level / step);
  const low = stepOf(Math.min(...levels));
  const top = stepOf(Math.max(...levels));
  /** @type {number[]} */
  const counts = Array.from({ length: top + 2 }, () => 0);
  for (const level of levels) counts[stepOf(level)] += 1;
  // The best cut of the steps from each one up to the top: its cost and its
  // floors, none where no cut gives every league its characters.
  /** @type {({ cost: number, floors: number[] } | null)[]} */
  const best = Array.from({ length: top + 2 }, () => null);
  best[top + 1] = { cost: 0, floors: [] };
  for (let from = top; from >= low; from -= 1) {
    let count = 0;
    for (let to = from; to <= top; to += 1) {
      count += counts[to];
      const above = best[to + 1];
      if (!above || count < minSize) continue;
      const wide = (to - from + 1) * step;
      const cost = above.cost + count * (count >= crowd ? wide : Math.max(span, wide));
      const known = best[from];
      if (!known || cost < known.cost || (cost === known.cost && above.floors.length + 1 < known.floors.length)) {
        best[from] = { cost, floors: [...above.floors, from === low ? floor : (from - 1) * step + 1] };
      }
    }
  }
  return best[low]?.floors ?? [floor];
}

// The league of a character of `level`: 1 for League I, the highest levels.
/**
 * @param {number} level
 * @param {number[]} floors
 * @returns {number}
 */
export const leagueOf = (level, floors) => floors.findIndex((floor) => level >= floor) + 1 || floors.length;

// Each character's league and place in it, by its id: in a league the
// places go by rating, at equal rating the older character (the lower id)
// first. `level` is the one the week counts for it (its level at the first
// fight that put it on the week's table, src/server/arena-leagues.js).
/**
 * @param {{ id: number, level: number, rating: number }[]} rows
 * @param {number[]} floors
 * @returns {Map<number, { league: number, place: number }>}
 */
export function leaguePlaces(rows, floors) {
  /** @type {Map<number, { league: number, place: number }>} */
  const places = new Map();
  const taken = floors.map(() => 0);
  for (const one of [...rows].sort((a, b) => b.rating - a.rating || a.id - b.id)) {
    const league = leagueOf(one.level, floors);
    taken[league - 1] += 1;
    places.set(one.id, { league, place: taken[league - 1] });
  }
  return places;
}

// The levels of a league as the page names them: from its floor (the last
// one's from the Arena's own level) to just under the league above, `to`
// null for League I.
/**
 * @param {number} league
 * @param {number[]} floors
 * @param {Content} content
 * @returns {{ number: number, from: number, to: number | null }}
 */
export function leagueLevels(league, floors, content) {
  return {
    number: league,
    from: Math.max(floors[league - 1], content.unlocksById?.arena?.level ?? 1),
    to: league === 1 ? null : floors[league - 2] - 1,
  };
}

// The share of the Punkty Systemu a league's places bring, of a week with
// `count` leagues: the whole in League I, down to leagues.lastShare (a
// quarter) in the last. It falls slowly at the top and faster below
// (leagues.shareCurve: 2, by the square of the way down; 1 would be an even
// fall), so that nearly nobody gets less for a place than in the four
// quarters of the table the duels had before; with few leagues never less
// than leagues.shareStep (a quarter) down for each league, as in those four.
// `count` null: a duels' week of the four (1707 B), the whole, three
// quarters, half and a quarter. The gold and the podium's item are the same
// in every league.
/**
 * @param {number} league
 * @param {number | null} count
 * @param {Content} content
 * @returns {number}
 */
export function leagueShare(league, count, content) {
  const { lastShare, shareStep, shareCurve } = arenaRules(content).leagues;
  const even = 1 - shareStep * (league - 1);
  if (count === null) return Math.max(lastShare, even);
  return count === 1 ? 1 : Math.max(even, 1 - (1 - lastShare) * ((league - 1) / (count - 1)) ** shareCurve);
}
