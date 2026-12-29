-- „Co nowego?” of 0.8.106 comes out with the version, as a bigger change (the
-- author, 29.12.2026: „jeśli potrafisz to tym razem samodzielnie opublikować
-- Co nowego? jako Większą zmianę bez dodatkowego pytania”). The words are the
-- draft's of data/news.json and data/en/news.json, as „Opublikuj” in the
-- Panel autora would write them (news.js, publishNews). Not where nothing has
-- been published yet (a new game, the tests), and not twice.
INSERT INTO news (draft, title, body, published_at, big, name, art, question, title_en, body_en, name_en, question_en)
SELECT '0.8.106', 'Wersja 0.8.106', '- Stajnia: od 200. poziomu postaci kupisz u Mirosława jednego z trzech nowych wierzchowców. Każdy skraca wyprawy tak samo jak Rumak, a do tego daje coś jeszcze.
- Wierzchowiec bojowy: na eksploracji zadajesz o 20% więcej obrażeń, a otrzymujesz o 20% mniej.
- Wierzchowiec juczny: praca w Profesjach, Twoja i Twoich Awatarów, trwa o 10% krócej.
- Wierzchowiec wszechstronny: daje jedno i drugie, ale o połowę mniej.
- Możesz mieć tylko jednego z nich i później nie wymienisz go na innego, więc dobrze się zastanów.
- Zmienił się też wygląd Stajni. Każdy wierzchowiec ma swój kafelek: stuknij w niego, żeby zobaczyć, co daje i ile kosztuje.
- Umiejętności, które włączają się przy niskim HP, mają teraz dokładniejsze opisy. Dowiesz się z nich, poniżej ilu procent HP umiejętność działa i po ilu ruchach postaci może włączyć się ponownie. Nie musisz się przedtem leczyć.
- Szansa porażki na minutowej eksploracji uwzględnia już poszukiwanego z listu gończego. Wcześniej go pomijała, więc gra pokazywała „poniżej 1%”, nawet gdy łatwo było z nim przegrać.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 1, 'Nowe wierzchowce w Stajni', 'art/squares/stable-horse', 'Jak Ci się podobają nowe wierzchowce?', 'Version 0.8.106', '- The Stable: from character level 200 you can buy one of three new mounts from Mirosław. Each shortens explorations as much as the Steed and gives you something more.
- War Mount: on explorations you deal 20% more damage and take 20% less.
- Pack Mount: work in the Professions, yours and your Avatars'', takes 10% less time.
- All-round Mount: gives you both, but only half as much.
- You can have only one of them and you can''t swap it later, so choose carefully.
- The Stable looks different too. Every mount has its own tile: tap it to see what it gives and how much it costs.
- Skills that switch on at low HP now have more precise descriptions. They tell you below what percentage of HP the skill works and after how many of your character''s turns it can switch on again. You don''t need to heal first.
- The chance of defeat on a one-minute exploration now includes the target of your wanted poster. It used to leave the target out, so the game showed “below 1%” even when it was easy to lose.', 'New mounts in the Stable', 'How do you like the new mounts?'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.106');
