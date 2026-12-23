// The Mapa za Bramą (src/engine/guild-map.js, data/guilds.json `map`): the
// weeks of guilds of 2, 5, 12 and 30 members played out, every trip a real
// fight.
//
// The members are the players of tools/difficulty-sim.mjs, from the least
// equipped to the best (MODELS), so far apart as the live game's (quartiles
// 0.92, 1.40 and 2.31 of the usual damage, tools/gate-census.mjs), with the
// class levels and the companions the census of the fives found
// (tools/fives-census.mjs, 23.12.2026): in a guild of ten and more from 15
// to 250, the middle at 95, in a smaller one about 20 levels apart; two
// companions with 65% of the members of the big guilds and 27% of the small
// ones. Who comes on a day, and at what hour, is as in
// tools/guild-gate-sim.mjs (KINDS). A member sits down in the five of its
// band that waits, else mostly at the place the screen shows first
// (ADVISED), else at another where something is left. `--guild`: how many of ten vote for
// the guild's deed.
//
//   node tools/guild-map-sim.mjs                      guilds of 2, 5, 12 and 30, an active and a usual one
//   node tools/guild-map-sim.mjs --sizes 2 --weeks 20 --guilds 6
//   node tools/guild-map-sim.mjs --days 3             a map that starts on Thursday
//   node tools/guild-map-sim.mjs --set aims.door=0.6  other numbers of data/guilds.json `map`

import * as engine from '../src/engine/index.js';
import { companionsOf, playerOf } from './difficulty-sim.mjs';
import { KINDS } from './guild-gate-sim.mjs';
import { loadData } from './validate-data.mjs';

const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
// The gear of the members and how many of them have it.
const MODELS = [['casual', 0.15], ['low', 0.3], ['realistic', 0.55]];
const HOURS = [[0, 0], [1, 0.23], [3, 0.33], [6, 0.43], [8, 0.55], [9, 0.63], [10, 0.69], [12, 0.81], [15, 0.89], [18, 0.93], [20, 0.96], [22, 0.98], [24, 1]];

// How many of ten who open a five go where the screen shows first
// (placeAdvice); the rest anywhere something is left.
const ADVISED = 0.7;
// How many of ten come back later on a Sunday.
const LATER = 0.7;
const NOON = 12;

const mean = (values) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);
const percent = (share) => `${Math.round(100 * share)}%`;

const made = new Map();
function player(model, classId, level, set, content) {
  const key = `${model}:${classId}:${level}:${set}`;
  if (!made.has(key)) made.set(key, playerOf(model, classId, level, content, set));
  return made.get(key);
}

const hourOf = (share) => {
  const next = HOURS.findIndex(([, by]) => by >= share);
  const [[from, low], [to, high]] = [HOURS[Math.max(0, next - 1)], HOURS[Math.max(1, next)]];
  return from + ((to - from) * (share - low)) / Math.max(1e-9, high - low);
};

// A guild's members: the class, the levels, the gear, the companions and on
// what share of the days each plays.
export function guildOf(size, kind, rng, content) {
  const big = size >= 10;
  const middle = big ? 0 : rng.int(25, 200);
  return Array.from({ length: size }, (_, index) => {
    const share = (index + 0.5) / size;
    // From 15 over 95 in the middle to 250 at the top.
    const classLevel = Math.round(big ? (share < 0.5 ? 15 + 160 * share : 95 + 310 * (share - 0.5)) : middle + rng.int(-10, 10));
    const level = Math.max(5, Math.round((classLevel * 0.86) / 5) * 5);
    const model = rng.weighted(MODELS, ([, weight]) => weight)[0];
    const classId = rng.pick(CLASSES);
    const one = player(model, classId, level, rng.int(0, 3), content);
    const have = rng.chance(big ? 0.65 : 0.27) ? 2 : rng.chance(big ? 0.29 : 0.18) ? 1 : 0;
    const companions = level >= 30 ? companionsOf({ ...one.plan, companions: have }, level, index, content) : [];
    let pick = rng.float(0, 1);
    const days = kind.mix.find(([part]) => (pick -= part) <= 0)?.[1] ?? kind.mix[0][1];
    return { id: index + 1, name: `P${index + 1}`, classLevel, days, character: { ...one.character, level }, equipped: one.equipped, companions };
  });
}

// The copies of a five as the engine's fighters.
const fightersOf = ({ seated, echoes, companions }) => [
  ...[...seated, ...echoes].map(({ name, character, equipped }) => ({ name, character, equipped })),
  ...companions.map(({ owner, companion }) => ({ kind: 'companion', character: owner.character, companion })),
];

const strengths = new Map();
// A place's strength as it opens, measured on the band's own fives.
function strengthOf(guildKey, members, guard, row, content) {
  const key = `${guildKey}:${guard.monsterId}:${row}`;
  if (!strengths.has(key)) {
    const fives = engine.trialFives({ members, seed: key }, content).map(fightersOf);
    strengths.set(key, engine.measuredStrength({ fives, guard, aim: engine.mapAim(row, content), seed: key }, content));
  }
  return strengths.get(key);
}

