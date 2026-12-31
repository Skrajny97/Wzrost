-- The Nocna straż and the generations of the Opiekunowie Grodu (src/server/
-- guild-keeper-night.js; DECISIONS.md, „Opiekun Grodu”, 17–18; the author accepted both
-- on 31.12.2026), where GUILD_KEEPER is on.
--
-- A guild's night: `night` its date, `week` its Monday, `waves` how many its Opiekun
-- drove back and `result`, JSON, who stood and every wave with its blows (to watch it);
-- none where nobody stood guard, as with an egg or in a rage. The rows of the weeks
-- before the last go.
CREATE TABLE guild_keeper_nights (
  guild_id INTEGER NOT NULL REFERENCES guilds (id) ON DELETE CASCADE,
  night TEXT NOT NULL,
  week TEXT NOT NULL,
  at INTEGER NOT NULL,
  waves INTEGER NOT NULL,
  result TEXT CHECK (result IS NULL OR json_valid(result)),
  PRIMARY KEY (guild_id, night)
);
CREATE INDEX guild_keeper_nights_by_week ON guild_keeper_nights (week);

-- The loot of those who helped that day, taken by themselves; what is in it follows
-- from the waves, the character's level and its seed.
CREATE TABLE guild_keeper_loot (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  night TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  waves INTEGER NOT NULL,
  at INTEGER NOT NULL,
  taken_at INTEGER,
  PRIMARY KEY (character_id, night)
);
CREATE INDEX guild_keeper_loot_by_time ON guild_keeper_loot (at);

-- The best guilds of a week, by their best night, with the Sława it brought them
-- (guild-fame.js).
CREATE TABLE guild_keeper_places (
  week TEXT NOT NULL,
  guild_id INTEGER NOT NULL,
  place INTEGER NOT NULL,
  waves INTEGER NOT NULL,
  fame INTEGER NOT NULL,
  PRIMARY KEY (week, guild_id)
);

-- `record`: the most waves the guild has driven back in a night. `old`, JSON: the
-- Opiekun the guild has let go, who guards the gród until the young one is grown
-- ({ kind, name, path, growth }). `raised`, JSON: those who have gone, the first first
-- ([{ kind, name, at }]).
ALTER TABLE guild_keepers ADD COLUMN record INTEGER NOT NULL DEFAULT 0;
ALTER TABLE guild_keepers ADD COLUMN old TEXT CHECK (old IS NULL OR json_valid(old));
ALTER TABLE guild_keepers ADD COLUMN raised TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(raised));
