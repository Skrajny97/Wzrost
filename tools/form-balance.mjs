// The forms against one another, once and as a whole (the author,
// 23.12.2026: „te statystyki i balans zrób raz a porządnie” and „klasy na tym
// samym stopniu ewolucji miały mniej więcej balans na tym samym eq i
// warunkach”): the same characters in the same gear as every form of a stage,
// wherever one plays, with the game's numbers and with those proposed.
//   STAGE=0..5   0: the five classes before their first evolution, from the
//                level the Arena opens at;
//   ROSTER=real  the live game's characters of the stage; the fourth and the
//                fifth, where hardly anyone is, those of the third grown to
//                class levels of theirs, their gear with them;
//   ROSTER=model the realistic players of tools/difficulty-sim.mjs;
//   SALT         other fights with the same characters (low…: the classes at
//                levels 2–24, the model's players only).
// tools/form-balance.json: `bosses`, the Brama's by their kinds with how
// often each comes; `variants`, each { name, spreads, blow, times, set }:
// the suggested spread by form („S7V3”) or by class before its evolution
// („class:mage”), a form's blow as many times as strong, places in the data
// (tools/proposal-variants.mjs) times a number or set to a value; with
// `each` the change is made to one form at a time, all others as in the
// variant `on` (default the first); with `own` too, each form its own change
// and only the forms named. tools/form-balance.patch, where it is there,
// holds the draft's rules and numbers, which the run puts on its copy.
// Measured: the highest floor of the Wieża Solo and of the Wieża Przymierzy
// (with two allies), how much stronger creatures it stands on explorations
// with companions and with two allies' echoes, before the first evolution
// alone too (steps of a tenth), the share of the duels won
// against every other form of the stage, the damage of an attack on the
// Brama's bosses, the battles of three on three (`battle`); and beside them the share of its duels the judge ends
// (`judge`) and what the form gives over the one before it on the same
// character: the duels won against it (`prev`) and how much stronger
// creatures it stands with companions (`step`). One line of numbers a form and variant.
// Of a variant's duels together (MV): how many moves they take, the share the
// judge ends, the share won by whoever moves first (against a copy of itself
// and against the other forms), and by class what a side heals in a duel (in
// its own HP), how often it uses a skill and how often it ends with no mana
// for any; the same lengths for the battles of three (BV).
// Only reads. The repository and its logs are public: only forms and means
// over at least 3 characters. An error says only where it was.
// Run by .github/workflows/form-balance.yml.

