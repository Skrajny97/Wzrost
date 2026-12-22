// The brotherhoods' place (src/engine/brotherhood-place.js): the huts, their rooms and people, the hearts and the oak.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { mostWorth, play, PLAYERS } from '../tools/brotherhood-place-sim.mjs';

const content = e.buildContent(loadData());
const HOUR = 3600000;
const DAY = 24 * HOUR;
const start = (standings) => e.startPlace({ now: 0, day: 'd1', standings }, content);
const fed = (place, now = 0) => e.feedPot(place, { kind: 'dish', count: 15 }, now, content);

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

test('a bough grows by the moments with its people, past ten hearts too, and by an old feast once a year', () => {
  let place = start();
  place.people.gniewko.points = e.pointsAt(10, content);
  const before = place.boughs.smiths;
  place = e.sitWith(place, 'gniewko', { day: 'd1' }, content);
  assert.equal(place.people.gniewko.points, e.pointsAt(10, content));
  assert.equal(place.boughs.smiths, before + content.brotherhoodPlace.company.points);
  assert.equal(e.keepFeast(place, { day: '2027-03-01', today: '03-01' }, content), null);
  const kept = e.keepFeast(place, { day: '2027-06-21', today: '06-21' }, content);
  for (const guild of Object.keys(place.boughs)) assert.equal(kept.boughs[guild], place.boughs[guild] + content.brotherhoodPlace.oak.feast);
  assert.equal(e.keepFeast(kept, { day: '2027-06-22', today: '06-22' }, content), null);
  assert.ok(e.keepFeast(kept, { day: '2028-06-20', today: '06-20' }, content));
});

test('a room gathers a day at most, so a week away loses goods and nothing else', () => {
  const place = fed(start());
  const day = e.minutesWaiting(place, 'kitchen', DAY, content);
  assert.ok(day > 0);
  assert.ok(e.minutesWaiting(place, 'kitchen', 7 * DAY, content) <= day);
  const later = e.placeAt(place, { now: 7 * DAY, day: 'd8' }, content);
  for (const id of Object.keys(place.people)) assert.equal(later.people[id].points, place.people[id].points);
});

test('looking in often gives no more than looking in once', () => {
  let place = fed(start());
  const once = e.minutesWaiting(place, 'forge', DAY, content);
  let sum = 0;
  for (let hour = 4; hour <= 24; hour += 4) {
    const taken = e.gatherRoom(place, 'forge', { now: hour * HOUR, level: 100, seed: `s${hour}` }, content);
    sum += taken.minutes;
    place = taken.place;
  }
  assert.ok(Math.abs(sum - once) < 1e-6);
});

test('hunger slows the work and never stops it, and a move keeps what was gathered', () => {
  const hungry = start();
  assert.ok(e.minutesWaiting(hungry, 'forge', DAY, content) > 0);
  assert.ok(e.minutesWaiting(hungry, 'forge', DAY, content) < e.minutesWaiting(fed(hungry), 'forge', DAY, content));
  const place = fed(start());
  const before = e.minutesWaiting(place, 'forge', 10 * HOUR, content);
  const moved = e.sendTo(place, 'gniewko', 'herb-room', 10 * HOUR, content);
  assert.equal(moved.people.gniewko.room, 'herb-room');
  assert.ok(Math.abs(e.minutesWaiting(moved, 'forge', 10 * HOUR, content) - before) < 1e-6);
});

test('a master is not sent away from his room, and a full room takes nobody more', () => {
  const place = start();
  assert.equal(e.sendTo(place, 'twardosz', 'kitchen', 0, content), null);
  assert.equal(e.sendTo(place, 'gniewko', 'kitchen', 0, content), null);
});

