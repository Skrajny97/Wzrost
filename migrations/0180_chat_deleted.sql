-- A message its writer took down (1.12.2026; the author: „Potrzebujemy
-- możliwości usuwania wiadomości na czacie”; src/server/chat.js,
-- deleteChat): when the writer deleted it, or NULL. Such a message is hidden
-- as one the moderation takes down (hidden_at), so the pages that show it
-- drop it at their next asking; this marks whose decision it was: its
-- reports still wait for the moderation, which sees it as deleted by its
-- writer, and the moderation's "keep" closes them without bringing the
-- message back.
ALTER TABLE chat_messages ADD COLUMN deleted_at INTEGER;
