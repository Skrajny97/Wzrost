// The brotherhoods' place played for a year and more by a few players (brotherhood-place.js, brotherhood-work.js): how it grows, whom they
// get to know, what the oak opens, what the rooms bring against a day of ordinary play, and how many matters wait at a visit.
// `node tools/brotherhood-place-sim.mjs [level]`; the players and what a day of theirs is worth are below, so they can be argued with.
import * as e from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

export const content = e.buildContent(loadData());
const HOUR = 3600000; const DAY = 24 * HOUR;
// A Monday, so the wagon's weeks begin with the player's.
const FIRST = Date.UTC(2027, 2, 1);
// A day of play in gold and the scrap price of goods, measured with the game's engine before the Professions' queue (DECISIONS.md, the
// oak's worth): once a day, and a quarter of an hour in a few visits; at 30 not measured but taken from 60 by the gold of an hour's
// exploring (explorationGold).
export const INCOME = { 30: [10760, 15900], 60: [20960, 30982], 120: [45614, 67111], 200: [91852, 133454] };
// `most`: how many decisions a visit holds; `days`: on which days they look in.
export const PLAYERS = {
  'dwie minuty dziennie': { visits: [19], income: 0, most: 4 },
  'dziesięć minut dziennie': { visits: [19], income: 0, most: 12 },
  'trzy razy dziennie po dwie minuty': { visits: [8, 14, 21], income: 1, most: 4 },
  'dwie minuty co drugi dzień': { visits: [19], income: 0, most: 4, days: (d) => d % 2 === 0 },
  'tylko zbiera': { visits: [19], income: 0, most: 0 },
  // Whoever sets rooms, moves people and builds without a look at anything, and has never enough for the house.
  'byle jak': { visits: [19], income: 0, most: 4, careless: () => true },
  'dwie minuty, dwa tygodnie przerwy': { visits: [19], income: 0, most: 4, days: (d) => d < 40 || d >= 54 },
};
// What gets built, in turn; past the list whatever is on offer.
const PLAN = ['smiths-beds', 'herbalists-beds', 'merchants-beds', 'hunters-store', 'kitchen', 'forge', 'herb-room', 'counting-room', 'hunters-beds', 'brewery', 'gallery', 'hunters-store', 'smiths-beds', 'kitchen', 'counting-room', 'forge', 'gallery', 'drying-loft', 'still-room', 'workshop', 'smokehouse', 'granary'];
const FAVOURITES = ['gniewko', 'stronislawa', 'nawojka', 'dzierzka', 'dobrochna'];
export const levelsAt = (level) => ({ character: level, ...Object.fromEntries(content.professions.map(({ id }) => [id, level])) });

// The next work a sensible player begins: the first of the plan that is not there yet, or anything.
function wanted(place) {
  const list = e.buildable(place, content);
  const seen = {};
  for (const id of PLAN) { seen[id] = (seen[id] ?? (content.brotherhoodPlace.huts.some((hut) => hut.first === id) ? 1 : 0)) + 1; if ((place.rooms[id]?.level ?? 0) < seen[id]) { const at = list.find((one) => one.room === id); if (at) return at; } }
  return list.sort((a, b) => a.level - b.level)[0] ?? null;
}

const worthAnHour = (place, id) => (e.roomOf(id, content).kind ? e.minutesAnHour(place, id, { fed: 1, sharp: 1 }, content) * content.brotherhoodPlace.worth[e.roomOf(id, content).kind] : 0);

