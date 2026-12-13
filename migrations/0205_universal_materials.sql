-- Universal materials (#295, the author, 12.12.2026: „Powinny być
-- uniwersalne, bo nie mają osobnych zastosowań. Zróbmy po prostu materiał
-- pospolity, rzadki, unikalny itd.”): one material, `material`, at each
-- rarity instead of one material for each creature. What was saved under a
-- creature's own material ("wolf-pelt:rare") moves to the universal
-- material of its rarity ("material:rare"), the pieces of the same rarity
-- summed (the plan given to the author: „10 rzadkich futer i 5 rzadkich
-- piór da 15 rzadkich materiałów”). What the old version writes in the
-- seconds before the new Worker takes over is summed the same way at the
-- character's first look (canonicalMaterials in src/server/characters.js)
-- and in the tables of goods by the cron (sweepLegacyMaterials in
-- src/server/legacy-materials.js); stored reports and trades are read so
-- (keptRun in src/server/hunts.js, offerOf in src/server/trades.js).
-- Each character whose row changes moves its version on, so a save from a
-- request that read it before cannot write the old stacks back.

-- The creatures' own materials of before #295, for the Encyklopedia below.
CREATE TABLE material_ids_295 (id TEXT PRIMARY KEY);
INSERT INTO material_ids_295 (id) VALUES ('wolf-pelt'), ('fox-pelt'), ('badger-claws'), ('viper-scales'), ('boar-tusk'), ('crow-feather'), ('owl-feather'), ('lynx-fur'), ('spider-silk'), ('tarantula-hair'), ('spider-moults'), ('bird-eater-fang'), ('alpha-fang'), ('bear-hide'), ('wisp-flame'), ('likho-eye'), ('stag-antler'), ('marten-fur'), ('hornet-sting'), ('hailstone'), ('tusker-tusks'), ('stone-heart'), ('bat-wing'), ('eagle-owl-feather'), ('she-wolf-fur'), ('basilisk-scale'), ('heron-feather'), ('otter-fur'), ('mosquito-proboscis'), ('reed-bundle'), ('beaver-teeth'), ('mosquito-wings'), ('eel-skin'), ('eagle-feather'), ('cormorant-feather'), ('catfish-whisker'), ('toad-venom'), ('crocodile-hide'), ('willow-bark'), ('wraith-veil'), ('mist-drop'), ('drowned-tear'), ('old-bone'), ('drowner-weeds'), ('sludge-lump'), ('goblin-trinket'), ('vodnik-pearl'), ('crane-feather'), ('elk-antler'), ('leech-slime'), ('harrier-feather'), ('crayfish-shell'), ('sundew-dew'), ('peat-heart'), ('wisp-spark'), ('salamander-skin'), ('peat-spade'), ('worm-jaw'), ('kikimora-yarn'), ('bog-heart');
INSERT INTO material_ids_295 (id) VALUES ('squirrel-tail'), ('grass-snake-slough'), ('raccoon-dog-fur'), ('antlion-jaws'), ('capercaillie-feather'), ('weasel-fur'), ('stag-beetle-horn'), ('snake-hawk-talon'), ('wildcat-fur'), ('black-stork-feather'), ('living-moss'), ('imp-dust'), ('cross-spider-silk'), ('mouflon-horn'), ('falcon-feather'), ('werewolf-fur'), ('shepherd-crook'), ('aurochs-horn'), ('aesculapian-skin'), ('strzyga-fang'), ('phantasm-shard'), ('black-grouse-feather'), ('diving-beetle-shell'), ('little-owl-feather'), ('zmij-scale'), ('fume-ember'), ('mine-lantern'), ('rat-tail'), ('turtle-shell'), ('mink-fur'), ('dragonfly-wing'), ('pike-teeth'), ('silver-bubble'), ('tern-feather'), ('bog-oak'), ('veles-scale'), ('bone-amulet'), ('bog-lantern-eye'), ('tick-shell'), ('night-heron-plume'), ('bies-horn'), ('black-fleece'), ('klobuk-feather'), ('mamuna-braid'), ('cyrograf'), ('glassy-sand'), ('everheather'), ('nightjar-feather'), ('amber-lump'), ('bored-bark'), ('moth-dust'), ('husk-dust'), ('whirl-pebble'), ('bronze-ring'), ('birch-tar'), ('glowing-ember'), ('latawiec-membrane'), ('charred-splinter'), ('ruin-ash'), ('everspark');
INSERT INTO material_ids_295 (id) VALUES ('noon-sickle'), ('rarog-feather'), ('black-needle'), ('copper-scale'), ('glass-tooth'), ('millipede-segment'), ('fern-curl'), ('mantis-blade'), ('dog-skull'), ('coachman-whip'), ('rainbow-eye'), ('tangled-root'), ('congealed-murk'), ('black-rope'), ('gnawed-bone'), ('rotten-pelt'), ('broken-leash'), ('whistling-feather'), ('hunting-horn'), ('grey-beard'), ('bony-finger'), ('murmuring-cone'), ('glowing-rot'), ('spore-pouch'), ('earwig-pincers'), ('rusty-spur'), ('chochol-straw'), ('cold-candle'), ('deadman-shroud'), ('beetle-antenna'), ('bell-clapper'), ('abomination-tooth'), ('matted-tangle'), ('bebok-sack'), ('plague-kerchief'), ('moon-bite'), ('marmot-fat'), ('roller-feather'), ('echo-pebble'), ('chamois-horn'), ('wallcreeper-wing'), ('swift-nest'), ('stone-comb'), ('cicada-wing'), ('hoopoe-crest'), ('wolverine-fur'), ('vulture-ruff'), ('shrike-thorn'), ('stone-blade-shard'), ('dormouse-fur'), ('bee-eater-feather'), ('stolem-boulder'), ('griffin-feather'), ('tarpan-mane'), ('jay-acorn'), ('woodpecker-beak'), ('ant-acid'), ('changeling-rattle'), ('nightshade-berry'), ('slug-slime');
INSERT INTO material_ids_295 (id) VALUES ('leech-root'), ('kingfisher-feather'), ('cauldron-ladle'), ('broom-twig'), ('witch-pouch'), ('armor-plate'), ('gilded-frame'), ('black-page'), ('twardowski-quill'), ('cuckoo-egg'), ('burning-spoke'), ('pine-nut'), ('fortune-bone'), ('pestle'), ('hare-foot'), ('flying-ointment'), ('red-ribbon'), ('magpie-trinket'), ('piper-whistle'), ('offering-loaf'), ('wax-lump'), ('thread-of-fate'), ('hut-claw'), ('black-down'), ('skull-flame'), ('iron-tooth'), ('scythe-tip'), ('canoe-splinter'), ('strider-leg'), ('nameless-shroud'), ('bridge-coin'), ('harvestman-limb'), ('death-candle-wax'), ('mole-cricket-claw'), ('forefather-staff'), ('mole-pelt'), ('coffin-nail'), ('two-headed-fang'), ('snuffing-cap'), ('bone-key'), ('time-sand'), ('shadow-shred'), ('indrik-horn'), ('nyja-seal'), ('rhino-horn'), ('nav-honey'), ('ghost-horseshoe'), ('cockroach-shell'), ('golden-scale'), ('cursed-coin'), ('pill-bug-plate'), ('snake-maiden-comb'), ('dead-water-vial'), ('stick-twig'), ('simargl-feather'), ('blood-knot'), ('smith-hammer'), ('shackle-link'), ('steward-goblet'), ('turon-clapper');
INSERT INTO material_ids_295 (id) VALUES ('veles-staff'), ('mammoth-tusk'), ('pseudoscorpion-venom'), ('silence-stone'), ('sledge-runner'), ('snow-flea-spring'), ('oblivion-flower'), ('eternal-ice'), ('mayfly-wing'), ('longing-tear'), ('dread-mask'), ('tail-knot'), ('black-wick'), ('ice-eggshell'), ('bayun-whisker'), ('ice-diadem'), ('marzanna-braid'), ('koschei-needle'), ('horseshoe-crab-shell'), ('starfish-arm'), ('ray-fin'), ('shark-tooth'), ('pufferfish-spine'), ('swordfish-bill'), ('sea-cucumber-skin'), ('anglerfish-lure'), ('lions-mane-threads'), ('walrus-tusk'), ('haemorrhage-clot'), ('charm-thread'), ('acorn-shell'), ('weevil-snout'), ('gall-ink'), ('ninth-wave-foam'), ('octopus-sucker'), ('processionary-hairs'), ('tarsier-fur'), ('scorpionfly-tail'), ('fungus-sap'), ('shrew-tooth'), ('snakefly-wing'), ('honeycomb'), ('waxworm-cocoon'), ('mead'), ('jewel-elytron'), ('gecko-foot'), ('sunray-amber'), ('capricorn-antenna'), ('olm-skin'), ('glowing-mycelium'), ('pangolin-scale'), ('heartwood-resin'), ('sloth-moss'), ('aphid-honeydew'), ('signpost-board'), ('ice-spike'), ('carpet-tassel'), ('thunderstone'), ('cricket-wing'), ('chameleon-scale');
INSERT INTO material_ids_295 (id) VALUES ('world-tree-leaf'), ('nightcap'), ('glowworm-light'), ('halo-ring'), ('shield-bug-plate'), ('ladybird-elytron'), ('comet-shard'), ('lightning-spark'), ('golden-mask-shard'), ('polkan-pennant'), ('weight-of-truth'), ('horn-mouthpiece'), ('maiden-pearl'), ('living-water-drop'), ('soulwing-wing'), ('ferryman-lantern'), ('golden-fish-scale'), ('stardust'), ('twins-spearhead'), ('lada-petal'), ('blossom-scale'), ('dazhbog-ray'), ('ring-of-suns'), ('pupil-of-day'), ('blossoming-bowstring'), ('golden-mane-flame'), ('jarovit-shield-rim'), ('stribog-breath'), ('captured-sunbeam'), ('prism-shard'), ('coloured-glass'), ('illusory-shimmer'), ('sun-wheel-spoke'), ('dawn-key'), ('aurora-strand'), ('sphere-hoop'), ('sharp-star'), ('silver-arrow'), ('golden-roof-tile'), ('radegast-axe-blade'), ('looking-glass-shard'), ('rainbow-scale'), ('omen-horn'), ('mace-spike'), ('spectre-glory'), ('star-map'), ('retainer-scale'), ('rain-flower'), ('storm-drumhead'), ('giant-armband'), ('sacred-oak-leaf'), ('burning-wreath'), ('bronze-rivet'), ('samosek-crossguard'), ('living-gold-nugget'), ('banner-scrap'), ('seven-sword-belt'), ('vila-hair'), ('svyatogor-link'), ('triglav-blindfold');

