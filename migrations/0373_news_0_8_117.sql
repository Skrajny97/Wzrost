-- „Co nowego?” of 0.8.117 comes out with the version (the author, 31.12.2026: „wrzuć
-- kilkukrotnie redagowany wpis Co nowego? samodzielnie do gry (zwykły wpis bez
-- "Większe zmiany")”), an ordinary entry, as 0366 did for 0.8.109: the draft's
-- words, not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.117', 'Wersja 0.8.117', 'Dwie budowle w Obozie mają zupełnie nowe wnętrza.

- W Szklarni widzisz grządki, a na nich to, co właśnie rośnie: najpierw kiełki, potem sadzonki, a na końcu gotowe zioła. Pod spodem wybierasz, co chcesz uprawiać, i od razu widzisz, ile tego zbierzesz przez dobę.
- W Sali Bestiariusza wisi siedem obrazów, po jednym na każdą rodzinę stworów. Stuknij obraz, a zobaczysz, które stwory już znasz, których Ci brakuje i w jakiej krainie je znajdziesz.
- Sala zwiększa Twoje obrażenia przeciw danej rodzinie już od pierwszego poznanego stwora, a z każdym następnym coraz bardziej. Wcześniej trzeba było poznać całą rodzinę.
- Na górnym pasku możesz ustawić skrót także do Sali Bestiariusza.
- Przy powiększonych literach nazwy na Targowisku i w drzewku ewolucji mieszczą się już w swoich ramkach.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.117', 'Two buildings in your Camp have completely new interiors.

- In the Greenhouse you can see your beds and what is growing in them: first sprouts, then seedlings, and finally herbs ready to pick. Below, you choose what to grow and see at once how much of it you will collect in a day.
- Seven pictures hang in the Hall of the Bestiary, one for each creature family. Tap a picture to see which creatures you already know, which ones you are missing and in which land you will find them.
- The Hall now raises your damage against a family from the first of its creatures you know, and more with every next one. Until now you had to know the whole family.
- You can now add a shortcut to the Hall of the Bestiary to the top bar as well.
- With enlarged letters, names in the Marketplace and in the evolution tree now stay within their frames.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.117');
