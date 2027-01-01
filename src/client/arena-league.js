// The leagues of the Arena's week tables as its pages name them, the same
// for the duels (pvp-arena.js), the teams (team-arena.js) and the cards
// (card-arena.js): "Liga II", and over its table "Liga II · poziomy klasy
// 200–249" in the duels and the teams, whose leagues hold fifty class levels
// each, and "Liga II · poziomy postaci 61–80" in the cards and in a week cut
// before 4.01.2027. The words come with the Arena's answer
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

// A league with its levels (`league`: number, from, to; the highest league of
// the characters' levels has no last one): "Liga I · poziomy postaci 261+", or
// of the class levels (`byClass`) "Liga II · poziomy klasy 200–249"
// (leagueLevels in the engine).
export function leagueLine(texts, { number, byClass, from, to }) {
  const levels = to === null ? `${formatNumber(from)}+` : from === to ? formatNumber(from) : `${formatNumber(from)}–${formatNumber(to)}`;
  return (byClass ? texts.classLeague : texts.league).replace('{league}', leagueName(texts, number)).replace('{levels}', levels);
}

// The line over a league's table: where a narrow phone breaks it, each part,
// between the dots, goes to the next row whole.
export function leagueTitle(texts, league) {
  const parts = leagueLine(texts, league).split(' · ');
  const spans = parts.map((part, index) => h('span', { text: index < parts.length - 1 ? `${part} ·` : part }));
  return h('h2', { class: 'card-title pvp-arena-league' }, spans.flatMap((span, index) => [index > 0 && ' ', span]));
}
