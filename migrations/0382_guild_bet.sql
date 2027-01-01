-- The guild's weekly bet with the Czart in its Kącina (GUILD_BET; src/server/guild-bet.js;
-- src/engine/guild-bet.js; DECISIONS.md, „Zakład z Czartem”; the author, 30.12.2026).

-- A guild's bet of a week (`week`: its Monday). `contract`: data/guilds.json, `bet` („herbs-easy”);
-- `part`, one signer's part in the deed's pieces (minutes for hours), and `bonus`, in percent,
-- stay as they were when the contract was laid on the table, whatever the data says later.
-- `state`: 'open' from Monday to Thursday, 'running' from Friday to Sunday, then 'won' or
-- 'lost'; 'void' where too few signed, whose stakes went back.
-- The catch is drawn on Friday, as the bet begins (`began_at`), and there is nothing of it
-- here before: `goal`, `catch`, `toll` (not counted of each signer) and `cap` (the most
-- counted of each) come with it. `done`: what was counted in all as the bet ended
-- (`ended_at`), and `fame` the guild's Sława for it in the week `fame_week`.
-- A bet won outlives its guild, for as long as one of its signers has gold to claim.
CREATE TABLE guild_bets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id INTEGER NOT NULL,
  week TEXT NOT NULL,
  contract TEXT NOT NULL,
  part INTEGER NOT NULL,
  bonus INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'running', 'won', 'lost', 'void')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  catch TEXT,
  goal INTEGER,
  toll INTEGER NOT NULL DEFAULT 0,
  cap INTEGER,
  done INTEGER,
  fame INTEGER NOT NULL DEFAULT 0,
  fame_week TEXT,
  began_at INTEGER,
  ended_at INTEGER,
  UNIQUE (guild_id, week)
);
CREATE INDEX guild_bets_by_state ON guild_bets (state);
CREATE INDEX guild_bets_by_fame ON guild_bets (fame_week);

-- Who signed it: once a week, in whatever guild. `stake` left the purse in the very batch
-- that wrote the row. What the character has done of the bet's deed (`deed`) from Friday to
-- Sunday: all of it (`total`), and of that on the Sunday, between 16:00 and midnight, on
-- Trudne or Piekielne explorations, on Piekielne ones. The bet's catch says which of them
-- counts, so a deed of Friday's first moments is in its place whatever is drawn after it.
-- `seen_at`: when it first saw the catch; `settled_at`: when its gold went back to it or was
-- claimed, once. A character that is gone leaves the part it took on, and nobody's claim.
CREATE TABLE guild_bet_signers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bet_id INTEGER NOT NULL REFERENCES guild_bets (id) ON DELETE CASCADE,
  character_id INTEGER REFERENCES characters (id) ON DELETE SET NULL,
  week TEXT NOT NULL,
  deed TEXT NOT NULL,
  stake INTEGER NOT NULL CHECK (stake > 0),
  total INTEGER NOT NULL DEFAULT 0,
  sunday INTEGER NOT NULL DEFAULT 0,
  evening INTEGER NOT NULL DEFAULT 0,
  hard INTEGER NOT NULL DEFAULT 0,
  hell INTEGER NOT NULL DEFAULT 0,
  signed_at INTEGER NOT NULL,
  seen_at INTEGER,
  settled_at INTEGER,
  UNIQUE (character_id, week)
);
CREATE INDEX guild_bet_signers_by_bet ON guild_bet_signers (bet_id);

-- The members' votes for the contract of a week to come (`week`: that week's Monday), each
-- changed as its member likes until that week begins.
CREATE TABLE guild_bet_votes (
  guild_id INTEGER NOT NULL,
  week TEXT NOT NULL,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  contract TEXT NOT NULL,
  voted_at INTEGER NOT NULL,
  PRIMARY KEY (guild_id, week, character_id)
);

-- The last week in which a character opened the bet's page, for the dot on the Kącina.
CREATE TABLE guild_bet_looks (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  week TEXT NOT NULL
);
