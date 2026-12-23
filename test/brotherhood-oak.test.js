// Under the oak of the brotherhoods' glade (src/engine/brotherhood-oak.js): the privileges taken for its acorns, and the old feasts.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { levelsAt } from '../tools/brotherhood-place-sim.mjs';

const content = e.buildContent(loadData());
const { oak, feasts, table, huts } = content.brotherhoodPlace;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEVELS = levelsAt(120);
const fresh = (change = {}) => {
  const place = e.startPlace({ now: 0, day: 'd1', levels: LEVELS, seed: 's' }, content);
  for (const [id, room] of [['nawojka', 'herb-room'], ['goworek', 'kitchen'], ['mikora', null]]) place.people[id] = { room, points: 0, tired: 0 };
  return { ...place, stores: { food: 200, tools: 50, medicine: 5 }, ...change };
};
const grown = (acorns) => fresh({ boughs: Object.fromEntries(Object.entries(acorns).map(([guild, count]) => [guild, count === 0 ? 0 : oak.acorns[guild][count - 1]])) });
const own = (guild) => oak.leaves.filter((leaf) => leaf.brotherhood === guild).map((leaf) => leaf.id);
const keep = (place, id, more = {}) => e.keepFeast(place, { day: `2027-${feasts.find((feast) => feast.id === id).from}`, beside: 'gniewko', levels: LEVELS, seed: 's', ...more }, content);

test('an acorn opens a privilege of its bough, from the bottom up on either side, for good', () => {
  assert.deepEqual(e.leavesReady(grown({ hunters: 0, smiths: 0, herbalists: 0, merchants: 0 }), content), []);
  const place = grown({ hunters: 0, smiths: 1, herbalists: 0, merchants: 0 });
  const smiths = own('smiths');
  const joints = own('joints').filter((id, at) => oak.joints[at].includes('smiths'));
  assert.deepEqual(e.leavesReady(place, content), [smiths[0], smiths[oak.side], ...joints], 'the first on each side, and the joints of the Kowale');
  assert.equal(e.takeLeaf(place, smiths[1], content), null, 'not before the one below it');
  const next = e.takeLeaf(place, smiths[0], content);
  assert.deepEqual([e.leavesOf(next, content), e.leavesReady(next, content)], [[smiths[0]], []]);
  assert.equal(e.takeLeaf(next, smiths[0], content), null);
  // A joint takes an acorn of either guild, whichever way they are best shared.
  const two = e.takeLeaf(grown({ hunters: 1, smiths: 1, herbalists: 0, merchants: 0 }), joints[0], content);
  assert.ok(e.leavesReady(two, content).includes(own('hunters')[0]) && e.leavesReady(two, content).includes(smiths[0]));
});

test('all thirty can be had, in whatever order they are taken', () => {
  const full = grown(Object.fromEntries(Object.entries(oak.acorns).map(([guild, at]) => [guild, at.length])));
  for (const pick of [(list) => list[0], (list) => list.at(-1), (list) => list[Math.floor(list.length / 2)]]) {
    let place = full;
    for (let next = place; next; next = e.takeLeaf(place, pick(e.leavesReady(place, content)), content)) place = next;
    assert.equal(e.leavesOf(place, content).length, oak.leaves.length);
  }
  // A privilege the data no longer has gives its acorn back.
  assert.deepEqual(e.leavesOf({ ...full, leaves: ['gone'] }, content), []);
});

test('the oak tells of a feast a week ahead, and it can be kept on any of its days', () => {
  const place = fresh();
  const near = (day) => { const one = e.feastNear(place, day, content); return one && [one.feast.id, one.in, one.left]; };
  assert.equal(near('2027-09-12'), null);
  assert.deepEqual(near('2027-09-13'), ['harvest', 7, 0]);
  assert.deepEqual(near('2027-09-20'), ['harvest', 0, 7]);
  assert.deepEqual(near('2027-09-26'), ['harvest', 0, 1]);
  assert.equal(near('2027-09-27'), null);
  assert.deepEqual(near('2027-11-06'), ['dziady', 0, 1], 'over the end of a month');
  const kept = keep(place, 'harvest').place;
  assert.equal(e.feastNear(kept, '2027-09-21', content), null);
  assert.equal(e.feastNear(kept, '2028-09-21', content).feast.id, 'harvest', 'again next year');
});

test('a table takes food, somebody to sit beside and an evening without work', () => {
  const place = fresh();
  const food = e.tableFood(place, content);
  assert.equal(food, Math.ceil((e.houseNeeds(place, content).food * table.days) / 5) * 5);
  assert.equal(keep({ ...place, stores: { ...place.stores, food: food - 1 } }, 'harvest'), null);
  assert.equal(keep(place, 'harvest', { beside: 'zegota' }), null, 'not here');
  const first = keep(place, 'harvest');
  assert.equal(first.place.stores.food, 200 - food);
  assert.equal(first.place.people.gniewko.points, table.points);
  assert.ok(first.says);
  for (const { brotherhood } of huts) assert.ok(first.place.boughs[brotherhood] >= oak.feast);
  assert.equal(keep(first.place, 'harvest'), null, 'once a year');
  // Nobody works till the morning.
  const after = (now) => e.placeAt(first.place, { now, day: 'd1', levels: LEVELS, seed: 's' }, content);
  assert.ok(e.atTable(first.place));
  assert.equal(e.minutesAnHour(first.place, 'herb-room', { fed: 1, sharp: 1 }, content), 0);
  assert.equal(e.pileOf(after(table.hours * HOUR).rooms['herb-room']), 0);
  assert.ok(e.pileOf(after((table.hours + 2) * HOUR).rooms['herb-room']) > 0);
  // The next feast with him: he has said his sentence.
  assert.equal(keep({ ...after(30 * HOUR), stores: place.stores }, 'dziady').says, false);
});

