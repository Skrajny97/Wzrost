// Punkty Czasu (Time Points): 1 point skips 1 minute of the current wait, an
// exploration, resting or a camp upgrade. An exploration of a Drużyna's trip
// of before 1.12.2026 moves with the others of its trip (trips.js); one with
// the copies of the others (since 1.12.2026, parties.js) is the character's
// own and moves alone. One comes every half an hour by
// itself, also while the player is away (characters.js: settleTimePoints),
// and more from playing (the narrator, levels and rare finds); they are never
// sold. With fewer points than minutes left, the wait gets as much shorter
// as the points allow. The "Przewiń" slider (time.js in the client) may ask
// for fewer minutes than that (the author, 15.12.2026: „daj opcję używania
// ich częściowo, zamiast przewijania całej aktywności”).

import { chamberEntries, chamberSkip, construction, regenPerMinute, shiftQueue } from '../engine/index.js';
import { content } from './content.js';
import { buildQueue, characterView, currentHp, loadSettled, requirePlayer } from './characters.js';
import { atomically, sameVersion } from './atomic.js';
import { houseOn } from './features.js';
import { skipRoom } from './house.js';
import { ApiError, json, readJson } from './http.js';

const MINUTE = 60000;
// The page shows a report a second after the end, so a wait skipped to its
// end ends two seconds back, as with "Pomiń czas" in test mode.
const SLACK = 2000;

const nothing = (message) => new ApiError(409, 'nothing_to_skip', message);

export async function skipWithTimePoints(context) {
  const body = await readJson(context.request);
  const minutes = body.minutes ?? null;
  // A room of the Chata is built beside the camp's buildings, in the house's own row.
  if (body.target === 'room' && houseOn()) return skipRoom(context, (row) => toSpend(row, minutes));
  const { session, player } = await requirePlayer(context);
  const spent = await spendTimePoints(context.env.DB, player, body.target, context.now, minutes);
  // A build skipped to its end lets the next waiting one start at once.
  return json({ spent, character: characterView(await loadSettled(context.env.DB, session.userId, context.now), context.now) });
}

// The Punkty Czasu that may go on a wait: all there are, or as many as the slider
// picked.
function toSpend({ time_points: points }, minutes) {
  if (points < 1) throw new ApiError(409, 'no_time_points', 'Nie masz Punktów Czasu.');
  if (minutes === null) return points;
  if (!Number.isSafeInteger(minutes) || minutes < 1) throw new ApiError(400, 'invalid_minutes', 'Nie wiadomo, o ile przewinąć.');
  return Math.min(minutes, points);
}

