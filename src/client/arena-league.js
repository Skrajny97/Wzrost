// The leagues of the Arena's week tables as its pages name them, the same
// for the duels (pvp-arena.js), the teams (team-arena.js) and the cards
// (card-arena.js): "Liga II", and over its table "Liga II · 3. ewolucja ·
// poziomy 261+" in the duels and the teams, whose leagues hold one stage of
// evolution each (4022), and "Liga II · poziomy postaci 61–80" in the cards and
// in a week cut before that. The words come with the Arena's answer
// (src/server/arena-leagues.js, leagueWords).

import { h } from './dom.js';
import { formatNumber } from './format.js';

const NUMERALS = [
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

// A league's number in Roman numerals: as many leagues as the players' levels
// make.
export function roman(number) {
  let left = number;
  let text = '';
  for (const [value, numeral] of NUMERALS) {
    while (left >= value) {
      text += numeral;
      left -= value;
    }
  }
  return text;
}

// A league's name by its number.
export const leagueName = (texts, number) => texts.leagueName.replace('{number}', roman(number));

// A league with its levels (`league`: number, from, to; the highest league
// has no last level): "Liga I · poziomy postaci 261+". One of a `stage` of
// evolution with that too: "Liga II · 3. ewolucja · poziomy 261+", the lowest
// of a stage that has no first level "… · poziomy do 260", and the only one of
// it without levels, "Liga I · 4. ewolucja" (leagueLevels in the engine).
export function leagueLine(texts, { number, stage, from, to }) {
  const range = from === to ? formatNumber(from) : `${formatNumber(from)}–${formatNumber(to)}`;
  const levels = to === null ? `${formatNumber(from)}+` : from === null ? texts.levelsTo.replace('{to}', formatNumber(to)) : range;
  const line = stage === undefined ? texts.league : from === null && to === null ? texts.stageLeagueWhole : texts.stageLeague;
  return line.replace('{league}', leagueName(texts, number)).replace('{stage}', texts.stages?.[stage]).replace('{levels}', levels);
}

// The line over a league's table: where a narrow phone breaks it, each part,
// between the dots, goes to the next row whole.
export function leagueTitle(texts, league) {
  const parts = leagueLine(texts, league).split(' · ');
  const spans = parts.map((part, index) => h('span', { text: index < parts.length - 1 ? `${part} ·` : part }));
  return h('h2', { class: 'card-title pvp-arena-league' }, spans.flatMap((span, index) => [index > 0 && ' ', span]));
}
