// What others see of a Chata (house.js) and leave in it: a visit to anybody's
// house by its character's name, the „Podoba mi się”, once a day for an account
// and a house, and the Świetlica (the author, 27.12.2026, 3706: „Tu przyjmujesz
// znajomych i ludzi z gildii. Kto Cię odwiedzi, może wpisać się do księgi gości,
// a za odwiedziny oboje dostajecie Punkt Czasu”; DECISIONS.md, „Chata: poziom
// domu i siedem izb”). The Świetlica receives the friends of its host and the
// people of its guild, of another account, but nobody the host hides in the
// chat: a visit counts once a Polish day for an account and a house, as many a
// day as the room's level lets the host have and `perVisitor` for the visitor.
//
// An entry of the guest book is a message of the chat in a channel of its own
// that no tab shows, book:<the host's id>, as the descriptions are
// (descriptions.js). So the chat's rules are its rules: the words it stars, no
// links, the rules accepted first, silences, hidden players, reports with the
// moderators' list, and what goes with a character and an account. A book keeps
// its last `entries`, one of an account a day; its writer or its host may take
// an entry out, which the moderation still sees if somebody has reported it.

import { levelOf, roomOf, roomsOf, visitsCounted } from '../engine/house.js';
import { assertion, atomically } from './atomic.js';
import { fortressRead, fortressSql } from './camp-visit.js';
import { characterView, loadPlayer } from './characters.js';
import { playersText } from './chat-guard.js';
import { mutedText, requireChatter } from './chat.js';
import { content } from './content.js';
import { decorShown, houseBegun, houseRead, houseSql, looksOf, refused, rules, today, wallView } from './house.js';
import { CAME, noteVisit } from './house-visitors.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { nameKey } from './names.js';
import { OWN_CHARACTERS } from './roles.js';
import { OF_SESSION, requirePlayable, requirePlayableWith } from './sessions.js';

// ---- Whose house it is ----

// The Ranking's list of houses (by=house, community.js) by their Wystrój, a
// tie going to the higher level as in its other lists.
export const HOUSE_RANKING = { join: ' JOIN houses h ON h.character_id = c.id', where: ' AND h.decor > 0', order: 'h.decor DESC, c.level DESC, c.xp DESC, c.id' };

// Whether the character `c` receives in its Świetlica the character `me` of the
// account `account` (all three in SQL): a friend of its own or one of its guild,
// of another account, whom its player does not hide.
const receives = (me, account) => `(c.user_id <> ${account}
  AND (EXISTS (SELECT 1 FROM friends f WHERE f.accepted_at IS NOT NULL AND ((f.character_id = c.id AND f.friend_id = ${me}) OR (f.character_id = ${me} AND f.friend_id = c.id)))
    OR EXISTS (SELECT 1 FROM guild_members a JOIN guild_members b ON b.guild_id = a.guild_id WHERE a.character_id = c.id AND b.character_id = ${me}))
  AND NOT EXISTS (SELECT 1 FROM chat_blocks WHERE user_id = c.user_id AND blocked_id = ${account}))`;

