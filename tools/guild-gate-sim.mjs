// The Brama Wypraw's week of bosses (src/engine/guild-gate.js,
// data/guilds.json `gate`): the usual damage of an attack at each level, and
// the week of a guild played out many times.
//
// The usual damage (`gate.typical`): the realistic player of
// tools/difficulty-sim.mjs alone (evolution, Tiers, rarities, upgrades), the
// five classes, on every elite and champion of the game at its own level,
// with HP to spare. It only weighs the levels against each other: how much
// HP a boss has comes from the members' own attacks (gateMeasure).
//
// The week: a guild of `size` members of `level`, the classes in turn, 30%
// of them weaker equipped (`low`), 50% realistic and 20% the best the game
// allows (bestPlayerOf: every profession at 100, +10, divine and
// legendary), each fighting every boss it meets with its own measured
// attack (two fights differ by about 6%; a blow p times as strong takes
// p^1.1 of the HP, measured), a boss's bar taken from such measures beside
// the last three of the week, as the game takes it (gateStrength). The
// kinds of guild (KINDS): how many of the members play on how many days,
// whether a day in the game is a day of attacks, and whether they play the
// podcięcia and the zbiórka. On a day it attacks a member makes all three
// attacks 85% of the time. A boss counts the members who were in the game
// in the last activeDays days. Attacks go to the oldest boss standing.
//
//   node tools/guild-gate-sim.mjs                          the week, sizes 3, 5, 10 and 20, levels 50, 100, 200 and 300
//   node tools/guild-gate-sim.mjs --levels 200 --sizes 5 --weeks 400
//   node tools/guild-gate-sim.mjs --closes                 a missed boss closes the way to the boss of the week
//   node tools/guild-gate-sim.mjs --days 1.1,1.2,1.2,1.3,1.3,1.4 --week 2.2   other numbers of attacks
//   node tools/guild-gate-sim.mjs --above 1                strength above the usual counts in full
//   node tools/guild-gate-sim.mjs --route                  today's route of minutes: how many attacks of such a guild its guardians take
//   node tools/guild-gate-sim.mjs --rewards                what a full week gives, against today's
//   node tools/guild-gate-sim.mjs --typical [--write]      the usual damage of each level [into data/guilds.json]

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as engine from '../src/engine/index.js';
import { shuffled } from '../src/engine/rng.js';
import { GEAR_SETS, bestPlayerOf, playerOf } from './difficulty-sim.mjs';
import { typicalClassLevel } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const TYPICAL_LEVELS = [5, 10, 20, 30, 40, 50, 60, 75, 90, 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];
const MODELS = [['low', 0.3], ['realistic', 0.5], ['best', 0.2]];
const POWER = 1.1;
const NOISE = 0.06;

// The kinds of guild: `mix` [share of members, share of days in the game],
// `idle` the share of such days without an attack, `tactics` whether the
// podcięcia (about 1.28 times the damage) and the zbiórka (1.3 times, for
// 60% of the attacks) are played.
export const KINDS = {
  zgrana: { mix: [[1, 0.95]], idle: 0, tactics: true },
  aktywna: { mix: [[0.8, 0.92], [0.2, 0.6]], idle: 0.05, tactics: false },
  zwykła: { mix: [[0.6, 0.9], [0.25, 0.6], [0.15, 0.2]], idle: 0.08, tactics: false },
  luźna: { mix: [[0.4, 0.9], [0.3, 0.5], [0.3, 0.15]], idle: 0.15, tactics: false },
};

const option = (args, name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const numbers = (text) => text.split(',').map(Number);
const mean = (values) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);

const playerFor = (model, classId, level, set, content) => (model === 'best' ? bestPlayerOf(classId, level, content, set) : playerOf(model, classId, level, content, set));

// Every boss the Brama may bring, in the first of its places.
export function gatePool(content) {
  const found = new Map();
  for (const area of content.areas) for (const id of [area.elite, area.champion]) if (id && !found.has(id)) found.set(id, { monsterId: id, areaId: area.id });
  return [...found.values()];
}

