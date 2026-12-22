-- The Brama Wypraw as a week of bosses (GUILD_GATE; the author, 22.12.2026;
-- src/server/guild-gate.js, src/engine/guild-gate.js). It keeps the tables
-- of the Wyprawa Gildii's route (0083), a boss as a guardian and its day as
-- its stage, so the Sława, the members' ranking, the Bohaterowie and the
-- Róg zbiórki count it as they count the route.
--
-- `gate`: 1 for a week of bosses, 0 for a route of minutes. A guild whose
-- route had come before the bosses were turned on walks it to the week's end.
ALTER TABLE guild_expeditions ADD COLUMN gate INTEGER NOT NULL DEFAULT 0;
-- The strength measured for each member a boss counts, as it came: JSON of
-- [character id, strength] pairs (gateMeasure). NULL for a route's guardian.
ALTER TABLE guild_expedition_guardians ADD COLUMN strengths TEXT;
