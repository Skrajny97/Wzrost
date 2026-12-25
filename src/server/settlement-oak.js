// The oak of the Bractwa on the Osada's board (DECISIONS.md, „Dąb Bractw w
// Osadzie”; settlement-oak.js in the engine, src/client/oak.js): what the
// page tells of it, and a privilege taken for an acorn. What the privileges
// give elsewhere, and how reputation ripens the acorns, is oak.js.

import { acornShare, campLevels, goodsOf, oakPrivileges, orderStocked } from '../engine/index.js';
import { atomically, sameVersion } from './atomic.js';
import { characterView, loadPlayer, requirePlayer, settlementBoard } from './characters.js';
import { content } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { acornsOf, oakAwake, osadaLeaves, osadaOakOn, withOakNotes } from './oak.js';
import { goodLabel, orderChest, requireOpen, settlementOf, settlementView } from './settlement.js';

// The orders and the poster that bring the next acorn nearest now, one of
// each: of the Tablica's usual orders and the day's the best, of the week's the one still
// to do, and a wanted poster; first those that can be handed over at once,
// then the richest in reputation. Each with what it is of an acorn and what
// its picture is of: the good asked for or the creature.
function nearest(board, stocks, posters) {
  const byWorth = (one, other) => Number(other.ready) - Number(one.ready) || other.points - one.points;
  const ordered = (kind, orders) =>
    orders.filter(Boolean).map((order) => {
      const goods = goodsOf(order);
      return {
        kind,
        ready: orderStocked(order, stocks, content()),
        points: order.reputation,
        name: goods.map((good) => `${good.count} × ${goodLabel(good)}`).join(', '),
        good: { kind: goods[0].kind, key: goods[0].key },
      };
    });
  const week = [board.weekly, board.weeklyMore].map((one) => (one && !one.done ? one.order : null));
  const states = ['beaten', 'taken', 'open'];
  const poster = posters.filter((one) => states.includes(one.state)).sort((one, other) => states.indexOf(one.state) - states.indexOf(other.state))[0];
  return [
    ordered('order', [board.daily?.done ? null : board.daily?.order, ...board.slots.map((slot) => slot.order)]).sort(byWorth)[0],
    ordered('weekly', week).sort(byWorth)[0],
    poster && { kind: 'wanted', ready: poster.state === 'beaten', points: content().settlement.wanted.reputation, name: poster.name, monsterId: poster.monsterId },
  ]
    .filter(Boolean)
    .sort(byWorth)
    .map(({ points, ...one }) => ({ ...one, acorn: acornShare(points, content()) }));
}

// The privileges that would do nothing yet, each with the camp's building it
// waits for (data/settlement.json, `oak.needs`).
function lacking(player, leaves, now) {
  const levels = campLevels(player.buildings, now, content());
  const { needs = {} } = content().settlement.oak;
  return Object.fromEntries(Object.entries(needs).flatMap(([id, building]) => (leaves.includes(id) || levels[building] > 0 ? [] : [[id, content().buildingsById[building].name]])));
}

// The level the oak wakes at (data/unlocks.json).
const wakesAt = () => content().unlocksById.oak.level;

// The oak in the Osada for the page: the privileges taken, the acorns to
// spend, how ripe the next one is and what brings it nearest (`soon`), which
// says nothing once every privilege is taken; `lacks`: what a privilege
// still needs to do anything. Below its level only when it wakes (`opensAt`):
// its window is there for the standings.
export function osadaOakView(player, { stored, board, stocks, posters, now }) {
  if (!oakAwake(player.row)) return { opensAt: wakesAt() };
  const leaves = osadaLeaves(player.row);
  const acorns = acornsOf(player.row, stored);
  return { leaves, ...acorns, lacks: lacking(player, leaves, now), soon: acorns.share === null ? [] : nearest(board, stocks, posters) };
}

// POST /api/settlement/oak { leaf }: a privilege taken for an acorn, for good.
export async function takeAtOsadaOak(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row);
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
