// The brotherhoods' place (src/engine/brotherhood-place.js): the huts, their rooms and people, the hearts and the oak.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { INCOME, levelsAt, mostWorth, play, PLAYERS, worthOf } from '../tools/brotherhood-place-sim.mjs';

const content = e.buildContent(loadData());
const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEVELS = levelsAt(120);
const start = (standings) => e.startPlace({ now: 0, day: 'd1', levels: LEVELS, seed: 's', standings }, content);
const at = (place, now, day = 'd1') => e.placeAt(place, { now, day, levels: LEVELS, seed: 's' }, content);
// A place with much of everything, for what does not hang on the stores.
const rich = (place) => ({ ...place, works: 43, stores: { food: 240, tools: 190, medicine: 20 } });
const grown = (place, levels) => ({ ...place, rooms: { ...place.rooms, ...Object.fromEntries(Object.entries(levels).map(([id, level]) => [id, { ...place.rooms.kitchen, piles: {}, ...place.rooms[id], level }])) } });

test('the first day: a room in each hut, each master in his own, and those who come at once', () => {
  const place = start();
  assert.deepEqual(Object.keys(place.rooms).sort(), ['counting-room', 'forge', 'herb-room', 'kitchen']);
  assert.deepEqual(Object.keys(place.people).sort(), ['gniewko', 'jarogniew', 'sobieslawa', 'stronislawa', 'twardosz', 'wiesna']);
  assert.equal(e.oakOf(place, content).privileges, 0);
});

test('hearts: each dearer than the one before, ten at most, the first with the first talk', () => {
  assert.deepEqual([0, 1e6].map((points) => e.heartsOf(points, content)), [0, 10]);
  for (let hearts = 2; hearts <= 10; hearts += 1) assert.ok(e.pointsAt(hearts, content) - e.pointsAt(hearts - 1, content) > e.pointsAt(hearts - 1, content) - e.pointsAt(hearts - 2, content));
  assert.equal(e.heartsOf(content.brotherhoodPlace.talk.points, content), 1);
  for (let hearts = 0; hearts <= 10; hearts += 1) assert.equal(e.heartsOf(e.pointsAt(hearts, content), content), hearts);
});

test('a standing held today gives hearts of that guild\'s master, and from Stały klient on the first acorn', () => {
  const place = start({ smiths: 2, hunters: 4 });
  assert.equal(e.guildHearts(place, 'smiths', content), 3);
  assert.equal(e.guildHearts(place, 'hunters', content), 5);
  assert.equal(e.guildHearts(place, 'merchants', content), 0);
  assert.deepEqual(e.oakOf(place, content).acorns, { hunters: 1, merchants: 0, herbalists: 0, smiths: 1 });
});

test('four full boughs open all thirty privileges', () => {
  const place = start();
  for (const [guild, acorns] of Object.entries(content.brotherhoodPlace.oak.acorns)) place.boughs[guild] = acorns.at(-1);
  assert.deepEqual([e.oakOf(place, content).privileges, e.oakOf(place, content).most], [30, 30]);
});

test('a bough grows by what is done for its people, past ten hearts too, and by an old feast once a year', () => {
  let place = start();
  place.people.gniewko.points = e.pointsAt(10, content);
  const before = place.boughs.smiths;
  place = e.giveTo(place, 'gniewko', { kind: 'dish', key: 'pea-soup' }, { day: 'd1' }, content).place;
  assert.equal(place.people.gniewko.points, e.pointsAt(10, content));
  assert.equal(place.boughs.smiths, before + content.brotherhoodPlace.gift.points.loved);
  const keep = (one, day) => e.keepFeast({ ...one, at: Date.parse(day), stores: { ...one.stores, food: 100 } }, { day, beside: 'gniewko', levels: LEVELS, seed: 's' }, content)?.place ?? null;
  assert.equal(keep(place, '2027-03-01'), null);
  const kept = keep(place, '2027-07-21');
  for (const guild of Object.keys(place.boughs)) assert.equal(kept.boughs[guild], place.boughs[guild] + content.brotherhoodPlace.oak.feast + (guild === 'smiths' ? content.brotherhoodPlace.table.points : 0));
  assert.equal(keep(kept, '2027-07-22'), null);
  assert.ok(keep(kept, '2028-07-20'));
});

