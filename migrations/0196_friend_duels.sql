-- Pojedynki towarzyskie (1586; a player's idea the author took, 8.12.2026:
-- a duel with a friend just for fun, which both sides accept;
-- src/server/friend-duels.js). A challenge from one friend to another, and
-- once accepted the duel fought then by the Arena's rules, with its result
-- and log from the challenger's side (`fight` as JSON, as arena_fights keeps
-- it). `fought_at` NULL: the challenge still waits, until `hours` after
-- `created_at` (data/community.json, friends.duels). `seen`: whether the
-- challenger has seen the result; the one who accepts sees it at once.
-- Nothing else moves: no rating, no reward.
CREATE TABLE friend_duels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  challenger_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  rival_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  fought_at INTEGER,
  result TEXT,
  seed TEXT,
  fight TEXT,
  seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX friend_duels_challenger ON friend_duels (challenger_id, created_at);
CREATE INDEX friend_duels_rival ON friend_duels (rival_id, created_at);
