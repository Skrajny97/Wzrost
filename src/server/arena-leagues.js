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

import { arenaWeek, cutLeagues, leagueLevels, leagueOf, leaguePlaces, leagueShare } from '../engine/index.js';
import { content } from './content.js';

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

// Where each Arena keeps its characters' ratings and its frozen weeks.
const TABLES = {
  duels: { ratings: 'arena_ratings', weeks: 'arena_weeks' },
  teams: { ratings: 'team_arena_ratings', weeks: 'team_arena_weeks' },
  cards: { ratings: 'card_arena_ratings', weeks: 'card_arena_weeks' },
};

// SQL: the level the week counts for a character `c` on its table (`r`).
const WEEK_LEVEL = 'COALESCE(r.week_level, c.level)';

const keepLeagues = (db, arena, week, floors) => db.prepare('INSERT OR IGNORE INTO arena_leagues (arena, week, floors) VALUES (?, ?, ?)').bind(arena, week, JSON.stringify(floors));

// The statements that close an Arena's weeks gone by, once for everyone, for
// the batch each of its requests catches up with (catchUp): each character
// that fought in them frozen with its league, place and rating, all in one
// JSON value bound (D1 binds 100 values a statement at most), those of a
// character gone meanwhile left out; and this week's leagues, cut from the
// characters on the table of the week before (and of this one, in the week
// the leagues came). None when nothing waits.
export async function closingStatements(db, arena, now) {
  const { ratings, weeks } = TABLES[arena];
  const week = arenaWeek(now, content());
  const [{ results: closing }, { results: kept }] = await db.batch([
    db
      .prepare(
        `SELECT r.character_id AS id, r.week, r.rating, ${WEEK_LEVEL} AS level FROM ${ratings} r JOIN characters c ON c.id = r.character_id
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
    frozen.push(...rows.map((one) => [one.id, key, places.get(one.id).league, places.get(one.id).place, one.rating]));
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
  if (!floorsOf.has(week.key)) {
    const { results } = await db
      .prepare(`SELECT CASE WHEN r.week = ? THEN ${WEEK_LEVEL} ELSE c.level END AS level FROM ${ratings} r JOIN characters c ON c.id = r.character_id WHERE r.week >= ?`)
      .bind(week.key, arenaWeek(week.startsAt - 1, content()).key)
      .all();
    statements.push(keepLeagues(db, arena, week.key, cutLeagues(results.map((one) => one.level), content())));
  }
  return statements;
}

// SQL for the update that puts a character on a week's table, and what it
// binds: the level that week counts for it, kept from its first fight of
// the week.
export const WEEK_LEVEL_SET = 'week_level = CASE WHEN week = ? THEN COALESCE(week_level, ?) ELSE ? END';
export const weekLevelBinds = (week, level) => [week, level, level];

// What a look at an Arena reads of this week's table, for its batch: every
// character on it, and the week's leagues.
export const leagueReads = (db, arena, week) => [
  db
    .prepare(
      `SELECT r.character_id AS id, r.rating, ${WEEK_LEVEL} AS week_level, c.name, c.class_id, c.level FROM ${TABLES[arena].ratings} r JOIN characters c ON c.id = r.character_id
       WHERE r.week = ?`,
    )
    .bind(week.key),
  db.prepare('SELECT floors FROM arena_leagues WHERE arena = ? AND week = ?').bind(arena, week.key),
];

// This week's table as the page of an Arena shows it (`reads`: the results
// of leagueReads), for the character `row` with its `record` there: the
// league it plays in, or before its first fight of the week the one its
// level would play in, with its levels and the first `size` places of it;
// its own `league` and `place` (null before that fight), and the `share` of
// the Punkty Systemu that league's places bring (leagueShare). A league
// enough characters came to is cut here, and kept so.
export async function leagueTable(db, arena, week, { row, record, size }, [{ results: all }, { results: kept }]) {
  const before = kept[0] ? JSON.parse(kept[0].floors) : [1];
  const counted = all.map((one) => ({ id: one.id, level: one.week_level, rating: one.rating }));
  const floors = cutLeagues(
    counted.map((one) => one.level),
    content(),
    before,
  );
  if (floors.length > before.length) {
    await db.prepare('UPDATE arena_leagues SET floors = ? WHERE arena = ? AND week = ? AND floors = ?').bind(JSON.stringify(floors), arena, week.key, JSON.stringify(before)).run();
  }
  const places = leaguePlaces(counted, floors);
  const mine = record.week === week.key ? (places.get(row.id) ?? null) : null;
  const league = mine?.league ?? leagueOf(row.level, floors);
  const rows = all
    .filter((one) => places.get(one.id).league === league)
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

// The words the three Arenas share: a league's name and line, how the
// leagues work, and the gold of a win (arena-rewards.js).
export const leagueWords = () => {
  const { leagueName, league, leagueRules, winGold, gained, goldRule } = content().settlement.arena.texts;
  return { leagueName, league, leagueRules, winGold, gained, goldRule };
};
