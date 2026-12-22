# Koszt ruchomych rzeczy (WebKit 26.0, Linux)

Czas procesora w ms na sekundę gry, mediana z rund (3), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.

## Wierzchowce

| Wariant | strona | reszta | razem | klatki na sekundę | 95% klatek krótszych niż | najwięcej biorą |
|---|---|---|---|---|---|---|
| koń | 24 (18–24) | 1511 (1482–1528) | 1529 (1506–1552) | 62 | 18 ms | llvmpipe 1425, eadedCompositor 58, page 18, (MiniBrowser) 10 |
| Smok | 20 (18–22, ×0.8) | 1536 (1534–1562, ×1.0) | 1556 (1552–1584, ×1.0) | 62 | 17 ms | llvmpipe 1426, eadedCompositor 64, page 18, WebCore: Worker 14 |
| Smok bez wątku | 24 (24–26, ×1.0) | 1496 (1486–1506, ×1.0) | 1520 (1512–1530, ×1.0) | 62 | 17 ms | llvmpipe 1410, eadedCompositor 60, page 24, (MiniBrowser) 12 |
| koń z aurą | 34 (34–36) | 1508 (1496–1538) | 1542 (1530–1574) | 62 | 17 ms | llvmpipe 1430, eadedCompositor 76, page 36, (MiniBrowser) 12 |
| Smok z aurą | 24 (24–24, ×0.7) | 1589 (1589–1589, ×1.1) | 1613 (1613–1613, ×1.0) | 62 | 17 ms | llvmpipe 1467, eadedCompositor 68, page 24, WebCore: Worker 24 |
| pięć koni | 26 (24–34) | 1763 (1696–1802) | 1797 (1720–1828) | 62 | 18 ms | llvmpipe 1604, eadedCompositor 60, page 24, (MiniBrowser) 12 |
| pięć Smoków bez wątku | 50 (48–60, ×1.9) | 2014 (1888–2046, ×1.1) | 2064 (1936–2106, ×1.1) | 62 | 18 ms | llvmpipe 1884, eadedCompositor 90, page 50, (MiniBrowser) 12 |
| pięć koni z aurami | 70 (60–76) | 2043 (1960–2066) | 2113 (2020–2142) | 62 | 17 ms | llvmpipe 1755, eadedCompositor 244, page 70, SkiaCPUWorker 20 |

| Lot | rysuje wątek | obrazów na sekundę (najmniej) | najdłużej jeden obraz | czarne prostokąty | ukryta strona: obrazów na sekundę | po powrocie |
|---|---|---|---|---|---|---|
| Smok | 3 z 3 | 0.0 | 4003 ms | na 0 z 36 zdjęć ekranu | 0.0 | Infinity |
| Smok bez wątku | 0 z 3 | 19.0 | 284 ms | na 0 z 36 zdjęć ekranu | 0.0 | Infinity |
| Smok z aurą | 1 z 1 | 15.8 | 212 ms | na 0 z 12 zdjęć ekranu | 0.0 | Infinity |
| pięć Smoków bez wątku | 0 z 15 | 19.8 | 66 ms | na 0 z 36 zdjęć ekranu | 0.0 | Infinity |

## Bez wyniku

- Wierzchowce | Smok z aurą: strona padła
- Wierzchowce | pięć Smoków: strona padła
- Wierzchowce | pięć Smoków z aurami: strona padła
- Wierzchowce | Smok z aurą: strona padła
- Wierzchowce | pięć Smoków: strona padła
- Wierzchowce | pięć Smoków z aurami: strona padła
- Wierzchowce | pięć Smoków: strona padła
- Wierzchowce | pięć Smoków z aurami: strona padła
