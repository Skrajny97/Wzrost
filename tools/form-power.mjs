// How much a form's skills and trait make a character stronger than its
// numbers alone say, for the Moc (src/engine/preview.js, exactPower; the
// author, 23.12.2026: „żeby w nim wszystko działało i Moc też się dobrze
// liczyła”). The Moc counts the damage, the HP and what guards them; what a
// form does with them it cannot see: an Arkanista's weapon hits weaker than
// its class's, as its summons do the work, so its Moc fell at the evolution.
//
// Each form's realistic player (tools/difficulty-sim.mjs) stands against
// its own plain copy, the same character without the skills and the trait:
//   - in duels, the copy's damage and HP raised until it wins half of them;
//   - alone on explorations, the creatures raised until it falls half of the
//     time, itself and the copy.
// The middle of both is the form's number in data/form-power.json (`forms`):
// 1.5 is a character half again as strong as its numbers alone say. The
// classes before the first evolution are measured the same way, the middle
// of the three lines of each (`classes`), so a class and its forms stand on
// one yardstick. Beside each form, how much the Moc of one and the same
// character grows at the evolution from the form, or the class, before.
//
//   node tools/form-power.mjs             every form
//   STAGE=3 node tools/form-power.mjs     the forms of one stage
//   node tools/form-power.mjs --write     all of them, into the data
//
// Run it with --write after every change of the forms' balance;
// test/form-power.test.js tells when the numbers are out of date.

import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { playerOf } from './difficulty-sim.mjs';
import { evolvedSkills } from './evolution-sim.mjs';
import { areaForLevel } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const FILE = new URL('../data/form-power.json', import.meta.url);
// The character levels each stage is measured at.
const LEVELS = [[30, 45], [62, 85], [118, 155], [222, 262], [295, 330], [390, 430]];
const PLAIN = { kind: 'none', params: {} };
const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;

function games() {
  const plain = (data) => {
    for (const form of data.evolutions.evolutions) form.trait = { ...form.trait, ...PLAIN };
    return data;
  };
  // The creatures `step` tenths stronger, in both what they strike and stand.
  const stronger = (step, bare) => {
    const data = bare ? plain(loadData()) : loadData();
    const times = 0.3 * 1.1 ** step;
    data.balance.challenge.strength = { ...data.balance.challenge.strength, fromLevel: 1, damage: times, hp: times };
    return engine.buildContent(data);
  };
  const kept = new Map();
  return {
    content: engine.buildContent(loadData()),
    bare: engine.buildContent(plain(loadData())),
    stronger: (step, bare) => {
      const key = `${step}:${bare}`;
      if (!kept.has(key)) kept.set(key, stronger(step, bare));
      return kept.get(key);
    },
  };
}

const stageOf = (form) => form?.stage ?? 0;
const firstOf = (form, content) => (form.from ? firstOf(content.evolutionsById[form.from], content) : form);
// The player of a path at a level, as the form it is there; null when it is another.
export function playerAs({ classId, path, formId }, level, set, content) {
  const { character, equipped } = playerOf('realistic', classId, level, content, set, path);
  return (character.evolution ?? null) === formId ? { character, equipped, name: 'x' } : null;
}
// The Moc by the numbers alone, the mana shield among them.
export const numbers = (player, content) =>
  engine.exactPower({ ...engine.combatValues(player.character, engine.powerGear(player.equipped, content), content), form: 1 }, content);

// How many times stronger its plain copy has to be to win half of the duels.
function inDuels(player, copy, seed, { content, bare }) {
  const { level } = player.character;
  const tempo = engine.duelTempo(level, level, content);
  const { maxMoves, drawMargin } = engine.arenaRules(content).duel;
  const full = (id, side) => engine.duelist(player, id, side, tempo, content);
  const plain = (id, side, times) => {
    const unit = engine.duelist(copy, id, side, tempo, bare);
    return { ...unit, damageScale: unit.damageScale * times, maxHp: Math.round(unit.maxHp * times), hp: Math.round(unit.maxHp * times) };
  };
  const wins = (times) => {
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      for (const first of [true, false]) {
        const ally = first ? full('a0', 'ally') : plain('a0', 'ally', times);
        const enemy = first ? plain('e0', 'enemy', times) : full('e0', 'enemy');
        const fight = engine.simulateFight({ allies: [ally], enemies: [enemy], rng: engine.createRng(`${seed}:${i}`), content, record: false, maxActions: maxMoves, duel: engine.duelRules(content) });
        const ahead = fight.won === null ? engine.judgeShare(fight, [ally]) - engine.judgeShare(fight, [enemy]) : fight.won ? 1 : -1;
        const won = Math.abs(ahead) <= drawMargin ? 0.5 : ahead > 0 ? 1 : 0;
        sum += first ? won : 1 - won;
      }
    }
    return sum / 16;
  };
  let [low, high] = [0.5, 16];
  for (let i = 0; i < 9; i++) {
    const middle = Math.sqrt(low * high);
    if (wins(middle) >= 0.5) low = middle;
    else high = middle;
  }
  return Math.sqrt(low * high);
}