test('whom a room works for: the house, the player or the wagon, and what it has no more place for goes to the house', () => {
  const place = rich(start());
  const day = at(place, DAY);
  // The Kuźnia of the first day works for the house, the Kantor for the player.
  assert.deepEqual([e.pileOf(day.rooms.forge), e.pileOf(day.rooms.kitchen)], [0, 0]);
  assert.ok(e.pileOf(day.rooms['counting-room']) > 0);
  // A day's work at most waits for the player; the rest of a week is the house's.
  const poor = { ...place, stores: { ...place.stores, medicine: 0 } };
  const week = at(poor, 7 * DAY);
  assert.ok(Math.abs(e.pileOf(week.rooms['herb-room']) - e.roomHolds(week, 'herb-room', content)) < 1e-6);
  assert.ok(week.stores.medicine > 3, `${week.stores.medicine}`);
  for (const id of Object.keys(place.people)) assert.equal(week.people[id].points, place.people[id].points);
});

test('looking in often, or at any minute, comes to the same as looking in once', () => {
  const place = start();
  const once = at(place, 9 * DAY + 1234567);
  let often = place;
  for (let now = 0; now <= 9 * DAY + 1234567; now += 11 * 60000 + 7) often = at(often, now);
  assert.deepEqual(at(often, 9 * DAY + 1234567), once);
});

test('a change of whom a room works for or what it makes counts from now on: what is made stays as it was', () => {
  let place = at(rich(start()), DAY / 2);
  const offers = e.offersOf('herb-room', { roomLevel: 1, levels: LEVELS, week: 0, seed: 's' }, content);
  assert.equal(offers.length, 3);
  const { make, piles } = place.rooms['herb-room'];
  const other = offers.find((id) => id !== make);
  place = e.aimRoom(place, 'herb-room', { aim: 'you', make: other, offers }, content);
  assert.deepEqual(place.rooms['herb-room'].piles, piles);
  place = at(place, DAY / 2 + 6 * HOUR);
  assert.equal(place.rooms['herb-room'].piles[make], piles[make]);
  assert.ok(place.rooms['herb-room'].piles[other] > 0);
  const forWagon = at(e.aimRoom(place, 'herb-room', { aim: 'wagon', offers }, content), DAY / 2 + 9 * HOUR);
  assert.deepEqual(forWagon.rooms['herb-room'].piles, place.rooms['herb-room'].piles);
  assert.ok(forWagon.wagon.load > 0);
  const taken = e.gatherRoom(forWagon, 'herb-room', { now: DAY, level: 120, seed: 'x' }, content);
  assert.deepEqual(taken.goods.map((good) => good.key).sort(), [make, other].sort());
  assert.equal(e.aimRoom(place, 'herb-room', { aim: 'you', make: 'no-such-herb', offers }, content), null);
  assert.equal(e.aimRoom(place, 'herb-room', { aim: 'market', offers }, content), null);
});

test('without food or tools everybody is slower by a fifth, and never stops', () => {
  const place = start();
  const pace = (house) => e.minutesAnHour(place, 'forge', house, content);
  assert.ok(Math.abs(pace({ fed: 1, sharp: 0 }) / pace({ fed: 1, sharp: 1 }) - 0.8) < 1e-9);
  assert.ok(pace({ fed: 0, sharp: 1 }) < pace({ fed: 1, sharp: 1 }) && pace({ fed: 0, sharp: 0 }) > 0);
  // Nothing left and everything for the player: the place still lives and the food comes back once the Kuchnia cooks for the house.
  const bare = { ...place, stores: { food: 0, tools: 0, medicine: 0 }, rooms: { ...place.rooms, kitchen: { ...place.rooms.kitchen, aim: 'house' } } };
  assert.ok(at(bare, 3 * DAY).stores.food > 0);
});

test('after five days somebody is tired, does half and goes to bed at night by themselves; a master never is', () => {
  const place = rich(start());
  const later = at(place, 5 * DAY + HOUR);
  assert.ok(e.isTired(later, 'gniewko', content) && !e.isTired(later, 'twardosz', content));
  assert.ok(e.minutesAnHour(later, 'forge', { fed: 1, sharp: 1 }, content) < e.minutesAnHour(place, 'forge', { fed: 1, sharp: 1 }, content));
  const night = at(place, 5 * DAY + 22 * HOUR);
  assert.ok(night.people.gniewko.asleep);
  assert.deepEqual(e.workersOf(night, 'forge'), ['twardosz']);
  const rested = at(place, 6 * DAY + 20 * HOUR);
  assert.deepEqual([rested.people.gniewko.asleep, rested.people.gniewko.room], [undefined, 'forge']);
  assert.ok(rested.people.gniewko.tired < 1);
});

