-- A guild's crest (src/server/guild-crest.js; data/guilds.json, `crest`): the
-- sign on its banner and the colour of the cloth, as "oak-green", chosen by its
-- leader or a deputy, or NULL until one of them does: then it has the blue
-- banner with the stag of the Ramka Sztandaru.
ALTER TABLE guilds ADD COLUMN crest TEXT;
