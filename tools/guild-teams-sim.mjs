// The Brama Wypraw with teams (src/engine/guild-teams.js, data/guilds.json
// `map.teams`): the numbers its creatures have at each level
// (`creatures.strengthByLevel`, on the numbers they have outside the trips),
// found on teams of the live game's usual characters (tools/usual-characters.mjs,
// sums of the whole game alone), and how often teams of every make then win.
// The numbers belong to a level, to a guard's place (`own`) and to a boss
// (`champions`), never to who comes: the same creature is the same for
// everybody (the author, 27.12.2026).
//
// A member is its class's usual character of the level, as one of the forms
// of its stage, drawn as often as the live game's characters have each
// (PLAYED, 23.12.2026), its gear up to a third better or worse than usual
// (SPREAD). The usual team: any Wojownik in the guard's seat, any Kleryk in
// the healer's, anybody in the others.
//
//   node tools/guild-teams-sim.mjs                      how often each make of a team, and one of 4, 3 and 2, wins
//   node tools/guild-teams-sim.mjs --fit                 the rows of `strengthByLevel.places`
//   node tools/guild-teams-sim.mjs --fit-boss            those of `strengthByLevel.boss`
//   node tools/guild-teams-sim.mjs --every-guard > each  how strong the creatures on the trip to each guard may be at levels
//                                                        70, 155 and 235 for a team to win (a quarter of an hour)
//   node tools/guild-teams-sim.mjs --own each            `creatures.own` from it: how many times stronger than on the others
//   … --every-boss > bosses, then --own bosses           `creatures.champions`, the same of those in the Serce
//   node tools/guild-teams-sim.mjs --nights              how often 1, 2, 3 and 6 teams beat the boss, with nothing, 18% and 36% off
//   node tools/guild-teams-sim.mjs --open                the teams of any classes there are since 29.12.2026, with their Wzmocnienie
//                                                        and Kara (teamMakeup): how often they win, and beat the boss alone with 18% off
//   … --levels 60,225 --guards 6 --trips 150 --set rest=0.4

import { readFileSync } from 'node:fs';
import * as engine from '../src/engine/index.js';
import { USUAL, usualCharacter } from './usual-characters.mjs';
import { loadData } from './validate-data.mjs';

// How many of the live game's characters had each form (sums, 23.12.2026);
// the fourth forms and on are drawn as often as those they grow out of.
const PLAYED = {
  barbarian: 20, gladiator: 8, guardian: 8, sniper: 19, 'storm-archer': 9, hunter: 8, elementalist: 22, 'ice-lord': 1.5, arcanist: 13, healer: 6, inquisitor: 18, priest: 9, assassin: 15, poisoner: 12, 'night-dancer': 8,
  berserker: 4, 'arena-champion': 1.5, bastion: 7, marksman: 8, 'thunder-lord': 1.5, 'master-hunter': 3, archmage: 14, 'winter-lord': 1.5, druid: 4, 'miracle-worker': 7, 'grand-inquisitor': 6, 'high-priest': 3, kingslayer: 8, necromancer: 3, phantom: 6,
  'horde-slayer': 7, 'arena-legend': 4, colossus: 4, 'bow-master': 3, 'perun-chosen': 3, 'wild-lord': 1.5, 'elemental-avatar': 4, 'frost-monarch': 3, archdruid: 8, saint: 7, 'demon-slayer': 6, prophet: 4, godslayer: 7, lich: 5, 'shadow-lord': 1.5,
};
const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const SPREAD = 1.35;
const COPIES = 10;
export const LEVELS = [8, 14, 21, 30, 40, 55, 70, 85, 105, 130, 155, 180, 205, 230, 255, 280, 320, 360, 420];
const NUMBERS = ['classLevel', 'main', 'vitality', 'second', 'other', 'armor', 'resist', 'weapon'];

