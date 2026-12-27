// The spread of the free points „Rozdaj według klasy” (`autoPoints`), form by
// form (the author, 23.12.2026, of a player's question why the Arcydruid has
// no dot by Mądrość: „to nie powinien Arcydruid robic głównie Intelekt i
// Madrosc zeby przywolance bily jak najmocniej i wytrzymywaly jak
// najwiecej?”). For a line of forms (LINE, its class and its first form's
// path: „mage:2”) every spread of ten parts over at most four of the stats
// the line lives by (ownStatsOf), the main one always among them, on the same
// characters in the same gear:
//   Solo, Przymierzy   the share of the floors won around the highest one
//                      today's spread climbs to;
//   wyprawy            alone and with two companions, against creatures as
//                      strong as those that fell the character with today's
//                      spread half of the time: the HP left, a faint as none;
//   pojedynki          the share won against every form of the stage in the
//                      same gear, spread as today;
//   boss               the damage of one attack on the Brama's bosses,
//                      against today's.
// First all of the spreads on a few characters, then the best eight and
// today's on more of them. ROSTER=real: the live characters of the stage, as
// every form of it in their own gear (tools/forms-after.mjs), the fourth and
// fifth stage those of the third with their class level raised;
// ROSTER=model: the realistic players of tools/difficulty-sim.mjs.
// STANDINGS=<stage>: what the spreads PROPOSED below do to the order of the
// forms: every form of the stage with today's spread and then with the one
// proposed, all of them at once: the highest floor of both Wieże, how much
// stronger creatures it stands, the duels won against the others, the
// boss's damage against the stage's mean.
// Only reads. The repository and its logs are public: only spreads, forms and
// means over at least 3 characters. An error says only where it was.
// Run by .github/workflows/spread-census.yml.

