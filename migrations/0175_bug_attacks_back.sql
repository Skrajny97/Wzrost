-- The attacks of 30.11.2026 that took 0 HP because of the bug fixed in
-- 0.5.53 (DECISIONS.md, „Leczenie i powstanie Bestii według jej własnego
-- HP”; 1283, the author in the chat: „oddaj te ataki przecież to
-- oczywiste”): a creature healing each move (Serce Pnia, Wężowa Panna,
-- Rozgwiazda, Smocze Dziecię, Boża Krówka) or rising once (Kościej, Pycha)
-- did it by the whole guild's bar. The day's hits of 0 HP on such a Bestia
-- Gildii or strażnik of the Wyprawa Gildii are gone, so their characters
-- attack again before midnight; the Punkty Sławy and cards of those attacks
-- stay. Run on another day, it matches nothing.
DELETE FROM guild_beast_hits
WHERE day = '2026-11-30' AND damage = 0
  AND beast_id IN (SELECT id FROM guild_beasts WHERE monster_id IN ('heartwood', 'koschei', 'pride', 'snake-maiden', 'starfish', 'olm', 'ladybird'));
DELETE FROM guild_expedition_hits
WHERE day = '2026-11-30' AND damage = 0
  AND guardian_id IN (SELECT id FROM guild_expedition_guardians WHERE monster_id IN ('heartwood', 'koschei', 'pride', 'snake-maiden', 'starfish', 'olm', 'ladybird'));
