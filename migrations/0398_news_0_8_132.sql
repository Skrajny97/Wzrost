-- „Co nowego?” of 0.8.132 comes out with the version: an ordinary entry on the one limit of an
-- order's length in the Profesje (a player's report). Not where nothing has been published yet, and
-- not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.132', 'Wersja 0.8.132', 'Koniec ze zleceniami na kilka dni w Profesjach.

- Jedno zlecenie trwa teraz najwyżej tyle, ile może trwać cała kolejka: 15 godzin, a po jej powiększeniu 18 albo 24. Tak samo jest w każdej profesji, u postaci i u Awatarów. Wcześniej limit omijał pierwsze zlecenie, więc praca przy biżuterii mogła zająć dwie doby, a w Rzemiośle jeszcze więcej.
- Boski przedmiot i boska biżuteria powstają w 12 godzin, a nie w 16. Dzięki temu zmieszczą się w każdej kolejce.
- Suwak kończy się na tylu sztukach, ile zdążysz zrobić, i od razu mówi dlaczego.
- Zlecenia ustawione przed tą zmianą zostają i skończą się o swojej godzinie.
- Gdy ostatnie zlecenie było dłuższe niż limit, „Powtórz ostatnie” zleci tyle sztuk, ile się zmieści.

Dzięki za zgłoszenie.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.132', 'No more orders lasting for days in the Professions.

- A single order now takes at most as long as the whole queue may: 15 hours, or 18 or 24 once you extend it. It is the same in every profession, for your character and for the Avatars. Before, the limit passed over the first order, so a piece of work in Jewelcrafting could take two days, and one in Crafting even more.
- A divine item and a piece of divine jewellery take 12 hours to make instead of 16, so they fit into every queue.
- The slider ends at as many pieces as you can make in that time, and tells you why.
- Orders set before this change stay as they are and will end at their own time.
- If your last order was longer than the limit, “Repeat last” will order as many pieces as fit.

Thanks for the report.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.132');
