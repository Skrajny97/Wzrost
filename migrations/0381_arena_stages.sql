-- The duels and the teams of the Arena by the stage of evolution (4022, 1.01.2027;
-- DECISIONS.md, „Arena i ligi według ewolucji”): the rivals come from the character's own
-- stage (src/server/arena-rivals.js), and a league holds one stage only
-- (src/server/arena-leagues.js). The cards stay as they are.
--
-- The stage a character's week counts, by which its league is told, beside the level
-- (week_level, 0293): the one it had at the fight that put it on that week's table, so
-- evolving in the week moves nobody to another league. 0 before the first evolution, 1 to
-- 5 by the form. None in the week under way: its leagues, set by the levels alone, stay as
-- they are to its end.
ALTER TABLE arena_ratings ADD COLUMN week_stage INTEGER;
ALTER TABLE team_arena_ratings ADD COLUMN week_stage INTEGER;

-- From the next week on `floors` in arena_leagues (0293) is a list of [stage, lowest
-- level] for the duels and the teams, League I (the highest stage and levels) first, and
-- only of the stages enough characters were at as the week began; an empty one where none
-- was. The cards' weeks and those cut before stay lists of levels.

-- The rivals offered before are drawn anew at the next look, as 0293 did.
UPDATE arena_ratings SET rivals = '[]';
UPDATE team_arena_ratings SET rivals = '[]';
