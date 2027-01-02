// @ts-check
// The queue of orders in the Profesje (data/professions.json: orders; the
// author, 22.12.2026, 3139-3143 all A and the look 3197): the works of a
// character, and of each of its Awatary Systemu, one after another, and since
// 29.12.2026 its Kultywacje among them (cultivation.js; the author:
// „Kultywacja powinna móc też być kolejkowana w zleceniach”). A work
// under way that ends with an order waiting behind it gives it its place at
// that very moment, whoever looks and when, and waits itself for its report
// among the ended ones; the last of them ends as every work did, and waits
// where it is. The work under way takes a place too, as in the camp's queue
// of builds, and so does one that waits for its report. What is left of the
// work under way and the orders waiting last some hours together at most,
// more with more places (workHours): short works are easy to queue, and the
// player still looks in (a player's idea in „Co nowego?”, the author,
// 22.12.2026: „mądre z tym ograniczeniem godzin, ale jak ktoś sobie ustawił
// już coś na dłużej to tego nie bedziemy kasować. I przy 8 kolejkach wtedy
// maksymalne zlecenia ustawione do 24h”). One order alone keeps to the same
// hours since 2.01.2027 (the author, on a player's jewels of 39 hours: „kolejka
// zleceń powinna obowiązywać także na jedno zadanie”). A queue set longer
// before stays as it is, and takes the next order once it is short enough.

import { questPeriod, zoneMidnight } from './quests.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ startedAt: number, endsAt: number }} WorkTimes A work with its time. */
/** @typedef {{ span: number, addedAt: number }} WaitingOrder An order waiting: how long it runs (ms) and when it was added. */

const HOUR = 3600000;

// What a worker's works are at `now`: those that ended with a next one
// behind them (`done`, the oldest first), the one under way or the last one
// (`running`, null without any) and those still waiting. An order begins as
// the one before it ends, but never before it was added: one added behind a
// work that had ended, its report still waiting, begins as it is added. With
// no work before them the orders wait on (a queue stopped by „Przerwij”).
// An order that can no longer go on as its turn comes (`goes`) leaves the
// queue (`gone`), and the one behind it begins in its place.
/**
 * @template {WorkTimes} T
 * @template {WaitingOrder} W
 * @param {T | null} running
 * @param {W[]} waiting
 * @param {number} now
 * @param {(order: W) => boolean} [goes]
 * @returns {{ done: (T | (W & WorkTimes))[], running: T | (W & WorkTimes) | null, waiting: W[], gone: W[] }}
 */
export function chainWorks(running, waiting, now, goes = () => true) {
  /** @type {(T | (W & WorkTimes))[]} */
  const done = [];
  /** @type {W[]} */
  const gone = [];
  /** @type {T | (W & WorkTimes) | null} */
  let head = running;
  const left = [...waiting];
  while (head && head.endsAt <= now && left.length > 0) {
    const next = /** @type {W} */ (left.shift());
    if (!goes(next)) {
      gone.push(next);
      continue;
    }
    const startedAt = Math.max(head.endsAt, next.addedAt);
    done.push(head);
    head = { ...next, startedAt, endsAt: startedAt + next.span };
  }
  return { done, running: head, waiting: left, gone };
}

// When each order waiting begins and ends, after the work that ends at
// `from`; null for a queue that stands (no work under way).
/**
 * @param {number | null} from
 * @param {WaitingOrder[]} waiting
 * @returns {(WorkTimes | null)[]}
 */
export function plannedTimes(from, waiting) {
  let at = from;
  return waiting.map((order) => {
    if (at === null) return null;
    const startedAt = Math.max(at, order.addedAt);
    at = startedAt + order.span;
    return { startedAt, endsAt: at };
  });
}

// The places of each queue of a character that bought `steps` of them (the
// numbers of the steps, from 1), and the step it can buy next, { step,
// places, price }, or null once it has them all.
/**
 * @param {number[]} steps
 * @param {Content} content
 * @returns {number}
 */
export function workPlaces(steps, content) {
  const { places, spaces } = content.orders;
  return steps.reduce((most, step) => Math.max(most, spaces[step - 1]?.places ?? 0), places);
}
/**
 * @param {number[]} steps
 * @param {Content} content
 * @returns {{ step: number, places: number, hours: number, price: number } | null}
 */
export function nextWorkPlaces(steps, content) {
  const index = content.orders.spaces.findIndex((/** @type {unknown} */ _, /** @type {number} */ at) => !steps.includes(at + 1));
  if (index === -1) return null;
  const { places, hours, price } = content.orders.spaces[index];
  return { step: index + 1, places, hours, price };
}

// The places bought before the queues had their hours, which the character
// may give back for a week (the author, 22.12.2026: „Osoby, które kupiły
// miejsca w kolejce mają zwrot na życzenie przez tydzień”): all of them
// together, for what the data's prices say they cost, and the queue as it is
// after it. `since`: when the first of them was bought. Null when there is
// nothing to give back, or the last day (`returns.until`, Polish and whole)
// is over. What waits in a queue stays there.
/**
 * @param {number[]} steps
 * @param {number | null} since
 * @param {number} now
 * @param {Content} content
 * @returns {{ points: number, places: number, hours: number, endsAt: number } | null}
 */
export function returnedWorkPlaces(steps, since, now, content) {
  const { returns, spaces, places, hours } = content.orders;
  if (!returns || since === null || steps.length === 0) return null;
  if (questPeriod('daily', since, content).key > returns.bought) return null;
  const { key } = questPeriod('daily', now, content);
  if (key > returns.until) return null;
  const days = (Date.parse(returns.until) - Date.parse(key)) / (24 * HOUR);
  return { points: steps.reduce((sum, step) => sum + (spaces[step - 1]?.price ?? 0), 0), places, hours, endsAt: zoneMidnight(now, content.quests.timeZone, days + 1) };
}

// How many hours a queue of such a character may last from now on.
/**
 * @param {number[]} steps
 * @param {Content} content
 * @returns {number}
 */
export function workHours(steps, content) {
  const { hours, spaces } = content.orders;
  return steps.reduce((most, step) => Math.max(most, spaces[step - 1]?.hours ?? 0), hours);
}

// How long the orders added to a queue of `hours` may still last, in ms:
// without what is left at `now` of the work under way, which ends at
// `endsAt` (null without one), and without the orders waiting.
/**
 * @param {{ hours: number, endsAt: number | null, waiting: WaitingOrder[], now: number }} queue
 * @returns {number}
 */
export const workTimeLeft = ({ hours, endsAt, waiting, now }) => Math.max(0, hours * HOUR - Math.max(0, (endsAt ?? now) - now) - waiting.reduce((sum, order) => sum + order.span, 0));

// The most pieces of `each` minutes an order of `hours` at most makes, its work
// ended `haste` sooner (workSpan): an order is whole minutes long, rounded up.
/**
 * @param {{ hours: number, each: number, haste?: number }} order
 * @returns {number}
 */
export const piecesWithin = ({ hours, each, haste = 0 }) => Math.floor(Math.floor((hours * 60) / (1 - haste) + 1e-6) / each + 1e-6);

// Why an order running `span` ms cannot be added to a queue with `taken` of
// its `places` taken and `left` ms of its hours free (workTimeLeft), or
// null. One that begins at once, with nothing before it, has all the hours
// of the queue and no more.
/**
 * @param {{ taken: number, places: number, left: number, span: number }} queue
 * @returns {'full' | 'long' | null}
 */
export function workOrderBlock({ taken, places, left, span }) {
  if (taken >= places) return 'full';
  return span > left ? 'long' : null;
}
