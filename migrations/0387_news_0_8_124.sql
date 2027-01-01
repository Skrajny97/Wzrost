-- „Co nowego?” of 0.8.124 comes out with the version: an ordinary entry on the Targowisko, and a
-- bigger change over it, the loot of the Podbój (4032-A, 4034-A). Not where nothing has been
-- published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.124-targowisko', 'Wersja 0.8.124', 'Targowisko porównuje oferty tak jak plecak, a gra odpowiada trochę szybciej.

- Pole „Bez ulepszeń i kamieni” jest domyślnie zaznaczone. Targowisko liczy wtedy tak samo jak karta przedmiotu: pokazuje, co będzie lepsze przy takich samych ulepszeniach. Tak działają teraz liczby przy ofertach, ich kolejność i wszystko, co widzisz pod „Dla Ciebie”, także dla towarzyszy.
- Ofert lepszych niż Twoje przedmioty będzie więc więcej niż dotąd. Jeśli wolisz porównywać przedmioty takie, jakie są, odznacz to pole na karcie dowolnej oferty.
- Gra odpowiada trochę szybciej, zwłaszcza gdy masz pełny plecak i kilku towarzyszy.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.124', 'The Marketplace compares offers the way your bag does, and the game answers a little faster.

- The “Without upgrades and gems” box is ticked by default. The Marketplace then counts the same way as an item''s card: it shows what will be better with the same upgrades. The numbers by the offers, their order and everything under “For you” now work this way, for your companions too.
- So more offers than before will be better than your items. If you would rather compare items as they are, untick the box on any offer''s card.
- The game answers a little faster, especially when you have a full bag and several companions.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.124-targowisko');

INSERT INTO news (draft, title, body, published_at, big, name, art, title_en, body_en, name_en)
SELECT '0.8.124', 'Wersja 0.8.124', 'Podbój daje około dwa razy więcej łupów, a ćwierć łupu całej doby masz już za samo zdobycie terytorium. To odpowiedź na Wasze uwagi o pustych skrzyniach po krótkim władaniu.

- Gdy gildia zdobędzie terytorium, każdy w niej od razu ma ćwierć łupu całej doby. Ten łup zostaje z Wami, nawet gdy stracicie terytorium po godzinie. Ołtarz Pradawnych trzymany godzinę daje teraz 6 albo 7 materiałów. Dotąd był to jeden materiał albo nic.
- Resztę zgarniacie po równo za każdą godzinę władania, a po 12 godzinach z rzędu nadal dochodzi premia. Kto dołączy do gildii później, zgarnia łup tylko za godziny.
- Za każdy swój atak masz dodatkowo jedną trzecią łupu za zdobycie, także gdy szturm się nie uda.
- Łup za zdobycie dostaniesz najwyżej trzy razy dziennie, za każdy rodzaj terytorium raz. Limit odnawia się o północy.
- Złota, drewna, kamienia, rudy, części, materiałów i zwojów jest dwa razy więcej. Ołtarz Pradawnych trzymany całą dobę daje 24 materiały zamiast 12, a Skarbiec na 150. poziomie postaci około 26 500 złota zamiast 13 250.
- Najrzadsze materiały i części trafiają się około dwa razy częściej, także w premii z Ołtarza i z Kuźni Runicznej.
- Bez zmian zostają tylko zioła, ryby, plony i minerały, bo należą do Profesji.
- W Skarbcu skrzynia z łupem całej doby zawsze ma od 1 do 15 Punktów Czasu. Dotąd miała je mniej więcej co druga.
- Masz teraz jedną skrzynię na każdy rodzaj terytorium i otworzysz ją, gdy zbierze się w niej ćwierć łupu doby. Mniejsza czeka na następny łup, a pasek pokazuje, ile już w niej jest. Pustych skrzyń więc nie będzie.
- Skrzynie, które już na Ciebie czekają, otworzysz od razu, z nowym, większym łupem. Za terytoria zdobyte przed tą wersją łup za zdobycie przyjdzie razem z łupem za godziny.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 1, 'Więcej łupów z Podboju', 'art/squares/tent-conquest', 'Version 0.8.124', 'Conquest now brings about twice as much loot, and a quarter of a whole day''s loot is yours just for taking a territory. This is our answer to your remarks about empty chests after short holds.

- When your guild takes a territory, everyone in it gets a quarter of a whole day''s loot at once. That loot stays with you even if you lose the territory an hour later. The Altar of the Ancients held for an hour now brings 6 or 7 materials. Until now it was one or none.
- The rest comes evenly for every hour you hold it, and the bonus after 12 hours in a row stays. Whoever joins the guild later gets the loot for the hours only.
- Each attack of yours also brings a third of the loot for a taking, even if the assault fails.
- You can get the loot for a taking three times a day at most, once for each kind of territory. The limit resets at midnight.
- There is twice as much gold, wood, stone, ore, parts, materials and scrolls. The Altar of the Ancients held for a whole day brings 24 materials instead of 12, and the Treasury at character level 150 about 26,500 gold instead of 13,250.
- The rarest materials and parts come about twice as often, also in the bonus from the Altar and the Runic Forge.
- Only herbs, fish, crops and minerals stay as they were, because they belong to the Professions.
- In the Treasury a chest with a whole day''s loot always holds 1 to 15 Time Points. Until now only about every other one did.
- You now have one chest for each kind of territory, and you open it once it holds a quarter of a day''s loot. A smaller one waits for the next loot, and its bar shows how full it is. So there will be no more empty chests.
- The chests already waiting for you open at once, with the new, bigger loot. For territories taken before this version, the loot for the taking comes together with the loot for the hours.', 'More loot from Conquest'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.124');
