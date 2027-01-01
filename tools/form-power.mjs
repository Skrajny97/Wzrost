// How much a character's skills and its form's trait make it stronger than
// its numbers alone say, for the Moc (src/engine/preview.js, exactPower; the
// author, 23.12.2026: „żeby w nim wszystko działało i Moc też się dobrze
// liczyła”). The Moc counts the damage, the HP and what guards them; what a
// form does with them it cannot see: an Arkanista's weapon hits weaker than
// its class's, as its summons do the work, so its Moc fell at the evolution.
//
// Everything is measured in duels, by the Arena's own rules (lone
// explorations are not counted: nobody goes on them alone). The fifteen
// lines of a stage, each as the live game's usual character of its class and
// level (tools/usual-characters.mjs); past the third evolution, where hardly
// anyone is, as the live ones' line drawn on (until 1.01.2027 as the realistic
// players of difficulty-sim.mjs, who have half the main statistic of the real
// ones: their Moc told a fourth evolution a fifth weaker than it is):
//   - against the fourteen other lines: how many times stronger, in damage
//     and in HP, the other has to be to win half of the duels. This says how
//     the fifteen stand beside each other. Never against its own twin: a
//     duel of two alike hangs on a hair of speed;
//   - against its own plain copy, the same character without the skills and
//     the trait. This says how high the whole stage stands over the one
//     before, by the middle of the fifteen.
// So a form's number in data/form-power.json (`forms`) is the stage's middle
// times the form's place among the fifteen, over what its numbers alone say:
// 2 is a character twice as strong as its damage, HP and armour tell. The
// classes before the first evolution are the stage 0, each the middle of its
// three lines (`classes`). Measured against its own copy alone, a form with
// weak plain blows had a big number and was no stronger for it: from the
// 240th level on the higher Moc told the winner of 52 to 56 pairs in 100.
//
// `plain`: the part of a character's own blows struck without a skill, the
// mean of all lines and stages. `calls`: how much of the strength of a form
// whose summons its mana or its Percepcja strengthens (summonForceOf) hangs
// on their blows, had it none of either: by so much of what the two add to
// them the form is stronger. Measured by how much stronger it stands in duels
// with their blows half as hard again than two fifths weaker, never by their
// part of the damage: much of it goes into the other one's summons and wins nothing
// (a Bóg Łowów's animals do nine tenths of its damage and less than a half
// of its victories). `measured`: the mark of the numbers of the
// game it was all measured on (balanceMark), so that test/form-power.test.js
// tells when they have changed since.
//
//   node tools/form-power.mjs             every class and form
//   STAGE=3 node tools/form-power.mjs     those of one stage
//   node tools/form-power.mjs --write     all of them, into the data
//   SALT=b node tools/form-power.mjs      with other draws, for the noise
//   KEEP=0,1,2,3 … --write                the numbers of these stages stay as
//                                         they are, only the others anew: for a
//                                         change after which a character is as
//                                         much stronger as its own numbers say
//                                         (tools/same-character.mjs)
//
// Run it with --write after every change of the balance of the classes, the
// forms or the duel (about four minutes), and once more where `calls` came out
// another: the copies are weighed by those in the data.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { summonedParams } from '../src/engine/combatant.js';
import * as engine from '../src/engine/index.js';
import { playerOf } from './difficulty-sim.mjs';
import { evolvedSkills } from './evolution-sim.mjs';
import { GROWN, USUAL, usualCharacter } from './usual-characters.mjs';
import { loadData } from './validate-data.mjs';

const FILE = new URL('../data/form-power.json', import.meta.url);
// The character levels each stage is measured at, each in SETS sets of gear:
// the usual one, a little poorer and a little richer (RICH).
const LEVELS = [[30, 40], [62], [128], [235], [295, 330], [390, 430]];
const SETS = 2;
const RICH = [0.85, 1.2];
// Duels of one question, each side first in half of them.
const DUELS = 6;
const PLAIN = { kind: 'none', params: {} };
const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
const middle = (values) => Math.exp(mean(values.map(Math.log)));
// The mean without the two lowest and the two highest: one line that a seal
// or a stun decides against says little of a form's place among all.
const trimmed = (values) => mean(values.length < 8 ? values : [...values].sort((a, b) => a - b).slice(2, -2));

