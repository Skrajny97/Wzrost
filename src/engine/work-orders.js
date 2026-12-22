// @ts-check
// The queue of orders in the Profesje (data/professions.json: orders; the
// author, 22.12.2026, 3139-3143 all A and the look 3197): the works of a
// character, and of each of its Awatary Systemu, one after another. A work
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
// maksymalne zlecenia ustawione do 24h”). A queue set longer before stays as
// it is, and takes the next order once it is short enough.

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
/**
 * @template {WorkTimes} T
 * @template {WaitingOrder} W
 * @param {T | null} running
 * @param {W[]} waiting
 * @param {number} now
 * @returns {{ done: (T | (W & WorkTimes))[], running: T | (W & WorkTimes) | null, waiting: W[] }}
 */
export function chainWorks(running, waiting, now) {
  /** @type {(T | (W & WorkTimes))[]} */
  const done = [];
  /** @type {T | (W & WorkTimes) | null} */
  let head = running;
  const left = [...waiting];
  while (head && head.endsAt <= now && left.length > 0) {
    const next = /** @type {W} */ (left.shift());
    const startedAt = Math.max(head.endsAt, next.addedAt);
    done.push(head);
    head = { ...next, startedAt, endsAt: startedAt + next.span };
  }
  return { done, running: head, waiting: left };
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

// Why an order running `span` ms cannot be added to a queue with `taken` of
// its `places` taken and `left` ms of its hours free (workTimeLeft), or
// null. One that begins at once (`atOnce`: nothing under way and nothing
// waiting) may last as long as its profession allows.
/**
 * @param {{ taken: number, places: number, left: number, span: number, atOnce?: boolean }} queue
 * @returns {'full' | 'long' | null}
 */
export function workOrderBlock({ taken, places, left, span, atOnce = false }) {
  if (taken >= places) return 'full';
  if (!atOnce && span > left) return 'long';
  return null;
}
