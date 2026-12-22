-- Applying to a Gildia (src/server/guild-applications.js; the author,
-- 22.12.2026, 3243 and 3244 A): whether a guild takes applications and from
-- which level of the character; every guild there is does, from any level.
-- When its leader and deputies were last told of them on their phones.
ALTER TABLE guilds ADD COLUMN applications INTEGER NOT NULL DEFAULT 1;
ALTER TABLE guilds ADD COLUMN applications_from INTEGER NOT NULL DEFAULT 1;
ALTER TABLE guilds ADD COLUMN applications_told_at INTEGER;

-- One of a character to a guild at a time: waiting while neither refused nor
-- accepted; a refused one stays until the character may ask again, an accepted
-- one a day, for its phone notification. What the player wrote is a message of
-- the chat (channel apply:<guild id>), so it is reported, moderated and removed
-- as any other.
CREATE TABLE guild_applications (
  guild_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  message_id INTEGER,
  created_at INTEGER NOT NULL,
  refused_at INTEGER,
  accepted_at INTEGER,
  PRIMARY KEY (guild_id, character_id)
);
CREATE INDEX guild_applications_character ON guild_applications (character_id);
