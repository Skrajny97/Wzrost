# Runda 15: bogini śmierci, ona – chód i jazda (1.01.2027)

Portret: `../round-12/bogini-2.png` (przyjęty). Wzór: przyjęty mężczyzna, `../round-14/`, ta sama droga. Rysuje PixelLab, a skrypt tylko przesuwa, czyści i wyrównuje. Bez światła, odcieni skóry i wpisu w sklepie: to po akceptacji ruchu.

## Co tu jest

- `finals/`, w rozmiarze gry: `smierc-ona-chod-gra.png` (1024 × 128, osiem klatek), `smierc-ona-jezdziec-1-gra.png` (spokojnie: włosy i płaszcz opadają jak w chodzie), `smierc-ona-jezdziec-2-gra.png` (na wietrze: włosy i płaszcz z ogniem odwiane do tyłu), oba 96 × 104. W obu bliższa ręka trzyma wodze.
- `layers/`: każda warstwa chodu w całości, także tam, gdzie zasłania ją inna, i `start.png`, klatka startowa w ostatecznych kolorach. Kolejność od tyłu: hair, far-arm, legs, coat, ends, trunk, near-arm, head. `rider-body-pattern.png` mówi skryptowi jeźdźców, które miejsca to ciało, a które włosy i płaszcz.
- `drafts/`: użyte rysunki z PixelLab. Wzory i maski wysłane ze zleceniami: `art/inputs/walks/epic15-*`, `art/inputs/riders/epic15-*`, klatka startowa chodu `art/references/walks/start/skin-epic-death-female-coded.png`; polecenia: `art/prompts.json`, `art/walks.json`, `art/walk-poses.json`.
- `scripts/` odtwarza pliki gry co do piksela: `python3 walk.py [katalog]`, `python3 riders.py [katalog]`. Do tego `measure.py` (krok w liczbach), `sheets.py <katalog>` (`obok.png`, `klatki.png`, `jezdzcy.png`), `films.py <katalog>` (`chod.mp4`, `jazda-1.mp4`, `jazda-2.mp4`: tempo gry, potem raz trzy razy wolniej) i porównanie z przyjętymi: `../round-13/scripts/check.py`. `behind.py`, `body.py`, `skel.py` i `rider_patterns.py` pokazują, jak powstały wzory do zleceń.

## Zlecenia, z których coś jest (PixelLab, cała runda 1,67 USD: klatka, maski i chód 0,47, bandaż 0,32, jeźdźcy 0,88)

| zlecenie | ziarno | co z niego jest |
| --- | --- | --- |
| `epic15-death-her-a`, wersja 0 | 1730376040 | cała postać; w chodzie głowa, bliższa dłoń i koniec sznura |
| `epic15-death-her-armless`, w masce | 1107892055 | włosy, tułów z pasem i płaszcz z ogniem (bok i bark bez ręki) |
| `epic15-death-her-nocoat`, w masce | 2085622337 | spodnie pod płaszczem, do klatki startowej chodu |
| `skin-epic-death-female-coded`, chód, 8 wersji | 1470168138 | obie ręce z barkiem i nogi |
| to samo zlecenie | 682720998 | nogi w klatce 6 (wyraźniejsze zakładki, ten sam obrys) |
| `epic15-death-her-strips-4`, `-5`, w masce | 1035774116, 1511873640 | bandaż na ręce wysuniętej do przodu |
| `rider7-epic15-death-her-whole`, w masce na całej postaci | 2084611212 | jeździec 1 w całości; ciało, głowa i noga jeźdźca 2 |
| `rider7-epic15-death-her-wind`, w masce | 1006304718 | włosy jeźdźca 2 |
| `rider7-epic15-death-her-coat`, w masce | 161733676 | płaszcz jeźdźca 2 |

`-arm` i `-head` (sama ręka i sama głowa jeźdźca) okazały się niepotrzebne: rysunek całej postaci wyszedł lepszy.

## Chód

- PixelLab animował postać bez włosów, płaszcza i końców sznura, na równym szkielecie (`skel.py`), w kolorach roboczych (`body.py`): tułów zielony, spodnie szare. Ręce i nogi to jego rysunki z kolejnych klatek jednego chodu. Ręce wracają przez te same pięć obrazków (klatki 2 i 8, 3 i 7, 4 i 6), bark rusza się razem z ręką.
- Głowa z maską i twarzą, tułów, włosy, płaszcz z ogniem i koniec sznura to po jednym rysunku. Głowa i tułów tylko się unoszą (0, −1, −2, −1 na krok). Włosy idą jedną wolną falą od nasady do końców, najwyżej 3 px w bok, całymi rzędami, więc nic się nie załamuje. Płaszcz odchyla się jako całość, ogień odrobinę później.
- Stopa stojąca cofa się o 9–13 px na klatkę (droga 11,75), podeszwa zawsze w rzędzie 122. Nogi trzeba było do tego pochylić najwyżej o 2 px.
- Skryptem: ciemny obrys o grubości jednego piksela, bez półprzezroczystych punktów i okruchów, obwódka ognia bez przerw, równe brzegi spodni. W klatce 7 stopy mijały się nieczytelnie, więc but stojący jest z klatki 3, a niesiony z klatki 8. W klatce 5 dalszy but jest z klatki 1.
- PixelLab narysował pod węzłem jeden wyraźny koniec sznura i dwie cienkie kreski przy przodzie spodni. Zamiast kresek jest ten sam koniec odbity w poziomie. W klatkach 4–6 bliższy koniec chowa się za ręką.

## Jazda

- Wzór (`rider_patterns.py`): jej głowa, włosy i tułów z chodu w skali 0,84, siad, noga i płaszcz przyjętego jeźdźca z rundy 14, noga trochę smuklejsza, ręka zgięta do wodzy. Na tym wzorze PixelLab narysował całą postać od nowa, w masce obejmującej wszystko. Trzyma się wzoru prawie co do piksela, więc wielkość, profil i noga prosto w dół są takie jak u przyjętych, a twarz jest ta sama co w chodzie.
- Jeździec 2 to ta sama postać. Włosy i płaszcz PixelLab narysował osobno, na wzorach odwianych do tyłu.
- Skryptem: kolory skóry, ognia i oka z chodu, domknięty obrys, bez pojedynczych punktów na koralach, pasie i bandażu. Włosy jeźdźca 2 są przesunięte o piksel w prawo i mają tak jasne światło jak u pierwszego.
- Sprawdzone na jedenastu wierzchowcach, na nieruchomych klatkach.

## Kolory (`first.py`)

- Skóra: trzy główne barwy, `eab087`, `cb8e71` i `b47a5c`, są takie jak u przyjętych kobiet (Ptak z Wyraju, Żywy Witraż). Odcienie pośrednie i cienie, `f0bc96`, `dc9c78`, `a67359`, `88624d`, `6d4a38`, `5c3629`, `4a2c1e`, są z tabeli przyjętego mężczyzny z rundy 14.
- Włosy, spodnie, płaszcz i sznur nie mają żadnego z tych kolorów, także u jeźdźców, więc maska skóry do odcieni to po prostu te dziesięć barw. Wodze są brązowe, ale w innych odcieniach. Usta mają własne barwy (`821c28`, `560c12`, `441013`, `b5654f`, `905b53`, u jeźdźców także `6b1b22` i `b26a50`), których odcienie nie ruszają.
- Portret ma jeszcze starą, bardziej różową skórę: przy odcieniach trzeba go przemalować, tak jak portret mężczyzny.
