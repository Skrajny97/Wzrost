-- The Brama Wypraw with teams, roles and a leader (GUILD_TEAMS;
-- src/server/guild-teams.js; DECISIONS.md, „Mapa za Bramą: drużyny z rolami,
-- dowódcą i własną wyprawą”). A guild's standing teams, from week to week,
-- until the last of their people leaves: who leads one, when who asked to
-- join comes in and it next sets out by itself (`due_at`), and its chance of
-- winning as last counted (guild-teams.js), with what it was counted from.
CREATE TABLE guild_teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id INTEGER NOT NULL,
  leader_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  due_at INTEGER NOT NULL,
  chance INTEGER,
  chance_of TEXT
);
CREATE INDEX guild_teams_guild ON guild_teams (guild_id);
CREATE INDEX guild_teams_due ON guild_teams (due_at);

-- Who is in them: a character in one team, and one account at most once in a
-- team, whatever the taps. Who sits in which seat comes from their classes in
-- the order they joined (teamSeats in the engine).
CREATE TABLE guild_team_members (
  character_id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  joined_at INTEGER NOT NULL,
  UNIQUE (team_id, user_id)
);

-- Who asked to join, until the leader answers or the day ends.
CREATE TABLE guild_team_requests (
  team_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL,
  asked_at INTEGER NOT NULL,
  PRIMARY KEY (team_id, character_id)
);
CREATE INDEX guild_team_requests_character ON guild_team_requests (character_id);

-- A guild's week of teams, beside its map of the week (0301), which stays as it
-- is for the fives that set out by it: its road, the same for every team
-- (teamRoad), made when the teams came (`road_at`); when they all strike the
-- boss in the Serce (`heart_at`), and how that ended (`heart`: null until then).
ALTER TABLE guild_maps ADD COLUMN road TEXT;
ALTER TABLE guild_maps ADD COLUMN road_at INTEGER;
ALTER TABLE guild_maps ADD COLUMN heart_at INTEGER;
ALTER TABLE guild_maps ADD COLUMN heart TEXT;

-- A team's trips are fives of their own (0301), so the chests, the fights to
-- play back, the Sława and whoever did something for the guild that week
-- count them as before. Their `place`, theirs alone: 1000, ten times the
-- team and which of the road's places it is (0 the first); 999 its fight in
-- the Serce. A five that set out by the old rules has its team here too, and
-- keeps its place on the map.
ALTER TABLE guild_fives ADD COLUMN team_id INTEGER;
CREATE INDEX guild_fives_team ON guild_fives (team_id, map_id);

-- What a character drew for the boss beaten, to show it again.
ALTER TABLE guild_five_members ADD COLUMN reward TEXT;
