// „Przewiń czas” on the brotherhoods' glade (skipAhead in src/engine/brotherhood-place.js): everything lives through the minutes skipped, each
// counts for a minute and no more, however they are divided, and nothing that belongs to the calendar comes sooner for them, however often and
// whenever they are skipped. And the acorns as the page counts them.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { INCOME, levelsAt, mostWorth, play } from '../tools/brotherhood-place-sim.mjs';

const content = e.buildContent(loadData());
const { brotherhoodPlace: rules } = content;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEVELS = levelsAt(120);
// A Wednesday at nine, and the Sunday evening of that week.
const WEDNESDAY = Date.UTC(2027, 2, 3, 9);
const SUNDAY = Date.UTC(2027, 2, 7, 20);
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);
const at = (place, now, day = dayOf(now)) => e.placeAt(place, { now, day, levels: LEVELS, seed: 's' }, content);
const start = (now, standings) => e.startPlace({ now, day: dayOf(now), levels: LEVELS, seed: 's', standings }, content);
const MINUTE = 60000;
// So many whole hours skipped as an hour of the glade begins, or so many minutes at any moment.
const skip = (place, hours) => e.skipAhead(place, hours * 60, place.at, content);
const skipMinutes = (place, minutes, now) => at(e.skipAhead(at(place, now, place.day.id), minutes, now, content), now, place.day.id);
const rich = (place, works = 20) => ({ ...place, works, stores: { food: 140, tools: 100, medicine: 10 } });
// A glade played for some days, at the hour of the last look.
const played = (days) => play({ visits: [19], income: 0, most: 12 }, 120, days).marks.at(-1);
const calendar = ({ day, weekly, feasts, foundIn, looked, wish, troubled, leaves, meetings, wagon: { week, dear, next } }) => ({ day, weekly, feasts, foundIn, looked, wish, troubled, leaves, meetings, week, dear, next });

test('the hours skipped are lived through as any others, and the glade stands at the hour it did', () => {
  const now = WEDNESDAY;
  let place = { ...rich(start(now), 3), rooms: { ...start(now).rooms, 'hunters-store': { ...start(now).rooms.kitchen, level: 2, aim: 'wagon', make: null } } };
  place = e.beginWork(place, 'smiths-beds', 'gniewko', content);
  place = e.takeRoad(place, 'lake', ['stronislawa'], content);
  place = { ...place, trouble: { id: 'fire', room: 'forge', person: null, since: place.at }, wagon: { ...place.wagon, until: place.at + 20 * HOUR, by: null, comes: { back: 'gold', hours: 2 } }, slowTill: place.at + 5 * HOUR };
  place = { ...place, people: { ...place.people, twardosz: { ...place.people.twardosz, busy: place.at + 9 * HOUR, busyAt: 'glade' } } };
  const { until } = place.sites[0];
  const after = skip(place, 30);
  // As if thirty hours had gone by without a new day, but for the times, which are thirty hours earlier.
  const lived = e.placeAt(place, { now: now + 30 * HOUR, day: place.day.id, levels: LEVELS, seed: 's' }, content);
  assert.equal(after.at, place.at);
  assert.deepEqual(after.stores, lived.stores);
  assert.deepEqual(Object.values(after.rooms).map((room) => room.piles), Object.values(lived.rooms).map((room) => room.piles));
  assert.deepEqual(Object.values(after.people).map(({ tired, points, room }) => [tired, points, room]), Object.values(lived.people).map(({ tired, points, room }) => [tired, points, room]));
  assert.equal(after.wagon.load, lived.wagon.load);
  // The building stands, the road and the wagon are back, the trouble is over by itself and nobody is out.
  assert.ok(until - place.at < 30 * HOUR && after.rooms['smiths-beds'] && after.works === place.works + 1);
  assert.equal(after.roads[0].back, true);
  assert.deepEqual([after.wagon.until, after.wagon.comes.back, after.trouble, after.people.twardosz.busy], [null, 'gold', null, undefined]);
  // Whoever still sleeps or is away gets up so many hours sooner.
  const asleep = Object.keys(lived.people).filter((id) => lived.people[id].asleep);
  for (const id of asleep) assert.equal(after.people[id].asleep, lived.people[id].asleep - 30 * HOUR);
  // What is not over yet goes on from where it is.
  const long = skip({ ...place, trouble: { ...place.trouble } }, 3);
  assert.deepEqual([long.sites[0].until, long.roads[0].until, long.wagon.until, long.trouble.since, long.slowTill], [until, place.roads[0].until, place.wagon.until, place.trouble.since, place.slowTill].map((time) => time - 3 * HOUR));
  assert.equal(long.rooms.kitchen.gathered, place.rooms.kitchen.gathered - 3 * HOUR);
});