test('the player carries the tired to a bedroom, which they like, and no more sleep there than it has bunks', () => {
  let place = grown(at(rich(start()), 5 * DAY + HOUR), { 'smiths-beds': 1 });
  assert.deepEqual(e.prospectOf(place, 'gniewko', 'smiths-beds', content), { mark: 2, own: false, friend: null, quarrel: null, leaves: null, bed: true });
  const { points } = place.people.gniewko;
  place = e.moveTo(place, 'gniewko', 'smiths-beds', content);
  assert.deepEqual([place.people.gniewko.bed, place.people.gniewko.room], ['smiths-beds', 'forge']);
  assert.equal(place.people.gniewko.points, points + content.brotherhoodPlace.care.points);
  assert.equal(e.prospectOf(place, 'gniewko', 'forge', content), null, 'nobody is carried asleep');
  place = e.moveTo(place, 'stronislawa', 'smiths-beds', content);
  for (const id of ['mszczuj', 'nawojka']) place.people[id] = { room: 'herb-room', points: 0, tired: 9 };
  assert.equal(e.moveTo(place, 'nawojka', 'smiths-beds', content), null);
  // Somebody not tired may lie down too, for nothing.
  const fresh = grown(start(), { 'smiths-beds': 1 });
  assert.equal(e.moveTo(fresh, 'gniewko', 'smiths-beds', content).people.gniewko.points, 0);
});

test('whoever stands in for somebody asleep goes back once the other is up', () => {
  let place = grown(at(rich(start()), 5 * DAY + HOUR), { 'smiths-beds': 1 });
  place.people.stronislawa.tired = 0;
  place = e.moveTo(place, 'gniewko', 'smiths-beds', content);
  place = e.moveTo(place, 'stronislawa', 'forge', content);
  assert.deepEqual([place.people.stronislawa.room, place.people.stronislawa.from], ['forge', 'kitchen']);
  const next = at(place, 7 * DAY);
  assert.deepEqual([next.people.gniewko.room, next.people.stronislawa.room, next.people.stronislawa.from], ['forge', 'kitchen', undefined]);
});

test('the wagon leaves on Monday with what lies on it, waits till it is emptied, and brings a gem at most', () => {
  let place = { ...rich(start()), wagon: { load: 0, back: 'gold', until: null, comes: null } };
  place = e.aimRoom(place, 'counting-room', { aim: 'wagon', offers: ['gold'] }, content);
  const leaves = e.wagonLeaves(0, content);
  assert.equal(new Date(leaves).getUTCDay(), 1);
  const before = at(place, leaves - HOUR);
  assert.ok(before.wagon.load > 0 && before.wagon.load <= content.brotherhoodPlace.wagon.holds);
  const gone = at(place, leaves);
  assert.ok(gone.wagon.until > leaves && gone.wagon.comes.hours > 0);
  assert.equal(e.wagonEmptied(gone), null, 'not while it is away');
  // Weeks later it still stands with the same goods, and its load has not left without the player.
  const back = at(gone, leaves + 20 * DAY);
  assert.deepEqual([back.wagon.until, back.wagon.comes], [null, gone.wagon.comes]);
  assert.ok(back.wagon.load <= content.brotherhoodPlace.wagon.holds);
  assert.equal(e.wagonEmptied(back).wagon.comes, null);
  const brings = (back2, hours) => e.wagonBrings({ back: back2, hours }, LEVELS, content);
  assert.deepEqual(brings('timber', 2).map((good) => good.key), ['wood', 'stone']);
  assert.deepEqual(brings('gem', 1).map((good) => good.key), ['gold']);
  assert.deepEqual(brings('gem', 5).map((good) => [good.kind, good.key === 'gold' || good.count]), [['mineral', 1], ['gold', true]]);
});

