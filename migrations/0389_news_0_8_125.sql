-- „Co nowego?” of 0.8.125 comes out with the version: the iPhone's bottom menu back in its place.
-- Not where nothing has been published yet, and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.125', 'Wersja 0.8.125', 'Na iPhonie dolne menu znowu trzyma się dołu ekranu.

- Po pisaniu na klawiaturze, na przykład na czacie, dolne menu, kółko czatu i zakładki przy krawędziach potrafiły zawisnąć w środku ekranu i zasłaniać grę. Teraz od razu wracają na swoje miejsce.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.125', 'On the iPhone the bottom menu sticks to the bottom of the screen again.

- After you typed something, for example in the chat, the bottom menu, the chat button and the tabs at the edges could end up hanging in the middle of the screen and covering the game. Now they go straight back to their places.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.125');
