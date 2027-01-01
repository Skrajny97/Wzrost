# Epickie skórki (1500 Punktów Systemu): rozeznanie, etap 1 (24.12.2026)

## Co jest dziś
- 21 skórek (`kind: "outfit"` w `data/cosmetics.json`), wszystkie po 800 Punktów Systemu: po cztery na klasę i jedna wspólna (Noc Sylwestrowa). Każda to człowiek w stroju, z ludzką twarzą i dłońmi.
- Pliki jednej skórki (wygląd `skin-…`), osobno dla mężczyzny i kobiety: portret 96 × 128, arkusz chodu i jeździec, każdy w podstawowym i ośmiu odcieniach skóry (razem 54 pliki). Popiersie gra wycina z portretu.
- Żadna nie ma własnych efektów: rusza się sama postać. Efekty dają tylko aury, ślady, ramki i wierzchowce.

## Czego nie powtarzać (obejrzane na obrazkach)
- Wojownik: futra, zbroje, rogi, złoto ze skrzydłami, żar w pęknięciach (Burzyciel, Niepowstrzymany, Zbroja Swaroga), kamienna zbroja z niebieskimi runami i wieżami (Tytan).
- Łucznik: las, poroże, wilki, skrzydła, księżyc, złote słońce, błyskawice.
- Mag: ogień, lód, zorza, druid, woda, kosmos z planetami (Demiurg).
- Kleryk: szaty w kremie i złocie, zbroje, skrzydła, płonące miecze, wielkie oko.
- Cień: kaptury, fiolet, kości, zielony i błękitny ogień dusz, czarne skrzydła, kruk, lis, słoma.
- Stwory blisko pomysłów: Płanetnik (brodaty czarownik na chmurze), Burzowy Olbrzym, Stolem i Kamiennik (szare głazy), Raróg (złoty feniks), Gromnica (biała świeca z niebieskim ogniem), Woskowa Lalka, Smolna Ćma i Duszoskrzydły motyl, Żywiczny golem, Witraż, Zwierciadło, Pochwist i Strzybóg (wiatr).

## Pomysły: po jednym na klasę, każdy z innego materiału i w innych kolorach
| Klasa | Skórka | Z czego jest | Sylwetka | Kolory |
|---|---|---|---|---|
| Wojownik | Duch Gór | skała, śnieg, sosny, wodospad | góra na dwóch nogach: ośnieżone szczyty zamiast barków | granit, biel, zieleń, błękit wody |
| Łucznik | Rajski Ptak | pióra z Wyraju | ptasia głowa z czubem i wielki ogon z oczami za plecami | szmaragd, szafir, złoto |
| Mag | Chmurnik | burzowa chmura | kłęby zamiast barków, deszcz zamiast nóg | stal, fiolet, błysk pioruna |
| Kleryk | Latarnik Dusz | nocna tkanina i znicze z Dziadów | latarnia zamiast głowy, na barkach rzędy lampionów | granat, żelazo, ciepłe światła: czerwień, bursztyn, zieleń, fiolet |
| Cień | Zmierzchnica | aksamitna ćma | czułki, futrzany kołnierz, cztery wzorzyste skrzydła jak płaszcz | czerń, rdza, ochra, kość |

Żadna nie ma ludzkiej skóry, więc każdej wystarczy jedna wersja zamiast dziewięciu.

## Wybrane portrety (mężczyźni)
Zamówienia są w grupie `skins` w `art/prompts.json` na gałęzi roboczej, szkice na `art-drafts`. Poprawki ręczne: `skins/art/retouch.py`.
- Wojownik: A i B z `epic-warrior-male` (szkice 2 i 1).
- Łucznik: A i B z `epic-archer-male-falcon` (szkice 2 i 3). Poprawione ręcznie: rant naramiennika przy dziobie, cięciwa między nogami.
- Mag: A i B z `epic-mage-male-both` (szkice 3 i 2).
- Kleryk: A i B z `epic-cleric-male-bright` (szkice 0 i 1). Poprawione ręcznie: laska bez przerw, jaśniejsze żelazo.
- Cień: A z `epic-shadow-male-regal` (szkic 2), B z `epic-shadow-male-whole` (szkic 2), ciało w kolorach A.

## Film
`skins/art/film.py` (portret), `march.py` (marsz), `ride.py` (jazda); postać w `storm.py`, chmury w `clouds.py`. Wszystko na siatce pikseli rysunku i w jego kolorach, bez losowości poza ziarnem, więc da się to przepisać na małe płótna gry jeden do jednego.

## Na etap 2
- Chmurnik i Latarnik nie mają nóg: chód to unoszenie się i ruch samej chmury albo mgły, bez rysowania kroków w PixelLab. Duch Gór, Ptak i Zmierzchnica potrzebują zwykłych chodów.
- Każda skórka to jedna wersja na płeć (bez odcieni skóry): 6 plików zamiast 54.
- Aura zostaje wolna: nic nie krąży wokół postaci. Własne ślady skórki (kałuże, znicze, oczka) ustępują śladom kupionym w Sklepie, gdy gracz je założy.
- Telefon: portret jako gotowy pasek klatek, smuga na jednym małym płótnie, wszystko z jednego zegara sceny. Przy wyłączonych animacjach stoi nieruchoma pierwsza klatka.

# Runda 2 (24.12.2026, po ocenie autora)

Kierunek po ocenach: człowiek wyraźnie przemieniony (półmaska albo świecące oczy, broń ze światła, płaszcz z żywiołu), usta i broda odsłonięte, poza spokojna jak na portretach ewolucji, cała sylwetka w płótnie z choćby jednym pustym pikselem z każdej strony.

## Z czego powstał każdy portret (`skins/ocena2/`)
Zamówienia: grupa `skins`, gałąź robocza. Składanie i poprawki ręczne: `skins/art2/finish.py` (jedna funkcja na portret), wzory: `pose.py`, `pose2.py`, `mage_patterns.py`.
- lucznik-A: `epic-archer-man-fan` (szkic 3); lucznik-B: `epic-archer-man-draw` (szkic 0), przyjęty z uwagą o pozie.
- lucznik2-A: `epic-archer-man-stand` (szkic 2), maska domalowana na wzór lucznik-B; lucznik2-B: `epic-archer-man-a` (szkic 3) z domalowaną maską i strzałą, odłożony (dotyka brzegów).
- wojownik-A: `epic-warrior-man-a` (szkic 1), w ruchu; wojownik-B: `epic-warrior-man-stone` (szkic 2).
- mag-A: `epic-mage-man-bolt` (szkic 0); mag-B: `epic-mage-man-rain` (szkic 0, piana ze szkicu 3, maska malowana ręcznie).
- kleryk-A: `epic-cleric-man-lantern` (szkic 2, mgła ze szkicu 0); kleryk-B: `epic-cleric-man-candles` (szkic 0, kostur bez zwieńczenia, żeby nie był krzyżem).
- cien-A: `epic-shadow-man-moth` (szkic 2, głowa ze szkicu 1, maska malowana ręcznie); cien-B: `epic-shadow-man-skull` (szkic 3, głowa i buty ze szkicu 0).
Skóra jest w kolorach z portretów gry (`SKIN` w `finish.py`), więc nada się do odcieni.

## Film (`lucznik2-film.mp4`)
`skins/art2/film2.py`: portret (`icon.py`), marsz i jazda (`flight.py`), strój, pióra, puch i ślady (`bird.py`); koń i krainy z rundy 1 (`skins/art/ride.py`, `scene.py`).
Chód i jeździec są robocze: to Syn Peruna z gry, przebrany kodem w maskę i pióra. Właściwe chody i jeźdźców rysuje się w etapie 2 według przyjętego portretu.
Płaszcz to osobne pióra rysowane z zegara sceny (8 w marszu, 7 w jeździe, 3 w trenie), więc w grze może to być małe płótno zamiast nowych klatek.

# Runda 3 (25.12)

## Dlaczego ruch z 3479-2 wyglądał dziwnie i jaki ma być

- Ciało szło krokiem innej formy (Syn Peruna, 8 klatek na sekundę), a płaszcz z osobnych piór rysował kod 24 razy na sekundę. Płaszcz i postać nie były w tym samym rytmie, a pióra wyglądały jak wachlarz patyków, nie jak materiał.
- Płaszcz z ogonem był za duży dla postaci wysokiej na około 110 pikseli i miał naraz za dużo świecących oczu. Zbroja i łuk nie zgadzały się z portretem.
- Teraz odwrotnie: skórka dostaje własny chód i własnego jeźdźca narysowanych w PixelLab na manekinie (`mannequin-2.png` i szkielet z `tools/walk-skeleton.py`, jeździec na `mannequin-rider.png`). Płaszcz, włosy i broń są częścią rysunku każdej klatki i ruszają się z krokiem.
- Efekty dochodzą dopiero po przyjęciu samego chodu i jazdy. Tylko małe i tylko z materiału skórki: iskra przeskakująca między zębami korony, błysk na ostrzu, światło płynące w płaszczu, piana na brzegu wodospadu. Zmieniają się co klatkę chodu (8 na sekundę), nie częściej, i nie wychodzą dalej niż kilka pikseli poza postać.
- Żadnych śladów na ziemi, ogonów ani rzeczy lecących za postacią.

## Nazwy

- Mag A i Czarodziejka: „Gniew Niebios” (po angielsku „Wrath of the Heavens”), ta sama nazwa dla obu płci. Wybór autora (3481-C, 25.12).

## Portrety rundy 3: z którego zamówienia jest który

Zamówienia są w grupie `skins` w `art/prompts.json` na gałęzi roboczej, wzory w `art/references/skins-epic/round-3/`. Dziesięć zamówień po 4 wersje.

- `wojowniczka-A`, `wojowniczka-B`: `epic3-warrior-woman`, wersje 1 i 3. Wzór: przyjęty Wojownik A. Ręcznie: skóra w kolorach gry, świecące błękitne oczy, usta.
- `magini-A`: `epic3-mage-woman`, wersja 4. Ręcznie: pioruny w chmurze i na dłoni takie jak u Maga A, twarz, złoto.
- `magini-B`: `epic3-mage-woman`, wersja 1 z koroną z wersji 3. Ręcznie: korona, młodsza twarz, złoto.
- `smoczy-A`: `epic3-archer-dragon3`, wersja 2 (skrzydła, łuk, strzała) z korpusem, głową i prawą nogą wersji 4. Dwa wcześniejsze zamówienia (`epic3-archer-dragon`, `epic3-archer-dragon2`) ucinały stopy albo łuk, więc wzór złożyłem ręcznie z ich najlepszych części.
- `smoczy-B`: `epic3-archer-dragon3`, wersja 3. Ręcznie: prosta cięciwa od końca do końca, żar między łuskami, płonąca strzała w drugiej dłoni, oko czaszki.
- `aniol-A`: `epic3-cleric-angel2`, wersja 4, na wzorze z `epic3-cleric-angel` (wersja 3) ze skrzydłami do ziemi i żarem na piórach. Ręcznie: głowica buławy, aureola, twarz, pióra pod przedramieniem.
- `czas-A`: `epic3-cleric-time`, wersja 3 z twarzą wersji 1. Ręcznie: wszystkie cyfry rzymskie od nowa, druga wskazówka (dziesięć po dziesiątej), piasek za butami.
- `ksiezyc-A`, `ksiezyc-B`: `epic3-shadow-moon2`, wersje 1 i 2. Pierwsze zamówienie (`epic3-shadow-moon`) dało zbroję i głowę prawie jak u „Władcy Cieni”, więc drugie poszło na własnym wzorze: długi płaszcz, szarfa, większy półksiężyc. Ręcznie: twarze, świecące linie zbroi, klamra w kształcie półksiężyca (A).

