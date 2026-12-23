-- The leagues of the Arena's three week tables, the duels', the teams' and
-- the cards' (src/server/arena-leagues.js, src/engine/arena-leagues.js), as
-- narrow as the players of the week allow; before, only the duels had them,
-- four equal parts of the table (0204_arena_leagues.sql).
--
-- The leagues of a week of one Arena ('duels', 'teams' or 'cards'): the
-- lowest level of each as a JSON list, League I (the highest levels) first,
-- the last always 1. Set at the week's first request, for the whole week; a
-- league may only be cut further when enough characters came to it. A frozen
-- week without a row here had the four old leagues, or none.
CREATE TABLE arena_leagues (
  arena TEXT NOT NULL,
  week TEXT NOT NULL,
  floors TEXT NOT NULL,
  PRIMARY KEY (arena, week)
);

-- The level a character's week counts, by which its league is told: the one
-- it had at the fight that put it on that week's table, so a level gained in
-- the week moves nobody to another league. The week under way counts the
-- levels of now.
ALTER TABLE arena_ratings ADD COLUMN week_level INTEGER;
ALTER TABLE team_arena_ratings ADD COLUMN week_level INTEGER;
ALTER TABLE card_arena_ratings ADD COLUMN week_level INTEGER;
UPDATE arena_ratings SET week_level = (SELECT level FROM characters WHERE id = character_id) WHERE week IS NOT NULL;
UPDATE team_arena_ratings SET week_level = (SELECT level FROM characters WHERE id = character_id) WHERE week IS NOT NULL;
UPDATE card_arena_ratings SET week_level = (SELECT level FROM characters WHERE id = character_id) WHERE week IS NOT NULL;

-- A frozen week's league of the teams and the cards, as the duels' weeks
-- have it (0204): the place is the one in that league. The weeks frozen
-- before keep none (NULL): one table, and the whole reward.
ALTER TABLE team_arena_weeks ADD COLUMN league INTEGER;
ALTER TABLE card_arena_weeks ADD COLUMN league INTEGER;

-- The rivals of the teams and the cards come from near levels now, as the
-- duels' (src/server/arena-rivals.js): those offered before are drawn anew
-- at the next look.
UPDATE team_arena_ratings SET rivals = '[]';
UPDATE card_arena_ratings SET rivals = '[]';
