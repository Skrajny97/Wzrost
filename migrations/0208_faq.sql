-- The FAQ (src/server/faq.js; the author, 22.12.2026: „wiele pytań się
-- powtarza”): the questions the players read, kept by the author in the
-- Panel autora. The starting ones come from data/faq.json (`origin`, the
-- question's id there), each put in once, the first time the list is read
-- after it came to the game; while the author has not rewritten it, its
-- `question` and `answer` are NULL and the game shows the data's own words,
-- in both languages. A question the author wrote or rewrote has its words
-- here, with its English made as an entry of "Co nowego?" gets it (NULL
-- until made). `topic` and `screen`: ids of data/faq.json. `position`: its
-- place in its topic. A deleted question stays as a mark (`deleted_at`), so
-- that a starting one does not come back. AUTOINCREMENT: a link to a deleted
-- question never opens a later one.
CREATE TABLE faq (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  origin TEXT UNIQUE,
  topic TEXT NOT NULL,
  position INTEGER NOT NULL,
  question TEXT,
  answer TEXT,
  question_en TEXT,
  answer_en TEXT,
  screen TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  edited_at INTEGER,
  deleted_at INTEGER
);
