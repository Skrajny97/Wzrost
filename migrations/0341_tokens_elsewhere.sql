-- The purchases in Google Play and at Apple that another of the game's servers
-- has taken, by their number there (src/server/money-together.js). Kept in the
-- game's own database, where each of the servers asks before it takes one, so a
-- purchase is credited once whichever server the phone gives it to. Empty while
-- there is no other server, and in another server's own database.
CREATE TABLE tokens_elsewhere (
  token TEXT PRIMARY KEY,
  server TEXT NOT NULL,
  taken_at INTEGER NOT NULL
) WITHOUT ROWID;
