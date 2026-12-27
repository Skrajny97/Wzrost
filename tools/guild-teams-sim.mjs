// The Brama Wypraw with teams (src/engine/guild-teams.js, data/guilds.json
// `map.teams`): how strong the creatures are at each level, found on teams of
// the live game's usual characters (tools/usual-characters.mjs, sums of the
// whole game alone), and how often teams of every make then win.
//
// A member is its class's usual character of the level, as one of the forms
// of its stage, drawn as often as the live game's characters have each
// (PLAYED, 23.12.2026), its gear up to a third better or worse than usual
// (SPREAD). The usual team: any Wojownik in the guard's seat, any Kleryk in
// the healer's, anybody in the others.
//
//   node tools/guild-teams-sim.mjs                      how often each make of a team wins with the data's numbers
//   node tools/guild-teams-sim.mjs --every-guard > each  the strength at which a team wins against each guard, at
//                                                        class levels 75, 165 and 250 (a quarter of an hour)
//   … --every-champion >> each                           the same of the champions in the Serce
//   node tools/guild-teams-sim.mjs --guard-table each    `guards` from it: how much easier or harder each is
//                                                        (--champions of a list of those)
//   node tools/guild-teams-sim.mjs --fit                 `strength` by class level, with those
//   node tools/guild-teams-sim.mjs --fit-sizes           `sizes`: the part of it a team of 2, 3 and 4 meets
//   node tools/guild-teams-sim.mjs --fit-heart           `heart.strength`, for one team alone
//   node tools/guild-teams-sim.mjs --fit-teams           `heart.more`, how much longer the bar is for more of them
//   node tools/guild-teams-sim.mjs --heart               how often 1, 2, 3 and 6 teams beat it, with nothing, 18% and 36% off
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
export const LEVELS = [8, 14, 22, 31, 42, 49, 51, 64, 80, 99, 101, 118, 145, 170, 199, 201, 225, 255, 299, 301, 350, 399, 401, 450, 499];
const NUMBERS = ['main', 'vitality', 'second', 'other', 'armor', 'resist', 'weapon'];

// A class's usual character at any class level: between two of the measured
// ones in the same proportion all the way, past the last as the levels grow.
export function usualAt(classId, classLevel) {
  const own = USUAL.filter((one) => one.classId === classId);
  const next = own.findIndex((one) => one.classLevel >= classLevel);
  const [from, to] = next === -1 ? [own.at(-1), null] : [own[Math.max(0, next - 1)], own[Math.max(1, next)]];
  const share = to ? (classLevel - from.classLevel) / (to.classLevel - from.classLevel) : 0;
  const more = to ? 1 : (classLevel / from.classLevel) ** 1.35;
  const of = (key) => (to ? from[key] * (to[key] / from[key]) ** share : from[key] * more);
  const level = to ? from.level + (to.level - from.level) * share : classLevel - from.classLevel + from.level;
  return { ...from, classLevel, level: Math.max(1, Math.round(level)), ...Object.fromEntries(NUMBERS.map((key) => [key, of(key)])) };
}

const stageAt = (classLevel, content) => content.balance.progression.classEvolutionLevels.filter((at) => classLevel >= at).length;
const played = (id, content) => {
  let one = content.evolutionsById[id];
  while (!PLAYED[one.id] && one.from) one = content.evolutionsById[one.from];
  return PLAYED[one.id] ?? 1;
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
        const own = { ...usual, ...Object.fromEntries(NUMBERS.map((key) => [key, usual[key] * whole * times()])) };
        const { character, equipped } = usualCharacter(own, form, content);
        return { name: form?.id ?? classId, character: { ...character, classLevel: level }, equipped };
      }),
    }));
  });
}
const lineOf = (form, content) => {
  let one = form;
  while (one.from) one = content.evolutionsById[one.from];
  return one.id;
};

const pick = (rng, forms) => rng.pick(rng.weighted(forms, (form) => form.weight).copies);
// A team of `count`: who may sit in the first two seats, and in the others.
export function teamOf(rng, roster, { count = 5, guard = (form) => form.classId === 'warrior', healer = (form) => form.classId === 'cleric', rest = () => true } = {}) {
  const seat = (test) => pick(rng, roster.filter(test));
  return [seat(guard), seat(healer), ...Array.from({ length: count - 2 }, () => seat(rest))];
}
export const MAKES = {
  'zwykła': {},
  'Strażnik i Uzdrowiciel': { guard: (form) => form.line === 'guardian', healer: (form) => form.line === 'healer' },
  'Strażnik i Kapłan': { guard: (form) => form.line === 'guardian', healer: (form) => form.line === 'priest' },
  'Barbarzyńca i Inkwizytor': { guard: (form) => form.line === 'barbarian', healer: (form) => form.line === 'inquisitor' },
  'bez trzech od ciosów': { rest: (form) => form.classId === 'warrior' || form.classId === 'cleric' },
  'losowa piątka': { guard: () => true, healer: () => true },
};