import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { companionsOf, playerOf } from './difficulty-sim.mjs';
import { evolvedSkills } from './evolution-sim.mjs';
import { areaForLevel } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const LINE = process.env.LINE ?? 'mage:2';
const ROSTER = process.env.ROSTER ?? 'model';
const FEW = Number(process.env.FEW ?? 3);
const MANY = Number(process.env.MANY ?? 9);
const BEST = Number(process.env.BEST ?? 8);
const STAGES = (process.env.STAGES ?? '1,2,3,4,5').split(',').map(Number);
// LIST=1: only the spreads that came out best in the first run, on MANY
// characters with other fights (SALT), and the class before its evolution
// (stage 0) beside them.
const LIST = process.env.LIST === '1';
const SALT = process.env.SALT ?? '';
const LETTERS = { S: 'strength', Z: 'dexterity', V: 'vitality', E: 'endurance', I: 'intellect', M: 'wisdom', P: 'perception', W: 'will' };
const QUICK = 'Z8V2 Z7V3 Z7V2P1 Z6V3P1 Z6V2P2 Z5V3P2 Z6V4 Z8V1P1 Z5V5 I8V2 I7V3 I7V2P1 I6V3P1 I6V4 I5V3P2 I8V1P1';
const LISTED = {
  'warrior:0': 'S8V2 S7V3 S6V4 S5V5 S6V3W1 S5V4W1 S5V3E1W1 S4V6 S4V4E1W1 S6V2E1W1',
  'warrior:1': 'S8V2 S7V3 S6V4 S7Z1V2 S6Z2V2 S6Z1V3 S5Z2V3 S5Z1V4 S4Z2V4 S5Z1V3E1 S5V5',
  'warrior:2': 'S8V2 S7V3 S6V4 S5V5 S6V3W1 S5V4W1 S5V4E1 S5V3E1W1 S4V6 S4V4E1W1 S6V3E1',
  'archer:0': QUICK,
  'archer:1': QUICK,
  'archer:2': 'S8V2 S7V3 S6V4 S6V3P1 S5V3P2 S5V4P1 S4V3P3 S5V5 S6V2P2 S7V2P1',
  'cleric:0': 'I6V4 I5V4M1 I5V3M2 I4V4M2 I4V5M1 I4V3E1M2 I3V5M2 I3V4M3 I3V4E1M2 I4V6 I3V6M1',
  'cleric:1': 'I7V3 I6V4 I6V3M1 I5V3M2 I5V4M1 I4V4M2 S5V3M2 S5V4M1 S4V4M2 S4V5M1 S3V5M2 S3V4M3 S4V3E1M2 S3V4E1M2 S6V4',
  'cleric:2': 'I6V4 I5V4M1 I5V3M2 I4V4M2 I4V3M3 I3V5M2 I3V4M3 I3V3M4 I2V5M3 I2V4M4 I3V4E1M2 I2V4E1M3',
  'mage:0': 'I7V3 I6V3M1 I5V3M2 I5V2M3 I4V4M2 I4V3M3 I4V2M4 I3V4M3 I3V3M4 I5V1M4 I2V3M5 I6V4',
  'mage:1': 'I7V3 I6V3M1 I5V3M2 I5V2M3 I4V4M2 I4V3M3 I4V2M4 I3V4M3 I3V3M4 I5V1M4 I2V3M5 I6V4',
  'mage:2': 'I7V3 I6V3M1 I5V3M2 I5V2M3 I4V4M2 I4V3M3 I4V2M4 I3V4M3 I3V3M4 I5V1M4 I2V3M5 I6V4',
  'shadow:0': QUICK,
  'shadow:1': QUICK,
  'shadow:2': QUICK,
};
// The classes before their evolution, where a point of Witalność is worth
// the most.
const FIRST = {
  warrior: 'S5V5 S4V6 S4V5E1 S4V5W1 S3V6E1 S3V7 S3V5E1W1 S4V4E1W1 S3V4E2W1',
  archer: 'Z5V5 Z4V6 Z6V4 Z3V7 Z4V5P1 Z3V6P1 Z5V4P1',
  mage: 'I5V5 I4V6 I6V4 I3V7 I4V5W1 I4V5M1 I5V4W1 I3V5W2 I3V6W1 I3V6M1',
  cleric: 'I3V6M1 I4V6 I5V5 I3V7 I2V7M1 I4V5M1 I3V5M2 I3V5E1M1 I2V6M2',
  shadow: 'Z5V5 Z4V6 Z6V4 Z3V7 Z4V5P1 Z3V6P1 Z5V4P1',
};
const spreadOf = (text) => Object.fromEntries([...text.matchAll(/([A-Z])(\d+)/g)].map(([, letter, part]) => [LETTERS[letter], Number(part)]));
// The spreads proposed: by a line's first form, or the form a line has its
// own from; none stays as today. `best`: near the best of each line, without
// a form that loses by it; `mild`: only the lines whose spread of today is
// clearly worse than it could be, by the smallest change.
const PROPOSED = {
  best: {
    barbarian: 'S7V3', guardian: 'S6V4',
    sniper: 'Z7V2P1', 'storm-archer': 'I7V2P1',
    elementalist: 'I4V4M2', 'ice-lord': 'I4V4M2', arcanist: 'I4V4M2',
    healer: 'I4V4M2', inquisitor: 'I6V3M1',
    assassin: 'Z7V2P1', poisoner: 'Z7V3', necromancer: 'I7V2P1', 'night-dancer': 'Z7V2P1',
  },
  mild: {
    barbarian: 'S5V3E1W1', guardian: 'S5V3E1W1',
    elementalist: 'I4V4M2', 'ice-lord': 'I4V4M2', arcanist: 'I4V4M2',
    inquisitor: 'I4V4M2', poisoner: 'Z6V4',
  },
};
const proposedFor = (formId, which) => {
  for (let form = content.evolutionsById[formId]; form; form = form.from ? content.evolutionsById[form.from] : null) {
    if (PROPOSED[which]?.[form.id]) return spreadOf(PROPOSED[which][form.id]);
    // A form that hits with another stat has its own spread from there.
    if (form.autoPoints) return null;
  }
  return null;
};
const listed = (line, main, own, early = false) =>
  (early ? FIRST[line.split(':')[0]] : LISTED[line]).split(' ').map(spreadOf).filter((weights) => Object.keys(weights)[0] === main && Object.keys(weights).every((stat) => own.includes(stat)));
