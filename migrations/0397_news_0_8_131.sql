-- „Co nowego?” of 0.8.131 comes out with the version: an ordinary entry on the Targowisko's prices
-- (a player's report) and the bandit with larger letters. Not where nothing has been published yet,
-- and not twice.
INSERT INTO news (draft, title, body, published_at, title_en, body_en)
SELECT '0.8.131', 'Wersja 0.8.131', 'Poprawki na Targowisku i w Salonie Gier.

- Kafelek towaru na Targowisku pokazuje teraz tę samą cenę za sztukę, którą widzisz po jego otwarciu. Wcześniej, gdy za całą ofertę płaciło się mniej niż za pojedyncze sztuki, na kafelku stała niższa cena niż w oknie. Dzięki za zgłoszenie.
- Jeśli całość wychodzi taniej, kafelek mówi o tym osobno, na przykład „całość po 6000”. W oknie oferty zobaczysz, ile kosztują wszystkie sztuki razem i po ile wychodzi jedna.
- „Najtańsze” układa oferty według ceny jednej sztuki.
- Gdy masz w telefonie ustawione większe litery, mnożniki na Jednorękim bandycie nie nachodzą już na siebie.', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'Version 0.8.131', 'Fixes at the Marketplace and in the Games Parlour.

- A tile at the Marketplace now shows the same price per piece that you see once you open it. Before, when a whole offer cost less than its pieces bought one by one, the tile showed a lower price than the window. Thanks for the report.
- If the whole offer comes cheaper, the tile says so apart, for example “all: 6,000 each”. In the offer''s window you can see what all the pieces cost together and how much that makes for one.
- “Cheapest” sorts the offers by the price of a single piece.
- With larger letters set on your phone, the multipliers on the One-Armed Bandit no longer run into each other.'
WHERE EXISTS (SELECT 1 FROM news) AND NOT EXISTS (SELECT 1 FROM news WHERE draft = '0.8.131');
