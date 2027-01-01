-- „Co nowego?” of 0.8.127 comes out with the version: the colour of the name from any frame one has, and
-- shown on a frame's card before it is bought. Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.127', 'Wersja 0.8.127', 'Kolor imienia nie zależy już od tego, którą ramkę nosisz. To odpowiedź na Wasze prośby.

- W Sklepie Systemu, w dziale Ramki, wybierzesz dla imienia kolor każdej ramki, którą masz, także gdy jej nie nosisz. Możesz też zostawić zwykły kolor albo taki, jaki daje ramka na portrecie.
- Karta każdej ramki pokazuje Twoje imię w jej kolorze, zanim ją kupisz. Zobaczysz to też przy Ramce Szczeliny i przy Ramce Sztandaru w Kramie Gildii.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.127', 'The colour of your name no longer depends on which frame you wear. This is our answer to your requests.

- In the System Shop, in the Frames section, you can give your name the colour of any frame you own, even one you are not wearing. You can also keep the plain colour, or the one of the frame on your portrait.
- Every frame''s card shows your name in its colour before you buy it. You will see it with the Rift Frame and with the Banner Frame at the Guild Stall too.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.127');
