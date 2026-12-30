-- The Opiekun Grodu (src/server/guild-keeper.js; DECISIONS.md, „Opiekun Grodu”;
-- the author, 30.12.2026: „najlepiej by tych opiekunów było losowo kilkanaście i by
-- każda gildia na początku modułu miała jajko”), where GUILD_KEEPER is on.
--
-- A guild's Opiekun as it stood when it was last touched (`state`, JSON of
-- src/engine/keeper.js): what has fallen or grown since follows from the hours
-- passed. `kind` is in `state` too and stands here for the draw, which gives no two
-- guilds the same while there is a free one. `name` is the one the guild gave it.
-- `due_at` is the next moment something comes to it by itself (a new form, a rage,
-- its leaving). `event_done` is the window whose adventure was answered,
-- `tolled_at` when a rage last took the members' gold. `told` is the last thing its
-- members' phones heard of it ({ what, at, hungry }: of its hunger at most once a day).
-- `version` moves with every write, so of two at one moment the second is counted again.
CREATE TABLE guild_keepers (
  guild_id INTEGER PRIMARY KEY REFERENCES guilds (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT,
  state TEXT NOT NULL CHECK (json_valid(state)),
  due_at INTEGER,
  event_done TEXT,
  tolled_at INTEGER,
  told TEXT CHECK (told IS NULL OR json_valid(told)),
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX guild_keepers_by_due ON guild_keepers (due_at);

-- A character's helps: `kept` left at the moment `at`, a new one coming back every
-- few hours. They are its own, so a change of the guild brings no new ones.
-- `helped_at` its last help and `helps` how many in `week` (Monday's date), both for
-- `guild_id`. `toll`: what the last rage took from it, for its page.
CREATE TABLE guild_keeper_cares (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  guild_id INTEGER NOT NULL,
  kept INTEGER NOT NULL,
  at INTEGER NOT NULL,
  helped_at INTEGER,
  week TEXT NOT NULL,
  helps INTEGER NOT NULL DEFAULT 0,
  toll TEXT
);
CREATE INDEX guild_keeper_cares_by_guild ON guild_keeper_cares (guild_id, week);

-- The Sunday's fights (src/server/guild-keeper-week.js): a row for each pair of a
-- week (`week`: its Monday), drawn on Thursday; `rival_id` is none for a wild Opiekun
-- (`wild`: its kind and form). `result`, JSON: the sides as they fought and every turn.
CREATE TABLE guild_keeper_fights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  rival_id INTEGER,
  wild TEXT,
  seed TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  ended_at INTEGER,
  result TEXT,
  UNIQUE (week, guild_id)
);
CREATE INDEX guild_keeper_fights_by_rival ON guild_keeper_fights (rival_id);
CREATE INDEX guild_keeper_fights_open ON guild_keeper_fights (ends_at) WHERE ended_at IS NULL;

-- The members' duels for them, one row each.
CREATE TABLE guild_keeper_duels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  rival_id INTEGER NOT NULL,
  won INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX guild_keeper_duels_by_character ON guild_keeper_duels (character_id, week);
CREATE INDEX guild_keeper_duels_by_guild ON guild_keeper_duels (week, guild_id);

-- What a fight brought its guild (its Sława of the week, guild-fame.js), and the
-- chests of the members who helped or duelled that week.
CREATE TABLE guild_keeper_results (
  week TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  won INTEGER NOT NULL,
  fame INTEGER NOT NULL,
  PRIMARY KEY (week, guild_id)
);
CREATE TABLE guild_keeper_chests (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  week TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  won INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  opened_at INTEGER,
  PRIMARY KEY (character_id, week)
);