// The night too comes once in twenty-four hours skipped one by one, though the real clock stands.
test('one skip of a day and twenty-four of an hour come to the same', () => {
  const place = at(played(40), Date.UTC(2027, 3, 9, 20), dayOf(Date.UTC(2027, 3, 9, 20)));
  let bit = place;
  for (let hour = 0; hour < 24; hour += 1) bit = skip(bit, 1);
  const whole = skip(place, 24);
  assert.deepEqual(Object.keys(bit.rooms), Object.keys(whole.rooms));
  for (const store of ['food', 'tools', 'medicine']) assert.ok(Math.abs(bit.stores[store] - whole.stores[store]) < 1e-6, store);
  for (const id of Object.keys(place.rooms)) for (const [good, minutes] of Object.entries(whole.rooms[id].piles)) assert.ok(Math.abs(bit.rooms[id].piles[good] - minutes) < 1e-6, `${id} ${good}`);
  assert.deepEqual(calendar(bit), calendar(whole));
});

// Two places the same but for the last bits of their sums.
const same = (one, other, what) => {
  const plain = (value) => (typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 1e6) / 1e6 : value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, inside]) => [key, plain(inside)])) : value);
  assert.deepEqual(plain(one), plain(other), what);
};

// The author, 25.12.2026: „by każda minuta mogła się liczyć”.
test('sixty times a minute are an hour, and any time skipped comes to the same however it is divided', () => {
  const grown = played(40);
  const rng = e.createRng('minuty');
  for (let round = 0; round < 24; round += 1) {
    // At any minute of any hour, with somebody building, on the road and with the wagon.
    const now = grown.at + rng.int(0, 47) * HOUR + rng.int(0, 59) * MINUTE + rng.int(0, 59999);
    let place = at(grown, now, grown.day.id);
    place = { ...place, sites: [{ room: 'forge', level: 3, until: place.at + rng.int(1, 30) * HOUR, by: 'gniewko' }], roads: [{ way: 'lake', who: ['stronislawa'], until: place.at + rng.int(1, 24) * HOUR }], wagon: { ...place.wagon, until: place.at + rng.int(1, 40) * HOUR, by: null, comes: { back: 'gold', hours: 2 } }, guests: [] };
    let sixty = place;
    for (let one = 0; one < 60; one += 1) sixty = skipMinutes(sixty, 1, now);
    same(sixty, skipMinutes(place, 60, now), `60 × 1 min, ${new Date(now).toISOString()}`);
    // And any time at all in any parts.
    const minutes = rng.int(61, 48 * 60);
    let [parts, left] = [place, minutes];
    while (left > 0) {
      const part = Math.min(left, rng.int(1, 500));
      parts = skipMinutes(parts, part, now);
      left -= part;
    }
    same(parts, skipMinutes(place, minutes, now), `${minutes} min w częściach, ${new Date(now).toISOString()}`);
  }
});

test('a minute is a minute: nothing more is made for it, an hour is over when it is, and a building ends to the minute', () => {
  const now = WEDNESDAY + 17 * MINUTE;
  let place = at(e.beginWork(rich(start(now)), 'smiths-beds', 'gniewko', content), now);
  // At seventeen past the hour forty-two minutes bring nothing yet, and the forty-third the hour that is over then.
  const made = (one) => [one.stores, Object.values(one.rooms).map((room) => room.piles), one.wagon.load, Object.values(one.people).map(({ tired }) => tired)];
  for (const minutes of [1, 20, 42]) {
    const after = skipMinutes(place, minutes, now);
    assert.deepEqual(made(after), made(place), String(minutes));
    assert.equal(after.at, place.at - minutes * MINUTE);
    assert.equal(after.sites[0].until, place.sites[0].until - minutes * MINUTE);
  }
  const hour = e.placeAt(place, { now: now + HOUR, day: place.day.id, levels: LEVELS, seed: 's' }, content);
  assert.deepEqual(made(skipMinutes(place, 43, now)), made(hour));
  // It is not given twice: the next hour ends an hour later, by the clock or skipped.
  const after = skipMinutes(place, 43, now);
  assert.deepEqual(made(at(after, now + 59 * MINUTE, place.day.id)), made(hour));
  assert.notDeepEqual(made(at(after, now + 60 * MINUTE, place.day.id)), made(hour));
  // The building: to the minute.
  const till = (place.sites[0].until - now) / MINUTE;
  assert.equal(skipMinutes(place, till - 1, now).works, place.works);
  assert.equal(skipMinutes(place, till, now).works, place.works + 1);
  // However many single minutes are paid for, no more hours are lived through than they make up.
  const hours = (one) => Math.round((one.at - place.at + (e.aheadOf(one) - e.aheadOf(place)) * MINUTE) / HOUR);
  for (let paid = 1; paid <= 600; paid += 1) {
    place = skipMinutes(place, 1, now);
    assert.equal(hours(place), 0);
  }
  assert.equal(e.aheadOf(place), 600);
});

