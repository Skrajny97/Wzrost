// Pojedynki towarzyskie in the Znajomi (1586; a player's idea the author
// took, 8.12.2026: a duel with a friend just for fun, which both sides
// accept). A character challenges a friend; the friend accepts or declines
// within `hours` (data/community.json, friends.duels). Accepted, the duel
// is fought at once by the Arena's rules (arenaDuel: the same tempo, the
// same judge), with both characters as they are saved then, wherever they
// are, as at the Arena. Nothing is at stake: no rating, no reward, no
// achievement, nothing of either character changes. Both see the result
// and can watch the fight while it is kept (`keepDays`): the one who
// accepted at once, the challenger at its next look at the Znajomi, where
// it is marked new. Only where FRIEND_DUELS and the Arena are on
// (features.js), from the Arena's level, for both characters.
// Table: migrations/0196_friend_duels.sql.

import { arenaDuel, arenaRules, defenderFight } from '../engine/index.js';
import { requireChatter } from './chat.js';
import { loadCharacter } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { friendDuelsOn } from './features.js';
import { tagAndCrest, tagAndCrestSql } from './tag-and-crest.js';
import { nameColorOf } from './cosmetics.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { rowUnlocked } from './kept.js';
import { fighterOf } from './pvp-arena.js';
import { OWN_CHARACTERS } from './roles.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const rules = () => content().community.friends.duels;
const texts = () => rules().texts;
const unlockLevel = () => content().unlocksById.arena.level;
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
// The challenges still waiting: made within `hours`.
const openSince = (now) => now - rules().hours * HOUR;
// A result from the other side.
const TURNED = { win: 'loss', loss: 'win', draw: 'draw' };

export const duelsOn = () => friendDuelsOn() && Boolean(arenaRules(content())) && Boolean(content().community.friends.duels);

function requireDuels(character) {
  if (!duelsOn()) throw new ApiError(404, 'not_found', 'Pojedynków towarzyskich jeszcze nie ma.');
  if (!rowUnlocked('arena', character)) throw new ApiError(403, 'locked', t(texts().locked, { level: unlockLevel() }));
}

// SQL: whether the characters `a` and `b` (columns or `?`) are friends.
const FRIENDS = (a, b) => `EXISTS (SELECT 1 FROM friends f WHERE f.accepted_at IS NOT NULL AND ((f.character_id = ${a} AND f.friend_id = ${b}) OR (f.character_id = ${b} AND f.friend_id = ${a})))`;

// The other character of a duel in a row of the Znajomi, as community.js
// shows a friend.
const other = (row) => ({
  characterId: row.other,
  name: row.name,
  ...tagAndCrest(row.tag_and_crest),
  nameColor: nameColorOf(row.cosmetics),
  classId: row.class_id,
  level: row.level,
});

