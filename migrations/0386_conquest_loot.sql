-- The loot of Podbój for the taking, the hours and the attacks (4032-A, accepted by the
-- author on 1.01.2027; src/server/conquest.js, src/engine/conquest.js; DECISIONS.md,
-- „Podbój: łup już za samo zdobycie”), from 0.8.124.
--
-- A member has one chest for each kind of territory, gathered of the rows of
-- conquest_chests it has not opened yet. What a row is of:
--   'hold': a hold that ended, as until now: the member's hours in it and the bonus;
--   'taking': a territory taken, given to every member there is then, its Polish `day` (three
--     a day bring it at most, each of another kind);
--   'attack': an attack of the member's own, won or lost.
-- Of the last two `hours` is 0 and held_from is held_to, the moment. `loot`: how many hours
-- of the territory's loot the row is worth. NULL in the rows written till now: such a hold
-- is worth what it would bring by the new rule, never less than by the old (conquestWorth).
ALTER TABLE conquest_chests ADD COLUMN source TEXT NOT NULL DEFAULT 'hold';
ALTER TABLE conquest_chests ADD COLUMN loot REAL;
ALTER TABLE conquest_chests ADD COLUMN day TEXT;
CREATE INDEX conquest_chests_takings ON conquest_chests (character_id, day) WHERE source = 'taking';

-- Whether the loot of a territory's taking was given as it was taken. 0 for a hold begun till
-- now: its members get that loot with the hours, as it ends.
ALTER TABLE conquest_territories ADD COLUMN looted INTEGER NOT NULL DEFAULT 0;
