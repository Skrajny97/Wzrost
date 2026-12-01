-- Nowe drużyny (1.12.2026; DECISIONS.md, „Nowe drużyny: każdy wyrusza sam z
-- kopiami pozostałych”; src/server/parties.js): every member sets out alone
-- with copies of the others, and the Karczma's mercenaries are gone.
--
-- The boon of a party event (party-events.js) is the character's own now,
-- for its next party trip, JSON { haste, xp, gold } shares, taken as it sets
-- out; NULL for none. A party's boon waiting goes to each of its members,
-- and the party's column stays empty from now on.
ALTER TABLE characters ADD COLUMN party_boon TEXT;
UPDATE characters SET party_boon = (SELECT p.boon FROM party_members m JOIN parties p ON p.id = m.party_id WHERE m.character_id = characters.id)
  WHERE id IN (SELECT m.character_id FROM party_members m JOIN parties p ON p.id = m.party_id WHERE p.boon IS NOT NULL);
UPDATE parties SET boon = NULL WHERE boon IS NOT NULL;

-- Najemnicy (the plan 1286, point 7): a service hired and under way pays its
-- whole fee now, as its close in the Karczma would have paid it (the gold
-- the hirer paid at the start, kept with the service: options.hired.gold),
-- and every offer and service ends. The hirers' explorations under way go
-- on to their ends with the mercenary beside them, as they set out (their
-- own options.partners).
UPDATE characters
  SET gold = gold + (SELECT COALESCE(SUM(json_extract(a.options, '$.hired.gold')), 0) FROM activities a WHERE a.character_id = characters.id AND a.kind = 'mercenary' AND json_extract(a.options, '$.hired') IS NOT NULL),
      version = version + 1
  WHERE id IN (SELECT character_id FROM activities WHERE kind = 'mercenary' AND json_extract(options, '$.hired') IS NOT NULL);
DELETE FROM activities WHERE kind = 'mercenary';
