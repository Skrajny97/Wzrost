-- The Sklep Systemu's Rozszerzenia (1633 A, 1634 A; the author, 10.12.2026:
-- rozszerzenie Skrzyni Konta od 20. poziomu i Plecaka, każde za 1000
-- Punktów Systemu), each bought once and for good: the Większy Plecak of
-- a character (bag_space, a row for each character who bought it) and the
-- Większa Skrzynia Konta of an account, bought by any of its characters
-- for all of them (users.chest_space). How many places each adds and what
-- it costs is in data/cosmetics.json (space); src/server/cosmetics.js,
-- buySpace.
--
-- The bag's is a table of its own, not a column of characters: the card
-- another player sees reads every column of a character and four of its
-- account (characterProfile), 100 columns with the 96 of characters, and
-- D1 answers no more than 100 (SQLITE_MAX_COLUMN). A row goes with its
-- character (characterRemoval), as the database gives a removed
-- character's id to a new one.
CREATE TABLE bag_space (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  bought_at INTEGER NOT NULL
);
ALTER TABLE users ADD COLUMN chest_space INTEGER NOT NULL DEFAULT 0 CHECK (chest_space IN (0, 1));
