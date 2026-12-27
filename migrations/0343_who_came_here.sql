-- When an account first came to this server (src/server/behind-door.js,
-- keepAccount): the author's counts and the new players' path on another server
-- than the game's own go by it, as the account itself may be older than the
-- server (src/server/author.js). NULL on the game's own server, where an
-- account is made, and for those that came before this was written down.
ALTER TABLE users ADD COLUMN came_at INTEGER;
