-- "Masz skończone 18 lat?", asked once in the iPhone app at the first entry
-- to the Salon Gier (3209 A; src/server/parlour.js), where Apple's rating is
-- 18+: when the account answered, and when it said yes (NULL after "Nie").
-- A new account made in the app says so in its form. A browser and Android
-- never ask and never look at it: the game is from 16 there (0095).
ALTER TABLE users ADD COLUMN adult_confirmed_at INTEGER;
ALTER TABLE users ADD COLUMN adult_answered_at INTEGER;