import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { companionsOf, playerOf } from './difficulty-sim.mjs';
import { simulateFight } from '../src/engine/combat.js';
import { duelist } from '../src/engine/pvp-arena.js';
import { createRng } from '../src/engine/rng.js';
import { evolvedSkills } from './evolution-sim.mjs';
import { put } from './proposal-variants.mjs';
import { areaForLevel, typicalCharacter } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const STAGE = Number(process.env.STAGE ?? 3);
const ROSTER = process.env.ROSTER ?? 'model';
const MANY = Number(process.env.MANY ?? 12);
const SALT = process.env.SALT ?? '';
const REPEAT = Number(process.env.REPEAT ?? 3);
const LEAST = 3;
const DAY = 24 * 3600000;
const { bosses, variants, places = null } = JSON.parse(readFileSync(new URL(process.env.PLAN ?? 'form-balance.json', import.meta.url), 'utf8'));
// A variant with `proposal` (the name of a module of tools/proposals/) has all its numbers laid over the
// game's data: both in one run, on the same characters.
const proposals = Object.fromEntries(await Promise.all([...new Set(variants.map((one) => one.proposal).filter(Boolean))].map(async (name) => [name, (await import(`./proposals/${name}.mjs`)).apply])));
const chosen = process.env.VARIANTS ? variants.filter((one) => process.env.VARIANTS.split(',').includes(one.name)) : variants;

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const plain = engine.buildContent(loadData());
let content = plain;
const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
const stageOf = (formId) => {
  let stage = 0;
  for (let form = formId ? plain.evolutionsById[formId] : null; form; form = form.from ? plain.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
const BEFORE = 'class:';
const formsAt = (stage) => (stage === 0 ? plain.classes.map((one) => BEFORE + one.id) : plain.evolutions.filter((form) => stageOf(form.id) === stage).map((form) => form.id));
const classOf = (form) => (form.startsWith(BEFORE) ? form.slice(BEFORE.length) : plain.evolutionsById[form].classId);
const nameOf = (form) => plain.evolutionsById[form]?.name ?? plain.classesById[classOf(form)].name;

// --- A variant of the game ---------------------------------------------------

const times = (value, by) => (Array.isArray(value) ? value.map((one) => times(one, by)) : typeof value === 'number' ? Math.round(value * by * 10000) / 10000 : value);
function at(data, path) {
  const [head, ...rest] = path.split('.');
  const [kind, id] = head.split(':');
  const own = { skill: () => data.evolutions.skills.find((one) => one.id === id) ?? data.skills.find((one) => one.id === id), trait: () => data.evolutions.evolutions.find((one) => one.id === id)?.trait, form: () => data.evolutions.evolutions.find((one) => one.id === id), class: () => data.classes.find((one) => one.id === id) }[kind];
  let value = own ? own() : data[head];
  if (kind === 'trait' || (kind === 'skill' && !['cooldown', 'once', 'mana'].includes(rest[0]))) value = value?.params;
  for (const key of rest) value = value?.[key];
  return value;
}
// The blows of the forms, each its own number, so that a changed one does
// not pass to the forms after it.
function blowsOf(data, blow) {
  for (const form of data.evolutions.evolutions) form.weaponDamage = Math.round(engine.weaponShareOf(form.id, plain) * (blow[form.id] ?? 1) * 10000) / 10000;
}
const alone = (variant) => Boolean(variant.each || variant.own);
const measuredIn = (variant, form) => !variant.own || Boolean(variant.own[form]);
let made = null;
const strengths = new Map();
function dataOf({ variant, form }) {
  const data = loadData();
  const list = alone(variant) ? [variants.find((one) => one.name === (variant.on ?? variants[0].name)), variant.own?.[form] ?? variant.each] : [variant];
  const blow = {};
  const own = (text) => text.replaceAll('*', form);
  for (const one of list) {
    if (one.proposal) proposals[one.proposal](data);
    for (const [id, by] of Object.entries(one.blow ?? {})) blow[own(id)] = (blow[own(id)] ?? 1) * by;
    for (const [path, value] of Object.entries(one.set ?? {})) {
      const cost = own(path).match(/^skill:([^.]+)\.mana$/);
      if (cost) (data.evolutions.skills.find((skill) => skill.id === cost[1]) ?? data.skills.find((skill) => skill.id === cost[1])).mana = value;
      else put(data, own(path), value);
    }
    for (const [path, by] of Object.entries(one.times ?? {})) if (at(data, own(path)) !== undefined) put(data, own(path), times(at(data, own(path)), by));
  }
  if (Object.keys(blow).length > 0) blowsOf(data, blow);
  return data;
}
function use(job) {
  const key = alone(job.variant) ? `${job.variant.name}|${job.form}` : job.variant.name;
  if (made?.key === key) return;
  made = { key, job };
  strengths.clear();
  content = engine.buildContent(dataOf(job));
}
const LETTERS = { S: 'strength', Z: 'dexterity', V: 'vitality', E: 'endurance', I: 'intellect', M: 'wisdom', P: 'perception', W: 'will' };
const spreadOf = (text) => Object.fromEntries([...text.matchAll(/([A-Z])(\d+)/g)].map(([, letter, part]) => [LETTERS[letter], Number(part)]));
// The spread a variant gives a form: its own, or that of the form before it
// up to one that lives by other stats.
function spreadFor(formId, variant) {
  const { spreads } = alone(variant) ? variants.find((one) => one.name === (variant.on ?? variants[0].name)) : variant;
  if (!spreads) return null;
  if (formId.startsWith(BEFORE)) return spreads[formId] ? spreadOf(spreads[formId]) : null;
  for (let form = plain.evolutionsById[formId]; form; form = form.from ? plain.evolutionsById[form.from] : null) {
    if (spreads[form.id]) return spreadOf(spreads[form.id]);
    if (form.autoPoints) return null;
  }
  return null;
}

// --- A character as a form ------------------------------------------------------

const orderOf = (key) => {
  const auto = engine.autoPointsOf(key, plain);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || plain.statIds.indexOf(a) - plain.statIds.indexOf(b));
  return [...taken, ...plain.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
// The skills of a class before its evolution: those of one of its three
// paths, its own first and the next one's after it.
function skillsBefore(classId, classLevel, turn) {
  const own = content.skills.filter((skill) => skill.classId === classId && !skill.evolution).map((skill) => skill.id);
  const points = Math.max(0, Math.min(classLevel, 49) - 9);
  const top = content.balance.skills.maxLevel;
  return { ...(points > 0 && { [own[turn % 3]]: Math.min(top, points) }), ...(points > top && { [own[(turn + 1) % 3]]: Math.min(top, points - top) }) };
}
function asForm({ character: own, equipped, kits }, formId, classLevel, variant, turn = 0) {
  const classId = classOf(formId);
  const form = formId.startsWith(BEFORE) ? null : content.evolutionsById[formId];
  const key = engine.gearKey(classId, form?.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content)), orderOf(key)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  const { evolution: _was, ...kept } = own;
  const character = { ...kept, classId, ...(form && { evolution: form.id }), classLevel, position: content.classesById[classId].position, skills: form ? evolvedSkills(form, classLevel, content) : (kits?.[classId] ?? skillsBefore(classId, classLevel, turn)), points: {} };
  character.points = engine.autoDistribute(character, content);
  const weights = spreadFor(formId, variant);
  if (weights) {
    const all = Object.values(character.points).reduce((sum, one) => sum + one, 0);
    const parts = Object.values(weights).reduce((sum, one) => sum + one, 0);
    character.points = Object.fromEntries(Object.entries(weights).map(([id, part]) => [id, Math.floor((all * part) / parts)]));
    character.points[Object.keys(weights)[0]] += all - Object.values(character.points).reduce((sum, one) => sum + one, 0);
  }
  return {
    character,
    name: 'x',
    equipped: equipped.map((item) => {
      const fit = engine.regearItem(item, key, content) ?? item;
      return { ...fit, affixes: (fit.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) };
    }),
  };
}

// --- The measures ------------------------------------------------------------------

const champion = (floor) => engine.towerFloor(floor, content).encounter.champion === true;
const enter = (one, floor, seed, partners) => engine.towerFight({ character: one.character, equipped: one.equipped, name: 'x', floor, seed, ...(partners.length > 0 && { partners }) }, content).result === 'success';
function climb(one, tag, partners) {
  const wins = (floor) => {
    for (let attempt = 0; attempt < (champion(floor) ? 6 : 2); attempt++) if (enter(one, floor, `${SALT}tower:${tag}:${floor}:${attempt}`, partners)) return true;
    return false;
  };
  let floor = Math.max(1, one.character.level - 40 - content.towers.firstFloorLevel + 1);
  while (floor > 1 && (champion(floor) || !wins(floor))) floor = Math.max(1, floor - 7);
  let top = floor;
  while (top < floor + 700 && wins(top)) top += 1;
  return top - 1;
}
// The game with every creature `k` steps of a tenth stronger, by its own
// numbers (data/monsters.json).
function stronger(k) {
  if (!strengths.has(k)) {
    const data = dataOf(made.job);
    const by = 0.3 * 1.1 ** k;
    for (const monster of data.monsters) {
      monster.hpFactor *= by;
      for (const one of [monster, ...(monster.shapes ?? [])]) if (one.attack) one.attack.damageFactor *= by;
    }
    if (strengths.size > 40) strengths.clear();
    strengths.set(k, engine.buildContent(data));
  }
  return strengths.get(k);
}
function explore(one, k, seed, companions) {
  const game = stronger(k);
  const area = areaForLevel(one.character.level, game);
  const place = game.areasById[area.id] ? game : { ...game, areasById: { ...game.areasById, [area.id]: area } };
  const hp = engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'x' }, game).maxHp;
  return engine.simulateHunt({ character: one.character, equipped: one.equipped, hp, name: 'x', areaId: area.id, minutes: 240, seed: `${SALT}${seed}`, companions }, place).result !== 'fainted';
}
// The same with two allies' echoes at its side (a Drużyna's trip, `roster`),
// against the same creatures.
function exploreWith(one, k, seed, allies) {
  const game = stronger(k);
  const area = areaForLevel(one.character.level, game);
  const place = game.areasById[area.id] ? game : { ...game, areasById: { ...game.areasById, [area.id]: area } };
  const roster = [one, ...allies].map((of, index) => ({ id: `p${index}`, character: of.character, equipped: of.equipped, name: 'x', hp: engine.playerCombatant({ character: of.character, equipped: of.equipped, name: 'x' }, game).maxHp, potions: {}, trophies: {} }));
  return engine.simulateHunt({ character: one.character, equipped: one.equipped, hp: roster[0].hp, name: 'x', areaId: area.id, minutes: 240, seed: `${SALT}${seed}`, roster, self: 'p0' }, place).result !== 'fainted';
}
function hardest(one, tag, companions, allies = null) {
  let [low, high] = [0, 40];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ([0, 1, 2, 3].filter((time) => (allies ? exploreWith(one, middle, `${tag}:${time}`, allies) : explore(one, middle, `${tag}:${time}`, companions))).length >= 2) low = middle;
    else high = middle;
  }
  return low;
}
const SCORE = { win: 1, draw: 0.5, loss: 0 };

