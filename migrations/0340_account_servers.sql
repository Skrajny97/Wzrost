-- One account for all of the game's servers (src/server/door.js): on server 0,
-- the numbers of the others it has been to ("1"), where "Usuń konto" deletes it
-- first. NULL for none, which is everybody while there is no other server. Not
-- used in another server's own database.
ALTER TABLE users ADD COLUMN servers TEXT;
