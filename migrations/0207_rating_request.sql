-- The request to rate the game in the Sklep Play (#396; the author,
-- 16.12.2026: „Niech prośba wyświetli się raz przy wejściu do gry i później
-- nie wyświetla się sama, tylko może być aktywowana z pozycji Ustawień.”):
-- when the account was asked, NULL until then. The game asks once, as it is
-- entered in the app from the Sklep Play with a character of level 20 or
-- more (data/community.json, rating), and then only the Ustawienia lead to
-- the rating (src/client/rating.js). It brings nothing: Google Play's rules
-- forbid rewards for ratings.
ALTER TABLE users ADD COLUMN rating_asked_at INTEGER;
