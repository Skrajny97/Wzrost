-- Najazdy (src/server/invasions.js, src/engine/invasions.js; only where
-- INVASIONS is on): a character with an open Szczelina invades another's
-- exploration and is its last fight.
--
-- A character's choice and what the module gave it: whether its Szczelina is
-- open (a character that has not chosen yet has no row), when it chose first
-- (free) and when it last changed that for Punkty Systemu, its Honor, its
-- Odłamki Szczeliny, how many invasions and defences it won, and the
-- rewards it took for the Odłamki (their ids, JSON).
CREATE TABLE rifts (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  open INTEGER NOT NULL,
  chosen_at INTEGER NOT NULL,
  changed_at INTEGER,
  honor INTEGER NOT NULL DEFAULT 0,
  shards INTEGER NOT NULL DEFAULT 0,
  won INTEGER NOT NULL DEFAULT 0,
  defended INTEGER NOT NULL DEFAULT 0,
  goods TEXT NOT NULL DEFAULT '[]'
);

-- The explorations that may be invaded, one a character with an open
-- Szczelina, written as it sets out, so that the list of them counts no
-- one's strength: the exploration's seed (activities.seed: a row of one gone
-- is no other's), the character's level then, the strength its side will
-- have in the last fight (explorerPower) and those who go along, for the
-- list (JSON).
CREATE TABLE rift_trips (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  seed TEXT NOT NULL,
  level INTEGER NOT NULL,
  power INTEGER NOT NULL,
  party TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX rift_trips_level ON rift_trips (level);

-- The invasions, one an exploration at most: whose exploration, by whom, the
-- Polish day it counts to, whether it is a rewanż (outside the day's
-- limits), how many times stronger the Najeźdźca is than the side it meets
-- (invasionRatio), and the Najeźdźca as it was when it attacked (JSON: its
-- fighter and its look). Once the exploration has ended: who won ('target',
-- 'invader', or 'none' without a fight), the fight for its playback, what
-- each side gets and the toll (JSON), and when each of them has seen or
-- taken it. A Najeźdźca whose character is gone still fights.
CREATE TABLE invasions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  seed TEXT NOT NULL,
  invader_id INTEGER REFERENCES characters (id) ON DELETE SET NULL,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  revenge INTEGER NOT NULL DEFAULT 0,
  ratio REAL NOT NULL,
  invader TEXT NOT NULL,
  winner TEXT,
  settled_at INTEGER,
  fight TEXT,
  prize TEXT,
  invader_done_at INTEGER,
  target_done_at INTEGER
);
CREATE UNIQUE INDEX invasions_trip ON invasions (target_id, seed);
CREATE INDEX invasions_invader ON invasions (invader_id, day);
CREATE INDEX invasions_waiting ON invasions (target_id) WHERE settled_at IS NULL;
CREATE INDEX invasions_settled ON invasions (settled_at);
