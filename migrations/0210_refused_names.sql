-- The names the game does not allow (22.12.2026; data/names.json,
-- src/server/refused-names.js): each name taken off a character, an account,
-- a guild or its tag, by the filter or by the author's order in the Panel
-- Autora. While it waits (ended_at NULL) the character or the guild has a
-- neutral name with its number, the account none, and its player (a guild's
-- leader) chooses a new one before anything else. The rows stay as the
-- record of the orders.
--   kind        'character', 'account', 'guild' (its name) or 'tag'
--   subject_id  the character's, the account's or the guild's id; made
--               negative once the character is removed, as its id may be
--               given again
--   user_id     whose name it was: the account, for a guild its leader's
--   name_key    the name in lower case (names.js nameKey), to find it by
--   source      'filter' or 'author', and ordered_by the author's account
--   outcome     'changed' (the player chose a new one), 'generated' (the
--               System did, after 14 days without the player), 'cleared'
--               (an account left without a name then), 'withdrawn' (given
--               back by the author) or 'removed'
CREATE TABLE refused_names (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  subject_id INTEGER NOT NULL,
  user_id INTEGER,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  source TEXT NOT NULL,
  ordered_by INTEGER,
  since INTEGER NOT NULL,
  ended_at INTEGER,
  outcome TEXT
);
CREATE UNIQUE INDEX refused_names_waiting ON refused_names (kind, subject_id) WHERE ended_at IS NULL;
CREATE INDEX refused_names_user ON refused_names (user_id);
