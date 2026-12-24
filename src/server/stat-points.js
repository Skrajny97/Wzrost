// The points of the statistics given by the player (STATS_BY_HAND,
// features.js; DECISIONS.md, „Rozdawanie punktów od nowa”; the author,
// 22.12.2026): the class gives its two main stats by itself, the character's
// levels give points (the engine's stats.js), and on the day of the change
// everyone gives all of them anew, once: „Każdy zostanie oczywiście
// poproszony przy wejściu o rozdysponowanie statystyk raz jeszcze -
// suwakami lub automatycznie”.
//
// The points given before the change stay where they were, in
// `characters.points`; those given anew stand beside them, in its `anew`:
// { points, more, at }, `more` those the change left missing (pointsMissing
// in the engine). Without the switch nothing reads `anew`. The table has no
// room for another column (migration 0203).
//
// Until a character has its `anew`, it counts with all its points spread by
// the class, wherever others meet it (the Arena, the Gildia, the Brama
// Wypraw), and its player can do nothing else once no exploration is under
// way (pointsFirst: „Nie może być "Później"”, „powinna być blokowana
// rozgrywka całkiem, bo sobie ludzie będą psuć rozgrywkę”). An exploration
// that set out before the change ends as it was counted then (hunt_runs,
// hunts.js: „niech wyprawa ma zapisany stary tryb jakby”). Three kinds of
// characters give nothing anew and get their `anew` by themselves
// (settleStatPoints): one in the simplified mode, whose points go out by the
// class anyway; one still in the introduction; and a low one that has never
// given a point.

import { pointsMissing, questPeriod } from '../engine/index.js';
import { content } from './content.js';
import { statsByHandOn } from './features.js';
import { ApiError } from './http.js';

const DAY = 24 * 3600000;
// Which of the game's suggestions the points were given under: the second,
// of 0.8.68 (none is written with those given before it).
const ADVICE = 2;

// The points as stored, only those of known stats in whole numbers, so
// whatever else a request might once have stored counts for nothing (the
// code review).
const statPoints = (stored) =>
  Object.fromEntries(Object.entries(stored ?? {}).filter(([stat, value]) => Object.hasOwn(content().statsById, stat) && Number.isInteger(value)));

const storedOf = (row) => JSON.parse(row.points ?? '{}') ?? {};
const prefsOf = (row) => JSON.parse(row.prefs ?? '{}');
// The introduction's last card read, or none to read (as the page's
// introOver).
const introOver = (row) => row.tutorial === null || row.tutorial === undefined || JSON.parse(row.tutorial).includes('ending');

// Whether it had given any points before the change.
const spentBefore = (row) => Object.values(statPoints(storedOf(row))).some((value) => value > 0);

// Whether the character's points were given by the rule in force.
export const givenAnew = (row) => !statsByHandOn() || Boolean(storedOf(row).anew);

// The points a character counts with (engineCharacter): { points, more,
// byClass, advised }, `more` null and `byClass` for one that has not given
// them anew yet, whose points the class spreads; `advised`: given since the
// game's suggestion of today is known (`anew.advice`), so whatever they are,
// they are the player's own choice (spreadBefore).
export function pointsOf(row) {
  const stored = storedOf(row);
  if (!statsByHandOn()) return { points: statPoints(stored), more: 0, byClass: false, advised: true };
  if (!stored.anew) return { points: {}, more: null, byClass: true, advised: true };
  return { points: statPoints(stored.anew.points), more: stored.anew.more ?? 0, byClass: false, advised: stored.anew.advice === ADVICE };
}

// `characters.points` with `points` given, the other rule's kept.
export function pointsJson(row, points) {
  const stored = storedOf(row);
  if (!statsByHandOn()) return JSON.stringify({ ...points, ...(stored.anew && { anew: stored.anew }) });
  return JSON.stringify({ ...stored, anew: { ...stored.anew, points, advice: ADVICE } });
}

// The same as the points are given anew, for the character `character` (with
// what the change left missing, kept from now on).
export const anewJson = (row, character, points, now) => JSON.stringify({ ...storedOf(row), anew: { points, more: pointsMissing(character, content()), at: now, advice: ADVICE } });

// A new character has nothing to give anew.
export const newPoints = () => (statsByHandOn() ? JSON.stringify({ anew: { points: {}, advice: ADVICE } }) : '{}');

// What a character has to give anew before anything else, or null: `quiet`,
// nothing (settleStatPoints does it); 'trip', once the exploration under way
// is over; 'loot', once the loot of the one that is over is collected; 'now'.
// `activity`: its row in `activities`, or null; only an exploration waits.
export function anewState(row, activity, now) {
  if (givenAnew(row)) return null;
  const early = row.level <= content().statPoints.quietTo;
  if (prefsOf(row).simple === true || (early && (!spentBefore(row) || !introOver(row)))) return 'quiet';
  if (activity?.kind !== 'hunt') return 'now';
  return activity.ends_at > now ? 'trip' : 'loot';
}

