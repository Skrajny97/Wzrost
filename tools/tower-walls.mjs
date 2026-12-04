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
//   node tools/tower-walls.mjs --profiles strong --strong-seeds 12   one measure alone (no --write)
//
// How a floor is measured (floorRate): every path of every class (the
// class's three skills lead its three paths: 15 players) as the realistic
// player of tools/difficulty-sim.mjs, alone in the Wieża Solo, at the level
// whose median climb (the measurement of 1397 C, TARGETS) reaches MARGIN
// floors above the floor, so that the floor is about at the edge of its
// strength; `seeds` fights each, each with another draw of its gear, with
// the Encyklopedia's trophies of the floor's creatures whose land its level
// has reached. The floor's rate is the share of those fights won, its group
// as the plain draw gives it (no reroll), whatever the data says.
//
// A wall (isWall): won at most RATIO (a third) as often as the median floor
// of its kind around it (WINDOWS: the ordinary floors 10 floors either side,
// the elites' 40, the champions' 75, the bosses' 200; at least MIN_AROUND
// of them) and so seldom that luck alone would bring it less than once in
// 1 / ALPHA (the binomial tail at that median). A floor is judged only
// where its whole window was measured. Its reroll: the first draw (1, 2, …)
// whose group is no wall by the same measure, against the same median.
//
// Since 1485 B (4.12.2026; DECISIONS.md, „Wieże: ściany także dla
// najsilniejszych postaci”) every floor is measured twice (PROFILES): by the
// realistic player as above, and by the strongest players of today
// (bestPlayerOf in tools/difficulty-sim.mjs: divine and legendary gear +10
// with diamonds, every profession at 100) at their level, STRONG_LEVEL,
// STRONG_SEEDS fights a path. In that measure a floor is also a wall when at
// least STRONG_MANY of the 15 paths, each measured alone against its own
// median around, find it one (wallsOf): a floor that stops some forms for
// good, while the others pass it easily, is no wall on the average, and the
// climbs of those forms end there. A wall of any measure is drawn again,
// the first draw that is no wall in any measure, on the average or for its
// forms. STRONG_LEVEL is to grow with the strongest players, and the tool
// to run again then.
//
// A redraw keeps the epic materials (0.6.41; DECISIONS.md, the same
// section): when the plain group has creatures whose own material is epic,
// the draw is the first that is no wall and has such creatures too, and the
// first that is no wall only when none of the 12 has them. Without it the
// redraws of 1485 B took the epic-material creatures off ten floors, and the
// day's epic materials at level 400 fell below three times the legendary
// (test/loot-flow.test.js, the pyramid of 0.5.89).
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
import { GEAR_SETS, bestPlayerOf, playerOf } from './difficulty-sim.mjs';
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
// The level of the strongest players of today (1485 B, 4.12.2026: the
// moderator's (poz. 265) report of the Mistrz Łuku in the Wieże).
export const STRONG_LEVEL = 265;
export const MARGIN = 5;
export const RATIO = 1 / 3;
export const ALPHA = 0.001;
export const WINDOWS = { regular: 10, elite: 40, champion: 75, boss: 200 };
export const MIN_AROUND = { regular: 3, elite: 3, champion: 3, boss: 2 };
export const SEEDS = 4;
export const STRONG_SEEDS = 8;
// The paths a floor must stop to be a wall for its forms (1485 B): two of
// the strongest ones, whose climbs it ends (the Mistrz Łuku and the Prorok
// at 278). The realistic measure looks at the average alone, as the curve
// C of its climbs (1397 C, test/towers.test.js) was set with it: walls of
// five of its forms (floors 34, 55, 66 among them) drawn again lift the
// median climb at level 100 from curve C's 49 to 59. Its four fights a path
// tell little of one form alone besides.
export const STRONG_MANY = 2;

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

// The measures (1485 B): who climbs, at what level for each floor, how many
// fights a path, the fights' seed, and how many paths make a wall.
export const PROFILES = {
  realistic: { level: (floor) => climbLevel(floor), seeds: SEEDS, seed: 'walls', player: (classId, level, content, set, path) => playerOf('realistic', classId, level, content, set, path), many: Infinity },
  strong: { level: () => STRONG_LEVEL, seeds: STRONG_SEEDS, seed: 'walls:strong', player: bestPlayerOf, many: STRONG_MANY },
};

