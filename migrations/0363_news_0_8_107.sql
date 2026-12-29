-- „Co nowego?” of 0.8.107 comes out with the version (the author, 29.12.2026:
-- „wdrażaj 0.8.107 i wpisz co nowego sam”), an ordinary entry, as 0362 did
-- for 0.8.106: the draft's words, not where nothing has been published yet,
-- and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.107', 'Wersja 0.8.107', '- Zakładka „Wymiana” na czacie nazywa się teraz „Handel”.
- Pole komentarza pod „Co nowego?” i pola zaproszeń do znajomych, przymierza i gildii znowu wyglądają tak, jak powinny. Od wersji 0.8.103 były szare i nie pasowały do reszty gry.
- Stajnia, lista znajomych i ranking mieszczą się teraz na ekranie także przy bardzo dużych literach w telefonie.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.107', '- The “Wymiana” tab in the Polish chat is now called “Handel”. In English it is still “Trade”.
- The comment field under “What''s new?” and the fields for inviting to your friends, your Pact and your guild look the way they should again. Since version 0.8.103 they had been grey and out of place.
- The Stable, the friends list and the rankings now fit on the screen even with very large text set on your phone.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.107');
