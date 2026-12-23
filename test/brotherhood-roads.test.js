// Whoever is sent from the brotherhoods' glade into the lands (src/engine/brotherhood-roads.js), and the wagon with its driver and
// the week's better price (brotherhood-work.js).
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
const at = (place, now) => e.placeAt(place, { now, day: 'd1', levels: LEVELS, seed: 's' }, content);
const ownOf = (way, who) => who.filter((id) => e.roadOf(way, content).trades.includes(e.personOf(id, content).trade));
// The Skład łowców at a level, and some people with it.
function glade(level = 1, rooms = {}) {
  const place = e.startPlace({ now: 0, day: 'd1', levels: LEVELS, seed: 's' }, content);
  for (const [id, one] of Object.entries({ 'hunters-store': level, ...rooms })) place.rooms[id] = { ...place.rooms.kitchen, aim: 'house', make: null, piles: {}, level: one };
  for (const [id, room] of [['zegota', 'hunters-store'], ['dzierzka', 'counting-room'], ['dobrochna', 'hunters-store'], ['goworek', 'herb-room']]) place.people[id] = { room, points: 0, tired: 1 };
  return { ...place, works: 20, stores: { food: 80, tools: 60, medicine: 5 } };
}

test('the Skład łowców opens the roads, for one, then for two together, then for two roads at once; a master stays', () => {
  const none = e.startPlace({ now: 0, day: 'd1', levels: LEVELS, seed: 's' }, content);
  assert.equal(e.takeRoad(none, 'forest', ['gniewko'], content), null);
  assert.deepEqual([1, 2, 3].map((level) => e.roadsMost(glade(level), content)), [{ roads: 1, party: 1 }, { roads: 1, party: 2 }, { roads: 2, party: 2 }]);
  const place = glade();
  assert.equal(e.takeRoad(place, 'forest', ['zegota', 'dzierzka'], content), null);
  assert.equal(e.takeRoad(place, 'forest', ['twardosz'], content), null);
  assert.equal(e.takeRoad(place, 'forest', [], content), null);
  assert.equal(e.takeRoad(place, 'tunnel', ['dobrochna'], content), null, 'not before the Sztolnia digs through to it');
  assert.ok(e.takeRoad(glade(1, { gallery: 3 }), 'tunnel', ['dobrochna'], content));
  const gone = e.takeRoad(glade(3), 'forest', ['zegota', 'dzierzka'], content);
  assert.equal(gone.stores.food, 80 - 2 * rules.roads.food);
  assert.equal(e.takeRoad(gone, 'mine', ['zegota'], content), null, 'nobody goes two ways');
  const both = e.takeRoad(gone, 'mine', ['dobrochna'], content);
  assert.equal(e.takeRoad(both, 'lake', ['goworek'], content), null);
  // Without anybody at work in the Skład the roads stay open; with the Wędzarnia full grown nobody takes the house's food.
  assert.deepEqual(e.workersOf(both, 'hunters-store'), []);
  assert.equal(e.roadsMost(both, content).roads, 2);
  assert.equal(e.takeRoad(glade(1, { smokehouse: 3 }), 'lake', ['goworek'], content).stores.food, 80);
  assert.equal(e.takeRoad({ ...place, stores: { food: 1, tools: 9, medicine: 0 } }, 'forest', ['zegota'], content), null);
});

test('they are away for a day, come back to their work, a little more tired or rested from the lake, and what they brought waits', () => {
  const gone = e.takeRoad(glade(), 'forest', ['zegota'], content);
  assert.ok(!e.workersOf(at(gone, 23 * HOUR), 'hunters-store').includes('zegota'));
  assert.equal(e.roadsGathered(at(gone, 23 * HOUR), { levels: LEVELS, seed: 's', mayFind: true, week: 1 }, content), null);
  const back = at(gone, DAY);
  assert.ok(e.workersOf(back, 'hunters-store').includes('zegota'));
  assert.equal(back.people.zegota.tired, 1 + rules.roads.tires);
  assert.equal(e.takeRoad(back, 'forest', ['zegota'], content), null, 'what they brought is taken first');
  // Weeks later it still waits.
  assert.equal(at(back, 20 * DAY).roads.length, 1);
  const rested = at(e.takeRoad(glade(), 'lake', ['goworek'], content), DAY);
  assert.ok(rested.people.goworek.tired < 0.05);
});

test('each trade on its own road brings the most, two together more, and what the roads bring is no more than a day of good work', () => {
  const brings = (way, who, seed = 's') => e.roadBrings({ way, who, own: ownOf(way, who), nth: 0, haul: 1, more: 1 }, { levels: LEVELS, seed, mayFind: false }, content);
  const wood = (who) => brings('forest', who).goods.find((good) => good.key === 'wood').count;
  assert.ok(wood(['zegota']) > wood(['goworek']) && wood(['zegota', 'goworek']) > wood(['zegota']));
  // Friends together a little more than two who are nothing to each other.
  assert.ok(e.handsOf(['zegota', 'dzierzka'], ['zegota'], content) > e.handsOf(['zegota', 'goworek'], ['zegota'], content));
  assert.ok(e.handsOf(['stronislawa', 'mikora'], [], content) < e.handsOf(['stronislawa', 'przeclaw'], [], content));
  assert.deepEqual(Object.keys(brings('lake', ['goworek']).stores), ['food']);
  // The Skład łowców grown, they carry more home.
  assert.ok(e.takeRoad(glade(3), 'lake', ['goworek'], content).roads[0].haul > e.takeRoad(glade(1), 'lake', ['goworek'], content).roads[0].haul);
  assert.deepEqual(brings('mine', ['dobrochna']).goods.map((good) => good.key), ['stone', 'iron-ore']);
  for (const way of rules.roads.ways) for (const share of [...Object.values(way.gives.resources ?? {})]) assert.ok(share <= 0.25, `${way.id}: ${share} hours of an exploration for a day away`);
});

