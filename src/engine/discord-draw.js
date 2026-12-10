// @ts-check
// The draw on the game's Discord server (the author, 10.12.2026: „codzienne
// losowanie, które będzie powodowało, że wygrany gracz w grze dostanie raz
// dziennie 60 Punktów Czasu, a raz tygodniowo to losowanie dawałoby 300
// Punktów Czasu”; src/server/discord.js). A day's draw ends at
// community.discord.draw.hour o'clock on the clock of quests.timeZone
// (Polish time): before that hour the draw open is the day's, from it the
// next day's. Each player clicking its button that day takes part once,
// each as likely to win; on a Sunday the week's draw comes after the day's,
// and each day of the week (Monday to Sunday) a player took part in is one
// ticket of it.

import { zoneClock, zoneTime } from './quests.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ day: string, endsAt: number, sunday: boolean }} DiscordDraw A day's draw: the date it is held on (YYYY-MM-DD), its end and whether the week's draw comes with it. */

const pad = (/** @type {number} */ value) => String(value).padStart(2, '0');

// The date the zone's clock shows at `ms`, as YYYY-MM-DD.
/**
 * @param {number} ms
 * @param {string} timeZone
 * @returns {string}
 */
function dayKey(ms, timeZone) {
  const { year, month, day } = zoneClock(ms, timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
}

// The draw open at `now`: today's until its hour, then tomorrow's.
/**
 * @param {number} now
 * @param {Content} content
 * @returns {DiscordDraw}
 */
export function discordDrawAt(now, content) {
  const { timeZone } = content.quests;
  const { hour } = content.community.discord.draw;
  let endsAt = zoneTime(now, timeZone, 0, hour);
  if (now >= endsAt) endsAt = zoneTime(now, timeZone, 1, hour);
  const { year, month, day } = zoneClock(endsAt, timeZone);
  return { day: dayKey(endsAt, timeZone), endsAt, sunday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0 };
}

// The date of the Monday that starts the week of the draw ending at
// `endsAt`: the week's draw counts the days from it to the draw's own.
/**
 * @param {number} endsAt
 * @param {Content} content
 * @returns {string}
 */
export function discordWeekStart(endsAt, content) {
  const { timeZone } = content.quests;
  const { year, month, day } = zoneClock(endsAt, timeZone);
  const back = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return dayKey(zoneTime(endsAt, timeZone, -back, 12), timeZone);
}

// The day's winner among `count` players taking part, from the draw's
// seed, each as likely: its place in their list, or null without any.
/**
 * @param {number} count
 * @param {string} seed
 * @returns {number | null}
 */
export const discordDayWinner = (count, seed) => (count > 0 ? createRng(`${seed}:day`).int(0, count - 1) : null);

// The week's winner: a player's chance is its days taken part in
// (`tickets`), from the draw's seed; its place in the list, or null.
/**
 * @param {{ tickets: number }[]} players
 * @param {string} seed
 * @returns {number | null}
 */
export function discordWeekWinner(players, seed) {
  const total = players.reduce((sum, one) => sum + one.tickets, 0);
  if (total <= 0) return null;
  let left = createRng(`${seed}:week`).int(0, total - 1);
  for (let i = 0; i < players.length; i++) {
    left -= players[i].tickets;
    if (left < 0) return i;
  }
  return players.length - 1;
}
