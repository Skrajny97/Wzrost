-- The leagues of the Arena's duels and teams by fifty class levels, from Monday 4.01.2027 (the
-- author, 1.01.2027; DECISIONS.md, „Arena i ligi według ewolucji”): the class level a week counts
-- for a character, from its first fight of the week, beside week_level (0293). Null in the week that
-- is under way, cut by the characters' levels, which goes on and closes by them.
-- week_stage (0381) was for leagues by the stage of evolution, which no week was ever cut by.
ALTER TABLE arena_ratings ADD COLUMN week_class INTEGER;
ALTER TABLE team_arena_ratings ADD COLUMN week_class INTEGER;
