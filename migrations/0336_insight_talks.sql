-- The talks with the author and the votes of „Autorski Wgląd” (src/server/
-- insight-talks.js, insight-votes.js; DECISIONS.md, „Autorski Wgląd”; the
-- author, 26.12.2026: „coś w rodzaju małego wewnętrznego forum, z którego jako
-- pierwszego czerpałbym pomysły na nowe rzeczy” and „branie udziału w
-- głosowaniach przed wdrożeniem danych modułów”).
--
-- A topic: a player's idea ("ideas") or the author's announcement ("news").
-- Its posts are messages of the chat (chat_messages, the channel
-- "insight:<topic's id>"), as the comments of "Co nowego?" are, so the chat's
-- rules, silences, reports, hidden players and removals hold for them. The
-- topic keeps what its list shows, so the list reads no posts: its opening post
-- (`first_id`), how many there are after it (`answers`, those taken down with
-- their line too), the newest one, by which the list goes, and the newest of the
-- author's. `user_id` is the account that opened it, none once that account or
-- its character is gone. `hidden_at`: the opening post taken down by the
-- moderation or by the players' reports, and the topic with it.
-- AUTOINCREMENT, so no topic gets the posts of one removed before it.
CREATE TABLE insight_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  section TEXT NOT NULL CHECK (section IN ('ideas', 'news')),
  title TEXT NOT NULL,
  title_en TEXT,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  first_id INTEGER,
  answers INTEGER NOT NULL DEFAULT 0,
  last_id INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL,
  answered_id INTEGER,
  closed_at INTEGER,
  hidden_at INTEGER
);
CREATE INDEX insight_topics_list ON insight_topics (section, last_id) WHERE hidden_at IS NULL;
CREATE INDEX insight_topics_user ON insight_topics (user_id, created_at);
CREATE UNIQUE INDEX insight_topics_first ON insight_topics (first_id);

-- How far an account has read a topic: its newest post as it was last open.
CREATE TABLE insight_reads (
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL,
  post_id INTEGER NOT NULL,
  PRIMARY KEY (user_id, topic_id)
) WITHOUT ROWID;

-- What there was when an account last looked at each list: the newest message
-- at the ideas and at the announcements, the newest vote at the votes. `since`:
-- the newest message at its first look, so that what was written before it came
-- is not marked as new.
CREATE TABLE insight_looks (
  user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  since INTEGER NOT NULL,
  ideas INTEGER NOT NULL,
  news INTEGER NOT NULL,
  votes INTEGER NOT NULL
);

-- A vote of the author's: `choices` as JSON ([{ name, text, art }]), `english`
-- the same words in English ({ title, words, choices }) once the machine has
-- made them, and until when it goes on. One ballot an account, by the number of
-- the choice in that list, from 0.
CREATE TABLE insight_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  words TEXT NOT NULL,
  scene TEXT NOT NULL,
  choices TEXT NOT NULL,
  english TEXT,
  created_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL
);
CREATE INDEX insight_votes_end ON insight_votes (ends_at);

CREATE TABLE insight_ballots (
  vote_id INTEGER NOT NULL REFERENCES insight_votes (id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  choice INTEGER NOT NULL,
  voted_at INTEGER NOT NULL,
  PRIMARY KEY (vote_id, user_id)
) WITHOUT ROWID;
CREATE INDEX insight_ballots_user ON insight_ballots (user_id);
