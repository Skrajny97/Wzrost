// The player's requests to the queues of orders in the Profesje
// (work-orders.js keeps them, src/engine/work-orders.js has the rules). An
// order is added by the profession's own start, or the Kultywacja's
// (cultivation.js), with `queue` in its request (requireWorker in
// characters.js). Here: an order taken out of the queue,
// a queue that stands going on, everything that ended collected at once with
// its one mini-game, and more places bought for Punkty Systemu.

import { nextWorkPlaces, returnedWorkPlaces } from '../engine/index.js';
import { FINISH } from './avatar.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { avatarAsked, characterView, loadPlayer, requireIdle, requirePlayer } from './characters.js';
import { content } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { counted } from './market.js';
import { minigameHitsOf, minigameOf, minigameWork } from './minigame.js';
import { potionIngredient } from './professions-view.js';
import { WORKERS, isWork, ordersOf, resumeMoves, workBy } from './work-orders.js';

// What an order took as it was added, by the column it came from, of what
// the data still has: all of it goes back to the character, also what the
// Skrzynia Konta gave (at-hand.js), as from a work called back.
function takenBy(order) {
  const options = JSON.parse(order.options ?? '{}');
  const back = {};
  const add = (column, amounts, known) => {
    for (const [id, amount] of Object.entries(amounts ?? {})) if (known(id) && amount > 0) (back[column] ??= {})[id] = (back[column][id] ?? 0) + amount;
  };
  const herb = (id) => Boolean(content().herbsById[id]);
  if (order.kind === 'potions') {
    add('herbs', options.herbs, herb);
    for (const column of ['pantry', 'parts']) add(column, options.ingredients, (id) => potionIngredient(id)?.column === column);
  }
  if (order.kind === 'dishes') {
    add('herbs', options.ingredients, herb);
    add('pantry', options.ingredients, (id) => !herb(id) && Boolean(content().pantryById[id]));
  }
  if (order.kind === 'items') {
    add('parts', options.parts, (id) => Boolean(content().partsById[id]));
    add('resources', options.resources, (id) => Boolean(content().resourcesById[id]));
  }
  if (order.kind === 'jewels') add('minerals', options.minerals, (id) => Boolean(content().mineralsById[id]));
  return back;
}