// The numbers of the game a duel reads: what is measured here goes with them.
export function balanceMark(data) {
  const pick = (one, keys) => Object.fromEntries(keys.filter((key) => one[key] !== undefined).map((key) => [key, one[key]]));
  const skills = Array.isArray(data.skills) ? data.skills : data.skills.skills;
  const read = {
    classes: data.classes.map((cls) => pick(cls, ['id', 'autoPoints', 'baseStats', 'growth', 'levelMana', 'ownSpeed', 'perClassLevel', 'recovery', 'statDamage', 'statGives'])),
    forms: data.evolutions.evolutions.map((form) => ({
      ...pick(form, ['id', 'from', 'as', 'autoPoints', 'gear', 'growth', 'hp', 'perClassLevel', 'scaling', 'skills', 'statDamage', 'statGives', 'weaponDamage']),
      trait: pick(form.trait, ['kind', 'params']),
    })),
    skills: [...skills, ...data.evolutions.skills].map((skill) => pick(skill, ['id', 'from', 'kind', 'mana', 'manaShare', 'cooldown', 'classLevel', 'params'])),
    balance: pick(data.balance, ['combat', 'character', 'statRule', 'skills', 'progression', 'sideStats']),
  };
  // (The words some parameters carry choose a sentence and nothing else.)
  return createHash('sha256').update(JSON.stringify(read, (key, value) => (key === 'words' || key === '$comment' ? undefined : value))).digest('hex').slice(0, 16);
}

// Bars that differ by no more than this are as good as even.
const EVEN_BARS = 0.02;

const stageOf = (form) => form?.stage ?? 0;
const firstOf = (form, content) => (form.from ? firstOf(content.evolutionsById[form.from], content) : form);

// The lines of every stage: each class by the skill that leads it (stage 0),
// and every form.
export function linesOf(content) {
  return [
    ...content.skills.filter((skill) => !skill.evolution).map((skill) => ({ stage: 0, classId: skill.classId, path: skill.id, formId: null, name: skill.path, id: skill.id })),
    ...content.evolutions.map((form) => ({ stage: stageOf(form), classId: form.classId, path: firstOf(form, content).path, formId: form.id, name: form.name, id: form.id })),
  ];
}
// The player of a line at a level, as the form it is there; null when it is another.
export function playerAs({ stage, classId, path, formId }, level, set, content) {
  const usual = (stage < 4 ? USUAL : GROWN).filter((one) => one.classId === classId && one.stage === stage).sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level))[0];
  if (usual) {
    // Before the evolution the skill that leads the line, and its second one
    // from the 30th class level on.
    const own = content.skills.filter((skill) => skill.classId === classId && !skill.evolution).map((skill) => skill.id);
    const top = content.balance.skills.maxLevel;
    const second = usual.classLevel - 9 - top;
    const skills = { [path]: Math.max(1, Math.min(top, usual.classLevel - 9)), ...(second > 0 && { [own.find((id) => id !== path)]: Math.min(top, second) }) };
    return usualCharacter(usual, formId ? content.evolutionsById[formId] : null, content, { level, times: RICH[set], skills });
  }
  const { character, equipped } = playerOf('realistic', classId, level, content, set, path);
  return (character.evolution ?? null) === formId ? { character, equipped, name: 'x' } : null;
}
// The Moc by the numbers alone, the mana shield among them.
export const numbers = (player, content) =>
  engine.exactPower({ ...engine.combatValues(player.character, engine.powerGear(player.equipped, content), content), form: 1 }, content);