// How many tenths stronger the creatures of its place may be before it falls
// half of the time, alone on two-hour explorations.
function onExplorations(player, seed, bare, { stronger }) {
  const stands = (step) => {
    const game = stronger(step, bare);
    const area = areaForLevel(player.character.level, game);
    const place = game.areasById[area.id] ? game : { ...game, areasById: { ...game.areasById, [area.id]: area } };
    const hp = engine.playerCombatant(player, game).maxHp;
    let stood = 0;
    for (let i = 0; i < 6; i++) if (engine.simulateHunt({ ...player, hp, areaId: area.id, minutes: 120, seed: `${seed}:${i}` }, place).result !== 'fainted') stood += 1;
    return stood >= 3;
  };
  let [low, high] = [0, 60];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (stands(middle)) low = middle;
    else high = middle;
  }
  return low;
}

export function measure(job, game = games(), sets = 2) {
  const found = [];
  for (const level of LEVELS[job.stage]) {
    for (let set = 0; set < sets; set++) {
      const player = playerAs(job, level, set, game.content);
      if (!player) continue;
      const copy = { ...player, character: { ...player.character, skills: {} } };
      const by = numbers(copy, game.bare) / numbers(player, game.content);
      // A draw of its own for each form: the same few for all would decide
      // for all alike.
      const seed = `${job.formId ?? job.path}:${level}:${set}`;
      const duels = by * inDuels(player, copy, seed, game);
      const alone = by * 1.1 ** (onExplorations(player, seed, false, game) - onExplorations(copy, seed, true, game));
      found.push([duels, alone]);
    }
  }
  if (found.length === 0) throw new Error(`${job.formId ?? job.path}: no player of it at the levels of its stage`);
  const [duels, alone] = [0, 1].map((at) => mean(found.map((one) => one[at])));
  return { duels, alone, both: Math.sqrt(duels * alone) };
}

export function jobsOf(content) {
  return [
    ...content.skills.filter((skill) => !skill.evolution).map((skill) => ({ stage: 0, classId: skill.classId, path: skill.id, formId: null, name: skill.path })),
    ...content.evolutions.map((form) => ({ stage: stageOf(form), classId: form.classId, path: firstOf(form, content).path, formId: form.id, name: form.name })),
  ];
}

// How many times the numbers alone of one and the same character are, as the
// form over the one before it, at the class level the form opens at.
export function atEvolution(form, content) {
  const from = content.balance.progression.classEvolutionLevels[form.stage - 1];
  const path = firstOf(form, content).path;
  let level = 1;
  while (playerOf('realistic', form.classId, level, content, 0, path).character.classLevel < from) level += 1;
  const as = (base, id, classLevel) => {
    const own = content.skills.filter((skill) => skill.classId === form.classId && !skill.evolution).map((skill) => skill.id);
    const skills = id ? evolvedSkills(content.evolutionsById[id], classLevel, content) : Object.fromEntries([path, own.find((one) => one !== path)].map((one) => [one, content.balance.skills.maxLevel]));
    const character = { ...base.character, classLevel, evolution: id, points: {}, skills };
    return { character: { ...character, points: engine.autoDistribute(character, content) }, equipped: base.equipped, name: 'x' };
  };
  return mean([0, 1, 2].map((set) => {
    const base = playerOf('realistic', form.classId, level, content, set, path);
    return numbers(as(base, form.id, from), content) / numbers(as(base, form.from ?? null, from - 1), content);
  }));
}

if (!isMainThread && workerData?.formPower) {
  const game = games();
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    parentPort.postMessage({ job, ...measure(job, game, workerData.sets) });
  });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes('--write');
  const content = engine.buildContent(loadData());
  const stage = process.env.STAGE === undefined || write ? null : Number(process.env.STAGE);
  const jobs = jobsOf(content).filter((job) => stage === null || job.stage === stage || job.stage === 0);
  const found = new Map();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(Number(process.env.THREADS ?? availableParallelism()), jobs.length) }, () => new Promise((done, broken) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { formPower: true, sets: Number(process.env.SETS ?? 2) } });
    const give = () => worker.postMessage(next < jobs.length ? jobs[next++] : null);
    worker.on('message', ({ job, ...result }) => {
      found.set(job.formId ?? job.path, result);
      give();
    });
    worker.on('error', broken);
    worker.on('exit', done);
    give();
  })));
  const hundredth = (value) => Math.round(100 * value) / 100;
  const classes = Object.fromEntries(content.classes.map((cls) => [cls.id, hundredth(mean(jobs.filter((job) => job.stage === 0 && job.classId === cls.id).map((job) => found.get(job.path).both)))]));
  const forms = Object.fromEntries(jobs.filter((job) => job.formId).map((job) => [job.formId, hundredth(found.get(job.formId).both)]));
  console.log(`Klasy przed ewolucją: ${content.classes.map((cls) => `${cls.name} ${classes[cls.id].toFixed(2)}`).join(', ')}`);
  for (const job of jobs.filter((one) => one.formId)) {
    const form = content.evolutionsById[job.formId];
    const before = form.from ? (forms[form.from] ?? content.formPower[form.from] ?? 1) : classes[form.classId];
    const { duels, alone } = found.get(job.formId);
    console.log(`  ${job.stage} ${job.name.padEnd(20)} ${forms[job.formId].toFixed(2)}  (pojedynki ${duels.toFixed(2)}, samotnie ${alone.toFixed(2)})  Moc przy ewolucji ×${((atEvolution(form, content) * forms[job.formId]) / before).toFixed(2)}`);
  }
  if (write) {
    const was = JSON.parse(readFileSync(FILE, 'utf8'));
    writeFileSync(FILE, `${JSON.stringify({ ...was, classes, forms }, null, 2)}\n`);
    console.log('Zapisane w data/form-power.json.');
  }
}
