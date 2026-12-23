// What happens on the brotherhoods' glade and what its people want of the player (src/engine/brotherhood-life.js): the troubles and
// their ways out, illness, requests, and who comes to live there.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { levelsAt } from '../tools/brotherhood-place-sim.mjs';

const content = e.buildContent(loadData());
const rules = content.brotherhoodPlace;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEVELS = levelsAt(120);
const dateOf = (day) => new Date(Date.UTC(2027, 0, 4) + day * DAY).toISOString().slice(0, 10);
const at = (place, day, hour = 12, seed = 's') => e.placeAt(place, { now: day * DAY + hour * HOUR, day: dateOf(day), levels: LEVELS, seed }, content);
// The finished place with everybody in it: each in a room of their own trade while there is a place.
function whole(change = {}) {
  let place = e.startPlace({ now: 0, day: dateOf(0), levels: LEVELS, seed: 's' }, content);
  for (const { id, kind } of rules.rooms) place.rooms[id] ??= { ...place.rooms.kitchen, aim: 'house', make: kind ? e.knownKeys(kind, LEVELS, content)[0] : null, piles: {} };
  for (const { id } of rules.rooms) place.rooms[id].level = 3;
  for (const { id } of rules.people) place.people[id] ??= { room: null, points: 0, tired: 0 };
  for (const { id, master, trade } of rules.people) {
    if (master || place.people[id].room) continue;
    const room = rules.rooms.find((one) => one.trades.includes(trade) && e.workersOf(place, one.id).length < 3);
    place = e.moveTo(place, id, room?.id ?? 'granary', content) ?? place;
  }
  return { ...place, works: 44, stores: { food: 200, tools: 150, medicine: 15 }, ...change };
}

test('an event of a brotherhood met on the way pleases its master once, by half of its reputation', () => {
  const place = whole();
  const events = content.events.list.filter((event) => event.brotherhood);
  const [bees, amber] = ['herbalists-bees', 'merchants-amber'].map((id) => events.find((event) => event.id === id));
  const met = [{ id: bees.id, option: 'branch' }];
  const once = e.likedOnTheWay(place, met, content);
  assert.equal(once.people.wiesna.points, 7.5);
  assert.equal(once.boughs.herbalists, (place.boughs.herbalists ?? 0) + 7.5);
  assert.equal(e.likedOnTheWay(once, met, content), once, 'heard of already');
  // Keeping the amber gives no reputation and no liking; neither does an event the game no longer has.
  const kept = amber.options.find((option) => option.outcome.kind === 'reward' && !option.outcome.reputation);
  const more = e.likedOnTheWay(once, [...met, { id: amber.id, option: kept.id }, { id: 'gone', option: 'leave' }], content);
  assert.deepEqual([more.meetings, more.people], [3, once.people]);
  // All six of a brotherhood together come to less than four hearts.
  for (const { brotherhood, master } of rules.huts) {
    const all = events.filter((event) => event.brotherhood === brotherhood).map((event) => ({ id: event.id, option: event.options.find((option) => option.outcome.reputation).id }));
    assert.ok(e.heartsOf(e.likedOnTheWay(place, all, content).people[master].points, content) < 4, master);
  }
});

test('every trouble can come to the finished place, and each way out of it ends it', () => {
  for (const trouble of rules.troubles) {
    const place = whole({ wagon: { load: 0, back: 'timber', until: null, comes: null } });
    if (trouble.unless) place.rooms.smokehouse.level = 1;
    const where = trouble.fever ? { room: null, person: 'gniewko' } : e.troublePlace(place, trouble, { month: 1, seed: 's' }, content);
    assert.ok(where, trouble.id);
    const met = { ...place, trouble: { id: trouble.id, ...where, since: place.at } };
    trouble.ways.forEach((way, nth) => {
      const hands = e.handsFor(met, way, content);
      const done = e.answerTrouble(met, nth, hands.slice(0, way.hands ?? 0), content);
      assert.ok(done, `${trouble.id} ${nth}`);
      assert.equal(done.place.trouble, null);
      // Whoever goes is back within a day, and nobody and nothing is lost.
      const later = at(done.place, 1, 23);
      for (const id of Object.keys(place.people)) assert.ok(later.people[id] && !later.people[id].busy, `${trouble.id} ${nth}: ${id}`);
      for (const id of Object.keys(place.rooms)) assert.ok(!e.roomIsShut({ ...later, trouble: null }, id));
      if (way.hands) assert.equal(e.answerTrouble(met, nth, hands.slice(0, way.hands - 1), content), null, 'too few hands');
      const { stores } = e.wayCost(met, way, content);
      if (Object.keys(stores).length > 0) assert.equal(e.answerTrouble({ ...met, stores: { food: 0, tools: 0, medicine: 0 } }, nth, hands.slice(0, way.hands ?? 0), content), null, 'nothing in the stores');
    });
  }
});

