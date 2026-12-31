-- The guild's people (GUILD_PEOPLE; DECISIONS.md, „Gildia: członkowie, karta członka i
-- własne rangi”; the author, 31.12.2026: „zróbmy dodatkowo możliwość tworzenia rang w
-- gildii”, and a player's card of a member's activity; 4008–4013).

-- The ranks. One of the guild's own has a name and a wax seal; a row with `standing`
-- ('deputy', 'member' or 'novice') holds the rights the leader gave a rank every guild
-- has, in place of the usual ones. `rights`: a JSON list of ids (data/guilds.json,
-- `people.rights`). The leader may do everything and has no row.
CREATE TABLE guild_ranks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id INTEGER NOT NULL REFERENCES guilds (id) ON DELETE CASCADE,
  standing TEXT,
  name TEXT,
  name_key TEXT,
  seal TEXT,
  rights TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX guild_ranks_standing ON guild_ranks (guild_id, standing) WHERE standing IS NOT NULL;
CREATE UNIQUE INDEX guild_ranks_name ON guild_ranks (guild_id, name_key) WHERE name_key IS NOT NULL;
CREATE UNIQUE INDEX guild_ranks_seal ON guild_ranks (guild_id, seal) WHERE seal IS NOT NULL;

-- Whose rank is one of the guild's own: its `role` stays 'member'.
ALTER TABLE guild_members ADD COLUMN rank_id INTEGER;

-- Each rank given, for the last things on a member's card: the rank's name as it was.
CREATE TABLE guild_rank_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX guild_rank_log_member ON guild_rank_log (guild_id, character_id, id);

-- What a member did for its guild in a week: the things the sources forget. The chest's
-- moves are written as they happen; the rest of a week once, as it is over, beside the
-- Sława of its members (guild_member_fame).
CREATE TABLE guild_member_weeks (
  guild_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  week TEXT NOT NULL,
  den INTEGER NOT NULL DEFAULT 0,
  damage INTEGER NOT NULL DEFAULT 0,
  trials INTEGER NOT NULL DEFAULT 0,
  conquest INTEGER NOT NULL DEFAULT 0,
  gate INTEGER NOT NULL DEFAULT 0,
  siege INTEGER NOT NULL DEFAULT 0,
  help INTEGER NOT NULL DEFAULT 0,
  chest_put INTEGER NOT NULL DEFAULT 0,
  chest_took INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, character_id, week)
);
