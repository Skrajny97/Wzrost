// Whether the Moc (src/engine/preview.js, gearPower), by which the simplified
// mode says which item is better, tells the truth for every form (the author,
// 23.12.2026: „żeby w nim wszystko działało i Moc też się dobrze liczyła”).
// As on 12.12.2026 (1698 A): a realistic player of tools/difficulty-sim.mjs
// as each form of a stage puts on another item of a slot it wears, drawn at
// random, and then:
//   - fights itself as it was, by the Arena's rules, both attacking as often;
//   - enters the floors of the Wieża Solo around the highest one it climbed
//     to, and those of the Wieża Przymierzy, before and after.
// Each item is one line of numbers: the form, the slot, the change of the
// Moc, the share of the duels won, the changes of the shares of the floors,
// and the change of each value the Moc counts or leaves out (the natural
// logarithm of after to before). A summary by form after them: how often
// the item the Moc calls better won more. Only the game's data and the
// engine: no player, nothing live.
//
//   STAGE=3 ITEMS=60 node tools/moc-check.mjs
//
// Run by .github/workflows/moc-check.yml.

import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { playerOf } from './difficulty-sim.mjs';
import { loadData } from './validate-data.mjs';

const STAGE = Number(process.env.STAGE ?? 3);
const ITEMS = Number(process.env.ITEMS ?? 60);
const LEVELS = { 1: [62, 80], 2: [118, 150], 3: [222, 255], 4: [292, 320], 5: [390, 430] };
const content = engine.buildContent(loadData());
const stageOf = (formId) => {
  let stage = 0;
  for (let form = formId ? content.evolutionsById[formId] : null; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
const champion = (floor) => engine.towerFloor(floor, content).encounter.champion === true;
const enter = (one, floor, seed, partners) => engine.towerFight({ character: one.character, equipped: one.equipped, name: 'x', floor, seed, ...(partners.length > 0 && { partners }) }, content).result === 'success';
function climb(one, partners) {
  const wins = (floor) => {
    for (let attempt = 0; attempt < (champion(floor) ? 6 : 2); attempt++) if (enter(one, floor, `tower:${floor}:${attempt}`, partners)) return true;
    return false;
  };
  let floor = Math.max(1, one.character.level - 40 - content.towers.firstFloorLevel + 1);
  while (floor > 1 && (champion(floor) || !wins(floor))) floor = Math.max(1, floor - 7);
  let top = floor;
  while (top < floor + 700 && wins(top)) top += 1;
  return top - 1;
}
function around(top, count) {
  const found = [];
  for (let step = 0; found.length < count && step < 200; step++) {
    const floor = top + (step % 2 ? (step + 1) / 2 : -step / 2);
    if (floor >= 1 && !champion(floor)) found.push(floor);
  }
  return found;
}
const SCORE = { win: 1, draw: 0.5, loss: 0 };
// The values the Moc counts, then those it leaves out.
function values(one) {
  const own = engine.combatValues(one.character, engine.powerGear(one.equipped, content), content);
  const taken = Math.max(0.05, 0.5 * (1 - own.reduction) * (1 - own.dodge) + 0.5 * (1 - own.magicResist));
  return [own.damage * (1 + own.crit * own.critPower) * own.speed * own.skillPower * own.spell, own.maxHp / taken, own.maxHp, own.mana, 1 + own.wisdomForce, 1 - own.effectResist, own.speed, 1 + own.armorPierce, 1 + own.potions];
}
const RARITIES = ['rare', 'unique', 'epic', 'legendary', 'mythic'];

function measure({ form, level, set, items }) {
  const evolution = content.evolutionsById[form];
  let first = evolution;
  while (first.from) first = content.evolutionsById[first.from];
  const base = playerOf('realistic', evolution.classId, level, content, set, first.path);
  if (base.character.evolution !== form) return null;
  const now = { character: base.character, equipped: base.equipped, name: 'x' };
  const mates = [['warrior', 1], ['archer', 0]].map(([classId, at]) => {
    const mate = playerOf('realistic', classId, level, content, set + at + 1);
    return { character: mate.character, equipped: mate.equipped, name: 'y' };
  });
  const floors = around(climb(now, []), 18);
  const high = around(climb(now, mates), 14);
  const share = (one, list, partners) => mean(list.flatMap((floor) => [0, 1].map((at) => (enter(one, floor, `window:${floor}:${at}`, partners) ? 1 : 0))));
  const before = [share(now, floors, []), share(now, high, mates), values(now), engine.exactPower(engine.combatValues(now.character, engine.powerGear(now.equipped, content), content), content)];
  const rng = engine.createRng(`moc:${form}:${level}:${set}`);
  const rows = [];
  for (let tried = 0; rows.length < items && tried < items * 4; tried++) {
    const place = rng.int(0, now.equipped.length - 1);
    const worn = now.equipped[place];
    const item = { ...engine.generateItem({ baseId: worn.base, level: Math.max(1, worn.level + rng.int(-8, 8)), rarityId: rng.pick(RARITIES), ...(worn.element && { element: worn.element }) }, rng, content), upgrade: worn.upgrade ?? 0 };
    const one = { ...now, equipped: now.equipped.map((other, at) => (at === place ? item : other)) };
    const power = engine.exactPower(engine.combatValues(one.character, engine.powerGear(one.equipped, content), content), content);
    const change = Math.log(power / before[3]);
    if (Math.abs(change) < 0.002 || Math.abs(change) > 0.25) continue;
    const won = mean(Array.from({ length: 24 }, (_, at) => [
      SCORE[engine.arenaDuel({ attacker: one, defender: now, seed: `moc:${tried}:${at}` }, content, { record: false }).result],
      1 - SCORE[engine.arenaDuel({ attacker: now, defender: one, seed: `moc:${tried}:${at}:d` }, content, { record: false }).result],
    ]).flat());
    const after = values(one);
    rows.push([worn.slot, change, won, share(one, floors, []) - before[0], share(one, high, mates) - before[1], ...after.map((value, at) => Math.log(value / before[2][at]))]);
  }
  return rows;
}

if (!isMainThread) {
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    parentPort.postMessage({ job, rows: measure(job) });
  });
} else {
  const forms = content.evolutions.filter((form) => stageOf(form.id) === STAGE).map((form) => form.id);
  const jobs = forms.flatMap((form) => LEVELS[STAGE].flatMap((level) => [0, 1].map((set) => ({ form, level, set, items: Math.ceil(ITEMS / 4) }))));
  const found = new Map(forms.map((form) => [form, []]));
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(Number(process.env.THREADS ?? availableParallelism()), jobs.length) }, () => new Promise((done, broken) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const give = () => worker.postMessage(next < jobs.length ? jobs[next++] : null);
    worker.on('message', ({ job, rows }) => {
      if (rows) found.get(job.form).push(...rows);
      give();
    });
    worker.on('error', broken);
    worker.on('exit', done);
    give();
  })));
  console.log(`=== Moc, etap ${STAGE}: ile razy na 100 przedmiot, który Moc nazywa lepszym, naprawdę daje więcej (gdy różnicę widać: pojedynki poza 42–58%, piętra o ponad 5 punktów)`);
  for (const form of forms) {
    const rows = found.get(form);
    const right = (value, unsure) => {
      const some = rows.filter((row) => Math.abs(value(row)) > unsure);
      return some.length ? `${Math.round((100 * some.filter((row) => Math.sign(value(row)) === Math.sign(row[1])).length) / some.length)} (${some.length})` : '-';
    };
    console.log(`  ${content.evolutionsById[form].name.padEnd(20)} pojedynki ${right((row) => row[2] - 0.5, 0.08)}, Solo ${right((row) => row[3], 0.05)}, Przymierzy ${right((row) => row[4], 0.05)}`);
  }
  for (const form of forms) for (const row of found.get(form)) console.log(`MOC ${JSON.stringify([form, ...row.map((one) => (typeof one === 'number' ? Number(one.toFixed(4)) : one))])}`);
}
