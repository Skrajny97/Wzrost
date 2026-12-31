-- The gear of a guild's Opiekunowie (src/server/guild-keeper.js; DECISIONS.md, „Opiekun
-- Grodu”; the author, 31.12.2026: „Trzeba też mieć możliwość rozwijania umiejętności i
-- ulepszania tych stworów”), where GUILD_KEEPER is on: JSON, each piece by its id with its
-- rank and what the members have given for the next one, { "plate": { "rank": 2, "gold":
-- 0, "resource": 0 } }. It stays with the guild when an Opiekun goes. What one of them has
-- learnt is in its own `state`.
ALTER TABLE guild_keepers ADD COLUMN gear TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(gear));