test('a trouble comes only on a day the player looks in, one at a time, and never on the first look after some days away', () => {
  let place = whole();
  let came = 0;
  const kinds = new Set();
  for (let day = 1; day < 200; day += 1) {
    const before = place;
    place = at(place, day);
    if (place.trouble && !before.trouble) {
      came += 1;
      kinds.add(place.trouble.id);
    }
    assert.deepEqual(at(place, day, 20).trouble?.id, place.trouble?.id, 'none more on the same day');
    if (place.trouble) place = e.answerTrouble(place, 1, e.handsFor(place, e.troubleOf(place.trouble.id, content).ways[1], content).slice(0, e.troubleOf(place.trouble.id, content).ways[1].hands ?? 0), content)?.place ?? { ...place, trouble: null };
  }
  assert.ok(came / 199 > 0.45 && came / 199 < 0.7, `${came} in 199 days: about four a week`);
  assert.ok(kinds.size > 12, `${kinds.size} kinds: they take turns`);
  for (let day = 0; day < 40; day += 1) for (const away of [3, 7, 30]) assert.equal(at(whole(), day + away, 12, `s${day}`).trouble, null, `after ${away} days away`);
  assert.equal(at({ ...whole(), works: 0 }, 1).trouble, null, 'nor before the first work');
});

test('a trouble left alone is over after a day and costs no more than a day of one room', () => {
  const place = whole({ trouble: { id: 'fire', room: 'forge', person: null, since: 0 } });
  assert.equal(e.minutesAnHour(place, 'forge', { fed: 1, sharp: 1 }, content), 0);
  assert.ok(e.minutesAnHour(place, 'kitchen', { fed: 1, sharp: 1 }, content) > 0);
  const later = at({ ...place, day: { ...place.day, id: dateOf(1) } }, 1, 1);
  assert.equal(later.trouble, null);
  assert.ok(e.minutesAnHour(later, 'forge', { fed: 1, sharp: 1 }, content) > 0);
});

test('whoever feels unwell is well after a medicine or a bed the same day, and else lies with a fever', () => {
  const place = whole({ unwell: 'gniewko' });
  assert.equal(e.lineOf(place, 'gniewko', content), 'sick');
  assert.equal(e.talkers(place, { day: dateOf(0), seed: 's' }, content)[0], 'gniewko');
  const cured = e.giveMedicine(place, 'gniewko', content);
  assert.deepEqual([cured.unwell, cured.stores.medicine], [null, 14]);
  assert.ok(cured.people.gniewko.points > 0 && cured.boughs.smiths > place.boughs.smiths);
  assert.equal(e.giveMedicine({ ...place, stores: { food: 9, tools: 9, medicine: 0 } }, 'gniewko', content), null);
  assert.equal(e.prospectOf(place, 'gniewko', 'smiths-beds', content).mark, 2);
  assert.equal(e.moveTo(place, 'gniewko', 'smiths-beds', content).unwell, null);
  // Left alone: with the Zielnik full grown Wiesna gives the medicine herself, below that it is the player's to do.
  const helped = at(place, 1);
  assert.ok(helped.people.gniewko.sick - helped.at <= rules.life.sameDayHours * HOUR && helped.trouble?.id !== 'fever');
  const small = { ...place, rooms: { ...place.rooms, 'herb-room': { ...place.rooms['herb-room'], level: 1 } } };
  const ill = at(small, 1);
  assert.deepEqual([ill.trouble.id, ill.trouble.person, ill.unwell], ['fever', 'gniewko', null]);
  assert.ok(ill.people.gniewko.bed && !e.workersOf(ill, 'forge').includes('gniewko'));
  const given = e.answerTrouble(ill, 0, [], content).place;
  assert.ok(given.people.gniewko.sick < ill.people.gniewko.sick);
  assert.equal(at(ill, 5).people.gniewko.sick, undefined);
});