// The house of the character of a name (?2), of one a player plays or has set
// aside, as the Ranking and the cards show characters (one removed, or kept
// aside by the test version, has none), for the session ?1 on the day ?3: who
// asks (`me`), whether the house receives them, and the day's visits: all of the
// house's (`today`), and of the visitor there (`here`) and anywhere (`made`). With
// them when the character that asks last came there (`came`, house-visitors.js),
// whether the camp around it is a Warownia, for the way there (camp-visit.js), and,
// only for a house with no row of its own yet, what its Wystrój is counted from.
const NEW_HOUSE = 'CASE WHEN h.character_id IS NULL THEN c.discovered END AS discovered';
const askedOf = (db, id, key, day) =>
  db
    .prepare(
      `SELECT c.id, c.user_id, c.name, h.version, h.decor, COALESCE(h.likes, 0) AS likes, ${NEW_HOUSE}, ${houseSql('c.id')} AS house, ${OF_SESSION.id} AS me, ${CAME} AS came,
         ${fortressSql('c.id')} AS fortress,
         ${receives(OF_SESSION.id, OF_SESSION.account)} AS received,
         (SELECT COUNT(*) FROM house_visits v WHERE v.house_id = c.id AND v.day = ?3) AS today,
         EXISTS (SELECT 1 FROM house_visits v WHERE v.house_id = c.id AND v.day = ?3 AND v.user_id = ${OF_SESSION.account}) AS here,
         (SELECT COUNT(*) FROM house_visits v WHERE v.user_id = ${OF_SESSION.account} AND v.day = ?3) AS made
       FROM characters c LEFT JOIN houses h ON h.character_id = c.id WHERE c.name_key = ?2 AND c.${OWN_CHARACTERS}`,
    )
    .bind(id, key, day);
const keyOf = (name) => nameKey(String(name ?? ''));

// That row with its house, or a refusal where there is none to look into.
function requireStanding(found, now) {
  if (!found) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  const house = houseRead(found.house, now);
  if (!house || house.level < 1) throw refused('no_house');
  return { ...found, house };
}

// Whether a visit to it would count now: nothing of the visitor's there yet
// today, and room left in the day of both.
const counts = ({ house, version, received, today: come, here, made }) => Boolean(received) && version !== null && !here && come < visitsCounted(house, content()) && made < rules().common.perVisitor;

// ---- The guest book ----

const BOOK = 'book';
const bookChannel = (characterId) => `${BOOK}:${characterId}`;
export const inBook = (channel) => channel.startsWith(`${BOOK}:`);

// The entries of a book by its `channel`, the newest first, but those of the
// players the account `reader` hides (both in SQL).
const bookAsked = (db, channel, reader, ...binds) =>
  db
    .prepare(
      `SELECT m.id, m.user_id, m.name, m.text, m.created_at FROM chat_messages m
       WHERE m.channel = ${channel} AND m.hidden_at IS NULL AND m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ${reader})
       ORDER BY m.id DESC LIMIT ${rules().common.entries}`,
    )
    .bind(...binds);
const bookView = (rows, userId) => rows.map((row) => ({ id: row.id, name: row.name, text: row.text, at: row.created_at, own: row.user_id === userId }));
// Whether the account wrote there on the day that began at ?, for an entry a day.
const SIGNED = 'EXISTS (SELECT 1 FROM chat_messages WHERE channel = ? AND user_id = ? AND created_at >= ?)';

// ---- Visits ----

