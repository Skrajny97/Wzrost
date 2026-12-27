-- The Chata (src/server/house.js, src/engine/house.js; only where HOUSE is
-- on): a character's own house in the Obóz. The level of the whole house is
-- kept with the camp's buildings (`buildings`, building_id 'house'), as it is
-- raised in their queue; the rest has a row here from the first look at a house
-- that stands. A table of its own, as a character's row has no room for more
-- columns in one answer of D1. `state` (JSON) has the rooms' levels, the build
-- under way with what was paid for it, the looks, the wall, the guests, the day
-- its Punkty Czasu were last taken and the attic's last find; `version` moves
-- with every write of it, so a change computed from one read earlier never lands
-- on another. `decor` is the Wystrój, which never falls, and `likes` the „Podoba
-- mi się” left by those who visited: numbers of their own, the first for the
-- Ranking. `recount_at`: from when the Wystrój waits to be counted anew, as a
-- room's build ends or a trophy is won, and `level`: the level of the house it
-- was last counted with (settleHouses).
CREATE TABLE houses (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  decor INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 0,
  recount_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX houses_decor ON houses (decor DESC) WHERE decor > 0;
CREATE INDEX houses_recount ON houses (recount_at) WHERE recount_at IS NOT NULL;
-- The houses the camp has raised lately, for the same count.
CREATE INDEX buildings_house ON buildings (ends_at) WHERE building_id = 'house';

-- The last Polish day ("2026-12-27") an account left its „Podoba mi się” in a
-- house: once a day, whichever of its characters it plays.
CREATE TABLE house_likes (
  house_id INTEGER NOT NULL REFERENCES houses (character_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  PRIMARY KEY (house_id, user_id)
);
CREATE INDEX house_likes_user ON house_likes (user_id);

-- The visits that counted in the Świetlica of a house (src/server/
-- house-visits.js), by the Polish day: one for an account and a house a day.
-- Only today's are asked for; those of days gone by leave with the next visit.
CREATE TABLE house_visits (
  house_id INTEGER NOT NULL REFERENCES houses (character_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  PRIMARY KEY (house_id, day, user_id)
);
CREATE INDEX house_visits_user ON house_visits (user_id, day);

-- The level of the explorer's cellar as its exploration was invaded: the
-- Najeźdźca takes by it what it was shown (tollShare in
-- src/engine/invasions.js), whatever is built meanwhile.
ALTER TABLE invasions ADD COLUMN cellar INTEGER NOT NULL DEFAULT 0;

-- When all this came: no Chata is begun for half an hour from then, as long as
-- the version before may still answer some of the requests (houseReady in
-- src/server/house.js). A base with nobody in it has nothing to wait for.
INSERT INTO server_settings (key, value) SELECT 'houses', strftime('%s', 'now') || '000' WHERE EXISTS (SELECT 1 FROM characters);