const LEAST = 3;
const DAY = 24 * 3600000;

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const content = engine.buildContent(loadData());
const stageOf = (formId) => {
  let stage = 0;
  for (let form = formId ? content.evolutionsById[formId] : null; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
const formsAt = (stage) => content.evolutions.filter((form) => stageOf(form.id) === stage).map((form) => form.id);

// --- A character as a form, its points spread by `weights` ----------------

const orderOf = (key) => {
  const auto = engine.autoPointsOf(key, content);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
function spreadBy(character, weights) {
  if (!weights) return;
  const all = Object.values(character.points).reduce((sum, one) => sum + one, 0);
  const parts = Object.values(weights).reduce((sum, one) => sum + one, 0);
  character.points = Object.fromEntries(Object.entries(weights).map(([id, part]) => [id, Math.floor((all * part) / parts)]));
  const first = Object.keys(weights)[0];
  character.points[first] += all - Object.values(character.points).reduce((sum, one) => sum + one, 0);
}
// A class before its evolution: the realistic player of its level.
const BEFORE = 'class:';
function before(classId, { level, set }, weights) {
  const one = playerOf('realistic', classId, level, content, set);
  const character = { ...one.character, points: { ...one.character.points } };
  spreadBy(character, weights);
  return { character, equipped: one.equipped, name: 'x' };
}
function asForm(fighter, formId, classLevel, weights = null) {
  if (formId.startsWith(BEFORE)) return before(formId.slice(BEFORE.length), fighter, weights);
  const { character: own, equipped } = fighter;
  const form = content.evolutionsById[formId];
  const key = engine.gearKey(form.classId, form.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content)), orderOf(key)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  const character = { ...own, classId: form.classId, evolution: form.id, classLevel, position: content.classesById[form.classId].position, skills: evolvedSkills(form, classLevel, content), points: {} };
  character.points = engine.autoDistribute(character, content);
  spreadBy(character, weights);
  return {
    character,
    name: 'x',
    equipped: equipped.map((item) => {
      const made = engine.regearItem(item, key, content) ?? item;
      return { ...made, affixes: (made.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) };
    }),
  };
}

// --- The measures ------------------------------------------------------------

const champion = (floor) => engine.towerFloor(floor, content).encounter.champion === true;
const enter = (one, floor, seed, partners) => engine.towerFight({ character: one.character, equipped: one.equipped, name: 'x', floor, seed, ...(partners.length > 0 && { partners }) }, content).result === 'success';
function climb(one, set, partners) {
  const wins = (floor) => {
    for (let attempt = 0; attempt < (champion(floor) ? 6 : 2); attempt++) if (enter(one, floor, `${SALT}tower:${set}:${floor}:${attempt}`, partners)) return true;
    return false;
  };
  let floor = Math.max(1, one.character.level - 40 - content.towers.firstFloorLevel + 1);
  while (floor > 1 && (champion(floor) || !wins(floor))) floor = Math.max(1, floor - 7);
  let top = floor;
  while (top < floor + 700 && wins(top)) top += 1;
  return top - 1;
}
// Ordinary floors around `top`, `count` of them.
function around(top, count) {
  const found = [];
  for (let step = 0; found.length < count && step < 200; step++) {
    const floor = top + (step % 2 ? (step + 1) / 2 : -step / 2);
    if (floor >= 1 && !champion(floor)) found.push(floor);
  }
  return found;
}
// The game with every creature `k` steps of a tenth stronger, by its own
// numbers (data/monsters.json).
const harder = new Map();
function stronger(k) {
  if (!harder.has(k)) {
    const data = loadData();
    const by = 0.3 * 1.1 ** k;
    for (const monster of data.monsters) {
      monster.hpFactor *= by;
      for (const one of [monster, ...(monster.shapes ?? [])]) if (one.attack) one.attack.damageFactor *= by;
    }
    if (harder.size > 40) harder.clear();
    harder.set(k, engine.buildContent(data));
  }
  return harder.get(k);
}
function explore(one, k, seed, companions) {
  const game = stronger(k);
  const area = areaForLevel(one.character.level, game);
  const place = game.areasById[area.id] ? game : { ...game, areasById: { ...game.areasById, [area.id]: area } };
  const hp = engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'x' }, game).maxHp;
  const hunt = engine.simulateHunt({ character: one.character, equipped: one.equipped, hp, name: 'x', areaId: area.id, minutes: 240, seed, companions }, place);
  return hunt.result === 'fainted' ? 0 : hunt.hpEnd / hunt.maxHp;
}
function hardest(one, tag, companions) {
  let [low, high] = [0, 36];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    const stood = [0, 1, 2, 3].filter((at) => explore(one, middle, `${tag}:${at}`, companions) > 0).length;
    if (stood >= 2) low = middle;
    else high = middle;
  }
  return low;
}
function bosses() {
  const found = new Map();
  for (const area of content.areas) if (area.elite && !found.has(area.elite)) found.set(area.elite, { monsterId: area.elite, areaId: area.id });
  return [...found.values()].filter((_, index) => index % 3 === 0);
}
const SCORE = { win: 1, draw: 0.5, loss: 0 };

