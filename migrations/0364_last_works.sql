-- „Powtórz ostatnie” in the Profesje (src/server/last-work.js; the author,
-- 29.12.2026) from the first day: what each worker does as the version comes,
-- or what it has in its queue, stands as its last work, as keepWork writes it
-- from now on. Of a queue the order added last, else the work under way, else
-- the one that ended last. A setting (`set`) is not repeated, and items made
-- at the character's own level keep no level.
WITH works AS (
  SELECT character_id, worker, kind, minutes, options, 1 AS turn, id FROM work_orders WHERE started_at IS NOT NULL
  UNION ALL SELECT character_id, 0, kind, minutes, options, 2, 0 FROM activities
  UNION ALL SELECT character_id, 1, kind, minutes, options, 2, 0 FROM avatar_activities
  UNION ALL SELECT character_id, 2, kind, minutes, options, 2, 0 FROM avatar2_activities
  UNION ALL SELECT character_id, worker, kind, minutes, options, 3, id FROM work_orders WHERE started_at IS NULL
), asked AS (
  SELECT works.character_id, works.worker, works.turn, works.id,
    CASE
      WHEN works.kind IN ('minerals', 'cultivation') THEN json_object('kind', works.kind, 'minutes', works.minutes)
      WHEN NOT json_valid(works.options) THEN NULL
      WHEN works.kind = 'herbs' THEN json_object('kind', works.kind, 'minutes', works.minutes, 'herbs', json(json_extract(works.options, '$.herbs')))
      WHEN works.kind = 'fish' THEN json_object('kind', works.kind, 'minutes', works.minutes, 'fish', json(json_extract(works.options, '$.fish')))
      WHEN works.kind = 'crops' THEN json_object('kind', works.kind, 'minutes', works.minutes, 'plots', json(json_extract(works.options, '$.plots')))
      WHEN works.kind IN ('potions', 'dishes') THEN json_object('kind', works.kind, 'recipe', json_extract(works.options, '$.recipe'), 'count', json_extract(works.options, '$.count'))
      WHEN works.kind = 'items' AND json_type(works.options, '$.scroll') IS NOT NULL THEN
        json_object('kind', works.kind, 'scroll', CASE json_type(works.options, '$.scroll') WHEN 'text' THEN json_extract(works.options, '$.scroll') ELSE json('true') END, 'count', json_extract(works.options, '$.count'))
      WHEN works.kind = 'items' OR (works.kind = 'jewels' AND json_type(works.options, '$.set') IS NULL) THEN
        json_remove(
          json_object('kind', works.kind, 'base', json_extract(works.options, '$.base'), 'rarity', json_extract(works.options, '$.rarity'), 'level', json_extract(works.options, '$.level'), 'count', json_extract(works.options, '$.count')),
          CASE WHEN json_extract(works.options, '$.level') IS NULL OR json_extract(works.options, '$.level') = c.level THEN '$.level' ELSE '$.none' END
        )
    END AS work
  FROM works JOIN characters c ON c.id = works.character_id
), placed AS (
  SELECT character_id, worker, work, ROW_NUMBER() OVER (PARTITION BY character_id, worker ORDER BY turn DESC, id DESC) AS place FROM asked WHERE work IS NOT NULL
)
UPDATE characters SET prefs = json_set(CASE WHEN json_valid(prefs) THEN prefs ELSE '{}' END, '$.works', json(found.works))
FROM (SELECT character_id, json_group_object('w' || worker, json(work)) AS works FROM placed WHERE place = 1 GROUP BY character_id) AS found
WHERE characters.id = found.character_id;
