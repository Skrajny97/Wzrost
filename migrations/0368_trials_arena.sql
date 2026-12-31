-- The Próby Gildii: the Arena's fights in place of the fights won in the Wieże
-- (data/guilds.json, trials.kinds; the author, 31.12.2026: „ja bym wywalił, zamienił
-- na coś te walki w wieży”), on the boards of the weeks not over yet too. What a
-- member has done of such a trial, and how much it asks, stays.
UPDATE guild_trial_boards SET trials = REPLACE(trials, '"kind":"towers"', '"kind":"arena"') WHERE week >= '2026-12-28';
UPDATE guild_trials SET kind = 'arena' WHERE kind = 'towers' AND week >= '2026-12-28';
