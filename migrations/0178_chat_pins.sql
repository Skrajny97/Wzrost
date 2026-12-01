-- Przypięta wiadomość na czacie gildii (1.12.2026; a player: „Brakuje
-- opcji aby Lider i Vice gildii miał możliwość podwieszać wiadomości
-- bezpośrednio na czacie Gildii”, the author: „funkcja "Przypnij"”;
-- src/server/chat.js): the one message a guild's leader or a deputy pinned
-- over its channel, by the channel ("guild:<id>"), so pinning another
-- replaces it. It keeps a copy of the message's writer's name and its text,
-- as the channel keeps its last messages only and the pin outlives them;
-- `user_id` and `character_id` are the writer's, whose blocked messages a
-- reader does not see and whose removal takes the pin along, and
-- `pinned_by` the leader's or deputy's character that pinned it, `pinned_at`
-- when. A message taken down goes from the pin, and a guild gone takes it
-- along (guilds.js).
CREATE TABLE chat_pins (
  channel TEXT PRIMARY KEY,
  message_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  pinned_by INTEGER REFERENCES characters (id) ON DELETE SET NULL,
  pinned_at INTEGER NOT NULL
);
CREATE INDEX chat_pins_message ON chat_pins (message_id);