// Points for the minutes left of a wait (`target`: activity, avatar, avatar2
// (the second Awatar's work, 1066), rest, build, or chamber:<id>, an item's
// wait in the Pustelnik's Komora Czasu, #548), at most `minutes` of them
// when the slider picked fewer (null: all it can).
// The skipped introduction pays for its first exploration this way too.
export async function spendTimePoints(db, player, target, now, minutes = null) {
  const available = toSpend(player.row, minutes);
  const plans = { activity: skipActivity, avatar: skipAvatar, avatar2: skipAvatar2, rest: skipRest, build: skipBuild };
  const chamber = typeof target === 'string' ? /^chamber:(\d+)$/.exec(target) : null;
  if (!chamber && (typeof target !== 'string' || !Object.hasOwn(plans, target))) throw new ApiError(400, 'invalid_target', 'Nie wiadomo, co przewinąć.');
  const { spent, statements } = chamber ? skipChamber(db, player, now, available, Number(chamber[1])) : plans[target](db, player, now, available);
  // The batch holds only while the character is as read (atomic.js); then
  // the first statement pays, only if the wait is as seen here, and the
  // second moves the wait, only if the first paid. Two taps at once pay and
  // skip once, and no other change meanwhile lets a wait move unpaid (the
  // code review).
  const [, paid] = await atomically(db, [sameVersion(db, player.row), ...statements]);
  if (paid.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return spent;
}

// Minutes the points buy (`available`: the points, or fewer as the slider
// asks), and how far the wait moves back.
function cost(left, available) {
  const minutes = Math.ceil(left / MINUTE);
  const spent = Math.min(minutes, available);
  return { spent, shift: spent === minutes ? left + SLACK : spent * MINUTE };
}

// The exploration or the work moves into the past; its result still comes
// from the seed saved at its start.
const skipActivity = (db, player, now, available) => skipWork(db, player, now, available, 'activities', player.activity, 'Nie trwa żadna wyprawa.');


// The work of the Awatar Systemu (avatar.js) moves the same way.
const skipAvatar = (db, player, now, available) => skipWork(db, player, now, available, 'avatar_activities', player.avatarActivity, 'Awatar Systemu teraz nie pracuje.');
// And of the second Awatar (1066).
const skipAvatar2 = (db, player, now, available) => skipWork(db, player, now, available, 'avatar2_activities', player.avatar2Activity, 'Drugi Awatar Systemu teraz nie pracuje.');

function skipWork(db, player, now, available, table, activity, none) {
  const { row } = player;
  if (!activity || activity.ends_at <= now) throw nothing(none);
  const { spent, shift } = cost(activity.ends_at - now, available);
  return {
    spent,
    statements: [
      db
        .prepare(
          `UPDATE characters SET time_points = time_points - ?, version = version + 1
           WHERE id = ? AND version = ? AND time_points >= ?
             AND EXISTS (SELECT 1 FROM ${table} WHERE character_id = ? AND started_at = ? AND ends_at = ?)`,
        )
        .bind(spent, row.id, row.version, spent, row.id, activity.started_at, activity.ends_at),
      db
        .prepare(
          `UPDATE ${table} SET started_at = started_at - ?, ends_at = ends_at - ?
           WHERE character_id = ? AND started_at = ? AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)`,
        )
        .bind(shift, shift, row.id, activity.started_at, row.id, row.version + 1),
    ],
  };
}

// HP gets what the skipped minutes of rest would give, at the pace of now
// (with the Ognisko), and the rest goes on from there.
function skipRest(db, player, now, available) {
  const { row } = player;
  if (player.activity) throw new ApiError(409, 'busy', 'Postać jest na wyprawie, nie odpoczywa.');
  const { hp, maxHp, vitality, rest } = currentHp(player, now);
  if (hp >= maxHp) throw nothing('Postać ma pełne HP.');
  const perMinute = regenPerMinute(maxHp, vitality, content(), rest.change?.bonus ?? rest.bonus);
  const minutes = Math.ceil((maxHp - hp) / perMinute);
  const spent = Math.min(minutes, available);
  const hpAfter = spent === minutes ? maxHp : Math.min(maxHp, Math.floor(hp + perMinute * spent));
  return {
    spent,
    statements: [
      db
        .prepare(
          `UPDATE characters SET time_points = time_points - ?, hp = ?, hp_at = ?, version = version + 1
           WHERE id = ? AND version = ? AND time_points >= ? AND NOT EXISTS (SELECT 1 FROM activities WHERE character_id = ?)`,
        )
        .bind(spent, hpAfter, now, row.id, row.version, spent, row.id),
    ],
  };
}

// The upgrade moves into the past, and the waiting builds as much sooner. A
// production building waiting for the end of its upgrade starts producing
// with it, as in skipBuilding (testing.js).
function skipBuild(db, player, now, available) {
  const { row } = player;
  const running = construction(player.buildings, now);
  if (!running) throw nothing('W obozie nic się nie buduje.');
  const { spent, shift } = cost(running.endsAt - now, available);
  return {
    spent,
    statements: [
      db
        .prepare(
          `UPDATE characters SET time_points = time_points - ?, build_queue = ?, version = version + 1
           WHERE id = ? AND version = ? AND time_points >= ?
             AND EXISTS (SELECT 1 FROM buildings WHERE character_id = ? AND building_id = ? AND ends_at = ?)`,
        )
        .bind(spent, JSON.stringify(shiftQueue(buildQueue(row), shift)), row.id, row.version, spent, row.id, running.buildingId, running.endsAt),
      db
        .prepare(
          `UPDATE buildings SET started_at = started_at - ?, ends_at = ends_at - ?,
             collected_at = CASE WHEN collected_at = ends_at THEN collected_at - ? ELSE collected_at END
           WHERE character_id = ? AND building_id = ? AND ends_at = ? AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)`,
        )
        .bind(shift, shift, shift, row.id, running.buildingId, running.endsAt, row.id, row.version + 1),
    ],
  };
}

// An item's wait in the Komora Czasu (#548, chamberSkip in the engine)
// moves its end back, to now when the points pay all its minutes. The
// Osada's record is written whole, only while the character is as read.
function skipChamber(db, player, now, available, id) {
  const { row } = player;
  const stored = JSON.parse(row.settlement ?? '{}');
  const entries = chamberEntries(stored.chamber);
  const entry = entries.find((one) => one.id === id);
  if (!entry) throw new ApiError(404, 'item_not_found', 'Tego przedmiotu nie ma już w Komorze Czasu.');
  if (entry.until <= now) throw nothing('Czas tego przedmiotu już minął.');
  const { spent, until } = chamberSkip(entry, now, available);
  const chamber = entries.map((one) => (one === entry ? { ...one, until } : one));
  return {
    spent,
    statements: [
      db
        .prepare('UPDATE characters SET time_points = time_points - ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND time_points >= ?')
        .bind(spent, JSON.stringify({ ...stored, chamber }), row.id, row.version, spent),
    ],
  };
}
