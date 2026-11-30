-- Gotowe przedmioty do plecaka albo do Przechowalni (30.11.2026, the
-- author: „Niech po zakończonym Rzemiośle i wszystkich innych adekwatnych
-- działaniach np. Jubilerstwo - gracz, jeśli ma miejsce w Plecaku, ma prawo
-- zdecydować czy rzecz wyląduje w Plecaku czy w Przechowalni”;
-- src/server/storage.js): where the items the Warsztat and the Szlifiernia
-- make go at the claim of their work, the character's own and its Awatars':
-- 0 into the Przechowalnia, as before (842), 1 into the bag while it has
-- room, and the rest into the Przechowalnia.
ALTER TABLE characters ADD COLUMN made_to_bag INTEGER NOT NULL DEFAULT 0;
