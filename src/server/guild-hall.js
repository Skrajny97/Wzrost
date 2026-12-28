// The Sala Narad's first page (src/client/guild-hall.js; DECISIONS.md, „Sala Narad w
// kafelkach”; the author, 28.12.2026: „Wszędzie tam gdzie są takie interfejsy zakładkowe
// i generyczne musimy je powoli zmieniać na kafelki”): what is now in each of its parts, in
// one answer, so that the page does not ask for every one of them. The newest announcement
// is the gród's (guild-forum.js). A look at it marks nothing as read, so no dot goes out.

import { seenOf } from './chat.js';
import { content } from './content.js';
import { guildForumOn } from './features.js';
import { applicationsWaiting } from './guild-applications.js';
import { newestLineAsked, newestLineView } from './guild-chronicle.js';
import { newestNoticeAsked, newestNoticeView } from './guild-forum.js';
import { marksOf } from './guild-stall.js';
import { forumCounted } from './guild-topics.js';
import { requireMember } from './guild-trials.js';
import { memberCaps } from './guilds.js';
import { json } from './http.js';

// The guild's members, and those of them in the game now, as their list says (guilds.js).
const membersCounted = (db, guildId, now) =>
  db
    .prepare(
      `SELECT COUNT(*) AS count, SUM(c.role = 'player' AND COALESCE(u.seen_at, 0) >= ?2) AS online
       FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id WHERE m.guild_id = ?1`,
    )
    .bind(guildId, now - content().community.trade.onlineSeconds * 1000);

// GET /api/guild/hall: {members: {count, size, online, waiting}, notice, forum: {topics,
// fresh}, chronicle, marks}: `waiting` the applications for the leader and the deputies, 0
// for the others; `notice` and `forum` null where GUILD_FORUM is off, `notice` and
// `chronicle` also while there is none; `marks` the character's Znaki Gildii.
export async function getGuildHall(context) {
  const { env, now } = context;
  const { player, guild, db } = await requireMember(context);
  const { row } = player;
  const forumOn = guildForumOn();
  const [read, caps, waiting, marks] = await Promise.all([
    db.batch([membersCounted(db, guild.id, now), newestLineAsked(db, guild.id), ...(forumOn ? [newestNoticeAsked(db, guild.id, row.user_id), forumCounted(db, row.id, row.user_id)] : [])]),
    memberCaps(db, [guild.id]),
    applicationsWaiting(db, guild, now),
    marksOf(db, row.id, now),
  ]);
  const [members, line, notice, forum] = read.map(({ results }) => results[0]);
  return json({
    members: { count: members.count, size: caps.get(guild.id), online: members.online, waiting },
    notice: newestNoticeView(notice, { env, userId: row.user_id, seen: seenOf(row.chat_seen).notice }),
    forum: forum ?? null,
    chronicle: newestLineView(line),
    marks: marks.left,
  });
}
