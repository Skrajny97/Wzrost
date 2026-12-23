// What the player makes of the brotherhoods' glade over the months (src/engine/brotherhood-ways.js): what each hut becomes, a second
// trade learnt beside a master, and a room in somebody's care.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { INCOME, levelsAt, mostWorth } from '../tools/brotherhood-place-sim.mjs';

const content = e.buildContent(loadData());
const rules = content.brotherhoodPlace;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEVELS = levelsAt(120);
const at = (place, now, day = 'd1') => e.placeAt(place, { now, day, levels: LEVELS, seed: 's' }, content);
// The finished place with everybody in it.
function whole(change = {}) {
  const place = e.startPlace({ now: 0, day: 'd1', levels: LEVELS, seed: 's' }, content);
  for (const { id, kind } of rules.rooms) place.rooms[id] = { ...place.rooms.kitchen, aim: 'you', make: kind ? e.knownKeys(kind, LEVELS, content)[0] : null, piles: {}, level: 3 };
  for (const { id, master, trade } of rules.people) if (!master) place.people[id] = { room: rules.rooms.find((room) => room.trades.includes(trade)).id, points: 0, tired: 0 };
  return { ...place, works: 44, stores: { food: 250, tools: 190, medicine: 20 }, ...change };
}
const pace = (place, room) => e.minutesAnHour(place, room, { fed: 1, sharp: 1 }, content);
const chosen = (hut, way) => ({ ...whole(), ways: { [hut]: way } });

test('a hut chooses one of its two ways once all its rooms stand, for good', () => {
  const place = whole();
  const { granary, ...rooms } = place.rooms;
  assert.deepEqual(e.waysOpen({ ...place, rooms }, 'merchants', content), [], 'the Spichlerz is missing');
  assert.equal(e.waysOpen(place, 'merchants', content).length, 2);
  assert.equal(e.chooseWay(place, 'merchants', 'good-steel', content), null, 'not another hut\'s way');
  const next = e.chooseWay(place, 'merchants', 'tavern', content);
  assert.equal(next.ways.merchants, 'tavern');
  assert.equal(e.chooseWay(next, 'merchants', 'great-market', content), null);
  assert.equal(e.waysOpen(next, 'smiths', content).length, 2, 'the others still choose');
});

test('what each way does', () => {
  const place = whole();
  assert.equal(e.houseNeeds(chosen('hunters', 'big-kitchen'), content).food, e.houseNeeds(place, content).food / 2);
  assert.ok(pace(chosen('hunters', 'big-kitchen'), 'kitchen') > pace(place, 'kitchen'));
  const brings = (one) => e.roadBrings(e.takeRoad(one, 'forest', ['zegota'], content).roads[0], { levels: LEVELS, seed: 's', mayFind: false }, content).goods[0].count;
  assert.ok(Math.abs(brings(chosen('hunters', 'far-trails')) / brings(place) - 1.5) < 0.02);
  const market = chosen('merchants', 'great-market');
  assert.ok(e.dearer(market, market.wagon.dear, content) > e.dearer(place, place.wagon.dear, content));
  assert.deepEqual([e.dearer(place, place.wagon.next, content), e.dearer(market, market.wagon.next, content)], [1, 1.75]);
  assert.equal(e.restAfter(chosen('merchants', 'tavern'), content), e.restAfter(place, content) + 1);
  assert.ok(pace(chosen('merchants', 'tavern'), 'gallery') > pace(place, 'gallery'));
  assert.ok(pace(chosen('herbalists', 'great-garden'), 'drying-loft') > 1.19 * pace(place, 'drying-loft'));
  assert.equal(pace(chosen('herbalists', 'great-garden'), 'forge'), pace(place, 'forge'));
  // The Lecznica: half the sleep, and nobody ever unwell.
  const slept = (one) => e.moveTo(one, 'gniewko', 'smiths-beds', content).people.gniewko.asleep;
  assert.equal(slept(chosen('herbalists', 'infirmary')), slept(place) / 2);
  let well = chosen('herbalists', 'infirmary');
  for (let day = 1; day < 90; day += 1) well = { ...at(well, day * DAY, `2027-03-${day}`), trouble: null };
  assert.equal(well.unwell, null);
  assert.equal(e.houseNeeds(chosen('smiths', 'good-steel'), content).tools, 0);
  assert.ok(pace(chosen('smiths', 'good-steel'), 'kitchen') > pace(place, 'kitchen'));
  assert.equal(pace(chosen('smiths', 'deep-mine'), 'gallery'), 2 * pace(place, 'gallery'));
  assert.ok(e.offersOf('gallery', { roomLevel: 1, levels: LEVELS, week: 1, seed: 's', any: true }, content).length > 9);
});