Czego ta runda nauczyła: autorowi podoba się człowiek z odsłoniętą twarzą i jeden wielki znak widoczny z daleka (korona, góry, zegar, półksiężyc, skrzydła). Świeci tylko to, co należy do postaci: oczy, szczeliny zbroi, brzegi płaszcza, broń.

# Etap 2: chody i jazda (25.12), bez efektów

Pliki w `ruch/`: `<kto>-chod.mp4` (siedem pętli w tempie gry, potem jedna trzy razy wolniej), `<kto>-jazda-1.mp4` i `-2.mp4` (kłus na Koniu z gry), arkusze gry `<kto>-chod-gra.png` (1024 × 128, 8 klatek) i jeźdźcy `<kto>-jazda-N-gra.png` (96 × 104, siodło w 42, 67) z powiększeniami `-x6.png`.

- Klatki startowe: `skin-epic-warrior-male` (wersja 4) i `skin-epic-mage-male` (wersja 3) w grupie `walk-starts`, wzory: przyjęty portret i szary manekin w pozie 2. Poprawione ręcznie przed animacją (pięść Wojownika, żyłka na twarzy Maga, woda między nogami) i zapisane jako `art/references/walks/start/skin-epic-<klasa>-male.png`.
- Animacja: `art/walks.json`, po dwie na postać. Wojownik z ziarna 466850613 (płaszcz trzyma jeden kształt), Mag z 1426537117.
- Czyszczenie: `walk-palette.py`, `walk-outline.py`, `walk-dark-outline.py --dark-edges`. Koronę z piorunów kładzie się dopiero po obrysie, bo narzędzie bierze jej blask za jasny brzeg i przycina ostrza.
- Twarz (u Maga z koroną) to w każdej klatce ta sama twarz klatki startowej, co do piksela. Góra na barku Wojownika przesuwa się z ręką o 6 pikseli, chmura na barkach Maga o 3.
- Jeźdźcy: `rider6-skin-epic-<klasa>-male`, po 4 wersje, do wyboru dwie: Wojownik 2 i 3, Mag 1 i 3, na dużym płótnie i w skali 1 (`rider-place.py`, `rider-bake.py`), w kolorach klatki startowej chodu. Głowa Maga to głowa z chodu, pomniejszona o całe wiersze i kolumny. Chmurny płaszcz Maga 1 skrócony, żeby kończył się nad stopą.
- Dłonie puste jak u wszystkich ostatnich form i skórek: młot i kostur zostają na portretach.
- Skrypty: `walk/` (zamówienia, poprawki klatek, filmy).

# Runda 4 (25.12, w nocy)

## Co wynikło z ocen rundy 3

- Przyjęte: Wojowniczka A, Magini A, Łowca Smoków B (z uwagą: „okey, ale trzeba twarz przerobić, niewyraźna, szczególnie oczy”), chody obu mężczyzn i ich pierwsi jeźdźcy. Cień zostaje „Zmierzchnicą” (3478-B) na stałe.
- Odrzucone: Upadły Anioł („zbyt podobny do Łowcy Smoków”), Władca Czasu („Zbyt nudny i generyczny”), Krwawy Księżyc („to juz lepiej cos unikalnego jak ta opcja przyjęta wcześniej”).
- Wniosek: najpierw pomysł, jakiego jeszcze nie było, dopiero potem efektowność. Anioł, zegarmistrz i czerwony zabójca to dla autora nuda.

## Portrety (`ocena4/`): z czego powstał który

- `smoczy-B2`: bez zamówienia. Przyjęty smoczy-B z twarzą malowaną ręcznie (`art4/hunter.py`, wariant d); poza twarzą nie zmienił się żaden piksel.
- `witraz-A` „Żywy Witraż”: `epic4-cleric-glass2`, wersja 1 z częściami wersji 4, na własnym wzorze (`glass-pattern.png`, `glass_pattern.py`) złożonym po pierwszym zamówieniu `epic4-cleric-glass`. Ręcznie: szyby szaty, rozeta, tęcza z pryzmatu, twarz.
- `glebiny-A` „Władca Głębin”: `epic4-cleric-deep`, wersja 3. Ręcznie: żywy koralowiec w koronie, twarz, perła, światła na meduzie.
- `glebiny-B`: bez zamówienia. Ten sam król młodszy i bez brody, namalowany na glebiny-A; reszta co do piksela.
- `cma-kobieta-A`, `cma-kobieta-B`: `epic4-shadow-woman`, wersje 1 i 2. Ręcznie: półmaska, napierśnik (rysunek miał męski tors), okrągła klamra, bo prostokątna wyglądała jak krzyż.
- `lowczyni-A`, `lowczyni-B` „Łowczyni Smoków”: namalowane na smoczy-B2 (`art4/huntress.py`). Zamówienie `epic4-archer-woman` powtórzyło strój mężczyzny i dało pomysły: rozpuszczone włosy, warkocz, płonący łuk. Ręcznie: twarz, włosy, łuska na piersi, węższa talia. W A włosy żarzą się na końcach, w B płonie łuk, a w warkoczu tli się żar. Kościanej łapy na ramieniu z rysunku nie ma, bo wyglądała dziwnie.

## Chody i jazda kobiet i Cienia (`ruch/`, gotowe pliki i maski w `ruch/final/`)

- Klatki startowe: `skin-epic-warrior-female-2` (wersja 3), `skin-epic-mage-female-2` (wersja 1), `skin-epic-shadow-male` (wersja 2), poprawione ręcznie (`walk/start_fix4.py`). Pierwsze zamówienia kobiet były za wysokie albo za szerokie. Pomogło podanie przyjętego obrazka mężczyzny jako głównego wzoru: ta sama poza, wielkość i miejsce, tylko kobieta.
- Animacje, ziarna: Wojowniczka 929928041, Magini 1293471852, Cień 618633751.
- Czyszczenie: `walk/clean4.py` (narzędzia gry i jedna głowa we wszystkich klatkach), potem `walk/fix4.py` (poprawki klatka po klatce). Magini ma rozcięcie szaty w każdym kroku, tak jak Mag; rysunek gubił je w klatkach 2, 7 i 8. Czaszka na skrzydle Cienia to wszędzie ten sam rysunek, pochylony razem z materiałem (`walk/emblem4.py`).
- Zmierzone: głowa co do piksela ta sama w 8 klatkach każdego chodu, żadnych dziur ani zgubionych pikseli, linia stóp i kadr jak u przyjętych mężczyzn.
- Jeźdźcy (`walk/riders_fix4.py`): Wojowniczka i Cień z zamówień `rider6-skin-epic-…` (wybór w `walk/picks4.json`), Magini na przyjętym jeźdźcu Maga z własną głową, włosami i długą szatą. Wojowniczka i Magini mają po jednym, Cień dwóch do wyboru.
- Maski dla efektów: jeden kolor na część (`ruch/final/masks.json`, `walk/masks4.py`). Dla Cienia doszły: czaszka, pierścień i sztylety ze światła (tylko na portrecie).

## Czego jeszcze nie ma

- Oceny autora: cała runda 4.
- Chodów i jeźdźców: Łowca i Łowczyni Smoków, kobieta Cienia, Kleryk.
- Kobiety Kleryka: narysuje się ją po wyborze autora między „Żywym Witrażem” a „Władcą Głębin”.
- Odcieni skóry. Skóra jest wszędzie w kolorach gry, więc narzędzia do odcieni zadziałają.
- Broni w chodzie: dłonie są puste, jak u ostatnich form i skórek.

# Runda 5 (25.12, w nocy)

## Łowca Smoków: chód i jazda (`ruch/`, gotowe pliki i maski w `ruch/final/lowca-smokow-male…`)

- Klatka startowa: `skin-epic-archer-male`, wersja 2. Główny wzór to przyjęty chód Wojownika (ta sama poza, wielkość i miejsce), drugi to portret smoczy-B2. Wszystkie cztery wersje miały od razu dobrą pozę, więc tak zamawiać kolejne.
- Ręcznie (`walk/start5.py`): czaszka na barku wzięta wprost z przyjętego portretu, bo na rysunku patrzyła do tyłu; oko, broda i włosy w kolorach portretu; jasne pazury skrzydeł.
- Animacja: ziarno 836121069. Rysunek trzymał skrzydła sztywno i gubił pięść w klatkach 1 i 8, a czaszka przeskakiwała o 5–6 pikseli.
- Po poprawkach (`walk/fix5.py`): bliższe skrzydło to jeden rysunek, jego koniec kołysze się o 4 piksele i jest najbliżej ciała, gdy nogi się mijają. Czaszka to jeden rysunek na gładkim torze razem z ręką. Żar na piersi i na spódnicy biegnie w każdej klatce po tych samych brzegach płyt.
- Zmierzone: głowa i czaszka co do piksela te same w 8 klatkach, linia stóp jak u przyjętego Wojownika.
- Jeźdźcy (`walk/riders5.py`): ciało z `rider6-skin-epic-archer-male`, wersja 2, skrzydła z wersji 2 (przy plecach) i 4 (odchylone do tyłu). Głowa z chodu pomniejszona o całe wiersze i kolumny, czaszka narysowana osobno dla tej wielkości.
- Różnica wobec portretu: tam żar tli się plamami między łuskami, a w chodzie i jeździe biegnie liniami po brzegach płyt, bo tak czyta się z daleka.
- Nowe kolory masek: żar, oko czaszki, płomień strzały (tylko portret).

## Odcienie skóry (`odcienie/`)

- Nazwy jak w grze: `skin-mountain-spirit-…` (Duch Gór) i `skin-wrath-of-heavens-…` (Gniew Niebios). Mężczyźni: portret, chód i jeździec, kobiety: na razie sam portret, bo ich chody i jeźdźcy czekają na ocenę.
- Zrobione narzędziami gry (`portrait-tones.py`, `walk-tones.py`, `rider-tones.py`) bez zmian w ich kodzie. Do gry trzeba dołożyć cztery maski z `odcienie/tools/portrait-masks/` i wpisy z `walk-tones.json` i `rider-tones.json` z tego samego katalogu, wtedy narzędzia odtworzą te same pliki.
- W chodzie i jeździe skóra ma `span` od -0,35 do 0,6. Bez tego narzędzie brało najczęstszy kolor twarzy za światło: skóra wychodziła jaśniejsza niż na portrecie, a cień był za płytki.
- Bez zmian zostają oczy, rzęsy, żyłka na twarzy, korona i pioruny. Usta kobiet trzymają swój kolor i tylko ciemnieją z odcieniem, wargi mężczyzn są w kolorze skóry (u Maga lekko czerwieńsze).
- Sprawdzone: w żadnym z ośmiu odcieni nie zmienił się piksel spoza skóry. Obejrzane wszystkie arkusze `arkusz-…png`, twarze i dłonie w powiększeniu.

# Runda 6 (25.12, nad ranem)

## Jak teraz powstają twarze

