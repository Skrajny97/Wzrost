# Runda 13: bóg śmierci, on – chód i jazda (1.01.2027)

Portret: `../round-12/smierc-1.png` (przyjęty, 4026-1). Tu jest następny krok: chód i dwa warianty jeźdźca do oceny. Bez światła, odcieni skóry i wpisu w sklepie: to po akceptacji ruchu.

## Co tu jest

- `finals/`: pliki w rozmiarze gry: `smierc-on-chod-gra.png` (1024 × 128, osiem klatek), `smierc-on-jezdziec-1-gra.png` (bliższa ręka na wodzach) i `smierc-on-jezdziec-2-gra.png` (bliższa ręka na udzie, dalsza w rękawie na wodzach), oba 96 × 104.
- `layers/`: każda warstwa chodu cała, także tam, gdzie zasłania ją inna (`<warstwa>-8.png`), i jeden rysunek, z którego powstaje (`part-<warstwa>.png`). Kolejność od tyłu: far-arm, far-leg, near-leg, fire, coat, trunk, far-rope-end, near-rope-end, knot, mane, near-arm, neck, beads, mask.
- `drafts/`: wybrane rysunki z PixelLab (tabela niżej). Obrazki wysłane jako wzory: `art/inputs/walks/epic13-death-male-*.png` i `art/inputs/riders/epic13-death-male*.png`, polecenia: `art/prompts.json`.
- `scripts/`: całość odtwarza się co do piksela:
  `walk.py <katalog>` (klatki i arkusz), `riders.py <katalog>`, `layers.py <katalog>`, `film.py walk|ride <obrazek> <film.mp4>`, `sheets.py <katalog>` (`obok.png`, `klatki.png`), `check.py <arkusz>` i `measure.py` (równy krok w liczbach), `seated.py`, `shrink.py` i `hints/` (wzory do zleceń).

## Zlecenia (PixelLab, razem 1,22 USD)

| zlecenie | ziarno | co z niego jest |
| --- | --- | --- |
| `epic13-death-male-a`, 4 wersje | 267349147 | `a-0`: bliższa ręka; `a-2`: żebra i blizny |
| `-b`, 4 wersje, wzór ściśle z boku | 2045657989 | `b-3`: but; układ całej postaci |
| `-c`, 4 wersje, drugi wzór (`hints/side.py`) | 922292877 | `c-2`: maska, szyja, korale, grzywa, węzeł, końce sznura |
| `-bare`, w masce, 2 razy | 1227684114, 1744452152 | `bare-1`: goły bok i góra płaszcza; `bare-2`: pas |
| `-far`, w masce, 2 razy | 236219642 (nieużyty), 764562113 | `far-2`: szeroki rękaw z dalszą ręką |
| `-coat`, w masce, 2 razy | 1099715145, 256708758 | nieużyte: ogień rozłożony jak łapa |
| `-coat-2`, w masce, 2 razy | 405973302, 775303521 (nieużyty) | `coat-2`: płaszcz i czarny ogień |
| `rider6-epic13-death-male`, 4 wersje | 1465711506 | `seat-1`: ręka na wodzach (wzór do następnego) |
| `-big`, 4 wersje | 1861702887 | `seat-big-1`: jeździec 1 |
| `-big-2`, 4 wersje | 1247853432 | `seat-big-2`: jeździec 2 |
| `-97`, `-75`, `-2-76` (`/resize`), 8 razy | `-75`: 397331004, `-2-76`: 1623530452 | `seat-small-1`, `seat-small-2`: oba w wielkości jeźdźca |

## Chód

