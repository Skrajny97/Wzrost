// What each member did for its guild, by weeks (DECISIONS.md, „Gildia: członkowie, karta
// członka i własne rangi”, 4009; a player: „Chciałbym być w stanie kliknąć w członka
// gildii i zobaczyć jak najwięcej rzeczy o jego aktywności”), for the card of a member
// (guild-card.js): its attacks in the Leże Bestii with their damage, the Próby, the
// attacks in the Podbój, the days on which it went out through the Brama Wypraw, its orders
// in the Oblężenia, its helps with builds and work, those with the Opiekun Grodu, and what
// it put in the Skrzynia Gildii and took out of it.
//
// The week going on is counted from the sources (memberDeeds), as the members' Sława is
// (guild-members.js). A week gone is written once, for every guild at once, into
// guild_member_weeks (0376), in the batch that writes its Sława (memberFameFreeze), since
// the sources forget a week as the one after the next begins; until then it is counted
// from them too. Each number of it is set, never added to, so a week written before by the
// migration (0378) would be the same again.
//
// Two of them have no such source and are written as they happen (deedDone): the chest's
// moves, as its log keeps only the guild's last hundred, by name, and the helps with the
// Opiekun, whose row forgets a week at the first help of the next one.
//
// All of it is written wherever the game runs, also while GUILD_PEOPLE is off, so that no
// week is missing on the day it is turned on.

import { GATE_STAGE, questPeriod } from '../engine/index.js';
import { content } from './content.js';

/** The columns of guild_member_weeks counted from the sources, and those written as they happen. */
export const COUNTED = ['den', 'damage', 'trials', 'conquest', 'gate', 'siege', 'help'];
export const AS_DONE = ['keeper', 'chest_put', 'chest_took'];

const weekKey = (now) => questPeriod('weekly', now, content()).key;

/**
 * SQL for what the characters did for their guilds in a week, each a statement of rows
 * (guild_id, character_id, …`columns`) with its binds: of every guild, or of one member of
 * one. A character removed and its id given again counts nothing of the old one's.
 * @param {{ key: string, startsAt: number, endsAt: number }} week
 * @param {{ guildId: number, characterId: number } | null} [of]
 */
export function memberDeeds(week, of = null) {
  const only = (guild, character) => (of === null ? '' : ` AND ${guild} = ? AND ${character} = ?`);
  const one = of === null ? [] : [of.guildId, of.characterId];
  return [
    // The bosses of the Leże, from the moment they stood there (den_at).
    {
      columns: ['den', 'damage'],
      sql: `SELECT e.guild_id, h.character_id, COUNT(*) AS den, SUM(h.damage) AS damage
            FROM guild_expeditions e JOIN guild_expedition_guardians s ON s.expedition_id = e.id AND s.stage > ${GATE_STAGE}
              JOIN guild_expedition_hits h ON h.guardian_id = s.id AND h.created_at >= e.den_at JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at
            WHERE e.week = ?${only('e.guild_id', 'h.character_id')} GROUP BY e.guild_id, h.character_id`,
      binds: [week.key, ...one],
    },
    // The Próby done, as many as count for the guild.
    {
      columns: ['trials'],
      sql: `SELECT t.guild_id, t.character_id, MIN(COUNT(*), ?) AS trials
            FROM guild_trials t JOIN characters c ON c.id = t.character_id AND c.created_at <= COALESCE(t.done_at, t.taken_at)
            WHERE t.week = ? AND t.state = 'done'${only('t.guild_id', 't.character_id')} GROUP BY t.guild_id, t.character_id`,
      binds: [content().guilds.trials.cap, week.key, ...one],
    },
    {
      columns: ['conquest'],
      sql: `SELECT a.guild_id, a.character_id, COUNT(*) AS conquest
            FROM guilds g JOIN conquest_attacks a ON a.guild_id = g.id AND a.at >= ? AND a.at < ? JOIN characters c ON c.id = a.character_id AND c.created_at <= a.at
            WHERE 1 = 1${only('g.id', 'a.character_id')} GROUP BY a.guild_id, a.character_id`,
      binds: [week.startsAt, week.endsAt, ...one],
    },
    // The Brama: a trip a day, and on Sunday the strike at the Serce, which some teams go
    // on instead of a trip and some after one.
    {
      columns: ['gate'],
      sql: `SELECT m.guild_id, s.character_id, COUNT(DISTINCT s.day) AS gate
            FROM guild_maps m JOIN guild_fives f ON f.map_id = m.id AND f.state <> 'waiting'
              JOIN guild_five_members s ON s.five_id = f.id JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at
            WHERE m.week = ?${only('m.guild_id', 's.character_id')} GROUP BY m.guild_id, s.character_id`,
      binds: [week.key, ...one],
    },
    {
      columns: ['siege'],
      sql: `SELECT o.guild_id, o.character_id, COUNT(*) AS siege
            FROM guild_sieges s JOIN guild_siege_orders o ON o.siege_id = s.id JOIN characters c ON c.id = o.character_id AND c.created_at <= o.at
            WHERE s.week = ?${only('o.guild_id', 'o.character_id')} GROUP BY o.guild_id, o.character_id`,
      binds: [week.key, ...one],
    },
    // One member's are found by the helper (guild-members.js, memberFame).
    {
      columns: ['help'],
      sql: `SELECT h.guild_id, h.helper_id AS character_id, COUNT(*) AS help
            FROM guild_helps h${of === null ? '' : ' INDEXED BY guild_helps_helper'} JOIN characters c ON c.id = h.helper_id AND c.created_at <= h.created_at
            WHERE h.week = ?${only('h.guild_id', 'h.helper_id')} GROUP BY h.guild_id, h.helper_id`,
      binds: [week.key, ...one],
    },
  ];
}

