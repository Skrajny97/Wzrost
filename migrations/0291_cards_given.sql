-- Talia Systemu's cards given away (src/server/card-goods.js,
-- src/engine/cards.js cardHave; the author, 23.12.2026: „Może po zapełnieniu
-- i wbiciu kart na 5 poziom otwiera się możliwość zbierania kart właśnie na
-- sprzedaż jako duplikaty?”): the copies of its own that left a character
-- from now on, through the Skrzynia Konta, the Targowisko or the Wymiana,
-- and have not come back to it. `kind`: 'card', a creature's card, or
-- 'effect-card', an effect card; `card`: the creature's or the effect
-- card's id. The sources of cards count them as still there: giving a card
-- away does not make it come more often, and a complete collection stays
-- complete. Apart from `cards` and `card_effects`, whose row goes with the
-- card's last copy.
CREATE TABLE cards_given (
  character_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  card TEXT NOT NULL,
  copies INTEGER NOT NULL CHECK (copies >= 0),
  PRIMARY KEY (character_id, kind, card)
);
