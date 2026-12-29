// The skills that worked once a fight and come back (the author, 29.12.2026:
// „inne umiejętności jednorazowe też trzeba zaadresować”), on the characters
// of the live game's Arena as they are now, each against its own rivals: the
// ten nearest to it by level, of other accounts (as tools/arena-draft.mjs).
// tools/skills-census.json: `base`, the changes to the data every one fights
// with; `own`, a list of { name, forms: { form: { path: value } } }: each
// form named with its own change against rivals of the base (every character
// of the form's stage as that form); `all`, a list of { name, set }: the
// change for everybody at once, every character as it is and as the forms in
// `watch`. The first of each list is what the others are held to.
// Printed for a form and a change: how many characters, their share of the
// duels won, how much it moved (the mean of the characters' own differences
// and its error), the share of the duels nobody won and how long they are.
// The fourth and the fifth stage, where hardly anyone is yet: the characters
// of the third grown to class levels of theirs, their gear with them (as
// tools/form-balance.mjs), each in the next form of its line, against one
// another in the same way.
// Only reads. The repository and its logs are public: only forms and means
// over at least LEAST characters.
// Run by .github/workflows/form-balance.yml (tool: skills).
import { availableParallelism } from 'node:os';
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as engine from '../src/engine/index.js';
import { evolvedSkills } from './evolution-sim.mjs';
import { put } from './proposal-variants.mjs';
import { typicalCharacter } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const LEAST = 3;
const SEEDS = Number(process.env.SEEDS || 2);
const SCORE = { win: 1, draw: 0.5, loss: 0 };
const PLAN = JSON.parse(readFileSync(new URL(process.env.SKILLS_PLAN ?? 'skills-census.json', import.meta.url), 'utf8'));
const made = new Map();
function contentOf(sets) {
  const key = JSON.stringify(sets);
  if (!made.has(key)) {
    const data = loadData();
    for (const set of sets) for (const [path, value] of Object.entries(set ?? {})) {
      const cost = path.match(/^skill:([^.]+)\.mana$/);
      if (cost) (data.evolutions.skills.find((skill) => skill.id === cost[1]) ?? data.skills.find((skill) => skill.id === cost[1])).mana = value;
      else put(data, path, value);
    }
    if (made.size > 2) made.clear();
    made.set(key, engine.buildContent(data));
  }
  return made.get(key);
}
const BEFORE = 'class:';
const stageOf = (form, content) => (form ? (content.evolutionsById[form].stage ?? 1) : 0);

// A character as another form of its stage (as tools/arena-draft.mjs): its
// gear remade, its points by the class, its skills those of the form.
const orderOf = (key, content) => {
  const auto = engine.autoPointsOf(key, content);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
// Before the evolution: the skills of one of the class's paths, its own first.
function skillsBefore(classId, classLevel, turn, content) {
  const own = content.skills.filter((skill) => skill.classId === classId && !skill.evolution).map((skill) => skill.id);
  const points = Math.max(0, Math.min(classLevel, 49) - 9);
  const top = content.balance.skills.maxLevel;
  return { ...(points > 0 && { [own[turn % 3]]: Math.min(top, points) }), ...(points > top && { [own[(turn + 1) % 3]]: Math.min(top, points - top) }) };
}
// `led`: for a class before its evolution, the skill that leads it.
function asForm({ character: own, equipped }, formId, turn, content, led = null) {
  const form = content.evolutionsById[formId] ?? { classId: formId.slice(BEFORE.length), id: undefined };
  const key = engine.gearKey(form.classId, form.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content), content), orderOf(key, content)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  let skills = form.id ? evolvedSkills(form, own.classLevel, content) : skillsBefore(form.classId, own.classLevel, turn, content);
  if (led) {
    const others = content.skills.filter((skill) => skill.classId === form.classId && !skill.evolution && skill.id !== led).map((skill) => skill.id);
    const levels = Object.values(skills);
    skills = { ...(levels[0] && { [led]: levels[0] }), ...(levels[1] && { [others[turn % 2]]: levels[1] }) };
  }
  const character = { ...own, classId: form.classId, evolution: form.id ?? null, position: content.classesById[form.classId].position, skills, points: {} };
  character.points = engine.autoDistribute(character, content);
  return { character, equipped: equipped.map((item) => { const fit = engine.regearItem(item, key, content) ?? item; return { ...fit, affixes: (fit.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) }; }) };
}

