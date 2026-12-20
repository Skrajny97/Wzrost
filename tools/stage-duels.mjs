// The Arena's duels among the forms of one evolution stage (#528, the
// author, 20.12.2026: „trzeba pilnować żeby nie było takich jaj że
// umiejętności jednych postaci na danym stopniu ewolucji dają taką aż
// przewagę względem drugich”, and „sprawdzaj […] czy osłabienie Króla Nawii
// nie spowodowało, że jego umiejętności nie są słabsze od niższych jego
// form”). Each path of each class as the realistic player of
// tools/difficulty-sim.mjs at `--level` (or `--best`: bestPlayerOf's gear),
// one stage for all at that level, with its skill points three ways: spread
// evenly (as the model spreads them), all it can into the first skill, all
// it can into the second. Each way of each form duels every other form of
// the stage spread evenly, attacking and defending, each draw of the gear
// against the next and `--seeds` seeds each: its share of the wins. Then
// each form against its previous form, the same character in the same gear
// (its skills as that form's at the class level, its points spread again),
// both ways and each of its spreads: the share the form wins.
//
//   node tools/stage-duels.mjs --level 300
//   node tools/stage-duels.mjs --level 300 --best --seeds 4
//   node tools/stage-duels.mjs --level 300 --forms navia-king,celestial-archer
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

// The character as the form it evolved from, null for a first form (as
// asPrevious in tools/form-climbs.mjs, which a worker here cannot import:
// its own worker would run).
function asPrevious(character, content) {
  const form = content.evolutionsById[character.evolution];
  const previous = form?.from ? content.evolutionsById[form.from] : null;
  if (!previous) return null;
  const made = { ...character, evolution: previous.id, points: {}, skills: evolvedSkills(previous, character.classLevel, content) };
  made.points = engine.autoDistribute(made, content);
  return made;
}

// The character's skill points of its form, spread `way`: 'even' as the
// model spreads them, 'first' or 'second' with all that skill can take.
export function spread(character, way, content) {
  if (way === 'even') return character;
  const form = content.evolutionsById[character.evolution];
  const [first, second] = form.skills;
  const total = Object.values(character.skills).reduce((sum, level) => sum + level, 0);
  const top = (content.evolutionStages?.[(form.stage ?? 1) - 1] ?? content.evolutionRules).skillMaxLevel;
  const [main, other] = way === 'first' ? [first, second] : [second, first];
  const skills = { [main]: Math.min(top, total), [other]: Math.max(0, total - Math.min(top, total)) };
  return { ...character, skills: { [first]: skills[first], [second]: skills[second] } };
}

// The sides at the level: each path of each class (`path` null for the
// first), `sets` draws of the gear each.
function sidesOf(level, sets, best, data) {
  const sides = [];
  for (const cls of data.classes) {
    for (const [index, skill] of data.skills.filter((one) => one.classId === cls.id).entries()) {
      const path = index === 0 ? null : skill.id;
      const players = Array.from({ length: sets }, (_, set) => (best ? bestPlayerOf(cls.id, level, data, set, path) : playerOf('realistic', cls.id, level, data, set, path)));
      if (!players[0].character.evolution) continue;
      sides.push({ classId: cls.id, path, form: players[0].character.evolution, players });
    }
  }
  return sides;
}

const WAYS = ['even', 'first', 'second'];

