-- What each member did for its guild before the card of a member began to keep it (0376,
-- guild_member_weeks; src/server/guild-deeds.js; DECISIONS.md, „Gildia: członkowie, karta
-- członka i własne rangi”), as far as the base still remembers.
--
-- Only the weeks the game has written the members' Sława of (guild_member_fame_weeks):
-- those are over, and it never comes back to them. The week going on, and the one before
-- while it waits to be written, still have their rows, and the game writes them itself as
-- each is over. So no week is counted twice. A row older than the character with its id is
-- of one removed since, and counts for nobody.

-- The helps with the Opiekun Grodu, written as they happen: its own row forgets a week at
-- the first help of the next one.
ALTER TABLE guild_member_weeks ADD COLUMN keeper INTEGER NOT NULL DEFAULT 0;

-- In which weeks a thing of the Skrzynia Gildii was put in, and how many pieces each time:
-- [[week, pieces], …]. Whoever takes its own thing back has put it in no more, in the week
-- in which it was counted. None for what lay there before, which was never counted.
ALTER TABLE guild_chest ADD COLUMN puts TEXT;

-- The Próby, from the Sława they brought: 10 for a trial, up to 14 a week (data/guilds.json,
-- `fame`).
INSERT INTO guild_member_weeks (guild_id, character_id, week, trials)
SELECT f.guild_id, f.character_id, f.week, f.trials / 10
FROM guild_member_fame f
WHERE f.character_id > 0 AND f.trials > 0
ON CONFLICT (guild_id, character_id, week) DO UPDATE SET trials = excluded.trials;

-- The help of the last week over, every one of them. Of the weeks before the base knows only
-- the Sława it brought, which stops at twenty a week where people give hundreds (697 the most
-- in the last week of December 2026), so those are not counted at all.
INSERT INTO guild_member_weeks (guild_id, character_id, week, help)
SELECT h.guild_id, h.helper_id, h.week, COUNT(*)
FROM guild_helps h JOIN characters c ON c.id = h.helper_id AND c.created_at <= h.created_at
WHERE h.week IN (SELECT week FROM guild_member_fame_weeks)
GROUP BY h.guild_id, h.helper_id, h.week
ON CONFLICT (guild_id, character_id, week) DO UPDATE SET help = excluded.help;

-- The Podbój, whose attacks are all still there, by the week of their Polish day.
INSERT INTO guild_member_weeks (guild_id, character_id, week, conquest)
SELECT a.guild_id, a.character_id, date(a.day, '-6 days', 'weekday 1') AS monday, COUNT(*)
FROM conquest_attacks a JOIN guilds g ON g.id = a.guild_id
  JOIN characters c ON c.id = a.character_id AND c.created_at <= a.at
WHERE date(a.day, '-6 days', 'weekday 1') IN (SELECT week FROM guild_member_fame_weeks)
GROUP BY a.guild_id, a.character_id, monday
ON CONFLICT (guild_id, character_id, week) DO UPDATE SET conquest = excluded.conquest;

-- The Leże Bestii, from the moment the bosses stood there (den_at), as the achievements
-- count it (0374). Their stages are those above 10 (GATE_STAGE).
INSERT INTO guild_member_weeks (guild_id, character_id, week, den, damage)
SELECT e.guild_id, h.character_id, e.week, COUNT(*), SUM(h.damage)
FROM guild_expeditions e JOIN guild_expedition_guardians s ON s.expedition_id = e.id AND s.stage > 10
  JOIN guild_expedition_hits h ON h.guardian_id = s.id AND h.created_at >= e.den_at
  JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at
WHERE e.week IN (SELECT week FROM guild_member_fame_weeks)
GROUP BY e.guild_id, h.character_id, e.week
ON CONFLICT (guild_id, character_id, week) DO UPDATE SET den = excluded.den, damage = excluded.damage;

-- The Brama Wypraw: the days on which it went out.
INSERT INTO guild_member_weeks (guild_id, character_id, week, gate)
SELECT m.guild_id, s.character_id, m.week, COUNT(DISTINCT s.day)
FROM guild_maps m JOIN guild_fives f ON f.map_id = m.id AND f.state <> 'waiting'
  JOIN guild_five_members s ON s.five_id = f.id
  JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at
WHERE m.week IN (SELECT week FROM guild_member_fame_weeks)
GROUP BY m.guild_id, s.character_id, m.week
ON CONFLICT (guild_id, character_id, week) DO UPDATE SET gate = excluded.gate;

-- The Oblężenia: its orders.
INSERT INTO guild_member_weeks (guild_id, character_id, week, siege)
SELECT o.guild_id, o.character_id, s.week, COUNT(*)
FROM guild_sieges s JOIN guild_siege_orders o ON o.siege_id = s.id
  JOIN characters c ON c.id = o.character_id AND c.created_at <= o.at
WHERE s.week IN (SELECT week FROM guild_member_fame_weeks)
GROUP BY o.guild_id, o.character_id, s.week
ON CONFLICT (guild_id, character_id, week) DO UPDATE SET siege = excluded.siege;

-- Since which day each of them is counted, for „Od początku” on the card: the first row
-- there is, or today where there is none yet, by the Polish clock (of a winter). The
-- Laboratorium's donations have been written down by member since version 0.3.4
-- (13.11.2026), in the middle of their first week; the chest's moves and the helps with the
-- Opiekun Grodu are from now on.
INSERT INTO server_settings (key, value)
SELECT 'guild_card_since', json_object(
  'den', COALESCE((SELECT MIN(h.day) FROM guild_expeditions e JOIN guild_expedition_guardians s ON s.expedition_id = e.id AND s.stage > 10
    JOIN guild_expedition_hits h ON h.guardian_id = s.id AND h.created_at >= e.den_at), today),
  'trials', COALESCE((SELECT MIN(week) FROM guild_member_fame WHERE trials > 0), today),
  'conquest', COALESCE((SELECT MIN(day) FROM conquest_attacks), today),
  'gate', COALESCE((SELECT MIN(s.day) FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id AND f.state <> 'waiting'), today),
  'siege', COALESCE((SELECT date(MIN(at) / 1000, 'unixepoch', '+1 hour') FROM guild_siege_orders), today),
  'gifts', COALESCE((SELECT CASE MIN(week) WHEN '2026-11-09' THEN '2026-11-13' ELSE MIN(week) END FROM guild_seat_donations), today),
  'help', COALESCE((SELECT MIN(week) FROM guild_helps), today),
  'chest', today,
  'keeper', today
) FROM (SELECT date('now', '+1 hour') AS today);
