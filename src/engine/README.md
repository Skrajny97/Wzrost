# Silnik

Silnik gry to deterministyczne, czyste funkcje: ten sam stan, czas i ziarno losowości zawsze dają ten sam wynik. Silnik nie woła `Date.now()`, `Math.random()`, sieci ani bazy, bo czas i ziarno podaje serwer. Wszystkie liczby bierze z `data/balance.json`, a teksty z `data/texts.json`.

| Plik | Co robi |
|---|---|
| `rng.js` | losowość z ziarnem (sfc32) |
| `content.js` | zamienia pliki z `data/` na słowniki używane przez silnik, w tym regiony wewnętrzne z cechą i elitą regionu |
| `overlay.js` | nakłada angielskie teksty z `data/en/` na dane, po identyfikatorach; brak tłumaczenia zostawia polski |
| `formulas.js` | wspólne wzory, m.in. malejący zwrot P / (P + K) |
| `stats.js` | statystyki i ich źródła, wolne punkty, „Rozdaj według klasy” |
| `items.js` | przedmioty: budżet, afiksy, nazwy, klasy, cena u złomiarza, zakładanie do pustych slotów |
| `combatant.js` | postać i potwór w tej samej postaci do walki |
| `combat.js` | automatyczna walka do trzech na trzech |
| `hunt.js` | eksploracja w regionie wewnętrznym: tempo walk, poziomy potworów z miejsca, spotkania zwykłe, wymagające i elita, znaleziska (także puste), odpoczynek, omdlenie, raport |
| `progression.js` | doświadczenie, poziomy, poziom noszonego ekwipunku, kara za omdlenie, regeneracja HP |
| `threat.js` | poziom zagrożenia przed wyprawą |
| `preview.js` | wartości bojowe i skutek jednego punktu statystyki |
| `real-damage.js` | „Średnio w walce” w Statystykach: ile HP postać średnio zabiera zwykłemu stworowi na swoim poziomie między jednym jego ruchem a drugim, z prawdziwych walk `simulateFight` bez udziału szczęścia |
| `unlocks.js` | kolejność odblokowań samouczka, długości wypraw i regiony wewnętrzne otwierane poziomem klasy |
| `cultivation.js` | Kultywacja (1230 A): najnowsze miejsce otwarte przez klasę, XP postaci godziny medytacji (`xpFactor` razy wyprawa w tym miejscu), XP do poziomu klasy, poziomy Kultywacji (0–100) i ich premia do XP postaci z wypraw (dolicza ją `applyHunt`), jej długości (od 10 minut do 8 godzin co 10, jak praca w profesji), plan długości dla karty i odbiór najwyżej do poziomu klasy |
| `house.js` | Chata, własny dom w Obozie (HOUSE): izby i ich poziomy, jedna budowa naraz i jej koszt, wyglądy kupowane raz i zmieniane za darmo, Wystrój (poziomy izb, wyglądy i trofea), gość dnia z traktu losowany z postaci i dnia (o co prosi i co zostawia, liczone od ceny ducha budowniczego), trofea na ścianie i to, o ile mniej zabiera Najeźdźca przy piwnicy |
| `camp.js` | obóz: poziomy budynków w czasie, koszty i czasy budowy, premie (odpoczynek, plecak, ceny złomiarza), magazyny budynków produkcyjnych, zbieranie i całe zapełnienia magazynów, które zbiera Zbieracz Systemu |
| `exchange.js`, `fire.js`, `shop.js` | wymiana zasobów przy Stole rozbiórki, duch Ogniska (złoto na zasoby) i lada Skupu złomu (części za złoto) |
| `builder-spirit.js` | duch budowniczego przy Kamieniu węgielnym: skup zasobów obozu za złoto i to, czego budowy obozu jeszcze potrzebują |
| `skills.js`, `evolutions.js`, `skill-demo.js` | umiejętności klas, ewolucje klas i podgląd animacji umiejętności dla autora |
| `potions.js` | mikstury na wyprawach: kiedy postać je pije |
| `professions.js`, `brewing.js`, `workshop.js`, `crafting.js` | profesje: Zielarstwo, Alchemia, Rzemiosło oraz materiały i Stół rozbiórki |
| `encyclopedia.js` | Encyklopedia: co postać już zdobyła, w zakładkach i Tierach |
| `events.js` | zdarzenia na koniec wyprawy |
| `party-events.js` | zdarzenia drużynowe na koniec wyprawy drużyny: losowanie z ziarna wyprawy, opcje lidera, wynik dla każdego na jego poziomie, jedna walka całej drużyny, premia drużyny na następną wyprawę i raport członka |
| `quests.js` | zadania dzienne i tygodniowe narratora |
| `settlement.js`, `companions.js`, `market.js` | Osada: reputacja, relacje, Tablica zleceń, usługi mieszkańców, towarzysze i Targowisko |
| `stable.js` | Stajnia w Osadzie: wierzchowce kupowane na stałe, krótsze czekanie na koniec wyprawy, a na końcu jeden z trzech rodzajów konia, wybierany raz na zawsze: do walki na eksploracji, do pracy w profesjach albo do obu po trochu |
| `casino.js` | Salon Gier w Osadzie: Loteria (los na dobę, pula i losowanie zwycięzcy) i Koło Fortuny (szansa ze stawki, dzienna pula nagród postaci i jej wartość) |
| `tannery.js` | Garbarnia w Osadzie: skóry, które garbarz skupuje i sprzedaje |
| `resident-gifts.js` | podarunki dla mieszkańców Osady (raz dziennie to, co lubią, albo złoto, za relację; rzadsza sztuka daje więcej) i cotygodniowy podarek od mieszkańca z relacją Przyjaciel |
| `forge.js` | Kuźnia w Osadzie: Zwoje ochronne i przekucie przedmiotu na wyższą rzadkość |
| `ascension.js` | Gwiazdki u Zaklinaczki w Osadzie: do pięciu gwiazdek w przedmiocie na +10, od relacji Zaufany, każda próba z własną małą szansą, za złoto i części; nieudana próba zabiera tylko zapłatę (co gwiazdka daje liczbom przedmiotu i ile kosztuje próba, liczy `items.js`) |
| `parties.js` | Drużyna: rozpiętość poziomów klas i kto zostaje w drużynie, gdy poziomy się rozjadą |
| `towers.js` | Wieże Systemu: podwaliny, jeszcze poza grą |
| `labyrinth.js` | Labirynt Systemu: mapa dnia (ta sama dla wszystkich), komnaty i ich drogi, stwory z krain do poziomu postaci, siła poziomów (Piekielny dwa razy mocniejszy niż 3.), walka z HP przenoszonym między komnatami, źródło, ołtarz, kupiec, błogosławieństwa w walkach i nagrody, także za ukończenie poziomu; od nowa po porażce za darmo, bez nagród do miejsca porażki |
| `cards.js` | Talia Systemu (gra karciana w Salonie Gier): karty stworów z Bestiariusza (typ z ataku stwora, rzadkość gatunku, Atak i Życie z kształtu stwora, krainy, rzadkości i poziomu karty), talia startowa i układanie talii, partia na trzech liniach z rezerwą (rywal wykłada pierwszy, ciosy naraz, przewaga typu, limit rund), umiejętności bohatera klas, stopnie Szczęsnego ze stawkami i nagrodami, karty wypadające z pokonanych stworów na wyprawach i w Labiryncie oraz karty z innych źródeł: z niższych krain na wyprawach, z profesji i z Gildii (jeden wybór dla wszystkich, najpierw karty, których postać nie ma) |
| `card-collection.js` | Kolekcja Talii Systemu: zestawy kart krain (w kolejności Bestiariusza), rubryka „Karty” w Encyklopedii (karty krainami, liczniki, szczegóły karty) i premie za kolekcję włączane w danych: XP i złoto z wypraw co 10 kart oraz obrażenia przeciw stworom krainy za jej pełny zestaw |
| `core.js` | Rdzeń i Artefakty: gniazda z poziomu postaci, rozmiary, cechy żywiołów i zdolności dużych Artefaktów, ich liczby z rzadkością, ulepszeniem i klejnotem, rezonans, Odłamki z rozbicia i rozpuszczenia, oraz to, co cały Rdzeń daje statystykom i walkom postaci |
| `pvp-arena.js` | Arena w Osadzie (walki z postaciami innych graczy): pojedynek dwóch postaci z limitem ruchów, remisem, mnożnikiem HP i częścią pancerza, ocena jak w szachach, losowanie rywali (też ponowne, „Losuj innych”), walki dnia i losowania dnia, przebieg obrony oglądany ze strony obrońcy, sezon i nagrody tabeli tygodnia |
| `guild-beast.js`, `guild-trials.js`, `guild-seat.js`, `guild-expedition.js` | Gildia: Bestia Gildii, Próby Gildii (tablica prób tygodnia, wielkość próby na poziom postaci, pasek z progami i skrzynie), Siedziba Gildii (koszty poziomów budynków, poziom z sumy wpłat z nadwyżką na następny poziom, premie dla członków) oraz Wyprawa Gildii (kraina tygodnia, siedmiu strażników, minuty etapu, HP strażnika, postęp trasy z odłożonymi minutami i skrzynie strażników) |
| `guild-laboratory.js`, `guild-fame-chest.js` | Nowa Gildia (GUILD_BOARD): Laboratorium Gildii (osiem technologii, z nich cztery to budynki Siedziby pod tymi samymi id, koszty poziomów do 30. z droższymi od 11., Werbunek do 10. poziomu z miejscem dla jednego członka więcej na każdym, premie technologii i druga premia Tropienia, linijka raportu wyprawy, upust Kowadła najwyżej o połowę, czas pracy z Mechaniką i to, ile pracy zrobiono w jej tempie) oraz Skrzynia Sławy (próg z Sławy gildii tygodnia, spośród tych, które w tym tygodniu się liczą, złoto z progu i poziomu postaci, materiały z krain znanych postaci i ich rzadkość poniżej 150. poziomu, przedmiot od IV progu) |
| `guild-heroes.js`, `guild-lands.js`, `guild-stall.js` | Tydzień gildii (1198 A, 1200 A, 1202 A): Bohaterowie tygodnia (Filar Gildii, Pogromca i Dobroczyńca z liczb tygodnia, tylko obecni członkowie, remis dla dłuższego stażu), Krainy pod sztandarem (zwycięzca krainy z minut wypraw, remis dla starszej gildii, części Sławy według minut, stan gildii na żywo: prowadzi, goni, o ile) i Kram Gildii (towary, miejsca przedmiotu, powody odmowy, przedmiot klasy na wybrane miejsce w rzadkości jak ze skrzyni czempiona) |
| `guild-wars.js` | Wojny gildii: tydzień wojny z bitwami o 20:00, drużyny z pełnych piątek członków i rezerwa na wolnych miejscach, pary drużyn w bitwach wieczoru (795 B), losowanie rywali o podobnej liczbie członków, bitwa 5 na 5 jak na Arenie, wynik wojny, nagroda za wygraną bitwę, skrzynia wojenna i lustrzana gildia wersji testowej |
| `cosmetics.js` | Sklep Systemu: ramki, tła i wygląd wierzchowca za Punkty Systemu, co postać ma i nosi, oraz kolor imienia z ramki |
| `limited-goods.js` | Przedmioty Sklepu Systemu w sprzedaży tylko do jakiegoś dnia: co można teraz kupić, za ile i do kiedy |
| `gifts.js`, `gift-codes.js` | Upominek między znajomymi i kody podarunkowe |
| `account-chest.js` | towary Skrzyni Konta: ich rodzaje (także karty Talii, `CARD_GOODS`), które sztuki wyjmuje postać (najpierw swoje, potem innych postaci) i ile z nich Encyklopedia liczy jak sztuki z wymiany; sztuki karty po przeniesieniu (`cardAfter`: oddawane najpierw te od innych) |
| `names.js`, `text.js`, `mail.js`, `notifications.js` | filtr imion postaci, warianty tekstów raportu i własne teksty silnika w języku treści (`word()`: angielski z `data/en/strings.json`, który serwer daje razem z treścią), treść e-maila i powiadomienia na telefon |
| `mentions.js` | oznaczanie na czacie: miejsca, w których „@” może zaczynać imię postaci, i wybór najdłuższego imienia, które ma jakaś postać |
| `weeks.js` | tygodnie roku: numer tygodnia ISO według czasu polskiego (53. bierze wpis 52.), skutki tygodnia jako mnożniki dla walk, profesji, obozu, odpoczynku, Kowadła i reputacji, słowa skutków i linijka raportu |
| `orbs.js` | Kulki Systemu nad sceną wyprawy: chwile kulek z ziarna wyprawy (średnio jedna na 10 minut, po jednej w każdej równej części czekania), nagroda kulki według poziomu postaci (złoto, Punkty Czasu albo najtańszy materiał miejsca, połowa od 250. poziomu klasy, nigdy Punkty Systemu), dzienna liczba złapanych i okno stuknięcia |
| `profession-orbs.js` | Kulki Profesji nad sceną pracy samej postaci: chwile jak Kulek Systemu z ziarna i długości pracy, wytwory pracy, które kulka może dać, i nagroda według poziomu postaci z chwili rozpoczęcia pracy (zasoby obozu warte tyle co złoto Kulki Systemu, kilka sztuk wytworu pracy, doświadczenie profesji jak z 10 minut pracy albo Punkty Czasu, nigdy Punkty Systemu); własny dzienny limit liczą `orbsCaught` i `orbBlock` z `orbs.js` |
| `world-boss.js` | Postrach Krainy, po angielsku World Boss (1222–1226): przedziały poziomów z krain i ich bossowie, przedział postaci według wyższego z jej poziomów, HP bossa z aktywnych postaci przedziału i zmierzonych obrażeń, walka postaci z towarzyszami z bossem na jej poziomie, Skrzynia Bossa według obrażeń wobec udziału postaci w HP (złoto, materiały elity i czempiona krainy, szansa na przedmiot, połowa, gdy boss przetrwał tydzień, przedmiot i złoto za ostatni cios) i tytuł bossa |

Silnik działa tylko na serwerze (DECISIONS.md, Etap 1, punkt 28). Gra jest na planie Workers Paid (do 30 s CPU na żądanie), ale każde wywołanie ma być szybkie: liczy się każde żądanie gracza.
