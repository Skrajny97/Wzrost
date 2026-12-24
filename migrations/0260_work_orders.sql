-- The queue of orders in the Profesje (accepted by the author on 22.12.2026,
-- 3139-3143 and the look 3197): works of a character and of each of its
-- Awatary Systemu one after another. The work under way stays where it was
-- (activities, avatar_activities, avatar2_activities); here are, for each
-- worker (0 the character, 1 the Awatar, 2 the second Awatar), the orders
-- waiting for their turn (started_at null) and those that ended while a next
-- one began, which wait for their report (started_at and ends_at set).
-- `span` is how long an order runs, in ms; what it takes is taken as it is
-- added and kept in `options`, as a work under way keeps it. The seed is an
-- order's own from the moment it is added. src/server/work-orders.js.
CREATE TABLE work_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  worker INTEGER NOT NULL,
  kind TEXT NOT NULL,
  region_id TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  span INTEGER NOT NULL,
  seed TEXT NOT NULL,
  options TEXT NOT NULL DEFAULT '{}',
  added_at INTEGER NOT NULL,
  started_at INTEGER,
  ends_at INTEGER
);
CREATE INDEX work_orders_character ON work_orders (character_id, worker, id);

-- The places a character bought for its queues (3143 A: five instead of
-- three for 500 Punkty Systemu, then eight for another 500), once and for
-- good, a row for each step, so the same step is never paid twice. A table
-- of its own as queue_space (0199) is one: a character's row has no room
-- for more columns in one answer of D1.
CREATE TABLE work_places (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  step INTEGER NOT NULL,
  bought_at INTEGER NOT NULL,
  PRIMARY KEY (character_id, step)
);
