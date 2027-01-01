-- „Co nowego?” of 0.8.128 comes out with the version: the Echo ze Szczeliny and the better prizes of a raid on
-- the weaker, and several friends removed at once. Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.128', 'Wersja 0.8.128', 'Zmiany w Najazdach i szybsze porządki wśród znajomych.

- Jeśli przez dobę nikt Cię nie najedzie, na końcu następnej wyprawy, która trwa co najmniej godzinę, spotkasz echo ze Szczeliny: postać innego gracza o podobnej sile. Za wygraną zgarniasz tyle co za zwykłą obronę, a przegrana nic Cię nie kosztuje. Gracz, którego echo spotkasz, też nic nie traci.
- Za wygrany Najazd na dużo słabszą drużynę dostajesz więcej Odłamków Szczeliny i Honoru: zwykle 3 Odłamki i 5 Honoru, a dotąd często tylko 1 i 2. Złoto i materiały zostają bez zmian.
- Nad listą znajomych jest przycisk „Usuń kilku”. Zaznaczasz osoby i usuwasz je wszystkie naraz.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.128', 'Changes to the Invasions and a quicker way to tidy up your friends list.

- If nobody invades you for a whole day, an echo from the Rift waits at the end of your next exploration of at least one hour: another player''s character, about as strong as you. A win brings as much as an ordinary defence, and a loss costs you nothing. The player whose echo you meet loses nothing either.
- Winning an Invasion of a much weaker party brings more Rift Shards and Honour: usually 3 Shards and 5 Honour, where it was often just 1 and 2. Gold and materials stay the same.
- There is a “Remove several” button above your friends list. Mark people and remove them all at once.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.128');