test('the wagon sets off with the first hour of the glade that is Monday’s, and the page says when that is', () => {
  const sunday = at({ ...rich(start(SUNDAY)), wagon: { ...start(SUNDAY).wagon, load: 2, back: 'gold' } }, SUNDAY);
  // Whole hours until some minutes are skipped; then the glade's own begin at another minute.
  assert.equal(e.wagonSetsOff(sunday, content), e.wagonLeaves(SUNDAY, content));
  const place = skipMinutes(sunday, 17, SUNDAY);
  const leaves = e.wagonSetsOff(place, content);
  assert.equal(leaves, e.wagonLeaves(SUNDAY, content) + 43 * MINUTE);
  assert.equal(at(place, leaves - 1).wagon.until, null);
  assert.ok(at(place, leaves).wagon.until > leaves);
});

test('those who would live here come as a day of the glade begins, not for a minute', () => {
  const place = { ...rich(start(WEDNESDAY)), works: 2, rooms: { ...start(WEDNESDAY).rooms, 'smiths-beds': { ...start(WEDNESDAY).rooms.kitchen, level: 1, aim: 'house', make: null } } };
  // From nine till midnight there are fifteen hours.
  assert.deepEqual([skipMinutes(place, 1, WEDNESDAY).guests.length, skipMinutes(place, 14 * 60 + 59, WEDNESDAY).guests.length], [0, 0]);
  assert.ok(skipMinutes(place, 15 * 60, WEDNESDAY).guests.length > 0);
});

test('nothing of a day comes sooner: the talk, the gift, the scene, the chapter, the wish, a request, a trouble, an illness', () => {
  let place = at(played(60), Date.UTC(2027, 3, 29, 20));
  const seed = { day: place.day.id, seed: 's' };
  for (const id of e.talkers(place, seed, content)) place = e.talkTo(place, id, seed, content).place;
  place = e.giveTo(place, 'gniewko', { kind: 'dish', key: 'pea-soup' }, seed, content)?.place ?? { ...place, day: { ...place.day, gifts: 1 } };
  place = { ...place, day: { ...place.day, scenes: 1, tales: 1 }, trouble: null, asks: [], unwell: null, people: Object.fromEntries(Object.entries(place.people).map(([id, one]) => [id, { ...one, points: 600 }])) };
  const later = Array.from({ length: 30 }).reduce((one) => skip(one, 24), place);
  assert.deepEqual(calendar(later), calendar(place));
  assert.deepEqual([later.trouble, later.asks, later.unwell], [null, [], null]);
  assert.deepEqual(e.talkers(later, seed, content), []);
  assert.equal(e.giveTo(later, 'stronislawa', { kind: 'dish', key: 'pea-soup' }, seed, content), null);
  for (const id of Object.keys(later.people)) {
    assert.equal(e.chooseInScene(later, id, 0, content), null, id);
    assert.equal(e.hearTale(later, id, content), null, id);
  }
  // The real morning after brings them all once, as without a skip.
  const morning = at(later, later.at + DAY);
  assert.equal(morning.day.gifts, 0);
  assert.ok(e.talkers(morning, { day: morning.day.id, seed: 's' }, content).length <= 1);
});