// A duel followed move by move: who moved first and whether it won, and for
// each side what it healed in its own HP, its moves with a skill and without
// one, and whether it ended with no mana for any of its skills.
function followed(attacker, defender, seed) {
  const sides = [duelist(attacker, 'a0', 'ally', content), duelist(defender, 'e0', 'enemy', content)];
  const fight = simulateFight({ allies: [sides[0]], enemies: [sides[1]], rng: createRng(`arena:${seed}`), content, record: true });
  const shares = sides.map((side) => Math.max(0, fight.units.find((one) => one.id === side.id).hp) / side.maxHp);
  const won = fight.won;
  const first = fight.events.find((event) => event.t > 0 && (event.actor === 'a0' || event.actor === 'e0'))?.actor;
  const told = sides.map((side) => {
    const turns = new Map();
    let healed = 0;
    for (const event of fight.events) {
      if (event.kind === 'heal' && event.target === side.id) healed += event.amount ?? 0;
      if (event.t > 0 && event.actor === side.id && ['hit', 'miss', 'skill', 'heal', 'shield'].includes(event.kind)) turns.set(event.t, turns.get(event.t) || Boolean(event.skill));
    }
    const skills = [...turns.values()];
    const costs = side.skills.map((skill) => skill.mana ?? 0).filter((mana) => mana > 0);
    return { healed: healed / side.maxHp, turns: skills.length, cast: skills.filter(Boolean).length, dry: costs.length > 0 && fight.units.find((one) => one.id === side.id).mana < Math.min(...costs) ? 1 : 0 };
  });
  return { first: won === null ? 0.5 : Number((first === 'a0') === won), told };
}

