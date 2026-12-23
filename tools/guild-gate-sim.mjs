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
// The week: a guild of `size` members, each as strong as the members of the
// live game were measured (tools/gate-census.mjs, 23.12.2026: quartiles
// 0.92, 1.40 and 2.31 of the usual of their level, the strongest third with
// 55% of a guild's strength), the classes in turn. The bar is taken from the
// measures of those in the game in the last activeDays days, as the game
// takes it (gateStrength, and gateHpGrowth: without the podcięcia's part
// where one is counted); two fights differ by about 6%, a blow p times as
// strong takes p^1.1 of the HP. The members come at the hours they come at
// in the live game (HOURS) and attack at once, three times in nine of ten
// cases (2.9 attacks on average). The kinds of guild (KINDS): on how many
// days its members play, on how many of those they attack while something
// stands before the Brama, and how much the podcięcia and the zbiórka add.
// Attacks go to the oldest boss standing.
//
//   node tools/guild-gate-sim.mjs                          the week of each kind of guild, sizes 3, 5, 10, 20 and 35
//   node tools/guild-gate-sim.mjs --sizes 35 --weeks 400
//   node tools/guild-gate-sim.mjs --bar 1.5                the days' bars so many times as long
//   node tools/guild-gate-sim.mjs --days 1.1,1.2,1.2,1.3,1.3,1.4 --week 2.2   other numbers of attacks
//   node tools/guild-gate-sim.mjs --closes                 a missed boss closes the way to the boss of the week
//   node tools/guild-gate-sim.mjs --above 1                strength above the usual counts in full
//   node tools/guild-gate-sim.mjs --needed                 what part of the members counted has to attack for a boss to fall, at a few lengths of the bar
//   node tools/guild-gate-sim.mjs --most                   how often a boss falls when 40 to 90% of the members counted attack it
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
const POWER = 1.1;
const NOISE = 0.06;
// The strengths measured in the live game: a log-normal of this middle and
// spread has their quartiles.
const STRENGTH = { middle: 1.4, spread: 0.68 };
// The share of the attacking members that make all three attacks.
const THREE = 0.93;
// The first moment of a member's day: [hour, share of those who play that
// day in the game by then] (the live game, 14–20.12.2026).
const HOURS = [[0, 0], [1, 0.23], [3, 0.33], [6, 0.43], [8, 0.55], [9, 0.63], [10, 0.69], [12, 0.81], [15, 0.89], [18, 0.93], [20, 0.96], [22, 0.98], [24, 1]];