// One character as one form: today's marks, then each spread by them.
function measure({ fighter, index, form, classLevel, spreads, whole }) {
  const now = asForm(fighter, form, classLevel);
  const early = form.startsWith(BEFORE);
  const stage = early ? 0 : stageOf(form);
  const mates = ['warrior', 'archer'].map((classId, at) => {
    if (early) return asForm(fighter, BEFORE + classId, classLevel);
    const own = formsAt(stage).filter((id) => content.evolutionsById[id].classId === classId);
    return asForm(fighter, own[at === 0 ? own.length - 1 : 0], classLevel);
  });
  const rivals = (early ? content.classes.map((one) => BEFORE + one.id) : formsAt(stage)).filter((id) => id !== form).map((id) => asForm(fighter, id, classLevel));
  const plan = playerOf('realistic', now.character.classId, Math.max(30, now.character.level), content, 0).plan;
  const companions = companionsOf(plan, now.character.level, index, content);
  const floors = around(climb(now, index, []), whole ? 24 : 14);
  const high = whole ? around(climb(now, index, mates), 16) : [];
  const alone = hardest(now, `${SALT}lone:${index}`, []);
  const together = whole ? hardest(now, `${SALT}team:${index}`, companions) : 0;
  const foes = whole ? bosses() : bosses().slice(0, 4);
  const marks = (one) => ({
    solo: mean(floors.map((floor, at) => (enter(one, floor, `${SALT}window:${index}:${floor}:${at}`, []) ? 1 : 0))),
    ...(whole && { party: mean(high.map((floor, at) => (enter(one, floor, `${SALT}window:${index}:${floor}:${at}`, mates) ? 1 : 0))) }),
    lone: mean(Array.from({ length: whole ? 12 : 6 }, (_, at) => explore(one, alone, `${SALT}lone:${index}:${at}`, []))),
    ...(whole && { team: mean(Array.from({ length: 10 }, (_, at) => explore(one, together, `${SALT}team:${index}:${at}`, companions))) }),
    duels: mean(rivals.flatMap((rival, at) => Array.from({ length: early ? 6 : LIST ? 2 : 1 }, (_, time) => [
      SCORE[engine.arenaDuel({ attacker: one, defender: rival, seed: `${SALT}spread:${index}:${at}:${time}` }, content, { record: false }).result],
      1 - SCORE[engine.arenaDuel({ attacker: rival, defender: one, seed: `${SALT}spread:${index}:${at}:${time}:d` }, content, { record: false }).result],
    ]).flat())),
    boss: mean(foes.map((boss, at) => engine.guildBeastFight({ character: one.character, equipped: one.equipped, name: 'x', beast: { ...boss, level: one.character.level, hp: 1e12, maxHp: 1e12 }, seed: `${SALT}boss:${index}:${at}` }, content).damage)),
  });
  const today = marks(now);
  return spreads.map((weights) => {
    const own = marks(asForm(fighter, form, classLevel, weights));
    return Object.fromEntries(Object.entries(own).map(([key, value]) => [key, key === 'boss' ? value / today.boss - 1 : value - today[key]]));
  });
}

