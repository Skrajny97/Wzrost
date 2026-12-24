-- Every visit to the Arena asks each of its three tables of ratings whether
-- anyone is still in a season gone by (catchUp in src/server/pvp-arena.js and
-- the like), and read each whole for it (24.12.2026, tools/latency-census.mjs:
-- two thousand million rows a day).
CREATE INDEX IF NOT EXISTS arena_ratings_season ON arena_ratings (season);
CREATE INDEX IF NOT EXISTS card_arena_ratings_season ON card_arena_ratings (season);
CREATE INDEX IF NOT EXISTS team_arena_ratings_season ON team_arena_ratings (season);
