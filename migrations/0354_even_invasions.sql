-- Since 0.8.96 the ratio of an invasion is the one its trial fights found
-- (invasionTrials in src/engine/invasions.js), and one below
-- data/invasions.json's penalty.edge (0.94) strengthens the Najeźdźca. The
-- ones sent before that had no such strengthening: they stay as their
-- Najeźdźca saw them, without a penalty. Those with one keep it, as the
-- edge is the same.
UPDATE invasions SET ratio = 0.94 WHERE ratio < 0.94;