// GET /api/house/visit/:name: anybody's house as any player signed in sees it:
// its rooms, looks and wall, its Wystrój with the place it has in the Ranking,
// its „Podoba mi się” and whether the player's own is among today's; and of its
// Świetlica (`common`, null without one) whether it receives the player, and for
// one it does, or the host, the guest book, whether an entry may still be made
// today and whether the visit counts (countVisit).
export async function visitHouse(context) {
  const db = context.env.DB;
  const { now } = context;
  const key = keyOf(context.params.name);
  const { key: day, startsAt } = today(now);
  const { join, where, order } = HOUSE_RANKING;
  const { session, read } = await requirePlayableWith(context, (id) => [
    askedOf(db, id, key, day),
    db.prepare(`SELECT place FROM (SELECT c.name_key, ROW_NUMBER() OVER (ORDER BY ${order}) AS place FROM characters c${join} WHERE c.${OWN_CHARACTERS}${where}) WHERE name_key = ?`).bind(key),
    db
      .prepare(`SELECT 1 FROM house_likes WHERE user_id = ${OF_SESSION.account} AND day >= ?2 AND house_id = (SELECT id FROM characters WHERE name_key = ?3 AND ${OWN_CHARACTERS})`)
      .bind(id, day, key),
  ]);
  const [[named], [ranked], [liked]] = read.map((one) => one.results);
  const found = requireStanding(named, now);
  const { house } = found;
  const own = found.user_id === session.userId;
  const [common] = await Promise.all([
    visitsCounted(house, content()) > 0 ? commonOf(db, session.userId, { ...found, own }, startsAt) : null,
    noteVisit(db, found, session.userId, startsAt, now),
  ]);
  return json({
    visit: {
      name: found.name,
      own,
      level: house.level,
      decor: decorShown(found.decor, house, found),
      place: ranked?.place ?? null,
      likes: found.likes,
      liked: Boolean(liked),
      rooms: roomsOf(house, content()).map(({ id, name, cost }) => ({ id, name, level: cost ? levelOf(house, id, content()) : null })),
      looks: looksOf(house),
      wall: wallView(house),
      fortress: fortressRead(found.fortress, now),
      common,
    },
  });
}
async function commonOf(db, userId, found, startsAt) {
  const received = found.own || Boolean(found.received);
  if (!received) return { received: false };
  const [book, signed] = await db.batch([bookAsked(db, '?1', '?2', bookChannel(found.id), userId), db.prepare(`SELECT ${SIGNED} AS signed`).bind(bookChannel(found.id), userId, startsAt)]);
  return { received, counts: counts(found), book: bookView(book.results, userId), signs: !found.own && signed.results[0].signed === 0, length: rules().common.length };
}

// POST /api/house/visit { name }: the player's visit to a house, counted once a
// day while both still have room for one: a Punkt Czasu for the visitor and one
// for the host. One that does not count is no error, and says so.
export async function countVisit(context) {
  const db = context.env.DB;
  const { now } = context;
  const { name } = await readJson(context.request);
  const { key: day } = today(now);
  const { session, read } = await requirePlayableWith(context, (id) => [askedOf(db, id, keyOf(name), day)]);
  const found = requireStanding(read[0].results[0], now);
  if (!counts(found)) return json({ counted: false });
  const { points, perVisitor } = rules().common;
  try {
    await atomically(db, [
      assertion(
        db,
        `(SELECT COUNT(*) FROM house_visits WHERE house_id = ?1 AND day = ?3) < ?4 AND (SELECT COUNT(*) FROM house_visits WHERE user_id = ?2 AND day = ?3) < ?5
         AND NOT EXISTS (SELECT 1 FROM house_visits WHERE house_id = ?1 AND user_id = ?2 AND day = ?3)`,
        [found.id, session.userId, day, visitsCounted(found.house, content()), perVisitor],
      ),
      db.prepare('INSERT INTO house_visits (house_id, user_id, day) VALUES (?, ?, ?)').bind(found.id, session.userId, day),
      db.prepare('DELETE FROM house_visits WHERE house_id = ? AND day < ?').bind(found.id, day),
      db.prepare('UPDATE characters SET time_points = time_points + ? WHERE id IN (?, ?)').bind(points, found.id, found.me),
    ]);
  } catch (error) {
    // Another visit took the last place of the day.
    if (!(error instanceof ApiError)) throw error;
    return json({ counted: false });
  }
  return json({ counted: true, points, character: characterView(await loadPlayer(db, session.userId), now) });
}