test('a rare find is just beyond what the character knows, once a week, by a chance the seed fixes', () => {
  const novice = { ...LEVELS, herbalism: 1, mining: 1 };
  const herb = e.beyondKnown('herb', novice, content);
  assert.ok(content.herbsById[herb].level > 1 && content.herbsById[herb].level <= 5);
  assert.equal(e.beyondKnown('mineral', { ...LEVELS, mining: 500 }, content), 'vyraj-ore');
  const finds = (who, mayFind) => Array.from({ length: 200 }, (_, nth) => e.roadBrings({ way: 'forest', who, own: ownOf('forest', who), nth, haul: 1, more: 1 }, { levels: LEVELS, seed: 's', mayFind }, content)).filter((one) => one.found).length;
  assert.equal(finds(['zegota'], false), 0);
  assert.ok(finds(['zegota'], true) > finds(['goworek'], true) && finds(['zegota'], true) < 100);
  // Two roads back at once: one find at most, and the week is kept.
  let place = glade(3);
  for (let nth = 0; nth < 60; nth += 1) {
    const both = { ...place, roads: [0, 1].map((one) => ({ way: 'mine', who: ['dobrochna'], own: ['dobrochna'], until: 0, back: true, nth: nth * 2 + one, haul: 1, more: 1 })) };
    const taken = e.roadsGathered(both, { levels: LEVELS, seed: 's', mayFind: true, week: 7 }, content);
    assert.ok(taken.roads.flatMap((road) => road.goods).filter((good) => good.kind === 'mineral').length <= 1);
    assert.equal(taken.place.foundIn, taken.found ? 7 : null);
  }
});

test('one sentence about each road, never the same twice, and none once all were read', () => {
  let place = glade();
  const read = [];
  for (let nth = 0; nth < 7; nth += 1) {
    const taken = e.roadsGathered({ ...place, roads: [{ way: 'lake', who: ['goworek'], own: ['goworek'], until: 0, back: true, nth, haul: 1, more: 1 }] }, { levels: LEVELS, seed: 's', mayFind: false, week: 1 }, content);
    read.push(taken.roads[0].says);
    place = taken.place;
  }
  assert.deepEqual([...read.slice(0, 5)].sort(), [0, 1, 2, 3, 4]);
  assert.deepEqual(read.slice(5), [null, null]);
});

test('the wagon has a driver: whom the player chose, else Dzierżka, else the one missed least, and never a master', () => {
  const place = { ...glade(), wagon: { ...glade().wagon, load: 2, back: 'gold' } };
  assert.equal(e.driverOf(place, content), 'dzierzka');
  assert.equal(e.drivenBy(place, 'sobieslawa', content), null);
  const leaves = e.wagonLeaves(0, content);
  const gone = at(e.drivenBy(place, 'gniewko', content), leaves);
  assert.deepEqual([gone.wagon.by, gone.wagon.until - leaves], ['gniewko', 48 * HOUR]);
  assert.ok(!e.workersOf(gone, 'forge').includes('gniewko'));
  const back = at(gone, leaves + 48 * HOUR);
  assert.deepEqual([back.wagon.by, back.wagon.until], [null, null]);
  assert.ok(e.workersOf(back, 'forge').includes('gniewko'));
  const quick = at(place, leaves);
  assert.deepEqual([quick.wagon.by, quick.wagon.until - leaves], ['dzierzka', 24 * HOUR]);
  // The one chosen asleep: somebody else goes. Nobody at hand: the load waits for the next Monday.
  const asleep = { ...place, wagon: { ...place.wagon, driver: 'gniewko' }, people: { ...place.people, gniewko: { ...place.people.gniewko, asleep: leaves + HOUR, bed: null } } };
  assert.equal(at(asleep, leaves).wagon.by, 'dzierzka');
  const alone = { ...place, people: Object.fromEntries(Object.entries(place.people).filter(([id]) => e.personOf(id, content).master)) };
  assert.ok(at(alone, leaves).wagon.until === null && at(alone, leaves).wagon.load >= 2);
});

test('each week the Merchants give half as much again for another kind of goods that some room here makes, never gold', () => {
  let place = glade();
  const kinds = new Set(Object.keys(place.rooms).map((id) => e.roomOf(id, content).kind));
  assert.ok(kinds.has(place.wagon.dear) && place.wagon.next !== place.wagon.dear);
  for (let week = 0; week < 12; week += 1) {
    const next = at(place, e.wagonLeaves(place.at, content));
    assert.equal(next.wagon.dear, place.wagon.next, 'what was foretold comes true');
    assert.ok(kinds.has(next.wagon.next) && next.wagon.next !== 'gold' && next.wagon.next !== next.wagon.dear);
    place = next;
  }
  const load = (dear) => at({ ...glade(), wagon: { ...glade().wagon, dear }, rooms: { ...glade().rooms, forge: { ...glade().rooms.forge, aim: 'wagon' } } }, 12 * HOUR).wagon.load;
  assert.ok(Math.abs(load('part') / load('herb') - rules.wagon.dearer) < 1e-9);
});
