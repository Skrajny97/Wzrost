-- „Co nowego?” of 0.8.122 comes out with the version, an ordinary entry, as 0380 did for
-- 0.8.121: not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.122', 'Wersja 0.8.122', 'Na Arenie walczysz teraz z graczami o tej samej ewolucji.

- W Pojedynkach i Drużynach każdy rywal ma tę samą ewolucję co Ty i podobny poziom. Do tej pory liczył się tylko poziom, więc ktoś tuż przed ewolucją trafiał na rywali, którzy już ją mieli, i prawie zawsze przegrywał.
- Od poniedziałku 4 stycznia każda ewolucja ma też własne ligi. W ramach jednej ewolucji o lidze dalej decyduje poziom. Tego samego dnia zaczyna się nowy sezon Pojedynków, więc wszyscy startują z oceną 1000.
- Ten tydzień kończy się jeszcze po staremu, z takimi samymi nagrodami.
- Żeby ewolucja miała swoje ligi, musi do niej dojść co najmniej dziesięć osób. Na czwartej jest ich na razie za mało. Kto już tam jest, walczy jak zwykle, tylko bez tabeli i nagród tygodnia.
- W Kartach nic się nie zmienia, bo ewolucja nie ma w nich znaczenia.
- Porównanie „Bez ulepszeń i kamieni” działa też w trybie uproszczonym, a pole jest teraz wszędzie domyślnie zaznaczone. Widzisz, który przedmiot jest lepszy sam w sobie, czyli który warto ulepszać, a pod spodem to, co się stanie, gdy założysz go od razu. Jeśli wolisz porównywać przedmioty razem z ulepszeniami, odznacz pole.
- Po stuknięciu „Anuluj” przy przewijaniu czasu przycisk „Przewiń” nie robi się już szary.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.122', 'In the Arena you now fight players of the same evolution.

- In Duels and Teams every rival has the same evolution as you and a similar level. Until now only the level counted, so anyone just before an evolution kept meeting rivals who already had it, and nearly always lost.
- From Monday, 4 January, each evolution also has leagues of its own. Within one evolution, your level still decides which league you are in. A new season of Duels starts on the same day, so everyone begins with a rating of 1000.
- This week still ends the old way, with the same rewards.
- An evolution needs at least ten people to have leagues of its own. The fourth is still short of them. Those already there fight as usual, just without the table and the week’s rewards.
- Nothing changes in Cards, as evolution makes no difference there.
- The comparison “Without upgrades and gems” now works in the simplified mode too, and the box is ticked by default everywhere. You can see which item is better in itself, and so which is worth upgrading, and below it what happens if you put it on right away. If you would rather compare items with their upgrades, untick the box.
- The “Skip” button no longer turns grey after you tap “Cancel” while skipping time.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.122');