// What a sensible player does about what has happened, who asks and who waits: the cheaper way out, whatever can be given, whoever has the
// trade of the emptier rooms.
function lived(start, { spend, d }) {
  let place = start; const { trouble } = place;
  if (trouble && spend('kłopot')) {
    const ways = e.troubleOf(trouble.id, content).ways; const nth = ways.findIndex((way) => !way.hands && !way.shut && !way.tires && !way.goods && !way.who); const tryWay = (n) => (n < 0 ? null : e.answerTrouble(place, n, e.handsFor(place, ways[n], content).slice(0, ways[n].hands ?? 0), content));
    place = (tryWay(nth) ?? tryWay(0) ?? tryWay(1))?.place ?? place;
  }
  if (place.guests.length > 0 && spend('kogo przyjąć')) place = e.takeIn(place, place.guests[d % place.guests.length], content) ?? place;
  return place;
}

// The day's feast, once there is food for the table: beside whoever has the fewest hearts of the favourites.
function feasted(place, { day, levels }, spend) {
  const near = e.feastNear(place, day, content);
  if (!near || near.in > 0) return place;
  const beside = [...FAVOURITES, ...Object.keys(place.people)].find((id) => place.people[id] && e.atHand(place, id) && e.heartsOf(place.people[id].points, content) < 10) ?? Object.keys(place.people).find((id) => e.atHand(place, id));
  const [one, others] = Object.entries(e.matesFor(place, content))[0] ?? [];
  const kept = e.keepFeast(place, { day, beside, pair: one && [one, others[0]], levels, seed: 's' }, content);
  return kept && spend('święto') ? kept.place : place;
}

// What each hut becomes (`ways`: the player's own by the hut, else the first), somebody to learn beside each master, and the rooms of
// those with ten hearts in their care.
function madeOf(start, { ways = {}, teach = true, care = true }, spend) {
  let place = start;
  for (const hut of content.brotherhoodPlace.huts) {
    const open = e.waysOpen(place, hut.id, content);
    const way = ways[hut.id] === undefined ? open[0]?.id : ways[hut.id];
    if (open.length > 0 && way && spend('droga chaty')) place = e.chooseWay(place, hut.id, way, content) ?? place;
  }
  if (care) for (const room of Object.keys(place.rooms)) if (!place.rooms[room].care) { const [id] = e.carersFor(place, room, content); if (id && spend('opieka')) place = e.giveCare(place, room, id, content) ?? place; }
  // Whoever works in a strange trade beside a master may as well learn it, once the most is built: meanwhile the master does only half.
  if (teach && place.works >= 30) for (const hut of content.brotherhoodPlace.huts) { if (Object.values(place.people).some((one) => one.learns?.master === hut.master)) continue; const id = e.pupilsFor(place, hut.master, content).find((one) => place.people[one].room === hut.first && e.atHand(place, one)); if (id && spend('nauka')) place = e.learnFrom(place, id, hut.master, content) ?? place; }
  for (const { master } of [...place.taught]) place = e.hearTaught(place, master, content)?.place ?? place;
  return place;
}

// Somebody sent on the road that brings the most in their trade, the tired to the lake.
function sent(place) {
  const open = e.roadsOpen(place, content); const tired = Object.keys(place.people).filter((id) => e.isTired(place, id, content) && e.atHand(place, id));
  if (tired.length > 0) return e.takeRoad(place, 'lake', tired.slice(0, e.roadsMost(place, content).party), content) ?? place;
  const way = open.find((one) => one.trades.includes(e.personOf(e.travellersFor(place, one.id, content)[0] ?? 'gniewko', content).trade)) ?? open[0];
  return e.takeRoad(place, way.id, e.travellersFor(place, way.id, content).slice(0, 1), content) ?? place;
}

