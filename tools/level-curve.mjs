// What a level takes beside what it took before 0.8.95 (data/pace.json;
// DECISIONS.md, „Dwa razy wolniejsze poziomy i ograniczenia poziomów na
// serwerze 0”): in hours of exploring, by how many percent more XP than the
// level before it, and in XP. --needs says what every level needs now, as the
// mark of a change has it (migrations/0351_slower_levels.sql): for the next
// change of the curve it is what they needed before.
//   node tools/level-curve.mjs [--levels 1,2,10,100,250]
//   node tools/level-curve.mjs --needs

import * as e from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const raw = loadData();
const [before, now] = ['data', '0'].map((name) => e.buildContent(e.withPace(raw, name)));
const LEVELS = Array.from({ length: now.balance.progression.maxLevel }, (_, index) => index + 1);

if (process.argv.includes('--needs')) {
  const needs = (need) => LEVELS.map((level) => need(level, now));
  console.log(JSON.stringify({ was: needs(e.xpToNext), classWas: needs(e.classXpToNext) }));
} else {
  const shown = (level, content) => {
    const xp = e.xpToNext(level, content);
    const more = level > 1 ? ` +${(100 * (xp / e.xpToNext(level - 1, content) - 1)).toFixed(2)}%` : '';
    return `${(xp / e.xpPerHour(level, content)).toFixed(2)} h${more} ${xp} XP`;
  };
  const at = process.argv.indexOf('--levels');
  for (const level of at > 0 ? process.argv[at + 1].split(',').map(Number) : [1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 230, 250, 275, 300, 350, 400, 500]) {
    console.log(`${level} | before ${shown(level, before)} | now ${shown(level, now)}`);
  }
}
