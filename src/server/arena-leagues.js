// The leagues of the Arena's three week tables: the duels' (pvp-arena.js),
// the teams' (team-arena.js) and the cards' (card-arena.js), by one rule
// (src/engine/arena-leagues.js; data/settlement.json, arena.leagues).
//
// A week's leagues are cut at its first request from the characters that
// fought in the week before, at their levels now, and kept as their lowest
// levels (arena_leagues, migrations/0293_arena_leagues.sql), so the whole
// week a player knows its league and the levels in it, also before its
// first fight. A character is on the week's table with the level it had at
// the fight that put it there (week_level): neither other players coming
// nor its own next level moves it to another league. Only when enough
// characters come to one league is that league cut into narrower ones
// (leagueTable), and it stays so. On Monday the week closes by the same
// leagues: each character's league and place are frozen for its reward.
//
// From Monday 4.01.2027 (DECISIONS.md, „Arena i ligi według ewolucji”;
// migrations/0385_arena_class_leagues.sql) the duels' and the teams' leagues hold
// fifty class levels each, 1–49, 50–99 and so on, and the week counts the class
// level as it does the level (week_class). A league stands in a week only if
// leagues.minPeople characters with the Arena have its class levels as the week
// is cut: the others fight and keep their rating without a table, a place or a
// reward, so nothing of them is frozen, and the page tells when their league
// starts (leagueWaits). The week under way when this came was cut by the
// characters' levels: it goes on and closes so, as its leagues tell which they
// are.

import { arenaWeek, classLeagues, classRange, cutFurther, cutLeagues, leagueLevels, leagueOf, leaguePlaces, leagueShare, leagueSpan, leagueWaits } from '../engine/index.js';
import { content } from './content.js';
import { unlockedBinds, unlockedSql } from './kept.js';
import { OWN_CHARACTERS } from './roles.js';

const HOUR = 60 * 60 * 1000;

// True once an hour, for each copy of the server: when an Arena's fights older
// than its keepDays go (catchUp). Until 24.12.2026 every look at the Arena
// swept all three, writing to the database each time.
export function hourly() {
  let last = -Infinity;
  return (now) => {
    if (Math.abs(now - last) < HOUR) return false;
    last = now;
    return true;
  };
}

// Where each Arena keeps its characters' ratings and its frozen weeks, and
// whether its leagues go by the class levels.
const TABLES = {
  duels: { ratings: 'arena_ratings', weeks: 'arena_weeks', byClass: true },
  teams: { ratings: 'team_arena_ratings', weeks: 'team_arena_weeks', byClass: true },
  cards: { ratings: 'card_arena_ratings', weeks: 'card_arena_weeks', byClass: false },
};

// SQL: the level and the class level the week counts for a character `c` on its
// table (`r`): those of its first fight of the week. The cards keep the level
// alone.
const WEEK_LEVEL = 'COALESCE(r.week_level, c.level)';
const weekClass = (arena) => (TABLES[arena].byClass ? 'COALESCE(r.week_class, c.class_level)' : 'c.class_level');
// How many characters with the Arena there are at each class level, those
// played and those set aside (roles.js), whether they fight or not; and its
// answer, by the class level.
const peopleStatement = (db) =>
  db.prepare(`SELECT c.class_level AS classLevel, COUNT(*) AS people FROM characters c WHERE c.${OWN_CHARACTERS} AND ${unlockedSql('c')} GROUP BY c.class_level`).bind(...unlockedBinds('arena'));
const peopleAt = ({ results }) => new Map(results.map((one) => [one.classLevel, one.people]));

const keepLeagues = (db, arena, week, floors) => db.prepare('INSERT OR IGNORE INTO arena_leagues (arena, week, floors) VALUES (?, ?, ?)').bind(arena, week, JSON.stringify(floors));

