-- „Co nowego?” of 0.8.121 comes out with the version (the author, 1.01.2027: „możesz wdrożyć to
-- z tym "bez ulepszeń" poprawionym i opisanym”), an ordinary entry, as 0379 did for 0.8.120:
-- not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.121', 'Wersja 0.8.121', 'Porównywanie przedmiotów już nie wprowadza w błąd.

- Pole „Bez ulepszeń” na karcie przedmiotu pokazuje, który z dwóch przedmiotów jest lepszy sam w sobie. Do tej pory pomijało tylko ulepszenie z Kowadła, a oprawiony kamień nadal wliczało. Dlatego nowy, lepszy przedmiot potrafił wyglądać na gorszy od tego, który nosisz.
- Teraz pomija wszystko, co dodano do obu przedmiotów: ulepszenia, gwiazdki, kamienie i zaklęcia żywiołu. Od razu widać, czy nowy warto ulepszać.
- Pole ma też nową nazwę: „Bez ulepszeń i kamieni”. Znajdziesz je w plecaku, na Targowisku, u towarzyszy i w skrzyniach, gdy choć jeden z porównywanych przedmiotów jest ulepszony albo ma kamień.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.121', 'Comparing items no longer misleads you.

- The “Without upgrades” box on an item’s card shows which of two items is better in itself. Until now it left out only the upgrade from the Anvil and still counted the gem set in the item. That is why a new, better item could look worse than the one you wear.
- Now it leaves out everything added to both items: upgrades, stars, gems and elemental enchantments. You can see at once whether the new one is worth upgrading.
- The box has a new name too: “Without upgrades and gems”. You will find it in your bag, on the Marketplace, with your companions and in the chests, whenever at least one of the items compared is upgraded or has a gem.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.121');