const attack = (one, level, boss, seed, content) =>
  engine.guildBeastFight({ character: one.character, equipped: one.equipped, name: 'x', beast: { ...boss, level, hp: 1e12, maxHp: 1e12 }, seed }, content).damage;

export function measureTypical(level, content) {
  const pool = gatePool(content);
  const damages = CLASSES.flatMap((classId, at) => pool.map((boss, index) => attack(playerFor('realistic', classId, level, (index + at) % GEAR_SETS, content), level, boss, `typical:${classId}:${level}:${index}`, content)));
  const rounded = Number(mean(damages).toPrecision(3));
  return Math.round(rounded);
}

// The members' strengths at a level: for each class and model, its attack on
// every boss of the pool against the usual damage of the level.
function strengthsAt(level, content) {
  const pool = gatePool(content);
  const typical = engine.gateTypical(level, content);
  const found = new Map();
  for (const classId of CLASSES) {
    for (const [model] of MODELS) {
      const one = playerFor(model, classId, level, 0, content);
      found.set(`${classId}:${model}`, new Map(pool.map((boss, index) => [boss.monsterId, attack(one, level, boss, `gate:${classId}:${model}:${index}`, content) / typical])));
    }
  }
  return found;
}

// One week: the stage states of the bosses, the share of its day's attacks
// each took when it fell on its day, and whether the boss of the week fell.
function playWeek({ size, kind, strengths, monday, seed }, content) {
  const rng = engine.createRng(seed);
  const gate = content.guilds.gate;
  const noise = () => Math.exp(NOISE * Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next()));
  // Which members have which model and which days goes by the draw, so a
  // guild of three is not always the same three.
  const spread = (index, list, at) => {
    let left = ((index + at) / size) % 1;
    for (const [value, share] of list) {
      if (left < share) return value;
      left -= share;
    }
    return list.at(-1)[0];
  };
  const [first, second, third] = [rng.next() * size, rng.next() * size, rng.int(0, 4)];
  const members = Array.from({ length: size }, (_, index) => ({
    classId: CLASSES[(index + third) % CLASSES.length],
    model: spread(index, MODELS, first),
    days: spread(index, kind.mix.map(([share, days]) => [days, share]), second),
  }));
  const hits = (member, boss) => strengths.get(`${member.classId}:${member.model}`).get(boss.monsterId);
  const seen = Array.from({ length: gate.activeDays }, () => members.map((member) => rng.chance(member.days)));
  const bosses = engine.gateBosses({ seed }, content);
  const stages = bosses.length;
  const left = new Map();
  const fell = new Map();
  // The strengths measured for each member as the last three bosses came.
  const past = new Map(members.map((member) => [member, []]));
  const come = (stage) => {
    const counted = members.filter((_, index) => seen.slice(-gate.activeDays).some((day) => day[index]));
    const strong = (counted.length > 0 ? counted : members.slice(0, 1)).map((member) => {
      const measured = hits(member, bosses[stage - 1]) * noise();
      const strength = engine.gateStrength(measured, past.get(member).slice(-3), content);
      past.get(member).push(measured);
      return strength;
    });
    const { attacks } = engine.gateTuning(stage, content);
    left.set(stage, attacks * strong.reduce((sum, one) => sum + one, 0) * engine.strikeHpGrowth(content));
  };
  for (let day = 0; day < 7; day++) {
    if (day < stages - 1) come(day + 1);
    const today = members.map((member) => rng.chance(member.days));
    seen.push(today);
    const now = monday + day * 86400000 + 12 * 3600000;
    const order = [];
    const tries = members.map((_, index) => (today[index] && !rng.chance(kind.idle) ? (rng.chance(0.85) ? 3 : rng.int(1, 2)) : 0));
    for (let round = 0; round < 3; round++) order.push(...shuffled(members.map((_, index) => index).filter((index) => tries[index] > round), rng));
    for (const [place, index] of order.entries()) {
      const states = engine.gateStates({ day, fallen: fell.keys() }, content);
      const stage = states.findIndex((state) => state === 'late' || state === 'today') + 1;
      if (stage === 0) break;
      if (!left.has(stage)) come(stage);
      let power = engine.classOfDay(members[index].classId, now, content) ? content.guilds.classDay.power : 1;
      if (kind.tactics) power *= 1.28 * (rng.chance(0.6) ? content.guilds.rally.power : 1);
      left.set(stage, left.get(stage) - hits(members[index], bosses[stage - 1]) * noise() * power ** POWER);
      if (left.get(stage) <= 0) fell.set(stage, { onDay: stage === stages || stage === day + 1, share: (place + 1) / order.length });
    }
  }
  return { fell, stages, open: Array.from({ length: stages - 1 }, (_, index) => fell.has(index + 1)).every(Boolean) };
}