// A class's usual character at any level: between two of the measured ones in
// the same proportion all the way, past the last as the levels grow.
export function usualAt(classId, level) {
  const own = USUAL.filter((one) => one.classId === classId);
  const next = own.findIndex((one) => one.level >= level);
  const [from, to] = next === -1 ? [own.at(-1), null] : [own[Math.max(0, next - 1)], own[Math.max(1, next)]];
  const share = to ? (level - from.level) / (to.level - from.level) : 0;
  const more = to ? 1 : (level / from.level) ** 1.35;
  const of = (key) => (to ? from[key] * (to[key] / from[key]) ** share : key === 'classLevel' ? from.classLevel + level - from.level : from[key] * more);
  const numbers = Object.fromEntries(NUMBERS.map((key) => [key, of(key)]));
  return { ...from, ...numbers, classLevel: Math.max(1, Math.round(numbers.classLevel)), level };
}

const stageAt = (classLevel, content) => content.balance.progression.classEvolutionLevels.filter((at) => classLevel >= at).length;
const played = (id, content) => {
  let one = content.evolutionsById[id];
  while (!PLAYED[one.id] && one.from) one = content.evolutionsById[one.from];
  return PLAYED[one.id] ?? 1;
};
const lineOf = (form, content) => {
  let one = form;
  while (one.from) one = content.evolutionsById[one.from];
  return one.id;
};

// The members to draw teams from at a level: for each class its forms, each
// with COPIES of its own gear.
export function rosterAt(level, content, seed = 'roster') {
  const rng = engine.createRng(`${seed}:${level}`);
  const times = () => SPREAD ** (rng.next() * 2 - 1);
  return CLASSES.flatMap((classId) => {
    const usual = usualAt(classId, level);
    const stage = stageAt(usual.classLevel, content);
    const forms = stage === 0 ? [null] : content.evolutions.filter((form) => form.classId === classId && (form.stage ?? 1) === stage);
    const all = forms.reduce((sum, form) => sum + (form ? played(form.id, content) : 1), 0);
    return forms.map((form) => ({
      id: form?.id ?? classId,
      classId,
      line: form ? lineOf(form, content) : classId,
      weight: (form ? played(form.id, content) : 1) / all,
      copies: Array.from({ length: COPIES }, () => {
        const whole = Math.sqrt(times());
        const own = { ...usual, ...Object.fromEntries(NUMBERS.slice(1).map((key) => [key, usual[key] * whole * times()])) };
        const { character, equipped } = usualCharacter(own, form, content);
        return { name: form?.id ?? classId, character: { ...character, classLevel: usual.classLevel }, equipped };
      }),
    }));
  });
}

const pick = (rng, forms) => rng.pick(rng.weighted(forms, (form) => form.weight).copies);
// A team of `count`: who may sit in the first two seats, and in the others.
export function teamOf(rng, roster, { count = 5, guard = (form) => form.classId === 'warrior', healer = (form) => form.classId === 'cleric', rest = () => true } = {}) {
  const seat = (test) => pick(rng, roster.filter(test));
  return [seat(guard), seat(healer), ...Array.from({ length: count - 2 }, () => seat(rest))];
}
export const MAKES = {
  'zwykła': {},
  '4 osoby': { count: 4 },
  '3 osoby': { count: 3 },
  '2 osoby': { count: 2 },
  'Strażnik i Uzdrowiciel': { guard: (form) => form.line === 'guardian', healer: (form) => form.line === 'healer' },
  'Strażnik i Kapłan': { guard: (form) => form.line === 'guardian', healer: (form) => form.line === 'priest' },
  'Barbarzyńca i Inkwizytor': { guard: (form) => form.line === 'barbarian', healer: (form) => form.line === 'inquisitor' },
  'bez trzech od ciosów': { rest: (form) => form.classId === 'warrior' || form.classId === 'cleric' },
  'losowa piątka': { guard: () => true, healer: () => true },
};
const ANYBODY = { guard: () => true, healer: () => true };
const OPEN_MAKES = {
  'Wojownik, Kleryk, który leczy, i 3': { healer: (form) => form.classId === 'cleric' && form.line !== 'inquisitor' },
  'pięć klas': { classes: true },
  'dowolna piątka': ANYBODY,
  '4 osoby': { ...ANYBODY, count: 4 },
  '3 osoby': { ...ANYBODY, count: 3 },
  '2 osoby': { ...ANYBODY, count: 2 },
};

