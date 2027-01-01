-- „Co nowego?” of 0.8.126 comes out with the version: an ordinary entry on the statistics, the new
-- epic skin and a small fix, and a bigger change over it, the Losowanie jakości at the Pustelnik's
-- (4038, 4039-B). Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.126-statystyki', 'Wersja 0.8.126', 'Zmiany w statystykach, nowa epicka skórka i jedna poprawka.

- Główna statystyka Twojej klasy daje Ci teraz najwięcej, także po kolejnych ewolucjach. Punkt Witalności i sama broń znaczą trochę mniej, za to więcej HP dostajesz za sam poziom.
- Postaciom nastawionym na obrażenia „Rozdaj według klasy” radzi teraz dawać więcej punktów w główną statystykę. Jeśli Twoje punkty są rozdane tak, jak radziła gra, same przejdą na nową radę.
- Każda postać po pierwszej ewolucji dostaje od nas Zwój Niepamięci. Rozdasz nim punkty od nowa, kiedy zechcesz.
- W Sklepie Systemu czeka nowa epicka skórka dla Wojownika: Ostatnie Cięcie. Płaszcz płonie czarnym ogniem, a każdy krok zostawia na drodze żarzący się ślad. Co kilka sekund oczy maski rozbłyskują, ogień strzela w górę i pada jedno białe cięcie. Skórka kosztuje 1500 Punktów Systemu.
- Na kartach przedmiotów, które noszą Twoi towarzysze, jakość pokazuje się już poprawnie. Wcześniej bywało tam 0% albo „NaN%”.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.126', 'Changes to the stats, a new epic skin and one fix.

- Your class''s main stat now gives you the most, after later evolutions too. A point of Vitality and the weapon itself count for a little less, but you get more HP for your level alone.
- For characters built around damage, “Spend by class” now advises more points in the main stat. If your points are spent the way the game advised, they move to the new advice by themselves.
- Every character past its first evolution gets a Scroll of Oblivion from us. Use it to spend your points anew whenever you like.
- A new epic skin for the Warrior waits in the System Shop: The Last Cut. The cloak burns with black fire, and every step leaves a glowing mark on the road. Every few seconds the eyes of the mask flare, the fire leaps up and a single white cut falls. The skin costs 1500 System Points.
- The cards of items your companions wear now show their quality correctly. Before, they could say 0% or “NaN%”.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.126-statystyki');

INSERT INTO news (draft, title, body, published_at, big, name, art, title_en, body_en, name_en)
SELECT '0.8.126', 'Wersja 0.8.126', 'U Pustelnika, w Przestrzeni Czasu, wylosujesz jakość przedmiotu jeszcze raz. Pustelnik cofnie go do chwili, w której powstał, i pozwoli mu powstać na nowo.

- Zmienia się tylko jakość, a razem z nią główna liczba przedmiotu, na przykład obrażenia broni albo pancerz zbroi. Ulepszenia, afiksy, gwiazdki i kamienie zostają bez zmian.
- Po losowaniu stara i nowa jakość stoją obok siebie, a Ty wybierasz, która zostaje. Wybór poczeka na Ciebie, nawet jeśli zamkniesz stronę.
- Wysoka jakość trafia się rzadko. Pierwsze losowanie daje od 0 do 100%, ale 90% i więcej wypada w nim mniej więcej raz na 20 razy.
- Z każdym kolejnym losowaniem tego samego przedmiotu najgorszy możliwy wynik jest o 5% wyższy, aż do 50%.
- Jedno losowanie kosztuje 20 Punktów Czasu i złoto: im wyższy poziom i rzadkość przedmiotu, tym więcej. Każde kolejne losowanie tego samego przedmiotu jest droższe, najwyżej dwukrotnie.
- Wylosujesz tak jakość przedmiotów od Rangi II: tych z plecaka, tych, które masz na sobie, i tych, które noszą Twoi towarzysze.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 1, 'Losowanie jakości u Pustelnika', 'art/squares/hermit-quality', 'Version 0.8.126', 'At the Hermit''s, in the Space of Time, you can now draw an item''s quality anew. The Hermit takes the item back to the moment it was made and lets it be made once more.

- Only the quality changes, and with it the item''s main number, such as a weapon''s damage or an armour''s protection. Upgrades, affixes, stars and gems stay as they are.
- After a draw the old and the new quality stand side by side, and you choose which one stays. The choice waits for you even if you close the page.
- High quality is rare. The first draw gives anything from 0 to 100%, but 90% or more comes up only about once in 20 draws.
- With each further draw of the same item the worst possible result is 5% higher, up to 50%.
- One draw costs 20 Time Points and gold: the higher the item''s level and rarity, the more of it. Each further draw of the same item costs more, at most twice as much.
- You can draw the quality of items from Tier II up: those in your bag, those you wear and those your companions wear.', 'Quality draw at the Hermit''s'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.126');
