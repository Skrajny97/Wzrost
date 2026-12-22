-- The Targowisko's offers sold by the piece (src/server/market.js; the
-- author, 22.12.2026, after a player's idea: „pozwalaniu z pozycji
-- sprzedającego włączyć opcje kupowania po sztuce (i ustawić cenę za sztukę,
-- choćby inną niż za komplet)”; DECISIONS.md, "Targowisko: „Tylko Kup
-- teraz” i sprzedaż na sztuki").
--
-- `piece_price`: the gold for one piece; NULL for an auction, as every offer
-- before. Such an offer has no bids. Its `listed` is how many pieces went
-- up, its `count` how many are left, its `buy_now` (and `start_price`) the
-- price of all `listed` together, and `takings` the gold paid for the pieces
-- sold so far. Once it closes with something sold, its state is "sold",
-- its `count` the pieces sold and its `bid` the takings, as a sold auction's.
ALTER TABLE market_offers ADD COLUMN piece_price INTEGER;
ALTER TABLE market_offers ADD COLUMN listed INTEGER;
ALTER TABLE market_offers ADD COLUMN takings INTEGER NOT NULL DEFAULT 0;

-- Who has bought pieces of an open offer, so that a buyer's many purchases
-- count as one deal; an offer's rows go once it closes.
CREATE TABLE market_buyers (
  offer_id INTEGER NOT NULL,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  PRIMARY KEY (offer_id, character_id)
);
CREATE INDEX market_buyers_character ON market_buyers (character_id);

-- The Rejestr keeps one line for all the sales of such an offer, and one for
-- all a buyer took of it: the offer it is of, and how many pieces went up.
ALTER TABLE market_log ADD COLUMN offer_id INTEGER;
ALTER TABLE market_log ADD COLUMN listed INTEGER;
