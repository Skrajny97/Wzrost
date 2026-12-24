-- The statistics and the forms anew (DECISIONS.md, „Statystyki i balans raz a
-- porządnie”): what „Rozdaj według klasy” suggests changed for many, so
-- everybody past the level of the free reset gets a Zwój Niepamięci, to give
-- the points out anew free, whenever they like.
UPDATE characters SET oblivion_scrolls = oblivion_scrolls + 1 WHERE role IN ('player', 'aside') AND level > 20;