// Guards of the roads of many weeks for a guild of that level, none twice.
export function guardsAt(level, count, content, heart = false) {
  const found = [];
  for (let week = 0; found.length < count && week < 200; week++) {
    const map = engine.guildMap({ seed: `teams:${level}:${week}`, bands: [{ from: level, to: level, size: 10 }], days: 6, level }, content);
    const one = heart ? map.doors[0] : map.places[week % map.places.length];
    if (!found.some((guard) => guard.monsterId === one.monsterId) && content.guilds.map.teams.guards[one.monsterId] !== 0) found.push({ areaId: one.areaId, monsterId: one.monsterId });
  }
  return found;
}

const withRules = (content, more) => ({ ...content, guilds: { ...content.guilds, map: { ...content.guilds.map, teams: { ...content.guilds.map.teams, ...more } } } });

const HALF = 0.18;
// The strength at which `aim` of the usual teams of `count` win at `level`,
// against each of `guards` in turn: up a little after a trip won, down after
// one lost, the average of the later two thirds. `first`: where it begins.
// `heart`: of the boss in the Serce, against one team alone that did half of
// its deeds for the guild (HALF). `sizes`: with
// the data's for a team of so many, else as for five.
export function strengthAt({ level, guards, aim, trips, count = 5, roster, seed = 'fit', first = 5, heart = false, sizes = {} }, content) {
  const rng = engine.createRng(`${seed}:${level}:${count}`);
  const rules = content.guilds.map.teams;
  let at = Math.log(first);
  let [sum, of] = [0, 0];
  for (let trip = 0; trip < trips; trip++) {
    const curve = [[1, Math.exp(at)]];
    const game = withRules(content, { sizes, ...(heart ? { heart: { ...rules.heart, strength: curve } } : { strength: curve }) });
    const fighters = teamOf(rng, roster, { count });
    const [guard, own] = [guards[trip % guards.length], `${seed}:${level}:${trip}`];
    const won = heart ? engine.heartFight({ fighters, boss: guard, teams: 1, weaker: HALF, seed: own }, game).took >= 1 : engine.teamTrip({ fighters, guard, seed: own }, game).won;
    const by = 0.05 * Math.max(1, 12 * (1 - (5 * trip) / trips));
    at += won ? by * (1 - aim) * 2 : -by * aim * 2;
    if (trip >= trips / 3) [sum, of] = [sum + at, of + 1];
  }
  return Math.exp(sum / of);
}

// Every guard there is (the strong creatures of each land and their elites,
// each in its first place, as guild-map.js landGuards) with the strength at
// which a usual team wins `aims.place` of its trips, a line of JSON each.
export function allGuards(content) {
  const found = new Map();
  for (const land of content.regions) {
    const own = new Set();
    for (const area of land.areas) for (const id of [...area.tough.flatMap((one) => one.monsters), area.elite]) if (id && !own.has(id)) { own.add(id); if (!found.has(id)) found.set(id, { areaId: area.id, monsterId: id }); }
  }
  return [...found.values()];
}
// And the champions of the lands, who wait in the Serce.
export const allChampions = (content) => content.areas.filter((area) => area.champion).map((area) => ({ areaId: area.id, monsterId: area.champion }));
function everyGuard(levels, trips, content, heart = false) {
  const { aims } = content.guilds.map.teams;
  const game = withRules(content, { guards: {} });
  const all = heart ? allChampions(content) : allGuards(content);
  for (const level of levels) {
    const roster = rosterAt(level, game);
    const aim = heart ? aims.heart : aims.place;
    const first = strengthAt({ level, guards: all.filter((_, index) => index % Math.ceil(all.length / 12) === 0), aim, trips: 2 * trips, roster, heart }, game);
    for (const guard of all) console.log(JSON.stringify({ level, ...guard, strength: Number(strengthAt({ level, guards: [guard], aim, trips, roster, first, heart }, game).toPrecision(3)) }));
  }
}