test('the marks of a carried person: their trade, a friend, a quarrel, and who makes place', () => {
  const place = start();
  for (const id of ['dzierzka', 'przeclaw', 'wojslaw', 'mikora', 'zegota']) place.people[id] = { room: null, points: 0, tired: 0 };
  const look = (id, room) => e.prospectOf(place, id, room, content);
  // He is afraid of the fire, so in the Kuźnia he does half, till the player has stood by him.
  assert.deepEqual(look('gniewko', 'forge'), { mark: 1, own: false, friend: 'twardosz', quarrel: null, leaves: null, afraid: true });
  const brave = { ...place, opened: ['fire'] };
  assert.deepEqual(e.prospectOf(brave, 'gniewko', 'forge', content), { mark: 2, own: true, friend: 'twardosz', quarrel: null, leaves: null });
  assert.ok(e.minutesAnHour(brave, 'forge', { fed: 1, sharp: 1 }, content) > 1.3 * e.minutesAnHour(place, 'forge', { fed: 1, sharp: 1 }, content));
  assert.equal(look('gniewko', 'herb-room').mark, 0);
  assert.equal(look('twardosz', 'herb-room'), null);
  // A full room: the one beside the master makes place and goes where the other came from.
  assert.equal(look('gniewko', 'kitchen').leaves, 'stronislawa');
  const swapped = e.moveTo(place, 'gniewko', 'kitchen', content);
  assert.deepEqual([swapped.people.gniewko.room, swapped.people.stronislawa.room], ['kitchen', 'forge']);
  assert.deepEqual([swapped.people.gniewko.placed, swapped.people.stronislawa.placed, swapped.people.twardosz.placed], [true, true, undefined]);
  // Somebody without a room sends them out under the oak.
  assert.equal(e.moveTo(place, 'mikora', 'kitchen', content).people.stronislawa.room, null);
  place.people.przeclaw.room = 'counting-room';
  place.rooms['counting-room'].level = 3;
  assert.deepEqual([look('wojslaw', 'counting-room').mark, look('wojslaw', 'counting-room').quarrel], [1, 'przeclaw']);
  assert.equal(look('dzierzka', 'counting-room').mark, 2);
  place.people.dzierzka.room = 'herb-room';
  place.rooms['herb-room'].level = 3;
  assert.deepEqual([look('zegota', 'herb-room').mark, look('zegota', 'herb-room').friend], [1, 'dzierzka']);
  // In a full room it is the one who does worst there, never the master.
  place.people.wojslaw.room = 'counting-room';
  assert.equal(look('dzierzka', 'counting-room').leaves, 'przeclaw');
});

test('one work at a time, the same price for everybody, dearer each time, and somebody builds who is not at work meanwhile', () => {
  const place = start();
  assert.ok(!e.buildable(place, content).some(({ room }) => e.roomOf(room, content).at === 'cellar'));
  const cost = e.workCost(place, content);
  assert.equal(e.beginWork(place, 'smiths-beds', 'twardosz', content), null, 'a master does not build');
  const begun = e.beginWork(place, 'smiths-beds', 'gniewko', content);
  assert.equal(begun.stores.food, place.stores.food - cost.stores.food);
  assert.deepEqual(e.workersOf(begun, 'forge'), ['twardosz']);
  assert.equal(e.beginWork(begun, 'kitchen', 'stronislawa', content), null);
  const done = at(begun, begun.sites[0].until);
  assert.deepEqual([done.rooms['smiths-beds'].level, done.sites.length, done.works, e.workersOf(done, 'forge').length], [1, 0, 1, 2]);
  assert.ok(e.workCost(done, content).stores.food > cost.stores.food);
  assert.equal(e.beginWork({ ...place, stores: { food: 0, tools: 0, medicine: 0 } }, 'smiths-beds', 'gniewko', content), null);
  assert.ok(e.buildable({ ...done, works: content.brotherhoodPlace.cellarAfter }, content).some(({ room }) => room === 'gallery'));
  // A new room works for the house till the player says whom for.
  const store = at(e.beginWork(rich(place), 'hunters-store', 'gniewko', content), 60 * HOUR);
  assert.deepEqual([store.rooms['hunters-store'].aim, store.rooms['hunters-store'].told], ['house', false]);
});