- Twarz malowana ręcznie odpadła dwa razy, więc głowę rysuje PixelLab w masce (`"tool": "inpaint"`, przezroczyste tło): biel maski rysuje od nowa, a reszta zostaje co do piksela. Jedno wywołanie to jeden obrazek, więc 4 wersje to 4 wywołania.
- Oczy muszą mieć jasną tęczówkę: niebieską, zieloną, bursztynową albo fioletową. Brązowa zlewa się w tej wielkości z rzęsami w ciemną plamę.
- Maskę robić o 2–3 piksele szerszą niż głowa. Gdy głowa jest odwrócona, dalsze oko ginie przy krawędzi, więc w poleceniu pisać „seen from the front and turned only a little”.

## Portrety (`ocena5/`): z czego powstał który

- `smoczy-C`, `smoczy-D` (na smoczy-B): `epic6-hunter-head-a` 2116165944, `epic6-hunter-head-b` 1718892852.
- `cma-kobieta-C`, `cma-kobieta-D` (na cma-kobieta-A i B): `epic6-moth-woman-head-a` 1876617074, `epic6-moth-woman-head-b` 347942227. Czułki narysowane osobno (`antennae6.py`): cienkie, długie, w ciemniejszym beżu, bo krótkie i jasne wyglądały jak uszy królika.
- `lowczyni-C`, `lowczyni-D` (na lowczyni-A i B): `epic6-huntress-head-a` 391289610, `epic6-huntress-head-b` 363594757.
- `witraz-B` „Żywy Witraż”, okno za plecami: postać `epic6-glass-e` 950005241, wersja 1. W maskach: okno `epic6-window-a` 1853215798, głowa `epic6-glass-face-a` 1762410249, spódnica `epic6-glass-skirt-a` 900047124. Ręcznie (`finish_a.py`): żelazny połysk ramy, gładka klamra, jedna szyba na piersi.
- `witraz-C` „Żywy Witraż”, płaszcz dnia i nocy: postać `epic6-glass-f` 1210147089, wersja 2. W maskach: niebo `epic6-glass-sky` (ołów z 451296145, światło z 720678417), zbroja `epic6-glass-armour-b` 1741007494, dół płaszcza `epic6-glass-low-b` 2008827549, głowa `epic6-glass-face-c` 1629457477. Ręcznie (`finish_b.py`): prawa pięść to odbicie lewej, światło na ziemi wzięte z rysunku witraz-B, jedna szyba na brzuchu.
- Szwy zbroi nie mogą krzyżować się na piersi, bo na szkle od razu wychodzi z nich krzyż. Linie nieba nie mogą rozchodzić się od słońca, bo wychodzi koło ze szprychami.
- Nie udało się: wzór złożony ręcznie jako główny obrazek (`epic6-glass-c`). PixelLab przerysował go na płasko. Lepszy był sam opis słowami, a potem części w maskach.

## Odcienie skóry (`odcienie/`)

- Doszły chody i jeźdźcy obu kobiet (Duch Gór, Gniew Niebios) oraz portret, chód i jeździec mężczyzny Zmierzchnicy. Razem pięć wyglądów po dziewięć odcieni.
- Zmierzchnica nie miała jeszcze nazwy w grze (gałąź `ccr-w78`), więc jej pliki nazywają się `skin-moth-male`.
- Sprawdzone: obrazki wyjściowe czterech pierwszych wyglądów są co do piksela te same co w `ccr-w78`. W żadnym odcieniu nie zmieniły się oczy, usta, żyłka na twarzy, korona ani kość. Trochę pikseli w kolorze skóry zostało w chodzie Gniewu Niebios (15 u kobiety, 4 u mężczyzny). To złoto błyskawicy na piersi, nie skóra.

## Co dalej

- Po wyborze twarzy Łowcy Smoków: ta sama głowa w chodzie i u jeźdźca (`walk/start5.py`, potem `fix5.py`, `riders5.py`, `films5.py`, `masks5.py`).
- Po wyborze Żywego Witraża: kobieta na wzór wybranego mężczyzny, potem chód i jazda. Z boku okno z `witraz-B` widać jako szklany płaszcz opadający za plecami, więc klatkę startową trzeba tak opisać od razu.
- Chody i jeźdźcy: Łowczyni Smoków, kobieta Zmierzchnicy, Kleryk.

# Runda 7 (25.12, przed południem)

## Co wynikło z ocen rundy 6

- Odrzucone: Łowca Smoków w całości („nie no jednak widze ze brzydki portret, dziwnie wszystko jest trzymane i nienaturalnie”), razem z chodem i jeźdźcami, obie Łowczynie i oba Żywe Witraże. Kobieta Zmierzchnicy bez maski też („maska musi być”).
- Przyjęte: wszystkie odcienie skóry.
- Wniosek: autor patrzy, czy człowiek trzyma rzeczy tak, jak trzymałby je naprawdę. Łuk stoi więc pionowo przy boku, dolnym końcem na ziemi, dłoń jest zaciśnięta na majdanie, druga leży na pasie, a strzały nie ma wcale.

## Portrety (`ocena6/`): z czego powstał który

- `cma-kobieta-E`: twarz 3502-A i maska przyjętego mężczyzny (3478-B) co do piksela, założona pod diadem. Ręcznie: pełniejsze usta. Maski narysowane przez PixelLab (`epic7-moth-woman-a`) miały namalowane brwi i wyglądały jak makijaż.
- `cma-kobieta-F`: kaptur i maska mężczyzny na jej ciele, usta, broda, szyja i kosmyk włosów z 3502-A (`moth7.py`).
- `jesien-A` „Złota Jesień”: postać `epic7-archer-autumn2`, wersja 2, na wzorze z `epic7-archer-autumn`. W maskach: liście `epic7-autumn-leaves` 908334944, głowa `epic7-autumn-head` 53072204. Ręcznie: usunięta gałąź za barkiem, złoty sok w łuku i świetlista cięciwa.
- `zmij-A` „Żmijowy Łuk”: postać `epic7-archer-wyrm3`, wersja 4, w odbiciu lustrzanym, żeby dwaj łucznicy nie stali tak samo. W maskach: głowa smoka `epic7-wyrm-dragon` 1979106894, głowa mężczyzny `epic7-wyrm-head` 677013931. Ręcznie: rozplątany ogon, pięść i klamra z wersji 2, jaśniejsze tęczówki.
- `dzwon-A` „Spiżowe Serce”: mężczyzna wycięty z `epic7-cleric-bell`, wersja 4, z pancerzem przebarwionym na ciemną stal. W maskach: dzwon `epic7-bell` 843138194, głowa `epic7-bell-head` 359917190. Ręcznie: światło we wnętrzu dzwonu, równy obrys.
- `organy-A` „Srebrny Hymn”: postać `epic7-cleric-organ3`, wersja 4. W maskach: dolne końce wież `epic7-organ-low` 223807581, głowa `epic7-organ-head` 1143855693. Ręcznie: lewa wieża jako odbicie prawej i laska z bursztynową gałką, bo srebrny kostur ginął na tle piszczałek.
- Składanie: `art7/make7.py` (zależy od `autumn7.py`, `wyrm7.py`, `bell7.py`, `organ7.py`).

## Pomysły sprawdzone i odłożone (`epic7-…`, szkice na `art-drafts`)

- Łucznik: Żywe Srebro (wyszedł obcisły kombinezon), Łowca Mamutów (za blisko łowców w futrach), Kameleon (zwykły elf w kolorowym płaszczu).
- Kleryk: Żywa Księga (zwykły mag), porcelana sklejona złotem (biały rycerz), Tkacz Losu (ładny gobelin ze złotym drzewem, ale postać mało epicka).

## Jak zamawiać, żeby wyszło

- Najpierw jedno wywołanie na pomysł (4 wersje za około 8 centów) dla kilku naprawdę różnych pomysłów, potem wybór z rysunków.
- Do pozy dawać portret Snajpera jako wzór samej postawy, z dopiskiem, czego z niego nie brać.
- Wielkiego rekwizytu za plecami nie zmniejszać razem z postacią, bo robi się z niego kasza. Lepiej wyciąć postać i kazać PixelLab narysować rekwizyt za nią w masce.

## Co dalej

- Kobiety Łucznika i Kleryka dopiero po wyborze mężczyzn, a chody i jazda po przyjęciu portretów.
- W chodzie dzwon i organy są na plecach, więc z boku widać je za postacią. Dłonie są puste, jak u wszystkich.

# Runda 8 (25.12, południe)

## Co wynikło z ocen rundy 7

- Przyjęta kobieta Zmierzchnicy 3509-A (`cma-kobieta-E`). Odrzucone: Złota Jesień („zbyt ludzkie i mało epickie te propozycje”), Żmijowy Łuk, Spiżowe Serce („nie powinno być nic tak dużego za plecami, do tego zbyt ludzkie i mało epickie”), Srebrny Hymn.
- Wniosek z wszystkich ocen: mit ma być NA postaci, a nie obok niej. Półmaska albo korona, świecące oczy, włosy albo płaszcz z czegoś niemożliwego, dwa albo trzy kolory, spokojna postawa. Ciało zostaje ludzkie, a za plecami nie stoi nic wielkiego.

## Portrety (`ocena7/`): z czego powstał który

Numer to ziarno szkicu na `art-drafts`. Składa je `art8/make8.py` (podstawy i maski: `base8.py`, `base8b.py`, `base8c.py`; polecenia: `prompts8.py`).

- `lucznik-A` „Ptak z Wyraju”: postać `epic8-wyraj2` 1800032495, wersja 4. W maskach: twarz od przodu `epic8-wyraj-mask2` 1809945058, pióra zamiast łysej złotej czaszki `epic8-wyraj-brow` 1477683503. Ręcznie: szare plamy na piórach na złoto, złote linie na piersi się nie krzyżują, jaśniejsza dłoń na łuku, palce dłoni na pasie.
- `lucznik-B` „Łowca Smoków”: postać `epic8-dragon3` 822409339, wersja 2. W maskach: czaszka `epic8-drag-head` 270277050, zbroja `epic8-drag-armour` 645415324. Ręcznie: obcięte końce skrzydeł nad barkami, łuk z kości, skóra szczęki w kolorze gry, linia ust, cała klamra, odblask ognia na nogach.
- `kleryk-A` „Żywy Witraż”: postać `epic8-glass2` 1826621873, wersja 2 z naramiennikami z wersji 3. W maskach: półmaska `epic8-glass-mask` 434873996, szata i rękawy `epic8-glass-robe` 548271380, napierśnik z szybek `epic8-glass-chest` 1999816901. Ręcznie: naturalna skóra twarzy i dłoni, cała pięść na pasie.
- `kleryk-B` „Złote Blizny”: postać `epic8-porcelain2` 1541156646, wersja 1. W maskach: zbroja `epic8-porc-armour` 483726773, głowa z koroną z odłamków `epic8-porc-crown` 209539577. Ręcznie: świecące oczy, ciemny obrys korony, chłodniejsza porcelana i światło w pęknięciach, palce rękawicy na pasie.

## Czego nie brać

- Porcelana z koroną ze złotych promieni: wyglądała jak Gniew Niebios.
- Smok z końcami skrzydeł nad barkami: zaraz robi się z nich coś wielkiego za plecami.
- Maska sokoła na gładkiej złotej czaszce: wygląda jak łysy człowiek w hełmie. Pióra mają rosnąć od samej krawędzi maski.

## Jak zamawiać, żeby wyszło