// The kinds of guild: `mix` [share of members, share of days in the game],
// `strikes` the share of such days it attacks on, `tactics` what the
// podcięcia and the zbiórka add to the damage on average. „aktywna” and
// „zwykła” are the two halves of the live game's guilds of ten and more; on
// a day their Bestia stood whole 93% of the active members attacked it, on
// 21 and 22.12.2026, when what stood fell, at least 70% and 53%. The other
// two are a guild that plays all together and one where every second member
// only looks in.
export const KINDS = {
  zgrana: { mix: [[1, 0.96]], strikes: 0.96, tactics: 1.3 },
  aktywna: { mix: [[0.9, 0.97], [0.1, 0.65]], strikes: 0.9, tactics: 1.25 },
  zwykła: { mix: [[0.64, 0.95], [0.32, 0.6], [0.04, 0.2]], strikes: 0.8, tactics: 1.2 },
  luźna: { mix: [[0.5, 0.9], [0.3, 0.5], [0.2, 0.2]], strikes: 0.5, tactics: 1.1 },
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

// A guild's members: their classes in turn and their strengths as measured
// in the live game, one of each even part of it so a small guild is not all
// strong or all weak by luck.
const normal = (rng) => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
function guildOf(size, rng) {
  const first = rng.int(0, CLASSES.length - 1);
  return Array.from({ length: size }, (_, index) => ({ classId: CLASSES[(index + first) % CLASSES.length], strength: STRENGTH.middle * Math.exp(STRENGTH.spread * normal(rng)) }));
}
const noisy = (rng) => Math.exp(NOISE * normal(rng));
const barOf = (stage, measured, content) => engine.gateTuning(stage, content).attacks * engine.gateHpGrowth(measured.length, content) * measured.reduce((sum, [strength, before]) => sum + engine.gateStrength(strength, before, content), 0);
const attacksOf = (rng) => (rng.chance(THREE) ? 3 : rng.int(1, 2));
const blowOf = (member, at, tactics, rng, content) => member.strength * noisy(rng) * (engine.classOfDay(member.classId, at, content) ? content.guilds.classDay.power ** POWER : 1) * tactics;

function hourOf(rng) {
  const share = rng.next();
  const next = HOURS.findIndex(([, by]) => by >= share);
  const [from, low] = HOURS[Math.max(0, next - 1)];
  const [to, high] = HOURS[Math.max(1, next)];
  return from + ((to - from) * (share - low)) / (high - low);
}

// One week of a guild: for each boss that fell its day and hour; for each
// boss of a day the part of those in the game that day who came before it
// fell, and the attackers against the members counted.
export function playWeek({ size, kind, monday, seed }, content) {
  const rng = engine.createRng(seed);
  const gate = content.guilds.gate;
  const stages = engine.gateStages(content);
  const place = rng.next();
  const members = guildOf(size, rng).map((member, index) => {
    let left = ((index + place) / size) % 1;
    const own = kind.mix.find(([share]) => (left -= share) < 0) ?? kind.mix.at(-1);
    return { ...member, days: own[1], past: [] };
  });
  const seen = Array.from({ length: gate.activeDays }, () => members.map((member) => rng.chance(member.days)));
  const left = new Map();
  const counted = new Map();
  const attackers = new Map();
  const fell = new Map();
  const days = [];
  const come = (stage) => {
    const active = members.filter((_, index) => seen.slice(-gate.activeDays).some((day) => day[index]));
    const some = active.length > 0 ? active : members.slice(0, 1);
    counted.set(stage, some.length);
    left.set(stage, barOf(stage, some.map((member) => {
      const measured = member.strength * noisy(rng);
      const before = member.past.slice(-3);
      member.past.push(measured);
      return [measured, before];
    }), content));
  };
  for (let day = 0; day < 7; day++) {
    if (day < stages - 1) come(day + 1);
    const today = members.map((member) => rng.chance(member.days));
    seen.push(today);
    const midnight = monday + day * 86400000;
    const here = members.flatMap((member, index) => (today[index] ? [{ member, hour: hourOf(rng) }] : [])).sort((a, b) => a.hour - b.hour);
    for (const { member, hour } of here) {
      if (!rng.chance(kind.strikes)) continue;
      for (let attacks = attacksOf(rng); attacks > 0; attacks--) {
        const stage = engine.gateStates({ day, fallen: fell.keys() }, content).findIndex((state) => state === 'late' || state === 'today') + 1;
        if (stage === 0) break;
        if (!left.has(stage)) come(stage);
        left.set(stage, left.get(stage) - blowOf(member, midnight + 12 * 3600000, kind.tactics, rng, content));
        attackers.set(stage, (attackers.get(stage) ?? new Set()).add(member));
        if (left.get(stage) <= 0) fell.set(stage, { day, hour });
      }
    }
    if (day < stages - 1 && here.length > 0) {
      const end = fell.get(day + 1)?.hour ?? Infinity;
      days.push({ fell: end < Infinity, hour: end, could: here.filter((one) => one.hour <= end).length / here.length, by: (attackers.get(day + 1)?.size ?? 0) / counted.get(day + 1) });
    }
  }
  return { fell, stages, days, attackers, members, open: Array.from({ length: stages - 1 }, (_, index) => fell.has(index + 1)).every(Boolean) };
}

const someMonday = (content) => engine.questPeriod('weekly', Date.UTC(2026, 11, 23, 12), content).startsAt;
const quantile = (values, share) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * share)];

export function simulateGate({ sizes, weeks }, content) {
  const monday = someMonday(content);
  return sizes.flatMap((size) =>
    Object.entries(KINDS).map(([name, kind]) => {
      const played = Array.from({ length: weeks }, (_, week) => playWeek({ size, kind, monday, seed: `gate:${size}:${name}:${week}` }, content));
      const days = played.flatMap((one) => one.days);
      const met = played.filter((one) => one.open);
      return {
        size,
        kind: name,
        onDay: mean(days.map((one) => (one.fell ? 1 : 0))),
        hours: [0.25, 0.5, 0.75].map((share) => quantile(days.filter((one) => one.fell).map((one) => one.hour), share)),
        could: mean(days.map((one) => one.could)),
        by: mean(days.map((one) => one.by)),
        open: met.length / played.length,
        weekly: mean(played.map((one) => (one.fell.has(one.stages) ? 1 : 0))),
        weeklyMet: mean(met.map((one) => (one.fell.has(one.stages) ? 1 : 0))),
      };
    }),
  );
}

