// The players of the game's other servers in what is in one place for all of
// them, on server 0: "Co nowego?" with its votes and comments, the talks with
// the author, his votes and the reports of errors (DECISIONS.md, „Wybór serwera
// i strona dwóch serwerów” and „Jedno „Co nowego?” na oba serwery”). Such a
// player comes by the door as a guest (door.js): with his account, which is the
// same, and in the name of the character he plays there.
//
// A message of the chat hangs on a character of its own database, so what
// guests write hangs all on one row, of an account nobody can sign in to, and
// says in `guest` whose it is. Their name stands in it as in every message, the
// looks of the bust and the name's frame in insight_guests. The other server
// keeps the same list of its own who have written here, looks at it every minute
// and says what is not as it told last: a new name, also one the game refused,
// new looks, or that the character is gone, and what it wrote goes too.

import { isUnlocked } from '../engine/index.js';
import { content } from './content.js';
import { tell } from './door.js';
import { thisServer } from './features.js';
import { NO_PASSWORD } from './google.js';
import { talksRemoval } from './insight-topics.js';
import { insightOf } from './insight.js';
import { waitingNamesSql } from './refused-names.js';
import { waitingPointsSql } from './stat-points.js';

// No login has a space (accounts.js), so nobody makes or finds this account.
const NOBODY = 'guests of other servers';
// Older than every account, by which the author's counts pass it over.
export const BEFORE_ALL = -1;
// How many a minute tells of at most; the rest wait for the next.
const TOLD_AT_ONCE = 20;

// --- On the guest's own server -------------------------------------------------

