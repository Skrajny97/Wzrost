-- The choice of the server and what an account takes between them
-- (src/server/servers.js, door.js, insight-guests.js).
--
-- On server 0: the server the account chose last ("0", "1"), NULL before it
-- chose any, which is everybody while there is no other server.
ALTER TABLE users ADD COLUMN server TEXT;
-- The Punkty Systemu that waited for the account's first character and went to
-- another server with it, all together: on server 0 those sent, on the other
-- those that came, so what is told twice is given once.
ALTER TABLE users ADD COLUMN points_there INTEGER NOT NULL DEFAULT 0;
-- The talks with the author are server 0's for every server. A post in the
-- name of a character of another one says which: its number there and when it
-- was made, as the numbers of the deleted ones are given again. NULL for every
-- other message.
ALTER TABLE chat_messages ADD COLUMN guest TEXT;
-- Those characters: on server 0 their looks, for the bust by their posts; on
-- their own server what was told of them last, so that a new name, new looks or
-- a character deleted is told once.
CREATE TABLE insight_guests (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  appearance TEXT,
  skin TEXT,
  evolution TEXT,
  cosmetics TEXT
) WITHOUT ROWID;
