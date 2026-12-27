-- One set of rules for every fight (the author, 26.12.2026: „wszystko musi być
-- takie samo wszędzie”): from the 75th level on a character has more HP, by a
-- table of its level (balance.statRule.hpGrowth), and the creatures of that
-- level strike as many times harder, so an exploration goes as before. The HP
-- kept in points grows here by the same table, so that nobody wakes up wounded
-- by it: between two levels of the table straight from the one to the other,
-- as curveAt in src/engine/formulas.js. Nobody has more than its most
-- (currentHp in src/server/characters.js), so one at full HP stays at full HP.
-- What is kept as a share of the HP (the Labirynt's day) stays as it is, and
-- the companions keep none: they set out whole.
CREATE TABLE hp_grown AS
  SELECT id AS character_id,
    CASE
      WHEN level <= 100 THEN 1.0 + 0.2 * (level - 75) / 25
      WHEN level <= 150 THEN 1.2 + 0.4 * (level - 100) / 50
      WHEN level <= 200 THEN 1.6 + 0.6 * (level - 150) / 50
      WHEN level <= 250 THEN 2.2 + 0.8 * (level - 200) / 50
      WHEN level <= 300 THEN 3.0 + 1.0 * (level - 250) / 50
      WHEN level <= 400 THEN 4.0 + 1.0 * (level - 300) / 100
      WHEN level <= 500 THEN 5.0 + 0.5 * (level - 400) / 100
      ELSE 5.5
    END AS times
  FROM characters
  WHERE level > 75;
CREATE UNIQUE INDEX hp_grown_character ON hp_grown (character_id);

-- Each character whose row changes moves its version on, so a save from a
-- request that read it before cannot write the old HP back.
UPDATE characters
SET hp = CAST(ROUND(hp * g.times) AS INTEGER), version = version + 1
FROM hp_grown AS g
WHERE characters.id = g.character_id;

-- An exploration under way: the HP it set out with, and the exploration as it
-- was simulated then (0195): its end is the character's HP after its report.
UPDATE activities
SET hp_at_start = CAST(ROUND(hp_at_start * g.times) AS INTEGER)
FROM hp_grown AS g
WHERE activities.character_id = g.character_id;

UPDATE hunt_runs
SET hunt = json_set(
      hunt,
      '$.hpStart', CAST(ROUND(json_extract(hunt, '$.hpStart') * g.times) AS INTEGER),
      '$.hpEnd', CAST(ROUND(json_extract(hunt, '$.hpEnd') * g.times) AS INTEGER),
      '$.maxHp', CAST(ROUND(json_extract(hunt, '$.maxHp') * g.times) AS INTEGER)
    )
FROM hp_grown AS g
WHERE hunt_runs.character_id = g.character_id
  AND json_type(hunt, '$.hpEnd') = 'integer';

-- Podbój: a defender's bar is the HP on its card (0211), and its attackers
-- have the HP of the new table.
UPDATE conquest_defenders
SET card_hp = CAST(ROUND(card_hp * g.times) AS INTEGER)
FROM hp_grown AS g
WHERE conquest_defenders.character_id = g.character_id
  AND card_hp IS NOT NULL;

UPDATE conquest_defender_bars
SET max_hp = CAST(ROUND(max_hp * g.times) AS INTEGER), hp = CAST(ROUND(hp * g.times) AS INTEGER)
FROM hp_grown AS g
WHERE conquest_defender_bars.defender_id = g.character_id;

DROP TABLE hp_grown;