const bareOf = (data) => {
  for (const form of data.evolutions.evolutions) form.trait = { ...form.trait, ...PLAIN };
  return engine.buildContent(data);
};
export const games = () => ({ content: engine.buildContent(loadData()), bare: bareOf(loadData()) });

// How many times stronger, in damage and in HP, `rival` has to be to win half
// of the duels with `player`; `other`: the rules the rival's own fighter is
// made by (a plain copy's know no trait); `changed`: what is changed in the
// player's.
function evenAt(player, rival, seed, content, other = content, [from, to] = [0.25, 4], changed = (/** @type {any} */ unit) => unit) {
  const { level } = player.character;
  const full = (id, side) => changed(engine.duelist(player, id, side, content));
  const against = (id, side, times) => {
    const unit = engine.duelist(rival, id, side, other);
    return { ...unit, damageScale: unit.damageScale * times, maxHp: Math.round(unit.maxHp * times), hp: Math.round(unit.maxHp * times) };
  };
  const wins = (times) => {
    let sum = 0;
    for (let i = 0; i < DUELS; i++) {
      for (const first of [true, false]) {
        const ally = first ? full('a0', 'ally') : against('a0', 'ally', times);
        const enemy = first ? against('e0', 'enemy', times) : full('e0', 'enemy');
        // No longer than an attack on a bar of many: a form stands against
        // a copy of itself several times tougher, and to the end such a duel
        // tells who runs out of mana. Then the longer HP bar is ahead, as in
        // every duel until 27.12.2026, when these numbers were measured.
        const fight = engine.simulateFight({ allies: [ally], enemies: [enemy], rng: engine.createRng(`${seed}:${i}`), content, record: false, maxActions: content.balance.combat.attackMoves });
        const ahead = fight.won === null ? engine.hpLeft(fight, [ally]) - engine.hpLeft(fight, [enemy]) : fight.won ? 1 : -1;
        const won = Math.abs(ahead) <= EVEN_BARS ? 0.5 : ahead > 0 ? 1 : 0;
        sum += first ? won : 1 - won;
      }
    }
    return sum / (2 * DUELS);
  };
  let [low, high] = [from, to];
  while (high / low > 1.03) {
    const half = Math.sqrt(low * high);
    if (wins(half) >= 0.5) low = half;
    else high = half;
  }
  return Math.sqrt(low * high);
}

// The part of its own blows a player strikes without a skill, against one rival.
function plainShare(player, rival, seed, content) {
  let [plain, all] = [0, 0];
  for (const first of [true, false]) {
    const { fight } = engine.arenaDuel({ attacker: first ? player : rival, defender: first ? rival : player, seed: `${seed}:${first}` }, content, { record: true });
    const own = first ? 'a0' : 'e0';
    for (const event of fight.events) {
      if ((event.kind !== 'hit' && event.kind !== 'crit') || event.actor !== own || event.summon || !(event.damage > 0)) continue;
      all += event.damage;
      if (!event.skill) plain += event.damage;
    }
  }
  return all > 0 ? plain / all : null;
}

// How much of a player's strength against one rival would hang on the blows
// of its summons without what its mana or its Percepcja gives them: how far
// apart it stands with them two fifths weaker and half as strong again;
// null where the two give nothing.
const CALLS = [0.6, 1, 1.5];
function callsWeight(player, rival, seed, content) {
  const force = engine.playerCombatant(player, content).summonForce ?? 0;
  if (!(force > 0)) return null;
  // (Those that rise by the trait strike by `summonForce` alone.)
  const as = (times) => (unit) => ({ ...unit, summonForce: (1 + unit.summonForce) * times - 1, skills: unit.skills.map((skill) => (skill.kind === 'summon' ? { ...skill, params: summonedParams(skill.params, times) } : skill)) });
  const [weaker, now, stronger] = CALLS.map((times) => evenAt(player, rival, seed, content, content, [0.25, 4], as(times)));
  // Twice the attack is √2 times the strength, as in the Moc.
  // Between none of it and all of it in each duel, or the noise of one alone
  // decides: with a force over 1 the weight below grows past any bound.
  const share = Math.min(1, Math.max(0, ((stronger / now) ** 2 - (weaker / now) ** 2) / (CALLS[2] - CALLS[0])));
  return share / (share + (1 - share) * (1 + force));
}