// POST /api/house/like { name }: „Podoba mi się”, once a day for each account
// and house, never in a house of one's own.
export async function likeHouse(context) {
  const session = await requirePlayable(context);
  const { name } = await readJson(context.request);
  const db = context.env.DB;
  const asked = db
    .prepare(`SELECT c.id, c.user_id, h.version, ${NEW_HOUSE}, ${houseSql('c.id')} AS house FROM characters c LEFT JOIN houses h ON h.character_id = c.id WHERE c.name_key = ? AND c.${OWN_CHARACTERS}`)
    .bind(keyOf(name));
  const found = requireStanding(await asked.first(), context.now);
  const { id, user_id: owner, house } = found;
  if (owner === session.userId) throw refused('own_house');
  const day = today(context.now).key;
  const written = await atomically(
    db,
    [
      ...(found.version === null ? [houseBegun(db, id, house, found)] : []),
      assertion(db, 'NOT EXISTS (SELECT 1 FROM house_likes WHERE house_id = ? AND user_id = ? AND day >= ?)', [id, session.userId, day]),
      db.prepare('INSERT INTO house_likes (house_id, user_id, day) VALUES (?, ?, ?) ON CONFLICT (house_id, user_id) DO UPDATE SET day = excluded.day').bind(id, session.userId, day),
      db.prepare('UPDATE houses SET likes = likes + 1 WHERE character_id = ? RETURNING likes').bind(id),
    ],
    () => refused('liked'),
  );
  return json({ likes: written.at(-1).results[0].likes, liked: true });
}

// ---- The Świetlica of one's own ----

// Friends and people of the guild whose Świetlica a visit of the player's would
// still count in today, who played last first: { name, level }. `?1`: the
// session, `?2`: the day, `?3`: now.
const HOSTS = 50;
const hostsAsked = (db, id, day, now) =>
  db
    .prepare(
      `SELECT c.name, c.level, h.version, 1 AS received, 0 AS here, 0 AS made, ${houseSql('c.id')} AS house, (SELECT COUNT(*) FROM house_visits v WHERE v.house_id = c.id AND v.day = ?2) AS today
       FROM characters c JOIN houses h ON h.character_id = c.id JOIN buildings b ON b.character_id = c.id AND b.building_id = 'house'
       WHERE c.${OWN_CHARACTERS} AND b.level - (b.ends_at > ?3) >= ${roomOf('common', content()).from} AND ${receives(OF_SESSION.id, OF_SESSION.account)}
         AND NOT EXISTS (SELECT 1 FROM house_visits v WHERE v.house_id = c.id AND v.day = ?2 AND v.user_id = ${OF_SESSION.account})
       ORDER BY c.seen_at DESC LIMIT ${HOSTS}`,
    )
    .bind(id, day, now);

// GET /api/house/common: the player's own Świetlica: its guest book, the visits
// counted today of those that may, the player's own visits today of those that
// may, and where one would still count.
export async function getCommon(context) {
  const db = context.env.DB;
  const { now } = context;
  const { key: day } = today(now);
  const { session, read } = await requirePlayableWith(context, (id) => [
    db
      .prepare(
        `SELECT ${houseSql(OF_SESSION.id)} AS house, (SELECT COUNT(*) FROM house_visits WHERE house_id = ${OF_SESSION.id} AND day = ?2) AS today,
           (SELECT COUNT(*) FROM house_visits WHERE user_id = ${OF_SESSION.account} AND day = ?2) AS made`,
      )
      .bind(id, day),
    bookAsked(db, `'${BOOK}:' || ${OF_SESSION.id}`, OF_SESSION.account, id),
    hostsAsked(db, id, day, now),
  ]);
  const [[mine], book, hosts] = read.map((one) => one.results);
  const house = houseRead(mine.house, now);
  const of = house ? visitsCounted(house, content()) : 0;
  if (of === 0) throw refused('no_room', { level: roomOf('common', content()).from });
  const { perVisitor } = rules().common;
  return json({
    common: {
      book: bookView(book, session.userId),
      visits: { today: mine.today, of },
      made: { today: mine.made, of: perVisitor },
      hosts: mine.made < perVisitor ? hosts.map((row) => ({ ...row, house: houseRead(row.house, now) })).filter(counts).map(({ name, level }) => ({ name, level })) : [],
    },
  });
}

// ---- Entries ----