// What part of the members counted has to attack for the boss of `stage` to
// fall, as they come one after another at random (`three`: all of them make
// three attacks): the middle of many guilds, or null when all of them are
// not enough in most.
export function gateNeeded({ size, stage, tactics, three = false, tries = 300 }, content) {
  const rng = engine.createRng(`needed:${size}:${stage}:${tactics}:${three}`);
  const at = someMonday(content) + (stage - 1) * 86400000 + 12 * 3600000;
  const parts = Array.from({ length: tries }, () => {
    const members = guildOf(size, rng);
    let left = barOf(stage, members.map((member) => [member.strength * noisy(rng), []]), content);
    for (const [index, member] of members.entries()) {
      for (let attacks = three ? 3 : attacksOf(rng); attacks > 0; attacks--) left -= blowOf(member, at, tactics, rng, content);
      if (left <= 0) return (index + 1) / size;
    }
    return Infinity;
  });
  const middle = quantile(parts, 0.5);
  return Number.isFinite(middle) ? middle : null;
}

// How often the boss of `stage` falls on its day when the part `most` of the
// members counted attacks it.
export function gateFalls({ size, stage, tactics, most, tries = 400 }, content) {
  const rng = engine.createRng(`falls:${size}:${stage}:${tactics}:${most}`);
  const at = someMonday(content) + (stage - 1) * 86400000 + 12 * 3600000;
  let fallen = 0;
  for (let one = 0; one < tries; one++) {
    const members = guildOf(size, rng);
    let left = barOf(stage, members.map((member) => [member.strength * noisy(rng), []]), content);
    for (const member of members.slice(0, Math.round(size * most))) for (let attacks = attacksOf(rng); attacks > 0; attacks--) left -= blowOf(member, at, tactics, rng, content);
    if (left <= 0) fallen += 1;
  }
  return fallen / tries;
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
  if (args.includes('--bar')) for (const day of gate.days) day.attacks *= Number(option(args, 'bar'));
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
  const sizes = numbers(option(args, 'sizes', '3,5,10,20,35'));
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
  const pct = (value) => (value === null ? '>100%' : `${Math.round(100 * value)}%`).padStart(6);
  if (args.includes('--needed') || args.includes('--most')) {
    const stages = Array.from({ length: engine.gateStages(content) }, (_, index) => index + 1);
    const head = `${stages.map((stage) => `dzień ${stage} (${engine.gateTuning(stage, content).attacks})`).join('  ')}`;
    for (const size of sizes) {
      console.log(`\n${size} policzonych członków: ${head}`);
      const row = (title, value) => console.log(`  ${title.padEnd(46)} ${stages.map((stage) => pct(value(stage))).join(' ')}`);
      if (args.includes('--needed')) {
        row('musi zaatakować, 3 ataki każdy', (stage) => gateNeeded({ size, stage, tactics: 1.25, three: true }, content));
        row('musi zaatakować, 2,9 ataku średnio', (stage) => gateNeeded({ size, stage, tactics: 1.25 }, content));
        row('2,9 ataku, bez podcięć i zbiórek', (stage) => gateNeeded({ size, stage, tactics: 1 }, content));
      }
      if (args.includes('--most')) for (const most of [0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) row(`atakuje ${Math.round(100 * most)}%: boss pada`, (stage) => gateFalls({ size, stage, tactics: 1.25, most }, content));
    }
    return;
  }
  const clock = (hour) => `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
  console.log('osób  gildia     boss w swoim dniu  godzina upadku (25 / 50 / 75%)  weszło przed upadkiem  atakujący z liczonych  Nemezis przychodzi  pada  (gdy przyszła)');
  for (const row of simulateGate({ sizes, weeks }, content)) {
    console.log(
      `${String(row.size).padStart(4)}  ${row.kind.padEnd(8)}  ${pct(row.onDay)}             ${row.hours.map((hour) => (hour === undefined ? '  -  ' : clock(hour))).join(' / ')}             ${pct(row.could)}                 ${pct(row.by)}                 ${pct(row.open)}             ${pct(row.weekly)}  ${pct(row.weeklyMet)}`,
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
