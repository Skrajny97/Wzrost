-- The guild's Forum (src/server/guild-forum.js; DECISIONS.md, „Forum gildii”;
-- a player's proposal the author passed on, 27.12.2026: „Proponuje dodać jakieś
-- wewnętrzne forum w gildiach”).
--
-- A topic: an announcement ("notice"), a guide ("guide") or a talk ("talk"). Its
-- posts are messages of the chat (chat_messages, the channel "forum:<topic's
-- id>"), so the chat's rules, silences, reports, hidden players and removals hold
-- for them. The opening post of an announcement alone stays where the guild's
-- announcements always were, in the channel "notice:<guild's id>": the guild's
-- page shows them from there as before, and so does a version of the game without
-- the Forum. The topic keeps what its list shows, so the list counts no posts: its
-- opening post (`first_id`), how many answers are there to read (`answers`), and
-- the newest of its posts, by which the list goes. `title` is none for an
-- announcement written on the guild's page, which shows its first line instead.
-- `user_id` is the account that opened it, none once that account or its character
-- is gone. `hidden_at`: the topic taken down whole, by the guild's leader or a
-- deputy or by the moderation.
-- AUTOINCREMENT, so no topic gets the posts of one removed before it.
CREATE TABLE guild_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('notice', 'guide', 'talk')),
  title TEXT,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  first_id INTEGER,
  answers INTEGER NOT NULL DEFAULT 0,
  last_id INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL,
  pinned_at INTEGER,
  closed_at INTEGER,
  hidden_at INTEGER
);
CREATE INDEX guild_topics_list ON guild_topics (guild_id, last_id);
CREATE INDEX guild_topics_pinned ON guild_topics (guild_id, pinned_at) WHERE pinned_at IS NOT NULL;
CREATE INDEX guild_topics_user ON guild_topics (user_id, created_at);
CREATE UNIQUE INDEX guild_topics_first ON guild_topics (first_id);

-- How far a character has read a topic: its newest post as it was last open.
CREATE TABLE guild_topic_reads (
  character_id INTEGER NOT NULL,
  topic_id INTEGER NOT NULL,
  post_id INTEGER NOT NULL,
  PRIMARY KEY (character_id, topic_id)
) WITHOUT ROWID;

-- The newest message of the chat as a member last looked at the list, or as it
-- joined: what came since lights the dot of the Forum. The members of today begin
-- with nothing new.
ALTER TABLE guild_members ADD COLUMN forum_seen INTEGER NOT NULL DEFAULT 0;
UPDATE guild_members SET forum_seen = (SELECT COALESCE(MAX(id), 0) FROM chat_messages);

-- Every announcement the guilds have today becomes a topic, where it is.
INSERT INTO guild_topics (guild_id, kind, user_id, created_at, first_id, last_id, last_at)
SELECT CAST(substr(channel, 8) AS INTEGER), 'notice', user_id, created_at, id, id, created_at
FROM chat_messages WHERE channel >= 'notice:' AND channel < 'notice;' AND system = 0 ORDER BY id;
