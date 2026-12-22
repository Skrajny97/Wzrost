-- The iPhones that take the game's notifications in its app (stage 3;
-- src/server/apns.js), beside the browsers' push_subscriptions: the address
-- Apple gives the app for this phone, and whether Apple sends to it through
-- its test server (`sandbox`, a build from Xcode). A phone belongs to the
-- account last signed in on it, and goes with the account.
CREATE TABLE apns_devices (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  sandbox INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX apns_devices_user ON apns_devices (user_id);
