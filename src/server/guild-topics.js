// The topics of a guild's Forum (guild-forum.js; migration 0355) as rows of their
// own, which follow what the rest of the game does to their posts, messages of the
// chat like any other: an announcement written on the guild's page becomes a topic
// and shows the way to it there (chat.js), the chat's moderation and the players'
// reports take a post down and bring it back (chat.js), a character or an account
// deleted takes its posts along (characters.js, accounts.js), and a guild that ends
// takes its whole Forum (guilds.js).
//
// Whether a topic is there to read is told each time by its opening post (THERE),
// so nothing that takes a post down has to know of the Forum. Only the numbers its
// list goes by, how many answers and the newest post, are kept, and counted anew
// once a post is gone or back (postCounted).

import { guildForumOn } from './features.js';

// The channel of a topic's posts in chat_messages, "forum:<topic's id>", and that
// of a guild's announcements, whose opening posts stay there.
const PREFIX = 'forum:';
export const forumChannel = (id) => `${PREFIX}${id}`;
export const noticeChannel = (guildId) => `notice:${guildId}`;
export const ofForum = (channel) => typeof channel === 'string' && channel.startsWith(PREFIX);
// The same in SQL: whether `column` holds one, as a range the index of the
// channels knows (";" comes right after ":"), and the topic's id out of it.
export const ofForumSql = (column) => `${column} >= '${PREFIX}' AND ${column} < 'forum;'`;
const ofNoticesSql = (column) => `${column} >= 'notice:' AND ${column} < 'notice;'`;
export const topicIdSql = (column) => `CAST(substr(${column}, ${PREFIX.length + 1}) AS INTEGER)`;
// A post anywhere in the Forum, an announcement among them.
export const ofPostSql = (column) => `(${ofForumSql(column)} OR ${ofNoticesSql(column)})`;

// SQL true while the topic `t` is there to read, `m` its opening post. Not taken
// down whole, nor its opening post by the moderation or by the reports that wait
// for it: that post's title goes with it. An announcement goes with its words. One
// whose writer took them down, or is gone, stays with its title for the answers of
// the others, while there are any.
export const THERE = `t.hidden_at IS NULL AND CASE WHEN m.hidden_at IS NULL THEN m.id IS NOT NULL OR t.answers > 0
  WHEN t.kind = 'notice' OR m.deleted_at IS NULL THEN 0 ELSE t.answers > 0 END`;
export const OF_TOPIC = 'LEFT JOIN chat_messages m ON m.id = t.first_id';

// SQL true while the newest post of `t` is someone else's, whom the reader does not
// hide, and came after the reader last read the topic and joined the guild. `g` is
// the reader's row of guild_members and `user` SQL of its account.
export const fresh = (user) => `EXISTS (SELECT 1 FROM chat_messages l WHERE l.id = t.last_id AND l.hidden_at IS NULL AND l.user_id != ${user}
    AND l.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ${user}))
  AND t.last_at > g.joined_at AND t.last_id > COALESCE((SELECT r.post_id FROM guild_topic_reads r WHERE r.character_id = g.character_id AND r.topic_id = t.id), 0)`;

// The numbers of a topic counted anew from the posts that can be read, but for
// those `less` leaves out.
const counted = (less = '') => {
  const posts = `FROM chat_messages p WHERE p.channel = '${PREFIX}' || guild_topics.id AND p.hidden_at IS NULL${less}`;
  return `answers = (SELECT COUNT(*) ${posts} AND p.id != COALESCE(guild_topics.first_id, 0)),
    last_id = COALESCE((SELECT MAX(p.id) ${posts}), first_id, 0),
    last_at = COALESCE((SELECT p.created_at ${posts} ORDER BY p.id DESC LIMIT 1), created_at)`;
};

/** After a message was taken down or brought back: its topic counts it no more, or again. Nothing for a message of anywhere else. */
export const postCounted = (db, messageId) =>
  db.prepare(`UPDATE guild_topics SET ${counted()} WHERE id = (SELECT ${topicIdSql('channel')} FROM chat_messages WHERE id = ?1 AND ${ofForumSql('channel')})`).bind(messageId);

/** The moderation's decision on a message: its topic goes with the opening post, also one its writer has deleted, and is back once that post is. */
export const postTaken = (db, messageId, now) => [
  db.prepare('UPDATE guild_topics SET hidden_at = COALESCE(hidden_at, ?1) WHERE first_id = ?2').bind(now, messageId),
  postCounted(db, messageId),
];
export const postKept = (db, messageId) => [
  db.prepare('UPDATE guild_topics SET hidden_at = NULL WHERE first_id = ?1 AND EXISTS (SELECT 1 FROM chat_messages WHERE id = ?1 AND hidden_at IS NULL)').bind(messageId),
  postCounted(db, messageId),
];

/**
 * Every announcement of the guild that has no topic yet gets its own, once: as one
 * is written on the guild's page, and as the board or the Forum finds one, written
 * by the version of the game before the Forum while the new one was being put up.
 */
