-- „Co nowego?” of 0.8.108 comes out with the version (the author, 29.12.2026:
-- „wdrażaj 0.8.108”, „wraz z co nowego automatycznym”), an ordinary entry, as
-- 0363 did for 0.8.107: the draft's words, not where nothing has been
-- published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.108', 'Wersja 0.8.108', '- W Profesjach jest nowy przycisk „Powtórz ostatnie”. Jednym stuknięciem zlecisz postaci albo Awatarowi dokładnie tę samą pracę co ostatnio. Znajdziesz go też w kolejce zleceń.
- Gdy zabraknie Ci składników na mikstury albo potrawy, gra napisze, czego brakuje i ile potrzeba.
- Przy bardzo dużych literach w telefonie długie słowa w nagłówkach nie łamią się już w połowie.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.108', '- There is a new “Repeat last” button in the Professions. One tap gives your character or an Avatar exactly the same work as the last time. You will find it in the queue of orders too.
- When you are short of ingredients for potions or dishes, the game tells you what is missing and how much you need.
- With very large text set on your phone, long words in the headings no longer break in the middle.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.108');
