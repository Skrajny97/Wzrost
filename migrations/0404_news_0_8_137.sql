-- „Co nowego?” of 0.8.137 comes out with the version: an ordinary entry on the Obóz's buildings that
-- grow with the character's level and on the Portale that give a little less (the author's words of
-- 2.01.2027). Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.137', 'Wersja 0.8.137', 'Budynki w Obozie dają dużo więcej, a Portale trochę mniej.

- Tartak, Kamieniołom, Kopalnia i Staw Midasa dają teraz tym więcej, im wyższy poziom ma Twoja postać. Dotąd liczył się tylko poziom budynku.
- Portale Drewna, Kamienia, Rudy i Złota dają za to trochę mniej. Portal Materiałów i Portal Części zostają bez zmian.
- W sumie prawie każdy zbierze dziennie więcej niż dotąd. Najbardziej zyskasz, jeśli masz rozbudowane budynki.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.137', 'The Camp''s buildings give much more, and the Portals a little less.

- The Sawmill, the Quarry, the Mine and the Midas Pond now give more the higher your character''s level. Until now only the building''s level counted.
- The Wood, Stone, Ore and Gold Portals give a little less in return. The Material Portal and the Parts Portal stay as they were.
- All in all, almost everyone will gather more in a day than before. You gain the most if your buildings are well developed.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.137');
