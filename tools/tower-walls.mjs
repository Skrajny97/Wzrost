// The walls of the Wieże (1397 C; DECISIONS.md, „Nowe Wieże: przebudowa”):
// the floors whose fixed group (towerFloor in src/engine/towers.js) comes out
// far harder than the floors of its kind around it, by the traits of its
// creatures, which the floor's group factor does not see (towerGroupFactor
// weighs only their HP and their blows). Every player meets the same group
// on a floor, after every loss too, so such a floor would stop climbs for
// good; the generator draws it again (floors.rerolls in data/towers.json,
// the number of the draw), and this finds them.
//
//   node tools/tower-walls.mjs                    floors 1–450: the walls and the draw that tames each
//   node tools/tower-walls.mjs --to 500 --seeds 6 --threads 8
//   node tools/tower-walls.mjs --write            and writes them into data/towers.json (floors.rerolls)
//   node tools/tower-walls.mjs --rates            every floor's rate too
//
// How a floor is measured (floorRate): every path of every class (the
// class's three skills lead its three paths: 15 players) as the realistic
// player of tools/difficulty-sim.mjs, alone in the Wieża Solo, at the level
// whose median climb (the measurement of 1397 C, TARGETS) reaches MARGIN
// floors above the floor, so that the floor is about at the edge of its
// strength; `seeds` fights each, each with another draw of its gear, with
// the Encyklopedia's trophies of the floor's creatures whose land its level
// has reached. The floor's rate is the share of those fights won, its group
// as the plain draw gives it (no reroll), whatever the data says. The
// climbers wear the items the TARGETS were measured with (TARGETS_ITEMS):
// with a later Tier they would be stronger than their level's median climb.
//
// A wall (isWall): won at most RATIO (a third) as often as the median floor
// of its kind around it (WINDOWS: the ordinary floors 10 floors either side,
// the elites' 40, the champions' 75, the bosses' 200; at least MIN_AROUND
// of them) and so seldom that luck alone would bring it less than once in
// 1 / ALPHA (the binomial tail at that median). A floor is judged only
// where its whole window was measured. Its reroll: the first draw (1, 2, …)
// whose group is no wall by the same measure, against the same median.
//
// The climbers' level grows with the floor only up to the TARGETS' last
// (500), and the strongest of them get to some 400 floors, so the walls are
// looked for up to `--to` (450): to look again when the levels or the
// Bestiariusz grow (a new land changes every floor's group).

import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as engine from '../src/engine/index.js';
import { GEAR_SETS, playerOf } from './difficulty-sim.mjs';
import { loadData } from './validate-data.mjs';

// The median Wieża Solo climb of the realistic player by its level (1397 C,
// curve C: at most 20 entries a floor): [level, highest floor won].
export const TARGETS = [
  [50, 9],
  [100, 49],
  [150, 99],
  [200, 153],
  [250, 185],
  [300, 225],
  [400, 292],
  [500, 323],
];
// The item bases the TARGETS were measured with (2.12.2026): those of a
// class level up to TARGETS_ITEMS, Tier XII the last. A later Tier (XIII
// from class level 300, 3.12.2026) makes the realistic player from the
// 301st level stronger than the TARGETS say: the climbers of the floors
// above some 220 win nearly every floor around, and the walls fade from the
// measure (DECISIONS.md, „Tier XIII przedmiotów (3.12.2026)”). To be raised
// once the TARGETS are measured anew with the later Tiers.
export const TARGETS_ITEMS = 250;

// The game's data as the climbers know it: without the item bases of a
// class level above TARGETS_ITEMS.
export const climbersData = (raw) => ({ ...raw, 'item-bases': raw['item-bases'].filter((base) => (base.classLevel ?? 0) <= TARGETS_ITEMS) });

export const MARGIN = 5;
export const RATIO = 1 / 3;
export const ALPHA = 0.001;
export const WINDOWS = { regular: 10, elite: 40, champion: 75, boss: 200 };
export const MIN_AROUND = { regular: 3, elite: 3, champion: 3, boss: 2 };
export const SEEDS = 4;