test('the wagon leaves on Mondays only, once a week, whatever is skipped on a Sunday', () => {
  let place = at({ ...rich(start(SUNDAY)), wagon: { ...start(SUNDAY).wagon, load: 4, back: 'gem' } }, SUNDAY);
  const { week, dear, next } = place.wagon;
  // Three weeks of a Sunday: it stands there, no fuller than it can be, with the same goods dear.
  for (let day = 0; day < 21; day += 1) place = skip(e.aimRoom(place, 'counting-room', { aim: 'wagon', offers: ['gold'] }, content), 24);
  assert.deepEqual([place.wagon.until, place.wagon.comes, place.wagon.week, place.wagon.dear, place.wagon.next], [null, null, week, dear, next]);
  assert.ok(place.wagon.load <= e.wagonHolds(place, content) + 1e-9);
  // The real Monday: it leaves, once; its way back can be skipped, and then it waits for the next Monday.
  const monday = at(place, SUNDAY + 10 * HOUR);
  assert.ok(monday.wagon.until > monday.at);
  assert.equal(monday.wagon.comes.back, 'gem');
  const back = skip(monday, 48);
  assert.equal(back.wagon.until, null);
  const brought = e.wagonGathered(back, { levels: LEVELS, seed: 's' }, content);
  assert.equal(brought.goods.filter((good) => good.kind === 'mineral').length, 1);
  let emptied = brought.place;
  for (let day = 0; day < 10; day += 1) emptied = skip(emptied, 24);
  assert.deepEqual([emptied.wagon.until, emptied.wagon.comes], [null, null]);
});

test('what comes once a week or a year stays so: the supper, the brew, the rare find, a feast', () => {
  const place = { ...rich(start(SUNDAY)), rooms: { ...start(SUNDAY).rooms, kitchen: { ...start(SUNDAY).rooms.kitchen, level: 3 }, 'hunters-store': { ...start(SUNDAY).rooms.kitchen, level: 1 } } };
  const week = e.wagonWeek(SUNDAY, content);
  const fed = e.haveSupper(place, week, content);
  assert.equal(e.haveSupper(rich(skip(fed, 48)), week, content), null);
  // The server asks for the week of the real day, which a find is kept with; a skip does not touch it.
  assert.equal(skip({ ...place, foundIn: week }, 48).foundIn, week);
  // A feast's week of better work ends after a week of hours, skipped or not, and it cannot be kept again.
  const day = '2027-07-21';
  const now = Date.parse(`${day}T18:00:00Z`);
  const feast = e.keepFeast(at(rich(start(now)), now), { day, beside: 'gniewko', levels: LEVELS, seed: 's' }, content).place;
  const pace = (one) => e.minutesAnHour(one, 'forge', { fed: 1, sharp: 1 }, content);
  const plain = pace({ ...feast, feast: undefined });
  const during = skip(feast, 48);
  assert.ok(pace(during) > plain * 1.1);
  const over = skip(skip(skip(during, 48), 48), 48);
  assert.ok(over.feast.week <= over.at);
  assert.equal(pace({ ...over, people: feast.people }), plain);
  assert.equal(e.keepFeast(rich(over), { day: '2027-07-22', beside: 'gniewko', levels: LEVELS, seed: 's' }, content), null);
});

test('the hearts and the oak do not grow by themselves: only what is built makes a bough grow', () => {
  let place = at(played(50), Date.UTC(2027, 3, 19, 20));
  place = { ...place, sites: [], asks: [] };
  const points = (one) => Object.values(one.people).map((person) => person.points);
  const later = Array.from({ length: 20 }).reduce((one) => skip(one, 48), place);
  assert.deepEqual([points(later), later.boughs, later.leaves], [points(place), place.boughs, place.leaves]);
  // Rooms full for the player hold no more than a day's work; the rest is the house's, which cannot be sold.
  for (const [id, room] of Object.entries(later.rooms)) assert.ok(Object.values(room.piles).reduce((sum, minutes) => sum + minutes, 0) <= Math.max(e.roomHolds(later, id, content), Object.values(place.rooms[id].piles).reduce((sum, minutes) => sum + minutes, 0)) + 1e-6, id);
});

test('a day of the finished glade is worth at most a tenth of a day of play, so a skipped day of it is never better than one of exploring', () => {
  for (const level of [30, 60, 120, 200]) assert.ok(mostWorth(level) < INCOME[level][0] / 10, String(level));
  assert.ok(rules.skip.hours.every((hours) => hours <= rules.skip.most));
});

test('those who would live here come within the time skipped, once there is a bed', () => {
  const place = { ...rich(start(WEDNESDAY)), works: 1 };
  const built = e.beginWork(place, 'smiths-beds', 'gniewko', content);
  const after = skip(built, 48);
  assert.ok(after.rooms['smiths-beds']);
  assert.ok(after.guests.length > 0 && after.guests.every((id) => !after.people[id]));
  // Whoever waits already goes on waiting.
  assert.deepEqual(skip(after, 24).guests, after.guests);
});