export const noticesAdopted = (db, guildId) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO guild_topics (guild_id, kind, user_id, created_at, first_id, last_id, last_at)
       SELECT ?1, 'notice', user_id, created_at, id, id, created_at FROM chat_messages WHERE channel = ?2 AND system = 0 ORDER BY id`,
    )
    .bind(guildId, noticeChannel(guildId));

/** The topics of the announcements the guild's page shows, the newest `most` of them: how many answered, whether an answer is new to the reader and whether one may still be written. */
export const noticeTopics = (db, { guildId, characterId, userId }, most) =>
  db
    .prepare(
      `SELECT t.id, t.first_id, t.title, t.answers, t.closed_at, t.answers > 0 AND ${fresh('?3')} AS fresh
       FROM chat_messages m JOIN guild_topics t ON t.first_id = m.id JOIN guild_members g ON g.character_id = ?2
       WHERE m.channel = ?1 AND m.hidden_at IS NULL AND m.user_id NOT IN (SELECT blocked_id FROM chat_blocks WHERE user_id = ?3) ORDER BY m.id DESC LIMIT ?4`,
    )
    .bind(noticeChannel(guildId), characterId, userId, most);

/** Whether the character reads the topic of `channel`, for what the chat does with a message by its number alone. */
export async function readsForum(db, characterId, channel) {
  if (!guildForumOn()) return false;
  const found = await db
    .prepare(`SELECT 1 AS there FROM guild_topics t JOIN guild_members g ON g.guild_id = t.guild_id ${OF_TOPIC} WHERE t.id = ${topicIdSql('?1')} AND g.character_id = ?2 AND ${THERE}`)
    .bind(channel, characterId)
    .first();
  return Boolean(found);
}

/**
 * What lights the Forum's tab (guild-todo.js): a topic with something new since the
 * member last looked at the list and not read since. An announcement itself lights
 * the tab of the announcements, where it was written, and only its answers this one.
 */
export async function forumTodo(db, characterId, userId) {
  if (!guildForumOn()) return false;
  const found = await db
    .prepare(
      `SELECT 1 AS waits FROM guild_members g JOIN guild_topics t ON t.guild_id = g.guild_id AND t.last_id > g.forum_seen ${OF_TOPIC}
       WHERE g.character_id = ?1 AND (t.kind != 'notice' OR t.answers > 0) AND ${THERE} AND ${fresh('?2')} LIMIT 1`,
    )
    .bind(characterId, userId)
    .first();
  return Boolean(found);
}

/**
 * The Forum as the Sala Narad's first page tells of it (guild-hall.js): how many topics
 * the member has there, and in how many of them something waits, as forumTodo says.
 */
export const forumCounted = (db, characterId, userId) =>
  db
    .prepare(
      `SELECT COUNT(*) AS topics, COALESCE(SUM(t.last_id > g.forum_seen AND (t.kind != 'notice' OR t.answers > 0) AND ${fresh('?2')}), 0) AS fresh
       FROM guild_members g JOIN guild_topics t ON t.guild_id = g.guild_id ${OF_TOPIC} WHERE g.character_id = ?1 AND ${THERE}`,
    )
    .bind(characterId, userId);

/**
 * Before the posts of a character (`column` character_id) or of an account
 * (user_id) go: the topics count them no more, those it opened are nobody's and
 * keep their title for the answers of the others, and one with nobody else's answer
 * goes too.
 */
export const forumRemoval = (db, column, id) => [
  db
    .prepare(
      `UPDATE guild_topics SET ${counted(` AND p.${column} != ?1`)},
         user_id = CASE WHEN EXISTS (SELECT 1 FROM chat_messages m WHERE m.id = guild_topics.first_id AND m.${column} = ?1) THEN NULL ELSE user_id END
       WHERE id IN (SELECT ${topicIdSql('channel')} FROM chat_messages WHERE ${column} = ?1 AND ${ofForumSql('channel')})
         OR first_id IN (SELECT id FROM chat_messages WHERE ${column} = ?1 AND ${ofNoticesSql('channel')})`,
    )
    .bind(id),
  db.prepare(`DELETE FROM chat_messages WHERE channel IN (SELECT '${PREFIX}' || id FROM guild_topics WHERE user_id IS NULL AND answers = 0)`),
  db.prepare('DELETE FROM guild_topics WHERE user_id IS NULL AND answers = 0'),
];

/**
 * Before characters leave their guilds (`characters`: SQL for their ids, with
 * `binds`; guildRemoval in guilds.js): what they had read there goes, and a guild
 * they leave empty takes its topics and their posts along. The announcements
 * themselves go with the guild's other channels.
 */
export function forumsLeft(db, characters, binds) {
  const emptied = `SELECT g.guild_id FROM guild_members g WHERE g.character_id IN (${characters})
    AND NOT EXISTS (SELECT 1 FROM guild_members o WHERE o.guild_id = g.guild_id AND o.character_id NOT IN (${characters}))`;
  const twice = [...binds, ...binds];
  return [
    db.prepare(`DELETE FROM guild_topic_reads WHERE character_id IN (${characters})`).bind(...binds),
    db.prepare(`DELETE FROM chat_messages WHERE channel IN (SELECT '${PREFIX}' || id FROM guild_topics WHERE guild_id IN (${emptied}))`).bind(...twice),
    db.prepare(`DELETE FROM guild_topics WHERE guild_id IN (${emptied})`).bind(...twice),
  ];
}