export function simulateGate({ level, sizes, weeks }, content) {
  const strengths = strengthsAt(level, content);
  const monday = engine.questPeriod('weekly', Date.UTC(2026, 11, 23, 12), content).startsAt;
  const rows = [];
  for (const size of sizes) {
    for (const [name, kind] of Object.entries(KINDS)) {
      const played = Array.from({ length: weeks }, (_, week) => playWeek({ size, kind, strengths, monday, seed: `gate:${level}:${size}:${name}:${week}` }, content));
      const stages = played[0].stages;
      const daily = Array.from({ length: stages - 1 }, (_, index) => index + 1);
      const onDay = daily.map((stage) => mean(played.map((one) => (one.fell.get(stage)?.onDay ? 1 : 0))));
      const shares = played.flatMap((one) => daily.filter((stage) => one.fell.get(stage)?.onDay).map((stage) => one.fell.get(stage).share));
      rows.push({
        level,
        size,
        kind: name,
        onDay: mean(onDay),
        first: onDay[0],
        last: onDay.at(-1),
        share: mean(shares),
        beaten: mean(played.map((one) => daily.filter((stage) => one.fell.has(stage)).length)),
        open: mean(played.map((one) => (one.open ? 1 : 0))),
        weekly: mean(played.map((one) => (one.fell.has(stages) ? 1 : 0))),
        weeklyShare: mean(played.filter((one) => one.fell.has(stages)).map((one) => one.fell.get(stages).share)),
      });
    }
  }
  return rows;
}

// Today's route (guild-expedition.js): how many attacks of the same guild
// each of its guardians takes, without any bonus.
function routeAttacks(level, size, content) {
  const members = Array.from({ length: size }, (_, index) => ({ classId: CLASSES[index % 5], model: index % 10 < 3 ? 'low' : index % 10 < 8 ? 'realistic' : 'best' }));
  const route = engine.guildExpedition({ levels: members.map(() => level) }, content);
  return route.guardians.map((guardian, index) => {
    const at = engine.expeditionGuardian({ stage: index + 1, level, members: size, guardians: route.guardians }, content);
    const hits = mean(members.slice(0, 10).map((member, place) => attack(playerFor(member.model, member.classId, level, 0, content), at.level, guardian, `route:${index}:${place}`, content)));
    return at.maxHp / hits;
  });
}

