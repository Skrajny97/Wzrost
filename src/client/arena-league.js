// The leagues of the Arena's week tables as its pages name them, the same
// for the duels (pvp-arena.js), the teams (team-arena.js) and the cards
// (card-arena.js): "Liga II", and over its table "Liga II · poziomy
// postaci 61–80". The words come with the Arena's answer
// (src/server/arena-leagues.js, leagueWords).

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
// has no last level): "Liga I · poziomy postaci 261+".
export function leagueLine(texts, { number, from, to }) {
  const levels = to === null ? `${formatNumber(from)}+` : from === to ? formatNumber(from) : `${formatNumber(from)}–${formatNumber(to)}`;
  return texts.league.replace('{league}', leagueName(texts, number)).replace('{levels}', levels);
}
