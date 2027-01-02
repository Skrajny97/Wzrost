-- „Co nowego?” of 0.8.134 comes out with the version: a short, ordinary entry on the World Boss of
-- the first levels (the author's yes of 2.01.2027). Not where nothing has been published yet, and
-- not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.134', 'Wersja 0.8.134', 'Postrach Krainy na pierwszych poziomach jest słabszy.

- Postrach Krainy do 25. poziomu miał za dużo HP, żeby dało się go pokonać w trzy dni. Teraz ma go dużo mniej, także ten, który właśnie stoi. Obrażenia, które już mu zadano, dalej się liczą.
- Mniej HP to także niższe progi Skrzyni Bossa, więc łatwiej o większą.
- Na wyższych poziomach nic się nie zmienia.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.134', 'The World Boss of the first levels is weaker.

- The World Boss up to level 25 had too much HP to be beaten in three days. It now has much less, including the one standing right now. The damage already dealt to it still counts.
- Less HP also means lower thresholds for the Boss Chest, so a bigger one is easier to get.
- Nothing changes at higher levels.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.134');