// One week of a guild; `days` before Sunday, `forGuild`: the share of the
// votes for the guild's deed.
export function weekOf({ members, key, seed, days = 6, forGuild = 0.7, quick = false }, content) {
  const rng = engine.createRng(`${seed}:week`);
  const rules = content.guilds.map;
  // Counted as the week begins: who was in the game in the two days before,
  // as the week's bosses count them; the others sit in the nearest band.
  const counted = members.filter((one) => rng.chance(1 - (1 - one.days) ** 2));
  const bands = engine.mapBands((counted.length > 0 ? counted : members).map((one) => one.classLevel), content);
  const inBand = bands.map((_, band) => members.filter((one) => engine.bandOf(one.classLevel, bands) === band));
  const map = engine.guildMap({ seed, bands, days, level: Math.max(...members.map((one) => one.character.level)) }, content);
  const progress = {};
  const got = new Map(members.map((one) => [one.id, { chests: 0, second: 0, trips: 0 }]));
  const trips = [];
  const doors = new Set();
  let reached = null;
  const seconds = []; // when each second chest went
  const home = []; // fives on the road: { back, five, place, votes, deed }
  const arrive = (until) => {
    home.sort((a, b) => a.back - b.back);
    while (home.length > 0 && home[0].back <= until) {
      const { five, place, votes, door, back } = home.shift();
      const guard = door ?? place;
      const band = guard.band;
      const weaker = door ? 1 - engine.heartWeaker(map, progress, content) : 1;
      // The door's odds as the real fights give them with all of the guards'
      // weakening, for a quick look at the pace alone.
      const odds = door ? engine.mapAim('door', content) + 1.2 * (1 - weaker) : engine.mapAim(place.row, content);
      const strength = quick ? 0 : weaker * strengthOf(`${key}:${band}`, inBand[band], guard, door ? 'door' : place.row, content);
      const trip = quick ? { won: rng.chance(odds) } : engine.fiveTrip({ fighters: fightersOf(five), guard, strength, seed: `${seed}:${trips.length}` }, content);
      trips.push({ door: Boolean(door), won: trip.won, seated: five.seated.length, echoes: five.echoes.length, companions: five.companions.length });
      for (const one of five.seated) got.get(one.id).trips += 1;
      if (!trip.won) continue;
      for (const one of five.seated) got.get(one.id).chests += 1;
      if (door) doors.add(band);
      else {
        const deed = engine.deedOf(engine.mapVote(votes), place, progress[place.id]);
        if (deed) progress[place.id] = { ...progress[place.id], [deed]: (progress[place.id]?.[deed] ?? 0) + 1 };
        if (deed === 'chest') seconds.push(back / 24);
        if (deed === 'chest') for (const one of five.seated) got.get(one.id).second += 1;
        if (reached === null && engine.heartReached(map, progress)) reached = back / 24;
      }
    }
  };
  for (let day = 6 - days; day <= 6; day++) {
    const sunday = day === 6;
    const last = 24 * day + (sunday ? 20 : 24);
    const saturday = day === 5;
    const comers = members.map((one) => (rng.chance(one.days) ? { one, at: 24 * day + hourOf(rng.float(0, 1)) } : null)).filter((comer) => comer && comer.at < last).sort((a, b) => a.at - b.at);
    const seats = new Set();
    const waiting = [];
    const go = (five, at) => {
      waiting.splice(waiting.indexOf(five), 1);
      const others = inBand[five.band].filter((one) => !five.seated.includes(one)).map((one) => ({ ...one, rests: !(five.door ? atDoor : seats).has(one.id) }));
      home.push({ back: at + rules.hours, five: engine.fillFive({ seated: five.seated, others, seed: `${seed}:${day}:${five.band}:${at}` }, content), place: five.place, door: five.door, votes: five.seated.map(() => (rng.chance(forGuild) ? 'guild' : 'chest')) });
    };
    // On Sunday a seat at a door of the Serce beside the day's own: at once
    // where the road is open, else on a later visit (LATER of the members).
    if (sunday) comers.push(...comers.filter(() => rng.chance(LATER)).map(({ one, at }) => ({ one, at: rng.float(at, last), again: true })));
    comers.sort((a, b) => a.at - b.at);
    const atDoor = new Set();
    const sit = (one, at, door) => {
      const band = engine.bandOf(one.classLevel, bands);
      let five = waiting.find((some) => some.band === band && Boolean(some.door) === Boolean(door));
      if (!five) {
        const states = engine.placeStates(map, progress, content);
        const mine = map.places.filter((some) => some.band === band && ['open', 'taken'].includes(states[some.id]));
        const place = door ? null : mine.length > 0 && rng.chance(1 - ADVISED) ? rng.pick(mine) : engine.placeAdvice({ map, progress, band }, content);
        five = { band, place, door, seated: [], since: at };
        waiting.push(five);
      }
      five.seated.push(one);
      const taken = door ? atDoor : seats;
      taken.add(one.id);
      const left = inBand[band].some((some) => !taken.has(some.id) && some.days >= 0.5);
      if (five.seated.length === rules.seats || !left) go(five, at);
    };
    for (const { one, at, again = false } of comers) {
      if (saturday && at >= 24 * day + 20) for (const five of [...waiting].filter((some) => some.since < 24 * day + 20)) go(five, 24 * day + 20);
      if (sunday && at >= 24 * day + NOON) for (const five of [...waiting].filter((some) => !some.door && some.since < 24 * day + NOON)) go(five, 24 * day + NOON);
      arrive(at);
      const band = engine.bandOf(one.classLevel, bands);
      if (!again) sit(one, at, null);
      if (sunday && engine.heartReached(map, progress) && !doors.has(band) && !atDoor.has(one.id)) sit(one, at, map.doors.find((some) => some.band === band));
    }
    for (const five of [...waiting]) go(five, saturday && five.since < 24 * day + 20 ? 24 * day + 20 : last);
    if (sunday) arrive(Infinity);
  }
  const share = map.doors.length === 0 ? 0 : doors.size / map.doors.length;
  const left = (what, need) => map.places.reduce((sum, place) => sum + Math.min(place[need], progress[place.id]?.[what] ?? 0), 0) / map.places.reduce((sum, place) => sum + place[need], 0);
  const chests = map.places.reduce((sum, place) => sum + place.chests, 0);
  return {
    bands: bands.length,
    places: map.places.length,
    work: map.places.reduce((sum, place) => sum + place.work, 0) / map.places.length,
    roads: map.roads,
    reached,
    doors: share,
    done: left('guild', 'work'),
    second: left('chest', 'chests'),
    byFriday: seconds.filter((at) => at < 4).length / chests,
    weaker: engine.heartWeaker(map, progress, content),
    trips,
    got: [...got].map(([id, one]) => ({ ...one, days: members.find((some) => some.id === id).days })),
  };
}

