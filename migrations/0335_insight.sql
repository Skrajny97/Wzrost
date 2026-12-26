-- „Autorski Wgląd” (src/server/insight.js; DECISIONS.md, „Autorski Wgląd”;
-- the author, 26.12.2026): the accounts that have ever had it, since when, and
-- until when it works. The row stays after it ends: who once had it reads the
-- talks with the author and writes no more (3601 A).
CREATE TABLE insight_members (
  user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  since INTEGER NOT NULL,
  paid_until INTEGER NOT NULL
);