// One question of the measure, answered by a worker.
export function answer({ kind, line, rival, level, set, salt = '' }, { content, bare }) {
  const player = playerAs(line, level, set, content);
  if (!player) return null;
  if (kind === 'copy') {
    // Its plain copy, by the same numbers of the Moc.
    const copy = { ...player, character: { ...player.character, skills: {} } };
    return (numbers(copy, bare) / numbers(player, content)) * evenAt(player, copy, `${salt}${line.id}:${level}:${set}`, content, bare, [0.5, 16]);
  }
  const other = playerAs(rival, level, set, content);
  if (!other) return null;
  const seed = `${salt}${line.id}:${rival.id}:${level}:${set}`;
  if (kind === 'calls') return callsWeight(player, other, seed, content);
  return kind === 'plain' ? plainShare(player, other, seed, content) : evenAt(player, other, seed, content);
}

// Everything to ask of a stage. The share of the plain blows against every
// fourth line only: it is one mean of them all.
export function questionsOf(stage, content, salt = '') {
  const lines = linesOf(content).filter((line) => line.stage === stage);
  return LEVELS[stage].flatMap((level) =>
    Array.from({ length: SETS }, (_, set) => set).flatMap((set) => [
      ...lines.map((line) => ({ kind: 'copy', stage, line, level, set, salt })),
      ...lines.flatMap((line, index) => lines.slice(index + 1).map((rival) => ({ kind: 'field', stage, line, rival, level, set, salt }))),
      ...(set === 0 ? lines.flatMap((line, index) => [4, 8, 12].map((step) => ({ kind: 'plain', stage, line, rival: lines[(index + step) % lines.length], level, set, salt }))) : []),
      ...lines.flatMap((line) => lines.filter((rival) => rival !== line).map((rival) => ({ kind: 'calls', stage, line, rival, level, set, salt }))),
    ]),
  );
}