// An entry's words as the chat keeps them (playersText), within the book's length.
async function entryOf(who, channel, raw) {
  const { length } = rules().common;
  const tooLong = () => new ApiError(400, 'too_long', `Wpis może mieć najwyżej ${length} znaków.`);
  if (typeof raw !== 'string' || raw.trim() === '') throw new ApiError(400, 'empty', 'Najpierw coś napisz.');
  let text;
  try {
    text = await playersText(who, channel, raw);
  } catch (error) {
    if (error.code === 'too_long') throw tooLong();
    if (error.code === 'link') throw new ApiError(400, 'link', 'W księdze gości nie może być linków.');
    throw error;
  }
  if ([...text].length > length) throw tooLong();
  return text;
}

// POST /api/house/book { name, text }: an entry in the guest book of a house
// that receives the player, one a day.
export async function signBook(context) {
  const { now } = context;
  const db = context.env.DB;
  const { name, text: raw } = await readJson(context.request);
  const { key: day, startsAt } = today(now);
  const { session, character, account, role, read } = await requireChatter(context, (id) => [askedOf(db, id, keyOf(name), day)]);
  const found = requireStanding(read[0].results[0], now);
  if (!found.received || visitsCounted(found.house, content()) === 0) throw refused('no_book');
  if (!account.chat_rules_at) throw new ApiError(403, 'rules', 'Najpierw zaakceptuj zasady czatu.');
  if (account.chat_muted_until > now) throw new ApiError(403, 'muted', mutedText(account.chat_muted_until));
  const channel = bookChannel(found.id);
  const text = await entryOf({ db, now, userId: session.userId, character, role }, channel, raw);
  await atomically(
    db,
    [
      assertion(db, `NOT ${SIGNED}`, [channel, session.userId, startsAt]),
      db
        .prepare('INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(channel, session.userId, character.id, character.name, character.level, character.class_id, text, now),
      // The book's last ones stay, and those the moderation has to decide on.
      db
        .prepare(
          `DELETE FROM chat_messages WHERE channel = ?1 AND id <= (SELECT id FROM chat_messages WHERE channel = ?1 ORDER BY id DESC LIMIT 1 OFFSET ?2)
             AND id NOT IN (SELECT message_id FROM chat_reports WHERE closed_at IS NULL)`,
        )
        .bind(channel, rules().common.entries),
    ],
    () => refused('signed'),
  );
  return json({ book: bookView((await bookAsked(db, '?1', '?2', channel, session.userId).all()).results, session.userId), signs: false });
}

// POST /api/house/book/delete { id }: an entry taken out by the one who wrote it
// or by the host. As a message its writer deletes, it is only taken down, so a
// report of it still reaches the moderation (deleteChat in chat.js).
export async function tearEntry(context) {
  const db = context.env.DB;
  const { id: entry } = await readJson(context.request);
  const { session, read } = await requirePlayableWith(context, (id) => [
    db
      .prepare(
        `SELECT m.id, m.channel, m.user_id, m.channel = '${BOOK}:' || ${OF_SESSION.id} AS hosted FROM chat_messages m
         WHERE m.id = ?2 AND m.channel LIKE '${BOOK}:%' AND m.hidden_at IS NULL`,
      )
      .bind(id, Number.isInteger(entry) ? entry : 0),
  ]);
  const [found] = read[0].results;
  if (!found || (!found.hosted && found.user_id !== session.userId)) throw refused('no_entry');
  await db.prepare('UPDATE chat_messages SET hidden_at = ?1, deleted_at = ?1 WHERE id = ?2 AND hidden_at IS NULL').bind(context.now, found.id).run();
  return json({ deleted: found.id, text: t('Wpis usunięty.') });
}

// The books of the characters `which` in SQL ("= ?") that are gone, for the batch
// that removes a character (characters.js) or an account (accounts.js).
export const booksGone = (db, which, id) => db.prepare(`DELETE FROM chat_messages WHERE channel IN (SELECT '${BOOK}:' || id FROM characters WHERE id ${which})`).bind(id);
