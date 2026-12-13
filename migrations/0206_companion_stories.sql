-- Each hired companion with a story of its own (#318, the author,
-- 13.12.2026: „Przycisk "Porozmawiaj ze wszystkimi" w Kwaterach nie
-- zapisuje odpowiednich rozmów towarzyszom z Kwater”): each candidate drew
-- its story by itself, so two hired could tell the same story word for word.
-- As ownStories in src/engine/companions.js does at the character's first
-- look: the later of two takes the next story none before it has, and tells
-- it from its first piece, its errand still before it (what it told of the
-- story it had, its errand and its memory of that errand go with that
-- story). 16 is the number of stories in data/settlement.json
-- (companions.talks.stories); the Kwatery have three beds at most, so a
-- character has at most three companions. Each character whose row changes
-- moves its version on, so a save from a request that read it before cannot
-- write the old story back.

-- The second companion, when its story is the first's.
UPDATE characters
SET settlement = json_set(
      json_remove(settlement, '$.companions[1].told', '$.companions[1].errand', '$.companions[1].recalled'),
      '$.companions[1].story',
      (json_extract(settlement, '$.companions[0].story') % 16 + 1) % 16
    ),
    version = version + 1
WHERE json_type(settlement, '$.companions') = 'array'
  AND json_array_length(settlement, '$.companions') >= 2
  AND json_extract(settlement, '$.companions[1].story') % 16 = json_extract(settlement, '$.companions[0].story') % 16;

-- The third, when its story is the first's or the second's (as the second
-- has it now): the next story after its own that neither has, one or two
-- further on.
UPDATE characters
SET settlement = json_set(
      json_remove(settlement, '$.companions[2].told', '$.companions[2].errand', '$.companions[2].recalled'),
      '$.companions[2].story',
      CASE
        WHEN (json_extract(settlement, '$.companions[2].story') % 16 + 1) % 16
          NOT IN (json_extract(settlement, '$.companions[0].story') % 16, json_extract(settlement, '$.companions[1].story') % 16)
          THEN (json_extract(settlement, '$.companions[2].story') % 16 + 1) % 16
        ELSE (json_extract(settlement, '$.companions[2].story') % 16 + 2) % 16
      END
    ),
    version = version + 1
WHERE json_type(settlement, '$.companions') = 'array'
  AND json_array_length(settlement, '$.companions') >= 3
  AND json_extract(settlement, '$.companions[2].story') % 16
    IN (json_extract(settlement, '$.companions[0].story') % 16, json_extract(settlement, '$.companions[1].story') % 16);