// What a form is good at and what it is not, in the words of its card (the
// author, 30.12.2026: „Lodowy Bóg ma niby w słabych stronach walki przeciw
// pojedynczym bossom a zadaje im absurdalny damage”, „Archanioł z kolei
// potrafi leczyć od 0 do 100 praktycznie co 5 ruchów”). An attack on the
// Postrach Krainy of its level, alone and with two companions (`terror`,
// `crew`), its own moves there (`lives`) and what a move takes (`strike`);
// its strongest single blow (`peak`); what it takes from four creatures
// against what it takes from one in as many moves (`crowd`); of its own full
// HP, all it heals in five of its moves (`mends`), the most in any five
// (`climbs`), and the most at once (`gulp`), there and in duels (`duelMends`,
// `duelClimbs`); and in duels its strongest blow of the rival's full HP
// (`blow`).
function toldOf(fight, id, maxHp) {
  const turns = [];
  let [dealt, peak, healed, gulp, risen] = [0, 0, 0, 0, 0];
  for (const event of fight.events) {
    if (event.t > 0 && event.actor === id && ['hit', 'crit', 'miss', 'skill', 'heal', 'shield'].includes(event.kind) && turns.at(-1)?.t !== event.t) turns.push({ t: event.t, healed: 0 });
    if (event.actor === id && Number.isFinite(event.damage) && event.target !== id) {
      dealt += event.damage;
      peak = Math.max(peak, event.damage);
    }
    if (event.kind === 'heal' && event.target === id && Number.isFinite(event.amount)) {
      if (event.revived || /wstaje/.test(event.text ?? '')) risen += 1;
      else {
        healed += event.amount;
        gulp = Math.max(gulp, event.amount);
        if (turns.length > 0) turns.at(-1).healed += event.amount;
      }
    }
  }
  const five = turns.map((_, at) => turns.slice(at, at + 5).reduce((sum, turn) => sum + turn.healed, 0));
  // The bar of its HP: the highest it rises from a low within five of its
  // own moves, a rise from the dead with it.
  let swing = 0;
  const bar = [];
  let turn = 0;
  for (const event of fight.events) {
    if (event.t > 0 && event.actor === id && event.t !== bar.at(-1)?.t && ['hit', 'crit', 'miss', 'skill', 'heal', 'shield'].includes(event.kind)) turn += 1;
    if (event.target !== id || !Number.isFinite(event.hp)) continue;
    const now = event.hp / maxHp;
    for (let at = bar.length - 1; at >= 0 && bar[at].turn >= turn - 5; at--) swing = Math.max(swing, now - bar[at].now);
    bar.push({ t: event.t, turn, now });
  }
  return { moves: turns.length, dealt, peak, mends: turns.length > 0 ? (healed / maxHp / turns.length) * 5 : 0, climbs: Math.max(0, ...five) / maxHp, gulp: gulp / maxHp, risen, swing };
}
function terrorOf(one, classLevel) {
  const at = engine.worldBossLevelOf(one.character.level, classLevel);
  const bands = engine.worldBossBands(content);
  const band = bands.find((each) => at <= each.maxLevel) ?? bands.at(-1);
  return { id: band.boss.id, region: band.region, level: at, hp: 1e14, maxHp: 1e14 };
}
function sidesOf({ fighter, index, form, classLevel, variant }) {
  use({ variant, form });
  const one = asForm(fighter, form, classLevel, variant, index);
  const { level } = one.character;
  const boss = terrorOf(one, classLevel);
  const plan = playerOf('realistic', one.character.classId, Math.max(30, level), content, 0).plan;
  const companions = companionsOf(plan, level, index, content);
  const times = Array.from({ length: REPEAT * 2 }, (_, time) => time);
  const alone = times.map((time) => {
    const fight = engine.worldBossFight({ character: one.character, equipped: one.equipped, name: 'x', companions: [], boss, seed: `${SALT}terror:${index}:${time}` }, content);
    return { damage: fight.damage, ...toldOf(fight.replay, 'a0', fight.replay.allies[0].maxHp) };
  });
  const crew = times.map((time) => engine.worldBossFight({ character: one.character, equipped: one.equipped, name: 'x', companions, boss, seed: `${SALT}crew:${index}:${time}` }, content).damage);
  // Four of the land's ordinary creatures, or one, that stand whatever is
  // done to them and strike at a tenth, for twelve of its moves.
  const area = areaForLevel(level, content);
  const kinds = [...new Set((area.encounters ?? []).flatMap((encounter) => encounter.monsters))].filter((id) => content.monstersById[id]);
  const against = (count, time) => {
    const unit = engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'x', area }, content);
    const enemies = Array.from({ length: count }, (_, place) => {
      const id = kinds[(index + place) % kinds.length];
      const made = engine.monsterCombatant({ monsterId: id, monster: content.monstersById[id], level, id: `e${place}`, strength: [0.1, 1] }, content);
      return { ...made, maxHp: 1e12, hp: 1e12 };
    });
    const fight = simulateFight({ allies: [unit], enemies, rng: createRng(`${SALT}crowd:${index}:${count}:${time}`), content, record: true, maxActions: 12 * (count + 1) });
    const { moves } = toldOf(fight, 'a0', unit.maxHp);
    return enemies.reduce((sum, foe) => sum + (1e12 - fight.units.find((each) => each.id === foe.id).hp), 0) / Math.max(1, moves);
  };
  const lone = kinds.length > 0 ? mean(times.map((time) => against(1, time))) : 0;
  const crowd = kinds.length > 0 ? mean(times.map((time) => against(4, time))) : 0;
  const rivals = formsAt(STAGE).filter((id) => id !== form);
  const duels = rivals.map((id, place) => {
    const rival = asForm(fighter, id, classLevel, variant, index + 1);
    const sides = [duelist(one, 'a0', 'ally', content), duelist(rival, 'e0', 'enemy', content)];
    const fight = simulateFight({ allies: [sides[0]], enemies: [sides[1]], rng: createRng(`arena:${SALT}sides:${index}:${form}:${id}:${place}`), content, record: true });
    return { won: fight.won === null ? 0.5 : Number(fight.won), blow: toldOf(fight, 'a0', sides[0].maxHp).peak / sides[1].maxHp, ...toldOf(fight, 'a0', sides[0].maxHp) };
  });
  const of = (list, key) => mean(list.map((each) => each[key]));
  return {
    terror: of(alone, 'damage'),
    crew: mean(crew),
    lives: of(alone, 'moves'),
    strike: of(alone, 'damage') / Math.max(1, of(alone, 'moves')),
    peak: of(alone, 'peak'),
    lone,
    crowdly: crowd,
    crowd: lone > 0 ? crowd / lone : 0,
    mends: of(alone, 'mends'),
    climbs: of(alone, 'climbs'),
    gulp: of(alone, 'gulp'),
    won: of(duels, 'won'),
    blow: of(duels, 'blow'),
    duelMends: of(duels, 'mends'),
    duelClimbs: of(duels, 'climbs'),
    duelMoves: of(duels, 'moves'),
    swing: of(alone, 'swing'),
    duelSwing: of(duels, 'swing'),
    swings: duels.map((each) => each.swing),
  };
}

