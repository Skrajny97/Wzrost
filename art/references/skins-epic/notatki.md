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
