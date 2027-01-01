-- What a point of each statistic gives after an evolution has changed
-- (DECISIONS.md, „Główna statystyka daje najwięcej”), and with it the advice
-- of „Rozdaj według klasy” for the forms that live by damage: everybody past
-- the first evolution gets a Zwój Niepamięci, to give the points out anew
-- free, whenever they like (as 0296 did).
UPDATE characters SET oblivion_scrolls = oblivion_scrolls + 1 WHERE role IN ('player', 'aside') AND evolution IS NOT NULL;
