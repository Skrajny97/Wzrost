// The topics of the talks with the author (insight-talks.js) as rows of their
// own, which follow what the rest of the game does to their posts, messages of
// the chat like any other: the chat's moderation takes a topic down with its
// opening post and brings it back with it (chat.js), and a character or an
// account deleted takes its posts along, and its name off the topics it opened
// (characters.js, accounts.js).

import { insightOn } from './features.js';
import { insightOf } from './insight.js';

// The channel of a topic's posts in chat_messages, "insight:<topic's id>".
const PREFIX = 'insight:';
export const talkChannel = (id) => `${PREFIX}${id}`;
export const ofTalk = (channel) => typeof channel === 'string' && channel.startsWith(PREFIX);
// The same in SQL: whether `column` holds one, as a range the index of the
// channels knows (";" comes right after ":"), and the topic's id out of it.
export const ofTalkSql = (column) => `${column} >= '${PREFIX}' AND ${column} < 'insight;'`;
export const topicIdSql = (column) => `CAST(substr(${column}, ${PREFIX.length + 1}) AS INTEGER)`;

// A topic goes with its opening post: down while the moderation or the
// players' reports have taken that post down, and back once it is kept. For
// any other message neither finds a row.
export const topicDown = (db, messageId, now) =>
  db
    .prepare('UPDATE insight_topics SET hidden_at = COALESCE(hidden_at, ?1) WHERE first_id = ?2 AND EXISTS (SELECT 1 FROM chat_messages WHERE id = ?2 AND hidden_at IS NOT NULL)')
    .bind(now, messageId);
export const topicBack = (db, messageId) =>
  db.prepare('UPDATE insight_topics SET hidden_at = NULL WHERE first_id = ?1 AND EXISTS (SELECT 1 FROM chat_messages WHERE id = ?1 AND hidden_at IS NULL)').bind(messageId);

// Whether the account reads the topic of `channel`, for what the chat does
// with a message by its number alone (the translation): `role`, chatRole.
export async function readsTopic(db, userId, channel, role = null) {
  if (!insightOn() || !(role || (await insightOf(db, userId, 0)).member)) return false;
  return Boolean(await db.prepare(`SELECT 1 FROM insight_topics WHERE id = ${topicIdSql('?')} AND hidden_at IS NULL`).bind(channel).first());
}

// Before the posts of a character (`column` character_id) or of an account
// (user_id) go: the topics count them no more, the ones it opened are nobody's
// and keep their title for the answers of the others, and one with nobody
// else's answer goes too.
export const talksRemoval = (db, column, id) => [
  db
    .prepare(
      `UPDATE insight_topics SET
         answers = answers - (SELECT COUNT(*) FROM chat_messages m WHERE m.channel = '${PREFIX}' || insight_topics.id AND m.${column} = ?1 AND m.id != insight_topics.first_id),
         user_id = CASE WHEN EXISTS (SELECT 1 FROM chat_messages m WHERE m.id = insight_topics.first_id AND m.${column} = ?1) THEN NULL ELSE user_id END
       WHERE id IN (SELECT ${topicIdSql('channel')} FROM chat_messages WHERE ${column} = ?1 AND ${ofTalkSql('channel')})`,
    )
    .bind(id),
  db.prepare('DELETE FROM insight_topics WHERE user_id IS NULL AND answers <= 0'),
];
