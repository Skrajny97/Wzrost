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
