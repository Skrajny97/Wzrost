-- Szóste polowanie (the oak's privilege) taken after yesterday's five Szybkie
-- and Błyskawiczne polowania counted them as five of six and left one of each
-- (a player, 26.12.2026; huntsLeft in src/server/characters.js): whoever has
-- the privilege gets all six of both at once.
UPDATE characters SET quick_hunts = NULL, version = version + 1
WHERE quick_hunts IS NOT NULL AND json_valid(settlement)
  AND EXISTS (SELECT 1 FROM json_each(settlement, '$.oak.leaves') WHERE value = 'sixth-hunt');
