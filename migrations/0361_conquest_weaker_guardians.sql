-- The guardians of the Podbój fall to about as many attacks as a territory of another guild
-- takes (0.8.103; the author, 29.12.2026: „Strażnicy Podboju nie mogą być tak silni, skoro
-- graczy tak łatwo tłuc”; conquest.kinds in data/guilds.json, DECISIONS.md). The bars the
-- guilds began since 0.8.95, when the guardians got their hardest, shrink by as much as the
-- new ones, what is knocked off kept as the same part of the bar.
UPDATE conquest_bars
SET max_hp = MAX(1, CAST(ROUND(max_hp * 0.08 / 0.7) AS INTEGER)),
    hp = CASE WHEN hp > 0 THEN MAX(1, CAST(ROUND(hp * 0.08 / 0.7) AS INTEGER)) ELSE 0 END
WHERE created_at >= 1798380000000
  AND territory_id IN (SELECT id FROM conquest_territories WHERE kind IN ('forest', 'quarry', 'lake', 'fields'));
UPDATE conquest_bars
SET max_hp = MAX(1, CAST(ROUND(max_hp * 0.12) AS INTEGER)),
    hp = CASE WHEN hp > 0 THEN MAX(1, CAST(ROUND(hp * 0.12) AS INTEGER)) ELSE 0 END
WHERE created_at >= 1798380000000
  AND territory_id IN (SELECT id FROM conquest_territories WHERE kind IN ('treasury', 'obelisk'));
UPDATE conquest_bars
SET max_hp = MAX(1, CAST(ROUND(max_hp * 0.17 / 1.3) AS INTEGER)),
    hp = CASE WHEN hp > 0 THEN MAX(1, CAST(ROUND(hp * 0.17 / 1.3) AS INTEGER)) ELSE 0 END
WHERE created_at >= 1798380000000
  AND territory_id IN (SELECT id FROM conquest_territories WHERE kind IN ('mine', 'forge', 'altar'));
