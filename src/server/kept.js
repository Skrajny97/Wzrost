// What stays open to the characters of before the change of 26.12.2026
// (DECISIONS.md, „Dwa razy wolniejsze poziomy i ograniczenia poziomów na
// serwerze 0”). On that day the migration 0335 wrote into the small settings
// of each character (`prefs`) the level it had, as `kept`. A thing whose level
// went up then has the earlier one beside it (`before`, pace.js in the
// engine), and whoever had that level by then keeps it open for good (reached
// in unlocks.js). A character made since has no `kept`. The settings come
// with the character's row, so none of this asks the database.

import { reached } from '../engine/index.js';
import { content } from './content.js';

export const keptLevel = (row) => JSON.parse(row.prefs ?? '{}').kept ?? null;

// The character of `row` by its levels, as the engine's gates take it.
export const rowLevels = (row) => ({ level: row.level, classLevel: row.class_level, kept: keptLevel(row) });

// Whether it has come to an entry of data/unlocks.json.
export const rowUnlocked = (id, row) => reached(content().unlocksById[id], rowLevels(row));

// The same in SQL, of the character `c` of a query, and what it binds: the
// settings are read only of those between the two levels.
export const unlockedSql = (c) => `(${c}.level >= ? OR (${c}.level >= ? AND CASE WHEN json_valid(${c}.prefs) THEN json_extract(${c}.prefs, '$.kept') END >= ?))`;
export function unlockedBinds(id) {
  const { level, before = level } = content().unlocksById[id];
  return [level, before, before];
}
