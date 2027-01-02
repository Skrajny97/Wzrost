-- „Co nowego?” of 0.8.135 comes out with the version: an ordinary entry on the chat's automat, which
-- took a dish of the game for something indecent, and on the order of the account's characters
-- (the author's words of 2.01.2027). Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.135', 'Wersja 0.8.135', 'Czat lepiej zna grę, a kolejność postaci łatwiej zmienić.

- Czat nie ukrywa już wiadomości z nazwami z gry. Zdarzało się to na przykład przy kutii, którą brał za coś nieprzyzwoitego.
- Kółka postaci nad zakładką Postać możesz ustawić po swojemu: przytrzymaj kółko i przesuń je w nowe miejsce. Działa to już od jakiegoś czasu, a teraz gra to podpowiada. Tak samo przestawisz zakładki czatu.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.135', 'The chat knows the game better, and your characters are easier to reorder.

- The chat no longer hides messages with names from the game in them. It happened with Kutia, for example, which it took for something indecent.
- You can put the circles of your characters above the Character tab in your own order: hold a circle and move it to a new place. This has worked for a while, and now the game tells you about it. The chat''s tabs move the same way.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.135');
