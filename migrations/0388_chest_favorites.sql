-- A star on an item in the Skrzynia Konta (a player's idea the author passed on, 1.01.2027;
-- src/server/chest.js; DECISIONS.md, „Gwiazdka w Skrzyni Konta”): „Wyjmij wszystko” leaves it in
-- the chest. It is the account's, as the chest is, and goes when the item does.
ALTER TABLE chest_items ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0;
