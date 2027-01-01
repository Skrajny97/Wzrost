-- The achievements for attacks in the Leże Bestii stood still since the week of bosses
-- moved there (GUILD_DEN, 24.12.2026): only an attack on the Bestia of before was
-- counted among the character's feats (`beastHits`). From this version each attack on a
-- boss of the Leże counts (attackGate, guild-gate.js), and here those the base still
-- keeps are added: of this week and the last one, from the moment the bosses stood in
-- the Leże (den_at). None of them has been counted anywhere, so they come on top.
UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.beastHits', COALESCE(json_extract(feats, '$.beastHits'), 0) + deeds.n)
FROM (SELECT h.character_id AS id, COUNT(*) AS n
  FROM guild_expedition_hits h
  JOIN guild_expedition_guardians g ON g.id = h.guardian_id
  JOIN guild_expeditions e ON e.id = g.expedition_id
  JOIN characters c ON c.id = h.character_id
  WHERE e.den_at IS NOT NULL AND h.created_at >= e.den_at AND h.created_at >= c.created_at
  GROUP BY h.character_id) AS deeds
WHERE characters.id = deeds.id;