// Every guard there is (the strong creatures of each land and their elites,
// each in its first place, as guild-map.js landGuards), and the champions of
// the lands, who wait in the Serce.
export function allGuards(content) {
  const found = new Map();
  for (const land of content.regions) {
    const own = new Set();
    for (const area of land.areas) for (const id of [...area.tough.flatMap((one) => one.monsters), area.elite]) if (id && !own.has(id)) { own.add(id); if (!found.has(id)) found.set(id, { areaId: area.id, monsterId: id }); }
  }
  return [...found.values()];
}
export const allChampions = (content) => content.areas.filter((area) => area.champion).map((area) => ({ areaId: area.id, monsterId: area.champion }));
// Guards of the roads, `count` of them, spread over all the lands.
export function someGuards(count, content) {
  const all = allGuards(content).filter((guard) => content.guilds.map.teams.creatures.own[guard.monsterId] !== 0);
  return all.filter((_, index) => index % Math.max(1, Math.floor(all.length / count)) === 0).slice(0, count);
}

const withRules = (content, more) => ({ ...content, guilds: { ...content.guilds, map: { ...content.guilds.map, teams: { ...content.guilds.map.teams, ...more } } } });
// How a strength found (`met`) stands in a row of the data: that many times
// PLAIN's blows and HP, more of it in the blows, so the fights at every level
// are about as long.
const PLAIN = [3.1, 6];
const BLOW = 0.7;
const rowOf = (level, met) => [level, Number((PLAIN[0] * met ** BLOW).toPrecision(3)), Number((PLAIN[1] * met ** (1 - BLOW)).toPrecision(3))];

// The strength at which `aim` of the usual teams of the roster win at `level`,
// against each of `guards` in turn: up a little after a trip won, down after
// one lost, the average of the later two thirds. `own`: of the creatures on
// the trip to that guard, against those on the others.
export function strengthFor({ level, guards, aim, trips, roster, seed = 'fit', first = 1, own = false }, content) {
  const rng = engine.createRng(`${seed}:${level}:places`);
  const { creatures } = content.guilds.map.teams;
  let at = Math.log(first);
  let [sum, of] = [0, 0];
  for (let trip = 0; trip < trips; trip++) {
    const guard = guards[trip % guards.length];
    const game = withRules(content, { creatures: own ? { ...creatures, own: { [guard.monsterId]: Math.exp(at) } } : { ...creatures, strengthByLevel: { ...creatures.strengthByLevel, places: [rowOf(1, Math.exp(at))] } } });
    const { won } = engine.teamTrip({ fighters: teamOf(rng, roster), guard, seed: `${seed}:${level}:${trip}` }, game);
    const by = 0.05 * Math.max(1, 12 * (1 - (5 * trip) / trips));
    at += won ? by * (1 - aim) * 2 : -by * aim * 2;
    if (trip >= trips / 3) [sum, of] = [sum + at, of + 1];
  }
  return Math.exp(sum / of);
}

// The boss in the Serce. How much a team does to him before it falls or its
// attack is over does not come from his HP, so it is counted once on a bar
// without an end (`MANY` of him), for `trips` teams against each of `bosses`
// in turn: `did`, in the HP of the data's row, and the part of them that
// stood to the end (`stood`).
const MANY = 60;
const HALF = 0.18;
function attacks({ level, bosses, row, trips, roster }, content) {
  const { creatures } = content.guilds.map.teams;
  const game = withRules(content, { creatures: { ...creatures, strengthByLevel: { ...creatures.strengthByLevel, boss: [[1, ...row]] } } });
  const rng = engine.createRng(`boss:${level}`);
  const tried = Array.from({ length: trips }, (_, trip) => engine.heartFight({ fighters: teamOf(rng, roster), boss: bosses[trip % bosses.length], teams: MANY, weaker: 0, seed: `boss:${level}:${trip}` }, game));
  return { did: tried.map(({ took }) => took * MANY * row[1]), stood: tried.filter(({ fight }) => fight.over).length / trips };
}
// The HP of one of him at which `teams` like these, with half of their deeds
// done for the guild (HALF), take all of their bar `aim` of the times.
function hpFor(did, aim, teams = 3) {
  const rng = engine.createRng('nights');
  const nights = Array.from({ length: 4000 }, () => Array.from({ length: teams }, () => rng.pick(did)).reduce((sum, one) => sum + one, 0) / teams).sort((a, b) => b - a);
  return nights[Math.round(aim * nights.length)] / (1 - HALF);
}
// His blows and HP at a level: he strikes so hard that half of the usual teams
// fall before their attack is over, and has the HP at which three of them win
// as often as `aims.heart` says. So it matters who guards and heals, and one
// team stands before him about as well as six.
export function bossRow({ level, bosses, trips, roster }, content) {
  const { aims } = content.guilds.map.teams;
  let row = [1, 5];
  let [low, high] = [Math.log(0.05), Math.log(500)];
  for (let turn = 0; turn < 9; turn++) {
    const blows = Math.exp((low + high) / 2);
    // What he heals goes by his HP, so that follows with half a step.
    const { did, stood } = attacks({ level, bosses, row: [blows, row[1]], trips, roster }, content);
    row = [blows, Math.max(0.05, Math.sqrt(row[1] * Math.max(row[1] / 20, hpFor(did, aims.heart))))];
    if (stood > 0.5) low = Math.log(blows);
    else high = Math.log(blows);
  }
  return row;
}
const row3 = (level, row) => [level, ...row.map((one) => Number(one.toPrecision(3)))];