// What people ask, the scenes and somebody's illness.
function asked(start, { spend }) {
  let place = start;
  if (place.unwell && spend('choroba')) { const id = place.unwell; const bed = Object.keys(place.rooms).find((room) => e.prospectOf(place, id, room, content)?.bed); place = e.giveMedicine(place, id, content) ?? (bed ? e.moveTo(place, id, bed, content) : null) ?? place; }
  for (const ask of place.asks) {
    const { need } = e.askOf(ask, content);
    if (ask.done || e.askCost(need)) { if ((!need.away || ask.done || ask.hours === 0) && spend('prośba')) place = e.meetAsk(place, ask.person, content)?.place ?? place; }
    // A day beside one another: the two moved where they do best, once.
    else if (ask.hours === 0 && (need.together || need.at || need.helper || need.company) && spend('prośba')) {
      const [who, room] = need.at ? [need.at.person, need.at.room] : need.together ? [need.together.find((id) => !e.personOf(id, content).master), place.people[need.together.find((id) => e.personOf(id, content).master) ?? need.together[1]]?.room] : [Object.keys(place.people).find((id) => id !== ask.person && !e.personOf(id, content).master && place.people[id].room !== place.people[ask.person].room), need.helper ?? place.people[ask.person].room];
      if (who && room && place.rooms[room]) place = e.moveTo(place, who, room, content) ?? place;
    } else if (need.relief && !place.people[ask.person].asleep && spend('prośba')) {
      const bed = Object.keys(place.rooms).find((room) => e.prospectOf(place, ask.person, room, content)?.bed); const other = Object.keys(place.people).find((id) => id !== ask.person && e.prospectOf(place, id, need.relief, content) && !e.prospectOf(place, id, need.relief, content).leaves);
      if (bed && other) place = e.moveTo(e.moveTo(place, ask.person, bed, content), other, need.relief, content) ?? place;
    } else if ((need.load || need.leaves) && place.rooms['counting-room'].aim !== 'wagon' && spend('prośba')) place = e.aimRoom(place, 'counting-room', { aim: 'wagon', offers: ['gold'] }, content) ?? place;
  }
  if (place.rooms['counting-room'].aim === 'wagon' && !place.asks.some((ask) => !ask.done && (e.askOf(ask, content).need.load || e.askOf(ask, content).need.leaves))) place = e.aimRoom(place, 'counting-room', { aim: 'you', make: 'gold', offers: ['gold'] }, content) ?? place;
  for (const id of Object.keys(place.people)) if (e.sceneWaits(place, id, content) && spend('scena')) place = e.chooseInScene(place, id, 0, content) ?? place;
  return place;
}

// Some decisions at random: a room told whom to work for, mostly the player; somebody sent anywhere; whatever can be built.
function carelessly(start, { now, levels, seed, rng, most, spend }) {
  let place = start;
  for (let n = 0; n < most; n += 1) {
    const what = rng.next(); const rooms = Object.keys(place.rooms).filter((id) => e.roomMakes(id, content));
    if (what < 0.4) { const id = rng.pick(rooms); const offers = e.offersOf(id, { roomLevel: place.rooms[id].level, levels, week: e.wagonWeek(now, content), seed }, content); spend('izba'); place = e.aimRoom(place, id, { aim: rng.next() < 0.6 ? 'you' : rng.next() < 0.5 ? 'wagon' : 'house', make: rng.pick(offers), offers }, content) ?? place; }
    else if (what < 0.7) { spend('praca'); place = e.moveTo(place, rng.pick(Object.keys(place.people)), rng.pick(Object.keys(place.rooms)), content) ?? place; }
    else { const next = rng.pick(e.buildable(place, content)); const by = e.buildersFor(place, content); if (next && by.length > 0) { spend('budowa'); place = e.beginWork(place, next.room, rng.pick(by), content) ?? place; } }
  }
  return place;
}