test('the two ways of a hut tempt alike: neither is worth much more than the other to whoever plays best', () => {
  const plain = mostWorth(120, {});
  for (const hut of rules.huts) {
    const [one, other] = hut.ways.map((way) => (mostWorth(120, { [hut.id]: way.id }) - plain) / INCOME[120][0]);
    assert.ok(one > 0.003 && other > 0.003 && Math.max(one, other) / Math.min(one, other) < 2, `${hut.id}: ${one} ${other}`);
  }
});

test('a month of work beside a master makes a second trade, and the master does half meanwhile', () => {
  const place = whole();
  assert.ok(!e.pupilsFor(place, 'twardosz', content).includes('gniewko') && e.pupilsFor(place, 'twardosz', content).includes('zegota'));
  assert.equal(e.learnFrom(place, 'gniewko', 'twardosz', content), null, 'he is a smith already');
  assert.equal(e.learnFrom(place, 'zegota', 'gniewko', content), null, 'only a master teaches');
  let learning = e.learnFrom(place, 'zegota', 'wiesna', content);
  assert.equal(learning.people.zegota.room, 'herb-room');
  assert.equal(e.pupilOf(learning, 'wiesna', content), 'zegota');
  const without = { ...learning, people: { ...learning.people, zegota: { ...learning.people.zegota, learns: undefined } } };
  assert.ok(pace(learning, 'herb-room') < pace(without, 'herb-room'));
  // The hours go only while both are at work there.
  const away = at(e.moveTo(learning, 'zegota', 'kitchen', content), 5 * DAY);
  assert.equal(away.people.zegota.learns.hours, 0);
  let days = 0;
  for (; !learning.people.zegota.trade && days < 60; days += 1) learning = { ...at(learning, (days + 1) * DAY, `2027-04-${days}`), trouble: null, unwell: null, stores: { food: 250, tools: 190, medicine: 20 } };
  assert.ok(days >= 30 && days < 50, `${days} days`);
  assert.deepEqual(e.tradesOf(learning, 'zegota', content), ['hunting', 'herbs']);
  assert.equal(learning.people.zegota.learns, undefined);
  assert.deepEqual(learning.taught, [{ master: 'wiesna', person: 'zegota' }]);
  const heard = e.hearTaught(learning, 'wiesna', content);
  assert.equal(heard.person, 'zegota');
  assert.equal(e.hearTaught(heard.place, 'wiesna', content), null);
  assert.ok(!e.pupilsFor(learning, 'twardosz', content).includes('zegota'), 'two trades are the most');
  // Somebody else beside the same master takes the place of the one before.
  const two = e.learnFrom(e.learnFrom(place, 'zegota', 'wiesna', content), 'dobrochna', 'wiesna', content);
  assert.deepEqual([two.people.zegota.learns, two.people.dobrochna.learns.master], [undefined, 'wiesna']);
});

test('a room in the care of somebody with ten hearts: the tired go to bed at once, and it works for the house when that runs low', () => {
  const place = whole();
  assert.deepEqual(e.carersFor(place, 'kitchen', content), []);
  place.people.stronislawa.points = e.pointsAt(10, content);
  assert.deepEqual(e.carersFor(place, 'kitchen', content), ['stronislawa']);
  assert.equal(e.giveCare(place, 'forge', 'stronislawa', content), null, 'only where they work');
  assert.equal(e.giveCare(place, 'hunters-beds', 'stronislawa', content), null);
  let cared = e.giveCare(place, 'kitchen', 'stronislawa', content);
  assert.ok(!e.wantsHome(cared, 'kitchen', content));
  const low = { ...cared, stores: { ...cared.stores, food: 20 } };
  assert.ok(e.wantsHome(low, 'kitchen', content));
  const fed = at(low, 6 * HOUR);
  assert.ok(fed.stores.food > 20 && e.pileOf(fed.rooms.kitchen) === 0 && fed.rooms.kitchen.aim === 'you');
  // Without the care the same room would have worked for the player.
  assert.ok(e.pileOf(at({ ...place, stores: { ...place.stores, food: 20 } }, 6 * HOUR).rooms.kitchen) > 0);
  cared = { ...cared, people: { ...cared.people, stronislawa: { ...cared.people.stronislawa, tired: 9 } } };
  assert.ok(at(cared, HOUR).people.stronislawa.asleep, 'at any hour');
  assert.ok(!at({ ...place, people: cared.people }, HOUR).people.stronislawa.asleep);
  assert.equal(e.giveCare(cared, 'kitchen', null, content).rooms.kitchen.care, undefined);
  // Whoever looks after it has gone elsewhere: nobody decides for the player.
  assert.ok(!e.wantsHome({ ...low, people: { ...low.people, stronislawa: { ...low.people.stronislawa, room: 'smokehouse' } } }, 'kitchen', content));
});