// One character as one form among the others of its stage, all with today's
// spreads or all with those proposed.
function stand({ fighter, index, form, classLevel, proposed }) {
  const by = (id) => proposedFor(id, proposed);
  const one = asForm(fighter, form, classLevel, by(form));
  const stage = stageOf(form);
  const mates = ['warrior', 'archer'].map((classId, at) => {
    const own = formsAt(stage).filter((id) => content.evolutionsById[id].classId === classId);
    return asForm(fighter, own[at === 0 ? own.length - 1 : 0], classLevel);
  });
  const plan = playerOf('realistic', one.character.classId, Math.max(30, one.character.level), content, 0).plan;
  const companions = companionsOf(plan, one.character.level, index, content);
  const twice = (measured) => mean([0, 1, 2].map(measured));
  return {
    solo: twice((at) => climb(one, `${index}:${at}`, [])),
    party: twice((at) => climb(one, `${index}:${at}`, mates)),
    lone: twice((at) => hardest(one, `lone:${index}:${at}`, [])),
    team: twice((at) => hardest(one, `team:${index}:${at}`, companions)),
    duels: mean(formsAt(stage).filter((id) => id !== form).flatMap((id) => {
      const rival = asForm(fighter, id, classLevel, by(id));
      return [0, 1, 2].flatMap((at) => [
        SCORE[engine.arenaDuel({ attacker: one, defender: rival, seed: `stand:${index}:${at}` }, content, { record: false }).result],
        1 - SCORE[engine.arenaDuel({ attacker: rival, defender: one, seed: `stand:${index}:${at}:d` }, content, { record: false }).result],
      ]);
    })),
    boss: mean(bosses().map((boss, at) => engine.guildBeastFight({ character: one.character, equipped: one.equipped, name: 'x', beast: { ...boss, level: one.character.level, hp: 1e12, maxHp: 1e12 }, seed: `boss:${index}:${at}` }, content).damage)),
  };
}

if (!isMainThread) {
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    try {
      parentPort.postMessage({ key: job.key, out: job.stand ? stand(job) : measure(job) });
    } catch (error) {
      const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
      parentPort.postMessage({ key: job.key, failed: places.slice(0, 5).join(', ') });
    }
  });
}

async function run(jobs) {
  const out = new Map();
  let failed = null;
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(Number(process.env.THREADS ?? availableParallelism()), jobs.length)) }, () => new Promise((done, broken) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: {} });
      const give = () => worker.postMessage(next < jobs.length ? { ...jobs[next], key: next++ } : null);
      worker.on('message', ({ key, out: result, failed: places }) => {
        if (places !== undefined) failed ??= places;
        else out.set(key, result);
        give();
      });
      worker.on('error', broken);
      worker.on('exit', done);
      give();
    })),
  );
  if (failed !== null) console.log(`  (błąd w: ${failed})`);
  return jobs.map((_, index) => out.get(index));
}

// --- The spreads tried ---------------------------------------------------------