- Twarz w masce zamawiać od razu od przodu („seen straight from the front, symmetrical”). W trzech czwartych jedno oko zawsze ginie.
- Dobrą postać poprawiać częściami: osobna maska na głowę, osobna na zbroję, osobna na szatę. Każda daje 4 wersje do wyboru, a reszta rysunku zostaje co do piksela.
- Światło na białym widać dopiero wtedy, gdy biel obok jest chłodniejsza i trochę ciemniejsza.

## Kobieta Zmierzchnicy (`zmierzchnica-female`)

- Chód (`walk/moth_walk8.py`): jej głowa, włosy, futro i tułów z własnej klatki startowej (`skin-epic-shadow-female` 77815438, wersja 4; tułów z profilu `epic8-moth-torso` 596857400) na nogach, rękach i płaszczu z przyjętego chodu mężczyzny.
- Jeźdźcy (`walk/riders8.py`): `rider6-skin-epic-shadow-female` 917786833, wersje 1 i 4. Druga ma ciało pierwszej, a własną głowę, włosy i skrzydła. Ręcznie: oko, pierścień z czaszką, wodze do dłoni.
- Filmy (`walk/film8.py`) 1360 × 1520 na drodze z gry, bez pyłku. Maski dla efektów: `walk/finals8.py`.
- Odcienie: narzędzia gry bez zmian, ustawienia w `odcienie/tools/`. Dla drugiego jeźdźca jest osobny wpis `rider-tones-jezdziec-2.json`, a gotowe pliki leżą w `odcienie/riders-2/`.

## Co dalej

- Kobiety Łucznika i Kleryka po wyborze mężczyzn: ta sama maska i ten sam pomysł, jej twarz i włosy.
- Chody i jazda po przyjęciu portretów. Z boku półmaska potrzebuje własnej klatki startowej, tak jak u Zmierzchnicy.

# Runda 9 (25.12, wczesne popołudnie)

## Co wynikło z ocen rundy 8

- Przyjęte: Ptak z Wyraju (3520-A) i Żywy Witraż (3521-A). Odrzucone: Łowca Smoków z czaszką (3520-B) i Złote Blizny (3521-B).
- Kobieta Zmierzchnicy: chód 3517, jeździec 1 (3517-1) i odcienie 3518 przyjęte, jeździec 2 odrzucony.

## Kobiety (`ocena8/`): z czego powstała która

Składa je `art9/make9.py` (części z pierwszej tury: `base9.py`, polecenia: `prompts9.py`). Maska jest w każdej co do piksela z przyjętego mężczyzny.

- `lucznik-kobieta-A`: `epic9-bird-woman-a2`, wersja 3. `lucznik-kobieta-B`: `epic9-bird-woman-b2`, wersja 1, z zaciśniętą dłonią z wersji 2 `a2`.
- `kleryk-kobieta-A`: `epic9-glass-woman-a2`, wersja 4, z napierśnikiem i laską z wersji 1, bo jej własny napierśnik miał krzyż. `kleryk-kobieta-B`: `epic9-glass-woman-b2`, wersja 1.
- Ręcznie: usta, dłonie na pasie, cięciwy, niebieski połysk czarnych włosów.
- Pierwsza tura Ptaka wzięła czułki od Zmierzchnicy, bo jej portret był drugim wzorem. Drugi wzór ma nie mieć niczego, czego nie chcemy na nowej postaci.

## Chody i jazda mężczyzn

- Klatki startowe: główny wzór to przyjęty chód (Ptak: Zmierzchnica, Witraż: Gniew Niebios), drugi to portret. Wszystkie cztery wersje miały od razu dobrą pozę. Ręcznie (`walk/start9.py`): goła pięść Ptaka. Głowa Witraża od nowa w masce (`epic9-glass-head`), bo z boku widać było łysą głowę z uchem.
- Animacje, ziarna: Ptak 935821832, Witraż 1587141764 (spokojny płaszcz), a nogi w klatkach 7 i 8 z 660332805. Limit kosztu dla `animate.sh` to 0,06 USD na wersję, choć prawdziwa cena to 0,008.
- Spokojny płaszcz trzeba opisać wprost: „hanging down steeply close behind his back and legs, never lifted, never spread like a wing”.
- Poprawki: `walk/fix9_bird.py` i `walk/fix9_glass.py` (po `clean9.py`). Pióropusz w klatce 7 i 8 zamieniony tak, żeby kołysał się równo z krokiem, jedno pawie oczko we wszystkich klatkach, pięści z palcami.
- Jeźdźcy (`walk/riders9.py`): Ptak z `rider6-skin-epic-bird-male-2`, wersje 1 i 2 (pierwsze zamówienie dało gołe ramiona i złoty hełm), Witraż z `rider6-skin-epic-glass-male`, wersje 1 i 2, z maską domalowaną dookoła głowy.
- Maski dla efektów (`walk/finals9.py`) mają nowe części: plume, plumeEye, crest, string, chest, panes, shards, crystal.
- Odcienie mężczyzn gotowe dla obu jeźdźców (`tones/tones9.py`, `sheets9.py`, `deliver9.py`), id robocze `skin-bird-of-vyraj` i `skin-living-glass`.

## Co dalej

- Po wyborze kobiet: ich chody i jazda. Nogi, ręce i płaszcz można wziąć z chodów mężczyzn, tak jak u Zmierzchnicy, a Witraż ma długą suknię, więc potrzebuje własnej animacji.
- Potem dziewięć odcieni kobiet tymi samymi skryptami.

# Runda 10 (25.12, wieczór)

## Co wynikło z ocen rundy 9

- Przyjęte: kobiety 3525-B i 3526-B, drudzy jeźdźcy 3527-2 i 3528-2, dziewięć odcieni mężczyzn. Odrzucone: wersje A kobiet i pierwsi jeźdźcy.
- Chody obu mężczyzn odrzucone: „stuttering występuje”.

## Skąd się brało szarpanie

- Winny jest wspólny szkielet projektu: dłoń idzie po nim krokami 6,7, 7,0, 12,3, 10,5 piksela, stopa 7,4, 7,7, 16,7, a tułów opada na raz o 3 piksele. Każdy chód z PixelLab to dziedziczy, także przyjęte.
- Droga w grze cofa się o 94 piksele na sekundę, a chód ma 8 klatek na sekundę, więc stopa na ziemi ma się cofać o 11,75 piksela na klatkę. U Zmierzchnicy cofa się o 8, 9, 12, więc w ciągu kroku ślizga się o 7 pikseli.
- Film dokładał swoje: `film8.py` przesuwał drogę o całe piksele gry, czyli o 16, 16, 24 piksele ekranu, i za wolno (56 pikseli na sekundę).

## Jak powstał równy chód (`even/`)

1. `skeleton_even.py`: szkielet z tego samego manekina, z równymi krokami, dłońmi na cosinusie i tułowiem 0, −1, −2, −1 w obu krokach. Wpisany do `art/walk-poses.json`, zamówienie `even_order.py`.
2. Klatka startowa bez płaszcza (`bodies.py`): PixelLab animuje samo ciało i rysuje je wtedy ostro. Ziarna: Ptak 1117685547, Witraż 616788269 (po 4 wersje, razem około 0,07 USD).
3. `cloaks.py`: płaszcz to jeden rysunek zawieszony za plecami, wychylany gładką krzywą. Pawie oczko jest rysowane osobno i nie zmienia kształtu.
4. `compose.py`: jedna głowa we wszystkich klatkach, pięści z palcami dokładnie na torze wahadła, nogi pochylone od biodra tak, żeby pięta szła 76, 64, 53, 40 (Ptak) i 76, 64, 52, 41 (Witraż).
5. Ręka mija te same miejsca w przód i w tył, więc klatki 2 i 8, 3 i 7 oraz 4 i 6 mają ten sam rysunek tułowia, rąk i szaty. Różnią się tylko nogami.
6. `even_check.py` mierzy każdą część w każdej klatce, `film_check.py` mierzy kroki drogi w gotowym filmie.

## Filmy (`even/film10.py`)

- Scena rysowana od razu ośmiokrotnie powiększona, droga idzie o 31 albo 32 piksele ekranu na klatkę filmu, kraina o 10. Prędkości i miejsce postaci na drodze są z gry (`data/animations.json`, `styles.css`).
- `film60.py`: te same filmy w 60 klatkach na sekundę.

## Kobiety: jak zrobić to samo

- Ten sam szkielet i klatka startowa bez płaszcza. Długie włosy też zdjąć i zawiesić jak płaszcz.
- Na końcu `even_check.py`. Każda linia ma być co najmniej tak równa jak u Zmierzchnicy.

# Runda 11 (25.12, wieczór): chody i jazda obu kobiet

## Z czego powstała która

- Wzorem klatki startowej było ciało mężczyzny bez płaszcza (`…-male-even.png`), a drugim obrazkiem jej przyjęty portret. Dzięki temu poza, wielkość, maska i zbroja zgadzają się od razu, a głowa, włosy i figura są jej.
- Ptak z Wyraju: `skin-epic-bird-female` 543069397, wersja 1. Chód na równym szkielecie: ziarno 174027151.
- Żywy Witraż: `skin-epic-glass-female` 955160665, wersja 2. PixelLab dał jej szatę mężczyzny, więc długa suknia z fioletowym dołem powstała w masce (`epic10-glass-gown` 1007556405). Chód: ziarno 760633666.
- Jeźdźcy Ptaka: `rider6-skin-epic-bird-female` 568167238, wersje 1 i 4.
- Jeźdźcy Witrażu: pierwsze zamówienie dało postać za dużą i uciętą. Drugie (`rider6-skin-epic-glass-female-2` 70113047, wersje 2 i 3) poszło ze wzorem uciętym nad suknią (`glass-woman-top.png`) i z wielkością manekina w poleceniu. Potem w maskach: szybki na udzie (`epic10-glass-rider` 142589928) i tył sukni za nogą (`epic10-glass-rider2` 800022916 i 1632205505).

## Jak powstał równy chód (`even/composew.py`)

- Przed animacją zdjęte są długie włosy (`women.py`). Wracają jako jeden rysunek, który kołysze się jak płaszcz. Pasma przy twarzy i głowa są we wszystkich klatkach te same.
- Ptak: te same narzędzia co u mężczyzny, własne obrysy nóg. Klatki 3 i 7 mają tułów z klatki 7, bo tam ręka była bliżej środka.
- Witraż: trzy warstwy. Buty z każdej klatki osobno, suknia z jednego kroku użyta w obu, tułów jak u mężczyzn. Gdy nogi się mijają, suknia to ta z klatki 2 ze zwężonym dołem, bo własne rysunki PixelLab były tam rozmazane.
- Pięści kobiet są o piksel mniejsze.
- Skóra twarzy i szyi ma wspólne kolory gry, żeby odcienie ją znały. Materiał, który przypadkiem miał taki sam kolor, jest przesunięty o jeden stopień.

## Pliki

- `ruch/final/ptak-z-wyraju-female*`, `ruch/final/zywy-witraz-female*` (`finals10w.py`). W maskach jest nowa część `hair`.
- Odcienie (`tones/tonesw.py`): `skin-bird-of-vyraj-female`, `skin-living-glass-female`, drugi jeździec w `odcienie/riders-2`.
- Filmy: `film10w.py`, po dwa na kobietę, osobno dla każdego jeźdźca.