// The level of the climbers who measure floor `floor`: the one whose median
// climb reaches `margin` floors above it, between the TARGETS' first and
// last levels.
export function climbLevel(floor, margin = MARGIN) {
  const goal = floor + margin;
  if (goal <= TARGETS[0][1]) return TARGETS[0][0];
  for (let i = 1; i < TARGETS.length; i++) {
    const [l0, f0] = TARGETS[i - 1];
    const [l1, f1] = TARGETS[i];
    if (goal <= f1) return Math.round(l0 + ((l1 - l0) * (goal - f0)) / (f1 - f0));
  }
  return TARGETS[TARGETS.length - 1][0];
}

// The paths: each class's skills lead its paths, the first one the main.
export const paths = (content) => content.classes.flatMap((cls) => content.skills.filter((skill) => skill.classId === cls.id).map((skill, index) => [cls.id, index === 0 ? null : skill.id]));

const playersMade = new WeakMap();
function climber(content, classId, path, level, set) {
  if (!playersMade.has(content)) playersMade.set(content, new Map());
  const made = playersMade.get(content);
  const key = `${classId}:${path}:${level}:${set}`;
  if (!made.has(key)) made.set(key, playerOf('realistic', classId, level, content, set, path));
  return made.get(key);
}

// The content with floor `floor` drawn `draw` times over and no other
// floor rerolled, made once for each content, floor and draw.
const drawn = new WeakMap();
export function withDraw(content, floor, draw) {
  if (!drawn.has(content)) drawn.set(content, new Map());
  const made = drawn.get(content);
  const key = `${floor}:${draw}`;
  if (!made.has(key)) made.set(key, { ...content, towers: { ...content.towers, floors: { ...content.towers.floors, rerolls: draw > 0 ? { [floor]: draw } : {} } } });
  return made.get(key);
}

// The fights won on floor `floor` with its group of draw `draw`, of all
// fought: { won, fights }.
export function floorRate(floor, draw, content, seeds = SEEDS) {
  const local = withDraw(content, floor, draw);
  const level = climbLevel(floor);
  const plan = engine.towerFloor(floor, local);
  const trophy = content.encyclopedia.trophy.damage;
  const known = engine.towerMet(
    plan.encounter.members.map((member) => member.monsterId),
    level,
    content,
  );
  const trophies = Object.fromEntries(known.map((id) => [id, trophy]));
  let won = 0;
  let fights = 0;
  for (const [classId, path] of paths(content)) {
    for (let n = 0; n < seeds; n++) {
      const { character, equipped } = climber(content, classId, path, level, n % GEAR_SETS);
      const entry = engine.towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `walls:${floor}:${classId}:${path}:${n}`, trophies }, local);
      fights += 1;
      if (entry.tower.won) won += 1;
    }
  }
  return { won, fights };
}

// The chance of at most `won` wins of `fights` at the rate `rate`.
function binomialTail(won, fights, rate) {
  let sum = 0;
  let term = (1 - rate) ** fights;
  for (let k = 0; k <= won; k++) {
    sum += term;
    term *= ((fights - k) / (k + 1)) * (rate / (1 - rate));
  }
  return Math.min(1, sum);
}

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// Whether a floor won `won` of `fights` is a wall against the median rate
// `around` of the floors of its kind about it.
export function isWall({ won, fights }, around) {
  if (around === null || around <= 0) return false;
  return won / fights <= RATIO * around && binomialTail(won, fights, Math.min(around, 0.999)) < ALPHA;
}

// The median rate of the floors of the kind of `floor` around it (rates:
// a Map of each floor measured to its { won, fights }), the walls found so
// far left out; null where too few of them are there, or where the window
// reaches past the floors measured.
export function aroundRate(floor, rates, content, walls = new Set()) {
  const kind = engine.towerKind(floor, content);
  const reach = WINDOWS[kind];
  const floors = [...rates.keys()];
  if (floor - reach < Math.min(...floors) && Math.min(...floors) > 1) return null;
  if (floor + reach > Math.max(...floors)) return null;
  const near = [];
  for (const [other, rate] of rates) {
    if (other === floor || walls.has(other) || Math.abs(other - floor) > reach || engine.towerKind(other, content) !== kind) continue;
    near.push(rate.won / rate.fights);
  }
  return near.length >= MIN_AROUND[kind] ? median(near) : null;
}

// The walls among the floors measured, the hardest first, each left out of
// the medians of those after it: [{ floor, around }].
export function findWalls(rates, content) {
  const walls = new Set();
  const found = [];
  const share = (floor) => rates.get(floor).won / rates.get(floor).fights;
  for (const floor of [...rates.keys()].sort((a, b) => share(a) - share(b))) {
    const around = aroundRate(floor, rates, content, walls);
    if (isWall(rates.get(floor), around)) {
      walls.add(floor);
      found.push({ floor, around });
    }
  }
  return found.sort((a, b) => a.floor - b.floor);
}