// How much stronger the creatures on the trip to each guard could be, and what
// row of its own each champion would have, a line of JSON each.
function everyOne(levels, trips, content, kind) {
  const { aims, creatures } = content.guilds.map.teams;
  const bare = withRules(content, { creatures: { ...creatures, champions: {} } });
  for (const level of levels) {
    const roster = rosterAt(level, content);
    for (const guard of kind === 'boss' ? allChampions(content) : allGuards(content)) {
      const found = kind === 'boss' ? { row: row3(level, bossRow({ level, bosses: [guard], trips, roster }, bare)) } : { times: Number(strengthFor({ level, guards: [guard], aim: aims.place, trips, roster, own: true }, content).toPrecision(3)) };
      console.log(JSON.stringify({ level, ...guard, ...found }));
    }
  }
}

// `creatures.own` from the guards' lines: how many times stronger the creatures
// on the trip to each could be than on the others, evened over the levels; 1
// (left out) near it, and 0 for a creature of legend, which a usual team beats
// only where all of them are a third weaker or more (LEGENDS): it guards
// nothing.
const LEGENDS = 0.65;
const mean = (list) => list.reduce((sum, one) => sum + one, 0) / list.length;
const byName = ([a], [b]) => a.localeCompare(b);
const grouped = (lines, of) => {
  const all = new Map();
  for (const line of lines) all.set(line.monsterId, [...(all.get(line.monsterId) ?? []), of(line)]);
  return [...all];
};
export function ownTable(lines) {
  const found = grouped(lines, ({ times }) => Math.log(times)).map(([id, own]) => [id, mean(own)]);
  const legend = ([, own]) => Math.exp(own) < LEGENDS;
  const usual = mean(found.filter((one) => !legend(one)).map(([, own]) => own));
  return Object.fromEntries(
    found
      .map((one) => [one[0], legend(one) ? 0 : Number(Math.exp(one[1] - usual).toPrecision(2))])
      .filter(([, times]) => Math.abs(times - 1) > 0.03)
      .sort(byName),
  );
}
// `creatures.champions` from theirs: how many times the blows and the HP of all
// of them at a level each has, evened over the levels.
export function championTable(lines) {
  const usual = new Map(grouped(lines.map((line) => ({ ...line, monsterId: line.level })), ({ row }) => row).map(([level, rows]) => [level, [1, 2].map((at) => mean(rows.map((row) => Math.log(row[at]))))]));
  return Object.fromEntries(grouped(lines, ({ level, row }) => [1, 2].map((at) => Math.log(row[at]) - usual.get(level)[at - 1])).map(([id, own]) => [id, [0, 1].map((at) => Number(Math.exp(mean(own.map((one) => one[at]))).toPrecision(2)))]).sort(byName));
}