export function play(player, level, days, { standings = {} } = {}) {
  const levels = levelsAt(level); const seed = 'sim'; const price = (good) => (good.kind === 'gold' ? good.count : good.count * e.goodPrice(good, content, level));
  const dateOf = (d) => new Date(FIRST + d * DAY).toISOString().slice(0, 10);
  const rng = e.createRng(`careless:${player.salt ?? 1}`);
  let place = e.startPlace({ now: FIRST, day: dateOf(0), levels, seed, standings }, content); const log = []; const marks = [];
  for (let d = 0; d < days; d += 1) {
    const day = dateOf(d); const today = day.slice(5); const got = {}; const seen = { waits: {}, done: 0, visits: 0 };
    if (!player.days || player.days(d)) for (const hour of player.visits) {
      const now = FIRST + d * DAY + hour * HOUR; place = e.placeAt(place, { now, day, levels, seed }, content); seen.visits += 1;
      let left = player.most; const wait = (what) => { seen.waits[what] = (seen.waits[what] ?? 0) + 1; }; const spend = (what) => { wait(what); if (left <= 0) return false; left -= 1; seen.done += 1; return true; };
      const take = (goods) => { for (const good of goods) { (got[good.kind] ??= { count: 0, worth: 0 }).count += good.count; got[good.kind].worth += good.kind === 'resource' ? 0 : price(good); if (good.kind === 'resource') got[good.kind].worth += (good.count / (content.brotherhoodPlace.wagon.cargo.timber.perLevelHour * level)) * e.explorationGold(level, content); } };
      for (const room of Object.keys(place.rooms)) { if (!e.roomMakes(room, content)) continue; const taken = e.gatherRoom(place, room, { now, level, seed: `${day}:${hour}:${room}` }, content); if (taken) { place = taken.place; take(taken.goods); } }
      { const brought = e.wagonGathered(place, { levels, standings: place.standings, seed }, content); if (brought) { take(brought.goods); place = brought.place; } }
      { const back = e.roadsGathered(place, { levels, seed, mayFind: place.foundIn !== e.wagonWeek(now, content), week: e.wagonWeek(now, content) }, content); if (back) { place = back.place; seen.roads = (seen.roads ?? 0) + back.roads.length; for (const road of back.roads) take(road.goods); } }
      if (player.careless?.(d)) { place = carelessly(place, { now, levels, seed, rng, most: left, spend }); continue; }
      place = lived(place, { spend, d });
      const next = wanted(place); if (next && place.sites.length < e.sitesMost(place, content)) { const by = e.buildersFor(place, content)[0]; const begun = by && e.beginWork(place, next.room, by, content); if (begun && spend('budowa')) place = begun; }
      // Whoever has no work: to the room where they do best and somebody is wanted.
      const rooms = () => Object.keys(place.rooms).filter((id) => e.roomOf(id, content).trades.length > 0);
      const best = (id) => rooms().map((room) => ({ room, look: e.prospectOf(place, id, room, content) })).filter(({ look }) => look && !look.leaves).sort((a, b) => b.look.mark - a.look.mark || e.workersOf(place, a.room).length - e.workersOf(place, b.room).length)[0];
      for (const id of Object.keys(place.people)) if (!place.people[id].room && !place.people[id].asleep) { const to = best(id); if (to && spend('praca')) place = e.moveTo(place, id, to.room, content); }
      // Somebody in a strange trade while their own room has a place.
      for (const id of Object.keys(place.people)) { const one = place.people[id]; if (!one.room || one.asleep || one.from !== undefined || e.personOf(id, content).master) continue; const here = e.prospectOf(place, id, one.room, content); const to = best(id); if (here && to && to.look.mark >= 2 && here.mark < 2 && spend('praca')) place = e.moveTo(place, id, to.room, content); }
      // Out of tools or food: one more pair of hands to the room that gives them, from one that gives neither.
      for (const [store, room] of [['tools', 'forge'], ['food', 'kitchen']]) if (place.lack[store] === -1 && e.workersOf(place, room).length < content.brotherhoodPlace.work.places[place.rooms[room].level - 1]) { const id = Object.keys(place.people).find((one) => { const at = place.people[one].room; return at && e.atHand(place, one) && !e.personOf(one, content).master && !['food', 'tools'].includes(e.roomOf(at, content).house) && e.prospectOf(place, one, room, content); }) ?? null; if (id && spend('praca')) place = e.moveTo(place, id, room, content) ?? place; }
      // The house: what runs out within two days, and what it has far too much of.
      const need = e.houseNeeds(place, content); const cost = e.workCost(place, content).stores;
      for (const store of ['food', 'tools']) { // The room whose goods are worth least works for the house first.
        const mine = rooms().filter((id) => e.roomOf(id, content).house === store && e.workersOf(place, id).length > 0).sort((a, b) => worthAnHour(place, a) - worthAnHour(place, b)); const on = mine.filter((id) => place.rooms[id].aim === 'house'); const enough = need[store] * 3 + (next ? cost[store] : 0);
        if (place.stores[store] < enough && on.length < Math.ceil(mine.length * 0.75)) { const id = mine.find((one) => place.rooms[one].aim !== 'house'); if (id && spend('izba')) place = e.aimRoom(place, id, { aim: 'house', offers: [] }, content); }
        else if (place.stores[store] > enough * 1.5 && on.length > 0 && spend('izba')) { const id = on.at(-1); const offers = e.offersOf(id, { roomLevel: place.rooms[id].level, levels, week: e.wagonWeek(now, content), seed }, content); place = e.aimRoom(place, id, { aim: 'you', make: place.rooms[id].make ?? offers.at(-1), offers }, content); } }
      for (const id of rooms()) if (!place.rooms[id].told && spend('izba')) { const offers = e.offersOf(id, { roomLevel: place.rooms[id].level, levels, week: e.wagonWeek(now, content), seed }, content); place = e.aimRoom(place, id, { aim: 'you', make: offers.at(-1), offers }, content); }
      place = asked(place, { spend });
      place = madeOf(place, player, spend);
      if (place.roads.length < e.roadsMost(place, content).roads && place.stores.food > e.houseNeeds(place, content).food * 2 && spend('droga')) place = sent(place);
      for (const id of e.talkers(place, { day, seed: 's' }, content)) place = e.talkTo(place, id, { day, seed: 's' }, content)?.place ?? place;
      place = feasted(place, { day, levels }, spend);
      const friend = FAVOURITES.filter((id) => place.people[id] && e.heartsOf(place.people[id].points, content) < 10)[0] ?? Object.keys(place.people).filter((id) => e.heartsOf(place.people[id].points, content) < 10)[0] ?? Object.keys(place.people)[d % Object.keys(place.people).length];
      if (place.wish && spend('życzenie')) place = e.giveTo(place, place.wish.person, place.wish, { day, today }, content)?.place ?? place;
      if (friend) { const tries = Object.keys(place.people[friend].known ?? {}).length; const loved = e.personOf(friend, content).loves[0]; const kind = tries >= 2 ? { kind: 'dish', key: loved } : { kind: 'dish', key: `try${tries}` }; place = e.giveTo(place, friend, kind, { day, today }, content)?.place ?? place; }
      for (const id of Object.keys(place.people)) if (e.isTired(place, id, content) && !place.people[id].asleep && !place.sites.some((site) => site.by === id)) { const bed = Object.keys(place.rooms).find((room) => e.prospectOf(place, id, room, content)?.bed); if (bed && spend('sen')) place = e.moveTo(place, id, bed, content); }
    }
    log.push({ got, seen }); marks.push(place);
  }
  return { log, marks };
}

