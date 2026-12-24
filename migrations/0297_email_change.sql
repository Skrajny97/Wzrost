-- "Zmień" beside a confirmed e-mail in the Ustawienia (src/server/email.js):
-- a link may also change the account's address for the one it was sent to.
-- `replaces`: the address the account had when the link was asked for, which
-- the new one takes the place of; NULL for a link that only confirms.
ALTER TABLE email_links ADD COLUMN replaces TEXT;