test('the stores always hold what the next work costs, whatever is built first', () => {
  const place = start();
  const last = content.brotherhoodPlace.rooms.length * content.brotherhoodPlace.levels - content.brotherhoodPlace.huts.length;
  for (let works = 0; works < last; works += 1) {
    const now = { ...place, works };
    for (const [store, count] of Object.entries(e.workCost(now, content).stores)) assert.ok(count <= e.storeHolds(now, store, content), `${works} ${store}: ${count}`);
  }
});

test('what the levels open: longer days, a supper, a brew, tools that last, building faster and two at once', () => {
  const first = start();
  assert.equal(e.restAfter(first, content), 5);
  const place = rich(grown(first, { kitchen: 3, forge: 2, brewery: 3, workshop: 3, 'still-room': 2, 'drying-loft': 2, gallery: 1 }));
  for (const [id, room] of [['mszczuj', 'brewery'], ['gniewko', 'workshop'], ['mikora', 'still-room'], ['pakoslawa', 'drying-loft']]) place.people[id] = { room, points: 0, tired: 6.5 };
  assert.equal(e.restAfter(place, content), 7);
  assert.equal(e.storeHolds(place, 'food', content), 2 * e.storeHolds({ ...first, works: 43 }, 'food', content));
  assert.ok(e.houseNeeds(place, content).tools < Object.keys(place.rooms).length / 1.9);
  assert.ok(e.workCost(place, content).hours < e.workCost({ ...first, works: 43 }, content).hours);
  assert.equal(e.sitesMost(place, content), 2);
  assert.deepEqual(Object.keys(e.forHouse(place, 'drying-loft', 10, content)).sort(), ['food', 'medicine']);
  const supper = e.haveSupper(place, 7, content);
  assert.ok(Object.values(supper.people).every((one) => one.tired === 0) && supper.stores.food < place.stores.food);
  assert.equal(e.haveSupper(supper, 7, content), null, 'once a week');
  assert.equal(e.haveSupper(first, 7, content), null);
  place.people.gniewko.tired = 7;
  const brew = e.giveBrew(place, 'gniewko', 7, content);
  assert.equal(brew.people.gniewko.tired, 0);
  assert.equal(e.giveBrew(brew, 'mikora', 7, content), null);
  // The Sztolnia finds only ores till its second level.
  const finds = (roomLevel) => e.offersOf('gallery', { roomLevel, levels: LEVELS, week: 1, seed: 's' }, content).map((id) => content.mineralsById[id].kind);
  assert.deepEqual(new Set(finds(1)), new Set(['ore']));
  assert.ok([0, 1, 2, 3, 4].some((week) => e.offersOf('gallery', { roomLevel: 2, levels: LEVELS, week, seed: 's' }, content).some((id) => content.mineralsById[id].kind === 'gem')));
  assert.equal(e.offersOf('still-room', { roomLevel: 3, levels: LEVELS, week: 1, seed: 's' }, content).length, content.potions.filter((potion) => potion.level <= 120).length);
});

test('a room makes what the character\'s Profession knows, not what its level does', () => {
  const novice = { ...LEVELS, herbalism: 1 };
  const known = e.knownKeys('herb', novice, content);
  assert.ok(known.every((id) => content.herbsById[id].level <= 1));
  assert.ok(e.knownKeys('herb', LEVELS, content).length > known.length);
  assert.ok(e.offersOf('herb-room', { roomLevel: 3, levels: novice, week: 3, seed: 's' }, content).every((id) => known.includes(id)));
});

test('one new thing to say and one gift a day, and no gift takes a heart away', () => {
  let place = start();
  const options = { day: 'd1', seed: 's' };
  const today = e.talkers(place, options, content);
  assert.equal(today.length, 1);
  const { place: next, says } = e.talkTo(place, today[0], options, content);
  assert.deepEqual(next.people[today[0]].said, [says]);
  assert.deepEqual(e.talkers(next, options, content), []);
  assert.equal(e.talkTo(next, today[0], options, content), null);
  place = next;
  const { points } = place.people.stronislawa;
  const given = e.giveTo(place, 'stronislawa', { kind: 'fish', key: 'eel' }, options, content);
  assert.equal(given.taste, 'disliked');
  assert.equal(given.place.people.stronislawa.points, points);
  assert.equal(given.place.people.stronislawa.known.eel, 'disliked');
  assert.equal(e.giveTo(given.place, 'gniewko', { kind: 'dish', key: 'pea-soup' }, options, content), null);
});

