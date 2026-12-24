-- The Mapa za Bramą (GUILD_MAP; src/server/guild-map.js; DECISIONS.md, „Mapa
-- za Bramą”). A guild's map of a week, made at the first look at it: the day
-- it starts on (0 Monday), its bands of class levels and the map as the
-- engine drew it (guildMap).
CREATE TABLE guild_maps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id INTEGER NOT NULL,
  week TEXT NOT NULL,
  starts INTEGER NOT NULL,
  land_id TEXT NOT NULL,
  bands TEXT NOT NULL,
  map TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (guild_id, week)
);

-- What the server keeps of a place (its id on the map; a door of the Serce:
-- 100 and its band): how strong its creatures are, measured as its first
-- five sets out, when the guild's deed there was done or the door fell, and
-- the Sława that brought.
CREATE TABLE guild_map_places (
  map_id INTEGER NOT NULL,
  place INTEGER NOT NULL,
  strength REAL,
  done_at INTEGER,
  fame INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (map_id, place)
);

-- The fives: waiting for people until `leaves_by`, on the road until
-- `back_at` ("road"), and home. How it ended (`won`, 0 or 1) is settled as it
-- sets out, from the copies of those who went (`crew`) and `seed`, and told
-- only once it is home; `deed`: what it did there then ("guild", "chest", or
-- null for nothing).
CREATE TABLE guild_fives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  map_id INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  place INTEGER NOT NULL,
  band INTEGER NOT NULL,
  day TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'road', 'home')),
  created_at INTEGER NOT NULL,
  leaves_by INTEGER NOT NULL,
  left_at INTEGER,
  back_at INTEGER,
  seed TEXT,
  strength REAL,
  crew TEXT,
  won INTEGER,
  deed TEXT
);
CREATE INDEX guild_fives_map ON guild_fives (map_id, state);
CREATE INDEX guild_fives_due ON guild_fives (state, leaves_by, back_at);

-- Who sat down in them: one character in one five a day, and on Sunday one
-- more at a door of the Serce (`door`), and one account at most once in a
-- five, whatever the taps; with its vote and when it opened its chests.
CREATE TABLE guild_five_members (
  five_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  door INTEGER NOT NULL DEFAULT 0,
  vote TEXT NOT NULL CHECK (vote IN ('guild', 'chest')),
  sat_at INTEGER NOT NULL,
  claimed_at INTEGER,
  PRIMARY KEY (five_id, character_id),
  UNIQUE (character_id, day, door),
  UNIQUE (five_id, user_id)
);

-- The great chests opened: one a character and week, whatever its guild; kept
-- for good, as the gifts count them (data/guilds.json `map.gifts`).
CREATE TABLE guild_map_chests (
  character_id INTEGER NOT NULL,
  week TEXT NOT NULL,
  map_id INTEGER NOT NULL,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (character_id, week)
);