test('the marks of a carried person: their trade, a friend, a quarrel, and who makes place', () => {
  const place = start();
  for (const id of ['dzierzka', 'przeclaw', 'wojslaw', 'mikora', 'zegota']) place.people[id] = { room: null, points: 0 };
  const look = (id, room) => e.prospectOf(place, id, room, content);
  assert.deepEqual(look('gniewko', 'forge'), { mark: 2, own: true, friend: 'twardosz', quarrel: null, leaves: null });
  assert.equal(look('gniewko', 'herb-room').mark, 0);
  assert.equal(look('twardosz', 'herb-room'), null);
  // A full room: the one beside the master makes place and goes where the other came from.
  assert.equal(look('gniewko', 'kitchen').leaves, 'stronislawa');
  const swapped = e.moveTo(place, 'gniewko', 'kitchen', 0, content);
  assert.deepEqual([swapped.people.gniewko.room, swapped.people.stronislawa.room], ['kitchen', 'forge']);
  assert.deepEqual([swapped.people.gniewko.placed, swapped.people.stronislawa.placed, swapped.people.twardosz.placed], [true, true, undefined]);
  // Somebody without a room sends them out under the oak.
  assert.equal(e.moveTo(place, 'mikora', 'kitchen', 0, content).people.stronislawa.room, null);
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

test('one work at a time, dearer each time, and a cellar only after enough of them', () => {
  const place = start();
  const works = e.buildable(place, content);
  assert.ok(!works.some(({ room }) => e.roomOf(room, content).at === 'cellar'));
  const begun = e.beginWork(place, 'smiths-beds', 100, 0, content);
  assert.equal(e.beginWork(begun, 'kitchen', 100, 0, content), null);
  const done = e.placeAt(begun, { now: begun.site.until, day: 'd1' }, content);
  assert.equal(done.rooms['smiths-beds'].level, 1);
  assert.equal(done.site, null);
  assert.ok(e.workCost(done, 'kitchen', 100, content).resources.wood > e.workCost(place, 'kitchen', 100, content).resources.wood);
  assert.ok(e.buildable({ ...done, works: content.brotherhoodPlace.cellarAfter }, content).some(({ room }) => room === 'gallery'));
});

test('a new person comes once there is a bed for them, one a day', () => {
  const place = { ...start(), works: 20 };
  const next = e.placeAt(place, { now: DAY, day: 'd2' }, content);
  assert.equal(Object.keys(next.people).length, 7);
  assert.equal(Object.keys(e.placeAt(next, { now: DAY + HOUR, day: 'd2' }, content).people).length, 7);
});

test('one new talk, two people to sit with and one gift a day, and no gift takes a heart away', () => {
  let place = start();
  const options = { day: 'd1', seed: 's', fresh: Object.keys(place.people) };
  const today = e.talkers(place, options, content);
  assert.equal(today.length, 1);
  place = e.talkTo(place, today[0], options, content);
  assert.deepEqual(e.talkers(place, options, content), []);
  assert.equal(e.talkTo(place, today[0], options, content), null);
  for (const id of ['gniewko', 'wiesna']) {
    place = e.sitWith(place, id, options, content);
    assert.equal(e.sitWith(place, id, options, content), null);
  }
  assert.equal(e.sitWith(place, 'twardosz', options, content), null);
  const { points } = place.people.stronislawa;
  const given = e.giveTo(place, 'stronislawa', { kind: 'fish', key: 'eel' }, options, content);
  assert.equal(given.taste, 'disliked');
  assert.equal(given.place.people.stronislawa.points, points);
  assert.equal(given.place.people.stronislawa.known.eel, 'disliked');
  assert.equal(e.giveTo(given.place, 'gniewko', { kind: 'dish', key: 'pea-soup' }, options, content), null);
});

test('nobody has the dots on a day without a new line, and only those with one have them', () => {
  const place = start();
  assert.deepEqual(e.talkers(place, { day: 'd1', seed: 's', fresh: [] }, content), []);
  assert.deepEqual(e.talkers(place, { day: 'd1', seed: 's', fresh: ['wiesna'] }, content), ['wiesna']);
});

test('a loved gift on a birthday counts double', () => {
  const place = start();
  const gift = { kind: 'dish', key: 'pea-soup' };
  const plain = e.giveTo(place, 'gniewko', gift, { day: 'd1', today: '04-11' }, content).place.people.gniewko.points;
  const birthday = e.giveTo(place, 'gniewko', gift, { day: 'd1', today: '04-12' }, content).place.people.gniewko.points;
  assert.equal(birthday, 2 * plain);
});

test('a scene waits at its hearts, is chosen once, and every choice is worth the same', () => {
  const place = start();
  place.people.gniewko.points = e.pointsAt(3, content);
  assert.ok(e.sceneWaits(place, 'gniewko', content));
  const chosen = [0, 1, 2].map((choice) => e.chooseInScene(place, 'gniewko', choice, content));
  assert.equal(new Set(chosen.map((one) => one.people.gniewko.points)).size, 1);
  assert.deepEqual(chosen[1].people.gniewko.choices, [1]);
  assert.equal(e.sceneWaits(chosen[1], 'gniewko', content), false);
  assert.equal(e.chooseInScene(place, 'gniewko', 3, content), null);
  // One scene a day, whoever's it is.
  place.people.stronislawa.points = e.pointsAt(3, content);
  assert.equal(e.chooseInScene(e.chooseInScene(place, 'gniewko', 0, content), 'stronislawa', 0, content), null);
});

test('a master has a scene for each of the seven chapters of the tale, without a choice', () => {
  const masters = content.brotherhoodPlace.people.filter((person) => person.master);
  assert.equal(masters.length, 4);
  for (const { id, scenesAt } of masters) assert.equal(scenesAt.length, content.settlement.brotherhoodsModule.masters.find((one) => one.id === id).chapters.length);
  const place = start({ smiths: 1 });
  assert.equal(e.chooseInScene(place, 'twardosz', 1, content), null);
  assert.deepEqual(e.chooseInScene(place, 'twardosz', 0, content).people.twardosz.choices, [0]);
});

test('goods come of what the character knows, and the same seed gives the same goods', () => {
  for (const kind of Object.keys(content.brotherhoodPlace.worth)) for (const level of [1, 30, 120, 200]) {
    const goods = () => e.goodsOf({ kind, minutes: 60, level, seed: 'x' }, content);
    assert.deepEqual(goods(), goods());
    for (const { key, count } of goods()) { assert.ok(count > 0); if (kind !== 'gold') assert.ok(e.knownKeys(kind, level, content).includes(key)); if (kind === 'material') assert.ok(e.materialView(key, count, content).label); }
  }
});

test('a good over a room stays the same and only grows till it is gathered, whatever else happens there', () => {
  for (const kind of Object.keys(content.brotherhoodPlace.worth)) for (const seed of ['a', 'b', 'c', 'd', 'e']) {
    let last = null;
    for (let minutes = 5; minutes <= 120; minutes += 5) {
      const [good] = e.goodsOf({ kind, minutes, level: 120, seed }, content);
      if (last) assert.ok(good && good.key === last.key && good.count >= last.count, `${kind} ${seed} ${minutes}`);
      last = good ?? null;
    }
  }
  const place = fed(start());
  const moved = e.sendTo(place, 'gniewko', 'herb-room', 10 * HOUR, content);
  assert.deepEqual([moved.rooms.forge.round, moved.rooms.forge.gathered], [0, 0]);
  assert.equal(e.gatherRoom(moved, 'forge', { now: 11 * HOUR, level: 100, seed: 's' }, content).place.rooms.forge.round, 1);
});

test('the pace over two years (tools/brotherhood-place-sim.mjs): the oak in over two, never long without a privilege, the goods at most a tenth of a day', () => {
  const { marks, log } = play(PLAYERS['raz dziennie'], 120, 860);
  const at = (count) => marks.findIndex((place) => e.oakOf(place, content).privileges >= count) + 1;
  assert.equal(at(1), 1);
  assert.ok(at(6) > 60 && at(6) < 120, `6: ${at(6)}`);
  assert.ok(at(15) > 330 && at(15) < 420, `15: ${at(15)}`);
  assert.ok(at(30) > 730 && at(30) < 860, `30: ${at(30)}`);
  for (let count = 1; count < 30; count += 1) assert.ok(at(count + 1) - at(count) <= 62, `${count}: ${at(count + 1) - at(count)}`);
  const worth = log.slice(-7).reduce((sum, { got }) => sum + Object.values(got).reduce((all, one) => all + one.worth, 0), 0) / 7;
  assert.ok(worth < 4561, `${worth}`);
  assert.ok(mostWorth(120).worth < 4561, `${mostWorth(120).worth}`);
  const often = play(PLAYERS['trzy razy dziennie'], 120, 90).marks.at(-1);
  assert.ok(Math.abs(e.oakOf(often, content).privileges - e.oakOf(marks[89], content).privileges) <= 1);
});
