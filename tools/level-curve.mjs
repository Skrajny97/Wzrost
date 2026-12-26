// The curve of the levels on each server beside the one of before
// (data/pace.json; DECISIONS.md, „Dwa razy wolniejsze poziomy i ograniczenia
// poziomów na serwerze 0”): what a level takes in hours of exploring, by how
// many percent more than the level before it, and in XP. And the lists by which
// a migration recounts the XP gathered so far, when the curve of the game
// changes: the need of every level before and now, of the character and of the
// class.
//   node tools/level-curve.mjs [--levels 1,2,10,100,250]
//   node tools/level-curve.mjs --migration migrations/0335_twice_as_slow.sql

import { readFileSync, writeFileSync } from 'node:fs';
import * as e from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const raw = loadData();
const before = e.buildContent(raw);
const servers = Object.fromEntries(Object.keys(raw.pace.servers).map((id) => [id, e.buildContent(e.withPace(raw, id))]));
const LEVELS = Array.from({ length: before.balance.progression.maxLevel }, (_, index) => index + 1);
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);

const file = option('--migration');
if (file) {
  const lists = { was: [e.xpToNext, before], now: [e.xpToNext, servers[0]], class_was: [e.classXpToNext, before], class_now: [e.classXpToNext, servers[0]] };
  let sql = readFileSync(file, 'utf8');
  for (const [name, [need, content]] of Object.entries(lists)) sql = sql.replace(new RegExp(`'\\[[\\d,]*\\]' AS ${name}\\b`), `'${JSON.stringify(LEVELS.map((level) => need(level, content)))}' AS ${name}`);
  writeFileSync(file, sql);
  console.log(`${file}: ${Object.keys(lists).join(', ')}, ${LEVELS.length} levels each`);
} else {
  const hours = (level, content) => e.xpToNext(level, content) / e.xpPerHour(level, content);
  const shown = (level, content) => `${hours(level, content).toFixed(2)} h ${level > 1 ? `${(100 * (hours(level, content) / hours(level - 1, content) - 1)).toFixed(2)}% ` : ''}${e.xpToNext(level, content)} XP`;
  for (const level of option('--levels')?.split(',').map(Number) ?? [1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 230, 250, 275, 300, 350, 400, 500]) {
    console.log(`${level} | before ${shown(level, before)}${Object.entries(servers).map(([id, content]) => ` | server ${id} ${shown(level, content)}`).join('')}`);
  }
}