test('nobody asks about a room that is not built yet, or for somebody who has not come', () => {
  const asked = [];
  for (const person of content.brotherhoodPlace.people) {
    for (const ask of person.asks.filter((one) => one.true)) {
      const before = person.asks.map((one) => one.id).filter((id) => id !== ask.id);
      const ready = whole();
      ready.people[person.id] = { ...ready.people[person.id], points: e.pointsAt(10, content), asked: before };
      assert.equal(e.nextAsk(ready, person.id, LEVELS, content)?.id, ask.id, `${person.id} ${ask.id}`);
      const { [ask.true.built]: _room, ...rooms } = ready.rooms;
      const people = Object.fromEntries(Object.entries(ready.people).filter(([id]) => !ask.true.here?.includes(id)));
      assert.equal(e.nextAsk({ ...ready, rooms, people }, person.id, LEVELS, content), null, `${person.id} ${ask.id}`);
      asked.push(ask.id);
    }
  }
  assert.deepEqual(asked, ['socks', 'rye', 'barrel', 'props', 'shoes']);
});

// How things are for a request that is met by how it is on the glade.
const MEET = {
  pierogi: (p) => e.moveTo(p, 'gniewko', 'kitchen', content),
  knees: (p) => e.moveTo(e.moveTo(p, 'stronislawa', 'hunters-beds', content), 'dzierzka', 'kitchen', content),
  socks: (p) => ({ ...p, wagon: { ...p.wagon, until: p.at + 9 * HOUR } }),
  load: (p) => ({ ...p, wagon: { ...p.wagon, load: 9 } }),
  guide: (p) => together(p, 'dzierzka', 'zegota'),
  beds: (p) => ({ ...p, people: { ...p.people, dzierzka: { ...p.people.dzierzka, room: 'herb-room' } } }),
  beside: (p) => together(p, 'nawojka', 'mszczuj'),
  lesson: (p) => together(p, 'mszczuj', 'gniewko'),
  nameday: (p) => ({ ...p, people: { ...p.people, goworek: { ...p.people.goworek, room: 'kitchen' }, stronislawa: { ...p.people.stronislawa, room: 'granary' } } }),
  returns: (p) => together(p, 'pakoslawa', 'dzierzka'),
  wagon: (p) => ({ ...p, wagon: { ...p.wagon, load: 9 } }),
};
const together = (p, a, b) => ({ ...p, people: { ...p.people, [a]: { ...p.people[a], room: 'gallery' }, [b]: { ...p.people[b], room: 'gallery' } } });

test('every request can be met, is thanked for once, and makes them like the player more', () => {
  const words = content.brotherhoodWords.people;
  for (const person of rules.people) for (const { id, need, opens } of person.asks) {
    let place = whole({ asks: [{ person: person.id, id, hours: 0, done: false }] });
    const name = `${person.id} ${id}`;
    const { points } = place.people[person.id];
    if (e.askCost(need)) {
      if (need.house) assert.equal(e.meetAsk({ ...place, stores: { food: 0, tools: 0, medicine: 0 } }, person.id, content), null, name);
      let done = e.meetAsk(place, person.id, content);
      assert.ok(done, name);
      if (need.away) {
        assert.deepEqual([done.thanks, e.workersOf(done.place, place.people[person.id].room).includes(person.id)], [null, false], name);
        assert.equal(e.meetAsk(done.place, person.id, content), null, 'not while they are away');
        place = at({ ...done.place, day: { ...place.day, id: dateOf(need.away) } }, need.away, 2);
        assert.ok(e.atHand(place, person.id), name);
        done = e.meetAsk(place, person.id, content);
      }
      assert.equal(done.thanks, id, name);
      assert.ok(done.place.people[person.id].points > points);
      assert.deepEqual([done.place.asks, done.place.people[person.id].asked], [[], [id]], name);
      if (opens) assert.ok(done.place.opened.includes(opens));
    } else {
      place = MEET[id] ? MEET[id](place) : place;
      assert.equal(e.meetAsk(place, person.id, content), null, `${name}: not yet`);
      const later = at({ ...place, day: { ...place.day, id: dateOf(1) } }, 1, 6);
      assert.ok(later.asks[0].done, name);
      assert.equal(e.meetAsk(later, person.id, content).thanks, id, name);
      assert.ok(words[person.id].asks[id].need, `${name}: says what is needed`);
    }
    assert.equal(e.nextAsk({ ...whole(), people: { ...whole().people, [person.id]: { room: null, points: 0, tired: 0 } } }, person.id, LEVELS, content), null, 'nobody asks before the first heart');
  }
});

