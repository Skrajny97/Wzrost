-- A diamond in a moderator's (poz. 265) boots, by the author's word
-- (4.12.2026, „…oprawić Diament w ramach zadośćuczynienia”): the night's
-- setting of a diamond in them lost track of them when they left the bag
-- during the work, and the diamond came back to the bag (0.6.39,
-- DECISIONS.md, „Oprawianie: przedmiot zostaje przy postaci do końca
-- pracy”). That diamond stays where it is. The repository is public, so the
-- boots are found by their numbers alone: Borsucze Buty Lajkonika Trumny
-- +10, divine, of level 248, armour 1127 (1803 at +10), six affixes of 251
-- (402 at +10), no gem. Only when one such item is there, in a bag or in
-- the Skrzynia Konta, it gets the diamond, and the character keeping it a
-- new version. With none or more nothing changes, and a second run neither.

UPDATE characters SET version = version + 1
WHERE id IN (SELECT items.character_id FROM items WHERE json_extract(items.data, '$.base') = 'lajkonik-boots'
    AND json_extract(items.data, '$.level') = 248
    AND json_extract(items.data, '$.rarity') = 'divine'
    AND json_extract(items.data, '$.upgrade') = 10
    AND COALESCE(json_extract(items.data, '$.stars'), 0) = 0
    AND json_extract(items.data, '$.armor') = 1127
    AND json_extract(items.data, '$.gem') IS NULL
    AND json_extract(items.data, '$.pendingGem') IS NULL
    AND json_array_length(items.data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(items.data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(items.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(items.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin')
  AND (SELECT COUNT(*) FROM items AS i WHERE json_extract(i.data, '$.base') = 'lajkonik-boots'
    AND json_extract(i.data, '$.level') = 248
    AND json_extract(i.data, '$.rarity') = 'divine'
    AND json_extract(i.data, '$.upgrade') = 10
    AND COALESCE(json_extract(i.data, '$.stars'), 0) = 0
    AND json_extract(i.data, '$.armor') = 1127
    AND json_extract(i.data, '$.gem') IS NULL
    AND json_extract(i.data, '$.pendingGem') IS NULL
    AND json_array_length(i.data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin')
  + (SELECT COUNT(*) FROM chest_items AS c WHERE json_extract(c.data, '$.base') = 'lajkonik-boots'
    AND json_extract(c.data, '$.level') = 248
    AND json_extract(c.data, '$.rarity') = 'divine'
    AND json_extract(c.data, '$.upgrade') = 10
    AND COALESCE(json_extract(c.data, '$.stars'), 0) = 0
    AND json_extract(c.data, '$.armor') = 1127
    AND json_extract(c.data, '$.gem') IS NULL
    AND json_extract(c.data, '$.pendingGem') IS NULL
    AND json_array_length(c.data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin') = 1;

UPDATE items SET data = json_set(data, '$.gem', 'diamond')
WHERE json_extract(data, '$.base') = 'lajkonik-boots'
    AND json_extract(data, '$.level') = 248
    AND json_extract(data, '$.rarity') = 'divine'
    AND json_extract(data, '$.upgrade') = 10
    AND COALESCE(json_extract(data, '$.stars'), 0) = 0
    AND json_extract(data, '$.armor') = 1127
    AND json_extract(data, '$.gem') IS NULL
    AND json_extract(data, '$.pendingGem') IS NULL
    AND json_array_length(data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin'
  AND (SELECT COUNT(*) FROM items AS i WHERE json_extract(i.data, '$.base') = 'lajkonik-boots'
    AND json_extract(i.data, '$.level') = 248
    AND json_extract(i.data, '$.rarity') = 'divine'
    AND json_extract(i.data, '$.upgrade') = 10
    AND COALESCE(json_extract(i.data, '$.stars'), 0) = 0
    AND json_extract(i.data, '$.armor') = 1127
    AND json_extract(i.data, '$.gem') IS NULL
    AND json_extract(i.data, '$.pendingGem') IS NULL
    AND json_array_length(i.data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin')
  + (SELECT COUNT(*) FROM chest_items AS c WHERE json_extract(c.data, '$.base') = 'lajkonik-boots'
    AND json_extract(c.data, '$.level') = 248
    AND json_extract(c.data, '$.rarity') = 'divine'
    AND json_extract(c.data, '$.upgrade') = 10
    AND COALESCE(json_extract(c.data, '$.stars'), 0) = 0
    AND json_extract(c.data, '$.armor') = 1127
    AND json_extract(c.data, '$.gem') IS NULL
    AND json_extract(c.data, '$.pendingGem') IS NULL
    AND json_array_length(c.data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin') = 1;

UPDATE chest_items SET data = json_set(data, '$.gem', 'diamond')
WHERE json_extract(data, '$.base') = 'lajkonik-boots'
    AND json_extract(data, '$.level') = 248
    AND json_extract(data, '$.rarity') = 'divine'
    AND json_extract(data, '$.upgrade') = 10
    AND COALESCE(json_extract(data, '$.stars'), 0) = 0
    AND json_extract(data, '$.armor') = 1127
    AND json_extract(data, '$.gem') IS NULL
    AND json_extract(data, '$.pendingGem') IS NULL
    AND json_array_length(data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin'
  AND (SELECT COUNT(*) FROM items AS i WHERE json_extract(i.data, '$.base') = 'lajkonik-boots'
    AND json_extract(i.data, '$.level') = 248
    AND json_extract(i.data, '$.rarity') = 'divine'
    AND json_extract(i.data, '$.upgrade') = 10
    AND COALESCE(json_extract(i.data, '$.stars'), 0) = 0
    AND json_extract(i.data, '$.armor') = 1127
    AND json_extract(i.data, '$.gem') IS NULL
    AND json_extract(i.data, '$.pendingGem') IS NULL
    AND json_array_length(i.data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(i.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin')
  + (SELECT COUNT(*) FROM chest_items AS c WHERE json_extract(c.data, '$.base') = 'lajkonik-boots'
    AND json_extract(c.data, '$.level') = 248
    AND json_extract(c.data, '$.rarity') = 'divine'
    AND json_extract(c.data, '$.upgrade') = 10
    AND COALESCE(json_extract(c.data, '$.stars'), 0) = 0
    AND json_extract(c.data, '$.armor') = 1127
    AND json_extract(c.data, '$.gem') IS NULL
    AND json_extract(c.data, '$.pendingGem') IS NULL
    AND json_array_length(c.data, '$.affixes') = 6
    AND (SELECT COUNT(*) FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.value') = 251) = 6
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'prefix' ORDER BY a.key LIMIT 1) = 'badger'
    AND (SELECT json_extract(a.value, '$.monster') FROM json_each(c.data, '$.affixes') AS a WHERE json_extract(a.value, '$.kind') = 'suffix' ORDER BY a.key LIMIT 1) = 'coffin') = 1;