// One job: one form's way against every other form (spread evenly), and
// against its previous form.
function runJob({ level, sets, seeds, best, form, way }) {
  const data = content();
  const sides = sidesOf(level, sets, best, data);
  const mine = sides.find((side) => side.form === form);
  let won = 0;
  let fought = 0;
  let judged = 0;
  const against = {};
  for (const rival of sides) {
    if (rival.form === form) continue;
    let pairWon = 0;
    let pairFought = 0;
    for (let set = 0; set < sets; set++) {
      const me = { ...mine.players[set], character: spread(mine.players[set].character, way, data) };
      const them = rival.players[(set + 1) % sets];
      for (let seed = 0; seed < seeds; seed++) {
        for (const attacks of [true, false]) {
          const duel = engine.arenaDuel({ attacker: attacks ? me : them, defender: attacks ? them : me, seed: `stage:${form}:${rival.form}:${level}:${set}:${seed}:${attacks}` }, data, { record: false });
          pairFought += 1;
          if (duel.limit) judged += 1;
          if (duel.result === (attacks ? 'win' : 'loss')) pairWon += 1;
          else if (duel.result === 'draw') pairWon += 0.5;
        }
      }
    }
    won += pairWon;
    fought += pairFought;
    against[rival.form] = pairWon / pairFought;
  }
  // The previous form: the same character in the same gear.
  let prevWon = 0;
  let prevFought = 0;
  let previous = null;
  for (let set = 0; set < sets; set++) {
    const me = { ...mine.players[set], character: spread(mine.players[set].character, way, data) };
    const before = asPrevious(mine.players[set].character, data);
    if (!before) break;
    previous = before.evolution;
    const them = { ...mine.players[set], character: before };
    for (let seed = 0; seed < seeds; seed++) {
      for (const attacks of [true, false]) {
        const duel = engine.arenaDuel({ attacker: attacks ? me : them, defender: attacks ? them : me, seed: `prev:${form}:${level}:${set}:${seed}:${attacks}` }, data, { record: false });
        prevFought += 1;
        if (duel.result === (attacks ? 'win' : 'loss')) prevWon += 1;
        else if (duel.result === 'draw') prevWon += 0.5;
      }
    }
  }
  return {
    form,
    way,
    classId: mine.classId,
    classLevel: mine.players[0].character.classLevel,
    skills: spread(mine.players[0].character, way, data).skills,
    share: won / fought,
    judged: judged / fought,
    against,
    previous,
    vsPrevious: prevFought ? prevWon / prevFought : null,
  };
}

if (!isMainThread) {
  for (const job of workerData.jobs) parentPort.postMessage(runJob(job));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1] : fallback;
  };
  const level = Number(option('level', 300));
  const sets = Number(option('sets', GEAR_SETS));
  const seeds = Number(option('seeds', 2));
  const best = args.includes('--best');
  const data = content();
  const sides = sidesOf(level, 1, best, data);
  const only = option('forms', null)?.split(',');
  const jobs = [];
  for (const side of sides) {
    if (only && !only.includes(side.form)) continue;
    for (const way of WAYS) jobs.push({ level, sets, seeds, best, form: side.form, way });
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
  const pct = (value) => (value === null ? '   —  ' : `${(value * 100).toFixed(1)}%`.padStart(6));
  const stages = [...new Set(sides.map((side) => data.evolutionsById[side.form].stage))].join(', ');
  console.log(`Poziom postaci ${level} (poziom klasy ${results[0]?.classLevel}, etap ${stages}), ${sets} losowań ${best ? 'najlepszego ' : ''}wyposażenia, ${seeds} ziarna, obie strony.`);
  console.log('Forma: wygrane z innymi formami etapu (punkty po równo | wszystkie w pierwszą | wszystkie w drugą); sędzia; z poprzednią formą (ta sama postać):');
  const forms = [...new Set(results.map((one) => one.form))];
  const rows = forms.map((form) => {
    const of = (way) => results.find((one) => one.form === form && one.way === way);
    return { form, even: of('even'), first: of('first'), second: of('second') };
  });
  rows.sort((a, b) => Math.max(b.even.share, b.first.share, b.second.share) - Math.max(a.even.share, a.first.share, a.second.share));
  for (const row of rows) {
    const ways = WAYS.map((way) => pct(row[way].share)).join(' |');
    const skills = WAYS.slice(1).map((way) => Object.values(row[way].skills).join('/')).join(', ');
    const prev = row.even.previous ? ` | z ${name(row.even.previous)}: ${WAYS.map((way) => pct(row[way].vsPrevious)).join(' |')}` : '';
    console.log(`${name(row.form).padEnd(22)} ${ways}  (${Object.values(row.even.skills).join('/')}; ${skills}); sędzia ${pct(row.even.judged)}${prev}`);
  }
  if (only) {
    for (const row of rows) {
      const list = Object.entries(row.even.against).sort((a, b) => b[1] - a[1]).map(([id, share]) => `${name(id)} ${pct(share).trim()}`);
      console.log(`  ${name(row.form)} (po równo) przeciw: ${list.join(', ')}`);
    }
  }
}