test('the hours of a request go by the clock, however often the player looks in', () => {
  let place = MEET.lesson(whole({ asks: [{ person: 'mszczuj', id: 'lesson', hours: 0, done: false }] }));
  for (let look = 0; look < 50; look += 1) place = at(place, 0, 3);
  assert.deepEqual([place.asks[0].hours, place.asks[0].done], [3, false]);
});

test('two or three people ask at a time, only for what the character can have and what is not so already', () => {
  let place = whole();
  for (const one of Object.values(place.people)) one.points = e.pointsAt(10, content);
  const novice = Object.fromEntries(Object.keys(LEVELS).map((id) => [id, 1]));
  for (let day = 1; day < 60; day += 1) place = e.withAsk({ ...place, at: day * DAY }, { levels: novice, seed: `x${day}` }, content);
  assert.equal(place.asks.length, rules.life.asksMost);
  assert.equal(new Set(place.asks.map((ask) => ask.person)).size, place.asks.length);
  for (let round = 0; round < 80; round += 1) {
    const next = e.withAsk({ ...whole(), people: place.people }, { levels: novice, seed: `y${round}` }, content);
    for (const ask of next.asks) {
      const { need } = e.askOf(ask, content);
      if (need.goods) assert.ok(e.knownKeys(need.goods.kind, novice, content).includes(need.goods.key), `${ask.person} ${ask.id}`);
      assert.notEqual(e.isAsAsked({ ...whole(), people: place.people }, need, ask, content), true, `${ask.person} ${ask.id}`);
    }
  }
});

test('Mikora mixes the potions up till the notebook is found, and only his', () => {
  const place = whole();
  place.people.mikora.room = 'still-room';
  const known = e.knownKeys('potion', LEVELS, content);
  const made = (one, seed) => e.waitingIn({ ...one, rooms: { ...one.rooms, 'still-room': { ...one.rooms['still-room'], piles: { [known[0]]: 300 } } } }, 'still-room', { level: 120, seed, known }, content)[0].key;
  const seeds = Array.from({ length: 60 }, (_, n) => `m${n}`);
  const wrong = seeds.filter((seed) => made(place, seed) !== known[0]).length;
  assert.ok(wrong > 15 && wrong < 45, `${wrong} of 60`);
  assert.ok(seeds.every((seed) => made({ ...place, opened: ['notebook'] }, seed) === known[0]));
  place.people.mikora.room = 'granary';
  assert.ok(seeds.every((seed) => made(place, seed) === known[0]));
});

test('two wait for a free bed, the player takes one in, and the other comes again in two weeks', () => {
  let place = e.startPlace({ now: 0, day: dateOf(0), levels: LEVELS, seed: 's' }, content);
  assert.equal(at(place, 1).guests.length, 0, 'not before the works they wait for');
  place = at({ ...place, works: 2 }, 1);
  assert.deepEqual(place.guests, ['mszczuj', 'nawojka']);
  assert.equal(at(place, 9).guests.length, 2, 'they wait as long as it takes');
  assert.equal(e.takeIn(place, 'wojslaw', content), null);
  const taken = e.takeIn(place, 'nawojka', content);
  assert.deepEqual([taken.guests, taken.people.nawojka.room, taken.people.mszczuj], [[], null, undefined]);
  const next = at({ ...taken, works: 9 }, 2);
  assert.ok(next.guests.length === 2 && !next.guests.includes('mszczuj'));
  assert.ok(at({ ...taken, works: 9, guests: [] }, 16).guests.includes('mszczuj'));
  // Nobody comes without a bed: two at first, more with the bedrooms.
  assert.equal(e.bedsFree(place, content), 2);
  const full = { ...taken, works: 44, people: { ...taken.people, mszczuj: { room: null, points: 0, tired: 0 } } };
  assert.equal(e.bedsFree(full, content), 0);
  assert.equal(at(full, 3).guests.length, 0);
  assert.equal(at({ ...full, rooms: { ...full.rooms, 'smiths-beds': { ...full.rooms.forge, level: 1 } } }, 3).guests.length, 2);
  assert.equal(at(whole(), 1).guests.length, 0);
});
