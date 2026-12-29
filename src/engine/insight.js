// @ts-check
// „Autorski Wgląd” (data/insight.json; DECISIONS.md, „Autorski Wgląd”; the
// author, 26.12.2026): the rules of its days, worked out on an account's
// passes, without the ledger or the gateways, which the server keeps
// (src/server/insight-pass.js).
//
// A pass is what one payment (or the author's gift) gives: a time in which
// it works and `days` daily portions of Punkty Systemu. A portion is ready
// from the Polish midnight of its day, the first one on the day the pass
// begins, and waits as long as it takes to be claimed, also after the pass
// has ended. So 30 days are always 30 portions, whatever hour it was bought
// at: the last, thirty-first day of the calendar it touches is the next
// pass's first. A pass renewed begins where the one before it ends.
//
// The game sells as an unregistered activity, whose revenue has a limit in
// each quarter (payments.js). A renewed pass pays by itself, so it is sold
// only while its own payments, and those of all the others renewed, fit in
// this quarter and in the next one: no renewal comes that the game may not
// take (chargesBetween, insightBlock).
//
// `rules` is data/insight.json, `limits` data/payments.json; amounts are in
// grosze, times in ms.

import { orderBlock, quarterFits } from './payments.js';
import { zoneClock, zoneMidnight } from './quests.js';

/**
 * @typedef {{ currency: string, price: number, days: number, pointsPerDay: number, withdrawalDays: number, graceDays: number,
 *   termsVersion: string, playId: string, months: InsightMonth[] }} InsightRules
 */
/** @typedef {{ month: string, item: string }} InsightMonth */
/** @typedef {{ startsAt: number, endsAt: number, days: number, claimed: number, kept?: boolean }} InsightPass */

// The packs its payments have in the ledger (src/server/payments.js), by the
// way of paying: renewed every `days`, or once.
/** @type {Record<string, string>} */
export const PASS_PACKS = { monthly: 'insight-monthly', once: 'insight-once' };
/** @param {string} packId */
export const isPassPack = (packId) => packId === PASS_PACKS.monthly || packId === PASS_PACKS.once;

const DAY = 24 * 60 * 60 * 1000;

const clockAt = /** @type {(ms: number, timeZone: string) => { year: number, month: number, day: number }} */ (zoneClock);

// The day of the calendar on the zone's clock, as a number.
/** @param {number} ms @param {string} timeZone */
const dayNumber = (ms, timeZone) => {
  const { year, month, day } = clockAt(ms, timeZone);
  return Date.UTC(year, month - 1, day) / DAY;
};

// How many daily portions of the pass are ready by `now`: one on the day it
// begins, one more from every midnight, never more than it has.
/** @param {InsightPass} pass @param {number} now @param {string} timeZone */
export const passDaysOpen = (pass, now, timeZone) => (now < pass.startsAt ? 0 : Math.min(pass.days, dayNumber(now, timeZone) - dayNumber(pass.startsAt, timeZone) + 1));

// The Punkty Systemu waiting to be claimed: `today`, those of today's
// portions, `earlier`, how many portions of the days before wait, `total`,
// all of them together, and whether the passes there are have a portion
// tomorrow.
/**
 * @param {InsightPass[]} passes
 * @param {number} now
 * @param {InsightRules} rules
 * @param {string} timeZone
 */
export function passPoints(passes, now, rules, timeZone) {
  const day = dayNumber(now, timeZone);
  let today = 0;
  let waiting = 0;
  let tomorrow = false;
  for (const pass of passes) {
    const first = dayNumber(pass.startsAt, timeZone);
    if (day + 1 >= first && day + 1 < first + pass.days) tomorrow = true;
    const left = passDaysOpen(pass, now, timeZone) - pass.claimed;
    if (left <= 0) continue;
    waiting += left;
    if (day < first + pass.days) today += 1;
  }
  return { today: today * rules.pointsPerDay, earlier: waiting - today, total: waiting * rules.pointsPerDay, tomorrow };
}

// A pass given back: the days it worked (as many as its portions ready, which
// stay the player's), what they cost of the `price` paid, in the player's
// favour to the grosz, and what goes back.
/**
 * @param {InsightPass} pass
 * @param {number} price
 * @param {number} now
 * @param {string} timeZone
 * @returns {{ used: number, kept: number, back: number }}
 */
export function passRefund(pass, price, now, timeZone) {
  const used = passDaysOpen(pass, now, timeZone);
  const kept = Math.floor((price * used) / pass.days);
  return { used, kept, back: price - kept };
}

// Until when a payment can be given back: the end of the last of its days,
// the first one the day after it was paid, as the law counts them.
/** @param {number} paidAt @param {InsightRules} rules @param {string} timeZone @returns {number} */
export const passRefundEnds = (paidAt, rules, timeZone) => zoneMidnight(paidAt, timeZone, rules.withdrawalDays + 1);

