-- Niebo życzeń (src/server/newyear.js): the fireworks characters light over
-- the Osada on 31 December and 1 January, one a character a day, which
-- everybody sees in one sky: the wish it was given, its place in the sky
-- (0 to 100 across and down) and when it went up. What a character lit
-- itself, and its wish's premium, stand in characters.winter.
CREATE TABLE newyear_fireworks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  character_id INTEGER NOT NULL,
  wish TEXT NOT NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX newyear_fireworks_at ON newyear_fireworks (at);
CREATE INDEX newyear_fireworks_character ON newyear_fireworks (character_id);
