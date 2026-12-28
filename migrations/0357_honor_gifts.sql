-- The Punkty Czasu for the Honor (data/invasions.json, honorGifts): up to how much
-- Honor the character has taken them. Whoever has some Honor already takes those too.
ALTER TABLE rifts ADD COLUMN honor_taken INTEGER NOT NULL DEFAULT 0;