## Napierśnik Witrażu (poprawka z 25.12, noc)

- Pierwszy napierśnik w chodzie i u obu jeźdźców wyglądał jak nagie, złote ciało. Teraz to zamknięty pancerz z płaskich szybek w ciemnym ołowiu, z kołnierzem i brązową krawędzią przy ramieniu i przy pasie.
- PixelLab dał po cztery szkice (`epic11-glass-cuirass`, najbliższy 341415474, i `epic11-glass-rider-cuirass`). Ostateczny napierśnik jest rysowany ręcznie, szybka po szybce, według linii ołowiu i kolorów z portretu 3526-B (`even/cuirass.py`), bo w każdej klatce musi być ten sam.
- W chodzie jest jeden rysunek (`WALK`) dla wszystkich ośmiu klatek. Przesuwa się z ciałem, a naramiennik i ręka go zasłaniają. Mniejszy (`RIDE`) mają obaj jeźdźcy.
- Pas też jest teraz jeden we wszystkich klatkach. Wcześniej w klatkach 2–8 leżał piksel wyżej albo piksel dalej do przodu.
- Maska `chest` bierze szybki prosto z rysunku: bez ołowiu, kołnierza i krawędzi. Klamra i złote części pasa zostały w niej jak u mężczyzny.
- Napierśnik mężczyzny jest bez zmian.

## Jeźdźcy Ducha Gór i Gniewu Niebios z chodu (25.12, noc)

- Autor odrzucił twarze malowane ręcznie, a potem jeźdźca narysowanego od zera z portretu (3561): „nie wygląda wcale jak w chodzie a musi byc prawie identyczny”. Jeździec jest więc teraz samym chodem, tylko siedzącym.
- Kolejność, w `ride3/`:
  1. `compose.py`: klatka 5 chodu (bliższa ręka z przodu) w pełnej wielkości. Od pasa w górę zostają piksele chodu. Udo, uniesione przedramię i krótszy dół płaszcza to tylko wzór.
  2. `masks.py` i `inpaint` w PixelLab: udo, kolano, przedramię i pięść narysowane w masce, reszta nietknięta.
  3. `full.py`, potem `/resize` w PixelLab (nowe `{"tool": "resize"}` w `tools/generate-portraits-pixellab.mjs`): ze 128 na 97 px, czyli 0,758 chodu. Około centa za wersję. Ciało jest wtedy prawie gotowe, ale oczy wychodzą niewyraźnie.
  4. `heads3.py` i jeszcze raz `inpaint`: sama głowa w masce, ze wzorem 0,82–0,85 głowy z chodu.
  5. `fin.py`: tylko kolory i krawędzie (skóra w odcieniach z chodu, czarny obrys, krótkie wodze). Żadnego rysu twarzy nie maluje się ręcznie.
- Wybrane szkice (ziarna), wersja 1 i 2:
  - Duch Gór, on: nogi i ręka 1952010555, 750795679; ciało 1919525517, 1647153877; głowa 1040550223, 678468661.
  - Gniew Niebios, on: 145604624, 1749057233; 2036567376, 1020627419; 1852993270, 451392348.
  - Gniew Niebios, ona: 998725853, 1063374024; 358225061, 902642942; 1645698301, 950402389.
- Korona Gniewu: w wersjach 1 i 2 cztery proste, pionowe promienie. Trzecia to pierwsza z koroną z chodu, gdzie promienie odchylają się w tył i w przód (`crown3.py`, u niego szkic 2, u niej szkic 1).
- Płaszcze burzowe są z lewej i na dole trochę krótsze niż w chodzie, bo obraz jeźdźca ma 96 px szerokości.
- Duch Gór, ona (3562-2, przyjęta) powstała wcześniej, w `ride2/`: ciało z PixelLab zmniejszone, głowa w wielkości z chodu.
- Pliki do oceny: `jezdzcy2/`. Odcieni, masek i efektów jeszcze nie ma.

## Gniew Niebios, on: nowy chód w dwóch wersjach (26.12, noc)

- Autor odrzucił całość („Do wygenerowania od nowa i chód i jazda, paskudnie wyglądają wszystkie wersje”), portret zostaje. Są dwie wersje do wyboru, pliki w `gniew-nowy/`:
  - A: gładki, ciężki fioletowy płaszcz w długich fałdach, jedna cienka błyskawica wzdłuż fałdy, dół płaszcza przechodzi w chmurę.
  - B: bez płaszcza. Długa szata z krótkim trenem, który kończy się chmurą, szerokie rękawy i dłuższe włosy.
- Klatki startowe narysował PixelLab (`wrath2/orders/`): całe postacie po cztery wersje, potem głowa, płaszcz, tren, włosy, kołnierz i rękawy w maskach. Kolory szaty, spodni i butów przeniesione z portretu (`dye.py`). Twarzy nikt nie malował ręcznie.
- Chód składa `wrath2/walk.py`: nogi to chód z PixelLab na równym szkielecie (zlecenie `legs-even`, człowiek w zielonej kurtce, którą się wycina), a wszystko powyżej to po jednym rysunku na warstwę. Warstwy tylko się przesuwają, wychylają i falują, więc nic nie może migać.
  - Ręka: `arm.py`, bark i łokieć, w B zwisający rękaw zostaje w pionie. Kołnierz przesuwa się z ręką o 0–4 px.
  - Włosy: `wave.py`, jedna fala od nasady do końców.
  - Chmury: `hems.py` i `swell()` w `walk.py`, te same kłęby we wszystkich klatkach.
- Pomiar (`check.py`, `check2.py`): głowa i tułów idą 0, 1, 2, 1 px w górę dwa razy na cykl, na boki 0. Stojąca stopa 76, 64, 53, 41 u obu nóg, na drodze gry ślizg najwyżej 0,7 px (Zmierzchnica 7,2). W wersji A pomiar stopy trzeba robić bez płaszcza, bo program bierze chmurę za podeszwę.
- Filmy: `film12.py`, siedem pętli w tempie gry i jedna trzy razy wolniejsza.

### Co przenieść na nią (po wyborze autora)

- Z obu wersji: ten sam sposób składania, korona z tych samych błyskawic, ale cieńsza i o 2–3 px niższa, kołnierz z tej samej chmury, węższy i bliżej szyi, równe tempo stóp i spokojny ruch głowy. Zamach ręki mniejszy, około 13 px w każdą stronę zamiast 19.
- Z portretu: suknia do ziemi zamiast rozciętej szaty ze spodniami, z przodu srebrno-złoty pas z ostrym końcem, złote rogi sukni, spiczasty pas, gorset, jaśniejsza i bardziej szara szata niż u niego, dwa pasma włosów z przodu na piersi, własna twarz i skóra.
- Gdy wygra A: płaszcz z jednym piorunem i chmurą u dołu, zaczepiony z tyłu ramienia i otwarty z boku, żeby suknia była widoczna. Suknia prosta, bez trenu i bez własnej chmury.
- Gdy wygra B: tren sukni przechodzi w płaską, rzednącą chmurę, długie rękawy ze srebrnym brzegiem, dłuższe włosy. Srebrno-złoty pas z przodu wychyla się z kolanem, a spod sukni co drugi krok wychodzi czubek buta.
- Nogi pod suknią rysować tak samo, na równym szkielecie, żeby rąbek szedł z krokiem.

## Gniew Niebios: on przyjęty (wersja A), ona w tym samym projekcie (26.12, noc)

- Autor o chodzie A: „Ten A jest idealny”. B odpada.
- Ona (3570, czeka na ocenę): klatkę startową narysował PixelLab z dwoma wzorami naraz: klatka startowa A (poza, wielkość, płaszcz, chmura, włosy) i jej portret (twarz, suknia). Wersja 1 z czterech. Potem maski: głowa z koroną, kołnierzem i pasmami (twarz 3, korona 4), gorset z boku (1), cała suknia bez ręki (fałdy 1, brokat 3), ręka (1).
- Wzór pod maską musi być już dobrze ustawiony: PixelLab trzyma się go bardzo wiernie. Strój z portretu stoi przodem, więc oś gorsetu i pas z brokatu trzeba przesunąć na przednią krawędź i ścisnąć, zanim obraz trafi do maski.
- Płaszcz z chmurą i fala włosów są wspólne z nim, piksel w piksel.
- Skrypty w `wrath2/`: `wdye.py` (kolory sukni), `wprep.py`, `wlayers.py` (wzory i maski), `wfin.py`, `wgown.py` (składanie części), `wparts.py` (warstwy głowy), `gown.py` (ruch sukni), `walkw.py` (chód), `checkw.py` (pomiar), `film13.py`.
- Suknia w ruchu to jeden rysunek: przednia krawędź z brokatem przesuwa się w całości za kolanem i goleniem, tylna zostaje przy płaszczu, a fałdy między nimi trochę się rozszerzają albo zwężają. Rąbek unosi się z przodu o 1–6 px, więc widać tylko czubek buta.
- Pomiar: stopa 76, 64, 53, 41 u obu nóg, ślizg najwyżej 0,5 px, głowa 0, 1, 2, 1 px, koniec brokatu wychyla się o 3 px, ręka około 15 px w każdą stronę.

## Jeździec Gniewu Niebios, on, z przyjętego chodu A (26.12, noc)

- Sposób jak u Ducha Gór, w `ride4/`: `compose.py` sadza figurę z warstw chodu (nogi, ręka i krótszy płaszcz jako wzór), `masks.py` i PixelLab rysują udo, kolano, przedramię i pięść, `/resize` ze 128 na 97 px, `heads.py` i jeszcze raz PixelLab: głowa z koroną w wielkości 0,84 głowy z chodu oraz błyskawica na płaszczu, `fin.py`: krawędzie, okruchy, końce włosów z chodu, wodze. Twarzy nikt nie malował ręcznie.
- Płaszcz jest o 11 rzędów krótszy niż w chodzie, a chmura kończy się bez ostatniego małego kłębka, żeby zmieścić się w 96 px. Spada za siodłem na zad konia, siodło widać.
- Wybrane szkice: siedząca figura 3, głowa 2, błyskawica 3. Jedna wersja, bo reszta różniła się tylko drobiazgami.
- Wielkość: oko–siodło 35, oko–podeszwa 60 (reguła 34,8 i 60,7).
- Gdy inni zlecają rysowanie w tym samym czasie, `wrath2/run.sh` czeka tylko na wolne miejsce za trwającym zleceniem. Drugie czekające zlecenie GitHub by odwołał.

## Jeźdźcy z nowych chodów (26.12, noc)

