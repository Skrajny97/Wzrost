-- „Autorski Wgląd” (src/server/insight.js; DECISIONS.md, „Autorski Wgląd”;
-- the author, 26.12.2026): the accounts that have ever had it, since when, and
-- until when it works. The row stays after it ends: who once had it reads the
-- talks with the author and writes no more (3601 A). Counted anew from the
-- passes and the renewals below with each change of them
-- (src/server/insight-pass.js), and gone with the last pass taken back.
CREATE TABLE insight_members (
  user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  since INTEGER NOT NULL,
  paid_until INTEGER NOT NULL
);

-- What each payment gave: a time in which the pass works and `days` daily
-- portions of Punkty Systemu, of which `claimed` are taken. The payment is
-- a row of the ledger the Punkty Systemu are bought through (purchases, with
-- the pack 'insight-monthly' or 'insight-once' and no points), so the same
-- limits count it; a gift of the author's has none. `kept` 0: given back
-- within the days, so it gives no month's thing.
CREATE TABLE insight_passes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purchase_id INTEGER UNIQUE,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  days INTEGER NOT NULL,
  claimed INTEGER NOT NULL DEFAULT 0,
  kept INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX insight_passes_by_user ON insight_passes (user_id);

-- Which of the account's characters took how many points of a pass: a
-- payment taken back by the bank takes them back from the same ones.
CREATE TABLE insight_claims (
  pass_id INTEGER NOT NULL REFERENCES insight_passes (id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  points INTEGER NOT NULL,
  PRIMARY KEY (pass_id, character_id)
);

-- The renewed passes as their gateway has them (Stripe's subscription,
-- `provider_ref` its number; Google Play's, its purchase token). `status`:
-- 'pending' (Google Play did not say yet that it is bought), 'active' (it
-- renews), 'late' (its payment did not pass and the gateway tries again),
-- 'held' (stopped until the player pays), 'ending' (it renews no more and runs
-- to its end) and 'ended'. `next_at`: when the gateway takes the next payment.
-- `works_until`: until when the pass goes on without the payment that is due.
-- `purchase_id`: the order it was bought with, its first payment, whose terms
-- each next one has. `pay_url`: the gateway's page to pay a late one.
-- `acknowledged`: whether Google Play was told the purchase is taken (it
-- refunds one it is not told of in three days). `stop`: who ended the renewals
-- ('player', 'quarter', the limit of an unregistered activity, 'unpaid', the
-- days of grace over, 'withdrawn', 'refund', 'blocked', 'account'), asked of
-- the gateway at `stop_at` and taken by it at `stopped_at`: until then the
-- server asks again. `looked_at`: when the server last asked the gateway about
-- it, `look_at`: when it asks next, null once it is over. The row of a deleted
-- account stays with the account's id made negative, as its purchases do.
CREATE TABLE insight_renewals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  purchase_id INTEGER NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT NOT NULL,
  status TEXT NOT NULL,
  price INTEGER NOT NULL,
  sandbox INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL,
  works_until INTEGER NOT NULL DEFAULT 0,
  pay_url TEXT,
  acknowledged INTEGER NOT NULL DEFAULT 1,
  stop TEXT,
  stop_at INTEGER,
  stopped_at INTEGER,
  looked_at INTEGER NOT NULL DEFAULT 0,
  look_at INTEGER,
  created_at INTEGER NOT NULL,
  ended_at INTEGER,
  UNIQUE (provider, provider_ref)
);
CREATE INDEX insight_renewals_by_user ON insight_renewals (user_id);
CREATE INDEX insight_renewals_by_look ON insight_renewals (look_at) WHERE look_at IS NOT NULL;

-- Of a purchase: the renewed pass it is a payment of, and what goes back when
-- it is given back, where that is not the whole of it (a pass keeps the days
-- it worked); null for the whole.
ALTER TABLE purchases ADD COLUMN renewal_id INTEGER;
ALTER TABLE purchases ADD COLUMN refund_amount INTEGER;