// A character of the third stage grown to a class level: as many levels above
// or below the model's as it is now, its gear as much higher.
const CLASS_LEVELS = { 4: [306, 325, 350, 385], 5: [406, 430, 460, 495] };
function grownInto(stage, people, content) {
  const pace = Array.from({ length: 50 }, (_, step) => (step + 1) * 10).map((level) => [typicalCharacter('mage', level, content).character.classLevel, level]);
  const levelAt = (classLevel) => {
    const next = pace.findIndex(([one]) => one >= classLevel);
    if (next <= 0) return pace.at(next)[1];
    const [[a, x], [b, y]] = [pace[next - 1], pace[next]];
    return x + ((y - x) * (classLevel - a)) / Math.max(1, b - a);
  };
  const base = (level) => engine.budget(level, content.rarities[0].budget, content.balance);
  const scaled = (value, share) => (value === undefined ? undefined : Math.round(value * share));
  return people.map(({ user, character, equipped }, place) => {
    const classLevel = Math.max(CLASS_LEVELS[stage][place % 4], character.classLevel);
    const ahead = Math.max(-30, Math.min(30, character.level - levelAt(character.classLevel)));
    const level = Math.min(content.balance.progression.maxLevel, Math.round(levelAt(classLevel) + ahead));
    const by = level - character.level;
    let form = character.evolution;
    while (stageOf(form, content) < stage) form = content.evolutions.find((one) => one.from === form).id;
    const one = {
      character: { ...character, level, classLevel },
      equipped: equipped.map((item) => {
        const next = Math.max(1, (item.level ?? 1) + by);
        const share = base(next) / base(item.level ?? 1);
        const affixes = engine.affixShare(item.level ?? 1, item.rarity ?? 'rare', content);
        const more = affixes > 0 ? engine.affixShare(next, item.rarity ?? 'rare', content) / affixes : share;
        return { ...item, level: next, ...(item.damage && { damage: { min: scaled(item.damage.min, share), max: scaled(item.damage.max, share) } }), ...(item.armor !== undefined && { armor: scaled(item.armor, share) }), ...(item.implicit && { implicit: { ...item.implicit, value: scaled(item.implicit.value, share) } }), affixes: (item.affixes ?? []).map((affix) => ({ ...affix, value: scaled(affix.value, more) })) };
      }),
    };
    return { user, ...asForm(one, form, place, content) };
  });
}

if (!isMainThread) {
  const { people, rivals } = workerData;
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    try {
      const content = contentOf(job.sets);
      const at = (index) => ({ ...people[index], name: 'x' });
      const mine = job.form ? { ...asForm(people[job.me], job.form, job.me, content, job.led), name: 'x' } : at(job.me);
      let [score, drawn, moves, fights] = [0, 0, 0, 0];
      const against = [];
      for (const j of rivals[job.me]) {
        let [own, none] = [0, 0];
        for (let seed = 0; seed < SEEDS; seed++) {
          const one = engine.arenaDuel({ attacker: mine, defender: at(j), seed: `skills:${job.me}:${j}:a:${seed}` }, content, { record: false });
          const two = engine.arenaDuel({ attacker: at(j), defender: mine, seed: `skills:${job.me}:${j}:d:${seed}` }, content, { record: false });
          own += SCORE[one.result] + 1 - SCORE[two.result];
          none += Number(Boolean(one.limit)) + Number(Boolean(two.limit));
          moves += one.moves + two.moves;
          fights += 2;
        }
        score += own;
        drawn += none;
        against.push([j, none]);
      }
      parentPort.postMessage({ key: job.key, share: score / fights, drawn: drawn / fights, moves: moves / fights, against });
    } catch (error) {
      const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
      parentPort.postMessage({ key: job.key, failed: `${error?.name} ${places.slice(0, 4).join(', ')}` });
    }
  });
}

async function run(jobs, people, rivals) {
  const out = [];
  let [next, failed] = [0, null];
  await Promise.all(Array.from({ length: Math.max(1, Math.min(Number(process.env.THREADS || availableParallelism()), 8)) }, () => new Promise((done, broken) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { people, rivals } });
    const give = () => worker.postMessage(next < jobs.length ? { ...jobs[next], key: next++ } : null);
    worker.on('message', (one) => {
      if (one.failed) failed ??= one.failed;
      else out[one.key] = one;
      give();
    });
    worker.on('error', broken);
    worker.on('exit', done);
    give();
  })));
  if (failed) console.log(`stopped: some duels failed: ${failed}`);
  return out;
}

const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
const error = (values) => { const middle = mean(values); return Math.sqrt(values.reduce((sum, one) => sum + (one - middle) ** 2, 0) / Math.max(1, values.length - 1) / values.length); };
const points = (value) => `${value >= 0 ? '+' : ''}${(100 * value).toFixed(1)}`;

