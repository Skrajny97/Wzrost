-- „Co nowego?” of 0.8.129 comes out with the version: an ordinary entry on the
-- cards' repeats and two small fixes, and a bigger change over it, the „Obniżanie poziomu” at the
-- Pustelnik's (4043). Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.129-karty', 'Wersja 0.8.129', 'Nowy przycisk dla kart i dwie poprawki na kartach przedmiotów.

- W Skrzyni Konta, w kieszeni „Karty”, jest przycisk „Włóż powtórki”. Jednym stuknięciem wkłada wszystkie sztuki ponad pięć, czyli te, które nie podnoszą już poziomu karty. Twoje karty zostają na 5. poziomie, a talie się nie zmieniają.
- Ocena przedmiotu dla towarzysza zgadza się już z liczbami pod nią. Wcześniej wiersz mógł mówić „lepiej”, a w środku było napisane, że towarzysz będzie słabszy, bo jedno liczyło się bez ulepszeń, a drugie z nimi. Teraz przełączysz to znacznikiem „Bez ulepszeń i kamieni”.
- Karta przedmiotu mówi już, że kowal podniósł jego poziom i drugi raz tego nie zrobi. Wcześniej tego zdania brakowało.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.129', 'A new button for cards and two fixes on item cards.

- In the Account Chest, in the “Cards” pocket, there is a “Put in duplicates” button. One tap puts in every copy above five, the ones that no longer raise a card''s level. Your cards stay at level 5 and your decks do not change.
- An item''s rating for a companion now agrees with the numbers under it. Before, the line could say “better” while the card under it said the companion would be weaker, as one was counted without upgrades and the other with them. Now you can switch it with the “Without upgrades and gems” box.
- An item''s card now says that the smith has raised its level and will not do it again. Before, that line was missing.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.129-karty');

INSERT INTO news (draft, title, body, published_at, big, name, art, title_en, body_en, name_en)
SELECT '0.8.129', 'Wersja 0.8.129', 'U Pustelnika, w Przestrzeni Czasu, obniżysz teraz poziom przedmiotu, żeby mogła go założyć Twoja słabsza postać. Wybierasz przedmiot z plecaka i postać, a Pustelnik cofa przedmiot w czasie do jej poziomu. To pomysł jednego z graczy.

- Maleją tylko liczby, tak jakby przedmiot wypadł na niższym poziomie. Rzadkość, afiksy, jakość, ulepszenia, gwiazdki i kamień zostają bez zmian.
- Gotowy przedmiot czeka w Skrzyni Konta. Wybrana postać założy go od razu, jeśli ma poziom klasy, którego wymaga Ranga przedmiotu.
- Każdy poziom w dół kosztuje 1 Punkt Czasu i złoto. Im rzadszy przedmiot, tym więcej złota.
- Nie da się tego odwrócić. Kowal nie podniesie już poziomu takiego przedmiotu, a sam przedmiot zostanie na stałe przypisany do konta. Zanim potwierdzisz, zobaczysz wszystkie liczby przed i po.
- Wybierzesz postać od 20. poziomu, bo wtedy otwiera się jej Skrzynia Konta.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 1, 'Obniżanie poziomu u Pustelnika', 'art/squares/hermit-level', 'Version 0.8.129', 'At the Hermit''s, in the Space of Time, you can now lower an item''s level so that a weaker character of yours can wear it. You choose an item from your bag and a character, and the Hermit takes the item back in time to that character''s level. The idea came from a player.

- Only its numbers shrink, as if the item had dropped at the lower level. Its rarity, affixes, quality, upgrades, stars and gem stay as they are.
- The finished item waits in the Account Chest. The character you chose can put it on right away, if it has the class level the item''s Tier asks for.
- Each level down costs 1 Time Point and gold. The rarer the item, the more gold.
- There is no way back. The smith will no longer raise such an item''s level, and the item stays bound to your account for good. Before you confirm, you see every number before and after.
- You can choose characters from level 20 up, as that is when their Account Chest opens.', 'Level reduction at the Hermit''s'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.129');
