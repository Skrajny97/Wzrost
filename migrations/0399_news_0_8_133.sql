-- „Co nowego?” of 0.8.133 comes out with the version: an ordinary entry on the gold of the chests,
-- which grows as what the explorations bring at the character's level (the author's yes of
-- 2.01.2027). Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.133', 'Wersja 0.8.133', 'Więcej złota w skrzyniach na wyższych poziomach.

- Złoto w skrzyniach rośnie teraz tak samo szybko jak zarobki z wypraw. Wcześniej im wyższy był poziom postaci, tym mniej były warte: na 200. poziomie boss z Leża Bestii dawał tyle złota, co 10 minut wyprawy.
- Zmiana obejmuje bossów w Leżu Bestii i Nemezis, Bramę Wypraw, Próby Gildii, Skrzynię Sławy, Postrachy Krainy, nagrody za kolejne dni gry oraz złoto za zadania narratora i skrzynię miesiąca.
- W Skrzyni Bestii też jest teraz złoto: im więcej bossów pokonacie w tygodniu, tym więcej.
- Nikt nie dostanie mniej niż dotąd. Największą różnicę zobaczysz od ok. 100. poziomu, a na pierwszych poziomach prawie nic się nie zmienia.
- Zadania, które masz już na liście, zachowują swoją nagrodę. Większe złoto przyjdzie z następnymi.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.133', 'More gold in chests at higher levels.

- The gold in chests now grows as fast as what you earn on explorations. Before, the higher your level, the less they were worth: at level 200 a boss of the Beast''s Lair gave as much gold as 10 minutes of exploring.
- It covers the bosses of the Beast''s Lair and the Nemesis, the Expedition Gate, the Guild Trials, the Fame Chest, the World Bosses, the rewards for playing day after day, the gold for the narrator''s quests and the chest of the month.
- The Beast Chest holds gold now too: the more bosses you beat in a week, the more of it.
- Nobody gets less than before. You will see the greatest difference from about level 100, and hardly any on the first levels.
- Quests already on your list keep their reward. The bigger gold comes with the next ones.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.133');
