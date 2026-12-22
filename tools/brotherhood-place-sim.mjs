// The brotherhoods' place played for a year by a few players (brotherhood-place.js): how it grows, whom they get to know, what the oak opens
// and what the rooms bring against a day of ordinary play. `node tools/brotherhood-place-sim.mjs [level]`; the players and what a day of
// theirs is worth are below, so they can be argued with.
import * as e from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const content = e.buildContent(loadData());
const HOUR = 3600000; const DAY = 24 * HOUR;
// A day of play in gold and the scrap price of goods, measured with the game's engine (DECISIONS.md, the oak's worth): once a day, and a
// quarter of an hour in a few visits; at 30 not measured but taken from 60 by the gold of an hour's exploring (explorationGold). And the camp's resources an hour of exploring brings, measured at 30, 60, 120 and 200.
const INCOME = { 30: [10760, 15900], 60: [20960, 30982], 120: [45614, 67111], 200: [91852, 133454] };
const RESOURCES = { 30: 190, 60: 416, 120: 868, 200: 1610 };
export const PLAYERS = {
  'raz dziennie': { visits: [19], income: 0, explores: 8 },
  'trzy razy dziennie': { visits: [8, 14, 21], income: 1, explores: 11 },
  'raz dziennie, tydzień przerwy': { visits: [19], income: 0, explores: 8, away: [30, 37] },
};
// What gets built, in turn; past the list whatever is on offer.
const PLAN = ['smiths-beds', 'herbalists-beds', 'merchants-beds', 'hunters-store', 'kitchen', 'forge', 'herb-room', 'counting-room', 'hunters-beds', 'brewery', 'gallery', 'hunters-store', 'smiths-beds', 'kitchen', 'counting-room', 'herb-room', 'forge', 'gallery', 'drying-loft', 'still-room', 'workshop', 'smokehouse', 'granary'];
const FAVOURITES = ['gniewko', 'stronislawa', 'nawojka', 'dzierzka', 'dobrochna'];

// Everybody to a room of their trade where there is a place, the rest wherever there is one.
function sendAll(place, now) {
  let next = place;
  // The emptiest first, so two of one trade do not sit together while another room of theirs stands empty.
  const open = () => Object.keys(next.rooms).filter((id) => e.roomOf(id, content).trades.length > 0).sort((a, b) => e.workersOf(next, a).length - e.workersOf(next, b).length);
  for (const own of [true, false]) for (const id of Object.keys(next.people)) {
    const one = next.people[id];
    if (e.personOf(id, content).master) continue;
    // One of two in a room of their trade goes to another of theirs that stands empty.
    if (one.room && e.fitOf(id, one.room, content) === 1) {
      const empty = own && e.workersOf(next, one.room).length > 1 && open().find((room) => e.fitOf(id, room, content) === 1 && e.workersOf(next, room).length === 0);
      if (empty) next = e.sendTo(next, id, empty, now, content) ?? next;
      continue;
    }
    if (!own && one.room) continue;
    for (const room of open()) if ((e.fitOf(id, room, content) === 1) === own && one.room !== room) { const to = e.sendTo(next, id, room, now, content); if (to) { next = to; break; } }
  }
  return next;
}

