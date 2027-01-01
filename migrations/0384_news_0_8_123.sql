-- „Co nowego?” of 0.8.123 comes out with the version: an ordinary entry of the small things, and two
-- bigger changes over it, the Zakład z Czartem and the Opiekun Grodu, in place of the Oblężenia. Without the question the game asks
-- the next day: by then there is only an egg and a vote, so it is asked after the first whole week.
-- Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.123-drobne', 'Wersja 0.8.123', 'Na Arenie rywale tylko z Twojej ligi, wytrzymalsze Postrachy Krainy, Kultywacja na postaci i Awatarach naraz, a do tego kilka ułatwień, w większości z Waszych pomysłów.

- Na Arenie, w Pojedynkach, Drużynach i Kartach, walczysz teraz tylko z graczami ze swojej ligi. Ktoś spoza niej trafi się jedynie wtedy, gdy nie ma w niej trzech osób do walki.
- Od poniedziałku 4 stycznia liga w Pojedynkach i Drużynach to po prostu 50 poziomów klasy: 1–49, 50–99, 100–149 i tak dalej.
- Postrachy Krainy od 76. do 275. poziomu będą miały więcej HP, żeby nie padały już drugiego dnia. Zmiana działa od bossów z 2 stycznia.
- Postać i oba Awatary Systemu mogą teraz medytować w tym samym czasie. Każda medytacja ma swój czas i swój raport, a wszystkie rozwijają tę samą Kultywację.
- Przy „Wyrusz ponownie”, „Powtórz ostatnią” i „Poluj jeszcze raz” widzisz teraz, jakie będzie zagrożenie.
- Nad postacią i w szczegółach wyprawy widzisz teraz, które potrawy działają podczas tej wyprawy. Na następną wyprawę postać weźmie potrawę, którą jadła ostatnio, a nie tę wybraną dawno temu.
- Strzałki przy przedmiotach w plecaku mówią teraz to samo co karta przedmiotu, czyli domyślnie porównują bez ulepszeń i kamieni.
- Gdy towarzysz ma dla Ciebie prezent, nad Kwaterami świeci złota kropka.
- Komunikat u góry ekranu możesz od razu zamknąć: wystarczy go stuknąć.
- W Autorskim Wglądzie stuknij obrazek, a otworzy się na cały ekran. Możesz go powiększać i przesuwać palcami.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.123', 'Arena rivals only from your own league, tougher World Bosses, Cultivation for your character and its Avatars at once, and a few handy improvements, most of them your own ideas.

- In the Arena, in Duels, Teams and Cards, you now fight only players from your own league. Someone from outside it comes up only when it has fewer than three people for you to fight.
- From Monday, 4 January, a league in Duels and Teams is simply 50 class levels: 1–49, 50–99, 100–149 and so on.
- The World Bosses from level 76 to 275 will have more HP, so that they no longer fall on the second day. This starts with the bosses of 2 January.
- Your character and both System Avatars can now meditate at the same time. Each meditation has its own time and its own report, and all of them raise the same Cultivation.
- Next to “Set out again”, “Repeat last trip” and “Hunt again” you now see the threat you are heading into.
- Above your character and in an exploration''s details you now see which dishes work on that exploration. For the next one your character takes the dish it ate last, not one chosen long ago.
- The arrows by the items in your bag now say the same as the item''s card: by default they compare without upgrades and gems.
- When a companion has a gift for you, a gold dot lights up over the Quarters.
- You can close a message at the top of the screen at once: just tap it.
- In the Author''s Insight tap a picture to open it over the whole screen. You can enlarge it and move it with your fingers.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.123-drobne');

INSERT INTO news (draft, title, body, published_at, big, name, art, title_en, body_en, name_en)
SELECT '0.8.123-czart', 'Wersja 0.8.123', 'W Kącinie zasiadł Czart i co tydzień chce się z Wami założyć.