// The duels of the Znajomi for a character: the challenges waiting for it
// (from friends only, the newest first), its own waiting for an answer
// (the newest first), and its last duels fought (`shown`, the newest
// first), each with its result from its side and `fresh` while it was the
// challenger and has not seen it. Those it now sees are marked seen, so
// they show new once, as the Arena's defences do.
export async function duelsOf(db, id, now) {
  const since = now - rules().keepDays * DAY;
  const waiting = (mine, theirs) =>
    db
      .prepare(
        `SELECT d.id, d.created_at, o.id AS other, o.name, o.class_id, o.level, o.cosmetics, ${tagAndCrestSql('o.id')} AS tag_and_crest
         FROM friend_duels d JOIN characters o ON o.id = d.${theirs}
         WHERE d.${mine} = ? AND d.fought_at IS NULL AND d.created_at > ? AND o.${OWN_CHARACTERS} AND ${FRIENDS('d.challenger_id', 'd.rival_id')}
         ORDER BY d.created_at DESC`,
      )
      .bind(id, openSince(now));
  const [incoming, outgoing, recent] = await db.batch([
    waiting('rival_id', 'challenger_id'),
    waiting('challenger_id', 'rival_id'),
    db
      .prepare(
        `SELECT d.id, d.fought_at, d.result, d.seen, d.challenger_id, o.id AS other, o.name, o.class_id, o.level, o.cosmetics, ${tagAndCrestSql('o.id')} AS tag_and_crest
         FROM friend_duels d JOIN characters o ON o.id = CASE WHEN d.challenger_id = ? THEN d.rival_id ELSE d.challenger_id END
         WHERE (d.challenger_id = ? OR d.rival_id = ?) AND d.fought_at IS NOT NULL AND d.fought_at > ?
         ORDER BY d.fought_at DESC, d.id DESC LIMIT ?`,
      )
      .bind(id, id, id, since, rules().shown),
  ]);
  const unseen = recent.results.filter((row) => row.challenger_id === id && !row.seen).map((row) => row.id);
  if (unseen.length > 0) await db.prepare(`UPDATE friend_duels SET seen = 1 WHERE id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(unseen)).run();
  const open = (row) => ({ id: row.id, ...other(row), at: row.created_at, until: row.created_at + rules().hours * HOUR });
  return {
    hours: rules().hours,
    keepDays: rules().keepDays,
    incoming: incoming.results.map(open),
    outgoing: outgoing.results.map(open),
    recent: recent.results.map((row) => ({
      id: row.id,
      ...other(row),
      at: row.fought_at,
      result: row.challenger_id === id ? row.result : TURNED[row.result],
      fresh: unseen.includes(row.id),
    })),
  };
}

// The question how many duels wait for the character's eye, for the light on
// the Społeczność tab (friendsWaiting): the challenges to answer and the
// results of its challenges it has not seen; null where the duels are off.
export const duelNews = (db, id, now) =>
  duelsOn()
    ? db
        .prepare(
          `SELECT (SELECT COUNT(*) FROM friend_duels d WHERE d.rival_id = ? AND d.fought_at IS NULL AND d.created_at > ? AND ${FRIENDS('d.challenger_id', 'd.rival_id')})
                  + (SELECT COUNT(*) FROM friend_duels WHERE challenger_id = ? AND fought_at IS NOT NULL AND seen = 0 AND fought_at > ?) AS count`,
        )
        .bind(id, openSince(now), id, now - rules().keepDays * DAY)
    : null;

// The duels gone: the challenges no longer waiting and the duels no longer
// kept, cleared with each new challenge and each duel fought.
const clearOld = (db, now) =>
  db.prepare('DELETE FROM friend_duels WHERE (fought_at IS NULL AND created_at <= ?) OR (fought_at IS NOT NULL AND fought_at <= ?)').bind(openSince(now), now - rules().keepDays * DAY);

// POST /api/friends/duel { id }: a challenge to the friend whose character
// has that id. Refused while one between the two waits, either way, and
// for a friend below the Arena's level. Gives the duels anew and the words
// of it.
export async function challengeFriend(context) {
  const { character, db } = await requireChatter(context);
  requireDuels(character);
  const now = context.now;
  const body = await readJson(context.request);
  const friendId = Number(body.id);
  const friend = Number.isInteger(friendId)
    ? await db
        .prepare(`SELECT c.id, c.name, c.level, c.prefs FROM characters c WHERE c.id = ? AND c.${OWN_CHARACTERS} AND ${FRIENDS('?', 'c.id')}`)
        .bind(friendId, character.id, character.id)
        .first()
    : null;
  if (!friend) throw new ApiError(404, 'not_friend', texts().notFriend);
  if (!rowUnlocked('arena', friend)) throw new ApiError(409, 'friend_locked', t(texts().friendLocked, { name: friend.name, level: unlockLevel() }));
  // One challenge between two friends at a time, written only while none
  // waits, so two taps make one.
  const made = await db
    .prepare(
      `INSERT INTO friend_duels (challenger_id, rival_id, created_at)
       SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM friend_duels WHERE fought_at IS NULL AND created_at > ?
         AND ((challenger_id = ? AND rival_id = ?) OR (challenger_id = ? AND rival_id = ?)))`,
    )
    .bind(character.id, friend.id, now, openSince(now), character.id, friend.id, friend.id, character.id)
    .run();
  if (made.meta.changes !== 1) {
    const theirs = await db
      .prepare('SELECT 1 FROM friend_duels WHERE challenger_id = ? AND rival_id = ? AND fought_at IS NULL AND created_at > ?')
      .bind(friend.id, character.id, openSince(now))
      .first();
    throw new ApiError(409, 'waiting', t(theirs ? texts().theyChallenged : texts().waiting, { name: friend.name }));
  }
  await clearOld(db, now).run();
  return json({ duels: await duelsOf(db, character.id, now), text: t(texts().challenged, { name: friend.name, hours: rules().hours }) });
}

// The challenge waiting for the character with that id, with its
// challenger's name, or an error saying it waits no more.
async function waitingFor(db, id, duelId, now) {
  const row = Number.isInteger(duelId)
    ? await db
        .prepare(
          `SELECT d.id, d.challenger_id, o.name FROM friend_duels d JOIN characters o ON o.id = d.challenger_id
           WHERE d.id = ? AND d.rival_id = ? AND d.fought_at IS NULL AND d.created_at > ? AND o.${OWN_CHARACTERS} AND ${FRIENDS('d.challenger_id', 'd.rival_id')}`,
        )
        .bind(duelId, id, openSince(now))
        .first()
    : null;
  if (!row) throw new ApiError(404, 'gone', texts().gone);
  return row;
}

// POST /api/friends/duel/accept { id }: the challenge with that id
// accepted, and the duel fought at once: the challenger attacks, as at the
// Arena, and the one who accepted defends. Saved only while the challenge
// still waits, so two taps fight once. Gives the duel from the side of the
// one who accepted, with its log to watch, and the duels anew.
export async function acceptDuel(context) {
  const { character, db } = await requireChatter(context);
  requireDuels(character);
  const now = context.now;
  const body = await readJson(context.request);
  const challenge = await waitingFor(db, character.id, Number(body.id), now);
  const [challenger, rival] = await Promise.all([loadCharacter(db, challenge.challenger_id), loadCharacter(db, character.id)]);
  if (!challenger || !rival) throw new ApiError(404, 'gone', texts().gone);
  const seed = newSeed();
  const duel = arenaDuel({ attacker: fighterOf(challenger), defender: fighterOf(rival), seed }, content());
  const saved = await db
    .prepare('UPDATE friend_duels SET fought_at = ?, result = ?, seed = ?, fight = ? WHERE id = ? AND fought_at IS NULL')
    .bind(now, duel.result, seed, JSON.stringify(duel.fight), challenge.id)
    .run();
  if (saved.meta.changes !== 1) throw new ApiError(409, 'gone', texts().gone);
  await clearOld(db, now).run();
  return json({
    duel: { id: challenge.id, name: challenge.name, result: TURNED[duel.result], at: now, fight: defenderFight(duel.fight) },
    duels: await duelsOf(db, character.id, now),
  });
}

// POST /api/friends/duel/decline { id }: the challenge with that id
// declined, or taken back by its challenger. Gives the duels anew.
export async function declineDuel(context) {
  const { character, db } = await requireChatter(context);
  requireDuels(character);
  const now = context.now;
  const body = await readJson(context.request);
  const duelId = Number(body.id);
  const row = Number.isInteger(duelId)
    ? await db
        .prepare(
          `SELECT d.id, d.challenger_id, o.name FROM friend_duels d JOIN characters o ON o.id = CASE WHEN d.challenger_id = ? THEN d.rival_id ELSE d.challenger_id END
           WHERE d.id = ? AND ? IN (d.challenger_id, d.rival_id) AND d.fought_at IS NULL`,
        )
        .bind(character.id, duelId, character.id)
        .first()
    : null;
  if (!row) throw new ApiError(404, 'gone', texts().gone);
  await db.prepare('DELETE FROM friend_duels WHERE id = ? AND fought_at IS NULL').bind(row.id).run();
  const words = row.challenger_id === character.id ? texts().withdrawn : texts().declined;
  return json({ duels: await duelsOf(db, character.id, now), text: t(words, { name: row.name }) });
}

// GET /api/friends/duels/:id: a duel the character fought, with its log
// from its own side, while it is kept.
export async function getDuel(context) {
  const { character, db } = await requireChatter(context);
  requireDuels(character);
  const now = context.now;
  const duelId = Number(context.params.id);
  const row = Number.isInteger(duelId)
    ? await db
        .prepare(
          `SELECT d.id, d.challenger_id, d.fought_at, d.result, d.fight, o.name FROM friend_duels d
           JOIN characters o ON o.id = CASE WHEN d.challenger_id = ? THEN d.rival_id ELSE d.challenger_id END
           WHERE d.id = ? AND ? IN (d.challenger_id, d.rival_id) AND d.fought_at IS NOT NULL AND d.fought_at > ?`,
        )
        .bind(character.id, duelId, character.id, now - rules().keepDays * DAY)
        .first()
    : null;
  if (!row) throw new ApiError(404, 'gone', texts().noFight);
  const own = row.challenger_id === character.id;
  if (own) await db.prepare('UPDATE friend_duels SET seen = 1 WHERE id = ?').bind(row.id).run();
  const fight = JSON.parse(row.fight);
  return json({ duel: { id: row.id, name: row.name, at: row.fought_at, result: own ? row.result : TURNED[row.result], fight: own ? fight : defenderFight(fight) } });
}