export function play(player, level, days, { standings = {}, start = 2 } = {}) {
  const perHour = RESOURCES[level]; const price = (good) => (good.kind === 'gold' ? good.count : good.count * e.goodPrice(good, content, level));
  const date = (d) => new Date(Date.UTC(2027, start, 1) + d * DAY).toISOString().slice(0, 10);
  let place = e.startPlace({ now: 0, day: date(0), standings }, content); let bank = 0; const log = []; const marks = [];
  for (let d = 0; d < days; d += 1) {
    const day = date(d); const today = day.slice(5); const got = {}; let fed = 0; let paid = 0;
    bank += (player.explores / 2) * perHour; // half of what the day's exploring brings goes into the huts
    if (!(player.away && d >= player.away[0] && d < player.away[1])) for (const hour of player.visits) {
      const now = d * DAY + hour * HOUR; place = e.placeAt(place, { now, day }, content);
      for (const room of Object.keys(place.rooms)) { const taken = e.gatherRoom(place, room, { now, level, seed: `${day}:${hour}:${room}` }, content); if (taken) { place = taken.place; for (const good of taken.goods) { (got[good.kind] ??= { count: 0, worth: 0 }).count += good.count; got[good.kind].worth += price(good); } } }
      const people = Object.keys(place.people).length;
      while (e.fedUntil(place) < now + 2 * DAY) { const next = e.feedPot(place, { kind: 'crop', count: people }, now, content); if (!next) break; place = next; fed += people; }
      place = sendAll(place, now);
      if (!place.site) { const list = e.buildable(place, content); const want = PLAN.find((id) => { const at = list.find((one) => one.room === id); const times = PLAN.filter((one) => one === id).length; return at && (place.rooms[id]?.level ?? 0) < times + (place.rooms[id] && e.roomOf(id, content).id === e.roomOf(id, content).id && ['kitchen', 'forge', 'herb-room', 'counting-room'].includes(id) ? 1 : 0); }) ?? list[0]?.room; if (want) { const cost = e.workCost(place, want, level, content); const sum = Object.values(cost.resources).reduce((a, b) => a + b, 0); if (bank >= sum) { bank -= sum; paid += price(cost.goods); place = e.beginWork(place, want, level, now, content); } } }
      const fresh = Object.keys(place.people); for (const id of e.talkers(place, { day, seed: 's', fresh }, content)) place = e.talkTo(place, id, { day, seed: 's', fresh }, content) ?? place;
      place = e.keepFeast(place, { day, today }, content) ?? place;
      // Then a while with two others, those not seen for the longest.
      for (const id of [...fresh].sort((a, b) => { const last = (one) => [place.people[one].talked ?? '', place.people[one].sat ?? ''].sort()[1]; const full = (one) => (e.heartsOf(place.people[one].points, content) === 10 ? 1 : 0); return full(a) - full(b) || (last(a) < last(b) ? -1 : last(a) > last(b) ? 1 : 0); })) place = e.sitWith(place, id, { day }, content) ?? place;
      const friend = FAVOURITES.filter((id) => place.people[id] && e.heartsOf(place.people[id].points, content) < 10)[0] ?? Object.keys(place.people).filter((id) => e.heartsOf(place.people[id].points, content) < 10)[0] ?? Object.keys(place.people)[d % Object.keys(place.people).length];
      if (friend) { const tries = Object.keys(place.people[friend].known ?? {}).length; const loved = e.personOf(friend, content).loves[0]; const kind = tries >= 2 ? { kind: 'dish', key: loved } : { kind: e.roomOf(e.workersOf(place, 'x')[0] ?? 'kitchen', content).gives.kind, key: `try${tries}` }; place = e.giveTo(place, friend, kind, { day, today }, content)?.place ?? place; }
      for (const id of Object.keys(place.people)) if (e.sceneWaits(place, id, content)) place = e.chooseInScene(place, id, 0, content) ?? place;
    }
    log.push({ got, fed, paid }); marks.push(place);
  }
  return { log, marks };
}

// The most the finished place can bring in a day at `level`: every room at its top, everybody there, fed, and moved about till no move adds
// to the goods' worth.
export function mostWorth(level) {
  const { people, rooms, levels, worth } = content.brotherhoodPlace; const start = e.startPlace({ now: 0, day: '0' }, content);
  let place = { ...start, rooms: Object.fromEntries(rooms.map(({ id }) => [id, { level: levels, since: 0, kept: 0, gathered: 0, round: 0 }])), people: Object.fromEntries(people.map((one) => [one.id, start.people[one.id] ?? { room: null, points: 0 }])), pot: { portions: 60, at: 0 } };
  const value = (one) => rooms.reduce((sum, { id, gives }) => sum + (gives.kind ? (e.minutesPerDay(one, id, true, content) / 60) * worth[gives.kind] * e.explorationGold(level, content) : 0), 0);
  for (let better = true; better; ) { better = false; for (const { id } of people) for (const room of rooms) { const next = e.sendTo(place, id, room.id, 0, content); if (next && value(next) > value(place) + 0.01) { place = next; better = true; } }
    // Two who change places.
    for (const a of people) for (const b of people) if (!a.master && !b.master && place.people[a.id].room !== place.people[b.id].room) { const next = { ...place, people: { ...place.people, [a.id]: { ...place.people[a.id], room: place.people[b.id].room }, [b.id]: { ...place.people[b.id], room: place.people[a.id].room } } }; if (value(next) > value(place) + 0.01) { place = next; better = true; } } }
  return { worth: value(place), rooms: Object.fromEntries(rooms.map(({ id }) => [id, e.workersOf(place, id).length])) };
}

