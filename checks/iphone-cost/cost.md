# Koszt ruchomych rzeczy (WebKit 26.0, Linux)

Czas procesora w ms na sekundę gry, mediana z rund (3), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.

## Wierzchowce z podań

| Wariant | strona | reszta | razem | klatki na sekundę | 95% klatek krótszych niż | najwięcej biorą |
|---|---|---|---|---|---|---|
| pięć koni obok | 24 (22–32) | 1212 (1176–1402) | 1236 (1198–1434) | 62 | 17 ms | llvmpipe 1138, eadedCompositor 40, page 24, (MiniBrowser) 12 |
| pięć Turoni | 30 (30–40, ×1.3) | 1224 (1216–1310, ×1.0) | 1254 (1246–1350, ×1.0) | 62 | 17 ms | llvmpipe 1126, eadedCompositor 66, page 30, (MiniBrowser) 12 |
| pięć Biesów | 36 (32–52, ×1.5) | 1336 (1174–1348, ×1.1) | 1384 (1206–1388, ×1.1) | 62 | 17 ms | llvmpipe 1230, eadedCompositor 78, page 52, (MiniBrowser) 12 |
| dwa Turonie, Bies i dwa Smoki | 34 (32–38, ×1.4) | 1350 (1344–1480, ×1.1) | 1382 (1382–1514, ×1.1) | 62 | 17 ms | llvmpipe 1246, eadedCompositor 62, page 38, (MiniBrowser) 12 |
| pięć koni z aurami obok | 54 (36–74) | 1684 (1614–1706) | 1738 (1650–1780) | 62 | 17 ms | llvmpipe 1396, eadedCompositor 184, page 36, SkiaCPUWorker 14 |
| pięć Turoni z aurami | 44 (42–48, ×0.8) | 1768 (1740–1781, ×1.1) | 1812 (1782–1829, ×1.0) | 62 | 17 ms | llvmpipe 1490, eadedCompositor 212, page 42, (MiniBrowser) 12 |
| pięć Biesów z aurami | 58 (48–60, ×1.1) | 1776 (1732–1800, ×1.1) | 1824 (1790–1860, ×1.0) | 62 | 17 ms | llvmpipe 1488, eadedCompositor 212, page 58, (MiniBrowser) 14 |
| dwa Turonie, Bies i dwa Smoki z aurami | 88 (80–188, ×1.6) | 1938 (1800–1974, ×1.2) | 2026 (1880–2162, ×1.2) | 62 | 17 ms | llvmpipe 1580, eadedCompositor 192, page 80, (MiniBrowser) 10 |

| Lot | rysuje wątek | obrazów na sekundę (najmniej) | najdłużej jeden obraz | czarne prostokąty przed ukryciem strony | ukryta strona: obrazów na sekundę | po powrocie: obrazów na sekundę | czarne prostokąty po powrocie |
|---|---|---|---|---|---|---|---|
| pięć Turoni | 0 z 15 | 20.0 | 66 ms | na 0 z 36 zdjęć | 0.0 | 19.5 | na 0 z 36 zdjęć |
| pięć Biesów | 0 z 15 | 20.0 | 66 ms | na 0 z 36 zdjęć | 0.0 | 20.0 | na 0 z 36 zdjęć |
| dwa Turonie, Bies i dwa Smoki | 0 z 15 | 20.0 | 65 ms | na 0 z 36 zdjęć | 0.0 | 20.0 | na 0 z 36 zdjęć |
| pięć Turoni z aurami | 0 z 15 | 20.0 | 66 ms | na 0 z 36 zdjęć | 0.0 | 20.0 | na 0 z 36 zdjęć |
| pięć Biesów z aurami | 0 z 15 | 20.0 | 65 ms | na 0 z 36 zdjęć | 0.0 | 20.0 | na 0 z 36 zdjęć |
| dwa Turonie, Bies i dwa Smoki z aurami | 0 z 15 | 20.0 | 66 ms | na 0 z 36 zdjęć | 0.0 | 20.0 | na 0 z 36 zdjęć |

## Próba narzędzia

Usterki zrobione umyślnie. Gdy narzędzie którejś nie widzi, jego wyniki się nie liczą.

- widzi: czarne płótna (czarne prostokąty przed ukryciem strony na 12 z 12 zdjęć, po powrocie na 0)
- widzi: wierzchowce zabrane (wierzchowców nie ma na stronie (przed ukryciem strony jest ich 0, a powinno być 5))
- widzi: wierzchowce zabrane po powrocie (wierzchowców nie ma na stronie (po powrocie na stronę jest ich 0, a powinno być 5))

## Skąd przychodzi postać po powrocie na stronę

Ile odpowiedzi serwera przyszło, ile z nich przeszło przez podstawiony wygląd i ile dał service worker gry. Na stronie ma stać jeden Smok.

| service worker gry | strona pod jego opieką | przed ukryciem strony | po powrocie |
|---|---|---|---|
| włączony, jak w grze | tak | odpowiedzi 1, przez podstawienie 1, od service workera 0; Smoków 1 | odpowiedzi 1, przez podstawienie 0, od service workera 0; Smoków 0 |
| wyłączony, jak w pomiarach | nie | odpowiedzi 1, przez podstawienie 1, od service workera 0; Smoków 1 | odpowiedzi 1, przez podstawienie 1, od service workera 0; Smoków 1 |

Wina service workera: potwierdzone. Pod opieką service workera odpowiedź po powrocie omija podstawiony wygląd, a bez niego nie.
