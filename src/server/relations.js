// What a character gains with the people of the Osada. Every order, poster,
// trade, service, gift and event writes it through here, so one rule holds
// everywhere (DECISIONS.md, „Jedne relacje: z mieszkańcami”).
//
// The game has one kind of relation, with the residents. Each of the four
// Bractwa speaks through the resident of its trade (`resident` of the
// brotherhoods in data/settlement.json), so its perks and rewards go by the
// relation with them (pointsWith and perksBy in fresh-start.js), and no
// reputation is earned any more. Only where the Teren Bractw is on
// (BROTHERHOODS) the Bractwa have a reputation of their own besides, as before
// 0.8.84.

import { weekCount } from '../engine/index.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';
import { weekFactorFor } from './weeks.js';

// Counts by id with others on top.
const plus = (counts, gained) => {
  const sum = { ...counts };
  for (const [id, points] of Object.entries(gained)) sum[id] = (sum[id] ?? 0) + points;
  return sum;
};

// The points a relation grows by now: with the week's share of it (weeks.js),
// made whole fairly. `what` tells one gain of a moment from another.
export const relationNow = (row, points, now, what) => weekCount(points, weekFactorFor(row, now, 'reputation'), `relation:${row.id}:${what}:${now}`);

/**
 * The Osada's state (`stored`) after a service of a resident, a talk at the
 * Karczma or anything else that raises the relation with them by so much
 * (`gained`, points by resident).
 */
export const withRelation = (row, stored, gained, now) => ({
  ...stored,
  relations: plus(stored.relations, Object.fromEntries(Object.entries(gained).map(([id, points]) => [id, relationNow(row, points, now, id)]))),
});

/**
 * After an order handed over or a poster's bounty, worth so much to a Bractwo
 * (`worth`, points by its id). The relation with whoever posts it is apart
 * (withRelation).
 */
export const afterOrder = (row, stored, worth) => (brotherhoodsOn() ? { ...stored, reputation: plus(stored.reputation, worth) } : stored);

/**
 * After trade with a resident who speaks for a Bractwo (`resident` and
 * `brotherhood` of their trade in data/settlement.json), by what the day's
 * trade gives (tradePoints): `points`, and `reputation` with the week's share.
 * With the glade the merchant's own only grows by what is bought at his stall
 * (`stall`).
 */
export function afterTrade(row, stored, { resident, brotherhood }, { points, reputation }, { stall = true } = {}) {
  if (!brotherhoodsOn()) return { ...stored, relations: plus(stored.relations, { [resident]: reputation }) };
  return { ...stored, ...(stall && { relations: plus(stored.relations, { [resident]: points }) }), reputation: plus(stored.reputation, { [brotherhood]: reputation }) };
}

/** After a gift to a resident („Podaruj”), which raised the relation with them by `points` (relationNow). */
export const afterGift = (row, stored, resident, points) => ({ ...stored, relations: plus(stored.relations, { [resident]: points }) });

/**
 * After an event on the road, by what it gives: `relation`, points by resident,
 * and `reputation`, points by Bractwo, which are the relation's with the
 * resident who speaks for it. Its text names the points, so no week's share.
 */
export function afterEvent(row, stored, { relation = {}, reputation = {} }) {
  if (brotherhoodsOn()) return { ...stored, relations: plus(stored.relations, relation), reputation: plus(stored.reputation, reputation) };
  const speaks = Object.fromEntries(content().settlement.brotherhoods.map(({ id, resident }) => [id, resident]));
  return { ...stored, relations: plus(plus(stored.relations, relation), Object.fromEntries(Object.entries(reputation).map(([id, points]) => [speaks[id], points]))) };
}