// What the finished place brings in a day at best, in hours of exploration gold: every room at its top, each splitting its work between the
// house (what it needs, from the cheapest goods), the player and the wagon (its room for a week, averaged over what may be dear), the roads
// as given, sleep and illness as their share of the days. `timber`: what wood, stone and ore are worth to somebody whose glade is built.
function dayOf(place, roads, timber) {
  const { rooms, worth, rest, wagon, house } = content.brotherhoodPlace; const days = e.restAfter(place, content); const sleep = (rest.hours * (1 - e.wayPower(place, 'sleepsLess', content))) / 24;
  const healthy = Boolean(e.wayPower(place, 'neverIll', content)); const awake = 1 - sleep / (days + sleep) - (healthy ? 0 : 0.006);
  const away = new Set(roads.flatMap(([, who]) => who)); const here = { ...place, people: Object.fromEntries(Object.entries(place.people).map(([id, one]) => [id, away.has(id) ? { ...one, away: Infinity } : one])) };
  const list = rooms.filter((room) => room.kind).map((room) => ({ kind: room.kind, house: room.house, worth: worth[room.kind], minutes: e.minutesAnHour(here, room.id, { fed: 1, sharp: 1 }, content) * 24 * awake }));
  const need = { food: e.houseNeeds(place, content).food + roads.reduce((sum, [, who]) => sum + e.roadFood(place, who.length, content), 0), tools: e.houseNeeds(here, content).tools, medicine: healthy ? 0 : 0.12 };
  let sum = 0;
  for (const [way, who] of roads) {
    const brought = e.roadBrings({ way, who, own: who.filter((id) => e.tradesOf(place, id, content).some((trade) => e.roadOf(way, content).trades.includes(trade))), nth: 0, haul: 2, more: 1 + e.wayPower(place, 'roadsMore', content) }, { levels: levelsAt(120), seed: 'day', mayFind: false }, content);
    for (const good of brought.goods) sum += (timber * good.count) / (wagon.cargo.timber.perLevelHour * 120); for (const [store, count] of Object.entries(brought.stores)) need[store] -= count;
  }
  for (const store of Object.keys(need)) { for (const room of list.filter((one) => one.house === store).sort((a, b) => a.worth - b.worth)) { const minutes = Math.min(room.minutes, Math.max(0, need[store]) / house[store].perMinute); room.minutes -= minutes; need[store] -= minutes * house[store].perMinute; } if (need[store] > 0.01) return -1; }
  const kinds = [...new Set(list.map((room) => room.kind).filter((kind) => kind !== 'gold'))]; const times = wagon.dearer + e.wayPower(place, 'dearer', content); const holds = e.wagonHolds(place, content) / 7;
  const dear = e.wayPower(place, 'dearSoon', content) ? kinds.flatMap((one, at) => kinds.slice(at + 1).map((other) => [one, other])) : kinds.map((one) => [one]);
  for (const week of dear) { let room = holds; for (const { kind, worth: price, minutes } of [...list].map((one) => ({ ...one, on: Math.max(one.worth, wagon.least) * (week.includes(one.kind) ? times : 1) })).sort((a, b) => b.on - b.worth - (a.on - a.worth))) { const on = Math.max(price, wagon.least) * (week.includes(kind) ? times : 1); const load = on > price ? Math.min(minutes, (room * 60) / on) : 0; room -= (load / 60) * on; sum += ((load / 60) * on + ((minutes - load) / 60) * price) / dear.length; } }
  return sum;
}

