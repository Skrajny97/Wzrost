-- The rank "weteran" (the author, 28.12.2026: „Stwórz też rangę jak moderator "weteran" i
-- daj ją wszystkim graczom, którzy dalej są aktywni i grają najpóźniej od 19 listopada”):
-- a mark by the name and the tab "Weterani" in the chat (src/server/chat.js), with no power
-- of the moderation. Later the author gives it and takes it back in the author's panel.
ALTER TABLE users ADD COLUMN chat_veteran INTEGER NOT NULL DEFAULT 0;
-- An account made before 20 November 2026 began in Poland, in the game within the last week.
UPDATE users SET chat_veteran = 1
WHERE created_at < 1795129200000
  AND seen_at >= (CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400) * 1000
  AND EXISTS (SELECT 1 FROM characters WHERE characters.user_id = users.id);
