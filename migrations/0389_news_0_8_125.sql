-- „Co nowego?” of 0.8.125 comes out with the version: the iPhone's bottom menu back in its place, and
-- small things players asked for. Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.125', 'Wersja 0.8.125', 'Kilka poprawek po Waszych uwagach.

- Na iPhonie dolne menu, kółko czatu i zakładki przy krawędziach trzymają się swoich miejsc. Safari potrafiło je zostawić w środku ekranu, na przykład po pisaniu na czacie, a teraz gra sama to wykrywa i poprawia.
- Opiekunowi Grodu pomoże każda Twoja postać, nawet gdy niczego mu nie brakuje. Wystarczy, że ta postać nie pomagała mu w ciągu ostatniej doby.
- Opiekuna Grodu możesz dodać do skrótów na górnym pasku.
- Praca wybrana na karcie profesji trafia od razu do Awatara, jeśli ma jeszcze miejsce w kolejce. Postać dostanie ją dopiero wtedy, gdy kolejki Awatarów są pełne.
- Gwiazdka działa też przy Skrzyni Konta. „Włóż wszystko” zostawia ulubione przedmioty w plecaku, a „Wyjmij wszystko” zostawia w Skrzyni te, które oznaczysz gwiazdką na ich karcie.
- Od poniedziałku w Pojedynkach i Drużynach nagradzamy więcej miejsc. W Lidze I Pojedynków 15 Punktów Systemu zgarniesz za miejsca od 4. do 20., 10 za miejsca od 21. do 50., a 6 za miejsca od 51. do 100. Za miejsca od 4. do 6. jest też przedmiot, co najmniej unikatowy. Podium zostaje bez zmian.
- Jeśli masz w telefonie powiększone litery, napisy w gildii i w Obozie nie wychodzą już z ramek.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.125', 'A few fixes after your comments.

- On the iPhone the bottom menu, the chat button and the tabs at the edges keep to their places. Safari could leave them in the middle of the screen, for example after you wrote in the chat, and now the game notices that and puts it right.
- Each of your characters can help the Guild Keeper now, even when it has everything it needs. It is enough that this character has not helped it in the last day.
- You can add the Guild Keeper to the shortcuts in the top bar.
- Work you choose on a profession''s card goes straight to an Avatar that still has room in its queue. Your character gets it only when your Avatars'' queues are full.
- The star works with the Account Chest too. “Put in all” leaves your favourite items in the bag, and “Take out all” leaves in the Chest those you mark with a star on their card.
- From Monday more places bring rewards in the Duels and the Teams. In League I of the Duels you get 15 System Points for places 4 to 20, 10 for places 21 to 50 and 6 for places 51 to 100. Places 4 to 6 also bring an item, at least unique. The podium stays as it is.
- If your phone has larger letters set, the words in the guild and in the Camp no longer leave their frames.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.125');