const option = (args, name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);

function main(args) {
  const data = loadData();
  for (const [index, arg] of args.entries()) {
    if (arg !== '--set') continue;
    const [path, value] = args[index + 1].split('=');
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((at, key) => at[key], data.guilds.map)[last] = JSON.parse(value);
  }
  const content = engine.buildContent(data);
  const sizes = option(args, 'sizes', '2,5,12,30').split(',').map(Number);
  const weeks = Number(option(args, 'weeks', 6));
  const guilds = Number(option(args, 'guilds', 4));
  const days = Number(option(args, 'days', 6));
  const forGuild = Number(option(args, 'guild', 7)) / 10;
  for (const kind of option(args, 'kinds', 'aktywna,zwykła').split(',')) {
    for (const size of sizes) {
      const found = [];
      for (let guild = 0; guild < guilds; guild++) {
        const key = `${kind}:${size}:${guild}`;
        const members = guildOf(size, KINDS[kind], engine.createRng(key), content);
        for (let week = 0; week < weeks; week++) found.push(weekOf({ members, key, seed: `${key}:${week}`, days, forGuild, quick: args.includes('--quick') }, content));
        strengths.clear();
      }
      const trips = found.flatMap((one) => one.trips);
      const away = trips.filter((trip) => !trip.door);
      const doors = trips.filter((trip) => trip.door);
      const active = found.flatMap((one) => one.got).filter((one) => one.days >= 0.9);
      const reached = found.filter((one) => one.reached !== null).map((one) => one.reached);
      const by = (from, to) => percent(reached.filter((at) => at >= from && at < to).length / found.length);
      console.log(
        `${kind}, ${size} os.: ${mean(found.map((one) => one.bands)).toFixed(1)} zakr., ${mean(found.map((one) => one.places)).toFixed(1)} miejsc po ${mean(found.map((one) => one.work)).toFixed(1)} | wygrane wyprawy ${percent(mean(away.map((trip) => Number(trip.won))))}, drzwi ${percent(mean(doors.map((trip) => Number(trip.won))))} | ` +
          `Serce otwarte ${percent(reached.length / found.length)}: do czw. ${by(0, 4)}, pt. ${by(4, 5)}, sob. ${by(5, 6)}, niedz. ${by(6, 9)}; wszystkie drzwi ${percent(mean(found.map((one) => Number(one.doors === 1))))}, udział ${percent(mean(found.map((one) => one.doors)))} | ` +
          `rzeczy gildii ${percent(mean(found.map((one) => one.done)))}, drugie skrzynie ${percent(mean(found.map((one) => one.second)))} (do czw. ${percent(mean(found.map((one) => one.byFriday)))}) | w piątce ${mean(trips.map((trip) => trip.seated)).toFixed(1)} + ${mean(trips.map((trip) => trip.echoes)).toFixed(1)} ech + ${mean(trips.map((trip) => trip.companions)).toFixed(1)} tow. | ` +
          `aktywny: ${mean(active.map((one) => one.chests)).toFixed(1)} skrzyń, ${mean(active.map((one) => one.second)).toFixed(1)} drugich`,
      );
    }
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main(process.argv.slice(2));