// Runs `jobs` ({ floor, draw }) on `threads` workers: their rates by
// "floor:draw".
async function measure(jobs, threads, seeds) {
  const results = new Map();
  if (jobs.length === 0) return results;
  let next = 0;
  let done = 0;
  const started = Date.now();
  await new Promise((resolve, reject) => {
    for (let t = 0; t < Math.min(threads, jobs.length); t++) {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { seeds } });
      const feed = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : worker.postMessage(null));
      worker.on('message', (message) => {
        if (message.ready) return feed();
        results.set(`${message.floor}:${message.draw}`, message.rate);
        done += 1;
        if (done % 50 === 0 || done === jobs.length) process.stderr.write(`${done}/${jobs.length} ${((Date.now() - started) / 1000).toFixed(0)} s\n`);
        if (done === jobs.length) resolve(undefined);
        feed();
      });
      worker.on('error', reject);
    }
  });
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const index = args.indexOf(`--${name}`);
    return index >= 0 ? Number(args[index + 1]) : fallback;
  };
  const to = option('to', 450);
  const seeds = option('seeds', SEEDS);
  const threads = option('threads', Math.max(1, Math.min(8, os.cpus().length)));
  const content = engine.buildContent(climbersData(loadData()));
  const floors = Array.from({ length: to }, (_, index) => index + 1);
  const plain = await measure(
    floors.map((floor) => ({ floor, draw: 0 })),
    threads,
    seeds,
  );
  const rates = new Map(floors.map((floor) => [floor, plain.get(`${floor}:0`)]));
  const found = findWalls(rates, content);
  // Each wall's draw: the first that is no wall, up to 12 draws.
  const tries = await measure(
    found.flatMap(({ floor }) => Array.from({ length: 12 }, (_, index) => ({ floor, draw: index + 1 }))),
    threads,
    seeds,
  );
  const rerolls = {};
  const name = (id) => content.monstersById[id].name;
  const groupOf = (floor, draw) =>
    engine
      .towerFloor(floor, withDraw(content, floor, draw))
      .encounter.members.map((member) => name(member.monsterId))
      .join(', ');
  for (const { floor, around } of found) {
    const draw = Array.from({ length: 12 }, (_, index) => index + 1).find((one) => !isWall(tries.get(`${floor}:${one}`), around));
    const before = rates.get(floor);
    const after = draw && tries.get(`${floor}:${draw}`);
    console.log(
      `piętro ${floor} (${engine.towerKind(floor, content)}, wspinacze na ${climbLevel(floor)}. poziomie): ${before.won}/${before.fights} wygranych przy medianie ${(around * 100).toFixed(0)}% wokół; ${groupOf(floor, 0)}` +
        (draw ? ` → losowanie ${draw}: ${after.won}/${after.fights}; ${groupOf(floor, draw)}` : ' → żadne z 12 losowań'),
    );
    if (draw) rerolls[floor] = draw;
  }
  if (args.includes('--rates')) for (const floor of floors) console.log(`${floor}\t${engine.towerKind(floor, content)}\t${rates.get(floor).won}/${rates.get(floor).fights}`);
  console.log(JSON.stringify({ rerolls }));
  if (args.includes('--write')) {
    const path = fileURLToPath(new URL('../data/towers.json', import.meta.url));
    const list = Object.entries(rerolls)
      .map(([floor, draw]) => `"${floor}": ${draw}`)
      .join(', ');
    writeFileSync(path, readFileSync(path, 'utf8').replace(/"rerolls": \{[^}]*\}/, list ? `"rerolls": { ${list} }` : '"rerolls": {}'));
    console.log('Zapisane w data/towers.json (floors.rerolls).');
  }
}

if (isMainThread) {
  if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
} else {
  const content = engine.buildContent(climbersData(loadData()));
  parentPort.on('message', (job) => {
    if (job === null) process.exit(0);
    parentPort.postMessage({ floor: job.floor, draw: job.draw, rate: floorRate(job.floor, job.draw, content, workerData.seeds) });
  });
  parentPort.postMessage({ ready: true });
}