test('in the test mode the days and the Mondays go by too, and the real ones go on from where they are', () => {
  const from = at({ ...rich(start(WEDNESDAY)), wagon: { ...start(WEDNESDAY).wagon, load: 2 } }, WEDNESDAY);
  const used = { ...from, day: { ...from.day, talks: ['gniewko'], gifts: 1, scenes: 1 } };
  const tried = (place, hours) => e.tryAhead(place, hours * 60, place.at, { levels: LEVELS, seed: 's' }, content);
  const next = tried(used, 24);
  assert.deepEqual([next.at, next.day, next.tried], [used.at, { id: used.day.id, talks: [], gifts: 0, scenes: 0 }, 1]);
  assert.ok(next.looked <= next.at);
  // Over a Monday the wagon leaves, and the real Monday still comes.
  const monday = tried(used, (e.wagonLeaves(WEDNESDAY, content) - used.at) / HOUR);
  assert.ok(monday.wagon.until > monday.at);
  assert.equal(monday.wagon.week, e.wagonWeek(monday.at, content));
  // A month of such days brings what a month brings: troubles, requests, people.
  let month = { ...rich(next), people: Object.fromEntries(Object.entries(next.people).map(([id, one]) => [id, { ...one, points: 200 }])) };
  const seen = { troubles: 0, asks: 0 };
  for (let day = 0; day < 30; day += 1) {
    month = tried({ ...month, trouble: null }, 24);
    seen.troubles += month.trouble ? 1 : 0;
    seen.asks = Math.max(seen.asks, month.asks.length);
  }
  assert.ok(seen.troubles > 5 && seen.asks > 0, JSON.stringify(seen));
});

test('the acorns to spend: how many, from whose bough, and how far the next one is', () => {
  const { acorns } = rules.oak;
  const place = start(WEDNESDAY);
  const of = (one) => e.acornsOf(one, content);
  assert.deepEqual([of(place).left, of(place).of, of(place).none], [0, { hunters: 0, merchants: 0, herbalists: 0, smiths: 0 }, true]);
  // The very first comes with a heart, so half a heart is half the way.
  assert.equal(of({ ...place, people: { ...place.people, gniewko: { ...place.people.gniewko, points: e.pointsAt(1, content) / 2 } } }).share.smiths, 0.5);
  const liked = { ...place, people: { ...place.people, gniewko: { ...place.people.gniewko, points: e.pointsAt(1, content) } }, boughs: { ...place.boughs, smiths: 6 } };
  assert.deepEqual([of(liked).left, of(liked).of.smiths, of(liked).none], [1, 1, false]);
  // It came ahead of the first any bough bears, so only a second is one more.
  assert.equal(of(liked).share.smiths, 6 / acorns.smiths[1]);
  const ready = { ...place, boughs: { hunters: acorns.hunters[1], smiths: acorns.smiths[0], herbalists: 0, merchants: 0 } };
  assert.deepEqual([of(ready).left, of(ready).of], [3, { hunters: 2, merchants: 0, herbalists: 0, smiths: 1 }]);
  assert.equal(of(ready).share.merchants, 0);
  // How many points one more takes, so a talk can say how near it brings it.
  assert.deepEqual([of(ready).needs.smiths, of(ready).needs.merchants, of(place).needs.hunters], [acorns.smiths[1] - acorns.smiths[0], acorns.merchants[0], e.pointsAt(1, content)]);
  assert.equal(of({ ...ready, boughs: { ...ready.boughs, smiths: (acorns.smiths[0] + acorns.smiths[1]) / 2 } }).share.smiths, 0.5);
  // Every one that can be spent is one of them, whichever way they are spent.
  const rng = e.createRng('acorns');
  let place_ = { ...place, boughs: Object.fromEntries(Object.entries(acorns).map(([id, all]) => [id, all[4]])) };
  while (of(place_).left > 0) {
    const { left, of: own } = of(place_);
    const can = e.leavesReady(place_, content);
    assert.equal(can.length > 0, true);
    for (const [guild, count] of Object.entries(own)) assert.ok(count <= left && (count > 0 || !can.some((id) => rules.oak.leaves.find((leaf) => leaf.id === id).brotherhood === guild)), guild);
    place_ = e.takeLeaf(place_, rng.pick(can), content);
    assert.equal(of(place_).left, left - 1);
  }
  assert.deepEqual(Object.values(of(place_).of), [0, 0, 0, 0]);
  const full = { ...place, boughs: Object.fromEntries(Object.entries(acorns).map(([id, all]) => [id, all.at(-1)])) };
  assert.deepEqual(Object.values(of(full).share), [null, null, null, null]);
});
