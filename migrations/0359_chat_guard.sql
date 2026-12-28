-- The automat that keeps the chat's rules (src/server/chat-guard.js; DECISIONS.md,
-- „Czat: automat, który pilnuje zasad”; the author, 28.12.2026).
--
-- Each text for other players it did not send: whose (the account, and the
-- character with its name then, which may be another server's), where it was to go
-- (a channel as in chat_messages), what is in it („hate”, „sex” or „threat”), the
-- text itself, and when. The rows go after 7 days (data/chat.json, guard.keepDays)
-- and with the account.
--
-- The one that silenced the account says until when (silenced_until): such rows
-- stand in the moderation's window until somebody has looked at them (looked_at). A
-- silence taken back as wrong (lifted_at, on every row of the account until then)
-- counts for nothing any more, nor do the attempts before it.
CREATE TABLE chat_refusals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  channel TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  silenced_until INTEGER,
  looked_at INTEGER,
  lifted_at INTEGER
);
CREATE INDEX chat_refusals_user ON chat_refusals (user_id, created_at);
CREATE INDEX chat_refusals_age ON chat_refusals (created_at);
CREATE INDEX chat_refusals_waiting ON chat_refusals (user_id) WHERE silenced_until IS NOT NULL AND looked_at IS NULL;

-- What the automat found in a message it hid for the moderation to look at
-- (src/server/chat-judge.js); null in a report of a player. Its report stands under
-- the writer's own number, as nobody reports a message of one's own.
ALTER TABLE chat_reports ADD COLUMN kind TEXT;
