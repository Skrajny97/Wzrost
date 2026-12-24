-- The week of bosses in the Leże Bestii (GUILD_DEN; src/server/guild-gate.js,
-- guild-beast.js; DECISIONS.md, „Leże Bestii: tydzień bossów”): when the
-- guild's week was first looked at with the bosses standing there. From then
-- on the week's Skrzynia Bestii counts the bosses beaten in it, and its
-- bosses give the Leże's Sława; a week without it is counted as before.
ALTER TABLE guild_expeditions ADD COLUMN den_at INTEGER;
