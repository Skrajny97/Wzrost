# Treść gry

Tu leży treść gry w plikach JSON: statystyki, żywioły, efekty, rzadkości, sloty, klasy, bazy przedmiotów, afiksy, potwory, regiony, zasoby, budynki obozu, stałe balansu, teksty raportów, kolejność odblokowań, kwestie narratora i jego zadania dzienne i tygodniowe (`quests.json`). Treść nigdy nie trafia do logiki silnika.

Każdy plik ma schemat w `schemas/`. Polecenie `npm run validate` sprawdza schematy i odwołania między plikami, np. czy region wskazuje istniejące potwory. Workflow robi to przy każdym pushu, więc błędne dane nie trafią do gry.

`pace.json` to tempo serwera: ile doświadczenia kosztują poziomy, od którego poziomu otwiera się każda część gry i liczby, które od tego zależą. Te liczby kładą się na pozostałe pliki, więc w grze (serwer 0) obowiązuje poziom z `pace.json`, a poziom z `unlocks.json` albo `balance.json` tylko tam, gdzie `pace.json` go nie zmienia. Serwer z `like` bierze od innego wszystko, czego sam nie ma. Który to serwer, mówi `PACE` w `wrangler.jsonc`, a jego liczby kładzie na dane `src/engine/pace.js`. Tekst, który podaje poziom otwarcia, bierze go z danych: pisz w nim np. `{arenaLevel}` albo `{labyrinthLevel}` zamiast liczby (pełna lista: `namedLevels` w `src/engine/pace.js`).

`servers.json` to serwery, między którymi wybiera gracz: nazwa, zdanie o każdym i obrazek karty. Kto widzi więcej niż jeden, mówi `SERVERS` w `wrangler.jsonc`.

Teksty w `texts.json` mają po kilka wariantów, bo raporty czyta się setki razy. Wariant wybiera silnik, a w nawiasach klamrowych są wstawiane wartości, np. `{target}` albo `{damage}`.

Teksty zadań w `quests.json` mają `{count}` (ile) i `{noun}` (rzeczownik w formie do tej liczby: 1, 2–4, 5 i więcej). Stwór w zadaniu bierze formy ze swojego `counted` w `monsters.json`, np. „wilka”, „wilki”, „wilków”.

Stwór ma w `monsters.json` dwie liczby siły: `attack.damageFactor` (cios) i `hpFactor` (HP). Jest w nich razem jego natura i siła jego miejsca, więc na wyprawie jest taki sam dla każdego, kto z nim walczy. Silniejszy robi go tylko Trudna albo Piekielna wyprawa (`challenge` w `balance.json`). `outsideTrips` to jego liczby wszędzie indziej: w Labiryncie, Wieżach, Portalach, Sali prób, zdarzeniach, Leżach, Podboju, Wyprawie Gildii i na kartach. Każdy z tych modułów ma w swoich danych własną tabelę siły według poziomu stwora (`strengthByLevel`). Poszukiwani mają cios i HP przy swojej odmianie (`wanted.variants` w `settlement.json`). Trudność zmieniaj tymi liczbami, nigdy regułą, która patrzy na gracza. Pilnuje tego `test/one-strength.test.js`.

Region ma swoją elitę (`elite` w `regions.json`), a region wewnętrzny może mieć własną elitę i czempiona (`champion`). Elita i czempion to potwory z `elite: true` albo `champion: true` w `monsters.json`. Walidator pilnuje, żeby czempion mieszkał najwyżej w jednym regionie wewnętrznym każdego regionu i nie trafiał do zwykłych spotkań.

Cios stwora może mieć też `slow` (Ugrzęźnięcie z `effects.json`: z szansą `chance`, mniejszą o Wolę celu, następny ruch celu przychodzi później, 1 / (1 − `slow`) razy później) i `drain` (Wysysanie: stwór odzyskuje taką część zadanych obrażeń). `weaknesses` stwora to słabość na żywioł, np. `{ "fire": 0.5 }`: o połowę więcej obrażeń od ognia, z ciosów i z Oparzenia. Cecha regionu może dać postaci z tyłu szyku więcej uniku (`backDodgeBonus`) albo przedłużyć efekt o kilka ruchów, u stworów i u postaci (`effectTicks`, np. `{ "poisoned": 1 }`).

Stwór z `ambush: true` (Zasadzka, np. Piaskun) czeka w zasadzce: walka, w której jest, zaczyna się od ruchów wszystkich stworów, jak zasadzka w zdarzeniach, gdziekolwiek stwór walczy. Atak z `target: "back"` (Atak na tył szyku, np. Lelek) bije postać stojącą najdalej z tyłu szyku, a gdy tył jest pusty, najdalej z tyłu z tych, które stoją. Efekt ataku z `all: true` (Ognista nawałnica Raroga) może dotknąć każdego z drużyny, każdego osobno, nie tylko trafionego.

Stwór z `hidden: true` (Ukryty w mroku, np. Szeleśnik) kryje się w ciemności: drużyna nie wybiera go na cel, dopóki walczy obok niego stwór bez tej cechy, a gdy zostaną same ukryte, bije je jak każde. Ciosy w kilku wrogów naraz (zamach, chmura, rozprysk, przebicie, wir cieni) trafiają go jak każdego. Atak z `cleave` (Cios w cały szyk, np. `0.6` u Księżycożercy) po ciosie w wybrany cel trafia też każdego innego żywego członka drużyny z taką częścią siły, każdego osobno.
