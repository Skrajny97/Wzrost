# Koszt ruchomych rzeczy (WebKit 26.0, Linux)

Czas procesora w ms na sekundę gry, mediana z rund (3), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.

## Ruch na ekranie

Przeglądarka z oknem na wirtualnym ekranie, na nim same wierzchowce. Liczy się, ile zdjęć ekranu różni się od poprzedniego. Próba udana: konie poruszane po staremu widać w ruchu, a zatrzymanych nie.

| Wariant | powinno | przed ukryciem strony | po powrocie | wynik |
|---|---|---|---|---|
| pięć koni po staremu | iść | na 24 z 24 (najwięcej 22727 punktów) | – | dobrze |
| pięć koni zatrzymanych | stać | na 0 z 24 (najwięcej 0 punktów) | – | dobrze |
| pięć koni po nowemu | iść | na 24 z 24 (najwięcej 22030 punktów) | na 24 z 24 (najwięcej 21780 punktów) | dobrze |
| pięć różnych po nowemu | iść | na 24 z 24 (najwięcej 18884 punktów) | na 24 z 24 (najwięcej 18970 punktów) | dobrze |
| pięć różnych z aurami po nowemu | iść | na 24 z 24 (najwięcej 34205 punktów) | na 24 z 24 (najwięcej 34205 punktów) | dobrze |
| pięć Smoków | iść | na 24 z 24 (najwięcej 31287 punktów) | na 24 z 24 (najwięcej 31287 punktów) | dobrze |
| pięć Turoni | iść | na 24 z 24 (najwięcej 23138 punktów) | na 24 z 24 (najwięcej 23140 punktów) | dobrze |
| pięć Biesów | iść | na 24 z 24 (najwięcej 25805 punktów) | na 24 z 24 (najwięcej 25700 punktów) | dobrze |