// What the chests of a full week hold on average: [gold, pieces by rarity,
// items by rarity, bundles of supplies], today's route and the Brama.
export function weekRewards(level, content) {
  const classLevel = typicalClassLevel(level, content);
  const add = (into, odds, times) => {
    const total = Object.values(odds).reduce((sum, one) => sum + one, 0);
    for (const [id, weight] of Object.entries(odds)) into[id] = (into[id] ?? 0) + (times * weight) / total;
  };
  const gate = { gold: 0, materials: {}, items: {}, goods: 0 };
  const rules = content.guilds.gate;
  const lands = content.regions.map((region) => region.id);
  for (let stage = 1; stage <= engine.gateStages(content); stage++) {
    const plan = engine.gateChestPlan({ stage, level, classLevel }, content);
    gate.gold += plan.gold;
    for (const land of lands) add(gate.materials, engine.landMaterialOdds(land, level, content), plan.pieces / lands.length);
    if (plan.fine > 0) add(gate.materials, engine.gateRarities(rules.fine, level), plan.fine);
    add(gate.items, engine.gateRarities(engine.gateWeekly(stage, content) ? rules.items.week : rules.items.day, level), plan.itemChance);
    gate.goods += plan.goods * plan.goodsChance;
  }
  return gate;
}

function main(args) {
  const data = loadData();
  const gate = data.guilds.gate;
  if (args.includes('--days')) numbers(option(args, 'days')).forEach((attacks, index) => { gate.days[index].attacks = attacks; });
  if (args.includes('--week')) gate.week.attacks = Number(option(args, 'week'));
  if (args.includes('--closes')) gate.missedWaits = false;
  if (args.includes('--above')) gate.strength.above = Number(option(args, 'above'));
  if (args.includes('--active')) gate.activeDays = Number(option(args, 'active'));
  const content = engine.buildContent(data);
  if (args.includes('--typical')) {
    const levels = numbers(option(args, 'levels', TYPICAL_LEVELS.join(',')));
    const table = levels.map((level) => {
      const damage = measureTypical(level, content);
      console.log(`  poz. ${String(level).padStart(3)}: ${String(damage).padStart(9)} (tabela Bestii ${Math.round(engine.beastAttackDamage(level, content))}, ×${(damage / engine.beastAttackDamage(level, content)).toFixed(1)})`);
      return [level, damage];
    });
    if (args.includes('--write')) {
      const path = new URL('../data/guilds.json', import.meta.url);
      const known = new Map([...gate.typical, ...table]);
      const lines = [...known].sort((a, b) => a[0] - b[0]).map(([level, damage]) => `[${level}, ${damage}]`).join(', ');
      writeFileSync(path, readFileSync(path, 'utf8').replace(/"typical": \[.*\],/, `"typical": [${lines}],`));
    }
    return;
  }
  const levels = numbers(option(args, 'levels', '50,100,200,300'));
  const sizes = numbers(option(args, 'sizes', '3,5,10,20'));
  if (args.includes('--route')) {
    for (const level of levels) console.log(`poz. ${level}: ${sizes.map((size) => `${size} os.: ${routeAttacks(level, size, content).map((one) => one.toFixed(1)).join(' / ')}`).join('   ')}`);
    return;
  }
  if (args.includes('--rewards')) {
    for (const level of levels) {
      const week = weekRewards(level, content);
      const show = (counts) => Object.entries(counts).map(([id, count]) => `${id} ${count.toFixed(3)}`).join(', ');
      console.log(`poz. ${level}: złoto ${week.gold}, paczki zapasów ${week.goods.toFixed(1)}\n  materiały: ${show(week.materials)}\n  przedmioty: ${show(week.items)}`);
    }
    return;
  }
  const weeks = Number(option(args, 'weeks', '300'));
  const pct = (value) => `${Math.round(100 * value)}%`.padStart(5);
  console.log('poz.  osób  gildia    w swoim dniu (pn → sb)   ataków dnia  pokonanych  boss tyg. przyszedł  pokonany  ataków niedzieli');
  for (const level of levels) {
    for (const row of simulateGate({ level, sizes, weeks }, content)) {
      console.log(
        `${String(row.level).padStart(4)}  ${String(row.size).padStart(4)}  ${row.kind.padEnd(8)}  ${pct(row.onDay)} (${pct(row.first)} →${pct(row.last)})      ${pct(row.share)}       ${row.beaten.toFixed(1)} z 6     ${pct(row.open)}            ${pct(row.weekly)}      ${pct(row.weeklyShare)}`,
      );
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
