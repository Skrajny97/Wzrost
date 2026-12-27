// The oak of the Bractwa on the Osada's board (DECISIONS.md, „Dąb Bractw w
// Osadzie”; settlement-oak.js in the engine, src/client/oak.js): what the
// page tells of it, and a privilege taken for an acorn. What the privileges
// give elsewhere, and how the acorns ripen, is oak.js.

import { acornShare, campLevels, goodsOf, oakPrivileges, orderStocked, plainWorth, relationDrops, worthDrops } from '../engine/index.js';
import { atomically, sameVersion } from './atomic.js';
import { characterView, loadPlayer, requirePlayer, settlementBoard } from './characters.js';
import { content } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { acornsOf, bonusOf, oakAwake, osadaLeaves, osadaOakOn, withOakNotes } from './oak.js';
import { goodLabel, orderChest, requireOpen, settlementOf, settlementView } from './settlement.js';

// The gift the character can give now that raises a relation most: of the
// residents (`folk`, as the page has them) not given one today, the one it
// has the dearest piece for, or the gold. Null without any.
function dearestGift(folk, gold) {
  const each = folk.flatMap(({ id, name, gift }) => {
    if (!gift || gift.given) return [];
    const points = gift.kind === 'gold' ? (gift.gold <= gold ? gift.relation : 0) : Math.max(0, ...gift.goods.map((good) => good.relation));
    return points > 0 ? [{ id, name, points }] : [];
  });
  return each.reduce((best, one) => (one.points > (best?.points ?? 0) ? one : best), null);
}

// What brings the next acorn nearest now, at most three, one of each: of the
// Tablica's usual orders and the day's the best, of the week's the one still
// to do and a wanted poster, the harsh one only where no other is left or once
// it is in hand; a gift, which brings least of all, only in the
// place of one of these that is not there. First what can be done at once,
// then what brings most. Each with how much of an acorn it is and what its
// picture is of: the good asked for, the creature or the resident.
function nearest({ board, stocks, posters, folk, gold }) {
  const byDrops = (one, other) => Number(other.ready) - Number(one.ready) || other.drops - one.drops;
  const ordered = (kind, orders) =>
    orders.filter(Boolean).map((order) => {
      const goods = goodsOf(order);
      return {
        kind,
        ready: orderStocked(order, stocks, content()),
        drops: worthDrops(plainWorth(order, content()), content()),
        name: goods.map((good) => `${good.count} × ${goodLabel(good)}`).join(', '),
        good: { kind: goods[0].kind, key: goods[0].key },
      };
    });
  const week = [board.weekly, board.weeklyMore].map((one) => (one && !one.done ? one.order : null));
  const states = ['beaten', 'taken', 'open'];
  const poster = posters
    .filter((one) => states.includes(one.state))
    .sort((one, other) => states.indexOf(one.state) - states.indexOf(other.state) || Number(one.harsh === true) - Number(other.harsh === true))[0];
  const { reputation, harsh } = content().settlement.wanted;
  const deeds = [
    ordered('order', [board.daily?.done ? null : board.daily?.order, ...board.slots.map((slot) => slot.order)]).sort(byDrops)[0],
    ordered('weekly', week).sort(byDrops)[0],
    poster && { kind: 'wanted', ready: poster.state === 'beaten', drops: worthDrops(poster.harsh ? harsh.reputation : reputation, content()), name: poster.name, monsterId: poster.monsterId },
  ].filter(Boolean);
  const gift = deeds.length < 3 ? dearestGift(folk, gold) : null;
  if (gift) deeds.push({ kind: 'gift', ready: true, drops: relationDrops(gift.points, content()), name: gift.name, resident: gift.id });
  return deeds.sort(byDrops).map(({ drops, ...one }) => ({ ...one, acorn: acornShare(drops, content()) }));
}

// The privileges that do nothing yet, taken or not, each with the camp's
// building it waits for (data/settlement.json, `oak.needs`), and its level where
// what the privilege adds to starts later than at the first (the Strażnica
// tracks a creature from its 2nd).
function lacking(player, now) {
  const levels = campLevels(player.buildings, now, content());
  const { needs = {} } = content().settlement.oak;
  return Object.fromEntries(
    Object.entries(needs).flatMap(([id, building]) => {
      const { name, effect } = content().buildingsById[building];
      const from = effect?.fromLevel ?? 1;
      return levels[building] >= from ? [] : [[id, from > 1 ? t('{building} {level}. poziomu', { building: name, level: from }) : name]];
    }),
  );
}

// The level the oak wakes at (data/unlocks.json).
const wakesAt = () => content().unlocksById.oak.level;

// The oak in the Osada for the page: the privileges taken, the acorns to
// spend, how ripe the next one is and what brings it nearest (`soon`), which
// says nothing once every privilege is taken; `lacks`: what a privilege
// still needs to do anything; `bonus`: how many of the acorns are those for
// the standings of before, till the first one is spent. Below its level only
// when it wakes (`opensAt`) and that bonus.
export function osadaOakView(player, { stored, board, stocks, posters, folk, now }) {
  const { row } = player;
  const bonus = bonusOf(stored);
  if (!oakAwake(row)) return { opensAt: wakesAt(), bonus };
  const leaves = osadaLeaves(row);
  const acorns = acornsOf(row, stored);
  return {
    leaves,
    ...acorns,
    bonus: leaves.length === 0 ? bonus : 0,
    lacks: lacking(player, now),
    soon: acorns.share === null ? [] : nearest({ board, stocks, posters, folk, gold: row.gold }),
  };
}

// POST /api/settlement/oak { leaf }: a privilege taken for an acorn, for good.
export async function takeAtOsadaOak(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'oak');
  if (!osadaOakOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  if (!oakAwake(row)) throw new ApiError(403, 'locked', `Dąb Bractw odblokujesz na poziomie postaci ${wakesAt()}.`);
  const { leaf } = await readJson(context.request);
  if (!oakPrivileges(content()).some(({ id }) => id === leaf)) throw new ApiError(400, 'invalid_privilege', 'Nie ma takiego przywileju.');
  const stored = settlementOf(row);
  const leaves = osadaLeaves(row);
  if (leaves.includes(leaf)) throw new ApiError(409, 'already_taken', 'Masz już ten przywilej.');
  if (acornsOf(row, stored).left === 0) throw new ApiError(409, 'no_acorn', 'Nie masz teraz wolnego żołędzia.');
  const db = context.env.DB;
  const next = withOakNotes(stored, { leaves: [...leaves, leaf] });
  await atomically(db, [sameVersion(db, row), db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), row.id)]);
  const after = await loadPlayer(db, session.userId);
  const board = settlementBoard(after.row, settlementOf(after.row), context.now);
  return json({
    settlement: settlementView(after, settlementOf(after.row), board, context.now),
    character: characterView(after, context.now),
    // An order may have come with the privilege (Czwarte zlecenie).
    orderChest: await orderChest(db, session.userId, after, board),
    leaf,
  });
}
