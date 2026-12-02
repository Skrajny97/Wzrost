-- The Skrzynia Sławy (the author's 1385 A; src/server/guild-fame-chest.js),
-- where the Gildia is a board (GUILD_BOARD): a row for each chest a
-- character opened, for the week whose Sława it is, with the guild it was
-- opened in and its tier, so a chest opens once. A character removed and
-- its id given again takes nothing of the one before: a row written before
-- the character was made does not count, and its own claim replaces it.
-- The rows of the weeks before the last one go as a chest is opened.
CREATE TABLE guild_fame_chests (
  character_id INTEGER NOT NULL,
  week TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  tier TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (character_id, week)
);
