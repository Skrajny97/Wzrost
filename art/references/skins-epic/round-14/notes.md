# Runda 14: bóg śmierci, on – chód i jazda narysowane od nowa (1.01.2027)

Portret: `../round-12/smierc-1.png` (przyjęty). Autor odrzucił chód i jeźdźców z rundy 13: „paskudnie to wygląda, niedopracowana nawet klatka startowa”. Tamta postać była złożona skryptami z kawałków. Tutaj rysuje PixelLab, a skrypt tylko przesuwa, czyści i wyrównuje, jak w przyjętych chodach. Bez światła, odcieni skóry i wpisu w sklepie: to po akceptacji ruchu.

## Co tu jest

- `finals/`, w rozmiarze gry: `smierc-on-chod-gra.png` (1024 × 128, osiem klatek), `smierc-on-jezdziec-1-gra.png` (bliższa ręka na wodzach), `smierc-on-jezdziec-2-gra.png` (bliższa na udzie, dalsza na wodzach), oba 96 × 104.
- `layers/`: każda warstwa chodu w całości, także tam, gdzie zasłania ją inna, i `start.png`, klatka startowa w ostatecznych kolorach. Kolejność od tyłu: mane, far-arm, legs, coat, ends, trunk, near-arm, head.
- `drafts/`: użyte rysunki z PixelLab. Wzory i maski wysłane ze zleceniami: `art/inputs/walks/epic14-*`, `art/inputs/riders/epic14-*`, klatki startowe `art/references/walks/start/skin-epic-death-male-*.png`; polecenia: `art/prompts.json`, `art/walks.json`, `art/walk-poses.json`.
- `scripts/` odtwarza pliki gry co do piksela: `python3 walk.py [katalog]`, `python3 riders.py [katalog]`. Do tego `measure.py` (krok w liczbach), `sheets.py <katalog>` (`obok.png`, `klatki.png`), a filmy i porównanie z przyjętymi: `../round-13/scripts/film.py` i `check.py`.

## Zlecenia, z których coś jest (PixelLab, cała runda 3,48 USD: klatka i jeźdźcy 2,72, chód 0,76)

| zlecenie | ziarno | co z niego jest |
| --- | --- | --- |
| `epic13-death-male-a`, wersja 0 (runda 13) | 267349147 | cała postać |
| `epic14-death-head-c`, `-teeth`, w masce | 217469390, 1932435096 | czaszka z profilu z jednym rogiem, zęby |
| `epic14-death-nocoat`, `-armless`, w masce | 1065870876, 1143357795 | spodnie pod płaszczem; bok i barki bez ręki |
| `skin-epic-death-male-coded-2`, chód, 4 wersje | 312173318 | bliższa ręka z barkiem |
| to samo zlecenie | 1277050251 | nogi i dalsza ręka |
| `epic14-death-strips-4`, `-5`, w masce | 426776281, 1945344045 | bandaż na ręce wysuniętej do przodu |
| `rider7-epic14-death-reins-4`, potem `-two-hands-61` (`/resize`) | 71444838; 1914861187, 533377337 | jeździec 1; jego grzywa |
| `-thigh-4`, `-thigh-arm`, potem `-hand-on-thigh-60` (`/resize`) | 1932654022, 994038382; 1074837191 | jeździec 2 |
| `-one-hand-60` (`/resize`) | 519086167, 1648901635 | bandaż jeźdźca 1 |
| `-1-head` w masce, `-reins-5` | 1645478537, 753491284 | głowa obu jeźdźców; końce sznura |

## Chód

- PixelLab animował postać bez grzywy, płaszcza i końców sznura, na równym szkielecie (`skel.py`), w kolorach roboczych (`coded.py`): tułów zielony, spodnie szare. Dzięki temu w każdej klatce widać, gdzie kończy się ręka, a zakładki spodni pozostają czytelne. Jedna wersja chodu kosztuje około 0,01 USD.
- Ręce i nogi to rysunki PixelLab z kolejnych klatek. Ręce wracają przez te same pięć obrazków (klatki 2 i 8, 3 i 7, 4 i 6), bark rusza się razem z ręką.
- Głowa, tułów z koralami, szatą i pasem, płaszcz z ogniem, grzywa i końce sznura to po jednym rysunku z klatki startowej. Głowa i tułów tylko się unoszą (0, −1, −2, −1 na krok), płaszcz z ogniem odchyla się jako całość, grzywa faluje od nasady do końców, końce sznura idą za przodem spodni.
- Stopa stojąca cofa się o 11–13 px na klatkę (droga 11,75), podeszwa zawsze w rzędzie 122. Nogi trzeba było do tego pochylić najwyżej o 2 px.
- Skryptem: ciemny obrys o grubości jednego piksela, bez półprzezroczystych punktów i oderwanych okruchów; pięść i paski bandaża z klatki startowej na ręce z PixelLab; linia dalszego barku w klatkach 4–6, według klatek PixelLab; czerwona podszewka między nogami w czerni spodni.

## Kolory (`tint.py`)

- Obwódki ognia w karmazynie ognia z ostrza na portrecie (`a01e30`, `821c28`, `6b1b22`). U jeźdźców punkty na brzegu języków ognia też są karmazynowe (`rim.py`), kształt się nie zmienił.
- Skóra w barwach przyjętych mężczyzn (tabela `SKIN`). Poza skórą nie ma tych kolorów nigdzie, także u jeźdźców, więc maska skóry do odcieni to po prostu te kolory. Portret ma jeszcze starą, bardziej różową skórę: przy odcieniach trzeba go przemalować.

## Dla niej (`../round-12/bogini-2.png`)

Ta sama droga: klatka startowa z PixelLab, osobno włosy i płaszcz, kolory robocze, cztery wersje chodu i składanie z `walk.py`. Nowe są wielokąty: gdzie jest ręka (`arms.py`), but (`legs.py`) i co należy do której warstwy (`parts.py`, `layers.py`).
