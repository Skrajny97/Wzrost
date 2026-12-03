-- The Loteria's higher ticket (1453 A; src/server/casino.js): a ticket
-- comes ×1, ×10 or ×100 (data/settlement.json, casino.lottery.multipliers),
-- for its price that many times, and when it wins it takes the pot that
-- many times. Each ticket keeps its multiplier, and each draw the winning
-- ticket's, so the prize is the pot times it. The tickets and draws before
-- it were all ×1.
ALTER TABLE lottery_tickets ADD COLUMN multiplier INTEGER NOT NULL DEFAULT 1;
ALTER TABLE lottery_draws ADD COLUMN multiplier INTEGER NOT NULL DEFAULT 1;
