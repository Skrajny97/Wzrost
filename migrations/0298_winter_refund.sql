-- The winter set bought for Punkty Systemu before the last window of Szczodre
-- Gody gave it for nothing (the author, 24.12.2026: „jeśli ktoś kupił
-- wcześniej Zimowy zestaw za Punkty Systemu a jednak był pełne 24 dni i
-- dostałby go za darmo to należy się tej osobie zwrot Punktów Systemu w
-- wartości oryginalnej”): the characters that took the 24th window before
-- 0.8.70, which gives the points back with it (winterRefund,
-- src/engine/winter.js). No purchase kept its price or its day until then, but
-- the window wrote the pieces still missing at the end of the cosmetics owned,
-- side by side and always in one order (the frame, the background, the aura),
-- so a piece out of that order was surely bought: it comes back at its whole
-- price (300, 150 and 500). `early` marks every such character: of the pieces
-- in that order it cannot be told whether they were bought.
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
