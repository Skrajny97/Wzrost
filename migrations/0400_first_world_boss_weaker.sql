-- The Postrach Krainy of the first band (up to level 25) that stands since 2.01.2027 had three
-- times the HP its players can take from it in its three days, so it would have left them half a
-- chest (DECISIONS.md, „Postrach Krainy: HP z prawdziwych ataków od 201. poziomu”, point 7; the
-- author's yes of 2.01.2027). A third of it stays, and what they have dealt it still counts. The
-- bosses after it take their HP from data/world-bosses.json.
UPDATE world_bosses
SET hp = MAX(1, CAST(ROUND(max_hp / 3.0) AS INTEGER) - (max_hp - hp)),
    max_hp = CAST(ROUND(max_hp / 3.0) AS INTEGER)
WHERE week = '2027-01-02' AND region = 'windfalls' AND fallen_at IS NULL;
