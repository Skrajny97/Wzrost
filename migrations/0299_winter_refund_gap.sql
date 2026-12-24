-- The winter set given back once more, for the few minutes between 0298 and the
-- version that came with it (24.12.2026): who took the 24th window then, on the
-- version before, got neither the points nor the question of 3441 A. The same
-- change as 0298, for the characters with all 24 windows and no refund kept;
-- the game itself keeps one (even of no points) with the 24th window since
-- 0.8.70, so nobody gets it twice.
UPDATE characters
SET system_points = system_points + back.points,
    winter = json_set(winter, '$.refunded', json_object('period', '2026-12', 'points', back.points, 'early', json('true'))),
    version = version + 1
FROM (
  SELECT id,
    CASE WHEN frame = last OR (background = frame + 1 AND background = last) OR (aura = frame + 1 AND aura = last) OR (background = frame + 1 AND aura = background + 1) THEN 0 ELSE 300 END
    + CASE WHEN background = last OR (aura = background + 1 AND aura = last) THEN 0 ELSE 150 END
    + CASE WHEN aura = last THEN 0 ELSE 500 END AS points
  FROM (
    SELECT id, frame, background, aura, MAX(frame, background, aura) AS last
    FROM (
      SELECT c.id,
        (SELECT MIN(o.key) FROM json_each(c.cosmetics, '$.owned') AS o WHERE o.value = 'frame-szron') AS frame,
        (SELECT MIN(o.key) FROM json_each(c.cosmetics, '$.owned') AS o WHERE o.value = 'bg-szczodre') AS background,
        (SELECT MIN(o.key) FROM json_each(c.cosmetics, '$.owned') AS o WHERE o.value = 'aura-sniezyca') AS aura
      FROM characters AS c
      WHERE json_valid(c.winter) AND json_valid(c.cosmetics)
        AND json_extract(c.winter, '$.period') = '2026-12'
        AND json_extract(c.winter, '$.refunded') IS NULL
        AND (SELECT COUNT(DISTINCT w.value) FROM json_each(c.winter, '$.taken') AS w) = 24
    )
    WHERE frame IS NOT NULL AND background IS NOT NULL AND aura IS NOT NULL
  )
) AS back
WHERE characters.id = back.id;