const option = (args, name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const percent = (share) => `${Math.round(100 * share)}%`;

function main(args) {
  const data = loadData();
  for (const [index, arg] of args.entries()) {
    if (arg !== '--set') continue;
    const [path, value] = args[index + 1].split('=');
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((at, key) => at[key], data.guilds.map.teams)[last] = JSON.parse(value);
  }
  const content = engine.buildContent(data);
  const few = option(args, 'levels', '70,155,235').split(',').map(Number);
  if (args.includes('--every-boss')) return everyOne(few, Number(option(args, 'trips', 200)), content, 'boss');
  if (args.includes('--every-guard')) return everyOne(few, Number(option(args, 'trips', 240)), content, 'places');
  if (args.includes('--own')) {
    const lines = readFileSync(option(args, 'own'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    return console.log(JSON.stringify(lines[0].row ? championTable(lines) : ownTable(lines)));
  }
  const levels = option(args, 'levels', LEVELS.join()).split(',').map(Number);
  const trips = Number(option(args, 'trips', 300));
  const { aims } = content.guilds.map.teams;
  const guards = someGuards(Number(option(args, 'guards', 24)), content);
  const champions = allChampions(content);
  for (const level of levels) {
    const roster = rosterAt(level, content);
    const from = process.cpuUsage().user;
    if (args.includes('--fit-boss')) {
      console.log(JSON.stringify(row3(level, bossRow({ level, bosses: champions, trips, roster }, content))));
      continue;
    }
    if (args.includes('--fit')) {
      const met = strengthFor({ level, guards, aim: aims.place, trips: 4 * trips, roster }, content);
      console.log(`${JSON.stringify(rowOf(level, met))} siła ${met.toPrecision(3)}, ${((process.cpuUsage().user - from) / 4e3 / trips).toFixed(1)} ms`);
      continue;
    }
    if (args.includes('--nights')) {
      const line = [1, 2, 3, 6].map((teams) => {
        const rng = engine.createRng(`heart:${teams}:${level}`);
        const nights = Math.round(trips / (teams > 2 ? 2 : 1));
        const wins = [0, HALF, 2 * HALF].map((weaker) => {
          let won = 0;
          for (let night = 0; night < nights; night++) {
            const boss = champions[night % champions.length];
            const took = Array.from({ length: teams }, (_, index) => engine.heartFight({ fighters: teamOf(rng, roster), boss, teams, weaker, seed: `heart:${level}:${teams}:${night}:${index}` }, content).took);
            won += engine.heartOutcome(took).won ? 1 : 0;
          }
          return percent(won / nights);
        });
        return `${teams} druż. ${wins.join('/')}`;
      });
      console.log(`${level}: ${line.join(' | ')}`);
      continue;
    }
    if (args.includes('--open')) {
      const open = engine.teamsOn(content.guilds.map.teams.open.from, content);
      const powerOf = (team) => engine.teamMakeup(team.map(({ character }) => ({ classId: character.classId, evolution: character.evolution })), open).all;
      const line = Object.entries(OPEN_MAKES).map(([name, { classes, ...make }]) => {
        const rng = engine.createRng(`open:${name}:${level}`);
        const drawn = () => (classes ? CLASSES.map((classId) => pick(rng, roster.filter((form) => form.classId === classId))) : teamOf(rng, roster, make));
        const wins = (count, one) => percent(Array.from({ length: count }, (_, index) => { const fighters = drawn(); return one({ fighters, power: powerOf(fighters) }, index); }).filter(Boolean).length / count);
        const road = wins(trips, (team, trip) => engine.teamTrip({ ...team, guard: guards[trip % guards.length], seed: `open:${level}:${trip}` }, content).won);
        const heart = wins(Math.round(trips / 2), (team, night) => engine.heartFight({ ...team, boss: champions[night % champions.length], teams: 1, weaker: HALF, seed: `open:${level}:${night}` }, content).took >= 1);
        return `${name} ${road}, Serce ${heart}`;
      });
      console.log(`${level}: ${line.join(' | ')}`);
      continue;
    }
    // The makes there are at this level: the lines come with the first evolution.
    const line = Object.entries(MAKES).filter(([, { guard = () => true, healer = () => true }]) => roster.some(guard) && roster.some(healer)).map(([name, make]) => {
      const rng = engine.createRng(`make:${name}:${level}`);
      let won = 0;
      for (let trip = 0; trip < trips; trip++) won += engine.teamTrip({ fighters: teamOf(rng, roster, make), guard: guards[trip % guards.length], seed: `make:${level}:${trip}` }, content).won ? 1 : 0;
      return `${name} ${percent(won / trips)}`;
    });
    console.log(`${level}: ${line.join(' | ')}`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main(process.argv.slice(2));
