-- The draw on the game's Discord server (the author, 10.12.2026: „Trzeba
-- też do oficjalnego Discorda dołączyć opcję codziennego losowania, które
-- będzie powodowało, że wygrany gracz w grze dostanie raz dziennie 60
-- Punktów Czasu, a raz tygodniowo to losowanie dawałoby 300 Punktów
-- Czasu”, „nie chciałbym tego ręcznie musieć robić” and „Ale chodzi by on
-- to klikał na discordzie to biorę udział poprzez jakiegoś bota”). The
-- game's bot posts each day's draw in the server's channel with a button,
-- a player clicks it, and at 20:00 (Polish time) the server draws the
-- winner; see src/server/discord.js.
--
-- A Discord account linked to an account of the game, one to one: the
-- prize goes to the character the account plays at the draw. A new link
-- of either takes the old one's place.
CREATE TABLE discord_links (
  discord_id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  linked_at INTEGER NOT NULL
);

-- The link the bot gives a player whose Discord account is not linked yet
-- (?discord= on the game's page), kept as its SHA-256 only, for 30 minutes.
CREATE TABLE discord_link_tokens (
  token_hash TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL,
  name TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- A day's draw: the date it is held on (Polish time) and its end, the
-- message with its button (posted_at once it stands in the channel), and
-- once drawn, how many took part and the seed, the message with the
-- winners (result_id) and announced_at once the draw's own message is
-- closed. busy_until: a minute's job writing to Discord for it, so two
-- never post the same message.
CREATE TABLE discord_draws (
  id INTEGER PRIMARY KEY,
  day TEXT NOT NULL UNIQUE,
  ends_at INTEGER NOT NULL,
  channel_id TEXT,
  message_id TEXT,
  posted_at INTEGER,
  drawn_at INTEGER,
  entries INTEGER,
  seed TEXT,
  result_id TEXT,
  announced_at INTEGER,
  busy_until INTEGER
);

-- A click of the button: one a day for a Discord account. Only the linked
-- ones take part in the draw.
CREATE TABLE discord_entries (
  draw_id INTEGER NOT NULL REFERENCES discord_draws (id),
  discord_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (draw_id, discord_id)
);

-- The winners: a day's (weekly 0) and, on a Sunday, the week's (weekly 1),
-- with the character that got the prize and its name then.
CREATE TABLE discord_wins (
  draw_id INTEGER NOT NULL REFERENCES discord_draws (id),
  weekly INTEGER NOT NULL CHECK (weekly IN (0, 1)),
  discord_id TEXT NOT NULL,
  character_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  points INTEGER NOT NULL,
  PRIMARY KEY (draw_id, weekly)
);
