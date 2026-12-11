-- The Arena drużynowa (#233; src/server/team-arena.js,
-- src/engine/team-arena.js): a character with the companions who go on its
-- explorations against the teams of other players, five fights a day; a
-- team rating of its own and its week's table, as the duels'
-- (0107_pvp_arena.sql, 0109_arena_rerolls_and_defences.sql).
--
-- A character's place in the Arena drużynowa, from its first look at it or
-- the first fight against its team: its team rating (`season`: the month
-- it was last moved toward the start), the day of its last fight and how
-- many fell on it, the week of its last fight (for the week's table), the
-- rivals offered (ids, JSON), the day of its last draw of other rivals and
-- how many fell on it, its last fight (JSON, with its log) and the newest
-- defence it has seen.
CREATE TABLE team_arena_ratings (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  season INTEGER NOT NULL,
  day TEXT,
  fights INTEGER NOT NULL DEFAULT 0,
  week TEXT,
  rivals TEXT NOT NULL DEFAULT '[]',
  reroll_day TEXT,
  rerolls INTEGER NOT NULL DEFAULT 0,
  last_fight TEXT,
  seen_id INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX team_arena_ratings_week ON team_arena_ratings (week, rating);
CREATE INDEX team_arena_ratings_rating ON team_arena_ratings (rating);

-- Every fight, kept keepDays for the defender's notice and playback: who
-- fought whom and when, the attacker's result, both ratings' moves and the
-- ratings after them, the seed and the fight's log (JSON).
CREATE TABLE team_arena_fights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attacker_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  defender_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  result TEXT NOT NULL,
  attacker_change INTEGER NOT NULL,
  defender_change INTEGER NOT NULL,
  attacker_rating INTEGER NOT NULL,
  defender_rating INTEGER NOT NULL,
  seed TEXT NOT NULL,
  fight TEXT
);
CREATE INDEX team_arena_fights_defender ON team_arena_fights (defender_id, id);
CREATE INDEX team_arena_fights_created ON team_arena_fights (created_at);

-- The weeks gone by, frozen once for everyone: each character's place and
-- rating on its week's table, and when it claimed the place's reward.
CREATE TABLE team_arena_weeks (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  week TEXT NOT NULL,
  place INTEGER NOT NULL,
  rating INTEGER NOT NULL,
  claimed_at INTEGER,
  PRIMARY KEY (character_id, week)
);
CREATE INDEX team_arena_weeks_week ON team_arena_weeks (week, place);
