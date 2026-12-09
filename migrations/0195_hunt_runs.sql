-- Wieści z wyprawy (1581 A, the author's choice, 8.12.2026): an exploration
-- is simulated as it sets out and kept here, one row a character, till its
-- report is claimed or it is called back (src/server/hunts.js). The news on
-- the way and the report come from it, so they tell the same. `seed` is the
-- exploration's (activities.seed): a row of an exploration gone is no
-- other's. `faint_at`: the moment of the exploration's time its faint comes
-- at, or NULL; once the news have told it, the exploration can no longer be
-- called back. Apart from activities, so the character's every read does not
-- carry it, and the fights to come never reach the player before their time.
CREATE TABLE hunt_runs (
  character_id INTEGER PRIMARY KEY,
  seed TEXT NOT NULL,
  faint_at INTEGER,
  hunt TEXT NOT NULL
);
