-- The place of the brotherhoods (the Bractwa module, behind BROTHERHOODS;
-- src/engine/brotherhood-place.js): a character's four huts with their
-- rooms, people and hearts and the oak's boughs, as JSON (`state`). A table
-- of its own, as a character's row has no room for more columns in one
-- answer of D1. `version` moves with every write, so a place computed from
-- one read earlier never lands on one that changed meanwhile
-- (src/server/brotherhood-place.js).
CREATE TABLE brotherhood_places (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
