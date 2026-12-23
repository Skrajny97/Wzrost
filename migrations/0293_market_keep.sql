-- Do skutku, a privilege of the brotherhoods' oak (3369): an offer put up with
-- it stands until somebody buys it. keep_hours is the length it was put up
-- for, added each time it runs out without a buyer (settleMarket in
-- src/server/market.js); 0 for every other offer.
ALTER TABLE market_offers ADD COLUMN keep_hours INTEGER NOT NULL DEFAULT 0;