-- The characters' materials.
UPDATE characters SET materials = (
  SELECT json_group_object(k, n) FROM (
    SELECT CASE WHEN (key NOT LIKE 'material:%' AND key NOT LIKE 'any:%' AND instr(key, ':') > 0 AND substr(key, instr(key, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine')) THEN 'material:' || substr(key, instr(key, ':') + 1) ELSE key END AS k, SUM(value) AS n
    FROM json_each(characters.materials) GROUP BY k
  )
), version = version + 1
WHERE EXISTS (SELECT 1 FROM json_each(characters.materials) WHERE (key NOT LIKE 'material:%' AND key NOT LIKE 'any:%' AND instr(key, ':') > 0 AND substr(key, instr(key, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine')));

-- Their pieces got in a trade or from the Skrzynia Konta, by
-- "material:<stack>" (src/engine/encyclopedia.js, ownDiscoveries).
UPDATE characters SET foreign_stacks = (
  SELECT json_group_object(k, n) FROM (
    SELECT CASE WHEN (key LIKE 'material:%' AND key NOT LIKE 'material:material:%' AND instr(substr(key, 10), ':') > 0 AND substr(substr(key, 10), instr(substr(key, 10), ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine')) THEN 'material:material:' || substr(substr(key, 10), instr(substr(key, 10), ':') + 1) ELSE key END AS k, SUM(value) AS n
    FROM json_each(characters.foreign_stacks) GROUP BY k
  )
), version = version + 1
WHERE EXISTS (SELECT 1 FROM json_each(characters.foreign_stacks) WHERE (key LIKE 'material:%' AND key NOT LIKE 'material:material:%' AND instr(substr(key, 10), ':') > 0 AND substr(substr(key, 10), instr(substr(key, 10), ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine')));

-- The Encyklopedia's record: each rarity of material ever held counts as
-- the universal material of that rarity found (its 7 entries since #295).
-- The old keys stay, as the author has yet to choose what becomes of the
-- trophies (question 1758): only the new ones count from now.
UPDATE characters SET discovered = json_patch(discovered, (
  SELECT json_group_object(k, 1) FROM (
    SELECT DISTINCT 'material:material:' || substr(substr(key, 10), instr(substr(key, 10), ':') + 1) AS k
    FROM json_each(characters.discovered) WHERE (key LIKE 'material:%' AND key NOT LIKE 'material:material:%' AND instr(substr(key, 10), ':') > 0 AND substr(substr(key, 10), instr(substr(key, 10), ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine')) AND substr(key, 10, instr(substr(key, 10), ':') - 1) IN (SELECT id FROM material_ids_295)
  )
))
WHERE EXISTS (SELECT 1 FROM json_each(characters.discovered) WHERE (key LIKE 'material:%' AND key NOT LIKE 'material:material:%' AND instr(substr(key, 10), ':') > 0 AND substr(substr(key, 10), instr(substr(key, 10), ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine')) AND substr(key, 10, instr(substr(key, 10), ':') - 1) IN (SELECT id FROM material_ids_295));

-- The Encyklopedia's chests of materials were at 10, 25, … 290 materials
-- of different creatures found; since #295 they are at 3, 5 and 7
-- rarities (data/encyclopedia.json). A chest of the old count the
-- character reached and has not opened is opened for it here, with its
-- gold, Punkty Czasu and Punkty Systemu, as its tap would have done
-- (src/server/encyclopedia.js), so that nothing earned is lost.
CREATE TABLE material_chests_295 (count INTEGER PRIMARY KEY, id TEXT NOT NULL, gold INTEGER NOT NULL, time_points INTEGER NOT NULL, system_points INTEGER NOT NULL);
INSERT INTO material_chests_295 (count, id, gold, time_points, system_points) VALUES
  (10, 'materials:10', 50, 5, 2),
  (25, 'materials:25', 150, 10, 4),
  (50, 'materials:50', 400, 20, 8),
  (88, 'materials:88', 1000, 40, 16),
  (125, 'materials:125', 2500, 50, 32),
  (175, 'materials:175', 6250, 60, 64),
  (225, 'materials:225', 15625, 70, 100),
  (260, 'materials:260', 39063, 80, 100),
  (290, 'materials:290', 97658, 90, 100);

-- How many creatures' materials each character had found.
CREATE TABLE material_species_295 AS
SELECT characters.id AS character_id, COUNT(DISTINCT substr(key, 10, instr(substr(key, 10), ':') - 1)) AS species
FROM characters, json_each(characters.discovered)
WHERE (key LIKE 'material:%' AND key NOT LIKE 'material:material:%' AND instr(substr(key, 10), ':') > 0 AND substr(substr(key, 10), instr(substr(key, 10), ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine')) AND substr(key, 10, instr(substr(key, 10), ':') - 1) IN (SELECT id FROM material_ids_295)
GROUP BY characters.id;

-- The chests due: reached and not opened.
CREATE TABLE material_due_295 AS
SELECT s.character_id, m.id, m.gold, m.time_points, m.system_points
FROM material_species_295 s JOIN material_chests_295 m ON m.count <= s.species
JOIN characters ON characters.id = s.character_id
WHERE NOT EXISTS (SELECT 1 FROM json_each(characters.encyclopedia) WHERE value = m.id);

UPDATE characters SET
  gold = gold + (SELECT SUM(gold) FROM material_due_295 WHERE character_id = characters.id),
  time_points = time_points + (SELECT SUM(time_points) FROM material_due_295 WHERE character_id = characters.id),
  system_points = system_points + (SELECT SUM(system_points) FROM material_due_295 WHERE character_id = characters.id),
  encyclopedia = (
    SELECT json_group_array(value) FROM (
      SELECT value FROM json_each(characters.encyclopedia)
      UNION ALL SELECT id FROM material_due_295 WHERE character_id = characters.id
    )
  ),
  version = version + 1
WHERE id IN (SELECT character_id FROM material_due_295);

DROP TABLE material_due_295;
DROP TABLE material_species_295;
DROP TABLE material_chests_295;
DROP TABLE material_ids_295;

-- The goods kept by kind and key: the Targowisko's offers, its parcels and
-- its log, the guilds' requests.
UPDATE market_offers SET good = 'material:' || substr(good, instr(good, ':') + 1) WHERE kind = 'material' AND (good NOT LIKE 'material:%' AND good NOT LIKE 'any:%' AND instr(good, ':') > 0 AND substr(good, instr(good, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'));
UPDATE market_parcels SET good = 'material:' || substr(good, instr(good, ':') + 1) WHERE kind = 'material' AND (good NOT LIKE 'material:%' AND good NOT LIKE 'any:%' AND instr(good, ':') > 0 AND substr(good, instr(good, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'));
UPDATE market_log SET good = 'material:' || substr(good, instr(good, ':') + 1) WHERE kind = 'material' AND (good NOT LIKE 'material:%' AND good NOT LIKE 'any:%' AND instr(good, ':') > 0 AND substr(good, instr(good, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'));
UPDATE guild_requests SET good = 'material:' || substr(good, instr(good, ':') + 1) WHERE kind = 'material' AND (good NOT LIKE 'material:%' AND good NOT LIKE 'any:%' AND instr(good, ':') > 0 AND substr(good, instr(good, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'));

-- The Skrzynia Konta keeps one row of each good for a character: the old
-- ones of a rarity are summed into the universal material's, added to the
-- one already there.
INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded)
SELECT user_id, character_id, 'material', 'material:' || substr(good, instr(good, ':') + 1) AS universal, SUM(count), SUM(traded)
FROM chest_goods WHERE kind = 'material' AND (good NOT LIKE 'material:%' AND good NOT LIKE 'any:%' AND instr(good, ':') > 0 AND substr(good, instr(good, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'))
GROUP BY user_id, character_id, universal
ON CONFLICT (user_id, character_id, kind, good) DO UPDATE SET count = count + excluded.count, traded = traded + excluded.traded;
DELETE FROM chest_goods WHERE kind = 'material' AND (good NOT LIKE 'material:%' AND good NOT LIKE 'any:%' AND instr(good, ':') > 0 AND substr(good, instr(good, ':') + 1) IN ('common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'));