// The month on the zone's clock ("2027-01").
/** @param {number} ms @param {string} timeZone */
export function monthOf(ms, timeZone) {
  const { year, month } = clockAt(ms, timeZone);
  return `${year}-${String(month).padStart(2, '0')}`;
}

// A month's thing is there from its month until the month of the next one: the
// first for two of them, December and January (the author, 29.12.2026: „Aktualna
// będzie do końca stycznia, a kolejna wejdzie 1 lutego”).

// The thing there is at `now`, and until when (the midnight the next one comes at,
// null while none is named); null before the first.
/**
 * @param {number} now
 * @param {InsightRules} rules
 * @param {string} timeZone
 * @returns {{ item: string, until: number | null } | null}
 */
export function currentThing(now, { months }, timeZone) {
  const month = monthOf(now, timeZone);
  const come = months.filter((one) => one.month <= month).length;
  if (come === 0) return null;
  const [year, number] = (months[come]?.month ?? '').split('-').map(Number);
  return { item: months[come - 1].item, until: number ? zoneMidnight(Date.UTC(year, number - 1, 1, 12), timeZone, 0) : null };
}

// The things of the account: each that was there while one of its passes
// worked, up to now, but for a pass given back (`kept` false), whose thing goes
// with it.
/**
 * @param {InsightPass[]} passes
 * @param {number} now
 * @param {InsightRules} rules
 * @param {string} timeZone
 * @returns {InsightMonth[]}
 */
export function passThings(passes, now, { months }, timeZone) {
  const spans = passes.filter((pass) => pass.kept !== false && pass.startsAt <= now).map((pass) => ({ from: monthOf(pass.startsAt, timeZone), to: monthOf(Math.max(pass.startsAt, Math.min(now, pass.endsAt - 1)), timeZone) }));
  return months.filter(({ month }, at) => spans.some(({ from, to }) => month <= to && !(months[at + 1]?.month <= from)));
}

// How many payments a renewed pass takes from `from` (all since ever without
// it) to `to`: the next at `nextAt`, then one every `period`. One already due
// counts as still to come.
/** @param {number} nextAt @param {number | null} from @param {number} to @param {number} period */
export function chargesBetween(nextAt, from, to, period) {
  const before = (/** @type {number} */ at) => (nextAt < at ? 1 + Math.floor((at - 1 - nextAt) / period) : 0);
  return before(to) - (from === null ? 0 : before(from));
}

// Why the account cannot buy the pass now, or null. `way`: 'monthly'
// (renewed) or 'once'. `busy`: the account has one that works, or whose
// renewals have not ended. `charges`: how many payments of it, the first
// too, fall in this quarter; `taken`: what the game took and is to take in
// the quarter by itself; `next`: the same two of the next quarter.
/**
 * @param {{ rules: InsightRules, limits: import('./payments.js').Rules, way: string, consents?: { terms?: unknown, adult?: unknown, now?: unknown },
 *   busy: boolean, spent: number, blocked: boolean, taken: number, charges: number, next: { taken: number, charges: number }, quarter: import('./payments.js').Quarter }} order
 * @returns {import('./payments.js').Block | null}
 */
export function insightBlock({ rules, limits, way, consents, busy, spent, blocked, taken, charges, next, quarter }) {
  if (way !== 'monthly' && way !== 'once') return { code: 'invalid_pack', message: 'Wybierz, jak chcesz płacić.' };
  if (busy) return { code: 'insight_active', message: 'Autorski Wgląd już działa na tym koncie.' };
  if (limits.adultOnly && consents?.terms === true && consents.adult !== true) return { code: 'adult_required', message: 'Autorski Wgląd mogą kupić tylko osoby pełnoletnie.' };
  const block = orderBlock({ rules: limits, pack: { id: way, points: 0, price: rules.price }, consents, spent, blocked, taken, quarter });
  if (block?.code === 'sales_paused') return salesPaused(limits, quarter);
  if (block) return block;
  if (consents?.now !== true) return { code: 'start_required', message: 'Zaznacz, że Autorski Wgląd ma zacząć działać od razu.' };
  if (way === 'monthly' && !renewalsFit({ rules, limits, taken, charges, next })) return { code: 'renewals_full', message: 'Odnawianie jest teraz niedostępne.' };
  return null;
}

// Whether a renewed pass's payments fit in this quarter and in the next.
/**
 * @param {{ rules: InsightRules, limits: import('./payments.js').Rules, taken: number, charges: number, next: { taken: number, charges: number } }} order
 */
export const renewalsFit = ({ rules, limits, taken, charges, next }) =>
  quarterFits(limits, taken, { price: rules.price * charges }) && quarterFits(limits, next.taken, { price: rules.price * next.charges });

/** @type {(limits: import('./payments.js').Rules, quarter: import('./payments.js').Quarter) => import('./payments.js').Block} */
const salesPaused = (limits, quarter) => {
  const { year, month, day } = clockAt(quarter.endsAt, limits.timeZone);
  return { code: 'sales_paused', message: `Autorski Wgląd będzie można kupić od ${day}.${String(month).padStart(2, '0')}.${year}.` };
};