// The statements that close an Arena's weeks gone by, once for everyone, for
// the batch each of its requests catches up with (catchUp): each character
// that fought in them frozen with its league, place and rating, all in one
// JSON value bound (D1 binds 100 values a statement at most), those of a
// character gone meanwhile, and of one that had no league, left out; and
// this week's leagues (newLeagues). A week gone by without its leagues kept is
// from before them, so its table is cut here by the levels alone. None when
// nothing waits.
export async function closingStatements(db, arena, now) {
  const { ratings, weeks } = TABLES[arena];
  const week = arenaWeek(now, content());
  const [{ results: closing }, { results: kept }] = await db.batch([
    db
      .prepare(
        `SELECT r.character_id AS id, r.week, r.rating, ${WEEK_LEVEL} AS level, ${weekClass(arena)} AS classLevel FROM ${ratings} r JOIN characters c ON c.id = r.character_id
         WHERE r.week IS NOT NULL AND r.week < ? AND NOT EXISTS (SELECT 1 FROM ${weeks} w WHERE w.week = r.week)`,
      )
      .bind(week.key),
    db.prepare(`SELECT week, floors FROM arena_leagues WHERE arena = ? AND (week = ? OR week IN (SELECT DISTINCT week FROM ${ratings} WHERE week < ?))`).bind(arena, week.key, week.key),
  ]);
  const floorsOf = new Map(kept.map((one) => [one.week, JSON.parse(one.floors)]));
  const statements = [];
  const frozen = [];
  for (const key of new Set(closing.map((one) => one.week))) {
    const rows = closing.filter((one) => one.week === key);
    if (!floorsOf.has(key)) {
      floorsOf.set(key, cutLeagues(rows.map((one) => one.level), content()));
      statements.push(keepLeagues(db, arena, key, floorsOf.get(key)));
    }
    const places = leaguePlaces(rows, floorsOf.get(key));
    frozen.push(...rows.filter((one) => places.has(one.id)).map((one) => [one.id, key, places.get(one.id).league, places.get(one.id).place, one.rating]));
  }
  if (frozen.length > 0) {
    const at = (index) => `json_extract(s.value, '$[${index}]')`;
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO ${weeks} (character_id, week, league, place, rating)
           SELECT ${[0, 1, 2, 3, 4].map(at).join(', ')} FROM json_each(?) AS s WHERE EXISTS (SELECT 1 FROM characters c WHERE c.id = ${at(0)})`,
        )
        .bind(JSON.stringify(frozen)),
    );
  }
  if (!floorsOf.has(week.key)) statements.push(keepLeagues(db, arena, week.key, await newLeagues(db, arena, week)));
  return statements;
}

// The leagues of a new week: those of the class levels enough characters are at
// (classLeagues), or in the cards cut from the characters on the table of the
// week before (and of this one, in the week the leagues came), at the levels
// they are at now.
async function newLeagues(db, arena, week) {
  const { ratings, byClass } = TABLES[arena];
  if (byClass) return classLeagues(peopleAt(await peopleStatement(db).all()), content());
  const { results } = await db
    .prepare(`SELECT CASE WHEN r.week = ? THEN ${WEEK_LEVEL} ELSE c.level END AS level FROM ${ratings} r JOIN characters c ON c.id = r.character_id WHERE r.week >= ?`)
    .bind(week.key, arenaWeek(week.startsAt - 1, content()).key)
    .all();
  return cutLeagues(results.map((one) => one.level), content());
}

// SQL for the update that puts the character `row` on a week's table in one
// Arena, and what it binds: the level that week counts for it, and the class
// level where its leagues go by it, both kept from its first fight of the week.
const keptFromFirst = (column) => `${column} = CASE WHEN week = ? THEN COALESCE(${column}, ?) ELSE ? END`;
export const weekSet = (arena) => [keptFromFirst('week_level'), ...(TABLES[arena].byClass ? [keptFromFirst('week_class')] : [])].join(', ');
export const weekBinds = (arena, week, row) => [week, row.level, row.level, ...(TABLES[arena].byClass ? [week, row.class_level, row.class_level] : [])];

// The week's leagues as they are kept, before its first look the one of everyone.
const leaguesKept = (db, arena, week) => db.prepare('SELECT floors FROM arena_leagues WHERE arena = ? AND week = ?').bind(arena, week.key);
const floorsIn = (kept) => (kept ? JSON.parse(kept.floors) : [1]);
// The league of the character `row` with its `record` in this `week`, by what its
// first fight of the week put it on the table with, or as it is now.
const countedOf = (row, record, week) => {
  const own = record?.week === week.key ? record : {};
  return [own.week_level ?? row.level, own.week_class ?? row.class_level];
};

// How far from the character `row` another one stands as its rival in this
// `week` of an Arena (the author, 1.01.2027, with a player's message: „Jak
// jestem w lidze np. VII to powinienem walczyć tylko z przeciwnikami z tej samej
// ligi”): SQL over the character `c` and its row `r` of the ratings, 0 for one of
// the same league, and what it binds. Among them one that has gone past the
// fifty class levels of `row` in the week, or is not there yet, is 1 away, as it
// may be an evolution ahead; outside the league 2 and 3. Where `row` has no
// league, those of its fifty class levels are the nearest. In the cards, where
// the class level changes nothing, the league alone counts.
export async function standingOf(db, arena, week, row, record) {
  const { byClass } = TABLES[arena];
  const [level, classLevel] = countedOf(row, record, week);
  const league = leagueSpan(level, floorsIn(await leaguesKept(db, arena, week).first()), classLevel);
  const parts = [];
  const binds = [];
  if (league) {
    const [kept, now] = league.byClass ? ['r.week_class', 'c.class_level'] : ['r.week_level', 'c.level'];
    parts.push(`2 * (CASE WHEN r.week = ? THEN COALESCE(${kept}, ${now}) ELSE ${now} END NOT BETWEEN ? AND ?)`);
    binds.push(week.key, league.from, league.to ?? 1e6);
  }
  if (byClass) {
    parts.push('(c.class_level NOT BETWEEN ? AND ?)');
    binds.push(...classRange(row.class_level, content()));
  }
  return { sql: parts.join(' + ') || '0', binds };
}

// What a look at an Arena reads of this week's table, for its batch: every
// character on it, and the week's leagues.
export const leagueReads = (db, arena, week) => [
  db
    .prepare(
      `SELECT r.character_id AS id, r.rating, ${WEEK_LEVEL} AS week_level, ${weekClass(arena)} AS week_class, c.name, c.class_id, c.level
       FROM ${TABLES[arena].ratings} r JOIN characters c ON c.id = r.character_id WHERE r.week = ?`,
    )
    .bind(week.key),
  leaguesKept(db, arena, week),
];

// This week's table as the page of an Arena shows it (`reads`: the results
// of leagueReads), for the character `row` with its `record` there: the
// league it plays in, or before its first fight of the week the one its
// levels would play in, with its levels and the first `size` places of it; its
// own `league` and `place` (null before that fight), and the `share` of the
// Punkty Systemu that league's places bring (leagueShare). A league of the
// characters' levels enough of them came to is cut here, and kept so. Of one
// whose class levels have no league this week everything is null, and the table
// `waits`, the words in its place.
export async function leagueTable(db, arena, week, { row, record, size }, [{ results: all }, { results: kept }]) {
  const before = floorsIn(kept[0]);
  const counted = all.map((one) => ({ id: one.id, level: one.week_level, classLevel: one.week_class, rating: one.rating }));
  const floors = cutFurther(counted, content(), before);
  if (floors.length > before.length) {
    await db.prepare('UPDATE arena_leagues SET floors = ? WHERE arena = ? AND week = ? AND floors = ?').bind(JSON.stringify(floors), arena, week.key, JSON.stringify(before)).run();
  }
  const places = leaguePlaces(counted, floors);
  const [level, classLevel] = countedOf(row, record, week);
  const league = leagueOf(level, floors, classLevel);
  if (league === null) {
    const [from, to] = classRange(row.class_level, content());
    const people = [...peopleAt(await peopleStatement(db).all())].reduce((sum, [at, count]) => sum + (at >= from && at <= to ? count : 0), 0) || 1;
    const waits = leagueWaits({ classLevel: row.class_level, people, appearance: row.appearance }, content());
    return { place: null, league: null, share: null, table: { endsAt: week.endsAt, league: null, waits, rows: [], own: null } };
  }
  const mine = record.week === week.key ? (places.get(row.id) ?? null) : null;
  const rows = all
    .filter((one) => places.get(one.id)?.league === league)
    .map((one) => ({ place: places.get(one.id).place, id: one.id, name: one.name, classId: one.class_id, level: one.level, rating: one.rating, own: one.id === row.id }))
    .sort((a, b) => a.place - b.place);
  return {
    place: mine?.place ?? null,
    league: mine?.league ?? null,
    share: leagueShare(league, floors.length, content()),
    table: {
      endsAt: week.endsAt,
      league: leagueLevels(league, floors, content()),
      rows: rows.slice(0, size),
      own: mine && { place: mine.place, rating: record.rating },
    },
  };
}

// The rewards of an Arena's frozen weeks a character has not claimed yet,
// the oldest first, or of one `week` only: its place, its league (null in a
// week of one table, before the leagues) and the week's leagues.
export const dueStatement = (db, arena, characterId, week = null) =>
  db
    .prepare(
      `SELECT w.week, w.place, w.league, l.floors FROM ${TABLES[arena].weeks} w LEFT JOIN arena_leagues l ON l.arena = ? AND l.week = w.week
       WHERE w.character_id = ? AND w.claimed_at IS NULL AND (? IS NULL OR w.week = ?) ORDER BY w.week`,
    )
    .bind(arena, characterId, week, week);

// The share of the Punkty Systemu a frozen week's league brings: the whole
// in a week of one table; without the week's leagues kept, a duels' week
// frozen from 0.7.32 to 0.8.64, in one of its four (1707 B).
export const frozenShare = ({ league, floors }) => (league ? leagueShare(league, floors ? JSON.parse(floors).length : null, content()) : 1);

// Whether a frozen week's leagues went by the class levels: kept as [from, to],
// those by the character's level as their lowest levels alone. They reward
// more places (arenaReward).
export const frozenByClass = ({ floors }) => floors != null && Array.isArray(JSON.parse(floors)[0]);

// The words the Arenas share: a league's name and line, and that it has not
// started yet; the gold of a win (arena-rewards.js); and how the leagues of the
// week shown work, by the `league` of its table: those of the characters'
// levels, the cards' and a week's from before 4.01.2027, in the cards' words.
const SHARED = ['leagueName', 'league', 'classLeague', 'noLeague', 'winGold', 'gained', 'goldRule'];
export const leagueWords = (league) => {
  const { texts, cards } = content().settlement.arena;
  const { leagueRules } = league && !league.byClass ? cards.texts : texts;
  return { ...Object.fromEntries(SHARED.map((key) => [key, texts[key]])), leagueRules };
};