- Każda warstwa to jeden rysunek, który tylko się przesuwa, pochyla, obraca w stawach albo faluje. Głowa stoi w miejscu na boki i idzie 0, −1, −2, −1 na krok, stopa stojąca cofa się po 12, 11, 12 px (droga 11,75).
- Z boku widać jego prawą, gołą rękę. Szeroki rękaw ma dalsza ręka: widać ją, gdy idzie do przodu (klatki 8, 1, 2), tak jak wynika z portretu.
- Spodnie układa `legs.py`: każdy rząd leży między tyłem i przodem nogawki, które idą za biodrem, kolanem i kostką, więc cztery fałdy pozostają ciągłymi liniami. Odcienie i szerokości fałd są z rysunku PixelLab.
- Bandaż na obu przedramionach `wrap` w `motion.py` układa od nowa w każdej klatce, zawsze w tych samych miejscach ręki: cienkie linie po obrocie rozpadały się na punkty.
- Ręcznie, piksel po pikselu: obrysy języków ognia (`flames.py`, na miejscu ognia z PixelLab, bo pojedyncze czerwone punkty migotałyby przy falowaniu), oko maski, biały brzeg rękawa.
- Skóra to tylko sześć barw gry (`eab087`, `cb8e71`, `b27460`, `aa6344`, `6d4939`, `5a3a28`), a na dalszej ręce te same razy 0,62. Nigdzie indziej ich nie ma, więc maska skóry do odcieni to po prostu te kolory.

## Jeźdźcy

- `seated.py` sadza warstwy chodu, PixelLab rysuje z tego całą siedzącą postać, `/resize` zmniejsza ją do wielkości jeźdźca, a `riders.py` kończy. Z `/resize` zostały płaszcz i grzywa. Maska, korale, ręce, pas, sznur, noga z butem i brzegi ognia są wpisane piksel po pikselu, bo po zmniejszeniu zamieniały się w plamki.
- Oko 35 px nad siodłem, podeszwa 60 px pod okiem, goleń z obrysem 9 px, pełna stopa. Ogień kończy się na zadzie konia, nad jego nogami.
- `/resize` zgubił prawie czarną grzywę w siedmiu wersjach na osiem (bierze ją za tło), więc zamawiaj kilka.

## Czego potrzebuje ona

Portret: `../round-12/bogini-2.png` (przyjęty): półmaska z kości kończy się nad ustami, czerwone usta, goły podbródek, długie czarne włosy do pasa, pierś w bandażu, goły brzuch, ta sama szata, pas, płaszcz i ogień, smukła.

Wspólne z nim, bez zmian: `pose.py`, `motion.py`, `legs.py` (nogawki i but; w biodrach węższe o 1–2 px z każdej strony: pierwsze punkty `B` i `F` w `shape`), `coat.py` i `flames.py`, `parts.tassels`, rękaw z `parts.far_arm` (pięść o piksel mniejsza), `farshade.py`, a u jeźdźca `leg`, `belt`, `knot`, `reins`, `fire_`, `claws`.

Nowe, do narysowania:
1. Cała ona ściśle z boku (jak `-c`: wzór z `hints/side.py` z jej głową z profilu). Z tego: półmaska z jednym rogiem i świecącym okiem, usta, podbródek, szyja, mniejsze korale, węzeł.
2. Tułów bez bliższej ręki, w masce (jak `-bare`, `hints/torso.py`): pierś w białych bandażach, goły brzuch, czarny pasek szaty z białym brzegiem, węższa talia.
3. Jej bliższa ręka: smukła, goła, z zabandażowanym przedramieniem. W `walk.py` mniejszy zamach (`Arm` back i front): pięść 22–24 px od końca do końca zamiast 31.
4. Włosy jako jedna spokojna warstwa w miejscu `mane`: długie, gładkie pasma z podwiniętymi końcami zamiast kolców, falowanie jak u przyjętych kobiet (`mountain-her-2`, `bird-glass-2`). Nie mogą się nienaturalnie wyginać.
5. Jeźdźcy: jej głowa (18 rzędów od rogu do podbródka), włosy, tułów i ręce, w tych samych dwóch pozach.

Koszt jej rysunków: około 0,6–1,2 USD.
