// @ts-check
// Wigilia: the gift from Mikołaj (the author, 11.12.2026: „animację
// superową, taką naprawdę efektowną z Mikołajem który wchodzi przez komin do
// domu […] i każdy gracz dostaje wtedy 100 Punktów Systemu, 100 Punktów
// Czasu i złoto jak za 8h wypraw, a do tego jeszcze coś w grze”, and on 1670
// D: „żeby dostać te prezenty trzeba się zalogować między 24 grudnia 16:00 a
// 25 grudnia 03:00”; data/winter.json, `wigilia`). Each character takes the
// gift once a Wigilia, in its window: the film of Mikołaj, then the gift,
// written as a day of the Szczodre Gody calendar (winterReward): Punkty
// Systemu, Punkty Czasu, the gold of 8 hours of exploring at the
// character's level, the sleigh for the camp and two cosmetics of the event
// (the room by the hearth for the portrait and the snowman familiar). The
// day is the Polish one, as the daily quests' (questPeriod('daily') in
// quests.js).
//
// Stored state, in the winter's (characters.winter, winter.js):
// {"wigilia": "2026", …}, the period of the last gift taken; the sleigh among
// the camp's decorations owned for good ("decorations").

import { winterDecorationsOwned, winterReward } from './winter.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ month: number, day: number, hour: number }} WigiliaMoment */
/** @typedef {{ from: WigiliaMoment, until: WigiliaMoment, rewards: Record<string, any> }} WigiliaRules */

const HOUR = 3600000;

// The gift's period at `now` on the Polish day `day` (questPeriod's key and
// start), or null outside its window: the year of the Wigilia, from its
// day's `from` hour to the next day's `until` hour. `test` (the test
// version's switch, WIGILIA "test") opens it all day, every day, a period
// a day, so it can be tried before Christmas Eve, and again the next day.
/**
 * @param {{ key: string, startsAt: number }} day
 * @param {number} now
 * @param {WigiliaRules} rules
 * @param {boolean} [test]
 * @returns {string | null}
 */
export function wigiliaPeriod(day, now, rules, test = false) {
  if (test) return `test-${day.key}`;
  const [year, month, date] = day.key.split('-').map(Number);
  const { from, until } = rules;
  if (month === from.month && date === from.day && now >= day.startsAt + from.hour * HOUR) return String(year);
  if (month === until.month && date === until.day && now < day.startsAt + until.hour * HOUR) return String(year);
  return null;
}

// The stored state as an object, {} for none.
/**
 * @param {unknown} stored
 * @returns {Record<string, any>}
 */
const stateOf = (stored) => (stored && typeof stored === 'object' && !Array.isArray(stored) ? /** @type {Record<string, any>} */ (stored) : {});

// Whether the character took the gift of `period`.
/**
 * @param {unknown} stored
 * @param {string} period
 */
export function wigiliaTaken(stored, period) {
  return stateOf(stored).wigilia === period;
}

// What the gift gives a character of `level`, as a calendar's day does
// (winterReward): its gold rounded to the calendar's goldRound.
/**
 * @param {number} level
 * @param {Content} content
 */
export function wigiliaReward(level, content) {
  return winterReward(content.winter.wigilia.rewards, level, content);
}

// The state stored once the gift of `period` is taken: the period, and its
// decoration among the camp's decorations owned for good, with the rest
// kept (the calendar's days, the winter quests, the decorations turned
// off, the winter look).
/**
 * @param {unknown} stored
 * @param {string} period
 * @param {Content} content
 */
export function wigiliaTakenState(stored, period, content) {
  const { decoration } = content.winter.wigilia.rewards;
  const decorations = [...new Set([...winterDecorationsOwned(stored, content), ...(decoration ? [decoration] : [])])];
  return { ...stateOf(stored), wigilia: period, ...(decorations.length > 0 && { decorations }) };
}