async function main() {
  const started = performance.now();
  const plain = contentOf([]);
  let people;
  if (process.env.FAKE === '1') {
    const { playerOf } = await import('./difficulty-sim.mjs');
    people = [];
    for (const { id } of plain.classes) for (const path of [0, 1, 2]) for (const level of [30, 34, 44, 62, 70, 120, 128, 230, 240]) people.push({ user: people.length, ...(({ character, equipped }) => ({ character, equipped }))(playerOf('realistic', id, level, plain, path)) });
  } else people = await (await import('./arena-draft.mjs')).arena();
  // Those of the later stages after the others, each stage by itself.
  const place = people.map(() => 0);
  const third = people.filter((one) => stageOf(one.character.evolution, plain) >= 3);
  for (const stage of PLAN.grown ?? []) for (const one of grownInto(stage, third, plain)) {
    people.push(one);
    place.push(stage);
  }
  const close = (one, two) => Math.abs(one.character.level - two.character.level) <= Math.max(5, 0.08 * Math.max(one.character.level, two.character.level));
  const rivals = people.map((one, i) => people.map((two, j) => [two, j]).filter(([two, j]) => j !== i && place[j] === place[i] && two.user !== one.user && close(one, two))
    .sort(([two, j], [three, k]) => Math.abs(two.character.level - one.character.level) - Math.abs(three.character.level - one.character.level) || j - k).slice(0, 10).map(([, j]) => j));
  const stages = people.map((one) => stageOf(one.character.evolution, plain));
  console.log(`=== skills, postaci ${place.filter((stage) => stage === 0).length}, wyrośniętych ${place.filter((stage) => stage > 0).length}`);
  const sent = people.map(({ character, equipped }) => ({ character, equipped }));
  const jobs = [];
  const add = (job) => rivals[job.me].length > 0 && jobs.push(job);
  // (The few of the later stages who are in the game already stay out where the grown ones stand for them.)
  const least = (stage) => people.map((_, me) => me).filter((me) => stages[me] === stage && place[me] === ((PLAN.grown ?? []).includes(stage) ? stage : 0) && (stage > 0 || people[me].character.level >= 25));
  const formStage = (form) => (form.startsWith(BEFORE) ? 0 : stageOf(form, plain));
  const named = (form) => { const [id, led] = form.split('+'); return { form: id, led: led ?? null }; };
  for (const { name, forms } of PLAN.own ?? []) for (const [form, set] of Object.entries(forms)) {
    const { form: id, led } = named(form);
    for (const me of least(formStage(id))) add({ kind: 'own', name, tag: form, form: id, led, me, sets: [PLAN.base, set] });
  }
  for (const { name, set } of PLAN.all ?? []) {
    for (const me of people.keys()) if (place[me] === 0) add({ kind: 'now', name, tag: people[me].character.evolution ?? `${BEFORE}${people[me].character.classId}`, form: null, led: null, me, sets: [PLAN.base, set] });
    for (const form of PLAN.watch ?? []) {
      const { form: id, led } = named(form);
      for (const me of least(formStage(id))) add({ kind: 'as', name, tag: form, form: id, led, me, sets: [PLAN.base, set] });
    }
  }
  // Those of one content together, so that a worker builds few of them.
  jobs.sort((a, b) => (JSON.stringify(a.sets) < JSON.stringify(b.sets) ? -1 : 1));
  const out = await run(jobs, sent, rivals);
  const groups = new Map();
  jobs.forEach((job, index) => {
    if (!out[index]) return;
    const key = `${job.kind}|${job.tag}`;
    const group = groups.get(key) ?? new Map();
    const list = group.get(job.name) ?? new Map();
    list.set(job.me, out[index]);
    group.set(job.name, list);
    groups.set(key, group);
  });
  for (const [key, group] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [kind, tag] = key.split('|');
    const names = [...group.keys()];
    const order = (kind === 'own' ? PLAN.own : PLAN.all).map((one) => one.name).filter((name) => names.includes(name));
    const base = group.get(order[0]);
    if (base.size < LEAST) continue;
    for (const name of order) {
      const rows = [...group.get(name)];
      const moved = rows.filter(([me]) => base.has(me)).map(([me, one]) => one.share - base.get(me).share);
      const all = rows.map(([, one]) => one);
      console.log(`SK ${JSON.stringify([kind, tag, name, rows.length, Number((100 * mean(all.map((one) => one.share))).toFixed(1)), points(mean(moved)), Number((100 * error(moved)).toFixed(1)), Number((100 * mean(all.map((one) => one.drawn))).toFixed(2)), Number(mean(all.map((one) => one.moves)).toFixed(1))])}`);
    }
  }
  // The duels nobody won, by the pair of forms, for each change made to all.
  for (const { name } of PLAN.all ?? []) {
    const pairs = new Map();
    let [none, whole] = [0, 0];
    jobs.forEach((job, index) => {
      if (job.kind !== 'now' || job.name !== name || !out[index]) return;
      for (const [j, limit] of out[index].against) {
        const two = people[j].character.evolution ?? `${BEFORE}${people[j].character.classId}`;
        const key = [job.tag, two].sort().join(' – ');
        const pair = pairs.get(key) ?? { who: new Set(), none: 0, fights: 0 };
        pair.who.add(job.me).add(j);
        pair.none += limit;
        pair.fights += 2 * SEEDS;
        none += limit;
        whole += 2 * SEEDS;
        pairs.set(key, pair);
      }
    });
    const worst = [...pairs].filter(([, one]) => one.none > 0 && one.who.size >= LEAST).sort(([, a], [, b]) => b.none / b.fights - a.none / a.fights).slice(0, 12).map(([key, one]) => [key, one.fights, Number((100 * one.none / one.fights).toFixed(1))]);
    console.log(`SL ${JSON.stringify([name, whole, Number((100 * none / Math.max(1, whole)).toFixed(3)), worst])}`);
  }
  console.log(`  (${jobs.length} zadań, ${Math.round((performance.now() - started) / 1000)} s)`);
}
if (isMainThread) {
  main().catch((failure) => {
    const places = String(failure?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
    console.log(`stopped: ${failure?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
    process.exit(1);
  });
}