const SHORT = { strength: 'Sił', dexterity: 'Zr', vitality: 'Wit', endurance: 'Wyt', intellect: 'Int', wisdom: 'Mąd', perception: 'Per', will: 'Wol' };
const words = (weights) => Object.entries(weights).filter(([, part]) => part > 0).map(([id, part]) => `${SHORT[id]} ${part}`).join(' ');
// Ten parts over at most four of `own`, `main` first with 2 to 8, Witalność
// at most 7, any other at most 7 (over four stats in steps that end in ten).
function spreadsOver(own, main) {
  const rest = own.filter((id) => id !== main);
  const found = [];
  const give = (at, left, taken) => {
    if (at === rest.length) {
      if (left === 0 && Object.values(taken).filter((part) => part > 0).length <= 4) found.push({ ...taken });
      return;
    }
    for (let part = 0; part <= Math.min(left, 7); part++) give(at + 1, left - part, { ...taken, [rest[at]]: part });
  };
  for (let part = 2; part <= 8; part++) give(0, 10 - part, { [main]: part });
  return found;
}

async function standings(stage, roster) {
  const forms = formsAt(stage);
  const people = roster(stage, MANY);
  const rows = {};
  for (const proposed of ['today', 'best', 'mild']) {
    const jobs = forms.flatMap((form) => people.map(({ fighter, classLevel }, index) => ({ stand: true, fighter, index, form, classLevel, proposed })));
    const out = await run(jobs);
    const boss = people.map((_, index) => mean(jobs.flatMap((job, at) => (job.index === index && out[at] ? [out[at].boss] : []))));
    for (const form of forms) {
      const own = jobs.flatMap((job, at) => (job.form === form && out[at] ? [{ ...out[at], boss: out[at].boss / boss[job.index] }] : []));
      if (own.length >= LEAST) (rows[form] ??= []).push(Object.fromEntries(Object.keys(own[0]).map((key) => [key, mean(own.map((one) => one[key]))])));
    }
  }
  console.log(`=== układ form ${ROSTER}, etap ${stage}, ${people.length} postaci: dziś -> podziały bliskie najlepszym -> łagodna zmiana, wszystkie formy naraz`);
  const NAMES = [['solo', 'Solo piętro', 1, 0], ['party', 'Przymierzy', 1, 0], ['lone', 'samotnie (stopnie po 10%)', 1, 1], ['team', 'z towarzyszami', 1, 1], ['duels', 'pojedynki %', 100, 0], ['boss', 'boss ×', 1, 2]];
  for (const form of forms) {
    if (!rows[form]) continue;
    const own = ['best', 'mild'].map((which) => proposedFor(form, which)).map((one) => (one ? words(one) : '-')).join(' / ');
    console.log(`  ${content.evolutionsById[form].name.padEnd(20)} ${own.padEnd(40)} ${NAMES.map(([key, label, times, digits]) => `${label} ${rows[form].map((one) => (times * one[key]).toFixed(digits)).join('->')}`).join(' | ')}`);
  }
  const apart = (values) => Math.sqrt(mean(values.map((value) => (value - mean(values)) ** 2)));
  console.log(`  rozrzut form: ${NAMES.map(([key, label, times, digits]) => `${label} ${[0, 1, 2].map((at) => (times * apart(Object.values(rows).map((row) => row[at][key]))).toFixed(digits + 1)).join('->')}`).join(' | ')}`);
}

