// The queue of orders in the Profesje as the database keeps it
// (src/engine/work-orders.js has the rules, work-queue.js the player's
// requests; DECISIONS.md, „Kolejka zleceń w Profesjach” and „Kultywacja w
// kolejce zleceń”). A worker's work
// under way sits where it always did (activities, avatar_activities,
// avatar2_activities), so all that knows a work under way (Przewiń, the
// guild's help, the Kulki Profesji, the top bar) needs to know nothing of
// the queue. The orders behind it, and those that ended before it, are rows
// of work_orders (0260).
//
// An order gives its place to the next at the moment it ends, whoever is in
// the game then: settleWorks moves them at the first look after it, of the
// player or of the minute's round (advanceWorks), each at its own time. The
// move gives nothing: the report of each, with its one mini-game, waits for
// „Odbierz”. It is one batch with the character's version at its head and
// moved by it (atomic.js), so of two looks at once one moves them, and an
// action computed before the move never lands after it.

import { MINIGAME_KINDS, chainWorks, nextWorkPlaces, workOrderBlock, plannedTimes, returnedWorkPlaces, workHours, workPlaces, workSpan, workTimeLeft } from '../engine/index.js';
import { assertion, raced, sameVersion } from './atomic.js';
import { avatarWorkOf, loadCharacter, loadPlayer, workTable } from './characters.js';
import { content } from './content.js';
import { cultivationStart } from './cultivation.js';
import { workHaste } from './guild-lab.js';
import { ApiError } from './http.js';
import { lastWork } from './last-work.js';
import { startLevels } from './professions.js';
import { weekFor } from './weeks.js';

// The workers in their order, as the code passes them on (workTable in
// characters.js): the character, its Awatar and its second Awatar; and the
// number each has in work_orders.
export const WORKERS = [false, true, 2];
export const workerNumber = (avatar) => (avatar === 2 ? 2 : avatar ? 1 : 0);

// Whether an activity is one a queue holds and goes on after: a profession's
// work, or since 29.12.2026 a Kultywacja (the author: „Kultywacja powinna
// móc też być kolejkowana w zleceniach”). An exploration is none.
export const isWork = (activity) => activity?.kind === 'cultivation' || MINIGAME_KINDS.includes(activity?.kind);

// The work of a worker, and its orders: those that ended (the oldest first)
// and those waiting, in their order.
export const workBy = (player, avatar) => (avatar ? avatarWorkOf(player, avatar) : player.activity);
export function ordersOf(player, avatar) {
  const own = (player.orders ?? []).filter((order) => order.worker === workerNumber(avatar));
  return {
    done: own.filter((order) => order.started_at !== null).sort((a, b) => a.ends_at - b.ends_at || a.id - b.id),
    waiting: own.filter((order) => order.started_at === null),
  };
}
const times = (work) => ({ startedAt: work.started_at, endsAt: work.ends_at });
const waits = (order) => ({ span: order.span, addedAt: order.added_at });

// All the works a character has at once: under way and in the queues, ended
// and waiting, whose options name what they hold (an item a gem is being
// set in, a pattern).
export const allWorks = (player) => [player.activity, player.avatarActivity, player.avatar2Activity, ...(player.orders ?? [])].filter(Boolean);

// An order as it begins at `at`: its place, and its options with what a work
// keeps from its start (insertWork in professions.js), the levels and the
// week it begins in, and that it came from the queue (workOf: its report's
// key). What a Kultywacja gives is counted only now, as of one begun by hand
// (cultivationStart).
function begun(row, avatar, order, at) {
  const week = weekFor(row, at);
  const { week: _, ...options } = JSON.parse(order.options ?? '{}');
  const own = order.kind === 'cultivation' ? cultivationStart(row, order.minutes, avatar) : null;
  return { placeId: own?.placeId ?? order.region_id, options: JSON.stringify({ ...options, begun: at, queued: true, ...startLevels(row), ...(week && { week }), ...own?.options }) };
}

const outOfQueue = (db, order) => db.prepare('DELETE FROM work_orders WHERE id = ?').bind(order.id);

// What goes on of the orders waiting after a work that ran as `from` says.
// A Kultywacja that would give nothing at all as its turn comes is let out
// of the queue, for the game would not begin it by hand either; it leaves no
// report, as a work whose recipe is gone leaves none.
const chainFrom = (row, avatar, from, waiting, now) =>
  chainWorks({ ...from, order: null }, waiting.map((order) => ({ ...waits(order), order })), now, ({ order }) => order.kind !== 'cultivation' || cultivationStart(row, order.minutes, avatar) !== null);