const week = (log, d) => { const days = log.slice(Math.max(0, d - 7), d); const kinds = {}; let worth = 0; for (const { got } of days) for (const [kind, one] of Object.entries(got)) { (kinds[kind] ??= { count: 0, worth: 0 }).count += one.count / days.length; kinds[kind].worth += one.worth / days.length; worth += one.worth / days.length; } return { kinds, worth }; };
if (process.argv[1].endsWith('brotherhood-place-sim.mjs')) {
  const level = Number(process.argv[2] ?? 120);
  const most = mostWorth(level); console.log(`Najwięcej, co da się wycisnąć z gotowego miejsca na poziomie ${level}: ${Math.round(most.worth)} złota na dobę = ${INCOME[level].map((one) => `${((most.worth / one) * 100).toFixed(1)}%`).join(' / ')} dnia (raz / parę razy dziennie)`, JSON.stringify(most.rooms));
  // Somebody who is Przyjaciel of every brotherhood already, too.
  const all = { ...PLAYERS, 'raz dziennie, Przyjaciel wszystkich Bractw': { ...PLAYERS['raz dziennie'], standings: { hunters: 4, merchants: 4, herbalists: 4, smiths: 4 } } };
  for (const [name, player] of Object.entries(all)) {
    const { log, marks } = play(player, level, 960, { standings: player.standings }); console.log(`\n${name}, poziom ${level}`);
    for (const d of [1, 7, 30, 37, 60, 90, 180, 270, 365, 540, 730, 900]) { const place = marks[d - 1]; const hearts = Object.keys(place.people).map((id) => e.heartsOf(place.people[id].points, content)).sort((a, b) => b - a); const { kinds, worth } = week(log, d); const oak = e.oakOf(place, content); const scenes = Object.values(place.people).reduce((n, one) => n + (one.choices?.length ?? 0), 0); const levels = Object.values(place.rooms).map((one) => one.level);
      console.log(`dzień ${String(d).padStart(3)}: izb ${levels.length}, prac ${place.works} (poziomy ${[1, 2, 3].map((l) => levels.filter((x) => x === l).length).join('/')}), ludzi ${hearts.length}, serca ${hearts.join(' ')} = ${hearts.reduce((a, b) => a + b, 0)}, scen ${scenes}, przywileje ${oak.privileges}/${oak.most}, na dobę ${Math.round(worth)} złota = ${((worth / INCOME[level][player.income]) * 100).toFixed(1)}% | ${Object.entries(kinds).map(([k, v]) => `${k} ${v.count.toFixed(1)}`).join(', ')}`); }
    const first = [1, 2, 4, 6, 10, 15, 20, 25, 30].map((n) => { const at = marks.findIndex((place) => e.oakOf(place, content).privileges >= n); return `${n}: ${at < 0 ? 'nie w 960 dni' : `dzień ${at + 1}`}`; }); console.log('  przywileje', first.join(', '));
    // Each good against what the same player makes of it: a usual day's mix of the professions (the character and the Awatar, twenty hours
    // in all), the parts of what is found taken apart, the creatures' materials and the explorations' own gold.
    if (level === 120) { const own = { herb: 3 * 296, fish: 3 * 296, crop: 8 * 1730, mineral: 6 * 1208, part: (player.explores / 8) * 5110, material: player.explores * 77, gold: player.explores * 2064 }; for (const d of [90, 365]) { const { kinds } = week(log, d); console.log(`  dzień ${d}, wobec własnej pracy:`, Object.entries(own).map(([k, v]) => `${k} +${(((kinds[k]?.worth ?? 0) / v) * 100).toFixed(0)}%`).join(', '), `| potraw ${(kinds.dish?.count ?? 0).toFixed(1)}, mikstur ${(kinds.potion?.count ?? 0).toFixed(1)} na dobę`); } }
    console.log('  karmienie i budowa na dobę (złoto):', Math.round(log.slice(0, 90).reduce((s, x) => s + x.fed * 14 + x.paid, 0) / 90), 'przez pierwsze 90 dni');
  }
}