function measure(job) {
  return places?.includes('sides') ? sidesOf(job) : measured(job);
}

function measured({ fighter, index, form, classLevel, variant }) {
  use({ variant, form });
  const one = asForm(fighter, form, classLevel, variant, index);
  // `drop`: the form without its first (0) or its second (1) skill, against
  // the others as they are.
  if (variant.drop !== undefined && content.evolutionsById[form]) one.character.skills = Object.fromEntries(Object.entries(one.character.skills).filter(([id]) => id !== content.evolutionsById[form].skills[variant.drop]));
  // `instead`: another skill in the place of one of the form's ({ skill: other }), at its own top level.
  for (const [id, other] of Object.entries(variant.instead ?? {})) if (one.character.skills[id]) one.character.skills = { ...Object.fromEntries(Object.entries(one.character.skills).filter(([own]) => own !== id)), [other]: engine.topLevel(content.skillsById[other], content) };
  const rivals = formsAt(STAGE).filter((id) => id !== form);
  const lines = { warrior: formsAt(STAGE).filter((id) => classOf(id) === 'warrior').at(-1), archer: formsAt(STAGE).find((id) => classOf(id) === 'archer') };
  const mates = [lines.warrior, lines.archer].map((id) => asForm(fighter, id, classLevel, variant));
  const plan = playerOf('realistic', one.character.classId, Math.max(30, one.character.level), content, 0).plan;
  const companions = companionsOf(plan, one.character.level, index, content);
  const from = STAGE === 0 ? null : (content.evolutionsById[form].from ?? BEFORE + classOf(form));
  // The path the first form grows from, for the class before it.
  const path = STAGE === 1 ? content.skills.filter((skill) => skill.classId === classOf(form) && !skill.evolution).findIndex((skill) => skill.id === content.evolutionsById[form].path) : 0;
  const past = from ? asForm(fighter, from, classLevel, variant, Math.max(0, path)) : null;
  let judged = 0;
  let [fights, turns] = [0, 0];
  const lengths = [];
  const duel = (attacker, defender, seed) => {
    const fought = engine.arenaDuel({ attacker, defender, seed: `${SALT}${seed}` }, content, { record: false });
    if (fought.limit) judged += 1;
    fights += 1;
    turns += fought.moves;
    if (!seed.startsWith('prev')) lengths.push(fought.limit ? -fought.moves : fought.moves);
    return SCORE[fought.result];
  };
  const again = (measured) => mean(Array.from({ length: REPEAT }, (_, time) => measured(time)));
  const whole = bosses.reduce((sum, boss) => sum + boss.weight, 0);
  const wanted = (place) => !places || places.includes(place);
  // Alone only before the first evolution: later hardly anyone goes so (the
  // author, 23.12.2026), with companions or with allies' echoes instead.
  const lone = STAGE === 0 && wanted('lone') ? again((time) => hardest(one, `lone:${index}:${time}`, [])) : null;
  const team = wanted('team') ? again((time) => hardest(one, `team:${index}:${time}`, companions)) : null;
  const seeds = STAGE === 0 ? 4 * REPEAT : REPEAT;
  // The duels, form by form of its stage, and then all of them together.
  const against = !wanted('duels') ? null : Object.fromEntries(rivals.map((id) => {
    const rival = asForm(fighter, id, classLevel, variant, index + 1);
    return [id, mean(Array.from({ length: seeds }, (_, time) => [duel(one, rival, `duel:${index}:${form}:${id}:${time}`), 1 - duel(rival, one, `duel:${index}:${id}:${form}:${time}`)]).flat())];
  }));
  const found = {
    ...(wanted('solo') && { solo: again((time) => climb(one, `${index}:${time}`, [])) }),
    ...(wanted('party') && { party: again((time) => climb(one, `${index}:${time}`, mates)) }),
    ...(lone !== null && { lone }),
    ...(team !== null && { team }),
    ...(wanted('echo') && { echo: again((time) => hardest(one, `echo:${index}:${time}`, [], mates)) }),
    ...(against && { duels: mean(Object.values(against)) }),
    boss: !wanted('boss') ? 1 : bosses.reduce((sum, boss, place) => sum + (boss.weight / whole) * engine.guildBeastFight({ character: one.character, equipped: one.equipped, name: 'x', beast: { monsterId: boss.monsterId, areaId: boss.areaId, level: one.character.level, hp: 1e12, maxHp: 1e12 }, seed: `${SALT}boss:${index}:${place}` }, content).damage, 0),
  };
  // The same as sums that can be set side by side with another variant's: the
  // damage on the Brama's and the Leże's bosses, and that of an attack on the
  // Postrach Krainy, alone (`terrorLog`) and with two companions (`crewLog`).
  if (wanted('boss')) found.bossLog = Math.log(Math.max(1, found.boss));
  if (places?.includes('crew')) {
    const boss = terrorOf(one, classLevel);
    const attack = (tag, with_) => again((time) => engine.worldBossFight({ character: one.character, equipped: one.equipped, name: 'x', companions: with_, boss, seed: `${SALT}${tag}:${index}:${time}` }, content).damage);
    found.terrorLog = Math.log(Math.max(1, attack('terror', [])));
    found.crewLog = Math.log(Math.max(1, attack('crew', companions)));
  }
  // The same character as the form before this one, in the same places (the
  // author, 30.12.2026: „pamiętaj ze kazda kolejna forma musi być silniejsza
  // też”): how many floors higher the new one climbs (`upSolo`, `upParty`),
  // how many steps of a tenth stronger creatures it stands (`upTeam`,
  // `upEcho`) and how much more it takes from the bosses and the Postrach
  // (`upBoss`, `upCrew`, as logs); the duels won against it are `prev`.
  if (places?.includes('steps') && past) {
    const terror = terrorOf(one, classLevel);
    const hits = (of, tag, with_) => Math.log(Math.max(1, again((time) => engine.worldBossFight({ character: of.character, equipped: of.equipped, name: 'x', companions: with_, boss: terror, seed: `${SALT}${tag}:${index}:${time}` }, content).damage)));
    const beasts = (of) => Math.log(Math.max(1, bosses.reduce((sum, boss, place) => sum + (boss.weight / whole) * engine.guildBeastFight({ character: of.character, equipped: of.equipped, name: 'x', beast: { monsterId: boss.monsterId, areaId: boss.areaId, level: of.character.level, hp: 1e12, maxHp: 1e12 }, seed: `${SALT}boss:${index}:${place}` }, content).damage, 0)));
    found.upSolo = again((time) => climb(one, `${index}:${time}`, []) - climb(past, `${index}:${time}`, []));
    found.upParty = again((time) => climb(one, `${index}:${time}`, mates) - climb(past, `${index}:${time}`, mates));
    found.upTeam = again((time) => hardest(one, `team:${index}:${time}`, companions) - hardest(past, `team:${index}:${time}`, companions));
    found.upEcho = again((time) => hardest(one, `echo:${index}:${time}`, [], mates) - hardest(past, `echo:${index}:${time}`, [], mates));
    found.upBoss = beasts(one) - beasts(past);
    found.upCrew = hits(one, 'crew', companions) - hits(past, 'crew', companions);
  }
  const judge = judged / (rivals.length * seeds * 2);
  const moves = fights > 0 ? turns / fights : 0;
  // Its duels told move by move: against its copy, and against every rival once.
  const mirror = against && Array.from({ length: 4 }, (_, time) => followed(one, one, `${SALT}mirror:${index}:${form}:${time}`).first);
  const told = against && index % 4 === 0 ? rivals.map((id) => followed(one, asForm(fighter, id, classLevel, variant, index + 1), `${SALT}told:${index}:${form}:${id}`)) : null;
  const battles = [];
  // The battles of three on three, each side with the same two companions;
  // three pairs of them take turns, so that no kind of help decides it all.
  const battle = STAGE === 0 || !wanted('battle') ? null : (() => {
    const { level } = one.character;
    const pairs = ['warrior', 'mage', 'cleric'].map((id, set) => companionsOf(playerOf('realistic', id, Math.max(30, level), content, set).plan, level, set, content).slice(0, 2));
    const all = formsAt(STAGE);
    const fought = (attacker, defender, seed) => {
      const { result, limit, moves: long } = engine.teamBattle({ attacker, defender, seed }, content, { record: false });
      battles.push(limit ? -long : long);
      return result;
    };
    return mean(rivals.flatMap((id) => {
      const [mine, theirs] = [one, asForm(fighter, id, classLevel, variant, index + 1)].map((of) => ({ ...of, companions: pairs[(index + all.indexOf(form) + all.indexOf(id)) % 3] }));
      return Array.from({ length: REPEAT }, (_, time) => [
        SCORE[fought(mine, theirs, `${SALT}battle:${index}:${form}:${id}:${time}`)],
        1 - SCORE[fought(theirs, mine, `${SALT}battle:${index}:${id}:${form}:${time}`)],
      ]).flat();
    }));
  })();
  // What it is by the numbers: its blows in a time and its HP over those of
  // the stage's first form on the same character, and what it keeps out.
  const [now, first] = [one, asForm(fighter, formsAt(STAGE)[0], classLevel, variant)].map((of) => engine.combatValues(of.character, of.equipped, content));
  const kit = { blow: (now.damage * now.speed * now.spell) / (first.damage * first.speed * first.spell), hp: now.maxHp / first.maxHp, armor: now.reduction, resist: now.magicResist, dodge: now.dodge, crit: now.crit, will: now.effectResist, blowsToFall: first.maxHp / (first.damage * first.spell) };
  return {
    ...found,
    against,
    judge,
    moves,
    ...(battle !== null && { battle }),
    ...kit,
    lengths,
    battles,
    ...(mirror && { mirror }),
    ...(told && { told }),
    ...(past && wanted('prev') && {
      prev: mean(Array.from({ length: 6 }, (_, time) => [duel(one, past, `prev:${index}:${time}`), 1 - duel(past, one, `prev:${index}:${time}:d`)]).flat()),
      step: 1.1 ** (STAGE === 0 || team === null ? 0 : team - hardest(past, `team:${index}:0`, companions)),
    }),
  };
}