// The statements that put an order in its worker's place from `startedAt`
// on. The HP an exploration takes along (hp_at_start) means nothing for a
// work, in which the character rests as at home.
function inPlace(db, row, avatar, order, { startedAt, endsAt }) {
  const { placeId, options } = begun(row, avatar, order, startedAt);
  const columns = ['character_id', 'kind', 'region_id', 'minutes', 'started_at', 'ends_at', 'seed', 'options', ...(avatar ? [] : ['hp_at_start'])];
  const values = [row.id, order.kind, placeId, order.minutes, startedAt, endsAt, order.seed, options, ...(avatar ? [] : [row.hp])];
  return [db.prepare(`INSERT INTO ${workTable(avatar)} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).bind(...values), outOfQueue(db, order)];
}

const moved = (db, row) => db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(row.id);

// What of a worker's queue moves by `now`: the statements, the work under
// way still as read at their head; none while it goes on or none waits.
function dueMoves(db, player, avatar, now) {
  const running = workBy(player, avatar);
  const { waiting } = ordersOf(player, avatar);
  if (!isWork(running) || running.ends_at > now || waiting.length === 0) return [];
  const { row } = player;
  const table = workTable(avatar);
  const chain = chainFrom(row, avatar, times(running), waiting, now);
  const gone = chain.gone.map(({ order }) => outOfQueue(db, order));
  // Nothing began after it: it waits for its report where it is.
  if (chain.done.length === 0) return gone;
  const same = [row.id, running.started_at];
  return [
    assertion(db, `EXISTS (SELECT 1 FROM ${table} WHERE character_id = ? AND started_at = ? AND ends_at = ?)`, [...same, running.ends_at]),
    db
      .prepare(
        `INSERT INTO work_orders (character_id, worker, kind, region_id, minutes, span, seed, options, added_at, started_at, ends_at)
         SELECT character_id, ?, kind, region_id, minutes, ends_at - started_at, seed, options, started_at, started_at, ends_at FROM ${table} WHERE character_id = ? AND started_at = ?`,
      )
      .bind(workerNumber(avatar), ...same),
    db.prepare(`DELETE FROM ${table} WHERE character_id = ? AND started_at = ?`).bind(...same),
    ...chain.done
      .filter(({ order }) => order)
      .map(({ order, startedAt, endsAt }) => {
        const { placeId, options } = begun(row, avatar, order, startedAt);
        return db.prepare('UPDATE work_orders SET region_id = ?, options = ?, started_at = ?, ends_at = ? WHERE id = ?').bind(placeId, options, startedAt, endsAt, order.id);
      }),
    ...inPlace(db, row, avatar, chain.running.order, chain.running),
    ...gone,
  ];
}

// The queues moved to `now` (settleCharacter in characters.js). A look that
// loses the race reads the character again and looks anew.
export async function settleWorks(db, player, now, load = () => loadPlayer(db, player.row.user_id)) {
  for (let tries = 0; tries < 5; tries++) {
    const moves = WORKERS.flatMap((avatar) => dueMoves(db, player, avatar, now));
    if (moves.length === 0) return;
    try {
      await db.batch([sameVersion(db, player.row), ...moves, moved(db, player.row)]);
    } catch (error) {
      if (!raced(error)) throw error;
    }
    Object.assign(player, await load());
  }
}

// The first order waiting of a worker with nothing under way begins now: an
// Awatar's after its work was called back, the character's at „Wznów”. No
// statements when there is none.
export function resumeMoves(db, player, avatar, now) {
  const { waiting } = ordersOf(player, avatar);
  if (waiting.length === 0 || workBy(player, avatar)) return [];
  const { row } = player;
  const { running: first, gone } = chainFrom(row, avatar, { startedAt: now, endsAt: now }, waiting, now);
  return [sameVersion(db, row), ...gone.map(({ order }) => outOfQueue(db, order)), ...(first.order ? inPlace(db, row, avatar, first.order, first) : []), moved(db, row)];
}

// The minute's round (index.js): the queues whose work ended with nobody in
// the game move too, so the guild sees the next work and can help with it,
// and the phone's notice comes as the last one ends (push.js). A few at a
// time; the rest wait for the next minute, or for their player. A queue
// that stands behind an exploration waits for its player alone.
export async function advanceWorks(db, now, most = 25) {
  const due = await db
    .prepare(
      `SELECT DISTINCT o.character_id AS id FROM work_orders o WHERE o.started_at IS NULL AND (
         (o.worker = 0 AND EXISTS (SELECT 1 FROM activities a WHERE a.character_id = o.character_id AND a.kind != 'hunt' AND a.ends_at <= ?))
         OR (o.worker = 1 AND EXISTS (SELECT 1 FROM avatar_activities a WHERE a.character_id = o.character_id AND a.ends_at <= ?))
         OR (o.worker = 2 AND EXISTS (SELECT 1 FROM avatar2_activities a WHERE a.character_id = o.character_id AND a.ends_at <= ?)))
       LIMIT ?`,
    )
    .bind(now, now, now, most)
    .all();
  for (const { id } of due.results) {
    const player = await loadCharacter(db, id);
    if (player) await settleWorks(db, player, now, () => loadCharacter(db, id));
  }
  return due.results.length;
}

// Whether the works of `table` have an order waiting behind them, in SQL
// over the alias `a` of its row (push.js). Behind an exploration a queue only
// stands, and its end is told all the same (29.12.2026).
export const waitingBehind = (table) =>
  `(a.kind != 'hunt' AND EXISTS (SELECT 1 FROM work_orders o WHERE o.character_id = a.character_id AND o.worker = ${WORKERS.findIndex((avatar) => workTable(avatar) === table)} AND o.started_at IS NULL))`;

// The places of the character's queues, and how many a worker's works take:
// the ended ones and the one under way too.
export const placesOf = (player) => workPlaces(player.workPlaces ?? [], content());
const hoursOf = (player) => workHours(player.workPlaces ?? [], content());
// How long the orders added behind the worker's works may still last (ms).
const leftFor = (player, avatar, now) => {
  const running = workBy(player, avatar);
  return workTimeLeft({ hours: hoursOf(player), endsAt: isWork(running) ? running.ends_at : null, waiting: ordersOf(player, avatar).waiting.map(waits), now });
};
export const takenPlaces = (player, avatar) => {
  const { done, waiting } = ordersOf(player, avatar);
  return done.length + waiting.length + (isWork(workBy(player, avatar)) ? 1 : 0);
};

// Refuses an order that finds no place in the queue or lasts too long for
// it (`minutes`, at the Laboratorium's pace for its `kind`).
export function requirePlace(player, avatar, minutes, now, kind = null) {
  const span = workSpan(minutes, workHaste(player, kind));
  const { waiting } = ordersOf(player, avatar);
  const places = placesOf(player);
  const running = workBy(player, avatar);
  // Behind a work that ended, or with none, it begins as it is added.
  const atOnce = waiting.length === 0 && (!running || running.ends_at <= now);
  const block = workOrderBlock({ taken: takenPlaces(player, avatar), places, left: leftFor(player, avatar, now), span, atOnce });
  if (block === 'full') throw new ApiError(409, 'queue_full', `Kolejka jest pełna (${places} z ${places}).`);
  if (block === 'long') {
    throw new ApiError(
      409,
      'queue_too_long',
      kind === 'cultivation' ? `Cała kolejka może trwać najwyżej ${hoursOf(player)} h. Wybierz krótszą Kultywację.` : `Cała kolejka może trwać najwyżej ${hoursOf(player)} h. Wybierz krótszą pracę.`,
    );
  }
}

// The statement that puts an order of the queue in its row, once the
// statement before it has taken what it uses up (insertWork in
// professions.js): the version is that statement's own then.
export const insertOrder = (db, avatar, row, { kind, placeId, minutes, span, now, seed, options }) =>
  db
    .prepare(
      `INSERT INTO work_orders (character_id, worker, kind, region_id, minutes, span, seed, options, added_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)`,
    )
    .bind(row.id, workerNumber(avatar), kind, placeId, minutes, span, seed, JSON.stringify(options), now, row.id, row.version + 1);

// The queues for the page (characterView: professions.queue): the places
// and the next to buy, how many hours a queue may last from now on,
// and for each worker the character has its ended works and its waiting
// ones, each as a work under way shows (`view`), with when it begins and
// ends (null while the queue stands) and its id, how long the orders
// added to it may still last (`left`, ms), and what it was last sent to do,
// for „Powtórz ostatnie” (`last`, last-work.js). The work under way itself is
// the character's or the Awatar's own.
export function queueView(player, view, now) {
  const bought = player.workPlaces ?? [];
  const next = nextWorkPlaces(bought, content());
  const owned = { 0: true, 1: Boolean(player.row.avatar_at), 2: Boolean(player.row.avatar2_at) };
  return {
    places: placesOf(player),
    hours: hoursOf(player),
    // The places to buy now, and those that come to buy after them.
    next,
    later: next && nextWorkPlaces([...bought, next.step], content()),
    // The bought ones, while they can be given back.
    returns: returnedWorkPlaces(bought, player.workPlacesSince ?? null, now, content()),
    workers: WORKERS.filter((avatar) => owned[workerNumber(avatar)]).map((avatar) => {
      const { done, waiting } = ordersOf(player, avatar);
      const running = workBy(player, avatar);
      const planned = plannedTimes(isWork(running) ? running.ends_at : null, waiting.map(waits));
      return {
        worker: workerNumber(avatar),
        done: done.map((order) => ({ id: order.id, ...view(order) })),
        waiting: waiting.map((order, index) => ({ id: order.id, span: order.span, ...view({ ...order, started_at: planned[index]?.startedAt ?? null, ends_at: planned[index]?.endsAt ?? null }) })),
        left: leftFor(player, avatar, now),
        last: lastWork(player.row, workerNumber(avatar), view),
      };
    }),
  };
}
