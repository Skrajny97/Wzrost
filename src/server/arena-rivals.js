// The characters a rival is drawn from, by one rule in the Arena's duels
// (pvp-arena.js, since 1706 A), its teams (team-arena.js) and its cards
// (card-arena.js), the last two since 3413 A (23.12.2026: before, by the
// rating alone, so that half of the cards' matches were played with rivals
// more than 50 levels apart). Since 1.01.2027 they are of the character's own
// league (a player: „Jak jestem w lidze np. VII to powinienem walczyć tylko z
// przeciwnikami z tej samej ligi”; DECISIONS.md, „Arena i ligi według
// ewolucji”): a table means something only where everyone on it meets the same
// people.

import { arenaRules } from '../engine/index.js';
import { content } from './content.js';
import { unlockedBinds, unlockedSql } from './kept.js';
import { OWN_CHARACTERS } from './roles.js';

// For the character `row` with `rating` in one Arena: the characters of
// other accounts, played or set aside, who have the Arena (kept.js), those of
// its own league first (`standing`: how far each is, standingOf in
// arena-leagues.js). Of those as far, the ones whose level is near its own (at
// most rivals.levelShare of the higher of the two levels apart, and at low
// levels rivals.levelMin levels: data/settlement.json, arena.rivals), the
// nearest to its rating first, at most `pool` of them. When fewer are that near,
// those nearest in level fill the pool, so that everyone has rivals while there
// are any. Among as near ones the order `seed` gives, so a crowd at the start
// rating does not always offer the same few. Each has how far it is (`other`),
// by which the draw takes one of another league only where its own has nobody
// left (drawRivals). `ratings`: the table of that Arena's ratings; one that never
// played there has the rating `start`. `who`: SQL of who may be offered besides
// (`c` the character, `r` its rating's row), with its `binds`.
export async function rivalCandidates(db, { ratings, start, pool, standing, who = 'TRUE', binds = [] }, row, rating, seed) {
  const { levelShare, levelMin } = arenaRules(content()).rivals;
  const mix = 1 + (parseInt(seed.slice(0, 8), 16) % 999983);
  const { results } = await db
    .prepare(
      `SELECT c.id, COALESCE(r.rating, ?) AS rating, ${standing.sql} AS other FROM characters c LEFT JOIN ${ratings} r ON r.character_id = c.id
       WHERE c.${OWN_CHARACTERS} AND c.user_id <> ? AND ${unlockedSql('c')} AND (${who})
       ORDER BY other, CASE WHEN ABS(c.level - ?) <= MAX(?, ? * MAX(c.level, ?)) THEN 0 ELSE ABS(c.level - ?) END,
         ABS(COALESCE(r.rating, ?) - ?), (c.id * ?) % 1000003 LIMIT ?`,
    )
    .bind(start, ...standing.binds, row.user_id, ...unlockedBinds('arena'), ...binds, row.level, levelMin, levelShare, row.level, row.level, start, rating, mix, pool)
    .all();
  return results;
}

// How many of the `rivals` offered (as they are now, each with how far it is,
// `other`) are as near as one can be: of the character's own league.
export const nearest = (rivals) => rivals.filter((rival) => !rival.other).length;

// Whether the rivals just `drawn` go in the place of those `offered`: more of
// them, or nearer ones. One of another league waits there only while the
// character's own has nobody more.
const worth = (rivals) => rivals.reduce((sum, { other }) => sum + 4 - (other ?? 0), 0);
export const betterDraw = (drawn, offered) => worth(drawn) > worth(offered);

// Whether a rival offered before (`other`: how far it is now) is no rival any
// more: of another league, or gone past the character's in the week, while there
// are `count` of its own among the `candidates` its rivals are drawn from.
export const outgrown = (other, candidates, count) => other > 0 && nearest(candidates) >= count;
