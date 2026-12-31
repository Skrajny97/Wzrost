-- „Co nowego?” of 0.8.119 comes out with the version (the author, 31.12.2026: „tak wydaj
-- to wraz z wielokrotnie redagowanym opisem do Co nowego? zeby brzmialo naturalnie i bez
-- kalek językowych”), an ordinary entry, as 0373 did for 0.8.117: the draft's words, not
-- where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.119', 'Wersja 0.8.119', '- Skrzynia Sławy ma pięć nowych progów: 3000, 4000, 5000, 6000 i 7000 Sławy. Im wyższy próg osiągnie Twoja gildia, tym więcej Punktów Systemu, złota i materiałów znajdziesz w skrzyni. Nowe progi działają już w tym tygodniu, a skrzynia będzie na Ciebie czekać od poniedziałku.
- W okienku skrzyni widzisz próg, który gildia już osiągnęła, i dwa następne. Pozostałe zobaczysz po stuknięciu „Pokaż wszystkie progi”.
- Ataki na bossów w Leżu Bestii znowu liczą się do osiągnięć. Od świąt gra ich nie doliczała, ale żaden nie przepadł: wszystkie są już dodane.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.119', '- The Fame Chest has five new tiers: 3000, 4000, 5000, 6000 and 7000 Fame. The higher the tier your guild reaches, the more System Points, gold and materials you will find in the chest. The new tiers already count this week, and your chest will be waiting for you from Monday.
- The chest window shows the tier your guild has reached and the next two. Tap “Show all tiers” to see the rest.
- Attacks on the bosses in the Beast’s Lair count towards the Achievements again. The game had not been adding them since Christmas, but none were lost: all of them are now counted.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.119');