test('each feast gives something else for a week', () => {
  const place = fresh();
  const kept = (id, more) => keep(place, id, more).place;
  const morning = (one) => ({ ...one, at: one.feast.until });
  const pace = (one, room) => e.minutesAnHour(one, room, { fed: 1, sharp: 1 }, content);
  assert.equal(e.wayPower(kept('gromnice'), 'noTrouble', content), 1);
  assert.equal(e.wayPower({ ...kept('gromnice'), at: table.week * DAY }, 'noTrouble', content), 0, 'a week and no longer');
  assert.equal(e.restAfter(kept('jare-gody'), content), e.restAfter(place, content) + 2);
  assert.equal(keep({ ...place, people: { ...place.people, gniewko: { ...place.people.gniewko, tired: 9 } } }, 'jare-gody').place.people.gniewko.tired, 0);
  assert.ok(pace(morning(kept('green-feast')), 'herb-room') > 1.49 * pace(place, 'herb-room'));
  assert.ok(pace(morning(kept('perun-day')), 'kitchen') > 1.19 * pace(place, 'kitchen'));
  assert.ok(Object.values(kept('dziady').people).every((one) => one.points > 0));
  const gifts = keep(place, 'szczodre-gody').goods;
  assert.ok(gifts.length > 3 && gifts.every((good) => good.count > 0));
  assert.deepEqual(keep(place, 'szczodre-gody').goods, gifts, 'the same seed, the same gifts');
  // The wagon that leaves within the week comes back with more.
  const wagon = { ...place.wagon, load: 4, back: 'gold' };
  const gone = (one) => e.placeAt(one, { now: 7 * DAY, day: 'd1', levels: LEVELS, seed: 's' }, content).wagon.comes.hours;
  assert.ok(gone(keep({ ...place, wagon }, 'harvest').place) > 1.2 * gone({ ...place, wagon }));
});

test('Noc Kupały: two people the player names become friends, but not two who have quarrelled', () => {
  const place = fresh();
  assert.equal(keep(place, 'kupala-night'), null, 'nobody named');
  assert.equal(keep(place, 'kupala-night', { pair: ['stronislawa', 'mikora'] }), null, 'a quarrel');
  assert.equal(keep(place, 'kupala-night', { pair: ['stronislawa', 'goworek'] }), null, 'friends already');
  assert.equal(keep(place, 'kupala-night', { pair: ['gniewko', 'twardosz'] }), null, 'not a master');
  const next = keep(place, 'kupala-night', { pair: ['nawojka', 'goworek'] }).place;
  assert.ok(e.areFriends(next, 'goworek', 'nawojka', content) && !e.areFriends(place, 'goworek', 'nawojka', content));
  next.rooms['herb-room'] = { ...next.rooms['herb-room'], level: 3 };
  assert.equal(e.prospectOf(next, 'goworek', 'herb-room', content).friend, 'nawojka');
  assert.equal(e.takeRoad({ ...next, rooms: { ...next.rooms, 'hunters-store': { ...next.rooms.kitchen, level: 2 } }, people: { ...next.people, stronislawa: { ...next.people.stronislawa, room: 'hunters-store' } } }, 'forest', ['nawojka', 'goworek'], content)?.roads[0].friends, true);
});

test('what waits for the player: a full room by its hour, the wagon and those on the road by theirs, a thanks at once', () => {
  const quiet = (change = {}) => { const place = fresh({ boughs: {}, ...change }); for (const room of Object.values(place.rooms)) room.aim = 'house'; return place; };
  assert.equal(e.waitsFrom(quiet(), content), null);
  const room = quiet();
  room.rooms['herb-room'].aim = 'you';
  const at = e.waitsFrom(room, content);
  assert.ok(at > 12 * HOUR && at < 3 * DAY, `${at / HOUR} h`);
  const later = e.placeAt(room, { now: at, day: 'd1', levels: LEVELS, seed: 's' }, content);
  assert.ok(e.pileOf(later.rooms['herb-room']) > 0.9 * e.roomHolds(later, 'herb-room', content));
  assert.equal(e.waitsFrom(quiet({ wagon: { ...room.wagon, until: 5 * HOUR, comes: { back: 'gold', hours: 2 } } }), content), 5 * HOUR);
  assert.equal(e.waitsFrom(quiet({ taught: [{ master: 'wiesna', person: 'gniewko' }] }), content), quiet().at);
});
