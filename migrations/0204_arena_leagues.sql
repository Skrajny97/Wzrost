-- The leagues of the Arena's week table (1707 B, 12.12.2026;
-- src/engine/pvp-arena.js, weekLeagues): the table splits by the
-- characters' level into leagues, League I (1) the highest levels, and a
-- frozen week's place is the one in its league, whose reward is that
-- league's share of the Punkty Systemu. The weeks frozen before keep no
-- league (NULL): one table, and the whole reward.
ALTER TABLE arena_weeks ADD COLUMN league INTEGER;
