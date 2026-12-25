-- The gifts for the standings with the Bractwa, which the Teren Bractw gave to
-- whoever came there in its one evening in the game (25.12.2026), for
-- everybody else (the author, the same evening: „daj te podarunki wszystkim
-- pozostałym”): each character's standings and level as they are now, till it
-- takes the gifts in the Osada (giftsLeft in src/server/fresh-start.js). Not
-- for those who had them on the glade, nor for whoever is a stranger to all
-- four (50 points make the first standing, data/settlement.json).
CREATE TABLE standing_gifts (
  character_id INTEGER PRIMARY KEY,
  level INTEGER NOT NULL,
  reputation TEXT NOT NULL
);
INSERT INTO standing_gifts (character_id, level, reputation)
SELECT id, level, reputation FROM (
  SELECT id, level, COALESCE(json_extract(settlement, '$.before.reputation'), json_extract(settlement, '$.reputation')) AS reputation,
    COALESCE(json_extract(settlement, '$.before.paid'), json_extract(settlement, '$.gifted')) AS taken
  FROM characters WHERE json_valid(settlement)
)
WHERE taken IS NULL AND json_valid(reputation) AND EXISTS (SELECT 1 FROM json_each(reputation) WHERE value >= 50);