// Who asks, for the door: the character the account plays here, whole enough
// for a post and for a report of an error, whether it has the Społeczność by
// this server's levels, whether its „Autorski Wgląd” works here, as its days
// stay where they were bought, what holds of it in the chat here (alsoThere) and
// what it has to do here before anything else (sessions.js, playable). `writes`:
// it is about to write there, and is told of from now on.
export async function guestOf({ DB: db }, { id, writes }, now) {
  const [row, insight] = await Promise.all([
    db
      .prepare(
        `SELECT c.id, c.name, c.level, c.class_level, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics, c.id || ':' || c.created_at AS guest,
           u.chat_rules_at, u.chat_muted_until, ${waitingNamesSql('u.id')} AS renames, ${waitingPointsSql('u.id')} AS points_wait
         FROM users u JOIN characters c ON c.user_id = u.id AND c.role = 'player' WHERE u.id = ?`,
      )
      .bind(id)
      .first(),
    insightOf(db, id, now),
  ]);
  if (!row) return { character: null, insight, renames: [], pointsWait: null };
  const { renames, points_wait: pointsWait, chat_rules_at: rulesAt, chat_muted_until: mutedUntil, guest, ...character } = row;
  if (writes) {
    await db
      .prepare('INSERT OR IGNORE INTO insight_guests (id, user_id, name, appearance, skin, evolution, cosmetics) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(guest, id, row.name, row.appearance, row.skin, row.evolution, row.cosmetics)
      .run();
  }
  return { guest, character, community: isUnlocked('community', row.level, content()), insight, rulesAt, mutedUntil, renames: JSON.parse(renames), pointsWait };
}

// Every minute (index.js): what changed of those who have written in the talks.
// Told first and only then written down, so what server 0 did not hear is told
// again.
export async function tellGuests(env) {
  if (thisServer() === '0' || !env.S0) return;
  const db = env.DB;
  const { results } = await db
    .prepare(
      `SELECT g.id, g.user_id, c.id IS NULL AS gone, c.name, c.appearance, c.skin, c.evolution, c.cosmetics
       FROM insight_guests g LEFT JOIN characters c ON c.id = CAST(g.id AS INTEGER) AND c.id || ':' || c.created_at = g.id
       WHERE c.id IS NULL OR c.name IS NOT g.name OR c.appearance IS NOT g.appearance OR c.skin IS NOT g.skin OR c.evolution IS NOT g.evolution OR c.cosmetics IS NOT g.cosmetics
       LIMIT ?`,
    )
    .bind(TOLD_AT_ONCE)
    .all();
  if (results.length === 0) return;
  await tell(env.S0, 'guests', { guests: results });
  await db.batch(results.map((row) => (row.gone ? db.prepare('DELETE FROM insight_guests WHERE id = ?').bind(row.id) : looksOf(db, row))));
}

const looksOf = (db, { id, name, appearance, skin, evolution, cosmetics }) =>
  db.prepare('UPDATE insight_guests SET name = ?, appearance = ?, skin = ?, evolution = ?, cosmetics = ? WHERE id = ?').bind(name, appearance, skin, evolution, cosmetics, id);

// --- On server 0 -----------------------------------------------------------------

// A guest's account (`row`, of the users here) with what holds of it on its own
// server: the chat's rules are the same, so a yes to them on either is enough,
// and a silence of either holds here.
export const alsoThere = (row, { rulesAt, mutedUntil }) => ({ ...row, chat_rules_at: row.chat_rules_at ?? rulesAt, chat_muted_until: Math.max(row.chat_muted_until ?? 0, mutedUntil ?? 0) });

// Who wrote a message `m`, in SQL: the character `c` of this server, or the
// guest `g`.
export const OF_WRITER = 'LEFT JOIN characters c ON c.id = m.character_id AND m.guest IS NULL LEFT JOIN insight_guests g ON g.id = m.guest';

// The number of a guest's character on its own server, and that server, whose
// characters are numbered from a million of its own (characters.js).
export const characterOfGuest = (guest) => Number.parseInt(guest, 10);
export const serverOfGuest = (guest) => String(Math.trunc(characterOfGuest(guest) / 1000000));

// Before a guest's word is written: its looks, and the row its messages hang
// on, made with the first of them all. Answers with that row's number.
export async function guestWrites(db, { userId, guest, character: { name, class_id: classId, appearance, skin, evolution, cosmetics } }) {
  const done = await db.batch([
    db.prepare('INSERT OR IGNORE INTO users (login, password_hash, created_at) VALUES (?, ?, ?)').bind(NOBODY, NO_PASSWORD, BEFORE_ALL),
    db
      .prepare(
        `INSERT INTO characters (user_id, role, name, class_id, position, hp, hp_at, created_at)
         SELECT id, 'parked', login, ?, 'front', 1, 0, 0 FROM users WHERE login = ? AND NOT EXISTS (SELECT 1 FROM characters WHERE user_id = users.id)`,
      )
      .bind(classId, NOBODY),
    db
      .prepare('INSERT OR REPLACE INTO insight_guests (id, user_id, name, appearance, skin, evolution, cosmetics) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(guest, userId, name, appearance, skin, evolution, cosmetics),
    db.prepare('SELECT c.id FROM characters c JOIN users u ON u.id = c.user_id WHERE u.login = ?').bind(NOBODY),
  ]);
  return done.at(-1).results[0].id;
}

// What another server tells of its characters that wrote here (tellGuests): as
// a character's new name and its deletion do to its messages on its own server
// (refused-names.js, characters.js).
export async function guestsChanged({ DB: db }, { guests }) {
  for (const { gone, ...row } of guests) {
    const whose = 'user_id = ? AND guest = ?';
    const posts = `message_id IN (SELECT id FROM chat_messages WHERE ${whose})`;
    await db.batch(
      gone
        ? [
            ...talksRemoval(db, 'guest', row.id),
            ...[`chat_reports WHERE ${posts}`, `chat_messages WHERE ${whose}`].map((from) => db.prepare(`DELETE FROM ${from}`).bind(row.user_id, row.id)),
            db.prepare('DELETE FROM insight_guests WHERE id = ?').bind(row.id),
          ]
        : [
            db.prepare(`UPDATE chat_messages SET name = ? WHERE ${whose}`).bind(row.name, row.user_id, row.id),
            // Where someone hides it, under the name it had.
            db.prepare('UPDATE chat_blocks SET name = ? WHERE blocked_id = ? AND name = (SELECT name FROM insight_guests WHERE id = ?)').bind(row.name, row.user_id, row.id),
            looksOf(db, row),
          ],
    );
  }
}