// The most the finished place can bring in a day at `level`, with the huts' `ways`: people moved about till no move adds to it, with the best
// of a few sets of roads.
const ROADS = [[], [['forest', ['zegota']]], [['forest', ['zegota', 'dzierzka']]], [['mine', ['dobrochna']]], [['forest', ['zegota', 'dzierzka']], ['mine', ['dobrochna']]], [['forest', ['zegota', 'dzierzka']], ['mine', ['dobrochna', 'pakoslawa']]]];
// The way of each hut that adds the most by itself, whichever ways the data has.
export const bestWays = (level) => Object.fromEntries(content.brotherhoodPlace.huts.filter((hut) => hut.ways.length > 1).map((hut) => [hut.id, hut.ways.map((way) => [mostWorth(level, { [hut.id]: way.id }), way.id]).sort((a, b) => b[0] - a[0])[0][1]]));
export function mostWorth(level, ways = bestWays(level), timber = 0.6) {
  const { people, rooms, levels } = content.brotherhoodPlace; const start = e.startPlace({ now: 0, day: '0', levels: levelsAt(level), seed: 's' }, content); let best = 0;
  for (const roads of ROADS) {
    let place = { ...start, standings: { merchants: 4 }, ways, works: 44, opened: ['fire', 'notebook'], stores: { food: 200, tools: 150, medicine: 15 }, rooms: Object.fromEntries(rooms.map(({ id }) => [id, { ...start.rooms.kitchen, level: levels }])), people: Object.fromEntries(people.map((one) => [one.id, start.people[one.id] ?? { room: null, points: 0, tired: 0 }])) };
    for (const { id, master, trade } of people) if (!master && !place.people[id].room) place = e.moveTo(place, id, rooms.find((room) => room.trades.includes(trade) && e.workersOf(place, room.id).length < 3)?.id ?? 'granary', content) ?? place;
    let worth = dayOf(place, roads, timber);
    for (let better = true; better; ) { better = false; for (const { id } of people) for (const room of rooms) { const next = room.trades.length > 0 && e.moveTo(place, id, room.id, content); const day = next ? dayOf(next, roads, timber) : -1; if (day > worth + 1e-6) { place = next; worth = day; better = true; } } }
    best = Math.max(best, worth);
  }
  return best * e.explorationGold(level, content);
}

