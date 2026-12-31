-- What the characters had done before the achievements of 0.8.114 began to count it,
-- as far as the base still remembers (DECISIONS.md, „Osiągnięcia: dużo wyższe progi i
-- dawne walki”). A player, 31.12.2026: no team fight won, though there had been many;
-- the author: „żeby sczytywało stare walki”. The Arena's team fights are kept 14 days,
-- the blows in the Leże Bestii, the help, the Próby and the Brama's trips since the
-- Monday before the last. Whatever has been counted since 0.8.114 stands in the same
-- rows, so each count becomes the greater of the two.
UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.teamWins', MAX(COALESCE(json_extract(feats, '$.teamWins'), 0), deeds.n))
FROM (SELECT attacker_id AS id, COUNT(*) AS n FROM team_arena_fights WHERE result = 'win' GROUP BY attacker_id) AS deeds
WHERE characters.id = deeds.id;

UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.beastHits', MAX(COALESCE(json_extract(feats, '$.beastHits'), 0), deeds.n))
FROM (SELECT character_id AS id, COUNT(*) AS n FROM guild_beast_hits GROUP BY character_id) AS deeds
WHERE characters.id = deeds.id;

UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.guildHelps', MAX(COALESCE(json_extract(feats, '$.guildHelps'), 0), deeds.n))
FROM (SELECT helper_id AS id, COUNT(*) AS n FROM guild_helps GROUP BY helper_id) AS deeds
WHERE characters.id = deeds.id;

UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.gateTrips', MAX(COALESCE(json_extract(feats, '$.gateTrips'), 0), deeds.n))
FROM (SELECT character_id AS id, COUNT(*) AS n FROM guild_five_members WHERE claimed_at IS NOT NULL GROUP BY character_id) AS deeds
WHERE characters.id = deeds.id;

-- Only the Próby that have brought their points of the Sława: the others are counted as
-- they do (fame.js, trialFame).
UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.trialsDone', MAX(COALESCE(json_extract(feats, '$.trialsDone'), 0), deeds.n))
FROM (SELECT t.character_id AS id, COUNT(*) AS n FROM guild_trials t JOIN fame_trials f ON f.trial_id = t.id WHERE t.state = 'done' AND t.character_id IS NOT NULL GROUP BY t.character_id) AS deeds
WHERE characters.id = deeds.id;