- Wspólne narzędzia w `ride6/`: `sitlib.py` (warstwy chodu w siadzie, ręka pod dowolnym kątem, zmniejszanie przez głosowanie pikseli), `headlib.py` (głowa i wykończenie), `deliver.py` (arkusz, film, obrazek do gry w `jezdzcy3/`).
- Kolejność: `<postać>.py` sadza figurę z warstw chodu, `<postać>_mask.py` i PixelLab rysują udo, kolano i pięść, `/resize` do 97 px, `<postać>_head.py` i PixelLab: głowa w wielkości 0,81–0,84 głowy z chodu, `<postać>_fin.py`: krawędzie i okruchy.
- `scaled()` zmniejsza warstwę tak, że każdy nowy piksel bierze kolor, który zajmuje najwięcej jego miejsca. Ostre kształty (korona, odłamki, pióra) są po tym czystsze niż po `/resize`.
- Dolna noga to klatka 2 chodu (noga podporowa stoi pionowo), przesunięta o 14 px w przód i 11 px w górę.
- Maski Ptaka i Witrażu stoją wyżej niż głowy innych, więc tułów Ptaka siedzi o 3 px głębiej, Witrażu o 1 px. Oko–siodło wychodzi wtedy 35 jak u wszystkich.
- Ona (Gniew Niebios), w `ride5/`: suknia leży na udzie, a poniżej opada na bok konia. Wzór musi pokazać kształt uda (jasna góra, ciemny spód), inaczej wygląda, jakby stała. Płaszcz, błyskawica i chmura są wzięte z jego jeźdźca.
- `max_cost` w zleceniu liczy każde wywołanie po pełnej stawce, także tanie `/resize`, więc limit trzeba podać z zapasem.
- Duże ozdoby z wieloma liniami (szklane klingi, panele sukni, strugi wody) po zmniejszeniu strzępią się i przypominają włosy albo pióra. Trzeba je zbudować od razu w wielkości jeźdźca: mniej części, każda szersza, jedna ciemna linia między nimi. Potem PixelLab rysuje je w masce. Skrypty: `blades96.py` (klingi), `glass_w_low.py` (suknia z paneli chodu), `mount_m_water.py` (wodospad).
- Twarz nie musi czekać na zmniejszone ciało. Wzór głowy powstaje z pikseli chodu, więc `/resize` i twarz idą w jednym zleceniu.
- Ta sama zbroja w tej samej pozie nie potrzebuje nowego rysunku: Zmierzchnica (ona) ma nogę, rękawicę i skrzydło po nim, a Witraż (ona) kolano po nim i dłoń po Ptaku (ona).
- PixelLab wycina czystą biel oka razem z tłem i zostaje dziura. `glass_w_fin.py` wypełnia ją z powrotem.
- Piana na boku konia nie może kończyć się prostą linią, bo wygląda jak na podłodze. Dolna krawędź jest poszarpana i zwisa.
- Rąbek sukni układa się w kilka czystych fałd z jedną ciągłą linią, a czerwień nogi jest taka jak w chodzie, nie jaśniejsza (`glass_w_hem.py`).
- Drobny splot po zmniejszeniu jest szumem. Warkocz (Duch Gór, ona) `plait` w `mount_w_head.py` układa od nowa już w wielkości jeźdźca: pasma na zmianę z lewej i z prawej, w odcieniach z chodu. Tak samo stalowe przedramię wróciło z pikseli chodu, bo po `/resize` rozpadło się na plamki.
- Wodospad jej to gotowa woda z jego obrazka (`his_water.py`), przesunięta o 1 px. Ona jest szczuplejsza, więc ciemna tafla sięga szerzej, aż do pleców. Bez tego między wodą a plecami była dziura.
- Kolejka rysowania: `wrath2/run3.sh` (numer przebiegu z odpowiedzi GitHuba). `run.sh` nie używać, bo bierze cudzy przebieg za swój.

## Ptak z Wyraju i Żywy Witraż: cztery nowe chody (26.12, noc)

- Autor: „Tylko ten Gniew Niebios odstaje teraz od reszty, którą jakoś zrobiłeś chyba gorzej”. Chody obu skórek powstały więc od nowa, on i ona, na poziomie Gniewu A. Na stronie ocen: Ptak, on 3571, Witraż, on 3574, Ptak, ona 3578, Witraż, ona czeka na dopisanie. Pliki w `reszta-bw/`, na gałęzi roboczej w `art/references/skins-epic/bird-glass-2/`.

### Jak powstają

- Kolejność: cała postać (jedno wywołanie, 4 wersje), potem części w maskach (po 4 wersje), kolory z portretu, arkusz do akceptacji, chód, pomiar, film.
- **Wzór pod maską decyduje o wyniku.** PixelLab trzyma się go prawie piksel w piksel i dodaje światło, miękkość i końcówki. Słaby wzór daje ładniej pocieniowany słaby kształt. Najlepiej wyszły włosy i pióropusz: program rysuje jedną falującą masę pasm ze światłem na grzbietach fali (`stream` w `hairlib.py`, pióra w `birdf2.py`), a PixelLab robi z tego loki i podwinięte końce.
- **Nogi przez kolor.** W klatce startowej ubrana jest tylko bliższa noga, a cała reszta postaci ma jeden kolor, którego w stroju nie ma: róż przy zieleni, zieleń przy czerwieni. Nogę wycina się wtedy ze wszystkich ośmiu klatek po samym kolorze (`nearleg.py`). Dalsza noga to bliższa z klatki o cztery dalszej, ciemniejsza i 1 px w prawo. Pył poza obrysem usuwa `trim`, a udo, które w klatce 3 i 7 zasłania dłoń, domyka `limb` albo `fill`.
- Z czterech chodów jednego zlecenia każdą klatkę wybiera się osobno (`PICK`). Smukłe nogi jej (Ptak) w kolorach rubinu są też nogami jej (Witraż), bo spod sukni widać tylko buty.
- **Płaszcz z osobnych rysunków.** Każde pióro i każde ostrze jest całe, także pod sąsiadem, i wychyla się chwilę po poprzednim (`LAG`). Nic nie miga, a wachlarz sprężynuje. Końcówkę, która zostaje sama pod uniesionym butem, usuwa `islands`.
- **Ręka** to jeden rysunek z barkiem i łokciem (`Arm` w `walklib.py`). Jemu narysował ją PixelLab osobno, obok postaci. Zamach nadgarstka około 16 px w każdą stronę u niego, 10–11 px u niej.
- **Włosy** to jeden rysunek i fala od nasady do końców (`flow`). Faza musi zależeć trochę także od wysokości. Gdy zależy tylko od odległości od głowy, wszystkie pasma przeskakują w tej samej kolumnie i widać pionowy szew.
- **Suknia z trzech części:** wierzchnia ze złotą krawędzią i tylnymi fałdami, spodnia fioletowa z przodu i szklany pas. Wychylenie całymi rzędami o więcej niż 3 px łamie ukośne fałdy w ząbki. Dlatego w spodniej części przesuwają się gładkie linie zagłębień (`VAL` w `glasswwalk.py`), każda rysowana jako jedna ciemna kreska, a światło między nimi pochodzi z rysunku PixelLab (wartość środkowa z siedmiu rzędów). Przód idzie za nogą o 0–7 px, rąbek unosi się z przodu do 5 px.
- Korona, włosy i odłamki mają z PixelLab własny ciemny obrys, więc nie dostają drugiego, czarnego (`bare` w `finish`). Z podwójnym obrysem loki wyglądają na zalane.
- Złoto, szmaragd i skóra jego i jej leżą na tych samych stopniach portretu (`dye_bird.py`). Włosy Witrażu, jej, są trochę szarsze od płaszcza, bo w czystym granacie zlewały się z nim.
- Wszystkie cztery postacie Witrażu, jej, wyszły twarzą w lewo, choć polecenie mówiło o prawej. Lustrzane odbicie nic nie kosztuje i niczego nie traci.
- Twarzy nikt nie malował ręcznie. Poprawione są tylko kolory ust i skóry.

### Wybrane szkice (ziarna)

- Ptak, on: postać 262476462 (0 i 1), ciało 882207427, plecy bez ręki 1434449515, ręka 1306761762, nogi 1222302620, 841220489, 814097497.
- Witraż, on: postać 580800058 (2), ciało 1947225717, plecy 597728760, głowa 1674826531, odłamki na barku 435198897, pierś 1460254686, ręka 1248907972, nogi 376809336.
- Ptak, ona: postać 366275055 (3, a poza do nóg z 2), pióropusz 1529530861, włosy 594347392, nogi 110864221, 1233723772, 1616489652.
- Witraż, ona: góra 225183548 (0), suknia 225183548 (2), korona 2094373244, włosy 1773079598, dłoń z Ptaka, jej.

### Pomiar i koszt

- Najniższy rząd 122 we wszystkich 32 klatkach. Głowa z nakryciem identyczna, idzie tylko 0, 1, 2, 1 px w górę, na boki 0. Stojąca stopa około 76, 64, 53. Od klatki do klatki rysuje się na nowo 50–67 % postaci (Gniew A 58–64), najmniej u Witrażu, jej, bo suknia zasłania nogi.
- Koszt w PixelLab: Ptak, on 1,07 USD, Witraż, on 1,72, Ptak, ona 0,43, Witraż, ona 0,40. Razem 3,62 USD.

### Pliki

- Skrypty `birdwalk.py`, `glasswalk.py`, `birdwwalk.py`, `glasswwalk.py` dają osiem klatek, `film.py` film, `measure.py` pomiar, `export.py` warstwy. Kopia na gałęzi (`scripts/`) działa sama, sprawdzone: wychodzą te same klatki co do piksela. Wybrane szkice leżą obok skryptów (`scripts/bf-h1.png` i podobne, nogi w `scripts/drafts/`), wszystkie pozostałe są na gałęzi `art-drafts`.
- Warstwy w `reszta-bw/warstwy/`: `<część>-8.png` to osiem klatek z samymi widocznymi pikselami części, razem dają dokładnie całą postać. `part-<część>.png` to cała część, także to, co leży pod innymi. Dla efektów Witrażu osobno: `breast`, `pauldron`, `crown`, `coat` albo `gown`, `cloak-blade-…`.
- Kolejka zleceń: `run2.sh` pyta co 3 s o wolne miejsce, ma własną blokadę, żeby dwa zlecenia jednej osoby nie wypchnęły się nawzajem, i ponawia zlecenie, które wypchnął ktoś inny.
- Jeźdźcy leżą w `riders-3/`. Efekty robi osobny agent.

### Mapy dla światła i odcienie skóry: Ptak i Witraż

- Gałąź `ccr-maps-ptak`, po jednym commicie na postać. Ptak: chody 9dd5b63f3 (on) i 6693f7eae (ona), jazda 846a6c4bd i 4dd07b86d. Witraż: chody 8d669870a (on) i 1ed2f8283 (ona), jazda 2d704f726 i eff14ddbf. Pliki: `effects/bird*.py` i `effects/glass*.py`, narzędzia w `riders-3/scripts/maps/`.
- Szyba Witrażu to stykające się piksele jednego szkła (`panes`). Ile szyb dzieli ją od serca, liczy `ways`. Szeroki brązowy rąbek nie kończy tej drogi, światło idzie dalej po dolnych szybach płaszcza i sukni.
- W siodle szyby zlewają się w jedną, bo ołów między nimi jest tam cieńszy niż piksel. Numery z chodu przechodzą więc przez ten sam program, który posadził jeźdźca (`carry.py`, numer w kanale alfa), a wynik leży w małym obrazku obok pliku jazdy. Szyba ma wtedy ten sam numer i tę samą odległość od serca w chodzie i w siodle.
- Pukle włosów to linie odczytane z nieruchomego rysunku. Do jazdy przenosi je fala z pierwszej klatki chodu i skala jeźdźca (`locks.py`).
- Skórę, która została w starym kolorze, trzeba szukać programem, a nie okiem. `leftover.py` wypisuje piksele w kolorze skóry, których szary odcień nie zmienia. Tak znalazł się pasek skóry pod jej naszyjnikiem i dwa piksele pod jego nadgarstkiem. O tym, czy coś jest skórą, rozstrzyga portret.

