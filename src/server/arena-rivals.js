// The characters a rival is drawn from, by one rule in the Arena's duels
// (pvp-arena.js, since 1706 A), its teams (team-arena.js) and its cards
// (card-arena.js), the last two since 3413 A (23.12.2026: before, by the
// rating alone, so that half of the cards' matches were played with rivals
// more than 50 levels apart).

import { arenaRules } from '../engine/index.js';
import { content } from './content.js';
import { unlockedBinds, unlockedSql } from './kept.js';
import { OWN_CHARACTERS } from './roles.js';

// For the character `row` with `rating` in one Arena: the characters of
// other accounts, played or set aside, who have the Arena (kept.js), whose
// level is near its own (at most rivals.levelShare of the higher of the two
// levels apart, and at low levels rivals.levelMin levels: data/settlement.json,
// arena.rivals), the nearest to its rating first, at most `pool` of them.
// When fewer are that near, those nearest in level fill the pool, so that
// everyone has rivals while there are any. Among as near ones the order
// `seed` gives, so a crowd at the start rating does not always offer the
// same few. `ratings`: the table of that Arena's ratings; one that never
// played there has the rating `start`. `who`: SQL of who may be offered
// besides (`c` the character, `r` its rating's row), with its `binds`.
export async function rivalCandidates(db, { ratings, start, pool, who = 'TRUE', binds = [] }, row, rating, seed) {
  const { levelShare, levelMin } = arenaRules(content()).rivals;
  const mix = 1 + (parseInt(seed.slice(0, 8), 16) % 999983);
  const { results } = await db
    .prepare(
      `SELECT c.id, COALESCE(r.rating, ?) AS rating FROM characters c LEFT JOIN ${ratings} r ON r.character_id = c.id
       WHERE c.${OWN_CHARACTERS} AND c.user_id <> ? AND ${unlockedSql('c')} AND (${who})
       ORDER BY CASE WHEN ABS(c.level - ?) <= MAX(?, ? * MAX(c.level, ?)) THEN 0 ELSE ABS(c.level - ?) END,
         ABS(COALESCE(r.rating, ?) - ?), (c.id * ?) % 1000003 LIMIT ?`,
    )
    .bind(start, row.user_id, ...unlockedBinds('arena'), ...binds, row.level, levelMin, levelShare, row.level, row.level, start, rating, mix, pool)
    .all();
  return results;
}
