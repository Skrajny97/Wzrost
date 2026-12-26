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
// 0.8.85.
//
// From its level on the oak in the Osada ripens its acorns by the same things,
// all but the residents' paid services (withDrops in oak.js).

import { relationDrops, weekCount, worthDrops } from '../engine/index.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';
import { withDrops } from './oak.js';
import { weekFactorFor } from './weeks.js';

// Counts by id with others on top.
const plus = (counts, gained) => {
  const sum = { ...counts };
  for (const [id, points] of Object.entries(gained)) sum[id] = (sum[id] ?? 0) + points;
  return sum;
};

const sumOf = (gained) => Object.values(gained).reduce((sum, points) => sum + points, 0);

// The Osada's state with the relations grown by a gift, a trade or an event (`gained`, points by resident), and the oak's drops for them.
const dear = (row, stored, gained) => withDrops(row, { ...stored, relations: plus(stored.relations, gained) }, relationDrops(sumOf(gained), content()));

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
 * After an order handed over or a poster's bounty, of this `worth` (plainWorth,
 * a poster's `reputation` in the data): the oak's drops. With the glade the
 * Bractwo's `reputation` (points by its id) instead. The relation with whoever
 * posts it is apart (withRelation).
 */
export const afterOrder = (row, stored, worth, reputation) => (brotherhoodsOn() ? { ...stored, reputation: plus(stored.reputation, reputation) } : withDrops(row, stored, worthDrops(worth, content())));

/**
 * After trade with a resident who speaks for a Bractwo (`resident` and
 * `brotherhood` of their trade in data/settlement.json), by what the day's
 * trade gives (tradePoints): `points`, and `reputation` with the week's share.
 * With the glade the merchant's own only grows by what is bought at his stall
 * (`stall`), and who speaks for no Bractwo (Zbylut) has only the relation.
 */
export function afterTrade(row, stored, { resident, brotherhood }, { points, reputation }, { stall = true } = {}) {
  if (!brotherhoodsOn()) return dear(row, stored, { [resident]: reputation });
  return {
    ...stored,
    ...(stall && { relations: plus(stored.relations, { [resident]: points }) }),
    ...(brotherhood && { reputation: plus(stored.reputation, { [brotherhood]: reputation }) }),
  };
}

/** The points that relation grew by in such a trade, for the answer to it. */
export const tradeGain = ({ points, reputation }) => (brotherhoodsOn() ? points : reputation);

/** After a gift to a resident („Podaruj”), which raised the relation with them by `points` (relationNow). */
export const afterGift = (row, stored, resident, points) => dear(row, stored, { [resident]: points });

/**
 * After an event on the road, by what it gives: `relation`, points by resident,
 * and `reputation`, points by Bractwo, which are the relation's with the
 * resident who speaks for it. Its text names the points, so no week's share.
 */
export function afterEvent(row, stored, { relation = {}, reputation = {} }) {
  if (brotherhoodsOn()) return { ...stored, relations: plus(stored.relations, relation), reputation: plus(stored.reputation, reputation) };
  const speaks = Object.fromEntries(content().settlement.brotherhoods.map(({ id, resident }) => [id, resident]));
  return dear(row, stored, plus(relation, Object.fromEntries(Object.entries(reputation).map(([id, points]) => [speaks[id], points]))));
}