async function main() {
  const [classId, which] = LINE.split(':');
  const first = content.evolutions.filter((form) => form.classId === classId && !form.from)[Number(which)];
  const line = [];
  for (let form = first; form; form = content.evolutions.find((other) => other.from === form.id)) line.push(form.id);
  const started = performance.now();
  const people = ROSTER === 'real' ? await live() : [];
  const LIFTED = { 4: 350, 5: 450 };
  const LEVELS = { 0: [12, 20, 28, 36, 46], 1: [58, 66, 80], 2: [108, 126, 150], 3: [205, 232, 262], 4: [288, 305, 330], 5: [385, 410, 440] };
  const roster = (stage, count) => {
    if (stage === 0) return LEVELS[0].flatMap((level) => Array.from({ length: Math.ceil(count / 5) }, (_, set) => ({ fighter: { level, set }, classLevel: level })));
    if (ROSTER !== 'real') {
      return LEVELS[stage].flatMap((level) => Array.from({ length: Math.ceil(count / 3) }, (_, set) => ({ level, set }))).sort((a, b) => a.set - b.set).slice(0, count).map(({ level, set }) => {
        const one = playerOf('realistic', classId, level, content, set, first.path);
        return { fighter: { character: one.character, equipped: one.equipped }, classLevel: one.character.classLevel };
      });
    }
    const own = people.filter((one) => (stage > 3 ? one.stage >= 3 : one.stage === stage)).sort((a, b) => a.fighter.character.classLevel - b.fighter.character.classLevel);
    const some = own.length <= count ? own : Array.from({ length: count }, (_, at) => own[Math.floor(((at + 0.5) * own.length) / count)]);
    return some.map(({ fighter }) => ({ fighter, classLevel: Math.max(LIFTED[stage] ?? 0, fighter.character.classLevel) }));
  };
  if (process.env.STANDINGS) {
    await standings(Number(process.env.STANDINGS), roster);
    console.log(`  (${Math.round((performance.now() - started) / 1000)} s)`);
    return;
  }
  // The stages of the line that live by the same stats together: a line that
  // changes its weapon has its own spread from there.
  const segments = [];
  if (LIST && STAGES.includes(0) && which === '0') {
    const today = content.classesById[classId].autoPoints;
    segments.push({ key: 'before', own: content.statIds, main: Object.entries(today).sort((a, b) => b[1] - a[1])[0][0], today, forms: [BEFORE + classId] });
  }
  for (const [at, form] of line.entries()) {
    if (!STAGES.includes(at + 1)) continue;
    const own = engine.ownStatsOf({ classId, evolution: form, level: 100 }, content);
    const today = engine.autoPointsOf(engine.gearKey(classId, form, content), content);
    const main = Object.entries(today).sort((a, b) => b[1] - a[1])[0][0];
    const key = `${main}:${own.join(',')}`;
    if (segments.at(-1)?.key !== key) segments.push({ key, own, main, today, forms: [] });
    segments.at(-1).forms.push(form);
  }
  // What a spread is worth over the measures: the mean of its gains in the
  // shares, and a quarter of the boss's.
  const KEYS = ['solo', 'party', 'lone', 'team', 'duels'];
  const worth = (gain) => mean(KEYS.filter((key) => gain[key] !== undefined).map((key) => gain[key])) + 0.1 * gain.boss;
  const joined = (gains) => Object.fromEntries(Object.keys(gains[0]).map((key) => [key, mean(gains.map((gain) => gain[key]))]));
  for (const { own, main, today, forms } of segments) {
    const all = LIST ? listed(LINE, main, own, forms[0].startsWith(BEFORE)) : spreadsOver(own, main);
    const nameOf = (form) => content.evolutionsById[form]?.name ?? `${content.classesById[classId].name} przed ewolucją`;
    const tried = async (spreads, count, whole) => {
      const jobs = forms.flatMap((form) => roster(form.startsWith(BEFORE) ? 0 : stageOf(form), count).map(({ fighter, classLevel }, index) => ({ fighter, index, form, classLevel, spreads, whole })));
      const out = await run(jobs);
      return spreads.map((weights, at) => {
        const byForm = Object.fromEntries(forms.map((form) => [form, jobs.flatMap((job, place) => (job.form === form && out[place] ? [out[place][at]] : []))]).filter(([, gains]) => gains.length >= LEAST).map(([form, gains]) => [form, joined(gains)]));
        return { weights, byForm, gain: joined(Object.values(byForm)) };
      });
    };
    const rough = LIST ? [] : (await tried(all, FEW, false)).sort((a, b) => worth(b.gain) - worth(a.gain));
    // The best over the line, and the best of each form's own.
    const picked = new Map(rough.slice(0, BEST).map((one) => [words(one.weights), one.weights]));
    for (const form of forms) for (const one of [...rough].filter((other) => other.byForm[form]).sort((a, b) => worth(b.byForm[form]) - worth(a.byForm[form])).slice(0, 2)) picked.set(words(one.weights), one.weights);
    if (LIST) for (const weights of [today, ...all]) picked.set(words(weights), weights);
    const fine = (await tried([...picked.values()], MANY, true)).sort((a, b) => worth(b.gain) - worth(a.gain));
    const show = (gain) => [['Solo', 'solo'], ['Przymierzy', 'party'], ['samotnie', 'lone'], ['z towarzyszami', 'team'], ['pojedynki', 'duels']].map(([label, key]) => `${label} ${gain[key] >= 0 ? '+' : ''}${(100 * gain[key]).toFixed(1)}`).join(', ') + `, boss ${gain.boss >= 0 ? '+' : ''}${(100 * gain.boss).toFixed(0)}%`;
    console.log(`=== ${ROSTER} ${LINE}: ${forms.map(nameOf).join(', ')}; dziś ${words(today)}; sprawdzonych podziałów ${all.length}`);
    console.log('  zysk wobec dzisiejszego podziału w punktach procentowych, średnio po formach; w nawiasie razem dla każdej formy');
    for (const one of fine) console.log(`  ${words(one.weights).padEnd(28)} razem ${(100 * worth(one.gain)).toFixed(1).padStart(5)} | ${show(one.gain)} | (${forms.map((form) => (one.byForm[form] ? (100 * worth(one.byForm[form])).toFixed(1) : '-')).join(' ')})`);
    for (const form of forms) {
      const best = fine.filter((one) => one.byForm[form]).sort((a, b) => worth(b.byForm[form]) - worth(a.byForm[form]))[0];
      if (best) console.log(`    ${nameOf(form)}: najlepiej ${words(best.weights)}: ${show(best.byForm[form])}`);
    }
  }
  console.log(`  (${Math.round((performance.now() - started) / 1000)} s)`);
}

