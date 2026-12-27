// The Brama Wypraw with teams (src/engine/guild-teams.js, data/guilds.json
// `map.teams`): the numbers its creatures have at each level (`creatures`),
// found on teams of the live game's usual characters (tools/usual-characters.mjs,
// sums of the whole game alone), and how often teams of every make then win.
// The numbers belong to a level, and to a guard or a boss (`own`), never to
// who comes: the same creature is the same for everybody (the author,
// 27.12.2026).
//
// A member is its class's usual character of the level, as one of the forms
// of its stage, drawn as often as the live game's characters have each
// (PLAYED, 23.12.2026), its gear up to a third better or worse than usual
// (SPREAD). The usual team: any Wojownik in the guard's seat, any Kleryk in
// the healer's, anybody in the others.
//
//   node tools/guild-teams-sim.mjs                      how often each make of a team, and one of 4, 3 and 2, wins
//   node tools/guild-teams-sim.mjs --fit                 the rows of `creatures.places`
//   node tools/guild-teams-sim.mjs --fit-boss            those of `creatures.boss`, for one team alone
//   node tools/guild-teams-sim.mjs --every-guard > each  how strong a guard may be at levels 70, 155 and 235 for a team to
//                                                        win against each (a quarter of an hour)
//   … --every-boss > bosses                              the same of the champions in the Serce
//   node tools/guild-teams-sim.mjs --own each            `creatures.own` from either: how much easier or harder each is
//   node tools/guild-teams-sim.mjs --nights              how often 1, 2, 3 and 6 teams beat the boss, with nothing, 18% and 36% off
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
const PLAIN = { places: [3.1, 6], boss: [5, 5] };
const BLOW = 0.7;
const rowOf = (kind, level, met) => [level, Number((PLAIN[kind][0] * met ** BLOW).toPrecision(3)), Number((PLAIN[kind][1] * met ** (1 - BLOW)).toPrecision(3))];
const HALF = 0.18;

// The strength at which `aim` of the usual teams of the roster win at `level`,
// against each of `guards` in turn: up a little after a trip won, down after
// one lost, the average of the later two thirds. `kind`: of the places, or of
// the boss in the Serce against one team alone that did half of its deeds for
// the guild (HALF); `own`: of the guard or the boss itself, in its HP.
export function strengthAt({ level, guards, aim, trips, roster, seed = 'fit', first = 1, kind = 'places', own = false }, content) {
  const rng = engine.createRng(`${seed}:${level}:${kind}`);
  const { creatures } = content.guilds.map.teams;
  let at = Math.log(first);
  let [sum, of] = [0, 0];
  for (let trip = 0; trip < trips; trip++) {
    const guard = guards[trip % guards.length];
    const game = withRules(content, { creatures: own ? { ...creatures, own: { [guard.monsterId]: Math.exp(at) } } : { ...creatures, [kind]: [rowOf(kind, 1, Math.exp(at))] } });
    const fighters = teamOf(rng, roster);
    const tried = `${seed}:${level}:${trip}`;
    const won = kind === 'boss' ? engine.heartFight({ fighters, boss: guard, teams: 1, weaker: HALF, seed: tried }, game).took >= 1 : engine.teamTrip({ fighters, guard, seed: tried }, game).won;
    const by = 0.05 * Math.max(1, 12 * (1 - (5 * trip) / trips));
    at += won ? by * (1 - aim) * 2 : -by * aim * 2;
    if (trip >= trips / 3) [sum, of] = [sum + at, of + 1];
  }
  return Math.exp(sum / of);
}

// What each guard or champion could be, a line of JSON each.
function everyOne(levels, trips, content, kind) {
  const { aims } = content.guilds.map.teams;
  for (const level of levels) {
    const roster = rosterAt(level, content);
    for (const guard of kind === 'boss' ? allChampions(content) : allGuards(content)) console.log(JSON.stringify({ level, ...guard, times: Number(strengthAt({ level, guards: [guard], aim: kind === 'boss' ? aims.heart : aims.place, trips, roster, kind, own: true }, content).toPrecision(3)) }));
  }
}

// `creatures.own` from those lines, evened over the levels: 1 (left out) near
// it, and for a guard 0 where it would have to be a third of the others or
// less for a usual team to win (LEGENDS): it guards nothing.
const LEGENDS = 0.35;
export function ownTable(lines, champions) {
  const all = new Map();
  for (const { monsterId, times } of lines) all.set(monsterId, [...(all.get(monsterId) ?? []), Math.log(times)]);
  const table = [...all].map(([id, own]) => [id, Math.exp(own.reduce((sum, one) => sum + one, 0) / own.length)]);
  return Object.fromEntries(table.filter(([, times]) => Math.abs(times - 1) > 0.15).map(([id, times]) => [id, !champions.has(id) && times < LEGENDS ? 0 : Number(times.toPrecision(2))]).sort(([a], [b]) => a.localeCompare(b)));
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
  if (args.includes('--every-boss')) return everyOne(few, Number(option(args, 'trips', 600)), content, 'boss');
  if (args.includes('--every-guard')) return everyOne(few, Number(option(args, 'trips', 240)), content, 'places');
  if (args.includes('--own')) {
    const lines = readFileSync(option(args, 'own'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    return console.log(JSON.stringify(ownTable(lines, new Set(allChampions(content).map((one) => one.monsterId)))));
  }
  const levels = option(args, 'levels', LEVELS.join()).split(',').map(Number);
  const trips = Number(option(args, 'trips', 300));
  const { aims } = content.guilds.map.teams;
  const guards = someGuards(Number(option(args, 'guards', 24)), content);
  const champions = allChampions(content);
  for (const level of levels) {
    const roster = rosterAt(level, content);
    const from = process.cpuUsage().user;
    if (args.includes('--fit') || args.includes('--fit-boss')) {
      const kind = args.includes('--fit') ? 'places' : 'boss';
      const met = strengthAt({ level, guards: kind === 'boss' ? champions : guards, aim: kind === 'boss' ? aims.heart : aims.place, trips: 4 * trips, roster, kind }, content);
      console.log(`${JSON.stringify(rowOf(kind, level, met))} siła ${met.toPrecision(3)}, ${((process.cpuUsage().user - from) / 4e3 / trips).toFixed(1)} ms`);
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