// How many times as strong as against the others a team can meet its foes
// against each guard: what `everyGuard` found, evened over the levels; 1 (left
// out) near it, and 0 for the few creatures of legend no usual team can meet
// at any strength worth the name (LEGENDS): they guard nothing. A champion
// (`heart`) is always met, however hard it is.
const LEGENDS = 0.35;
export function guardTable(lines, heart = false) {
  const levels = new Map();
  for (const { level, monsterId, strength } of lines) levels.set(level, new Map([...(levels.get(level) ?? []), [monsterId, Math.log(strength)]]));
  const parts = new Map();
  for (const own of levels.values()) {
    const middle = [...own.values()].sort((a, b) => a - b)[Math.floor(own.size / 2)];
    for (const [id, at] of own) parts.set(id, [...(parts.get(id) ?? []), at - middle]);
  }
  const table = [...parts].map(([id, all]) => [id, Math.exp(all.reduce((sum, one) => sum + one, 0) / all.length)]);
  return Object.fromEntries(table.filter(([, times]) => Math.abs(times - 1) > 0.08).map(([id, times]) => [id, !heart && times < LEGENDS ? 0 : Number(times.toPrecision(2))]).sort(([a], [b]) => a.localeCompare(b)));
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
  const levels = option(args, 'levels', LEVELS.join()).split(',').map(Number);
  if (args.includes('--every-champion')) return everyGuard(option(args, 'levels', '75,165,250').split(',').map(Number), Number(option(args, 'trips', 600)), content, true);
  if (args.includes('--every-guard')) return everyGuard(option(args, 'levels', '75,165,250').split(',').map(Number), Number(option(args, 'trips', 240)), content);
  if (args.includes('--guard-table')) {
    const lines = readFileSync(option(args, 'guard-table'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    return console.log(JSON.stringify(guardTable(lines, args.includes('--champions'))));
  }
  const trips = Number(option(args, 'trips', 300));
  const { aims } = content.guilds.map.teams;
  for (const level of levels) {
    const roster = rosterAt(level, content);
    const guards = guardsAt(level, Number(option(args, 'guards', 12)), content);
    const from = process.cpuUsage().user;
    if (args.includes('--fit')) {
      const strength = strengthAt({ level, guards, aim: aims.place, trips: 4 * trips, roster }, content);
      console.log(`[${level}, ${strength.toPrecision(3)}] ${((process.cpuUsage().user - from) / 4e3 / trips).toFixed(1)} ms na wyprawę`);
      continue;
    }
    if (args.includes('--fit-heart')) {
      const strength = strengthAt({ level, guards: allChampions(content), aim: aims.heart, trips: 4 * trips, roster, heart: true }, content);
      console.log(`[${level}, ${strength.toPrecision(3)}]`);
      continue;
    }
    if (args.includes('--fit-sizes')) {
      const [five, ...less] = [5, 4, 3, 2].map((count) => strengthAt({ level, guards, aim: aims.place, trips: 4 * trips, roster, count }, content));
      console.log(`${level}: ${less.map((one, index) => `${4 - index} os. ${(one / five).toPrecision(2)}`).join(', ')}`);
      continue;
    }
    // What each of many teams alone takes off a boss it cannot beat, in the HP
    // it would have against one: how much longer than their number the bar of
    // more of them must be to be beaten as often as one team's (`heart.more`).
    if (args.includes('--fit-teams')) {
      const champions = allChampions(content);
      const rng = engine.createRng(`teams:${level}`);
      const took = Array.from({ length: 2 * trips }, (_, index) => 20 * engine.heartFight({ fighters: teamOf(rng, roster), boss: champions[index % champions.length], teams: 20, weaker: 0, seed: `teams:${level}:${index}` }, withRules(content, { heart: { ...content.guilds.map.teams.heart, more: [[1, 1]] } })).took);
      const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
      // The teams of one night meet the same boss.
      const night = (teams) => { const boss = Math.floor(rng.next() * champions.length); return Array.from({ length: teams }, () => took[boss + champions.length * Math.floor(rng.next() * Math.floor(took.length / champions.length))]).reduce((sum, one) => sum + one, 0) / teams; };
      const alone = middle(Array.from({ length: 4000 }, () => night(1)));
      console.log(`${level}: ${alone.toFixed(2)} | ${[2, 3, 4, 6, 10].map((teams) => `${teams}: ${(middle(Array.from({ length: 4000 }, () => night(teams))) / alone).toFixed(2)}`).join(', ')}`);
      continue;
    }
    if (args.includes('--heart')) {
      const champions = allChampions(content);
      const line = [1, 2, 3, 6].map((teams) => {
        const rng = engine.createRng(`heart:${teams}:${level}`);
        const nights = Math.round(trips / (teams > 2 ? 2 : 1));
        const wins = [0, 0.18, 0.36].map((weaker) => {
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
