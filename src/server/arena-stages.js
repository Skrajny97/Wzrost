// The stages of evolution by which the Arena's duels and teams draw the rivals
// (arena-rivals.js) and cut the leagues (arena-leagues.js) since 4022
// (1.01.2027; DECISIONS.md, „Arena i ligi według ewolucji”): 0 before the
// first evolution, then 1 to 5 by the form. In the teams it is the character's,
// never its companions'. The base keeps the form alone (characters.evolution),
// so a question of one stage names the forms of it.

import { evolutionStage } from '../engine/index.js';
import { content } from './content.js';
import { unlockedBinds, unlockedSql } from './kept.js';
import { OWN_CHARACTERS } from './roles.js';

// The stage of the character of `row`, as it is now.
export const stageOf = (row) => evolutionStage(row, content());

// SQL: whether the character `c` is at another stage than `row`'s, and what it
// binds: the forms of that stage, or the lack of one before the first.
export const OTHER_STAGE = "COALESCE(c.evolution, '') NOT IN (SELECT value FROM json_each(?))";
export function otherStageBinds(row) {
  const stage = stageOf(row);
  return [JSON.stringify(stage === 0 ? [''] : content().evolutions.filter((one) => one.stage === stage).map((one) => one.id))];
}

// The question of how many characters with the Arena there are at each stage,
// those played and those set aside (roles.js), whether they fight or not; and
// its answer, by the stage.
export const stagePeopleStatement = (db) =>
  db.prepare(`SELECT c.evolution, COUNT(*) AS people FROM characters c WHERE c.${OWN_CHARACTERS} AND ${unlockedSql('c')} GROUP BY c.evolution`).bind(...unlockedBinds('arena'));
export function peopleByStage({ results }) {
  const all = new Map();
  for (const { evolution, people } of results) {
    const stage = stageOf({ evolution });
    all.set(stage, (all.get(stage) ?? 0) + people);
  }
  return all;
}