## Duch Gór i Zmierzchnica: trzy nowe chody (26.12, noc)

- Trzy chody na poziomie Gniewu A: Zmierzchnica, on (na stronie ocen 3576), Duch Gór, on (3580), Zmierzchnica, ona (3583). Ducha Gór, ją, robi agent Ptaka i Witrażu z części Ducha Gór, jego. Pliki w `reszta-gm/`, na gałęzi roboczej w `art/references/skins-epic/mountain-moth-2/`.

### Czego się nauczyłem

- **Obrazek stylu nie może pokazywać tej samej postaci.** Gdy stylem był wcześniejszy Duch Gór, PixelLab obrócił go do trzech czwartych, choć wzór stał bokiem. Stylem zostaje więc zawsze Gniew A (`wrath-2/layers/fin-A2.png`), a postać idzie jako wzór z opisem.
- **Swobodne zamówienie wymyśla, ścisłe dopracowuje.** Zamówienie z samym portretem i Gniewem jako wzorem dało najpiękniejsze pomysły (półka z jodłami, wodospad), ale figurę obróciło. Z jego kawałków składa się wtedy wzór ściśle z boku i dopiero ten wzór idzie do PixelLab. Wzoru trzyma się on prawie co do piksela.
- **Tułów najpierw bez ręki**, w osobnej masce, a ręka w drugiej. Inaczej za machającą ręką zostaje dziura.
- **Zanim zamówisz poprawkę, obejrzyj odrzucone wersje tego samego zamówienia.** Nowa piana Ducha Gór powstała w całości z wersji 1 i 3, które już były zapłacone.
- **Warstwa pamięta, czyj jest piksel** (`OWN` w `walk_mm.py`, `walk_dm.py`, `walk_mf.py`). Dzięki temu można usunąć skrawek jednej warstwy, który wystaje między dwiema innymi, a nie ruszyć punktów, które były narysowane. Zasada „usuń samotne piksele” na gotowym obrazku gasiła złote żyłki skrzydła.
- Pięta stojącej nogi musi stać na 76, 64, 53, 41, a każda podeszwa na tym samym rzędzie. Nogi z PixelLab różnią się o 1–4 px, więc przesuwa się je od kolana w dół (`legs(k)`).

### Woda Ducha Gór (`water.py`, `foam3.py`)

- Wodospad to dziewięć strug. Każda jest odczytana wzdłuż własnej linii z rysunku PixelLab, wygładzona (żaden odcinek krótszy niż 5 px) i zamknięta w pętlę 40 px. W każdej klatce zjeżdża o 5 px, więc po ośmiu klatkach obraz się zamyka. Ciemna tafla za nią zjeżdża o 3 px przy pętli 24 px. Piksel należy zawsze do tej samej strugi, dlatego oko widzi spadanie, a nie migotanie.
- Pierwsza piana była symetryczna i miała prostą dolną krawędź. Wyglądała jak kupa śniegu, którą ciągnie za sobą. Woda za idącym człowiekiem wygląda tak: najwyżej i najgęściej tam, gdzie uderza, do tyłu coraz mniejsze kłęby aż do pojedynczych kropel, z przodu nisko przy pięcie, dół nierówny.
- Ogon piany jest do siebie podobny: każdy kłąb to poprzedni zmniejszony do 0,7. W jednej pętli kłąb przechodzi dwa miejsca, a dwa rodzaje kłębów idą na zmianę, więc obraz się zamyka i nie wygląda na wyliczony.
- Kłęby narysowane wzorem (koła ze światłem) wyglądały jak jajka. Kształt musi pochodzić z rysunku, a z programu tylko ruch.
- Gdy but odbija się od ziemi, lecą z nim dwie krople. Ciemna tafla kończy się postrzępionymi końcami.
- Półka z górami, śniegiem i soplami to jeden rysunek. Idzie za barkiem o 1 px, klatkę później niż ręka, a czubki jodeł kłaniają się o 1 px jeszcze dwie klatki później.

### Skrzydła, czułki i włosy Zmierzchnicy

- Skrzydło wychyla się rzędami, najbardziej u dołu. Dolne robi to samo dwie klatki po górnym, dlatego bursztyn błyska spod niego i znika. Pierścień z czaszką to osobny, sztywny kawałek: cały przesuwa się tyle, ile jeden rząd skrzydła.
- Czułki rysuje się w każdej klatce od nowa jako krzywą zgiętą od nasady (`curve`, `draw`), linią o grubości jednego piksela i bez rogów. Przesuwanie rysunku dawało schodki.
- Włosy jej: fala jak u Gniewu (`wave`, 2,5 px przy końcach). PixelLab narysował je tak ciemno, że ginęły na drodze. Pomogły odblaski wzdłuż grzbietów loków, o dwa–trzy stopnie jaśniejsze, na fiolecie z jej portretu (`hair_mf.py`). Kształt loków jest z PixelLab.
- Jej ręka macha o około 12 px w każdą stronę, jego o 19.

### Wybrane szkice (ziarna)

- Duch Gór, on: postać 1134166006 (1, a piana także z 0 i 2), góry 131214313, tułów 657394100, głowa 557759838, ręka 1003799021, nogi 217178008 (w klatce 6 od kolan w dół 423110255).
- Zmierzchnica, on: postać 1420785715 (2), skrzydła 715806842, tułów 1192900047, głowa 324857262, ręka 1700453055, nogi 1502269633.
- Zmierzchnica, ona: skrzydła 2501292, tułów 1302927782, twarz 557437178, włosy 1923482637, nogi 1928921388.

### Pomiar i koszt

- Stopa 76, 64, 53, 41 u obu nóg, ślizg najwyżej 0,5 px. Głowa i tułów 0, 1, 2, 1 px w górę, na boki 0. Bez półprzezroczystych i samotnych pikseli.
- Koszt w PixelLab: Duch Gór, on 1,64 USD, Zmierzchnica, on 1,39, Zmierzchnica, ona 0,27. Razem 3,30 USD.

### Mapy dla światła i odcienie skóry

- Gałąź `ccr-skins2-gm-maps`, po jednym commicie na postać: Zmierzchnica, on 528b9e9ef, Duch Gór, on 4a5db4cd2, Zmierzchnica, ona 9288e5f9f. Każdy ma chód i jazdę. Światło i wdrożenie robi agent efektów (`epic_layers.py`, przepis w `mapy-przepis.md`).
- Co ma być czym, mówi się raz, na nieruchomych warstwach: `moth.py` (oba skrzydła, wspólne dla niego i dla niej), `moth_him_walk.py`, `moth_her_walk.py`, `mountain_him_walk.py`. Jeździec to jeden obrazek, więc mówi się miejscami (`…_ride.py`).
- Woda, piana, krople i czułki powstają w każdej klatce od nowa, więc żadna warstwa o nich nie wie. Programy chodów same podają, która to struga i ile rzędów pod półką (`STRAND`), ile pikseli od nasady czułka (`FEEL`) i czyj jest piksel (`TAG`).
- Skórę lepiej wskazać listą odcieni albo miejsc niż samą zasadą „ciepły kolor”. Kość maski, skóra kaptura i złoto są równie ciepłe.
- Brązowy cień pod brwią Ducha Gór musi zmieniać się razem ze skórą. Zostawiony, na ciemnej twarzy był jej najjaśniejszym miejscem.
- Zakres odcienia (`span`) dobiera się pomiarem: `faces.py` porównuje jasność skóry z portretem w każdym z dziewięciu odcieni. Duch Gór ma −0,35 do 1,3, bo przy 0,6 twarz była wyraźnie ciemniejsza niż na portrecie. Zmierzchnica, on 0,6, ona 0,55.
- Jeźdźcy Zmierzchnicy mieli trzy zabłąkane piksele w kolorze skóry, których nie zmieniał żaden odcień: ona (47, 46) na sukni, on (40, 49) i (41, 49) pod futrem. Mają teraz kolor materiału obok, commit db39bf78e. Takie piksele najłatwiej zobaczyć na szarym i ciemnym odcieniu.
- Jej włosy też mają numery (`moth_hair.py`): pasmo 1–4 od góry i liczba pikseli od nasady przy skroni, w chodzie i w siodle. Drogi pasm to linie ich narysowanych odblasków.

### Pliki

- `walk_dm.py`, `walk_mm.py`, `walk_mf.py` dają osiem klatek i warstwy, `check_gm.py` pomiar, `film_gm.py` film (potrzebuje `film10.py` z `round-11/scripts/walks/`), `eight.py` arkusz do gry i podgląd ośmiu klatek. Kopia na gałęzi (`scripts/`) działa sama, sprawdzone: wychodzą te same klatki co do piksela. Wszystkie szkice są na gałęzi `art-drafts`.
- Warstwy: `<część>-8.png` to cała część w ośmiu klatkach, także to, co zasłaniają inne, `part-<część>.png` to rysunek nieruchomy, 128 × 128.

## Duch Gór, ona: nowy chód (26.12, noc)

- Para do niego, ale nie jego kopia: z niego półka o rozmiar mniejsza (jeden szczyt, dwie jodły, sople), węższy wodospad, mech, futro i jego naramiennik. Własne ma: twarz z niebieskim okiem, gruby warkocz do pasa, rozpuszczone włosy, napierśnik z boku, okrągłą klamrę, smukłe nogi i dłoń. Pliki w `reszta-bw/`, na gałęzi roboczej w `art/references/skins-epic/mountain-her-2/`.

### Czego się nauczyłem

- **Najpierw obejrzyj wszystkie cztery twarze obok portretu i w wielkości z gry.** Wybrałem najpierw najostrzejszą (kwadratowa szczęka, płaski czubek) i w chodzie wyglądała jak młody mężczyzna. Lepsza, z miękką szczęką i różowymi ustami, leżała już zapłacona w tym samym zamówieniu.
- **Kolejność warstw robi postać.** Białe włosy schowane za białą górą znikały i zostawały z nich pojedyncze kosmyki. Teraz od tyłu do przodu idą: góra, całe włosy w jednym kawałku, półka z soplami, jodły. Białe włosy na ciemnym łupku i ciemne jodły na białych włosach czyta się od razu.
- **Śnieg tylko na samym czubku.** Nad włosami widać najwyżej 15 rzędów szczytu, więc „śnieg na górnej jednej trzeciej góry” to wszystko, co widać, i góra wygląda jak kaptur. Czapa ma 8 rzędów, dalej łupek i kilka białych żlebów, a szczyt stoi 13 px nad czubkiem głowy (u niego około 15).
- **Nic z góry nie wystaje poza półkę.** Zbocze pod włosami, na lewo od pierwszej jodły, wisiało w powietrzu jak ciemny klocek. Łupek kończy się teraz za jodłą.
- **Naramiennik:** wzór zwężony z jego płyty PixelLab dwa razy zamienił w spiczasty kopczyk. Wzięta jest więc jego płyta co do piksela, a jej przedni koniec leży pod warkoczem. Widać około 16 z 20 px.
- **Dłoń w stali musi być zamknięta.** Rękawica z osobnymi palcami rozpadała się przy każdym obrocie ręki na czarne kropki. Jest tu smukła dłoń Ptaka, jej, w odcieniach stali.
- **Stal na stali** (klatki 4–6): dookoła przedramienia i dłoni ciemna linia 1 px, płyty pod biustem o stopień ciemniejsze, między białą kitką a klamrą ciemna kreska. Dopiero wtedy ręka, klamra i napierśnik są osobno.
- Włosy, śnieg, woda i jodły mają obrys z PixelLab i nie dostają drugiego, czarnego.
- Woda (`mwwater.py`) to jego wodospad czytany jego własną metodą, tylko węższy (szerokość 0,8) i jaśniejszy. Piana od razu w nowym kształcie: gęsta pod strugą, do tyłu rzednie do kropel, z przodu nisko. Na czubku buta z tyłu nie leżą krople, bo na ciemnej skórze wyglądały jak dziura.