/** The statements that write a week gone for every guild, while `unwritten` (SQL with its binds) holds. */
export const deedsWritten = (db, week, { sql: unwritten, binds: more }) =>
  memberDeeds(week).map(({ columns, sql, binds }) =>
    db
      .prepare(
        `INSERT INTO guild_member_weeks (guild_id, character_id, week, ${columns.join(', ')})
         SELECT guild_id, character_id, ?, ${columns.join(', ')} FROM (${sql}) WHERE ${unwritten}
         ON CONFLICT (guild_id, character_id, week) DO UPDATE SET ${columns.map((column) => `${column} = excluded.${column}`).join(', ')}`,
      )
      .bind(week.key, ...binds, ...more),
  );

/** The statement that adds `count` to what a member did this week (`column`: one of AS_DONE), for the batch of the action itself. */
export const deedDone = (db, guildId, characterId, column, count, now) =>
  db
    .prepare(
      `INSERT INTO guild_member_weeks (guild_id, character_id, week, ${column}) VALUES (?, ?, ?, ?)
       ON CONFLICT (guild_id, character_id, week) DO UPDATE SET ${column} = ${column} + excluded.${column}`,
    )
    .bind(guildId, characterId, weekKey(now), count);

// --- The Skrzynia Gildii ---------------------------------------------------
//
// One thing is one put or one take: an item, or any number of pieces of a good. A row of the
// chest keeps in which weeks its pieces were put in, and how many each time (`puts`: [[week,
// pieces], …]), so that what its owner takes back is taken off the very weeks it was counted
// in, and one who takes back only some of the pieces has still put them in. Nothing is known
// of what lay in the chest before (0378).

/** A put as its row keeps it: an item's, or `pieces` of a good. */
export const putNow = (now, pieces = 1) => [weekKey(now), pieces];

/** @param {string | null} text @returns {[string, number][]} */
const putsOf = (text) => JSON.parse(text ?? '[]');

/** `pieces` of a row back with the one who put them in, the latest first: the puts left of it, and the weeks of those undone. */
function takenBack(text, pieces) {
  const puts = putsOf(text);
  const undone = [];
  let left = pieces;
  while (left > 0 && puts.length > 0) {
    const last = puts[puts.length - 1];
    if (last[1] > left) {
      last[1] -= left;
      left = 0;
    } else {
      left -= last[1];
      undone.push(last[0]);
      puts.pop();
    }
  }
  return { puts: JSON.stringify(puts), undone };
}

/**
 * The puts left of a row of `held` pieces once another member took `pieces` of it, the first
 * first. One of which anything was taken is given for good: it leaves the list, and what is
 * left of its pieces counts no more as those that may come back.
 */
function takenAway(text, pieces, held) {
  const puts = putsOf(text);
  // The pieces of no put on the list go before the rest: given in part, or there before
  // anything was counted.
  let left = pieces - Math.max(0, held - puts.reduce((sum, [, count]) => sum + count, 0));
  while (left > 0 && puts.length > 0) left -= puts.shift()[1];
  return JSON.stringify(puts);
}

/**
 * What a member takes out of the chest: `things`, each of them the rows it comes from (`own`:
 * put in by the member itself; `pieces` taken of the `held` there). Gives the `puts` left of
 * each row, thing by thing, and the statements for the batch of the taking: a thing with
 * something of others in it is one taken, and its own puts that come back whole count no
 * more.
 * @param {any} db
 * @param {number} guildId
 * @param {number} characterId
 * @param {{ own: boolean, puts: string | null, pieces: number, held: number }[][]} things
 * @param {number} now
 */
export function takenOut(db, guildId, characterId, things, now) {
  const undone = [];
  const puts = things.map((rows) =>
    rows.map((row) => {
      if (!row.own) return takenAway(row.puts, row.pieces, row.held);
      const back = takenBack(row.puts, row.pieces);
      undone.push(...back.undone);
      return back.puts;
    }),
  );
  const took = things.filter((rows) => rows.some((row) => !row.own)).length;
  const statements = [];
  if (undone.length > 0) {
    statements.push(
      db
        .prepare(
          `UPDATE guild_member_weeks SET chest_put = MAX(0, chest_put - (SELECT COUNT(*) FROM json_each(?) WHERE value = week))
           WHERE guild_id = ? AND character_id = ? AND week IN (SELECT value FROM json_each(?))`,
        )
        .bind(JSON.stringify(undone), guildId, characterId, JSON.stringify(undone)),
    );
  }
  if (took > 0) statements.push(deedDone(db, guildId, characterId, 'chest_took', took, now));
  return { puts, statements };
}
