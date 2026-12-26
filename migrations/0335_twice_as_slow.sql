-- The levels take twice the XP from now on, and some parts of the game open at
-- higher levels (the author, 26.12.2026; DECISIONS.md, „Dwa razy wolniejsze
-- poziomy i ograniczenia poziomów na serwerze 0”; data/pace.json, server 0).
-- No character loses anything by it.
--
-- 1. What it has gathered toward its next level grows as that level's need
--    did, so each bar stays at the same share of its level: not at all up to
--    the 4th level of the character and the 10th of the class, by the whole
--    factor from the 10th and from the 18th, by equal steps between (xpToNext
--    and classXpToNext in src/engine/progression.js). 2.0 is the `factor` of
--    server 0: a change of it before this goes out changes both
--    (test/pace-old.test.js holds them together).
-- 2. So do the minutes of work toward the next level of each profession, whose
--    levels take twice the work.
-- 3. The level it has today is kept in its small settings (`prefs`), so that
--    whatever was open to it at that level stays open for good
--    (src/server/kept.js). Below the 10th level nothing was that opens later
--    now.
--
-- With `version`, so that a request which had read the character before writes
-- nothing over this.
UPDATE characters SET
  xp = CAST(ROUND(xp * pow(2.0, min(1.0, max(0.0, (level - 4) / 6.0)))) AS INTEGER),
  class_xp = CAST(ROUND(class_xp * pow(2.0, min(1.0, max(0.0, (class_level - 10) / 8.0)))) AS INTEGER),
  professions = CASE WHEN json_valid(professions) AND NOT EXISTS (SELECT 1 FROM json_each(characters.professions) WHERE type <> 'object') THEN (
    SELECT json_group_object(key, json_set(value, '$.xp', COALESCE(json_extract(value, '$.xp'), 0) * 2)) FROM json_each(characters.professions)
  ) ELSE professions END,
  prefs = CASE WHEN level >= 10 THEN json_set(CASE WHEN json_valid(prefs) THEN prefs ELSE '{}' END, '$.kept', level) ELSE prefs END,
  version = version + 1;
