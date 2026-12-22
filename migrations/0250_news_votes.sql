-- The players' word on the bigger changes (src/server/news.js; the author's
-- 3169–3172, 22.12.2026). An entry of "Co nowego?" the author marks as a
-- bigger change (`big`) has a name, a picture of the game (`art`, one of
-- data/news.json, arts), the question the game asks once about it, and the
-- author's answer pinned over the comments, each with its English. A vote is
-- one row an account and entry: 1 a thumb up, -1 a thumb down, 0 one taken
-- back, which stays so that a change has its pace, with the character's
-- level as it voted. The comments are messages of the chat (chat_messages,
-- the channel "news:<entry's id>").
ALTER TABLE news ADD COLUMN big INTEGER NOT NULL DEFAULT 0;
ALTER TABLE news ADD COLUMN name TEXT;
ALTER TABLE news ADD COLUMN name_en TEXT;
ALTER TABLE news ADD COLUMN art TEXT;
ALTER TABLE news ADD COLUMN question TEXT;
ALTER TABLE news ADD COLUMN question_en TEXT;
ALTER TABLE news ADD COLUMN answer TEXT;
ALTER TABLE news ADD COLUMN answer_en TEXT;
ALTER TABLE news ADD COLUMN answered_at INTEGER;

CREATE TABLE news_votes (
  news_id INTEGER NOT NULL REFERENCES news (id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  vote INTEGER NOT NULL CHECK (vote IN (-1, 0, 1)),
  level INTEGER NOT NULL,
  voted_at INTEGER NOT NULL,
  PRIMARY KEY (news_id, user_id)
);
CREATE INDEX news_votes_user ON news_votes (user_id);

-- The last entry whose question the account was asked in the game, and when.
ALTER TABLE users ADD COLUMN news_asked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN news_asked_at INTEGER;
