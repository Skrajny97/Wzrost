-- „Co nowego?” of 0.8.130 comes out with the version: an ordinary entry on „Jak to działa?”, the
-- same window all over the game, and a bigger change over it, the Koło Fortuny's prizes, its
-- podkowy and its new page (4042). Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.130-zasady', 'Wersja 0.8.130', '„Jak to działa?” wygląda teraz tak samo w całej grze. Zamiast długiego tekstu na stronie otwiera się okno, a w nim każda zasada ma obrazek, krótką nazwę i jedno albo dwa proste zdania.

- Opisy są napisane od nowa: od Areny, Wież i Labiryntu, przez Gildię, po Profesje, Targowisko i Sklep Systemu.
- Poprawione są też zdania, które były nieaktualne albo coś pomijały. Na przykład za pomoc, prośby i wymianę w Gildii dostajesz Znaki Gildii, a Opiekun Grodu rośnie, dopóki żaden z jego pasków nie jest czerwony.

Jeśli któraś zasada dalej jest niejasna, daj znać na Discordzie albo przyciskiem „Zgłoś błąd” w Ustawieniach.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.130', '“How does it work?” now looks the same all over the game. Instead of a long text on the page a window opens, and in it every rule has a picture, a short name and a plain sentence or two.

- The descriptions are written anew, from the Arena, the Towers and the Labyrinth, through the Guild, to the Professions, the Marketplace and the System Shop.
- Sentences that had gone out of date or left something out are corrected as well. For example, you get Guild Marks for help, requests and exchanges in the Guild, and the Guild Keeper grows as long as none of its bars is red.

If a rule is still unclear, let us know on Discord or with “Report a bug” in the Settings.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.130-zasady');

INSERT INTO news (draft, title, body, published_at, big, name, art, title_en, body_en, name_en)
SELECT '0.8.130', 'Wersja 0.8.130', 'Koło Fortuny ma nowe nagrody, które przydadzą się także na wyższych poziomach, i nowy wygląd. To odpowiedź na Wasze uwagi. Stawki i szanse zostały takie same.

- Najlepszy przedmiot w puli jest teraz na Twoje najsłabsze miejsce. Jeśli najsłabszy masz hełm, czeka na Ciebie hełm z Twojego poziomu i najwyższej Rangi, jaką Twoja klasa już założy.
- Od 100. poziomu zamiast drewna i pospolitych rzeczy są w puli Punkty Czasu, Odłamki Rdzenia, mikstury i potrawy.
- Od 120. poziomu dochodzą dwa legendarne materiały, a od 160. także mityczny.
- Gdy darmowe zakręcenie nic Ci nie da, dostajesz podkowę. Za 10 podków bierzesz z puli jedną nagrodę, którą chcesz. Tylko mityczny przedmiot trzeba wygrać. Podkowy nie przepadają.
- Od 200. poziomu za podkowy weźmiesz też boski materiał.

Przedmioty z Koła są teraz od razu przypisane do konta, na stałe, więc ich nie sprzedasz. Wygrane wcześniej zostają bez zmian. Dzisiejsza pula, z 2 stycznia, ułożyła się po tej zmianie od nowa.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 1, 'Nowe Koło Fortuny', 'art/squares/casino-wheel', 'Version 0.8.130', 'The Wheel of Fortune has new prizes, useful at higher levels too, and a new look. It is our answer to your remarks. The stakes and the odds stay the same.

- The best item in the pool is now for your weakest slot. If your helmet is the weakest thing you wear, a helmet waits for you, at your level and of the highest Tier your class can already wear.
- From level 100, Time Points, Core Shards, potions and dishes take the place of wood and common things.
- From level 120 there are two legendary materials as well, and from level 160 a mythic one too.
- When your free spin gives you nothing, you get a horseshoe. For 10 horseshoes you take one prize from the pool, any you like. Only a mythic item has to be won. Horseshoes never expire.
- From level 200 you can take a divine material for horseshoes too.

Items from the Wheel are now bound to your account from the start, for good, so you cannot sell them. Those won earlier stay as they were. The pool of 2 January was laid out anew after this change.', 'A new Wheel of Fortune'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.130');