// A character with nothing to give anew passes to the new rule by itself:
// one that had given points with all it has spread by its class (as
// `counted`, engineCharacter, counts it until then), the others' points wait
// as after any level. Written over the points as they were read only.
export async function settleStatPoints(db, player, now, counted) {
  const { row, activity } = player;
  if (givenAnew(row) || anewState(row, activity, now) !== 'quiet') return;
  const character = counted();
  const next = anewJson(row, character, spentBefore(row) ? character.points : {}, now);
  const result = await db.prepare('UPDATE characters SET points = ? WHERE id = ? AND points = ?').bind(next, row.id, row.points).run();
  row.points = result.meta.changes === 1 ? next : await db.prepare('SELECT points FROM characters WHERE id = ?').bind(row.id).first('points');
}

// --- The gate -------------------------------------------------------------

// What stays open to a player whose points wait: reading the character, the
// words of the page, the account and leaving it, another character of the
// account, the report just made, and giving the points. A purchase already
// paid still reaches the character. Everything else of the game waits.
const OPEN = new Set([
  'GET /api/character',
  'POST /api/character/points/anew',
  'POST /api/character/points/preview',
  'GET /api/characters',
  'POST /api/characters/choose',
  'POST /api/character',
  'DELETE /api/character',
  'POST /api/character/name',
  'POST /api/account/name',
  'POST /api/guild/name',
  'POST /api/bug-reports',
  'POST /api/me/language',
  'POST /api/character/simple',
  'POST /api/play',
  'POST /api/tutorial',
  'POST /api/tutorial/settings',
  'GET /api/reports',
  'GET /api/payments',
  'POST /api/payments/play',
  'POST /api/payments/app-store',
  'POST /api/payments/cancel',
  'POST /api/payments/withdraw',
]);
// And while the loot of the exploration that is over waits, what ends it.
const ENDS = new Set(['POST /api/hunts/claim', 'POST /api/hunts/cancel']);

// SQL for the character of the account `user` whose points wait, as JSON, or
// NULL (getSession): only where the change is on.
export const waitingPointsSql = (user) =>
  statsByHandOn()
    ? `(SELECT json_object('level', c.level, 'points', c.points, 'prefs', c.prefs, 'tutorial', c.tutorial, 'kind', a.kind, 'ends_at', a.ends_at)
        FROM characters c LEFT JOIN activities a ON a.character_id = c.id
        WHERE c.user_id = ${user} AND c.role = 'player' AND json_extract(c.points, '$.anew') IS NULL)`
    : 'NULL';

// Refuses any other action of the game until the points are given
// (requirePlayable, with what getSession read).
export function pointsFirst({ request, now }, waiting) {
  if (!waiting) return;
  const row = JSON.parse(waiting);
  const state = anewState(row, row.kind ? row : null, now);
  if (state !== 'now' && state !== 'loot') return;
  const { pathname } = new URL(request.url);
  const action = `${request.method} ${pathname}`;
  if (OPEN.has(action) || pathname.startsWith('/api/reports/')) return;
  if (state === 'loot') {
    if (request.method === 'GET' || ENDS.has(action)) return;
    throw new ApiError(409, 'loot_first', 'Najpierw odbierz łupy z wyprawy, a potem rozdaj punkty na nowo.');
  }
  throw new ApiError(409, 'points_first', 'Najpierw rozdaj punkty na nowo.');
}

// --- The two weeks of free changes of affixes (3338) ----------------------

// The moment the change came: the first request with the switch on writes it
// down (server_settings), and it never moves again. A read that fails leaves
// it for the next request.
const KEY = 'stats_by_hand_at';
let since = null;

export async function statsByHandSince(db, now) {
  if (!statsByHandOn()) return null;
  if (since !== null) return since;
  const read = async () => Number(await db.prepare('SELECT value FROM server_settings WHERE key = ?').bind(KEY).first('value')) || null;
  try {
    since = await read();
    if (since === null) {
      await db.prepare('INSERT INTO server_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING').bind(KEY, String(now)).run();
      since = await read();
    }
  } catch (error) {
    console.error(error);
  }
  return since;
}

// Until when an affix of a stat outside the class is changed free, or null:
// the end of the Polish day two weeks after the change (statsByHandSince, as
// the request began).
export function freeReforgeUntil(now) {
  if (!statsByHandOn() || since === null) return null;
  const until = questPeriod('daily', since + content().statPoints.freeReforgeDays * DAY, content()).endsAt;
  return now < until ? until : null;
}

