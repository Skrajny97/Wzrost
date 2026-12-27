// What a level takes on each server beside what it took before 0.8.94
// (data/pace.json; DECISIONS.md, „Dwa razy wolniejsze poziomy i ograniczenia
// poziomów na serwerze 0”): in hours of exploring, by how many percent more XP
// than the level before it, and in XP. --needs says what every level of a
// server needs now, as the mark of a change has it
// (migrations/0351_slower_levels.sql): for the next change of a curve it is
// what they needed before.
//   node tools/level-curve.mjs [--levels 1,2,10,100,250]
//   node tools/level-curve.mjs --needs 0

import * as e from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const raw = loadData();
const before = e.buildContent(raw);
const servers = Object.fromEntries(Object.keys(raw.pace.servers).map((id) => [id, e.buildContent(e.withPace(raw, id))]));
const LEVELS = Array.from({ length: before.balance.progression.maxLevel }, (_, index) => index + 1);
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);

const asked = option('--needs');
if (asked) {
  const needs = (need) => LEVELS.map((level) => need(level, servers[asked]));
  console.log(JSON.stringify({ was: needs(e.xpToNext), classWas: needs(e.classXpToNext) }));
} else {
  const shown = (level, content) => {
    const xp = e.xpToNext(level, content);
    const more = level > 1 ? ` +${(100 * (xp / e.xpToNext(level - 1, content) - 1)).toFixed(2)}%` : '';
    return `${(xp / e.xpPerHour(level, content)).toFixed(2)} h${more} ${xp} XP`;
  };
  for (const level of option('--levels')?.split(',').map(Number) ?? [1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 230, 250, 275, 300, 350, 400, 500]) {
    console.log(`${level} | before ${shown(level, before)}${Object.entries(servers).map(([id, content]) => ` | server ${id} ${shown(level, content)}`).join('')}`);
  }
}