### Wybrane szkice (ziarna)

- Postać 2002010167 (2), głowa i włosy 897706966 (4), warkocz 1046721511, tułów i ręka 1145998163, półka z jodłami 393792441, szczyt 654895578, nogi 505305254 (klatki 2–4 i 8) i 354500883 (klatki 1, 5, 6, 7; w klatce 7 udo, na którym leżała dłoń, domyka `limb`).

### Pomiar i koszt

- Najniższy rząd 122 we wszystkich ośmiu klatkach, głowa identyczna, 0, 1, 2, 1 px w górę, na boki 0. Od klatki do klatki rysuje się na nowo 55–64 % postaci. Jeden spójny kształt w każdej klatce, bez półprzezroczystych pikseli.
- Koszt w PixelLab: 1,64 USD (dwie całe postacie, 12 masek, nogi, a potem jeszcze cztery szczyty i dwa naramienniki).

### Pliki

- `mwwalk.py` daje osiem klatek (`w-wf-1.png` do `w-wf-8.png`), `mwlayers.py` części, `mwlegs.py` nogi, `mwwater.py` wodę, `mkwf1.py` do `mkwf4.py` wzory i maski dla PixelLab. Film, pomiar i warstwy robią te same programy co u Ptaka i Witrażu.
- Warstwy: nazwy jak u niego, a półka jest rozłożona na `peak`, `shelf` i `icicles` (razem `part-ledge-without-boulder.png`), dochodzi `braid`.
- Mapa tego, co w niej żyje, i dziewięć odcieni skóry: `effects/mountain_her_walk.py` i `effects/mountain_her_ride.py`. Woda jest rysowana w każdej klatce od nowa, więc program sam zapisuje w `STRAND`, do której strugi należy piksel (0 lewy brzeg, 1–7 jasna tafla, od 8 ciemna) i ile rzędów jest pod półką. Konno te same strugi mają te same numery. Usta zostają różowe w każdym odcieniu, rzęsy ciemne.

# Runda 12 (1.01.2027): linia Barbarzyńcy

Zwycięzca głosowania kupujących Autorski Wgląd. Trzy pomysły po jednym wywołaniu (4 wersje), potem dwa najlepsze jeszcze raz na wzorze własnego szkicu (`round-12/kraken-2.png`, `round-12/blades-0.png`).

- `kraken-A` „Zew Krakena”: `epic12-barbarian-kraken2` 519672049, wersja 3 z czterech. Półmaska, włosy i płaszcz z macek, korona z koralu, kotwica. W pierwszym wywołaniu koral wyszedł jak poroże, więc drugie mówi wprost o koronie z siedmiu kolców wzdłuż czoła.
- `ostrza-B` „Tysiąc Ostrzy”: `epic12-barbarian-blades2` 1590997792, wersja 1 z czterech. W pierwszym wywołaniu za barkami sterczały topory i włócznie, a stopy były ucięte.
- Odłożone: „Krwawe Ciernie” (`epic12-barbarian-briar`): za ciemne i zbyt zwyczajne, róże w tej wielkości to czerwone kółka.
- Na stronie ocen: 4023.
- Oceny (1.01.2027): oba pomysły odrzucone. Autor chce potężnego boga śmierci, własnego, a nie czyjejś postaci.
- `smierc-1`, `smierc-2` (robocza nazwa „Bóg Ostatniego Cięcia”, 4026-1 i 4026-2): `epic12-barbarian-death2` 1778222087, wersje 2 i 3 z czterech, na wzorze własnych szkiców z `epic12-barbarian-death` (`death-2.png` postać, `death-0.png` miecz w ogniu). Pierwsze wywołanie ucięło stopy i czubek miecza, drugie ze zdaniem „drawn clearly smaller than in the pattern” zmieściło całość. Ręcznie: jasne piksele w ogniu przemalowane na czerwień, luźny pyłek usunięty.
- Nie używać niczego, co jednoznacznie należy do postaci z tej serii: numerów na płaszczu, dzwoneczków we włosach, opaski na oku, nazw.
- Przyjęta wersja 1 (4026-1, `smierc-1.png`): cała maska, ogień po obu stronach.
- Kobieta (4027): `epic12-barbarian-death-female2` 1250988608, wersje 1 i 2 z czterech (`bogini-1.png`, `bogini-2.png`). Pierwsze zamówienie ze wzorem mężczyzny na pierwszym miejscu dało jego samego z bandażem na piersi. Pomogło odwrócenie: pierwszy wzór to przyjęta kobieta Zmierzchnicy (sylwetka, włosy, usta pod maską), a mężczyzna tylko jako strój.
- Przyjęta kobieta: wersja 2 (4027-2, `bogini-2.png`).
- Chód i obaj jeźdźcy (runda 13) odrzuceni: „paskudnie to wygląda, niedopracowana nawet klatka startowa”. Surowe rysunki PixelLab z pierwszego zamówienia (`epic13-death-male-a`) były ładne, a zepsuło je składanie postaci z części: spodnie, ogień, maska i ręce układane albo wpisane skryptem wyszły sztywne i płaskie. Zostaje jeden rysunek PixelLab, a skryptem tylko to, co przy przyjętych chodach: jedna głowa we wszystkich klatkach, równy krok i sprzątanie pojedynczych pikseli.

# Runda 16 (1.01.2027): „Ostatnie Cięcie” ożywa

Bóg i bogini śmierci (rundy 12, 14 i 15) dostają światło, odcienie skóry i miejsce w sklepie. Autor: „aaaa trzeba jakieś efekty tej epickiej skórce dodać” i „bo zawsze są i na portrecie i w jeździe i w chodzie”. Nazwę wybrał sam (4037-A). Rysunki są przyjęte i nic w nich nie zmieniono poza kolorem skóry na portretach. Co w skórce żyje i w jakiej kolejności, mówi `DECISIONS.md`, „Epickie skórki”, punkt 19.

## Czego się nauczyłem

- **Ogień musi zmieniać kształt.** Samo światło biegnące po narysowanych językach (tak żyją inne skórki) wyglądało jak czerwony płaszcz z połyskiem, a nie jak ogień. Teraz w każdym takcie układa się z kół: język to szereg kół od nasady do czubka, który rośnie, puszcza nasadę i odlatuje jako kropla.
- **Najpierw całość, potem krawędź.** Gdy każdy język miał własną czerwoną krawędź, zza płaszcza sterczał kłębek czerwonych drutów. Teraz wszystkie języki i ogień z rysunku leżą najpierw razem, a krawędź dostaje dopiero brzeg całości. Wewnątrz czerwoną linię ma tylko czubek języka, który leży na innym.
- **Mniej języków, za to grubszych.** Osiem szerokich za plecami czyta się jako płomień, piętnaście cienkich jako włosy.
- **Czarny ogień widać po krawędzi i po tym, co świeci w środku.** Na ciemnym lesie samo czarne wnętrze ginie, więc w podmuchu język dostaje żarzący się rdzeń. Na mieczu jest odwrotnie, czerwień w środku i czarne czubki, bo tak jest na przyjętym portrecie.
- **Na białej masce nie da się błysnąć bielą.** Oko i kreska na masce szły najpierw w biel i po prostu znikały. Błysk to teraz czysta czerwień, a biała jest przez chwilę tylko źrenica.
- **Miejsca języków liczy się z mapy osobno dla każdej klatki**, więc idą za płaszczem. Gdy dłoń zasłania miejsce, język stoi tam, gdzie byłby bez niej (`fireOf`), inaczej mrugałby co cztery takty.
- **Podmuch musi zastać w górze dwa długie języki naraz**, inaczej zamiast wybuchu widać jeden cienki kolec. Długości ich życia (12 i 16 taktów) są tak dobrane, że w podmuchu rosną razem, a w spokoju na zmianę. Każda dzieli 240 taktów pętli, więc pętla nie ma szwu.
- **Koszt siedzi w drobiazgach.** Strona rysuje postać tylko osiem razy na sekundę, więc przeglądarka długo nie rozpędza tego kodu i każda niezręczność kosztuje kilka razy tyle co w szybkiej pętli. Najwięcej dało: żadnych tablic tworzonych w takcie (`[a, b] = …`), żadnego zaglądania poza listę (`LISTA[-3] ?? 0`), reszta z dzielenia tylko na liczbach całkowitych, liczby losowe z gotowej tabeli i pomijanie tego, co akurat śpi. Pieszo spadło z 58 do 51 ms na sekundę, a obraz został ten sam. Mierzyć trzeba na spokojnej maszynie: przy cudzych zadaniach w tle wyniki skaczą o 20 ms.
- **Sprawdź szereg, nie tylko samotną postać.** Filmy pokazują ją samą, a gracz idzie z towarzyszami. Sierp, który na filmie spadał w pustym miejscu za plecami, przechodził w grze następnej osobie przez twarz. Teraz leży pod wszystkimi i bliżej pleców (`near` w `epic-fire.js`).
- **Nic nie może urywać się na brzegu płótna.** W marszu i w siodle płótno jest szersze z lewej (28 i 42 px), bo podmuch i sierp sięgają daleko za plecy.

## Mapy i odcienie

- `effects/fire.py` mówi raz, na nieruchomych warstwach, co jest ogniem, materiałem obok niego, kreską, okiem, włosami i skórą, i skąd wyrasta który język. `effects/fire_{him,her}_{walk,ride}.py` uruchamiają program chodu albo jeźdźca, a `fire_{him,her}_portrait.py` opisują portret miejscami. `epic_layers.py` przyjmuje teraz także portret i program, którego klatkę robi funkcja o innej nazwie.
- Portrety miały starszą, bardziej różową skórę. `round-16/scripts/portraits.py` daje im barwy ich chodów (tabele z rund 14 i 15) i od razu zapisuje maski do `tools/portrait-masks/`. U niego z twarzy widać tylko żuchwę w cieniu maski, dużo ciemniejszą od klatki i rąk, więc jego maska ma `# shade 0.68`: bez tego wszystkie odcienie wychodziły za jasne.
- Zakres odcieni chodów i jeźdźców: −0,35 do 0,6, jak u większości. Sprawdzone `tonesheet.py`: w żadnym odcieniu nie zmienia się nic poza skórą.

## Pliki

- `finals/`: oba portrety ze skórą z chodów (96 × 128).
- `scripts/`: `portraits.py` (portrety i ich maski), `dump.mjs` (postać w każdym z 240 taktów, tak jak maluje ją gra), `stage.py` (ta sama postać na drodze z gry; sam robi arkusz kolejnych taktów), `films.py <katalog>` (filmy i obrazki dla autora).
- Filmy: portret cała pętla, 30 sekund, bez szwu. Chód i jazda razem, po dwa przebudzenia maski, w tempie gry, 60 klatek na sekundę, piksel rysunku to 10 × 10 pikseli filmu.
- Nowych zleceń w PixelLab nie było.
