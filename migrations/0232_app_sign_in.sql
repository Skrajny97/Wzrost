-- Signing in inside the iPhone app (stage 3; src/server/app-sign-in.js,
-- src/server/apple.js). Google refuses an app's own page, so the app opens
-- the phone's browser and gets back a one-time code: app_sign_ins keeps, by
-- the code's hash, who Google said it was, for a minute at most and until
-- the first use. `challenge` is the hash of a secret only that app has.
-- `kind` 'apple' keeps the numbers (nonces) of Apple's tokens already used,
-- so none signs in twice.
CREATE TABLE app_sign_ins (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  sub TEXT,
  email TEXT,
  challenge TEXT,
  ref TEXT,
  expires_at INTEGER NOT NULL
);
CREATE INDEX app_sign_ins_expiry ON app_sign_ins (expires_at);

-- Apple's own number of the player, as google_sub is Google's, and what
-- Apple gives to end the link when the account goes (its refresh token).
ALTER TABLE users ADD COLUMN apple_sub TEXT;
ALTER TABLE users ADD COLUMN apple_token TEXT;
CREATE UNIQUE INDEX users_apple_sub ON users (apple_sub);

-- The links to end at Apple of accounts already deleted: Apple may not
-- answer at that moment, and the account goes at once either way.
CREATE TABLE apple_revocations (
  token TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL
);
