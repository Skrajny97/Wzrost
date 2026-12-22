# Koszt ruchomych rzeczy (WebKit 26.0, Linux)

Czas procesora w ms na sekundę gry, mediana z rund (3), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.

## Wierzchowce

| Wariant | strona | reszta | razem | klatki na sekundę | 95% klatek krótszych niż | najwięcej biorą |
|---|---|---|---|---|---|---|
| koń | 22 (22–34) | 1398 (1334–1406) | 1420 (1356–1440) | 61 | 18 ms | llvmpipe 1308, eadedCompositor 56, page 22, (MiniBrowser) 16 |
| Smok | 32 (30–34, ×1.5) | 1404 (1352–1412, ×1.0) | 1436 (1382–1446, ×1.0) | 62 | 18 ms | llvmpipe 1310, eadedCompositor 62, page 34, (MiniBrowser) 18 |
| Smok bez wątku | 28 (26–30, ×1.3) | 1424 (1328–1438, ×1.0) | 1454 (1354–1466, ×1.0) | 62 | 18 ms | llvmpipe 1334, eadedCompositor 62, page 28, (MiniBrowser) 18 |
| koń z aurą | 26 (24–28) | 1406 (1340–1466) | 1430 (1368–1492) | 61 | 18 ms | llvmpipe 1310, eadedCompositor 60, page 24, (MiniBrowser) 16 |
| Smok z aurą | 38 (28–40, ×1.5) | 1476 (1344–1486, ×1.0) | 1514 (1372–1526, ×1.1) | 62 | 18 ms | llvmpipe 1358, eadedCompositor 74, page 38, (MiniBrowser) 18 |
| pięć koni | 30 (26–32) | 1585 (1500–1620) | 1611 (1532–1650) | 62 | 18 ms | llvmpipe 1501, eadedCompositor 52, page 26, (MiniBrowser) 16 |
| pięć Smoków | 40 (34–40, ×1.3) | 1860 (1763–1892, ×1.2) | 1900 (1797–1932, ×1.2) | 62 | 17 ms | llvmpipe 1738, eadedCompositor 82, page 40, (MiniBrowser) 16 |
| pięć Smoków bez wątku | 38 (36–44, ×1.3) | 1820 (1812–1840, ×1.1) | 1858 (1848–1884, ×1.2) | 62 | 18 ms | llvmpipe 1702, eadedCompositor 76, page 36, (MiniBrowser) 14 |
| pięć koni z aurami | 42 (36–84) | 1889 (1876–1915) | 1931 (1912–1999) | 62 | 18 ms | llvmpipe 1614, eadedCompositor 252, page 84, SkiaCPUWorker 14 |
| pięć Smoków z aurami | 54 (50–54, ×1.3) | 2200 (2200–2244, ×1.2) | 2254 (2250–2298, ×1.2) | 62 | 18 ms | llvmpipe 1948, eadedCompositor 264, page 54, (MiniBrowser) 12 |

| Lot | rysuje wątek | obrazów na sekundę (najmniej) | najdłużej jeden obraz | czarne prostokąty | ukryta strona: obrazów na sekundę | po powrocie |
|---|---|---|---|---|---|---|
| Smok | 0 z 3 | 13.3 | 805 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| Smok bez wątku | 0 z 3 | 20.0 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| Smok z aurą | 0 z 3 | 20.0 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| pięć Smoków | 0 z 15 | 19.8 | 67 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| pięć Smoków bez wątku | 0 z 15 | 20.0 | 68 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| pięć Smoków z aurami | 0 z 15 | 20.0 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |

## Wierzchowce z podań

| Wariant | strona | reszta | razem | klatki na sekundę | 95% klatek krótszych niż | najwięcej biorą |
|---|---|---|---|---|---|---|
| pięć koni obok | 26 (26–30) | 1550 (1464–1576) | 1576 (1490–1606) | 62 | 18 ms | llvmpipe 1482, eadedCompositor 56, page 30, (MiniBrowser) 16 |
| pięć Turoni | 32 (30–34, ×1.2) | 1446 (1437–1518, ×0.9) | 1478 (1467–1552, ×0.9) | 62 | 18 ms | llvmpipe 1400, eadedCompositor 76, page 34, (MiniBrowser) 16 |
| pięć Biesów | 38 (36–40, ×1.5) | 1524 (1475–1532, ×1.0) | 1560 (1515–1570, ×1.0) | 62 | 18 ms | llvmpipe 1404, eadedCompositor 76, page 36, (MiniBrowser) 16 |
| dwa Turonie, Bies i dwa Smoki | 40 (36–42, ×1.5) | 1660 (1624–1670, ×1.1) | 1702 (1660–1710, ×1.1) | 62 | 18 ms | llvmpipe 1536, eadedCompositor 82, page 42, (MiniBrowser) 16 |
| pięć koni z aurami obok | 46 (44–60) | 1878 (1802–1886) | 1922 (1862–1932) | 62 | 18 ms | llvmpipe 1596, eadedCompositor 244, page 44, (MiniBrowser) 14 |
| pięć Turoni z aurami | 56 (48–78, ×1.2) | 1956 (1896–1957, ×1.0) | 2005 (1952–2034, ×1.0) | 62 | 17 ms | llvmpipe 1662, eadedCompositor 262, page 78, (MiniBrowser) 14 |
| pięć Biesów z aurami | 68 (50–68, ×1.5) | 1957 (1950–1972, ×1.0) | 2025 (2000–2040, ×1.1) | 62 | 18 ms | llvmpipe 1658, eadedCompositor 260, page 50, (MiniBrowser) 12 |
| dwa Turonie, Bies i dwa Smoki z aurami | 134 (124–136, ×2.9) | 2180 (2169–2189, ×1.2) | 2315 (2293–2323, ×1.2) | 62 | 18 ms | llvmpipe 1879, eadedCompositor 244, page 124, (MiniBrowser) 14 |

| Lot | rysuje wątek | obrazów na sekundę (najmniej) | najdłużej jeden obraz | czarne prostokąty | ukryta strona: obrazów na sekundę | po powrocie |
|---|---|---|---|---|---|---|
| pięć Turoni | 0 z 15 | 19.8 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| pięć Biesów | 0 z 15 | 20.0 | 67 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| dwa Turonie, Bies i dwa Smoki | 0 z 15 | 19.0 | 249 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| pięć Turoni z aurami | 0 z 15 | 19.8 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| pięć Biesów z aurami | 0 z 15 | 20.0 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
| dwa Turonie, Bies i dwa Smoki z aurami | 0 z 15 | 20.0 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | 0.0 |
