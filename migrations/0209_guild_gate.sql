-- The Brama Wypraw as a week of bosses (GUILD_GATE; the author, 22.12.2026;
-- src/server/guild-gate.js, src/engine/guild-gate.js). It keeps the tables
-- of the Wyprawa Gildii's route (0083), a boss as a guardian, so the Sława,
-- the members' ranking, the Bohaterowie and the Róg zbiórki count it as
-- they count the route. The bosses' stages are 11 to 17, the route's 1 to
-- 7, so the week the bosses come in keeps the route's guardians that fell,
-- with their chests and their Sława, beside them.
--
-- `gate_at`: when the week became one of bosses, NULL while it is a route
-- of minutes. `starts`: the day of the week (0 Monday) its bosses start on,
-- above 0 only in the week they first came to the game.
ALTER TABLE guild_expeditions ADD COLUMN gate_at INTEGER;
ALTER TABLE guild_expeditions ADD COLUMN starts INTEGER NOT NULL DEFAULT 0;
-- The strength measured for each member a boss counts, as it came: JSON of
-- [character id, strength] pairs (gateMeasure). NULL for a route's guardian.
ALTER TABLE guild_expedition_guardians ADD COLUMN strengths TEXT;
