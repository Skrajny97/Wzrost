-- The Chata (src/server/house.js, src/engine/house.js; only where HOUSE is
-- on): a character's own house in the Obóz, a row from the moment its first
-- room is begun. A table of its own, as a character's row has no room for
-- more columns in one answer of D1. `state` (JSON) has the rooms' levels, the
-- build under way with what was paid for it, the looks, the wall and the
-- guest of the day; `version` moves with every write of it, so a change
-- computed from one read earlier never lands on another. `decor` is the
-- Wystrój, which never falls, and `likes` the „Podoba mi się” left by those
-- who visited: numbers of their own, the first for the Ranking. `recount_at`:
-- from when the Wystrój waits to be counted anew, as a build ends or a trophy
-- is won (settleHouses).
CREATE TABLE houses (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  decor INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  recount_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX houses_decor ON houses (decor DESC) WHERE decor > 0;
CREATE INDEX houses_recount ON houses (recount_at) WHERE recount_at IS NOT NULL;

-- The last Polish day ("2026-12-27") an account left its „Podoba mi się” in a
-- house: once a day, whichever of its characters it plays.
CREATE TABLE house_likes (
  house_id INTEGER NOT NULL REFERENCES houses (character_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  PRIMARY KEY (house_id, user_id)
);
CREATE INDEX house_likes_user ON house_likes (user_id);

-- The level of the explorer's cellar as its exploration was invaded: the
-- Najeźdźca takes by it what it was shown (tollShare in
-- src/engine/invasions.js), whatever is built meanwhile.
ALTER TABLE invasions ADD COLUMN cellar INTEGER NOT NULL DEFAULT 0;