// The live game's characters with an evolution, seen in the last two weeks,
// as an Arena of the server would make them.
async function live() {
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) throw new Error('no access');
  const ask = async (address, init = {}) => {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${address}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      const answer = await response.json().catch(() => null);
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 400));
      if (response.status === 200) return answer;
      if (response.status !== 429 || attempt >= 8) throw new Error('no answer');
    }
  };
  const base = ((await ask('/d1/database?name=wzrost'))?.result ?? []).find((one) => one.name === 'wzrost')?.uuid;
  if (!base) throw new Error('no database');
  const select = async (text, params) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) }))?.result?.[0]?.results ?? [];
  const parse = (text, fallback) => {
    try {
      return JSON.parse(String(text ?? '')) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const rows = await select(
    `SELECT id, class_id, level, xp, class_level, class_xp, bonus_points, skills, evolution, professions, core
     FROM characters WHERE role = 'player' AND evolution IS NOT NULL AND seen_at > ?`,
    [Date.now() - 14 * DAY],
  );
  const byId = new Map();
  for (const row of rows) {
    if (!content.evolutionsById[row.evolution]) continue;
    const stored = parse(row.core, {});
    const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
    byId.set(row.id, {
      stage: stageOf(row.evolution),
      fighter: {
        character: {
          classId: row.class_id,
          level: row.level,
          xp: row.xp,
          classLevel: row.class_level,
          classXp: row.class_xp,
          points: {},
          bonusPoints: row.bonus_points ?? 0,
          skills: parse(row.skills, {}),
          evolution: row.evolution,
          professions: parse(row.professions, {}),
          ...(absorbed.length > 0 && { core: { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } }),
        },
        equipped: [],
      },
    });
  }
  const ids = [...byId.keys()];
  for (let start = 0; start < ids.length; start += 50) {
    const batch = ids.slice(start, start + 50);
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch);
    for (const item of worn) {
      const data = parse(item.data, null);
      if (data) byId.get(item.c)?.fighter.equipped.push({ id: `${start}`, equippedSlot: item.slot, ...data });
    }
  }
  return [...byId.values()];
}

if (isMainThread) await main();
