// Who has looked into a Chata (house-visits.js; the author, 28.12.2026: „też jakoś
// powinna ta obecność być odnotowywana (…) jak posiadacz sprawdza Chatę to widzi jak
// przechodzi raz po domu ten właśnie skin i może zobaczyć też w jakimś miejscu
// osobnym kto go odwiedził”; DECISIONS.md, „Kto zajrzał do Chaty”).
//
// Anybody's look into somebody else's house is noted with the answer that shows it,
// once a Polish day for a character and a house, and of a house the last
// `visitors.kept` characters stay, each once with the last time it came. The host
// hears of them with his own house, each in the look it wears now: those he has not
// seen yet (`houses.visited_at`: since when there are some) walk through it, and from
// then on they are only on the list. Nobody he hides in the chat is ever told of.

import { classNameOf } from '../engine/index.js';
import { content } from './content.js';
import { lookOf } from './guild-map.js';
import { houseBegun, houseBuilt, houseStands } from './house.js';
import { OWN_CHARACTERS } from './roles.js';
import { OF_SESSION } from './sessions.js';

const kept = () => content().house.visitors.kept;

// When the character of the session ?1 last came to the house of `c`, in SQL, for the
// question that asks for the house.
export const CAME = `(SELECT came_at FROM house_visitors WHERE house_id = c.id AND character_id = ${OF_SESSION.id})`;

// The visit of the character `me` of the account to the house `found` (askedOf in
// house-visits.js), unless it has been there since the day began. The house is shown
// whether this is written or not.
export async function noteVisit(db, found, account, startsAt, now) {
  const { id, me, user_id: host, came, house, version } = found;
  if (!me || host === account || came >= startsAt) return;
  try {
    await db.batch([
      ...(version === null ? [houseBegun(db, id, house, found)] : []),
      db.prepare('INSERT INTO house_visitors (house_id, character_id, came_at) VALUES (?, ?, ?) ON CONFLICT (house_id, character_id) DO UPDATE SET came_at = excluded.came_at').bind(id, me, now),
      db.prepare('DELETE FROM house_visitors WHERE house_id = ?1 AND came_at < (SELECT came_at FROM house_visitors WHERE house_id = ?1 ORDER BY came_at DESC LIMIT 1 OFFSET ?2)').bind(id, kept() - 1),
      db.prepare('UPDATE houses SET visited_at = COALESCE(visited_at, ?) WHERE character_id = ? AND NOT EXISTS (SELECT 1 FROM chat_blocks WHERE user_id = ? AND blocked_id = ?)').bind(now, id, host, account),
    ]);
  } catch (error) {
    console.error('A visit to a house was not noted:', error);
  }
}

// Who has come to the house of the session's character, the last first.
export const visitorsAsked = (db, id) =>
  db
    .prepare(
      `SELECT v.came_at, c.name, c.level, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics, ${houseBuilt('c.id')} AS house
       FROM house_visitors v JOIN characters c ON c.id = v.character_id
       WHERE v.house_id = ${OF_SESSION.id} AND c.${OWN_CHARACTERS} AND c.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ${OF_SESSION.account})
       ORDER BY v.came_at DESC LIMIT ${kept()}`,
    )
    .bind(id);

// The same for the page: each with its look, when it came, whether it has a Chata to
// look into, and `fresh` while the host has not seen it (`since`: houses.visited_at).
export const visitorsView = (rows, since, now) =>
  rows.map((row) => ({
    name: row.name,
    level: row.level,
    className: classNameOf({ classId: row.class_id, evolution: row.evolution, appearance: row.appearance }, content()),
    look: lookOf(row),
    at: row.came_at,
    house: houseStands(row.house, now),
    ...(since !== null && row.came_at >= since && { fresh: true }),
  }));

// They have been seen: the write for the host's look at his house.
export const visitorsSeen = (db, id) => db.prepare('UPDATE houses SET visited_at = NULL WHERE character_id = ?').bind(id);
