-- „Co nowego?” of 0.8.120 comes out with the version (the author, 1.01.2027: „wydaj rangi i
-- kartę członka, jak testy przejdą, wraz z pełnym wpisem do "Co nowego?" automatycznie”), an
-- ordinary entry, as 0375 did for 0.8.119: the draft's words, not where nothing has been
-- published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.120', 'Wersja 0.8.120', 'Tym razem coś dla gildii: własne rangi i karta każdego członka.

- Lider może stworzyć do sześciu własnych rang, na przykład Skarbnika, Taktyka albo Weterana. Każdej nadaje nazwę i pieczęć, a potem zaznacza, co wolno osobom z tą rangą: przyjmować nowych członków, pisać ogłoszenia, pilnować porządku na Forum, wyznaczać zbiórki, brać ze Skrzyni Gildii i tak dalej.
- Tak samo może zmienić, co wolno Zastępcom, Członkom i Nowicjuszom. Dopóki tego nie zrobi, każdy może to samo co dotąd.
- Rangi znajdziesz w Sali Narad, w części „Członkowie”. Lider nadaje je na karcie członka, a potem widać je przy imieniu na czacie gildii i na Forum.
- Zamiast listy członków zobaczysz portrety całej gildii. Pieczęć to ranga, zielona kropka mówi, że ktoś właśnie gra, a napis „7 dni”, jak długo kogoś nie było.
- Stuknij portret, a otworzy się karta tej osoby. Zobaczysz, co zrobiła dla gildii w tym tygodniu i od początku: ataki w Leżu Bestii i w Podboju, Próby, wyprawy za Bramę, rozkazy w Oblężeniach, wpłaty na Laboratorium, pomoc innym i to, co włożyła do Skrzyni Gildii albo z niej wzięła.
- Stuknij kafelek na karcie, a zobaczysz szczegóły i dzień, od którego gra to liczy. Części z tych rzeczy wcześniej nie zapisywała.
- Karty widzi cała gildia, ale nikt spoza niej.
- Filtr nazw wyłapuje teraz więcej wulgaryzmów, także zdrobniałych i zapisanych innymi literami. Kto ma taką nazwę, przy wejściu do gry wybierze nową, za darmo.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.120', 'This time something for the guilds: ranks of their own and a card for every member.

- A Leader can create up to six ranks, such as a Treasurer, a Tactician or a Veteran. Each one gets a name and a seal, and then the Leader ticks what people with that rank may do: take in new members, write announcements, keep order on the Forum, call rallies, take from the Guild Chest and so on.
- In the same way the Leader can change what Deputies, Members and Novices may do. Until then everyone can do the same as before.
- You will find the ranks in the Council Hall, under “Members”. The Leader gives them on a member’s card, and they then show next to the name in the guild chat and on the Forum.
- Instead of a list of members you will see portraits of the whole guild. A seal stands for a rank, a green dot means that somebody is playing right now, and “7 days” tells how long somebody has been away.
- Tap a portrait to open that person’s card. You will see what they have done for the guild this week and since the start: attacks in the Beast’s Lair and the Conquest, Trials, trips beyond the Gate, orders in the Sieges, donations to the Laboratory, help given to others, and what they put in the Guild Chest or took out of it.
- Tap a square on the card for the details and the day from which the game has been counting. Some of these things were not written down before.
- The whole guild can see the cards, but nobody outside it.
- The filter of names now catches more vulgar words, also their diminutives and those written with other letters. Anyone with such a name will choose a new one on entering the game, free of charge.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.120');
