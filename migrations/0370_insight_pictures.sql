-- The author's own pictures in „Autorski Wgląd”, sent from his phone (src/server/
-- insight-pictures.js; the author, 31.12.2026: „dodaj także opcję dodawania obrazków z
-- telefonu dla mnie do Autorskiego Wglądu w głosowania i w ogóle, żeby ludzie wiedzieli
-- później nad jakimi skórkami głosują”).
--
-- `id`: 32 random hex digits, the picture's address, which nobody can guess; its kind is
-- read from its first bytes. A vote names its pictures among its choices and over them,
-- a post those in insight_post_pictures, both as "phone/<id>-<width>x<height>". One that
-- nothing names for a day goes.
CREATE TABLE insight_pictures (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE insight_post_pictures (
  post_id INTEGER NOT NULL,
  place INTEGER NOT NULL,
  picture TEXT NOT NULL,
  PRIMARY KEY (post_id, place)
) WITHOUT ROWID;