// The paths: each class's skills lead its paths, the first one the main.
export const paths = (content) => content.classes.flatMap((cls) => content.skills.filter((skill) => skill.classId === cls.id).map((skill, index) => [cls.id, index === 0 ? null : skill.id]));

const playersMade = new WeakMap();
function climber(content, profile, classId, path, level, set) {
  if (!playersMade.has(content)) playersMade.set(content, new Map());
  const made = playersMade.get(content);
  const key = `${profile}:${classId}:${path}:${level}:${set}`;
  if (!made.has(key)) made.set(key, PROFILES[profile].player(classId, level, content, set, path));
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

// Whether the group of floor `floor`, draw `draw`, has creatures whose own
// material is epic (towerMaterialOdds with the species' rarities alone).
export function hasEpic(floor, draw, content) {
  const own = { [content.rarities[0].id]: 1 };
  const members = engine.towerFloor(floor, withDraw(content, floor, draw)).encounter.members;
  return (engine.towerMaterialOdds(floor, members, withDraw(content, floor, draw), own).epic ?? 0) > 0;
}

// The fights won on floor `floor` with its group of draw `draw` by the
// climbers of a measure (`profile`, PROFILES), of all fought, and by each
// path (paths below) of its `seeds` fights: { won, fights, paths }.
export function floorRate(floor, draw, content, { profile = 'realistic', seeds = PROFILES[profile].seeds } = {}) {
  const { seed } = PROFILES[profile];
  const local = withDraw(content, floor, draw);
  const level = PROFILES[profile].level(floor);
  const plan = engine.towerFloor(floor, local);
  const trophy = content.encyclopedia.trophy.damage;
  const known = engine.towerMet(
    plan.encounter.members.map((member) => member.monsterId),
    level,
    content,
  );
  const trophies = Object.fromEntries(known.map((id) => [id, trophy]));
  const wins = paths(content).map(([classId, path]) => {
    let won = 0;
    for (let n = 0; n < seeds; n++) {
      const { character, equipped } = climber(content, profile, classId, path, level, n % GEAR_SETS);
      if (engine.towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `${seed}:${floor}:${classId}:${path}:${n}`, trophies }, local).tower.won) won += 1;
    }
    return won;
  });
  return { won: wins.reduce((sum, won) => sum + won, 0), fights: wins.length * seeds, paths: wins };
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

// Each path's own rates of the floors measured (rates of floorRate).
const pathRates = (rates, index) => new Map([...rates].map(([floor, rate]) => [floor, { won: rate.paths[index], fights: rate.fights / rate.paths.length }]));

// How many paths a floor's rate (`rate`, of floorRate) stops: a wall for
// each against its own median around (`arounds`).
export const formsStopped = (rate, arounds) => arounds.filter((around, index) => isWall({ won: rate.paths[index], fights: rate.fights / rate.paths.length }, around)).length;

// The walls of one measure (rates: a Map of each floor measured to its
// floorRate): on the average (findWalls), and for many forms (1485 B): the
// floors that at least `many` of the paths, each measured alone, find
// walls (findWalls on its own rates), [{ floor, forms }]; and `judge`,
// which tells of another rate of a floor (another draw of its group)
// whether it is a wall by this measure, against the same medians.
export function wallsOf(rates, content, many = STRONG_MANY) {
  const average = findWalls(rates, content);
  const averageWalls = new Set(average.map((wall) => wall.floor));
  const count = rates.values().next().value.paths.length;
  const own = Array.from({ length: count }, (_, index) => pathRates(rates, index));
  const ownWalls = own.map((one) => new Set(findWalls(one, content).map((wall) => wall.floor)));
  const manyForms = [...rates.keys()]
    .map((floor) => ({ floor, forms: ownWalls.filter((walls) => walls.has(floor)).length }))
    .filter((wall) => wall.forms >= many)
    .sort((a, b) => a.floor - b.floor);
  const judge = (floor) => {
    const around = average.find((wall) => wall.floor === floor)?.around ?? aroundRate(floor, rates, content, averageWalls);
    const arounds = own.map((one, index) => aroundRate(floor, one, content, ownWalls[index]));
    return (rate) => isWall(rate, around) || formsStopped(rate, arounds) >= many;
  };
  return { average, manyForms, judge };
}

