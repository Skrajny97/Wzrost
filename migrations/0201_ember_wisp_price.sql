-- Chowaniec: Ognisty ognik for 800 Punktów Systemu (the author, 11.12.2026:
-- „Ognisty ognik powinien być za 800 Punktów Systemu”; in 0.7.8 it cost
-- 1000). Each character that bought it gets the 200 back, as for the Błędny
-- ognik in 0153: it is never given otherwise, only bought in the Sklep
-- Systemu (src/server/cosmetics.js). The version moves on, so a save from a
-- request that read the character before this cannot write over the points.
UPDATE characters SET system_points = system_points + 200, version = version + 1
WHERE EXISTS (SELECT 1 FROM json_each(characters.cosmetics, '$.owned') WHERE value = 'ember-wisp');