test('a line is said once, only where it is true, and a day without one has no dots', () => {
  let place = start();
  const says = (id) => e.lineOf(place, id, content);
  assert.equal(says('twardosz'), null, 'a master only asks');
  assert.equal(says('gniewko'), '0');
  // In a strange room he says so, and speaks of the Kuźnia only when he is there.
  place.people.gniewko.room = 'kitchen';
  assert.equal(says('gniewko'), 'lost');
  place.people.gniewko.said = ['lost'];
  assert.equal(says('gniewko'), null);
  place.people.gniewko.room = 'forge';
  place.people.gniewko.tired = 6;
  assert.equal(says('gniewko'), 'tired');
  place.people.gniewko.said = ['lost', 'tired', '0', '2', '4'];
  place.people.gniewko.points = e.pointsAt(10, content);
  assert.equal(says('gniewko'), null, 'he has not lit the fire yet');
  place.opened = ['fire'];
  assert.equal(says('gniewko'), '10');
  place.people.gniewko.asleep = HOUR;
  assert.equal(says('gniewko'), null);
  for (const one of ['stronislawa', 'gniewko']) place.people[one].said = ['0', '2', '4', '7', '10', 'tired', 'lost', 'glad', 'sick'];
  assert.deepEqual(e.talkers(place, { day: 'd1', seed: 's' }, content), []);
});

test('a loved gift on a birthday counts double', () => {
  const place = start();
  const gift = { kind: 'dish', key: 'pea-soup' };
  const plain = e.giveTo(place, 'gniewko', gift, { day: 'd1', today: '04-11' }, content).place.people.gniewko.points;
  const birthday = e.giveTo(place, 'gniewko', gift, { day: 'd1', today: '04-12' }, content).place.people.gniewko.points;
  assert.equal(birthday, 2 * plain);
  // What they wish for today is the best gift of all, once.
  const wished = e.giveTo({ ...place, wish: { person: 'gniewko', kind: 'dish', key: 'pea-soup' } }, 'gniewko', gift, { day: 'd1' }, content);
  assert.deepEqual([wished.taste, wished.place.wish], ['wished', null]);
  assert.ok(wished.place.people.gniewko.points > plain);
});

test('a scene waits at its hearts, is chosen once, and every choice is worth the same', () => {
  const place = start();
  place.people.gniewko.points = e.pointsAt(6, content);
  assert.ok(e.sceneWaits(place, 'gniewko', content));
  const chosen = [0, 1, 2].map((choice) => e.chooseInScene(place, 'gniewko', choice, content));
  assert.equal(new Set(chosen.map((one) => one.people.gniewko.points)).size, 1);
  assert.deepEqual(chosen[1].people.gniewko.choices, [1]);
  assert.equal(e.sceneWaits(chosen[1], 'gniewko', content), false);
  assert.equal(e.chooseInScene(place, 'gniewko', 3, content), null);
  // One scene a day, whoever's it is.
  place.people.stronislawa.points = e.pointsAt(6, content);
  assert.equal(e.chooseInScene(e.chooseInScene(place, 'gniewko', 0, content), 'stronislawa', 0, content), null);
});

test('a master tells a chapter at its hearts, one a day on the whole glade, till the tale is told', () => {
  let place = start();
  const { hearts } = content.brotherhoodPlace.tales;
  const masters = content.brotherhoodPlace.huts.map((hut) => hut.master);
  for (const id of masters) assert.equal(e.chaptersOf(id, content).length, hearts.length, id);
  assert.equal(e.taleOf(place, 'gniewko', content), null, 'nobody else has a tale');
  assert.deepEqual(e.taleOf(place, 'wiesna', content), { done: 0, of: 7, hearts: 1, opened: false, ready: false });
  assert.equal(e.hearTale(place, 'wiesna', content), null);
  for (const id of masters) place.people[id].points = e.pointsAt(4, content);
  for (const [told, next] of [[1, 2], [2, 4], [3, 5]]) {
    const { points } = place.people.wiesna;
    place = e.hearTale(place, 'wiesna', content);
    assert.deepEqual([place.people.wiesna.tale, e.taleOf(place, 'wiesna', content).hearts, place.people.wiesna.points], [told, next, points]);
    for (const id of masters) assert.equal(e.hearTale(place, id, content), null, 'the next one tomorrow');
    place = { ...place, day: { id: `d${told}`, talks: [], gifts: 0, scenes: 0 } };
  }
  assert.equal(e.taleOf(place, 'wiesna', content).opened, false, 'the fourth chapter takes five hearts');
  assert.ok(e.taleOf(place, 'twardosz', content).ready);
  // Nobody tells a tale who is not there.
  assert.equal(e.taleOf({ ...place, people: { ...place.people, twardosz: { ...place.people.twardosz, busy: HOUR } } }, 'twardosz', content).ready, false);
  place.people.wiesna = { ...place.people.wiesna, points: e.pointsAt(10, content), tale: 6 };
  place = e.hearTale(place, 'wiesna', content);
  assert.deepEqual(e.taleOf({ ...place, day: { ...place.day, tales: 0 } }, 'wiesna', content), { done: 7, of: 7, hearts: null, opened: false, ready: false });
});

