-- The defenders' HP bars of Podbój (CONQUEST_BARS; src/server/conquest-defenders.js,
-- src/engine/conquest.js; DECISIONS.md, "Podbój: paski HP obrońców"): the
-- three defenders of a held territory are struck as its guardian was, each
-- guild its own bars, in place of the duels with their echoes. Where the
-- switch is off, both stay empty.
--
-- A guild's own bar of one defender in a tenure: made for all three with the
-- guild's first attack, the HP of the defender's card. What the guild knocks
-- off stays off for its next attackers; it never grows, and a new tenure
-- starts without any.
CREATE TABLE conquest_defender_bars (
  territory_id INTEGER NOT NULL,
  tenure INTEGER NOT NULL,
  guild_id INTEGER NOT NULL,
  defender_id INTEGER NOT NULL,
  max_hp INTEGER NOT NULL,
  hp INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (territory_id, tenure, guild_id, defender_id)
);

-- The most HP of a defender's card, written down at the first look at the
-- hold, so that the map does not count every defender's gear anew each
-- minute; NULL until then.
ALTER TABLE conquest_defenders ADD COLUMN card_hp INTEGER;