// POST /api/professions/queue/remove { id } or { all: true, avatar? }: an
// order out of the queue, or every one waiting of a worker; what they took
// comes back whole. One that began a moment ago is no longer in the queue:
// it is called back as any work. The orders behind it begin the sooner.
export async function removeOrders(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const all = body.all === true;
  const gone = all ? ordersOf(player, avatarAsked(body)).waiting : player.orders.filter((order) => order.id === body.id && order.started_at === null);
  if (gone.length === 0) throw new ApiError(409, 'order_gone', all ? 'W tej kolejce nic już nie czeka.' : 'Tego zlecenia nie ma już w kolejce.');
  const back = {};
  for (const order of gone) {
    for (const [column, amounts] of Object.entries(takenBy(order))) {
      for (const [id, amount] of Object.entries(amounts)) (back[column] ??= {})[id] = (back[column][id] ?? 0) + amount;
    }
  }
  const columns = Object.entries(back).map(([column, amounts]) => [column, counted(column, amounts)]);
  const db = context.env.DB;
  const { row } = player;
  await atomically(db, [
    sameVersion(db, row),
    db.prepare('DELETE FROM work_orders WHERE character_id = ? AND started_at IS NULL AND id IN (SELECT value FROM json_each(?))').bind(row.id, JSON.stringify(gone.map((order) => order.id))),
    db
      .prepare(`UPDATE characters SET version = version + 1${columns.map(([column, { sql }]) => `, ${column} = ${sql}`).join('')} WHERE id = ?`)
      .bind(...columns.flatMap(([, { binds }]) => binds), row.id),
  ]);
  return json({ removed: gone.length, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// POST /api/professions/queue/resume { avatar? }: a queue that stands goes
// on with its first order, from now. The character's stands once its work
// is called back, as it goes back for something else, an exploration say
// (DECISIONS.md, „Kolejka zleceń w Profesjach”).
export async function resumeQueue(context) {
  const { session, player } = await requirePlayer(context);
  const avatar = avatarAsked(await readJson(context.request));
  if (!avatar) requireIdle(player, context.now);
  const moves = resumeMoves(context.env.DB, player, avatar, context.now);
  if (moves.length === 0) throw new ApiError(409, 'nothing_waits', 'W tej kolejce nic nie czeka.');
  await atomically(context.env.DB, moves);
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}

// Every work of the character's and of its Awatars' that ended by `now`,
// with its order in the queue (null for the last one of a worker, which
// waits in its own place), each worker's from the oldest.
export const endedWorks = (player, now) =>
  WORKERS.flatMap((avatar) => {
    const last = workBy(player, avatar);
    return [
      ...ordersOf(player, avatar).done.map((order) => ({ avatar, order, activity: order })),
      ...(isWork(last) && last.ends_at <= now ? [{ avatar, order: null, activity: last }] : []),
    ];
  });

// POST /api/professions/queue/collect { minigame? }: every work that ended,
// of the character and of its Awatars, each with its own report, gains and
// batch, exactly as „Odbierz raport” takes one (FINISH), and the one
// mini-game's hits for all of them (3141 A). Each is claimed only while its
// row is there and the character as read (workClaim), so a second tap,
// another tab or another device never gets one twice; one it lost to them
// is skipped, and one that only met a change of the character is tried anew.
// A request cut short leaves the rest waiting.
export async function collectWorks(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const now = context.now;
  const db = context.env.DB;
  const ended = endedWorks(player, now);
  if (ended.length === 0) throw new ApiError(409, 'nothing_ended', 'Żadne zlecenie jeszcze się nie skończyło.');
  const game = minigameWork(ended);
  const hits = game ? minigameHitsOf(game.activity, body.minigame, now) : null;
  const reports = [];
  let current = player;
  for (const { avatar, order, activity } of ended) {
    for (let tries = 0; tries < 4; tries++) {
      const there = order ? current.orders.find((one) => one.id === order.id) : workBy(current, avatar);
      if (!there || there.seed !== activity.seed) break;
      try {
        const done = await FINISH[activity.kind](db, order ? { ...current, order: there } : current, now, { avatar, minigame: minigameOf(activity, hits, game?.activity) });
        // A work the game can no longer finish gave back what it took and
        // made no report.
        if (done) reports.push({ id: done.id, createdAt: now, ...done.report });
        current = await loadPlayer(db, session.userId);
        break;
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 409) throw error;
        current = await loadPlayer(db, session.userId);
      }
    }
  }
  return json({ reports, character: characterView(current, now) });
}

// POST /api/professions/queue/places { step }: the next places for all the
// queues of the character (3143 A), for its Punkty Systemu, the points won
// in the game first, as every Rozszerzenie (buySpace in cosmetics.js). The
// page names the step it shows, and each is bought once: a second tap, or
// another device, finds it bought and pays nothing.
export async function buyPlaces(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const { row } = player;
  const offer = nextWorkPlaces(player.workPlaces, content());
  if (!offer || body.step !== offer.step) throw new ApiError(409, 'owned', 'Masz już te miejsca w kolejce.');
  if (row.system_points < offer.price) throw new ApiError(409, 'not_enough_points', 'Brakuje Punktów Systemu.');
  const db = context.env.DB;
  await atomically(db, [
    assertion(db, `(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT system_points FROM characters WHERE id = ?) >= ? AND NOT EXISTS (SELECT 1 FROM work_places WHERE character_id = ? AND step = ?)`, [
      row.id,
      row.version,
      row.id,
      offer.price,
      row.id,
      offer.step,
    ]),
    db
      .prepare('UPDATE characters SET system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?)), version = version + 1 WHERE id = ?')
      .bind(offer.price, offer.price, row.id),
    db.prepare('INSERT INTO work_places (character_id, step, bought_at) VALUES (?, ?, ?)').bind(row.id, offer.step, context.now),
  ]);
  return json({ bought: { places: offer.places, price: offer.price }, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// POST /api/professions/queue/places/return: every place the character
// bought, given back for the Punkty Systemu it cost (returnedWorkPlaces).
// Of these as many count again as bought ones as its purchases still give
// and it has not: a pack bought for the places can then be given back too
// (withdrawPurchase in payments.js). What waits in the queues stays.
export async function returnPlaces(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  const back = returnedWorkPlaces(player.workPlaces, player.workPlacesSince, context.now, content());
  if (!back) throw new ApiError(409, 'no_return', 'Tych miejsc nie można już oddać.');
  const db = context.env.DB;
  await atomically(db, [
    assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT COUNT(*) FROM work_places WHERE character_id = ?) = ?', [row.id, row.version, row.id, player.workPlaces.length]),
    db
      .prepare(
        `UPDATE characters SET system_points = system_points + ?,
           system_points_paid = system_points_paid + MAX(0, MIN(?, (SELECT COALESCE(SUM(points), 0) FROM purchases WHERE character_id = characters.id AND status = 'paid') - system_points_paid)),
           version = version + 1
         WHERE id = ?`,
      )
      .bind(back.points, back.points, row.id),
    db.prepare('DELETE FROM work_places WHERE character_id = ?').bind(row.id),
  ]);
  return json({ returned: { points: back.points }, character: characterView(await loadPlayer(db, session.userId), context.now) });
}
