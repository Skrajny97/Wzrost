-- 0.5.97 (2.12.2026): the Wieże go no higher than the class level (the
-- author: „trzeba zrobić że Wieże teraz maks do poziomu klasy”). A record
-- above it goes back to the highest floor the class level allows (floor 1 is
-- of level 50, so floor class_level - 49), in each tower (the author: „jeśli
-- ktoś wszedł wyżej to zresetuj mu postęp”). The chests and trophies taken
-- stay taken, so nothing is paid twice.
UPDATE characters
SET towers = json_set(towers, '$.best.solo', MAX(0, class_level - 49)), version = version + 1
WHERE towers IS NOT NULL AND json_valid(towers) AND json_extract(towers, '$.best.solo') > MAX(0, class_level - 49);

UPDATE characters
SET towers = json_set(towers, '$.best.party', MAX(0, class_level - 49)), version = version + 1
WHERE towers IS NOT NULL AND json_valid(towers) AND json_extract(towers, '$.best.party') > MAX(0, class_level - 49);
