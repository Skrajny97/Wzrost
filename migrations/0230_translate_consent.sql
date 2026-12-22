-- The player's agreement to the machine translation of chat messages in the
-- iPhone app (Apple's guideline 5.1.2: what goes to an outside AI, and to
-- whose, is told before the first time and agreed to): when the account gave
-- it, NULL until then and after taking it back in the Ustawienia czatu
-- (src/server/chat.js). Elsewhere nothing asks for it.
ALTER TABLE users ADD COLUMN translate_consent_at INTEGER;
