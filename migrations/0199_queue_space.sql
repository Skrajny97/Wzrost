-- The Sklep Systemu's Dłuższa kolejka budowy (the author, 10.12.2026:
-- „Dodaj też opcję rozszerzenia kolejki budowy do 5 w Obozie za 500
-- Punktów Systemu”), bought once and for good by a character for its own
-- Obóz: a row for each character who bought it, as bag_space (0197). How
-- many builds it adds and what it costs is in data/cosmetics.json (space);
-- src/server/cosmetics.js, buySpace.
--
-- A table of its own for the reason bag_space is one: a character's card
-- reads every column of characters and D1 answers no more than 100. A row
-- goes with its character (characterRemoval), as the database gives a
-- removed character's id to a new one.
CREATE TABLE queue_space (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  bought_at INTEGER NOT NULL
);
