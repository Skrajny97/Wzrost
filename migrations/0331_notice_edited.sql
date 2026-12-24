-- When the one who wrote an announcement on a guild's board last changed it
-- (src/server/chat.js, editNotice), or none: the board says so beside it.
ALTER TABLE chat_messages ADD COLUMN edited_at INTEGER;
