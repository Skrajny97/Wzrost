-- Podbój, the Ziemie Niczyje of the new Gildia (1415–1428; src/server/conquest.js,
-- src/engine/conquest.js; DECISIONS.md, "Nowa Gildia: Podbój"), where
-- CONQUEST is on.
--
-- A territory: a copy of one of the nine kinds (data/guilds.json conquest.kinds),
-- the System's (guild_id NULL: its guardian keeps it) or a guild's since
-- `since`, until `ends_at` (24 h, 1428 B), shielded until `shield_until`
-- after it changed hands (1426 A). `tenure` grows every time it changes
-- hands or comes back to the System: the guardian's bars, the attacks, the
-- defenders and the echoes broken belong to one tenure. Its id is never
-- given again (a copy the map no longer needs goes), so nothing of a copy
-- gone counts for another.
CREATE TABLE conquest_territories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  copy INTEGER NOT NULL,
  tenure INTEGER NOT NULL DEFAULT 1,
  guild_id INTEGER,
  since INTEGER NOT NULL,
  ends_at INTEGER,
  shield_until INTEGER,
  UNIQUE (kind, copy)
);

-- A guild's own bar of a free territory's guardian (1425 A): sized when the
-- guild first strikes it, from its active members and their level then.
CREATE TABLE conquest_bars (
  territory_id INTEGER NOT NULL,
  tenure INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  level INTEGER NOT NULL,
  members INTEGER NOT NULL,
  max_hp INTEGER NOT NULL,
  hp INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (territory_id, tenure, guild_id)
);

-- A Podbój attack: a blow on a guardian's bar ("strike" or "undercut", its
-- damage) or a duel with a defender's echo ("duel", its result). The day's
-- attacks of a character are counted from these (3 a Polish day), and the
-- Skrzynia Sławy counts one as something done for the guild.
CREATE TABLE conquest_attacks (
  id INTEGER PRIMARY KEY,
  character_id INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  territory_id INTEGER NOT NULL,
  tenure INTEGER NOT NULL,
  kind TEXT NOT NULL,
  damage INTEGER NOT NULL DEFAULT 0,
  defender_id INTEGER,
  result TEXT,
  day TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX conquest_attacks_day ON conquest_attacks (character_id, day);
CREATE INDEX conquest_attacks_tenure ON conquest_attacks (territory_id, tenure, guild_id);
CREATE INDEX conquest_attacks_guild ON conquest_attacks (guild_id, at);

-- The echoes that defend a held territory in its tenure: three members of
-- its guild, in their order (1426 A).
CREATE TABLE conquest_defenders (
  territory_id INTEGER NOT NULL,
  tenure INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  place INTEGER NOT NULL,
  PRIMARY KEY (territory_id, tenure, character_id)
);

-- An echo broken by a challenging guild in a tenure, and who broke it.
CREATE TABLE conquest_breaks (
  territory_id INTEGER NOT NULL,
  tenure INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  defender_id INTEGER NOT NULL,
  breaker_id INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (territory_id, tenure, guild_id, defender_id)
);

-- A member's chest of a hold that ended (1424 A): the hours it was in the
-- guild while the guild held the territory, and whether the bonus of 12
-- hours in a row came with them. What it holds is drawn as it opens, at
-- the character's level then, and kept with it.
CREATE TABLE conquest_chests (
  id INTEGER PRIMARY KEY,
  character_id INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  copy INTEGER NOT NULL,
  hours REAL NOT NULL,
  bonus INTEGER NOT NULL DEFAULT 0,
  held_from INTEGER NOT NULL,
  held_to INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  opened_at INTEGER,
  contents TEXT
);
CREATE INDEX conquest_chests_character ON conquest_chests (character_id, opened_at);
