-- The private messages a character wrote (conversationsOf in
-- src/server/chat.js): without this one the list of its conversations was
-- found among all it ever wrote, on every channel, at each look at the chat.
-- Those written to it have chat_messages_private (0043).
CREATE INDEX chat_messages_private_from ON chat_messages (character_id, recipient_id, id) WHERE recipient_id IS NOT NULL;
