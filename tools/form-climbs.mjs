// How high each form climbs the Wieża Solo, beside the form it evolved
// from, the same character at the same level and in the same gear (#526,
// the author, 20.12.2026, of a player's word: „Władca puszczy trochę
// posysa […] jestem na 400 1% szans wieży gdzie na tamtym przed ewolucją
// byłem na jakimś blisko 500”). Each path of each class as the realistic
// player of tools/difficulty-sim.mjs at `--level`, each of `--sets` draws of
// its gear, climbs as the Pradruid's test measures it (test/druid-summons):
// from a floor some 40 levels below it, every floor up to 3 entries, a
// champion's up to 15, to the first floor lost every time; the median of
// the highest floor won. Then the same character as its previous form (its
// skills as that form's at the class level, its points spread again).
//
//   node tools/form-climbs.mjs --level 260 --classes archer
//   node tools/form-climbs.mjs --level 260 --sets 4 --no-prev
//   node tools/form-climbs.mjs --level 276 --best   (bestPlayerOf's gear: +10, diamonds)
//
// Only the game's data and the engine: no player, nothing live.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';
import { GEAR_SETS, bestPlayerOf, playerOf } from './difficulty-sim.mjs';
import { evolvedSkills } from './evolution-sim.mjs';

const content = () => engine.buildContent(loadData());

// The character as the form it evolved from (null for a first form).
export function asPrevious(character, content) {
  const form = content.evolutionsById[character.evolution];
  const previous = form?.from ? content.evolutionsById[form.from] : null;
  if (!previous) return null;
  const made = { ...character, evolution: previous.id, points: {}, skills: evolvedSkills(previous, character.classLevel, content) };
  made.points = engine.autoDistribute(made, content);
  return made;
}

// The highest floor won, climbing from about 40 levels below the
// character's level (the Pradruid's test).
export function climb({ character, equipped }, set, level, content, extra = {}) {
  const champion = (floor) => engine.towerFloor(floor, content).encounter.champion === true;
  const wins = (floor) => {
    for (let attempt = 0; attempt < (champion(floor) ? 15 : 3); attempt++) {
      if (engine.towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `tower:${set}:${floor}:${attempt}`, ...extra }, content).result === 'success') return true;
    }
    return false;
  };
  let floor = Math.max(1, level - 40 - content.towers.firstFloorLevel + 1);
  while (floor > 1 && (champion(floor) || !wins(floor))) floor = Math.max(1, floor - 7);
  let top = floor;
  while (top < floor + 600 && wins(top)) top += 1;
  return top - 1;
}

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// One job: a path's set, as its form and as the previous one.
function runJob({ classId, path, set, level, prev, best }) {
  const data = content();
  const player = best ? bestPlayerOf(classId, level, data, set, path) : playerOf('realistic', classId, level, data, set, path);
  const now = climb(player, set, level, data);
  const before = prev ? asPrevious(player.character, data) : null;
  return { classId, path, set, form: player.character.evolution, classLevel: player.character.classLevel, now, previous: before?.evolution ?? null, then: before ? climb({ character: before, equipped: player.equipped }, set, level, data) : null };
}

if (!isMainThread) {
  for (const job of workerData.jobs) parentPort.postMessage(runJob(job));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1] : fallback;
  };
  const level = Number(option('level', 260));
  const sets = Number(option('sets', GEAR_SETS));
  const prev = !args.includes('--no-prev');
  const best = args.includes('--best');
  const data = content();
  const classes = option('classes', data.classes.map((cls) => cls.id).join(',')).split(',');
  const jobs = [];
  for (const classId of classes) {
    for (const [index, skill] of data.skills.filter((one) => one.classId === classId).entries()) {
      for (let set = 0; set < sets; set++) jobs.push({ classId, path: index === 0 ? null : skill.id, set, level, prev, best });
    }
  }
  const threads = Math.max(1, Math.min(Number(option('threads', availableParallelism())), jobs.length));
  const results = [];
  await Promise.all(
    Array.from({ length: threads }, (_, t) =>
      new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: jobs.filter((_, i) => i % threads === t) } });
        worker.on('message', (result) => results.push(result));
        worker.on('error', reject);
        worker.on('exit', resolve);
      }),
    ),
  );
  const name = (id) => (id ? data.evolutionsById[id].name : '—');
  console.log(`Poziom postaci ${level} (poziom klasy ${results[0]?.classLevel}), ${sets} losowań ${best ? 'najlepszego ' : ''}wyposażenia. Mediana najwyższego piętra Wieży Solo:`);
  const rows = [];
  for (const classId of classes) {
    for (const [index, skill] of data.skills.filter((one) => one.classId === classId).entries()) {
      const path = index === 0 ? null : skill.id;
      const mine = results.filter((one) => one.classId === classId && one.path === path);
      if (mine.length === 0) continue;
      const now = median(mine.map((one) => one.now));
      const then = prev && mine[0].previous ? median(mine.map((one) => one.then)) : null;
      rows.push({ form: mine[0].form, now, previous: mine[0].previous, then });
    }
  }
  rows.sort((a, b) => b.now - a.now);
  for (const row of rows) {
    const diff = row.then !== null ? ` | poprzednia ${name(row.previous)}: ${row.then} (${row.now - row.then >= 0 ? '+' : ''}${row.now - row.then})` : '';
    console.log(`${name(row.form).padEnd(22)} ${String(row.now).padStart(6)}${diff}`);
  }
}
