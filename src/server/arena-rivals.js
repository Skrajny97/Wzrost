// The characters a rival is drawn from, by one rule in the Arena's duels
// (pvp-arena.js, since 1706 A), its teams (team-arena.js) and its cards
// (card-arena.js), the last two since 3413 A (23.12.2026: before, by the
// rating alone, so that half of the cards' matches were played with rivals
// more than 50 levels apart). Since 4022 (1.01.2027; DECISIONS.md, „Arena i
// ligi według ewolucji”) the rivals of the duels and of the teams are at the
// character's own stage of evolution too (`stages`), as a duel between two
// stages was lost by the lower one 89 times in 100.

import { arenaRules } from '../engine/index.js';
import { OTHER_STAGE, otherStageBinds, stageOf } from './arena-stages.js';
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
// same few. `stages`: first those of its own stage of evolution, by all of
// this, and only then the others, marked (`other`), whom the draw takes only
// where its stage has too few (drawRivals). `ratings`: the table of that
// Arena's ratings; one that never played there has the rating `start`. `who`:
// SQL of who may be offered besides (`c` the character, `r` its rating's row),
// with its `binds`.
export async function rivalCandidates(db, { ratings, start, pool, stages = false, who = 'TRUE', binds = [] }, row, rating, seed) {
  const { levelShare, levelMin } = arenaRules(content()).rivals;
  const mix = 1 + (parseInt(seed.slice(0, 8), 16) % 999983);
  const { results } = await db
    .prepare(
      `SELECT c.id, COALESCE(r.rating, ?) AS rating, ${stages ? OTHER_STAGE : 'FALSE'} AS other FROM characters c LEFT JOIN ${ratings} r ON r.character_id = c.id
       WHERE c.${OWN_CHARACTERS} AND c.user_id <> ? AND ${unlockedSql('c')} AND (${who})
       ORDER BY other, CASE WHEN ABS(c.level - ?) <= MAX(?, ? * MAX(c.level, ?)) THEN 0 ELSE ABS(c.level - ?) END,
         ABS(COALESCE(r.rating, ?) - ?), (c.id * ?) % 1000003 LIMIT ?`,
    )
    .bind(start, ...(stages ? otherStageBinds(row) : []), row.user_id, ...unlockedBinds('arena'), ...binds, row.level, levelMin, levelShare, row.level, row.level, start, rating, mix, pool)
    .all();
  return results;
}

// How many of the `rivals` offered (characters' rows, as they are now) are at
// the stage the character `row` is at now.
export const ofOwnStage = (rivals, row) => rivals.filter((rival) => stageOf(rival) === stageOf(row)).length;

// Whether the rivals just `drawn` go in the place of those `offered` to the
// character `row`: more of them, or more of them of its own stage. It may have
// evolved since, or a rival has; and one of another stage waits there only
// while its own has nobody more.
export const betterDraw = (drawn, offered, row) => drawn.length > offered.length || drawn.filter((one) => !one.other).length > ofOwnStage(offered, row);

// Whether a `rival` offered before is too far from the character `row` to
// fight now: at another stage of evolution, while there are `count` of its own
// among the `candidates` its rivals are drawn from.
export const outgrown = (rival, row, candidates, count) => stageOf(rival) !== stageOf(row) && candidates.filter((one) => !one.other).length >= count;
