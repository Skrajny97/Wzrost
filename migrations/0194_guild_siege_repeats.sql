-- „Powtarzaj mój rozkaz” in a siege (1491 B, the author's choice,
-- 5.12.2026): the members who want their order of each turn given again for
-- the next, until they change it or turn it off. At each turn's end the
-- server gives it again where its section still stands in the ring under
-- attack (src/server/guild-siege.js, resolveTurn). Gone with the siege's
-- other rows a week after it.
CREATE TABLE guild_siege_repeats (
  siege_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (siege_id, character_id)
);
