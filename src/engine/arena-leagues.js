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
// From Monday 4.01.2027 a league of the duels and of the teams holds fifty
// class levels (leagues.classLevels): 1–49, 50–99, 100–149 and so on (the
// author, 1.01.2027: „po prostu ligi zależne od poziomu klasy co 50 w zakresach
// odpowiednich ewolucyjnie i tyle”; DECISIONS.md, „Arena i ligi według
// ewolucji”). Every evolution begins at one of those bounds, so a league holds
// one stage of evolution: of the duels between two stages the higher won 89 in
// 100. The cards, where the evolution changes nothing, keep the leagues of the
// characters' levels.
//
// A week's leagues are kept as what they are cut by: those of the characters'
// levels as their floors, the lowest level of each, League I (the highest
// levels) first, the last always 1; those of the class levels each as its first
// and its last, League I first too. Fifty class levels with too few people have
// none (classLeagues), so their characters have no table that week. The kept
// leagues tell themselves which of the two they are, so a week cut by the
// characters' levels goes on and closes by them.
//
// They are cut once for the whole week, on Monday, and those of the characters'
// levels from the characters of the week before (cutLeagues); in the week a
// league of these is only ever cut further, when enough characters came to it:
// its bounds never move. Pure.

import { gendered } from './companions.js';
import { arenaRules } from './pvp-arena.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {[number, number]} ClassLevels The first and the last class level of a league. */
/** @typedef {number[] | ClassLevels[]} Floors A week's leagues, League I first: the lowest character level of each, or the class levels of each. */
/** @typedef {{ level: number, classLevel?: number }} Counted What a week counts of a character: its level, and its class level where the leagues go by it. */

// Whether a week's leagues go by the class levels. One with no league at all
// does: by the characters' levels there is always one.
/**
 * @param {Floors} floors
 * @returns {floors is ClassLevels[]}
 */
const byClass = (floors) => floors.length === 0 || Array.isArray(floors[0]);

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

// The class levels of the league `classLevel` falls in, whether it stands this
// week or not: fifty of them, 50 to 99, and in the first 1 to 49.
/**
 * @param {number} classLevel
 * @param {Content} content
 * @returns {ClassLevels}
 */
export function classRange(classLevel, content) {
  const size = arenaRules(content).leagues.classLevels;
  const from = Math.floor(classLevel / size) * size;
  return [Math.max(1, from), from + size - 1];
}

// The leagues of a new week by the class levels, the highest first: those with
// leagues.minPeople characters with the Arena at least, whether they fight or
// not (`people`: how many at each class level). The rest fight and keep their
// rating, but have no table and no reward (the author's 4022-B).
/**
 * @param {Map<number, number>} people
 * @param {Content} content
 * @returns {ClassLevels[]}
 */
export function classLeagues(people, content) {
  /** @type {Map<number, number>} */
  const counts = new Map();
  for (const [classLevel, count] of people) {
    const [from] = classRange(classLevel, content);
    counts.set(from, (counts.get(from) ?? 0) + count);
  }
  return [...counts]
    .filter(([, count]) => count >= arenaRules(content).leagues.minPeople)
    .map(([from]) => classRange(from, content))
    .sort(([a], [b]) => b - a);
}

// The leagues of a week (`floors`), those of the characters' levels each cut
// further by its own characters (`rows`, cutLeagues); those of the class levels
// stay as they are.
/**
 * @param {Counted[]} rows
 * @param {Content} content
 * @param {Floors} floors
 * @returns {Floors}
 */
export const cutFurther = (rows, content, floors) => (byClass(floors) ? floors : cutLeagues(rows.map((one) => one.level), content, floors));

// The league of a character of `level` and `classLevel`: 1 for League I, the
// highest levels; null where its class levels have none this week.
/**
 * @param {number} level
 * @param {Floors} floors
 * @param {number} [classLevel]
 * @returns {number | null}
 */
export function leagueOf(level, floors, classLevel = 1) {
  if (byClass(floors)) return floors.findIndex(([from, to]) => classLevel >= from && classLevel <= to) + 1 || null;
  return floors.findIndex((floor) => level >= floor) + 1 || floors.length;
}

// Whose league a character of `level` and `classLevel` is in, as its rivals are
// found by it (standingOf in src/server/arena-leagues.js): the characters' levels
// of it, or the class levels (`byClass`), from the first to the last, `to` null
// for the highest of the characters' levels. Null where it has no league.
/**
 * @param {number} level
 * @param {Floors} floors
 * @param {number} [classLevel]
 * @returns {{ byClass: boolean, from: number, to: number | null } | null}
 */
export function leagueSpan(level, floors, classLevel = 1) {
  const league = leagueOf(level, floors, classLevel);
  if (league === null) return null;
  if (byClass(floors)) return { byClass: true, from: floors[league - 1][0], to: floors[league - 1][1] };
  return { byClass: false, from: floors[league - 1], to: league === 1 ? null : floors[league - 2] - 1 };
}

// Each character's league and place in it, by its id: in a league the
// places go by rating, at equal rating the older character (the lower id)
// first. `level` and `classLevel` are those the week counts for it (at the
// first fight that put it on the week's table, src/server/arena-leagues.js). One
// whose class levels have no league has no place.
/**
 * @param {(Counted & { id: number, rating: number })[]} rows
 * @param {Floors} floors
 * @returns {Map<number, { league: number, place: number }>}
 */
export function leaguePlaces(rows, floors) {
  /** @type {Map<number, { league: number, place: number }>} */
  const places = new Map();
  const taken = Array.from({ length: floors.length }, () => 0);
  for (const one of [...rows].sort((a, b) => b.rating - a.rating || a.id - b.id)) {
    const league = leagueOf(one.level, floors, one.classLevel);
    if (league === null) continue;
    taken[league - 1] += 1;
    places.set(one.id, { league, place: taken[league - 1] });
  }
  return places;
}

// The levels of a league as the page names them: of the characters' levels from
// its floor (the last one's from the Arena's own level) to just under the league
// above, `to` null for League I; of the class levels (`byClass`) from its first
// to its last.
/**
 * @param {number} league
 * @param {Floors} floors
 * @param {Content} content
 * @returns {{ number: number, byClass?: true, from: number, to: number | null }}
 */
export function leagueLevels(league, floors, content) {
  if (byClass(floors)) return { number: league, byClass: true, from: floors[league - 1][0], to: floors[league - 1][1] };
  const own = content.unlocksById?.arena?.level ?? 1;
  return { number: league, from: Math.max(floors[league - 1], own), to: league === 1 ? null : floors[league - 2] - 1 };
}

// What a character reads in place of its table and its rewards while its
// `classLevel` has no league: that it starts on the Monday after enough `people`
// are there and how many they are now, itself among them; with enough of them
// already, that it is in the league from Monday on.
/**
 * @param {{ classLevel: number, people: number, appearance: string }} now
 * @param {Content} content
 * @returns {string}
 */
export function leagueWaits({ classLevel, people, appearance }, content) {
  const { leagues, texts } = arenaRules(content);
  const text = people >= leagues.minPeople ? texts.waitsMonday : `${texts.waits} ${texts.waitsPeople[people - 1] ?? texts.waitsPeople.at(-1)}`;
  return gendered(text, appearance).replaceAll('{levels}', classRange(classLevel, content).join('–')).replaceAll('{people}', String(people));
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