test('goods come of what the character knows, the same seed gives the same, and more work never fewer', () => {
  for (const kind of Object.keys(content.brotherhoodPlace.worth)) for (const level of [1, 30, 120, 200]) for (const key of e.knownKeys(kind, levelsAt(level), content)) {
    let last = 0;
    for (let minutes = 30; minutes <= 600; minutes += 30) {
      const good = () => e.goodOf({ kind, key, minutes, level, seed: 'x' }, content);
      assert.deepEqual(good(), good());
      const count = good()?.count ?? 0;
      assert.ok(count >= last, `${kind} ${key} ${minutes}`);
      last = count;
    }
    if (kind === 'material') assert.ok(e.materialView(key, 1, content).label);
  }
});

test('the pace (tools/brotherhood-place-sim.mjs): the accepted growth, nobody ever stuck, the oak in over two years, the goods at most a tenth of a day', () => {
  const { marks, log } = play(PLAYERS['dwie minuty dziennie'], 120, 860);
  const works = (day) => marks[day - 1].works;
  assert.ok(works(30) >= 7 && works(30) <= 11, `30: ${works(30)}`);
  assert.ok(works(90) >= 16 && works(90) <= 23, `90: ${works(90)}`);
  assert.equal(works(365), 44);
  for (let day = 21; day < 240; day += 1) assert.ok(works(day + 21) > works(day) || works(day) === 44, `stuck on day ${day}`);
  const opens = (count) => marks.findIndex((place) => e.oakOf(place, content).privileges >= count) + 1;
  assert.equal(opens(1), 1);
  assert.ok(opens(6) > 60 && opens(6) < 120, `6: ${opens(6)}`);
  assert.ok(opens(15) > 320 && opens(15) < 420, `15: ${opens(15)}`);
  assert.ok(opens(30) > 700 && opens(30) < 860, `30: ${opens(30)}`);
  assert.ok(worthOf(log.slice(-14)) < INCOME[120][0] / 10);
  assert.ok(mostWorth(120) < INCOME[120][0] / 10);
});

test('a careless player: whoever sets rooms, moves people and builds at random for months loses nobody, still grows, and can put it right at any time', () => {
  for (const salt of [1, 2, 3, 4]) {
    const { marks } = play({ ...PLAYERS['byle jak'], salt, careless: (d) => d < 120 }, 120, 180);
    const works = (day) => marks[day - 1].works;
    assert.ok(works(120) >= 4, `${salt}: ${works(120)} works in four months`);
    // Never hungry for long: the Kuchnia cooks for the house by itself after a day, though its people may be asleep or elsewhere.
    let hungry = 0;
    for (const { stores } of marks) { hungry = stores.food < 1 ? hungry + 1 : 0; assert.ok(hungry <= 21, `${salt}: hungry for ${hungry} days`); }
    assert.ok(works(180) >= works(120) + 3, `${salt}: ${works(120)} then ${works(180)} once somebody looks after it`);
    for (const id of Object.keys(marks[0].people)) assert.ok(marks.at(-1).people[id]);
  }
});

test('somebody who comes every second day finds full stores and never a place at a standstill', () => {
  const { marks } = play(PLAYERS['dwie minuty co drugi dzień'], 120, 366);
  assert.equal(marks[364].works, 44);
  const back = play(PLAYERS['dwie minuty, dwa tygodnie przerwy'], 120, 56).marks;
  assert.ok(back[53].stores.food >= Object.keys(back[53].people).length, 'food for a day at least after two weeks away');
});
