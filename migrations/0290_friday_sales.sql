-- The Fridays of the Sklep Systemu (src/server/friday-sale.js; the author,
-- 22.12.2026: „w piątki robić rabaty ogólne na rzeczy w sklepie systemu,
-- które najrzadziej schodzą - 5 takich itemów, każdy z innej kategorii”):
-- the goods of each Friday, by its Polish day ("2026-12-25"), picked once
-- before it, so they are the same for everybody all day long. `goods`: their
-- ids (data/cosmetics.json) in a JSON list; `percent`: by how much they are
-- cheaper.
CREATE TABLE friday_sales (
  day TEXT PRIMARY KEY,
  goods TEXT NOT NULL,
  percent INTEGER NOT NULL,
  picked_at INTEGER NOT NULL
);