- Za każdym razem ma trzy propozycje: łatwą, średnią i trudną. Do niedzieli głosujecie, którą przyjąć, a w poniedziałek cyrograf leży już na stole.
- Do czwartku możesz go podpisać i postawić swoje złoto. Ile postawisz i czy w ogóle, zależy tylko od Ciebie, ale po podpisaniu nie możesz się już wycofać.
- Od piątku do niedzieli robicie razem to, o co się założyliście: na przykład pokonujecie stwory, zbieracie zioła albo wygrywacie na Arenie. Liczy się suma, więc jedna osoba może nadrobić za drugą.
- Jeśli się uda, Czart oddaje Ci złoto i dokłada do niego: połowę za łatwy zakład, drugie tyle za średni, a dwa razy tyle za trudny. Gildia dostaje też Sławę. Jeśli się nie uda, zgarnia wszystko, nawet gdy zabraknie Wam jednego stwora.
- Kto postawi złoto, ale nie kiwnie palcem, po wygranej odzyska tylko swoją stawkę.
- Średni i trudny zakład mają haczyk. Czart pokazuje go dopiero w piątek, gdy nikt nie może się już wycofać.
- Potrzeba co najmniej trzech podpisów. Gdy będzie ich mniej, w piątek złoto do Was wróci.
- Głosować możecie już teraz. Pierwszy cyrograf będzie na stole w poniedziałek 4 stycznia.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 1, 'Zakład z Czartem', 'art/squares/news-bet', 'Version 0.8.123', 'The Devil has taken a seat in your Temple, and every week he wants to make a bet with you.

- Each time he has three offers: an easy one, a medium one and a hard one. You vote until Sunday on which to take, and on Monday the contract is already on the table.
- You can sign it and stake your gold until Thursday. How much, and whether at all, is up to you, but once you sign, you can''t back out.
- From Friday to Sunday you do together what the bet is about: defeat creatures, gather herbs or win in the Arena, for example. The sum is what counts, so one can make up for another.
- If you make it, the Devil gives your gold back and adds to it: half as much for an easy bet, as much again for a medium one, and twice as much for a hard one. The guild gets Fame too. If you don''t, he takes everything, even if you were one creature short.
- Whoever stakes gold but doesn''t lift a finger gets only their stake back after a win.
- The medium and the hard bets have a catch. The Devil shows it only on Friday, when nobody can back out any more.
- It takes at least three signatures. With fewer, your gold comes back to you on Friday.
- You can vote right now. The first contract will be on the table on Monday, 4 January.', 'Bet with the Devil'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.123-czart');

INSERT INTO news (draft, title, body, published_at, big, name, art, title_en, body_en, name_en)
SELECT '0.8.123', 'Wersja 0.8.123', 'Oblężenia znikają z gry, a w zamian każda gildia dostaje jajko. Siedzi w nim jeden z czternastu Opiekunów Grodu. Który? Okaże się, gdy się wykluje. Gniazdo czeka na planszy grodu.