export const worthOf = (days) => days.reduce((sum, { got }) => sum + Object.values(got).reduce((all, one) => all + one.worth, 0), 0) / Math.max(1, days.length);
if (process.argv[1]?.endsWith('brotherhood-place-sim.mjs')) {
  const level = Number(process.argv[2] ?? 120);
const share = (gold) => `${((gold / INCOME[level][0]) * 100).toFixed(2)}% dnia`; const plain = mostWorth(level, {});
  console.log(`Gotowe miejsce na poziomie ${level} przy najlepszej grze: ${share(plain)}, z drogami chat ${share(mostWorth(level))}`);
  if (process.argv[3] === 'ways') { for (const hut of content.brotherhoodPlace.huts) console.log(hut.name.padEnd(20), hut.ways.map((way) => `${content.brotherhoodWords.ways[way.id].name} +${(((mostWorth(level, { [hut.id]: way.id }) - plain) / INCOME[level][0]) * 100).toFixed(2)}`).join(', ')); process.exit(0); }
  for (const [name, player] of Object.entries(PLAYERS)) {
    const { log, marks } = play(player, level, 900); console.log(`\n${name}, poziom ${level}`);
    for (const d of [7, 30, 60, 90, 180, 270, 365, 730]) {
      const place = marks[d - 1]; const days = log.slice(Math.max(0, d - 14), d); const visits = days.reduce((sum, { seen }) => sum + seen.visits, 0) || 1; const waits = {}; for (const { seen } of days) for (const [what, n] of Object.entries(seen.waits)) waits[what] = (waits[what] ?? 0) + n / visits;
      const hearts = Object.keys(place.people).map((id) => e.heartsOf(place.people[id].points, content)).sort((a, b) => b - a); const kinds = {}; for (const { got } of days) for (const [kind, one] of Object.entries(got)) kinds[kind] = (kinds[kind] ?? 0) + one.count / days.length;
      console.log(`dzień ${String(d).padStart(3)}: izb ${Object.keys(place.rooms).length}, prac ${place.works}, ludzi ${hearts.length}, serca ${hearts.reduce((a, b) => a + b, 0)}, przywileje ${e.oakOf(place, content).privileges}, towar ${Math.round(worthOf(days))} zł = ${((worthOf(days) / INCOME[level][player.income]) * 100).toFixed(1)}% dnia | jedzenie ${Math.round(place.stores.food)}, narzędzia ${Math.round(place.stores.tools)}, leki ${Math.round(place.stores.medicine)} | spraw ${Object.values(waits).reduce((a, b) => a + b, 0).toFixed(1)}: ${Object.entries(waits).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')} | ${Object.entries(kinds).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}`);
    }
  }
}
