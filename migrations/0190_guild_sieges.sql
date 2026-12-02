-- The Oblężenia Grodów (1376–1414; src/server/guild-siege.js, the engine's
-- guild-siege.js), only where GUILD_BOARD is on. Every row of a week (`week`:
-- its Monday's date, as the Próby's) stays until the week after it is
-- drawn, then goes, but the guilds' results stay a week longer, for the
-- Sława of the week before (guild-fame.js).

-- A week's draw (1378): its seed and the guilds drawn, in their order
-- ([{ id, name, tag }]); one row a week, so two draws at once make one.
CREATE TABLE guild_siege_weeks (
  week TEXT PRIMARY KEY,
  seed TEXT NOT NULL,
  guilds TEXT NOT NULL,
  drawn_at INTEGER NOT NULL
);

-- A siege: its week and part of it (`phase`), the guilds with their names
-- and tags as drawn, its seed, its first turn's start and number of turns;
-- the turns resolved (`turn`), the ring under attack (from 1), each
-- section's durability ({ id: 0–100 }), and once it ended its result
-- ('taken', 'held' or 'void'), the rings the attackers took and when.
CREATE TABLE guild_sieges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week TEXT NOT NULL,
  phase INTEGER NOT NULL,
  attacker_id INTEGER NOT NULL,
  attacker_name TEXT NOT NULL,
  attacker_tag TEXT NOT NULL,
  defender_id INTEGER NOT NULL,
  defender_name TEXT NOT NULL,
  defender_tag TEXT NOT NULL,
  seed TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  turns INTEGER NOT NULL,
  turn INTEGER NOT NULL DEFAULT 0,
  ring INTEGER NOT NULL DEFAULT 1,
  sections TEXT NOT NULL,
  result TEXT,
  rings_taken INTEGER,
  ended_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX guild_sieges_attacker ON guild_sieges (week, attacker_id);
CREATE UNIQUE INDEX guild_sieges_defender ON guild_sieges (week, defender_id);
CREATE INDEX guild_sieges_open ON guild_sieges (ended_at, starts_at);

-- A member's order of a turn (1377): one a turn, changed till its end; its
-- guild and side, section and way, and for scouting what the scout saw
-- (`seen`) when it was given.
CREATE TABLE guild_siege_orders (
  siege_id INTEGER NOT NULL,
  turn INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  side TEXT NOT NULL,
  section TEXT NOT NULL,
  way TEXT NOT NULL,
  seen INTEGER,
  at INTEGER NOT NULL,
  PRIMARY KEY (siege_id, turn, character_id)
);
CREATE INDEX guild_siege_orders_guild ON guild_siege_orders (siege_id, guild_id);

-- A machine or a fortification of a siege (1379 A): what its guild's
-- members donated to it, by resource ({ id: count }), and when it was built.
CREATE TABLE guild_siege_machines (
  siege_id INTEGER NOT NULL,
  machine TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  collected TEXT NOT NULL DEFAULT '{}',
  ready_at INTEGER,
  PRIMARY KEY (siege_id, machine)
);

-- A guild's champions for the Sala Narad's duels (1388 C), in their order
-- ([character ids]), as its leader or a deputy put them up last, and who
-- and when.
CREATE TABLE guild_siege_champions (
  siege_id INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  champions TEXT NOT NULL,
  set_by INTEGER NOT NULL,
  set_at INTEGER NOT NULL,
  PRIMARY KEY (siege_id, guild_id)
);

-- A resolved turn: the ring it was fought on and what came of it (JSON:
-- the sections' rows and clashes, or the Sala Narad's duels, with the
-- characters as they fought).
CREATE TABLE guild_siege_turns (
  siege_id INTEGER NOT NULL,
  turn INTEGER NOT NULL,
  ring INTEGER NOT NULL,
  results TEXT NOT NULL,
  resolved_at INTEGER NOT NULL,
  PRIMARY KEY (siege_id, turn)
);

-- The playback of a turn's fight (a clash or a duel, `number` in its
-- turn), gzipped JSON in base64, in Polish and, where English is on, in
-- English.
CREATE TABLE guild_siege_fights (
  siege_id INTEGER NOT NULL,
  turn INTEGER NOT NULL,
  number INTEGER NOT NULL,
  log TEXT NOT NULL,
  log_en TEXT,
  PRIMARY KEY (siege_id, turn, number)
);

-- What a siege brought each guild (1381 A): its side, the rings it took or
-- held and their Sława, counted in the guild's Sława of the week.
CREATE TABLE guild_siege_results (
  siege_id INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  week TEXT NOT NULL,
  side TEXT NOT NULL,
  rings INTEGER NOT NULL,
  fame INTEGER NOT NULL,
  PRIMARY KEY (siege_id, guild_id)
);
CREATE INDEX guild_siege_results_week ON guild_siege_results (week, guild_id);

-- The chests of a siege's fighter (1381 A): how many and what they held,
-- given at the siege's end.
CREATE TABLE guild_siege_chests (
  siege_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  chests INTEGER NOT NULL,
  gold INTEGER NOT NULL,
  system_points INTEGER NOT NULL,
  PRIMARY KEY (siege_id, character_id)
);