- Trwające Oblężenia zakończyły się przed czasem. Nagrody za nie są już rozdane, a wynik przeczytasz w Kronice gildii. Osiągnięcia i tytuły z Oblężeń zostają z Wami.
- Za przerwane walki każdy dostaje kod podarunkowy JAJKO: 30 Punktów Systemu i 20 000 złota. Wpisz go w Ustawieniach, w „Kod podarunkowy”. Działa raz na konto, do 10 stycznia włącznie.
- Jajko potrzebuje ciepła. Dokładajcie drewna do ogniska i dbajcie o gniazdo, a pęknie mniej więcej po trzech dniach. Bez tego poczekacie nawet tydzień.
- Opiekuna trzeba karmić, myć, leczyć i zabawiać. Każda pomoc kosztuje Cię trochę zapasów. Pomagać możesz co 4 godziny. Niewykorzystane pomoce się odkładają, najwyżej pięć.
- Od tego, czym go karmicie, zależy, czy będzie silny, wytrzymały czy mądry. Każdy Opiekun ma też swój przysmak, który musicie odkryć sami.
- Zadbany Opiekun daje całej gildii więcej złota i XP z wypraw, a do tego skraca pracę w Profesjach. Młody daje po 4% więcej złota i XP, a pradawny aż po 16%. Kto pomógł mu w ciągu ostatniej doby, ma całą premię, a pozostali połowę.
- W oknie „Rozwój” trenujecie jego umiejętności i składacie się na rynsztunek. Trening i większa wpłata też liczą się jak pomoc.
- Od poniedziałku do soboty o 21:00 Opiekun staje na Nocnej straży i odpiera fale stworów. Każdą straż możecie obejrzeć. Im więcej fal odeprze, tym lepsze łupy czekają na tych, którzy mu pomogli.
- W niedzielę o 20:00 walczy z Opiekunem innej gildii. Od czwartku możecie go wzmocnić, wygrywając pojedynki z członkami tamtej gildii.
- Gdy będzie głodny przez całą dobę, wpadnie w szał. Zabierze wtedy członkom gildii 5% złota i zasobów, a tym, którzy mu pomagali, o połowę mniej. Może to zrobić najwyżej raz w tygodniu, a gra zawsze Was przed tym ostrzeże. Po tygodniu głodu odejdzie i zostawi nowe jajko.
- Opiekun dorasta około ośmiu tygodni. Potem lider albo zastępca zdecyduje, czy zostaje i dalej go trenujecie, czy odchodzi. Jeśli odejdzie, zostawi Wam na zawsze swój Dar, czyli małą premię dla całej gildii, a w gnieździe pojawi się następne jajko.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 1, 'Opiekun Grodu', 'art/squares/news-keeper', 'Version 0.8.123', 'Sieges are leaving the game, and every guild gets an egg instead. Inside is one of the fourteen Guild Keepers. Which one? You will find out when it hatches. The nest is waiting on your fort''s board.

- The Sieges under way ended early. Their rewards have already been given out, and you can read the result in your guild''s Chronicle. Your achievements and titles from the Sieges stay with you.
- For the fights cut short there is a gift code for everyone, JAJKO: 30 System Points and 20,000 gold. Enter it in the Settings, under “Gift code”. It works once per account, until the end of 10 January.
- The egg needs warmth. Add wood to the fire and look after the nest, and it will hatch in about three days. Without that you may wait up to a week.
- The Keeper needs feeding, washing, healing and someone to play with. Every visit takes some of your supplies. You can visit it every 4 hours, and the visits you don''t use add up, to five at most.
- What you feed it decides whether it grows up strong, tough or wise. Every Keeper also has a favourite treat, which you have to discover yourselves.
- A well-kept Keeper gives the whole guild more gold and XP from explorations, and it shortens work in the Professions too. A young one gives 4% more gold and XP, an ancient one 16%. Whoever helped it in the last 24 hours has the whole bonus, everyone else half of it.
- In the “Growth” window you train its skills and pay for its gear together. Training and a larger contribution count as helping too.
- From Monday to Saturday at 21:00 the Keeper stands on the Night Watch and drives back waves of creatures. You can watch every one of these nights. The more waves it drives back, the better the loot for those who helped it.
- On Sunday at 20:00 it fights another guild''s Keeper. From Thursday on you can make it stronger by winning duels with members of that guild.
- If it stays hungry for a whole day, it goes on a rampage. It then takes 5% of the guild members'' gold and resources, and half as much from those who have been helping it. It can do so once a week at most, and the game always warns you first. After a week of hunger it leaves, and a new egg stays behind.
- The Keeper takes about eight weeks to grow up. Then the leader or a deputy decides whether it stays, so you can go on training it, or leaves. If it leaves, it gives you its Gift for good, a small bonus for the whole guild, and the next egg appears in the nest.', 'Guild Keeper'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.123');