// Runs `jobs` ({ profile, floor, draw }) on `threads` workers, `seeds`
// fights a path in each measure: their rates by "profile:floor:draw".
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
        results.set(`${message.profile}:${message.floor}:${message.draw}`, message.rate);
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
  const seeds = { realistic: option('seeds', SEEDS), strong: option('strong-seeds', STRONG_SEEDS) };
  const threads = option('threads', Math.max(1, Math.min(8, os.cpus().length)));
  const listed = args.indexOf('--profiles');
  const profiles = listed >= 0 ? args[listed + 1].split(',') : Object.keys(PROFILES);
  if (profiles.some((profile) => !(profile in PROFILES))) throw new Error(`--profiles: ${Object.keys(PROFILES).join(', ')}`);
  // The list written holds the walls of every measure, so it is written
  // only from all of them.
  if (args.includes('--write') && profiles.length < Object.keys(PROFILES).length) throw new Error('--write: only with every measure');
  const content = engine.buildContent(loadData());
  const floors = Array.from({ length: to }, (_, index) => index + 1);
  const plain = await measure(
    profiles.flatMap((profile) => floors.map((floor) => ({ profile, floor, draw: 0 }))),
    threads,
    seeds,
  );
  const measures = Object.fromEntries(
    profiles.map((profile) => {
      const rates = new Map(floors.map((floor) => [floor, plain.get(`${profile}:${floor}:0`)]));
      return [profile, { rates, ...wallsOf(rates, content, PROFILES[profile].many) }];
    }),
  );
  // The walls of any measure, each with what found it.
  const found = new Map();
  const note = (floor, why) => found.set(floor, [...(found.get(floor) ?? []), why]);
  for (const profile of profiles) {
    for (const { floor, around } of measures[profile].average) note(floor, `${profile}: średnio przy medianie ${(around * 100).toFixed(0)}% wokół`);
    for (const { floor, forms } of measures[profile].manyForms) note(floor, `${profile}: ściana dla ${forms} z 15 ścieżek`);
  }
  const walls = [...found.keys()].sort((a, b) => a - b);
  // Each wall's draw: the first that is no wall in any measure, up to 12 draws.
  const draws = Array.from({ length: 12 }, (_, index) => index + 1);
  const tries = await measure(
    walls.flatMap((floor) => profiles.flatMap((profile) => draws.map((draw) => ({ profile, floor, draw })))),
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
  const rateText = (floor, rate) => profiles.map((profile) => `${profile} ${PROFILES[profile].level(floor)}. poz. ${rate(profile).won}/${rate(profile).fights}`).join(', ');
  for (const floor of walls) {
    const judges = Object.fromEntries(profiles.map((profile) => [profile, measures[profile].judge(floor)]));
    const fit = draws.filter((one) => profiles.every((profile) => !judges[profile](tries.get(`${profile}:${floor}:${one}`))));
    const draw = (hasEpic(floor, 0, content) && fit.find((one) => hasEpic(floor, one, content))) || fit[0];
    console.log(
      `piętro ${floor} (${engine.towerKind(floor, content)}; ${found.get(floor).join('; ')}): ${rateText(floor, (profile) => measures[profile].rates.get(floor))}; ${groupOf(floor, 0)}` +
        (draw ? `\n  → losowanie ${draw}: ${rateText(floor, (profile) => tries.get(`${profile}:${floor}:${draw}`))}; ${groupOf(floor, draw)}` : '\n  → żadne z 12 losowań'),
    );
    if (draw) rerolls[floor] = draw;
  }
  if (args.includes('--rates')) {
    for (const floor of floors) console.log(`${floor}\t${engine.towerKind(floor, content)}\t${profiles.map((profile) => `${measures[profile].rates.get(floor).won}/${measures[profile].rates.get(floor).fights}`).join('\t')}`);
  }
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
  const content = engine.buildContent(loadData());
  parentPort.on('message', (job) => {
    if (job === null) process.exit(0);
    parentPort.postMessage({ ...job, rate: floorRate(job.floor, job.draw, content, { profile: job.profile, seeds: workerData.seeds[job.profile] }) });
  });
  parentPort.postMessage({ ready: true });
}
