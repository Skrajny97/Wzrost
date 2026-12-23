# Koszt ruchomych rzeczy (WebKit 26.0, Linux)

Czas procesora w ms na sekundę gry, mediana z rund (3), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.

## Całe obrazki

Ten sam ekran, sam wierzchowiec, oglądany bez przerwy, także gdy gra rysuje scenę od nowa (co 7 sekund, jak po powrocie gracza na stronę). Krok jest odrobinę wolniejszy, żeby rozmijał się z ekranem. Próba udana: obie usterki zrobione umyślnie znalezione.

| Wariant | zdjęć ekranu | zmian obrazka | scena narysowana od nowa | nie cały obrazek | pusto | wynik |
|---|---|---|---|---|---|---|
| Rumak z przerwą między obrazkami (usterka) | 7107 | 716 | 4 razy | 84 | 0 | znaleziona |
| Rumak pusty przez chwilę (usterka) | 7489 | 699 | 4 razy | 0 | 20 | znaleziona |
| Rumak | 14727 | 1428 | 8 razy | 0 | 0 | dobrze |
| Renifer | 14511 | 1428 | 8 razy | 0 | 0 | dobrze |
| Jeleń z aurą | 13303 | 1426 | 8 razy | 1 | 0 | **ŹLE** |
| Smok | 13874 | 1227 | 8 razy | nie sprawdza się | 0 | dobrze |
| Turoń | 14413 | 1223 | 8 razy | nie sprawdza się | 0 | dobrze |
| Bies | 14283 | 1216 | 8 razy | nie sprawdza się | 0 | dobrze |
