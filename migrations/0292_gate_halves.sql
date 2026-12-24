-- Whether a chest of the Brama Wypraw was opened whole (the author,
-- 23.12.2026: „B: tak, każdy z nich dostanie brakującą połowę złota i
-- materiałów”). Until 0.8.64 a member who had not attacked the boss opened
-- half of its gold and materials; from then on every opening writes 1. A
-- row of before, and one the old code still writes between this migration
-- and the new code, has 0: when its character never attacked that boss, it
-- was a half, and the other half waits in the Brama (GATE_HALVES_SQL,
-- src/server/guild-gate.js) until the chest's own last day.
ALTER TABLE guild_expedition_chests ADD COLUMN whole INTEGER NOT NULL DEFAULT 0;
