# Koszt ruchomych rzeczy (WebKit 26.0, Linux)

Czas procesora w ms na sekundę gry, mediana z rund (3), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.

## Całe obrazki

Ten sam ekran, sam wierzchowiec, oglądany bez przerwy, także gdy gra rysuje scenę od nowa (co 7 sekund, jak po powrocie gracza na stronę). Krok jest odrobinę wolniejszy, żeby rozmijał się z ekranem. Próba udana: obie usterki zrobione umyślnie znalezione.

| Wariant | zdjęć ekranu | zmian obrazka | scena narysowana od nowa | nie cały obrazek | pusto | okno w połowie rysowania | wynik |
|---|---|---|---|---|---|---|---|
| Rumak z przerwą między obrazkami (usterka) | 5433 | 618 | 4 razy | 78 | 0 | 0 | znaleziona |
| Rumak pusty przez chwilę (usterka) | 6539 | 699 | 4 razy | 0 | 20 | 0 | znaleziona |
| Rumak | 13118 | 1425 | 8 razy | 0 | 0 | 0 | dobrze |
| Renifer | 13262 | 1425 | 8 razy | 0 | 0 | 0 | dobrze |
| Jeleń z aurą | 12779 | 1428 | 8 razy | 0 | 0 | 0 | dobrze |
| Smok | 13770 | 1239 | 8 razy | nie sprawdza się | 0 | nie sprawdza się | dobrze |
| Turoń | 13186 | 1249 | 8 razy | nie sprawdza się | 0 | nie sprawdza się | dobrze |
| Bies | 12944 | 1245 | 8 razy | nie sprawdza się | 0 | nie sprawdza się | dobrze |

Pierwsze z tych, które nie są całym obrazkiem (zdjęcia: `odd-*.ppm`):

- Rumak z przerwą między obrazkami: cały obrazek 12, ale nie na swoim miejscu: o 11 w prawo i 0 w dół; stało 9 ms
- Rumak z przerwą między obrazkami: najbliżej obrazka 8, inne 10406 punktów w kolumnach 15–170 i wierszach 53–167, najwięcej o 255; stało 21 ms
- Rumak z przerwą między obrazkami: najbliżej obrazka 7, inne 9631 punktów w kolumnach 15–170 i wierszach 54–167, najwięcej o 255; stało 12 ms
- Rumak z przerwą między obrazkami: najbliżej obrazka 20, inne 8701 punktów w kolumnach 15–170 i wierszach 52–167, najwięcej o 255; stało 13 ms
- Rumak z przerwą między obrazkami: cały obrazek 22, ale nie na swoim miejscu: o 17 w prawo i 0 w dół; stało 18 ms
- Rumak z przerwą między obrazkami: cały obrazek 10, ale nie na swoim miejscu: o 5 w prawo i 0 w dół; stało 7 ms
