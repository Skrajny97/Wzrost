# Koszt ruchomych rzeczy (WebKit 26.0, Linux)

Czas procesora w ms na sekundę gry, mediana z rund (3), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.

## Nowe kroki

| Wariant | strona | reszta | razem | klatki na sekundę | 95% klatek krótszych niż | najwięcej biorą |
|---|---|---|---|---|---|---|
| pięć koni po staremu | 24 (22–28) | 1490 (1482–1560) | 1514 (1504–1588) | 62 | 17 ms | llvmpipe 1408, eadedCompositor 50, page 24, (MiniBrowser) 12 |
| pięć koni po nowemu | 12 (10–24, ×0.5) | 1428 (1426–1432, ×1.0) | 1438 (1438–1456, ×0.9) | 62 | 17 ms | llvmpipe 1328, eadedCompositor 74, page 12, (MiniBrowser) 10 |
| pięć różnych po staremu | 28 (24–30) | 1522 (1482–1554) | 1550 (1506–1584) | 62 | 18 ms | llvmpipe 1400, eadedCompositor 48, page 24, (MiniBrowser) 12 |
| pięć różnych po nowemu | 24 (20–26, ×0.9) | 1430 (1426–1462, ×0.9) | 1456 (1446–1486, ×0.9) | 62 | 17 ms | llvmpipe 1348, eadedCompositor 78, page 24, (MiniBrowser) 12 |
| pięć koni z aurami po staremu | 36 (34–50) | 1806 (1794–1842) | 1856 (1828–1877) | 62 | 18 ms | llvmpipe 1562, eadedCompositor 246, page 36, SkiaCPUWorker 14 |
| pięć koni z aurami po nowemu | 50 (42–68, ×1.4) | 1932 (1897–1988, ×1.1) | 1982 (1939–2056, ×1.1) | 62 | 18 ms | llvmpipe 1619, eadedCompositor 254, page 42, (MiniBrowser) 10 |
| pięć różnych z aurami po staremu | 38 (32–136) | 1791 (1784–1904) | 1823 (1822–2040) | 62 | 17 ms | llvmpipe 1514, eadedCompositor 240, page 38, SkiaCPUWorker 12 |
| pięć różnych z aurami po nowemu | 44 (42–52, ×1.2) | 1906 (1904–1913, ×1.1) | 1955 (1950–1956, ×1.1) | 62 | 17 ms | llvmpipe 1631, eadedCompositor 252, page 42, (MiniBrowser) 10 |

| Chód | obrazów na sekundę (najmniej) | na ekranie widać ruch samych wierzchowców | czarne prostokąty przed ukryciem strony | ukryta strona: płócien z obrazkami, obrazów na sekundę | po powrocie: obrazów na sekundę | na ekranie widać ruch po powrocie | czarne prostokąty po powrocie |
|---|---|---|---|---|---|---|---|
| pięć koni po nowemu | 24.0 (płócien z obrazkami 15 z 15) | na 2 z 36 zdjęć | na 0 z 36 zdjęć | 0, 0.0 | 24.0 | na 12 z 36 zdjęć | na 0 z 36 zdjęć |
| pięć różnych po nowemu | 23.8 (płócien z obrazkami 15 z 15) | na 0 z 36 zdjęć | na 0 z 36 zdjęć | 0, 0.0 | 24.0 | na 1 z 36 zdjęć | na 0 z 36 zdjęć |
| pięć koni z aurami po nowemu | 24.0 (płócien z obrazkami 30 z 30) | na 0 z 36 zdjęć | na 0 z 36 zdjęć | 0, 0.0 | 24.0 | na 1 z 36 zdjęć | na 0 z 36 zdjęć |
| pięć różnych z aurami po nowemu | 24.0 (płócien z obrazkami 30 z 30) | na 1 z 36 zdjęć | na 0 z 36 zdjęć | 0, 0.0 | 24.0 | na 0 z 36 zdjęć | na 0 z 36 zdjęć |

## Próba narzędzia

Usterki zrobione umyślnie. Gdy narzędzie którejś nie widzi, jego wyniki się nie liczą.

- widzi: czarne płótna koni (czarne prostokąty przed ukryciem strony na 12 z 12 zdjęć, po powrocie na 0; ruch na 0 z 12 zdjęć, po powrocie na 0)
- widzi: konie stoją w miejscu (czarne prostokąty przed ukryciem strony na 0 z 12 zdjęć, po powrocie na 0; ruch na 0 z 12 zdjęć, po powrocie na 0)
- widzi: konie zabrane (wierzchowców nie ma na stronie (przed ukryciem strony jest ich 0, a powinno być 5))
- widzi: konie zabrane po powrocie (wierzchowców nie ma na stronie (po powrocie na stronę jest ich 0, a powinno być 5))

## Skąd przychodzi postać po powrocie na stronę

Ile odpowiedzi serwera przyszło, ile z nich przeszło przez podstawiony wygląd i ile dał service worker gry. Na stronie ma stać jeden Smok.

| service worker gry | strona pod jego opieką | przed ukryciem strony | po powrocie |
|---|---|---|---|
| włączony, jak w grze | tak | odpowiedzi 1, przez podstawienie 1, od service workera 0; Smoków 1 | odpowiedzi 1, przez podstawienie 0, od service workera 0; Smoków 0 |
| wyłączony, jak w pomiarach | nie | odpowiedzi 1, przez podstawienie 1, od service workera 0; Smoków 1 | odpowiedzi 1, przez podstawienie 1, od service workera 0; Smoków 1 |

Wina service workera: potwierdzone. Pod opieką service workera odpowiedź po powrocie omija podstawiony wygląd, a bez niego nie.