// The numbers of a stage from the answers: { id of a line: number }.
export function numbersOfStage(stage, all, content) {
  const lines = linesOf(content).filter((line) => line.stage === stage);
  const answers = all.filter((one) => one.stage === stage);
  const height = middle(answers.filter(({ kind, value }) => kind === 'copy' && value).map(({ value }) => value));
  const places = new Map(lines.map((line) => [line.id, []]));
  for (const level of LEVELS[stage]) {
    for (let set = 0; set < SETS; set++) {
      const here = answers.filter((one) => one.kind === 'field' && one.level === level && one.set === set && one.value);
      const found = lines.flatMap((line) => {
        const beside = here.flatMap(({ line: own, rival, value }) => (own.id === line.id ? [Math.log(value)] : rival.id === line.id ? [-Math.log(value)] : []));
        return beside.length > 0 ? [[line.id, Math.exp(trimmed(beside)) / numbers(playerAs(line, level, set, content), content)]] : [];
      });
      if (found.length === 0) continue;
      const half = middle(found.map(([, value]) => value));
      for (const [id, value] of found) places.get(id).push(value / half);
    }
  }
  for (const line of lines) if (places.get(line.id).length === 0) throw new Error(`${line.id}: no player of it at the levels of its stage`);
  return Object.fromEntries(lines.map((line) => [line.id, height * middle(places.get(line.id))]));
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
  parentPort.on('message', (questions) => {
    if (!questions) return process.exit(0);
    parentPort.postMessage(questions.map((one) => ({ ...one, value: answer(one, game) })));
  });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes('--write');
  const data = loadData();
  const content = engine.buildContent(data);
  const stage = process.env.STAGE === undefined || write ? null : Number(process.env.STAGE);
  const kept = (process.env.KEEP ?? '').split(',').filter(Boolean).map(Number);
  const stages = LEVELS.map((_, index) => index).filter((index) => (stage === null || index === stage) && !kept.includes(index));
  const whole = stage === null && kept.length === 0;
  const questions = stages.flatMap((index) => questionsOf(index, content, process.env.SALT ?? ''));
  const answers = [];
  let next = 0;
  await Promise.all(Array.from({ length: Number(process.env.THREADS ?? availableParallelism()) }, () => new Promise((done, broken) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { formPower: true } });
    const give = () => {
      const some = questions.slice(next, next + 12);
      next += some.length;
      worker.postMessage(some.length > 0 ? some : null);
    };
    worker.on('message', (some) => {
      answers.push(...some);
      give();
    });
    worker.on('error', broken);
    worker.on('exit', done);
    give();
  })));
  const hundredth = (value) => Math.round(100 * value) / 100;
  // A number falls only when it is over a hundredth lower than the one in
  // the data: so much is the noise of the measure, and nobody's Moc should
  // go down for that alone.
  const settled = (value, known) => (known && hundredth(value) < known && hundredth(value) >= known * 0.9899 ? known : hundredth(value));
  const plain = hundredth(mean(answers.filter(({ kind, value }) => kind === 'plain' && value !== null).map(({ value }) => value)));
  const called = Object.groupBy(answers.filter(({ kind, value }) => kind === 'calls' && value !== null), ({ line }) => line.id);
  const calls = Object.fromEntries(content.evolutions.flatMap((form) => (called[form.id] ? [[form.id, hundredth(Math.min(1, Math.max(0, trimmed(called[form.id].map(({ value }) => value)))))]] : content.formCalls[form.id] && !whole ? [[form.id, content.formCalls[form.id]]] : [])));
  // The numbers alone hold the plain blows and the summons' by the shares just measured.
  const counted = { ...content, plainShare: whole ? plain : content.plainShare, formCalls: calls };
  const found = Object.assign({}, ...stages.map((index) => numbersOfStage(index, answers, counted)));
  const ofClass = (id) => middle(content.skills.filter((skill) => skill.classId === id && !skill.evolution).map((skill) => found[skill.id]));
  const classes = stages.includes(0) ? Object.fromEntries(content.classes.map((cls) => [cls.id, settled(ofClass(cls.id), content.classPower[cls.id])])) : content.classPower;
  const forms = Object.fromEntries(content.evolutions.map((form) => [form.id, found[form.id] ? settled(found[form.id], content.formPower[form.id]) : content.formPower[form.id]]));
  console.log(`Ciosy bez umiejętności: ${plain.toFixed(2)} ciosów postaci (dziś w danych ${content.plainShare})`);
  console.log(`Jaka część siły zależy od ciosów przywołańców: ${Object.entries(calls).map(([id, share]) => `${content.evolutionsById[id].name} ${share.toFixed(2)}`).join(', ')}`);
  console.log(`Klasy przed ewolucją: ${content.classes.map((cls) => `${cls.name} ${classes[cls.id].toFixed(2)}`).join(', ')}`);
  for (const form of content.evolutions.filter((one) => found[one.id])) {
    const rise = (atEvolution(form, counted) * forms[form.id]) / (form.from ? forms[form.from] : classes[form.classId]);
    console.log(`  ${stageOf(form)} ${form.name.padEnd(20)} ${forms[form.id].toFixed(2)}  Moc przy ewolucji ×${rise.toFixed(2)}${rise < 1.16 ? '  MNIEJ NIŻ O JEDNĄ SZÓSTĄ' : ''}`);
  }
  if (write) {
    const { $comment } = JSON.parse(readFileSync(FILE, 'utf8'));
    writeFileSync(FILE, `${JSON.stringify({ $comment, measured: balanceMark(data), plain: counted.plainShare, calls, classes, forms }, null, 2)}\n`);
    console.log('Zapisane w data/form-power.json.');
  }
}
