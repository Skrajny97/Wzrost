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
// Since 4022 (1.01.2027; a player: „areny i ligi powinny być podzielone według
// ewolucji”, and the author: „mądre”; DECISIONS.md, „Arena i ligi według
// ewolucji”) a league of the duels and of the teams holds one stage of
// evolution only: of the duels between two stages the higher won 89 in 100.
// Each stage has its own leagues, cut in it by the levels as before. The cards,
// where the evolution changes nothing, keep the leagues of the levels alone.
//
// A week's leagues are kept as their floors: the lowest level of each,
// League I (the highest levels) first, the last always 1; where they go by
// stage, each as [stage, lowest level], the highest stage first and in it the
// highest levels, the last of a stage always from 1. A stage with too few
// people has none (openStages), so its characters have no table that week. The
// floors tell themselves which of the two they are, so a week cut by the
// levels alone goes on and closes by them.
//
// They are cut once for the whole week, on Monday, from the characters of the
// week before (cutLeagues, cutFurther), and in the week a league is only ever
// cut further, when enough characters came to it: its bounds never move. Pure.

import { gendered } from './companions.js';
import { arenaRules } from './pvp-arena.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {[number, number]} StageFloor A league of one stage of evolution: the stage (0 before the first, 1 to 5 by the form) and the lowest level. */
/** @typedef {number[] | StageFloor[]} Floors A week's leagues, League I first: by the levels alone, or by stage. */
/** @typedef {{ level: number, stage?: number }} Counted What a week counts of a character: its level, and its stage of evolution where the leagues go by it. */

// Whether a week's leagues go by stage. One with no league at all does: by the
// levels alone there is always one.
/**
 * @param {Floors} floors
 * @returns {floors is StageFloor[]}
 */
const byStage = (floors) => floors.length === 0 || Array.isArray(floors[0]);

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

// The stages that have leagues in a week, each with one league of all its
// levels, the highest first: those where there are leagues.minPeople
// characters with the Arena at least, whether they fight or not (`people`: how
// many at each stage). The rest fight and keep their rating, but have no table
// and no reward (the author's 4022-B).
/**
 * @param {Map<number, number>} people
 * @param {Content} content
 * @returns {StageFloor[]}
 */
export const openStages = (people, content) =>
  [...people]
    .filter(([, count]) => count >= arenaRules(content).leagues.minPeople)
    .map(([stage]) => /** @type {StageFloor} */ ([stage, 1]))
    .sort(([a], [b]) => b - a);

// The leagues of a week (`floors`), each cut further by its own characters
// (`rows`), as cutLeagues cuts those of the levels: where they go by stage,
// each stage as a table of its own. A new week by stage is cut so from its
// openStages.
/**
 * @param {Counted[]} rows
 * @param {Content} content
 * @param {Floors} floors
 * @returns {Floors}
 */
export function cutFurther(rows, content, floors) {
  if (!byStage(floors)) return cutLeagues(rows.map((one) => one.level), content, floors);
  return [...new Set(floors.map(([stage]) => stage))].flatMap((stage) =>
    cutLeagues(
      rows.filter((one) => one.stage === stage).map((one) => one.level),
      content,
      floors.filter(([at]) => at === stage).map(([, floor]) => floor),
    ).map((floor) => /** @type {StageFloor} */ ([stage, floor])),
  );
}

// The league of a character of `level`, at `stage` of evolution: 1 for League
// I, the highest stage and levels; null where its stage has none.
/**
 * @param {number} level
 * @param {Floors} floors
 * @param {number} [stage]
 * @returns {number | null}
 */
export function leagueOf(level, floors, stage = 0) {
  if (byStage(floors)) return floors.findIndex(([at, floor]) => at === stage && level >= floor) + 1 || null;
  return floors.findIndex((floor) => level >= floor) + 1 || floors.length;
}

// Each character's league and place in it, by its id: in a league the
// places go by rating, at equal rating the older character (the lower id)
// first. `level` and `stage` are those the week counts for it (at the first
// fight that put it on the week's table, src/server/arena-leagues.js). One
// whose stage has no league has no place.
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
    const league = leagueOf(one.level, floors, one.stage);
    if (league === null) continue;
    taken[league - 1] += 1;
    places.set(one.id, { league, place: taken[league - 1] });
  }
  return places;
}

// The levels of a league as the page names them: from its floor (the last
// one's from the Arena's own level) to just under the league above, `to`
// null for League I. A league of a stage has its `stage` too, and its levels
// among that stage's leagues: `to` null for the highest of them, `from` null
// for the lowest of those evolved, who come there well above the Arena's own
// level; both null for a stage's only league, which the page names without
// levels.
/**
 * @param {number} league
 * @param {Floors} floors
 * @param {Content} content
 * @returns {{ number: number, stage?: number, from: number | null, to: number | null }}
 */
export function leagueLevels(league, floors, content) {
  const own = content.unlocksById?.arena?.level ?? 1;
  if (!byStage(floors)) return { number: league, from: Math.max(floors[league - 1], own), to: league === 1 ? null : floors[league - 2] - 1 };
  const [stage, floor] = floors[league - 1];
  const above = floors[league - 2];
  const to = above?.[0] === stage ? above[1] - 1 : null;
  return { number: league, stage, from: floor === 1 && (stage > 0 || to === null) ? null : Math.max(floor, own), to };
}

// What a character reads in place of its table and its rewards while its
// `stage` of evolution has no league: that it starts on the Monday after
// enough `people` are there and how many they are now, itself among them; with
// enough of them already, that it is in the league from Monday on.
/**
 * @param {{ stage: number, people: number, appearance: string }} now
 * @param {Content} content
 * @returns {string}
 */
export function leagueWaits({ stage, people, appearance }, content) {
  const { leagues, texts } = arenaRules(content);
  const text = people >= leagues.minPeople ? texts.waitsMonday : `${texts.waits} ${texts.waitsPeople[people - 1] ?? texts.waitsPeople.at(-1)}`;
  return gendered(text, appearance).replaceAll('{stage}', texts.stagesOf[stage]).replaceAll('{people}', String(people));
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
