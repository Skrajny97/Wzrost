-- The echo from the Szczelina (the author, 1.01.2027: „3 - A i B”; src/server/invasions.js;
-- DECISIONS.md, „Najazdy dla najsilniejszych”): whom nobody has invaded for a whole day meets, at the end
-- of an exploration, the echo of another player about as strong as its side.
--
-- From when on an exploration that ends has one: a day after the last fight at the end of one, or after the
-- Szczelina was opened. And how strong the character is alone on the one scale of all levels
-- (invasionStrength), written down as it sets out on an exploration, so the database finds the nearest
-- without reading anybody's gear: none yet for whoever has not set out since.
ALTER TABLE rifts ADD COLUMN echo_from INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rifts ADD COLUMN strength REAL;
-- The same of the side that explores, in its last fight; none for an exploration that will not have one
-- (a faint, a retreat) or that set out before this.
ALTER TABLE rift_trips ADD COLUMN strength REAL;
-- Whose echo it was that a row's last fight was fought with (its `invader_id` is empty then, as nobody
-- invaded); empty for an invasion.
ALTER TABLE invasions ADD COLUMN echo INTEGER;

-- From the last fight or the opening as they were, and never at the end of an exploration under way now,
-- which has no strength written down.
UPDATE rifts SET echo_from = MAX(
  COALESCE(changed_at, chosen_at) + 86400000,
  COALESCE((SELECT MAX(settled_at) FROM invasions WHERE target_id = rifts.character_id AND winner IN ('target', 'invader')), 0) + 86400000,
  COALESCE((SELECT ends_at FROM activities WHERE character_id = rifts.character_id AND kind = 'hunt'), 0) + 1);
