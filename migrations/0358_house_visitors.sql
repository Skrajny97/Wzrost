-- Who has looked into a Chata (src/server/house-visitors.js): a character and a
-- house once, with the last time it came, noted once a Polish day. Of a house only
-- the last ones stay (data/house.json, visitors).
CREATE TABLE house_visitors (
  house_id INTEGER NOT NULL REFERENCES houses (character_id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  came_at INTEGER NOT NULL,
  PRIMARY KEY (house_id, character_id)
);
CREATE INDEX house_visitors_character ON house_visitors (character_id);
-- Since when there are visitors the host has not seen, null while there are none.
ALTER TABLE houses ADD COLUMN visited_at INTEGER;