if (!isMainThread) {
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    try {
      parentPort.postMessage({ key: job.key, out: measure(job) });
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
      const worker = new Worker(fileURLToPath(import.meta.url));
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
  if (failed !== null) console.log(`stopped: some fights failed at ${failed}`);
  return jobs.map((_, index) => out.get(index));
}

// --- The characters ---------------------------------------------------------------

// SALT=low…: the first levels in place of those before the evolution.
const LEVELS = { 0: SALT.startsWith('low') ? [2, 4, 6, 9, 12, 15, 18, 21, 24] : [26, 30, 34, 38, 43, 48], 1: [55, 66, 80], 2: [93, 118, 150], 3: [178, 215, 262], 4: [285, 310, 340], 5: [362, 395, 430] };
const CLASS_LEVELS = { 4: [306, 325, 350, 385], 5: [406, 430, 460, 495] };
// The model's level at a class level, between its points.
const PACE = Array.from({ length: 50 }, (_, step) => (step + 1) * 10).map((level) => [typicalCharacter('mage', level, plain).character.classLevel, level]);
const levelAt = (classLevel) => {
  const next = PACE.findIndex(([one]) => one >= classLevel);
  if (next <= 0) return PACE.at(next)[1];
  const [[a, x], [b, y]] = [PACE[next - 1], PACE[next]];
  return x + ((y - x) * (classLevel - a)) / Math.max(1, b - a);
};
// A character grown to a class level: as many levels above or below the
// model's as it is now, its gear as much higher, every number of it by the
// budget of its level.
function grown({ character, equipped }, classLevel) {
  const ahead = Math.max(-30, Math.min(30, character.level - levelAt(character.classLevel)));
  const level = Math.min(plain.balance.progression.maxLevel, Math.round(levelAt(classLevel) + ahead));
  const by = level - character.level;
  const base = (one) => engine.budget(one, plain.rarities[0].budget, plain.balance);
  const scaled = (value, share) => (value === undefined ? undefined : Math.round(value * share));
  return {
    character: { ...character, level, classLevel },
    equipped: equipped.map((item) => {
      const next = Math.max(1, (item.level ?? 1) + by);
      const share = base(next) / base(item.level ?? 1);
      const affixes = engine.affixShare(item.level ?? 1, item.rarity ?? 'rare', plain);
      const more = affixes > 0 ? engine.affixShare(next, item.rarity ?? 'rare', plain) / affixes : share;
      return {
        ...item,
        level: next,
        ...(item.damage && { damage: { min: scaled(item.damage.min, share), max: scaled(item.damage.max, share) } }),
        ...(item.armor !== undefined && { armor: scaled(item.armor, share) }),
        ...(item.implicit && { implicit: { ...item.implicit, value: scaled(item.implicit.value, share) } }),
        affixes: (item.affixes ?? []).map((affix) => ({ ...affix, value: scaled(affix.value, more) })),
      };
    }),
  };
}

async function main() {
  const started = performance.now();
  let people;
  if (ROSTER === 'real') {
    const all = (await live()).filter((one) => (STAGE > 3 ? one.stage >= 3 : one.stage === STAGE)).sort((a, b) => a.fighter.character.classLevel - b.fighter.character.classLevel);
    const some = all.length <= MANY ? all : Array.from({ length: MANY }, (_, place) => all[Math.floor(((place + 0.5) * all.length) / MANY)]);
    people = some.map(({ fighter }, place) => {
      if (STAGE <= 3) return { fighter, classLevel: fighter.character.classLevel };
      const classLevel = Math.max(CLASS_LEVELS[STAGE][place % CLASS_LEVELS[STAGE].length], fighter.character.classLevel);
      return { fighter: grown(fighter, classLevel), classLevel };
    });
  } else {
    people = Array.from({ length: MANY }, (_, place) => {
      const level = LEVELS[STAGE][place % LEVELS[STAGE].length];
      const one = playerOf('realistic', plain.classes[place % 5].id, level, plain, Math.floor(place / LEVELS[STAGE].length));
      return { fighter: { character: one.character, equipped: one.equipped }, classLevel: one.character.classLevel };
    });
  }
  // Before the evolution each fights with skills the live game's characters
  // of that class really have at about its level: those of the five nearest
  // to it in class level take turns.
  if (STAGE === 0 && ROSTER === 'real') {
    const known = Object.fromEntries(plain.classes.map(({ id }) => [id, people.filter(({ fighter }) => fighter.character.classId === id && Object.values(fighter.character.skills ?? {}).some((level) => level > 0)).map(({ fighter, classLevel }) => ({ classLevel, skills: fighter.character.skills }))]));
    people = people.map((one, index) => ({ ...one, fighter: { ...one.fighter, kits: Object.fromEntries(Object.entries(known).flatMap(([id, list]) => {
      if (list.length < LEAST) return [];
      const near = [...list].sort((a, b) => Math.abs(a.classLevel - one.classLevel) - Math.abs(b.classLevel - one.classLevel)).slice(0, 5);
      return [[id, near[index % near.length].skills]];
    })) } }));
    const pairs = new Map();
    for (const [id, list] of Object.entries(known)) for (const { skills } of list) { const pair = `${id}: ${Object.keys(skills).filter((skill) => skills[skill] > 0).sort().join(' + ')}`; pairs.set(pair, (pairs.get(pair) ?? 0) + 1); }
    for (const [pair, count] of pairs) if (count >= LEAST) console.log(`  (${count} × ${pair})`);
  }
  const forms = formsAt(STAGE);
  console.log(`=== formy ${ROSTER} etap ${STAGE}, postaci ${people.length}`);
  if (people.length < LEAST) return console.log('  (za mało postaci)');
  const jobs = chosen.flatMap((variant) => forms.filter((form) => measuredIn(variant, form)).flatMap((form) => people.map(({ fighter, classLevel }, index) => ({ fighter, index, form, classLevel, variant }))));
  const out = await run(jobs);
  if (places?.includes('sides')) {
    const OWN = ['mends', 'climbs', 'gulp', 'won', 'blow', 'duelMends', 'duelClimbs', 'crowd', 'lives', 'duelMoves', 'swing', 'duelSwing'];
    for (const variant of chosen) {
      const swings = new Map();
      const rows = jobs.flatMap((job, place) => {
        if (job.variant !== variant || !out[place]) return [];
        const { swings: own, ...rest } = out[place];
        swings.set(job.form, [...(swings.get(job.form) ?? []), ...own]);
        return [{ form: job.form, index: job.index, ...rest }];
      });
      const usual = new Map();
      for (const row of rows) for (const key of Object.keys(row)) if (!['form', 'index', ...OWN].includes(key)) {
        const name = `${row.index}|${key}`;
        if (!usual.has(name)) usual.set(name, mean(rows.filter((each) => each.index === row.index).map((each) => each[key])));
      }
      for (const form of forms) {
        const own = rows.filter((row) => row.form === form);
        if (own.length < LEAST) continue;
        const told = Object.fromEntries(Object.keys(own[0]).filter((key) => !['form', 'index'].includes(key)).map((key) => [key, Number(mean(own.map((row) => (OWN.includes(key) ? row[key] : row[key] / Math.max(1e-9, usual.get(`${row.index}|${key}`))))).toFixed(3))]));
        const long = swings.get(form).sort((a, b) => a - b);
        const share = (part) => Number(long[Math.min(long.length - 1, Math.floor(part * long.length))].toFixed(3));
        console.log(`FS ${JSON.stringify({ stage: STAGE, roster: ROSTER, variant: variant.name, form, ...told, swing50: share(0.5), swing90: share(0.9), swing98: share(0.98) })}`);
      }
    }
    console.log(`  (${Math.round((performance.now() - started) / 1000)} s)`);
    return undefined;
  }
  // The damage on a boss against the mean of the stage's forms on the same
  // character, of the variant itself or of the one it changes a form of.
  const bossOf = (variant, index) => {
    const of = alone(variant) || variant.drop !== undefined ? (chosen.find((one) => one.name === (variant.on ?? variants[0].name)) ?? variant) : variant;
    return mean(jobs.flatMap((job, place) => (job.variant === of && job.index === index && out[place] ? [out[place].boss] : [])));
  };
  const means = new Map(chosen.flatMap((variant) => people.map((_, index) => [`${variant.name}|${index}`, bossOf(variant, index)])));
  jobs.forEach((job, place) => {
    if (out[place]) out[place].boss /= means.get(`${job.variant.name}|${job.index}`);
  });
  const spread = (lengths) => {
    const long = lengths.map(Math.abs).sort((a, b) => a - b);
    const at = (part) => long[Math.min(long.length - 1, Math.floor(part * long.length))];
    return { n: long.length, p10: at(0.1), p25: at(0.25), p50: at(0.5), p75: at(0.75), p90: at(0.9), mean: Number(mean(long).toFixed(1)), judge: Number(mean(lengths.map((one) => Number(one <= 0))).toFixed(4)), short: Number(mean(long.map((one) => Number(one <= 8))).toFixed(4)) };
  };
  for (const variant of chosen) {
    const rows = jobs.flatMap((job, place) => (job.variant === variant && out[place] ? [{ form: job.form, ...out[place] }] : []));
    if (people.length >= LEAST && rows.some((one) => one.lengths.length > 0)) {
      const told = rows.flatMap((one) => (one.told ?? []).map((duel) => ({ classId: classOf(one.form), first: duel.first, ...duel.told[0] })));
      const byClass = (key) => Object.fromEntries(plain.classes.map(({ id }) => [id, told.filter((one) => one.classId === id)]).filter(([, list]) => list.length > 0).map(([id, list]) => [id, Number((key === 'cast' ? list.reduce((sum, one) => sum + one.cast, 0) / list.reduce((sum, one) => sum + one.turns, 0) : mean(list.map((one) => one[key]))).toFixed(3))]));
      console.log(`MV ${JSON.stringify({ stage: STAGE, roster: ROSTER, variant: variant.name, ...spread(rows.flatMap((one) => one.lengths)), copy: Number(mean(rows.flatMap((one) => one.mirror)).toFixed(3)), first: Number(mean(told.map((one) => one.first)).toFixed(3)), healed: byClass('healed'), cast: byClass('cast'), dry: byClass('dry') })}`);
    }
    if (people.length >= LEAST && rows.some((one) => one.battles.length > 0)) console.log(`BV ${JSON.stringify({ stage: STAGE, roster: ROSTER, variant: variant.name, ...spread(rows.flatMap((one) => one.battles)) })}`);
    for (const form of forms) {
      const own = jobs.flatMap((job, place) => (job.variant === variant && job.form === form && out[place] ? [out[place]] : []));
      if (own.length < LEAST) continue;
      const row = Object.fromEntries(Object.keys(own[0]).filter((key) => !['against', 'lengths', 'battles', 'mirror', 'told'].includes(key)).map((key) => {
        const values = own.map((one) => one[key]);
        return [key, Number(mean(values).toFixed(['solo', 'party', 'lone', 'team', 'echo'].includes(key) ? 2 : 4))];
      }));
      console.log(`FB ${JSON.stringify({ stage: STAGE, roster: ROSTER, variant: variant.name, form, ...row })}`);
      if (!alone(variant) && own[0].against) console.log(`PR ${JSON.stringify({ stage: STAGE, roster: ROSTER, variant: variant.name, form, against: Object.fromEntries(Object.keys(own[0].against).map((id) => [id, Number(mean(own.map((one) => one.against[id])).toFixed(3))])) })}`);
    }
  }
  console.log(`  (${Math.round((performance.now() - started) / 1000)} s)`);
}

// The live game's characters seen in the last two weeks.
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
     FROM characters WHERE role = 'player' AND ${STAGE === 0 ? 'evolution IS NULL AND level >= 25' : 'evolution IS NOT NULL'} AND seen_at > ?`,
    [Date.now() - 14 * DAY],
  );
  const byId = new Map();
  for (const row of rows) {
    if (row.evolution && !plain.evolutionsById[row.evolution]) continue;
    const stored = parse(row.core, {});
    const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, plain));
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
          ...(row.evolution && { evolution: row.evolution }),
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
