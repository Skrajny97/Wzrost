// Food at the Karczma, its tab „Jedzenie”: Zbylut buys the fish, the crops and
// the dishes of the Spiżarnia for more than out of the bag (the engine's
// tavern-food.js), also while the character is away, as Jagna buys herbs. The
// sale raises the relation with him up to the day's limit.

import { foodPremium, saleGold, tradePoints, tradeView } from '../engine/index.js';
import { featGains } from './achievements.js';
import { characterView, loadPlayer, requirePlayer, settlementBoard } from './characters.js';
import { content } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { tradeAcorns } from './oak.js';
import { pantryOf } from './professions-view.js';
import { afterTrade, tradeGain } from './relations.js';
import { requireOpen, settlementOf, settlementView } from './settlement.js';
import { weekFor } from './weeks.js';

const tuning = () => content().settlement.tavern;
const pointsWith = (stored) => stored.relations[tuning().resident] ?? 0;

/**
 * The tab for the page, which has the Spiżarnia with his prices out of the bag:
 * how much more he pays at the Karczma (`premium`), `best` at his best, and the
 * day's `trade`.
 */
export function foodView(player, stored, now) {
  const premium = foodPremium(pointsWith(stored), content());
  return {
    premium,
    best: premium >= Math.max(...tuning().premium),
    trade: tradeAcorns(player.row, tradeView(stored.tavernTrade, player.row.level, now, content(), tuning().reputation)),
  };
}

/** POST /api/settlement/tavern/sell { id, count }: Zbylut buys so many pieces of a good of the Spiżarnia. */
export async function sellFood(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const good = typeof body.id === 'string' ? content().pantryById[body.id] : undefined;
  if (!good) throw new ApiError(400, 'invalid_goods', 'Zbylut kupuje tylko ryby, plony i potrawy.');
  const held = pantryOf(row)[good.id] ?? 0;
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu w Spiżarni.');
  const stored = settlementOf(row);
  const gold = saleGold(good.price * (1 + foodPremium(pointsWith(stored), content())), body.count);
  const day = tradePoints(gold, row.level, stored.tavernTrade, context.now, content(), tuning().reputation, weekFor(row, context.now));
  const next = { ...afterTrade(row, stored, tuning(), day), tavernTrade: day.trade };
  const key = `$."${good.id}"`;
  const db = context.env.DB;
  // The gold of the sale, counted among the character's feats, first, under
  // the sale's own condition, so it counts only with it.
  const sale = featGains(db, row.id, { sales: gold }, { sql: 'version = ? AND COALESCE(json_extract(pantry, ?), 0) >= ?', binds: [row.version, key, body.count] });
  const saved = await db.batch([
    ...sale,
    db
      .prepare(
        `UPDATE characters SET gold = gold + ?, settlement = ?,
           pantry = CASE WHEN json_extract(pantry, ?) > ? THEN json_set(pantry, ?, json_extract(pantry, ?) - ?) ELSE json_remove(pantry, ?) END,
           version = version + 1
         WHERE id = ? AND version = ? AND COALESCE(json_extract(pantry, ?), 0) >= ?`,
      )
      .bind(gold, JSON.stringify(next), key, body.count, key, key, body.count, key, row.id, row.version, key, body.count),
  ]);
  if (saved.at(-1).meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  const after = await loadPlayer(db, session.userId);
  return json({
    sold: { name: good.name, count: body.count, gold, points: tradeGain(day) },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}
