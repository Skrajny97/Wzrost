-- „Co nowego?” of 0.8.136 comes out with the version: an ordinary entry on the meal that ends on the
-- road (ticket #0015) and on an account's name taken off (a player on the Discord, 2.01.2027). Not
-- where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.136', 'Wersja 0.8.136', 'Posiłek na całą wyprawę i usuwanie nazwy konta.

- Gdy posiłek skończyłby się w drodze, gra sama dokłada porcje tej samej potrawy ze Spiżarni. Czasem tego nie robiła, na przykład po zjedzeniu potrawy na innym urządzeniu. Już to naprawione.
- Jeśli porcji zabraknie, dowiesz się o tym przed wyruszeniem, np. „Posiłek starczy na 30 min z 8 h”. Raport też powie, jak długo działał posiłek.
- W Ustawieniach możesz teraz usunąć nazwę konta. Czat pokaże wtedy samo imię Twojej postaci.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.136', 'Meals for the whole exploration, and removing your account name.

- When your meal would run out on the way, the game adds more portions of the same dish from the Pantry by itself. Sometimes it did not, for example after a dish was eaten on another device. This is now fixed.
- If there are not enough portions, you will know before you set out, e.g. “Your meal will last 30 min of 8 h”. The report also tells you how long the meal worked.
- You can now remove your account name in the Settings. The chat will then show only your character''s name.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.136');
