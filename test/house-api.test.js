// The Chata through the API (src/server/house.js; DECISIONS.md, „Chata: poziom
// domu i siedem izb”), where HOUSE is on: the house raised in the camp's queue
// and the rooms that come with it; a room paid for once however often it is
// tapped, called off and finished; the looks; the guests who stay the same all
// day and are answered once, and the acorn of an exchange; the day's Punkty
// Czasu; the attic, once a week; what the Wystrój gives, each gift once; the
// trophies that come with the module and raise it; the Ranking counted by the
// minute; and the toll of the
// Najazdy, the same number in every place, with a cellar and without. And
// nothing of it where HOUSE is off. What others see and leave is in
// house-visits-api.test.js. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { goodStock, questPeriod, upgradeCost } from '../src/engine/index.js';
import { atticFind } from '../src/engine/house-attic.js';
import { lookDecor, roomCost, topLevel } from '../src/engine/house.js';
import { invasionPower } from '../src/engine/invasions.js';
import { contentIn } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { answerGuest, buildRoom, buyLook, cancelBuild, chooseLook, getHouse, hangTrophies, searchAttic, takeGift, takePoints } from '../src/server/house.js';
import { skipWithTimePoints } from '../src/server/time.js';
import { content, newCharacter } from './helpers/content.js';
import { DAY, FLAGS, HOUR, NOON, RICH, code, dayOf, discoveries, hadAll, setting } from './helpers/house.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const rules = content.house;
const LEVEL = content.unlocksById.house.level;
const TOP = topLevel(content);
const trophies = content.trophies.map((trophy) => trophy.monster);
// The strength of a side a little stronger than one of these players alone,
// so that by it no Kara Najeźdźcy takes anything off.
const stronger = () => Math.round(invasionPower({ character: newCharacter('warrior', { level: 120, classLevel: 120 }), equipped: [], name: '' }, content) / 0.8);
const less = (from, cost) => Object.fromEntries(Object.entries(from).map(([id, amount]) => [id, amount - (cost[id] ?? 0)]));
const room = (house, id) => house.rooms.find((one) => one.id === id);
// A text of the page with plain spaces in place of those that never break.
const plain = (text) => text?.replaceAll('\u00a0', ' ') ?? null;

describe('the Chata, where HOUSE is on', () => {
  const server = useServer({ ...FLAGS, HOUSE: 'on', CAMP_BOARD: 'on', TEST_CLOCK: 'on' });
  const { call, db } = server;
  const { run, first, raise, player, stand, held } = setting(server);
  let ala;

  const look = async (who, now = NOON) => {
    const { status, data } = await call('GET', '/api/house', { cookie: who.cookie, now });
    assert.equal(status, 200, JSON.stringify(data));
    return data.house;
  };
  const send = (who, path, body, now = NOON) => call('POST', `/api/house/${path}`, { cookie: who.cookie, body, now });
  const skip = (who, body = {}, now = NOON) => call('POST', '/api/time/skip', { cookie: who.cookie, body: { target: 'room', ...body }, now });
  const pointsOf = async (who) => (await first('SELECT time_points AS points FROM characters WHERE id = ?', who.id)).points;
  const character = async (who, now = NOON) => (await call('GET', '/api/character', { cookie: who.cookie, now })).data;
  const inCamp = (who, path, body, now = NOON) => call('POST', `/api/camp/${path}`, { cookie: who.cookie, body, now });
  const cron = (now) => server.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(now) });

  beforeEach(async () => {
    ala = await player('Ala');
  });

  test('from its level on, raised in the camp as its buildings are, in the same queue', async () => {
    const young = await player('Mloda', { level: LEVEL - 1 });
    const locked = await call('GET', '/api/house', { cookie: young.cookie, now: NOON });
    assert.deepEqual([locked.status, locked.data.error.code, locked.data.error.message.includes(String(LEVEL))], [403, 'locked', true]);
    assert.deepEqual(await code(inCamp(young, 'build', { buildingId: 'house' })), [400, 'invalid_building']);
    assert.equal((await character(young)).character.camp.house, null);
    assert.deepEqual(await code(call('GET', '/api/house', { now: NOON })), [401, 'unauthorized']);

    // Before it stands there is nothing in it, and what it would bring in words.
    const { camp } = (await character(ala)).character;
    const { building } = rules;
    assert.deepEqual([camp.house.id, camp.house.name, camp.house.level, camp.house.maxLevel, camp.house.effect, camp.house.queued], ['house', 'Chata', 0, TOP, null, []]);
    assert.deepEqual([camp.house.next.level, camp.house.next.effect, camp.house.next.cost], [1, building.adds[0], upgradeCost(building, 1)]);
    assert.ok(!camp.buildings.some((one) => one.id === 'house'));
    const empty = await look(ala);
    assert.deepEqual([empty.level, empty.decor, empty.rooms, empty.slots, empty.guests, empty.points, empty.attic], [0, 0, [], [], [], { count: 0, at: null }, null]);
    for (const [path, body] of [['build', { room: 'main' }], ['look', { slot: 'main-stove', look: 'stone' }], ['points', {}], ['attic', {}], ['wall', { trophies: [] }]]) assert.deepEqual(await code(send(ala, path, body)), [404, 'no_house'], path);
    assert.equal(await first('SELECT 1 FROM houses'), null);

    // Its first level, and the next one waiting in the camp's queue after it.
    const begun = await inCamp(ala, 'build', { buildingId: 'house' });
    assert.equal(begun.status, 201, JSON.stringify(begun.data));
    assert.deepEqual([begun.data.character.camp.construction.buildingId, begun.data.character.camp.construction.name], ['house', 'Chata']);
    const second = await inCamp(ala, 'build', { buildingId: 'house' });
    assert.equal(second.status, 201, JSON.stringify(second.data));
    assert.deepEqual(second.data.character.camp.house.queued, [2]);
    assert.equal(second.data.character.camp.house.next.level, 3);
    assert.deepEqual(await held(ala), less(less(RICH, upgradeCost(building, 1)), upgradeCost(building, 2)));
    const { endsAt } = begun.data.character.camp.construction;
    assert.deepEqual([(await look(ala, endsAt - 1)).level, (await look(ala, endsAt)).level], [0, 1]);
    const { endsAt: then } = (await character(ala, endsAt)).character.camp.construction;
    assert.deepEqual([(await look(ala, then - 1)).rooms.length, (await look(ala, then)).rooms.map((one) => one.id)], [2, ['main', 'garden', 'cellar']]);
    // Called off, it gives back what it cost and stays as it was.
    const third = await inCamp(ala, 'build', { buildingId: 'house' }, then);
    assert.equal(third.status, 201);
    const off = await inCamp(ala, 'cancel', { buildingId: 'house', level: 3 }, then + 1000);
    assert.deepEqual([off.status, off.data.refund, off.data.character.camp.house.level], [200, upgradeCost(building, 3), 2]);
    // Not in the first half an hour of the release that brings it, when the
    // version before may still answer: the migration says since when.
    const bolek = await player('Bolek');
    await run("INSERT INTO server_settings (key, value) VALUES ('houses', ?)", String(NOON));
    const early = await inCamp(bolek, 'build', { buildingId: 'house' }, NOON + 10.5 * 60_000);
    assert.deepEqual([early.status, early.data.error.code, early.data.error.message], [409, 'soon', 'Budowę Chaty zaczniesz za 20 min.']);
    assert.equal((await inCamp(bolek, 'build', { buildingId: 'house' }, NOON + HOUR / 2)).status, 201);
    await run("DELETE FROM server_settings WHERE key = 'houses'");
    const mark = readFileSync(new URL('../migrations/0350_houses.sql', import.meta.url), 'utf8').match(/^INSERT INTO server_settings.*$/m)[0];
    await run(mark);
    assert.ok(Math.abs((await first("SELECT value FROM server_settings WHERE key = 'houses'")).value - Date.now()) < 60_000);
    // The page is told there are houses, and from which level.
    const game = (await call('GET', '/api/content', { now: NOON })).data;
    assert.equal(game.house, true);
    assert.deepEqual(game.unlocks.find((unlock) => unlock.id === 'house'), { id: 'house', name: 'Chata', level: LEVEL });
  });

  test('every room comes with its level of the house, at its own first one, and nothing is said of those to come', async () => {
    for (let level = 1; level <= TOP; level += 1) {
      await raise(ala, level);
      const house = await look(ala);
      const own = rules.rooms.filter((one) => one.from <= level);
      assert.deepEqual(house.rooms.map((one) => [one.id, one.name, one.level]), own.map((one) => [one.id, one.name, one.cost ? 1 : null]));
      assert.ok(!rules.rooms.some((one) => one.from > level && JSON.stringify(house).includes(one.name)));
      assert.equal(house.level, level);
      // The garden has only its looks; the others a next level, within the house's.
      const main = room(house, 'main');
      assert.deepEqual([main.next.level, main.next.cost, main.next.minutes, main.next.house], [2, roomCost('main', 2, content), rules.minutes[0], level < 2 ? 2 : null]);
      assert.equal(room(house, 'garden').next, null);
      assert.deepEqual([...new Set(house.slots.map((slot) => slot.room))], [null, 'main', 'garden']);
    }
    const house = await look(ala);
    assert.deepEqual(house.rooms.filter((one) => one.effect).map((one) => [one.id, plain(one.effect), plain(one.next.effect)]), [
      ['cellar', 'o 2% mniej', 'o 4% mniej'],
      ['hunter', '+1 Wystroju za każde trofeum', '+1,5 Wystroju za każde trofeum'],
      // Two a day only from the third level.
      ['guest', 'gości dziennie: 1', null],
      ['common', 'odwiedzin dziennie: 1', 'odwiedzin dziennie: 2'],
      ['attic', 'znalezisko warte 1 h wyprawy', 'znalezisko warte 2 h wyprawy'],
    ]);
  });

  test('a room is paid for once however fast it is tapped, beside the camp’s own builds', async () => {
    await stand(ala, 2);
    const cost = roomCost('main', 2, content);
    const taps = await Promise.all([1, 2, 3].map(() => send(ala, 'build', { room: 'main' })));
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409, 409]);
    assert.deepEqual(await held(ala), less(RICH, cost));
    const { house } = taps.find((one) => one.status === 200).data;
    assert.deepEqual(house.build, { room: 'main', level: 2, startedAt: NOON, endsAt: NOON + rules.minutes[0] * 60_000, cost });
    assert.deepEqual(house.queue, []);
    // Its next level is above the house's own.
    assert.deepEqual(await code(send(ala, 'build', { room: 'main' })), [409, 'house_level']);
    for (const wrong of ['kitchen', 'garden', 7, undefined]) assert.deepEqual(await code(send(ala, 'build', { room: wrong })), [400, 'invalid_room']);
    // The camp's queue is its own, the house itself in it too.
    const camp = await inCamp(ala, 'build', { buildingId: 'house' });
    assert.equal(camp.status, 201, JSON.stringify(camp.data));
    assert.equal((await look(ala)).build.room, 'main');
  });

  // A moderator through the author, 30.12.2026: the rooms wait in a queue; the author:
  // „Potrzebna kolejka równa dostępnej budowy (czyli jak ktoś sobie zwiekszy za punkty
  // systemu to w chacie tez sie zwieksza z 3 do 5)”.
  test('rooms wait in a queue as long as the camp’s, paid at once: three, and five with the Dłuższa kolejka budowy', async () => {
    await stand(ala, TOP);
    const build = (room, now = NOON) => send(ala, 'build', { room }, now);
    for (const id of ['main', 'main', 'cellar']) assert.equal((await build(id)).status, 200, id);
    const full = await build('hunter');
    assert.deepEqual([full.status, full.data.error.code, full.data.error.message], [409, 'queue_full', rules.texts.errors.queue_full]);
    const costs = [roomCost('main', 2, content), roomCost('main', 3, content), roomCost('cellar', 2, content)];
    assert.deepEqual(await held(ala), costs.reduce(less, RICH));
    const [first, second] = rules.minutes.map((minutes) => minutes * 60_000);
    const house = await look(ala);
    assert.deepEqual([house.build, ...house.queue].map((one) => [one.room, one.level, one.startedAt, one.endsAt]), [
      ['main', 2, NOON, NOON + first],
      ['main', 3, NOON + first, NOON + first + second],
      ['cellar', 2, NOON + first + second, NOON + 2 * first + second],
    ]);
    // What a room says is next is the level after those that wait.
    assert.deepEqual([room(house, 'main').level, room(house, 'main').next.level, room(house, 'cellar').next.level], [1, 4, 3]);
    // One that waits is called off with its cost, and the rest come sooner.
    const off = await send(ala, 'cancel', { room: 'main', level: 3 });
    assert.deepEqual([off.status, off.data.refund, off.data.house.queue.map((one) => [one.room, one.startedAt])], [200, roomCost('main', 3, content), [['cellar', NOON + first]]]);
    assert.deepEqual(await held(ala), [costs[0], costs[2]].reduce(less, RICH));
    assert.deepEqual(await code(send(ala, 'cancel', { room: 'main', level: 3 })), [409, 'not_queued']);
    // Both finished while nobody looked; the Wystrój counted for each.
    const done = await look(ala, NOON + 2 * first);
    assert.deepEqual([room(done, 'main').level, room(done, 'cellar').level, done.build, done.queue, done.decor - house.decor], [2, 2, null, [], 2 * rules.decor.level]);
    // With the camp's longer queue the Chata's is longer too.
    await run('INSERT INTO queue_space (character_id, bought_at) VALUES (?, ?)', ala.id, NOON);
    const later = NOON + 2 * first;
    for (const id of ['main', 'main', 'cellar', 'cellar', 'hunter']) assert.equal((await build(id, later)).status, 200, id);
    assert.deepEqual(await code(build('guest', later)), [409, 'queue_full']);
    assert.equal((await look(ala, later)).queue.length, 4);
  });

  test('two requests at the same moment: one that read the house before the other changed it pays nothing', async () => {
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const base = await db();
    const race = async (handler, path, body, now = NOON) => {
      const DB = meanwhile(base, /UPDATE houses|INSERT INTO houses/, async () => {
        const other = await send(ala, path, body, now);
        assert.equal(other.status, 200, JSON.stringify(other.data));
      });
      await assert.rejects(handler({ env: { DB }, request: posted(`/api/house/${path}`, ala.cookie, body), now }), { status: 409 }, path);
      assert.equal(DB.done, true);
    };
    await stand(ala, TOP);
    await race(buildRoom, 'build', { room: 'main' });
    assert.deepEqual(await held(ala), less(RICH, roomCost('main', 2, content)));
    await race(cancelBuild, 'cancel', {});
    assert.deepEqual(await held(ala), RICH);
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(trophies.slice(0, 2)), ala.id);
    const points = async () => (await first('SELECT time_points AS points FROM characters WHERE id = ?', ala.id)).points;
    await character(ala);
    const had = await points();
    const { count } = (await look(ala)).points;
    await race(takePoints, 'points', {});
    assert.equal(await points(), had + count);
    await race(takeGift, 'gift', { gift: 'time' });
    assert.equal(await points(), had + count + 120);
    await race(searchAttic, 'attic', {});
    const before = await held(ala);
    await race(buyLook, 'look/buy', { slot: 'main-stove', look: 'flowers' });
    const { cost } = rules.slots.find((slot) => slot.id === 'main-stove').looks.find((one) => one.id === 'flowers');
    assert.deepEqual(await held(ala), less(before, cost));
    await race(chooseLook, 'look', { slot: 'main-stove', look: 'stone' });
    await race(hangTrophies, 'wall', { trophies: trophies.slice(0, 2) });
    const [guest] = (await look(ala)).guests;
    await race(answerGuest, 'guest', { key: guest.key, accept: false });
    // The build called off meanwhile takes no Punkty Czasu.
    await send(ala, 'build', { room: 'cellar' });
    const left = await points();
    const DB = meanwhile(base, /UPDATE houses/, async () => assert.equal((await send(ala, 'cancel', {})).status, 200));
    await assert.rejects(skipWithTimePoints({ env: { DB }, request: posted('/api/time/skip', ala.cookie, { target: 'room' }), now: NOON }), { status: 409 });
    assert.deepEqual([DB.done, await points(), (await look(ala)).build], [true, left, null]);
  });

  test('a room called off gives everything back; one finished stands, and no room outgrows the house', async () => {
    await stand(ala, 2);
    assert.deepEqual(await code(send(ala, 'cancel', {})), [409, 'not_building']);
    await send(ala, 'build', { room: 'cellar' });
    const off = await send(ala, 'cancel', {}, NOON + 1000);
    assert.equal(off.status, 200, JSON.stringify(off.data));
    assert.deepEqual([off.data.refund, off.data.house.build], [roomCost('cellar', 2, content), null]);
    assert.deepEqual(await held(ala), RICH);

    const { endsAt } = (await send(ala, 'build', { room: 'cellar' }, NOON + 2000)).data.house.build;
    const before = await look(ala, endsAt - 1);
    // The house's two levels and one of each of its two rooms with levels.
    assert.deepEqual([room(before, 'cellar').level, before.build.room, before.decor], [1, 'cellar', 4 * rules.decor.level]);
    const built = await look(ala, endsAt);
    assert.deepEqual([room(built, 'cellar').level, built.build, built.decor, plain(room(built, 'cellar').effect)], [2, null, 5 * rules.decor.level, 'o 4% mniej']);
    const refusal = await send(ala, 'build', { room: 'cellar' }, endsAt);
    assert.deepEqual([refusal.status, refusal.data.error.code, refusal.data.error.message], [409, 'house_level', rules.texts.errors.house_level.replace('{level}', '3')]);
    assert.equal(room(built, 'cellar').next.house, 3);
    const attic = await send(ala, 'attic', {});
    assert.deepEqual([attic.status, attic.data.error.message], [409, rules.texts.errors.no_room.replace('{level}', '5')]);
    await stand(ala, TOP, { main: TOP });
    assert.deepEqual(await code(send(ala, 'build', { room: 'main' })), [409, 'max_level']);
    assert.equal(room(await look(ala), 'main').next, null);
  });

  // The author, 28.12.2026: „Rozbudowa izb w Chacie nie pozwala przewijać punktami czasu”.
  test('Punkty Czasu shorten a room\u2019s build as one of the camp\u2019s: a part of it, then all, once however fast it is tapped', async () => {
    await stand(ala, 3);
    await character(ala);
    await run('UPDATE characters SET time_points = 5000 WHERE id = ?', ala.id);
    assert.deepEqual(await code(skip(ala)), [409, 'not_building']);
    const whole = rules.minutes[0];
    const { build } = (await send(ala, 'build', { room: 'main' })).data.house;
    for (const wrong of [0, -1, 1.5, '3']) assert.deepEqual(await code(skip(ala, { minutes: wrong })), [400, 'invalid_minutes']);
    const part = await skip(ala, { minutes: 5 });
    assert.equal(part.status, 200, JSON.stringify(part.data));
    assert.deepEqual([part.data.spent, part.data.character.timePoints, part.data.house.build.endsAt], [5, 4995, build.endsAt - 5 * 60_000]);
    assert.deepEqual((await look(ala)).build, part.data.house.build);
    // The camp's own build is another wait, and its points another's.
    assert.equal((await inCamp(ala, 'build', { buildingId: 'house' })).status, 201);
    const taps = await Promise.all([1, 2, 3].map(() => skip(ala)));
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409, 409]);
    const { data } = taps.find((one) => one.status === 200);
    assert.deepEqual([data.spent, data.house.build, room(data.house, 'main').level, await pointsOf(ala)], [whole - 5, null, 2, 5000 - whole]);
    assert.ok(data.character.camp.construction);
    assert.deepEqual([(await look(ala)).build, room(await look(ala), 'main').level], [null, 2]);
    // With fewer than the minutes left it ends so much sooner; with none nothing.
    await run('UPDATE characters SET time_points = 7 WHERE id = ?', ala.id);
    const next = (await send(ala, 'build', { room: 'cellar' })).data.house.build;
    const few = await skip(ala);
    assert.deepEqual([few.data.spent, few.data.house.build.endsAt, await pointsOf(ala)], [7, next.endsAt - 7 * 60_000, 0]);
    assert.deepEqual(await code(skip(ala)), [409, 'no_time_points']);
  });

  test('without enough nothing happens; what the character lacks comes from the Skrzynia Konta', async () => {
    await stand(ala, 2);
    const cost = roomCost('main', 2, content);
    const short = { ...cost, stone: cost.stone - 100 };
    await run('UPDATE characters SET resources = ? WHERE id = ?', JSON.stringify(short), ala.id);
    assert.deepEqual(await code(send(ala, 'build', { room: 'main' })), [409, 'not_enough']);
    assert.deepEqual(await held(ala), short);
    await run("INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, 'resource', 'stone', 250, 0)", ala.user, ala.id);
    const built = await send(ala, 'build', { room: 'main' });
    assert.equal(built.status, 200, JSON.stringify(built.data));
    assert.deepEqual(built.data.fromChest, { resource: { stone: 100 } });
    assert.deepEqual(await held(ala), { wood: 0, stone: 0, 'iron-ore': 0 });
    assert.equal((await first('SELECT count FROM chest_goods')).count, 150);
  });

  test('a look is bought once, put on, and then changed for nothing', async () => {
    await stand(ala, 1);
    const stove = rules.slots.find((slot) => slot.id === 'main-stove');
    const [first_, , flowers, berries] = stove.looks;
    const start = await look(ala);
    const of = (house) => house.slots.find((slot) => slot.id === stove.id);
    assert.deepEqual(start.slots.slice(0, 5).map((slot) => [slot.id, slot.room, slot.name]), [['house', null, 'Wygląd domu'], ['main-stove', 'main', 'Piec'], ['main-walls', 'main', 'Ściany'], ['main-window', 'main', 'Okno'], ['main-table', 'main', 'Stół']]);
    assert.deepEqual(of(start).looks.map((one) => [one.id, one.cost, one.decor, one.owned, one.worn]), stove.looks.map((one, index) => [one.id, one.cost ?? null, lookDecor(one, content), index === 0, index === 0]));
    assert.deepEqual(start.looks, Object.fromEntries(rules.slots.map((slot) => [slot.id, slot.looks[0].id])));
    const choose = (id) => send(ala, 'look', { slot: stove.id, look: id });
    assert.deepEqual(await code(choose(flowers.id)), [409, 'not_owned']);
    const buy = (id, slot = stove.id) => send(ala, 'look/buy', { slot, look: id });
    const taps = await Promise.all([buy(flowers.id), buy(flowers.id)]);
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
    assert.deepEqual(await held(ala), less(RICH, flowers.cost));
    const { house } = taps.find((one) => one.status === 200).data;
    assert.deepEqual([house.looks['main-stove'], house.decor], [flowers.id, 2 * rules.decor.level + lookDecor(flowers, content)]);
    assert.deepEqual(await code(buy(flowers.id)), [409, 'owned']);
    for (const id of [first_.id, flowers.id, first_.id]) {
      const changed = await choose(id);
      assert.deepEqual([changed.status, changed.data.house.looks['main-stove'], changed.data.house.decor], [200, id, house.decor]);
    }
    assert.deepEqual(await held(ala), less(RICH, flowers.cost));
    // Of the whole house, and of the garden.
    assert.equal((await buy('red', 'house')).data.house.looks.house, 'red');
    assert.equal((await buy('wattle', 'garden-fence')).data.house.looks['garden-fence'], 'wattle');
    assert.deepEqual(await code(buy('gold')), [400, 'invalid_look']);
    await run(`UPDATE characters SET resources = '{"wood": 5}' WHERE id = ?`, ala.id);
    assert.deepEqual(await code(buy(berries.id)), [409, 'not_enough_look']);
  });

  // The author, 28.12.2026 (3759, 3760): the window of the Wystrój, its Punkty
  // Czasu and its gifts.
  test('the Wystrój says what it gives: so many Punkty Czasu a day, and at its steps better guests and the gifts', async () => {
    await stand(ala, 3, {}, { decor: 860 });
    const { decor, gives, points } = await look(ala);
    assert.deepEqual([decor, gives.daily, points.count], [860, { house: 6, decor: 8, each: 100 }, 14]);
    assert.deepEqual(gives.steps.map(({ at, guests, gift }) => [at, guests ? guests.map((guest) => guest.name).join(', ') : (gift.name ?? gift.count), gift ? (gift.taken ? 'taken' : gift.waits ? 'waits' : 'to come') : null]), [
      [100, 'Łowczyni, Karczmarka z traktu', null],
      [200, 120, 'waits'],
      [250, 'Wędrowny aptekarz', null],
      [350, 'Malowany piec, którego nie da się kupić', 'waits'],
      [500, 'Budowniczy mostów', null],
      [700, 'Rzeźbiona Chata, której nie da się kupić', 'waits'],
      [850, 'Legendarny przedmiot dla Twojej klasy', 'waits'],
      [1000, 'Poseł księcia', null],
      [1500, 'Ramka portretu „Rzeźbiona belka”', 'to come'],
      [2000, 'Tytuł „Gospodyni”', 'to come'],
    ]);
    // Those a gift gives are among the looks, never sold, and say from when.
    const given = (await look(ala)).slots.flatMap((slot) => slot.looks.filter((one) => one.gift).map((one) => [slot.id, one.id, one.gift, one.cost, one.decor, one.owned]));
    assert.deepEqual(given, [['house', 'carved', 700, null, 0, false], ['main-stove', 'painted', 350, null, 0, false]]);
    const bought = await send(ala, 'look/buy', { slot: 'house', look: 'carved' });
    assert.deepEqual([bought.status, bought.data.error], [409, { code: 'gift_look', message: 'Tego wyglądu nie da się kupić. Dostaniesz go, gdy Wystrój Chaty dojdzie do 700.' }]);
  });

  test('a gift reached waits however long, is taken once however fast it is tapped, and what it was is the character’s', async () => {
    await stand(ala, 3, {}, { decor: 2_000 });
    // A house of before the gifts, which kept nothing of them.
    await run(`UPDATE houses SET state = '{"rooms": {"main": 2}}' WHERE character_id = ?`, ala.id);
    const row = () => first('SELECT time_points, cosmetics, achievements FROM characters WHERE id = ?', ala.id);
    assert.equal((await character(ala)).houseNews.gifts, 0);
    const before = await row();
    const take = async (gift) => {
      const taps = await Promise.all([1, 2].map(() => send(ala, 'gift', { gift })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409], gift);
      const { data } = taps.find((one) => one.status === 200);
      const step = data.house.gives.steps.find((one) => one.gift?.id === gift);
      assert.deepEqual([data.gift.id, step.gift.taken, step.gift.waits, data.house.decor], [gift, true, false, 2_000]);
      assert.deepEqual(await code(send(ala, 'gift', { gift })), [409, 'gift_taken']);
      return data;
    };
    await take('time');
    assert.equal((await row()).time_points, before.time_points + 120);
    // A look is put on when the player wants it.
    const { house } = await take('stove');
    assert.equal(house.looks['main-stove'], 'stone');
    assert.equal((await send(ala, 'look', { slot: 'main-stove', look: 'painted' })).data.house.looks['main-stove'], 'painted');
    await take('house');
    assert.equal((await send(ala, 'look', { slot: 'house', look: 'carved' })).data.houseNews.look, 'carved');
    // The item waits while the bag is full, and is of the character's class and level.
    const items = () => server.db().then((base) => base.prepare('SELECT data FROM items WHERE character_id = ? AND slot IS NULL').bind(ala.id).all());
    const amulet = JSON.stringify({ base: 'amulet', slot: 'amulet', level: 1, rarity: 'common', affixes: [] });
    await run('INSERT INTO items (character_id, slot, data, created_at) SELECT ?1, NULL, ?2, 1 FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400) SELECT i FROM n)', ala.id, amulet);
    assert.deepEqual(await code(send(ala, 'gift', { gift: 'item' })), [409, 'gift_bag_full']);
    await run('DELETE FROM items WHERE character_id = ? AND data = ?', ala.id, amulet);
    const had = (await items()).results.length;
    const { gift } = await take('item');
    const bag = (await items()).results.map((one) => JSON.parse(one.data));
    const [item] = bag.filter((one) => one.rarity === 'legendary');
    assert.deepEqual([bag.length, item.level <= 120, typeof gift.item], [had + 1, true, 'string']);
    // The frame and the title are worn as any other.
    await take('frame');
    assert.deepEqual(JSON.parse((await row()).cosmetics).owned, ['frame-carved-beam']);
    assert.equal((await call('POST', '/api/cosmetics/wear', { cookie: ala.cookie, body: { kind: 'frame', id: 'frame-carved-beam' }, now: NOON })).status, 200);
    const last = await take('title');
    assert.equal(last.houseNews.gifts, null);
    assert.equal((await character(ala)).houseNews.gifts, null);
    assert.deepEqual(JSON.parse((await row()).achievements).householder, NOON);
    assert.equal((await call('POST', '/api/achievements/title', { cookie: ala.cookie, body: { id: 'householder' }, now: NOON })).status, 200);
    // One the Sklep Systemu does not sell.
    assert.deepEqual(await code(call('POST', '/api/cosmetics/buy', { cookie: ala.cookie, body: { id: 'frame-carved-beam' }, now: NOON })), [409, 'owned']);
  });

  test('a gift not reached is refused, and so is one there is not; the title of the last is one with that of the Osiągnięcia', async () => {
    await stand(ala, 3, {}, { decor: 1_990 });
    const early = await send(ala, 'gift', { gift: 'title' });
    assert.deepEqual([early.status, early.data.error], [409, { code: 'gift_early', message: 'Ten prezent odbierzesz, gdy Wystrój Chaty dojdzie do 2000.' }]);
    for (const gift of ['gold', null, 7]) assert.deepEqual(await code(send(ala, 'gift', { gift })), [400, 'invalid_gift']);
    const householder = async () => (await call('GET', '/api/achievements', { cookie: ala.cookie, now: NOON })).data.achievements.groups.flatMap((group) => group.list).find((one) => one.id === 'householder');
    assert.deepEqual([(await householder()).count, (await householder()).title], [1_990, 'Gospodyni']);
    await run('UPDATE houses SET decor = 2000 WHERE character_id = ?', ala.id);
    // Claimed there first: nothing waits for it in the Chata any more.
    assert.equal((await call('POST', '/api/achievements/claim', { cookie: ala.cookie, body: { id: 'householder' }, now: NOON })).status, 200);
    const step = (await look(ala)).gives.steps.at(-1);
    assert.deepEqual([step.gift.taken, step.gift.waits], [true, false]);
    assert.deepEqual(await code(send(ala, 'gift', { gift: 'title' })), [409, 'gift_taken']);
    // And one taken in the Chata is claimed there.
    const bolek = await player('Bolek');
    await stand(bolek, 1, {}, { decor: 2_000 });
    assert.equal((await send(bolek, 'gift', { gift: 'title' })).status, 200);
    assert.deepEqual(await code(call('POST', '/api/achievements/claim', { cookie: bolek.cookie, body: { id: 'householder' }, now: NOON })), [409, 'claimed']);
  });

  // The guest's good and what it leaves, as the character holds them.
  const COLUMNS = { resource: 'resources', herb: 'herbs', material: 'materials', potion: 'potions', dish: 'pantry', fish: 'pantry', crop: 'pantry' };
  const STOCKS = ['herbs', 'materials', 'potions', 'pantry', 'resources'];
  const stocksOf = async (who) => Object.fromEntries(await Promise.all(STOCKS.map(async (column) => [column, await held(who, column)])));
  const give = (who, { kind, key }, count) => run(`UPDATE characters SET ${COLUMNS[kind]} = json_set(${COLUMNS[kind]}, ?, ?) WHERE id = ?`, `$."${key}"`, count, who.id);

  test('the guest is the same all day whatever changes, is answered once, and another comes tomorrow', async () => {
    await stand(ala, 1);
    const { guests } = await look(ala);
    const [guest] = guests;
    assert.deepEqual([guests.length, guest.key], [1, `${dayOf(NOON)}/1`]);
    const who = rules.guests.find((one) => one.id === guest.id);
    assert.equal(guest.name, who.name);
    assert.ok(who.asks.some((ask) => ask.says === guest.says && ask.kind === guest.asks.kind));
    // Higher now, in a house grown meanwhile: still the same.
    await run('UPDATE characters SET level = 200, class_level = 200 WHERE id = ?', ala.id);
    const kept = JSON.parse((await first('SELECT state FROM houses')).state);
    await stand(ala, 3, { main: 3 }, { guests: kept.guests, decor: 1200 });
    assert.deepEqual((await look(ala, NOON + 3 * HOUR)).guests.map(({ key, asks, leaves }) => [key, asks, leaves]), [[guest.key, guest.asks, guest.leaves]]);

    const answer = (accept, key = guest.key, now = NOON) => send(ala, 'guest', { key, accept }, now);
    assert.deepEqual(await code(answer('tak')), [400, 'invalid_answer']);
    // Of the day before, from a page left open.
    assert.deepEqual(await code(answer(true, `${dayOf(NOON - DAY)}/1`)), [409, 'no_guest']);
    // More than it has: nothing goes, and the guest waits.
    await give(ala, guest.asks, guest.asks.count - 1);
    assert.deepEqual(await code(answer(true)), [409, 'not_enough_guest']);
    assert.equal((await look(ala)).guests[0].asks.have, guest.asks.count - 1);
    await give(ala, guest.asks, guest.asks.count + 7);
    const before = await stocksOf(ala);
    const taps = await Promise.all([answer(true), answer(true), answer(false)]);
    assert.equal(taps.filter((one) => one.status === 200).length, 1, JSON.stringify(taps.map((one) => one.data.error)));
    const given = taps[2].status === 200 ? 0 : 1;
    const after = await stocksOf(ala);
    assert.equal(goodStock(guest.asks, after, content), goodStock(guest.asks, before, content) - given * guest.asks.count);
    assert.equal(goodStock(guest.leaves, after, content), goodStock(guest.leaves, before, content) + given * guest.leaves.count);
    // Gone until the next Polish midnight, and then another is at the door.
    const midnight = questPeriod('daily', NOON, content).endsAt;
    assert.deepEqual((await look(ala, midnight - 1)).guests, []);
    assert.deepEqual(await code(answer(true)), [409, 'no_guest']);
    const [next] = (await look(ala, midnight)).guests;
    assert.equal(next.key, `${dayOf(NOON + DAY)}/1`);
    // Refused: nothing changes hands.
    const still = await stocksOf(ala);
    const refusal = await answer(false, next.key, midnight);
    assert.deepEqual([refusal.status, refusal.data.house.guests, refusal.data.left], [200, [], undefined]);
    assert.deepEqual(await stocksOf(ala), still);
  });

  // A player, 29.12.2026, through the author: „Czy podarunki dla gości w chacie mogłyby
  // również czerpać ze skrzyni konta?”.
  test('what the character lacks for the guest comes from the Skrzynia Konta', async () => {
    await run('UPDATE characters SET discovered = ? WHERE id = ?', JSON.stringify(hadAll()), ala.id);
    const inChest = async () => (await first('SELECT SUM(count) AS count FROM chest_goods WHERE user_id = ?', ala.user)).count ?? 0;
    const seen = new Set();
    for (let day = 0; day < 8; day += 1) {
      const now = NOON + day * DAY;
      await stand(ala, TOP, { main: 5 }, { decor: 1200 });
      const [guest] = (await look(ala, now)).guests;
      const kind = COLUMNS[guest.asks.kind] === 'pantry' ? 'pantry' : guest.asks.kind;
      const own = Math.min(2, guest.asks.count - 1);
      const lacking = guest.asks.count - own;
      await give(ala, guest.asks, own);
      await run('DELETE FROM chest_goods WHERE user_id = ?', ala.user);
      await run('INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, ?, ?, ?, 0)', ala.user, ala.id, kind, guest.asks.key, lacking - 1);
      // One piece too few with both: nothing goes from either.
      assert.deepEqual(await code(send(ala, 'guest', { key: guest.key, accept: true }, now)), [409, 'not_enough_guest']);
      assert.equal(await inChest(), lacking - 1);
      await run('DELETE FROM chest_goods WHERE user_id = ?', ala.user);
      await run('INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, ?, ?, ?, 0)', ala.user, ala.id, kind, guest.asks.key, lacking + 5);
      const { status, data } = await send(ala, 'guest', { key: guest.key, accept: true }, now);
      assert.equal(status, 200, JSON.stringify(data));
      assert.deepEqual([data.fromChest, data.left], [{ [kind]: { [guest.asks.key]: lacking } }, guest.leaves]);
      assert.deepEqual([goodStock(guest.asks, await stocksOf(ala), content), await inChest()], [0, 5]);
      seen.add(kind);
    }
    assert.ok(seen.size > 1, [...seen].join(', '));
  });

  test('what an exchange moves: the good given, the last piece of it too, the one left, no find of the character’s own, and drops for the oak once it is awake', async () => {
    const seen = new Set();
    await run('UPDATE characters SET discovered = ? WHERE id = ?', JSON.stringify(hadAll()), ala.id);
    const oak = async () => JSON.parse((await first('SELECT settlement FROM characters WHERE id = ?', ala.id)).settlement ?? '{}').oak?.drops ?? 0;
    for (let day = 0; day < 12; day += 1) {
      const now = NOON + day * DAY;
      await stand(ala, TOP, { main: day < 6 ? 1 : 5 }, { decor: 1200 });
      const [guest] = (await look(ala, now)).guests;
      await give(ala, guest.asks, guest.asks.count);
      const drops = await oak();
      const { status, data } = await send(ala, 'guest', { key: guest.key, accept: true }, now);
      assert.equal(status, 200, JSON.stringify(data));
      assert.deepEqual(data.left, guest.leaves);
      const now_ = await stocksOf(ala);
      assert.equal(goodStock(guest.asks, now_, content), 0);
      if (guest.asks.kind !== 'resource') assert.ok(!(guest.asks.key in now_[COLUMNS[guest.asks.kind]]), 'no empty stack is left');
      assert.ok(goodStock(guest.leaves, now_, content) >= guest.leaves.count);
      const foreign = await held(ala, 'foreign_stacks');
      assert.ok(foreign[`${guest.leaves.kind === 'dish' ? 'pantry' : guest.leaves.kind}:${guest.leaves.key}`] >= guest.leaves.count);
      // 1 to 2% of an acorn, by the main room, said before and after.
      const percent = rules.guest.acorn[day < 6 ? 0 : 4] / 10;
      assert.deepEqual([guest.acorn, data.acorn, (await oak()) - drops], [percent, percent, percent * 10]);
      seen.add(guest.asks.kind);
    }
    assert.ok(seen.size > 2, [...seen].join());
    // While the oak sleeps nothing is said of it, and nothing kept.
    const young = await player('Mloda', { level: content.unlocksById.oak.level - 1 });
    await stand(young, 1);
    const [guest] = (await look(young)).guests;
    await give(young, guest.asks, guest.asks.count);
    const { data } = await send(young, 'guest', { key: guest.key, accept: true });
    assert.deepEqual([guest.acorn, data.acorn, data.left], [undefined, undefined, guest.leaves]);
    assert.ok(!('drops' in (JSON.parse((await first('SELECT settlement FROM characters WHERE id = ?', young.id)).settlement ?? '{}').oak ?? {})));
  });

  test('with a guest room yesterday’s guests wait too, and more come from its third level on', async () => {
    await stand(ala, 4);
    const [, today] = (await look(ala)).guests;
    assert.deepEqual((await look(ala)).guests.map((one) => one.key), [`${dayOf(NOON - DAY)}/1`, `${dayOf(NOON)}/1`]);
    // Tomorrow the one of today still waits, though nobody looked in.
    assert.deepEqual((await look(ala, NOON + DAY)).guests[0], { ...today, stayed: true });
    await stand(ala, TOP, { guest: TOP });
    const { guests } = await look(ala);
    assert.deepEqual(guests.map((one) => one.key), [1, 2, 3].flatMap((n) => [[dayOf(NOON - DAY), n]]).concat([1, 2, 3].map((n) => [dayOf(NOON), n])).map(([day, n]) => `${day}/${n}`));
    // Each answered on its own.
    const answered = await send(ala, 'guest', { key: guests[4].key, accept: false });
    assert.deepEqual(answered.data.house.guests.map((one) => one.key), guests.filter((_, index) => index !== 4).map((one) => one.key));
  });

  test('the day’s Punkty Czasu are taken once a day, more in a higher house and with more Wystrój', async () => {
    const points = async () => (await first('SELECT time_points AS points FROM characters WHERE id = ?', ala.id)).points;
    for (const [day, level, count, decor] of [[1, 1, 2, 0], [2, 5, 10 + 2, 0], [3, 3, 6 + 15, 1_599]]) {
      const now = NOON + day * DAY;
      await stand(ala, level, {}, { decor });
      await character(ala, now);
      const had = await points();
      assert.deepEqual((await look(ala, now)).points, { count, at: 0 });
      // The same number in the camp, where the house is raised.
      assert.equal((await character(ala, now)).character.camp.house.effect, `Punktów Czasu dziennie: ${count}`);
      const taps = await Promise.all([1, 2].map(() => send(ala, 'points', {}, now)));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const { data } = taps.find((one) => one.status === 200);
      const { endsAt } = questPeriod('daily', now, content);
      assert.deepEqual([data.points, data.house.points, await points()], [count, { count, at: endsAt }, had + count]);
      assert.deepEqual(await code(send(ala, 'points', {}, endsAt - 1)), [409, 'points_taken']);
      assert.equal((await look(ala, endsAt)).points.at, 0);
    }
  });

  test('the attic is searched once a week: what it held goes to the character’s goods, and is told till Monday', async () => {
    await stand(ala, TOP, { attic: 3 });
    const week = questPeriod('weekly', NOON, content);
    assert.deepEqual((await look(ala)).attic, { at: 0, found: null });
    const before = await stocksOf(ala);
    const taps = await Promise.all([1, 2].map(() => send(ala, 'attic', {})));
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
    const { found, house } = taps.find((one) => one.status === 200).data;
    assert.ok(found.count >= 1 && found.name);
    assert.equal(house.attic.at, week.endsAt);
    assert.equal(house.attic.found.kind, found.kind);
    const again = await send(ala, 'attic', {}, week.endsAt - 1000);
    assert.deepEqual([again.status, again.data.error.code], [409, 'searched']);
    const find = atticFind({ id: ala.id, week: week.key, level: 120, room: 3 }, content);
    if (find.key) assert.equal(goodStock(find, { ...(await stocksOf(ala)), minerals: await held(ala, 'minerals') }, content), goodStock(find, before, content) + find.count);
    assert.deepEqual((await look(ala, week.endsAt)).attic, { at: 0, found: null });
  });

  test('every kind of find arrives: goods, a card, and a legendary item, which waits while the bag is full', async () => {
    const week = questPeriod('weekly', NOON, content).key;
    // What the attic holds goes by whose house it is, so a character of each
    // number that finds it: the next one after a row of the number before.
    const finder = async (kind, from) => {
      const id = Array.from({ length: 4000 }, (_, index) => from + index).find((one) => atticFind({ id: one, week, level: 120, room: TOP }, content).kind === kind);
      await run("INSERT INTO users (login, password_hash, created_at) VALUES (?, 'x', 1)", `przed${id}`);
      await run("INSERT INTO characters (id, user_id, role, name, name_key, class_id, position, hp, hp_at, created_at) VALUES (?, last_insert_rowid(), 'player', ?, ?, 'warrior', 'front', 100, 1, 1)", id - 1, `Przed${kind}`, `przed${kind}`);
      const who = await player(`Szuka${kind}`);
      assert.equal(who.id, id);
      await stand(who, TOP, { attic: TOP });
      return who;
    };
    let from = 1000;
    for (const kind of ['herb', 'mineral', 'potion', 'dish', 'card', 'item']) {
      const who = await finder(kind, from);
      from = who.id + 10;
      if (kind === 'item') {
        const amulet = JSON.stringify({ base: 'amulet', slot: 'amulet', level: 1, rarity: 'common', affixes: [] });
        await run("INSERT INTO items (character_id, slot, data, created_at) SELECT ?1, NULL, ?2, 1 FROM (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400) SELECT i FROM n)", who.id, amulet);
        assert.deepEqual(await code(send(who, 'attic', {})), [409, 'bag_full']);
        assert.equal((await look(who)).attic.at, 0);
        await run('DELETE FROM items WHERE character_id = ?', who.id);
      }
      const { status, data } = await send(who, 'attic', {});
      assert.equal(status, 200, `${kind}: ${JSON.stringify(data.error)}`);
      if (kind === 'card') {
        assert.ok(['card', 'pack'].includes(data.found.kind) && data.found.name);
        const { cards } = await first('SELECT (SELECT COUNT(*) FROM cards WHERE character_id = ?1) + (SELECT card_packs FROM characters WHERE id = ?1) AS cards', who.id);
        assert.equal(cards, 1);
        assert.equal(data.house.attic.found.name, data.found.name);
        continue;
      }
      assert.equal(data.found.kind, kind);
      if (kind === 'item') {
        const item = JSON.parse((await first('SELECT data FROM items WHERE character_id = ?', who.id)).data);
        assert.deepEqual([item.rarity, data.found.rarity, data.house.attic.found], ['legendary', 'legendary', { kind: 'item', rarity: 'legendary', count: 1 }]);
        continue;
      }
      const stocks = { ...(await stocksOf(who)), minerals: await held(who, 'minerals') };
      assert.ok(goodStock(data.found, stocks, content) >= data.found.count, JSON.stringify(data.found));
    }
  });

  test('the camp’s new board, where CAMP_BOARD is on: the page is told of each decoration’s own place, and those that shared one stand both', async () => {
    assert.deepEqual((await call('GET', '/api/content', { now: NOON })).data.campBoard, content.camp.board);
    await run('UPDATE characters SET winter = ? WHERE id = ?', JSON.stringify({ decorations: ['decor-well', 'decor-crystal'], off: ['decor-well'] }), ala.id);
    const standing = (one) => one.campDecorations.filter(({ on }) => on).map(({ id }) => id);
    assert.deepEqual(standing((await character(ala)).character), ['decor-well', 'decor-crystal']);
    const { data } = await call('POST', '/api/camp/decorations', { cookie: ala.cookie, now: NOON, body: { id: 'decor-crystal', on: false } });
    assert.deepEqual(standing(data.character), ['decor-well']);
    // „Stary Obóz” (the author, 27.12.2026: „Daj tę starszą wersję Obozu ukrytą za
    // paywallem w postaci 500 Punktów Systemu”) brings back the board on which one
    // decoration stands in a place; taken off, each has its own again.
    const post = async (path, body) => {
      const answer = await call('POST', path, { cookie: ala.cookie, now: NOON, body });
      assert.equal(answer.status, 200, JSON.stringify(answer.data));
      return answer.data.character;
    };
    const wear = (id) => post('/api/cosmetics/wear', { kind: 'campStyle', id });
    await run('UPDATE characters SET winter = ?, system_points = 640 WHERE id = ?', JSON.stringify({ decorations: ['decor-well', 'decor-crystal'], apart: true }), ala.id);
    const bought = await post('/api/cosmetics/buy', { id: 'camp-style-old', price: 500 });
    assert.deepEqual([bought.systemPoints, bought.campStyle, standing(bought)], [140, null, ['decor-well', 'decor-crystal']]);
    const old = await wear('camp-style-old');
    assert.deepEqual([old.campStyle, standing(old)], ['old', ['decor-well']]);
    assert.deepEqual(standing(await post('/api/camp/decorations', { id: 'decor-crystal', on: true })), ['decor-crystal']);
    const plain = await wear(null);
    assert.deepEqual([plain.campStyle, standing(plain)], [null, ['decor-well', 'decor-crystal']]);
    // The look bought for the house goes to the board with it.
    await stand(ala, 1, {}, { looks: { house: 'red' }, owned: { house: ['red'] } });
    assert.equal((await character(ala)).houseNews.look, 'red');
  });

  test('the dot of what waits in the house comes with the character: from the end of its first build', async () => {
    const look = 'shingle';
    const news = async (now = NOON) => (await character(ala, now)).houseNews;
    assert.deepEqual(await news(), { guest: null, points: null, attic: null, gifts: null, visitors: null, look });
    const { endsAt } = (await inCamp(ala, 'build', { buildingId: 'house' })).data.character.camp.construction;
    assert.deepEqual([await news(), await news(endsAt)], [{ guest: endsAt, points: endsAt, attic: null, gifts: null, visitors: null, look }, { guest: 0, points: 0, attic: null, gifts: null, visitors: null, look }]);
    // Whether the player has looked in or not.
    const seen = (await call('GET', '/api/house', { cookie: ala.cookie, now: endsAt })).data;
    assert.deepEqual([seen.houseNews, await news(endsAt)], [{ guest: 0, points: 0, attic: null, gifts: null, visitors: null, look }, { guest: 0, points: 0, attic: null, gifts: null, visitors: null, look }]);
    await send(ala, 'points', {}, endsAt);
    const { data } = await send(ala, 'guest', { key: seen.house.guests[0].key, accept: false }, endsAt);
    const midnight = questPeriod('daily', endsAt, content).endsAt;
    const later = { guest: midnight, points: midnight, attic: null, gifts: null, visitors: null, look };
    assert.deepEqual([data.houseNews, await news(endsAt), await news(midnight)], [later, later, { guest: 0, points: 0, attic: null, gifts: null, visitors: null, look }]);
    await stand(ala, TOP);
    assert.equal((await news()).attic, 0);
    await send(ala, 'attic', {});
    assert.equal((await news()).attic, questPeriod('weekly', NOON, content).endsAt);
  });

  test('up to five trophies held hang on the wall, and each held counts in the Wystrój, more in a higher room', async () => {
    const won = trophies.slice(3, 10);
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(won), ala.id);
    await stand(ala, 2);
    assert.equal((await look(ala)).decor, 4 * rules.decor.level + won.length);
    assert.deepEqual(await code(send(ala, 'wall', { trophies: [] })), [409, 'no_room']);
    await stand(ala, 3, { hunter: 2 });
    const house = await look(ala);
    assert.equal(house.decor, (3 + 1 + 1 + 2) * rules.decor.level + Math.round(won.length * rules.decor.trophy[2]));
    assert.deepEqual([house.trophies.held, house.trophies.next, house.trophies.wall], [7, { count: 10, left: 3 }, [null, null, null, null, null]]);
    for (const wrong of [won.slice(0, 6), [won[0], won[0]], [trophies[0]], 'wolf']) assert.deepEqual(await code(send(ala, 'wall', { trophies: wrong })), [400, 'invalid_wall']);
    // Each keeps its place, and a place may stay empty.
    const order = [won[4], null, won[0], won[2]];
    const hung = await send(ala, 'wall', { trophies: order });
    assert.deepEqual(hung.data.house.trophies.wall.map((one) => one && [one.monster, one.id, one.name]), [...order, null].map((id) => id && [id, content.trophyByMonster[id].id, content.trophyByMonster[id].name]));
    // To choose from: the last won first, each with its land.
    const { data } = await call('GET', '/api/house/trophies', { cookie: ala.cookie, now: NOON });
    assert.deepEqual(data.trophies.map((one) => one.monster), [...won].reverse());
    assert.deepEqual(data.trophies.at(-1), { id: content.trophyByMonster[won[0]].id, monster: won[0], name: content.trophyByMonster[won[0]].name, rarity: content.monstersById[won[0]].rarity, land: 'windfalls' });
    assert.deepEqual(data.lands, content.regions.slice(0, 2).map(({ id, name }) => ({ id, name })));
    // It never falls, whatever the numbers say.
    await stand(ala, 1, {}, { decor: 777 });
    assert.equal((await look(ala)).decor, 777);
  });

  test('the creatures’ trophies come with the module: the drop, the Encyklopedia, the posters’ words, and the Wystrój counted for the Ranking', async () => {
    await stand(ala, 1, {}, { decor: 40 });
    await run('UPDATE characters SET level = 200, class_level = 30, gold = 100000, points = ? WHERE id = ?', JSON.stringify({ strength: 500, vitality: 500, endurance: 500, dexterity: 200 }), ala.id);
    const { maxHp } = (await character(ala)).character;
    await run('UPDATE characters SET hp = ?, hp_at = ? WHERE id = ?', maxHp, NOON, ala.id);
    const entered = await call('POST', '/api/settlement/trial-hall', { cookie: ala.cookie, now: NOON });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    assert.equal(entered.data.report.hall.won, true);
    const won = Object.keys(JSON.parse((await first('SELECT discovered FROM characters WHERE id = ?', ala.id)).discovered)).filter((key) => key.startsWith('trophy:'));
    assert.ok(won.length > 0);
    assert.ok(entered.data.report.system.some((line) => line.includes('w Encyklopedii:')));
    // Before its owner looks, the next minute has it counted.
    assert.equal((await first('SELECT decor FROM houses')).decor, 40);
    await cron(NOON + 60_000);
    assert.deepEqual(await first('SELECT decor, recount_at FROM houses'), { decor: 40 + won.length, recount_at: null });

    const { encyclopedia } = (await call('GET', '/api/encyclopedia', { cookie: ala.cookie, now: NOON })).data;
    assert.equal(encyclopedia.tabs[1].id, 'trophies');
    assert.equal(encyclopedia.trophies.found, won.length);
    assert.deepEqual(encyclopedia.trophies.chests.map((chest) => chest.need), content.settlement.brotherhoodsModule.trophies.milestones);
    assert.equal((await call('GET', '/api/content', { now: NOON })).data.trophies.length, trophies.length);
    // The posters speak of the trophy, and of no reputation, which only the
    // Bractwa module has.
    const { texts } = (await call('GET', '/api/settlement', { cookie: ala.cookie, now: NOON })).data.settlement.wanted;
    assert.equal(texts.footer, rules.posters.footer);
    assert.match(texts.trophyReward, /trofeum/);
    assert.ok(!/reputacj/i.test(texts.footer));
  });

  test('the Ranking lists the houses by their Wystrój, a page at a time, counted by the minute without their owners', async () => {
    const others = [];
    for (const [name, decor, level] of [['Bolek', 300, 60], ['Cela', 120, 80], ['Darek', 120, 90]]) {
      const who = await player(name, { level });
      await stand(who, 1, {}, { decor });
      others.push(who);
    }
    await player('Ewa');
    const list = async (query = '', who = ala) => (await call('GET', `/api/ranking?by=house${query}`, { cookie: who.cookie, now: NOON })).data;
    const shown = await list();
    // Of the same Wystrój the higher level first.
    assert.deepEqual(shown.rows.map((row) => [row.place, row.name, row.decor, row.own]), [[1, 'Bolek', 300, false], [2, 'Darek', 120, false], [3, 'Cela', 120, false]]);
    assert.deepEqual([shown.by, shown.total, shown.place, shown.limit], ['house', 3, null, content.community.ranking.page]);
    const page = await list('&offset=2&limit=2', others[1]);
    assert.deepEqual([page.rows.map((row) => row.name), page.place, page.total], [['Cela'], 3, 3]);
    assert.deepEqual((await list('&class=mage')).rows, []);
    // The camp has raised Ala's: the minute counts it, though she has not
    // looked, and only once.
    await raise(ala, 1, NOON);
    await cron(NOON - 30_000);
    assert.equal(await first('SELECT 1 FROM houses WHERE character_id = ?', ala.id), null);
    await cron(NOON + 30_000);
    const kept = () => first('SELECT decor, level, recount_at, version FROM houses WHERE character_id = ?', ala.id);
    assert.deepEqual(await kept(), { decor: 2 * rules.decor.level, level: 1, recount_at: null, version: 1 });
    const after = await list();
    assert.deepEqual(after.rows.map((row) => row.name), ['Bolek', 'Darek', 'Cela', 'Ala']);
    assert.deepEqual([after.place, after.rows[3].decor, after.rows[3].own], [4, 2 * rules.decor.level, true]);
    await raise(ala, 2, NOON + HOUR);
    await cron(NOON + HOUR - 1000);
    assert.equal((await kept()).decor, 2 * rules.decor.level);
    await cron(NOON + HOUR);
    assert.deepEqual([(await kept()).decor, (await kept()).level], [4 * rules.decor.level, 2]);
    // With a room begun, the minute after its end is kept for it.
    const now = NOON + 2 * HOUR;
    const { endsAt } = (await send(ala, 'build', { room: 'cellar' }, now)).data.house.build;
    assert.equal((await kept()).recount_at, endsAt);
    await cron(endsAt - 60_000);
    assert.equal((await kept()).decor, 4 * rules.decor.level);
    await cron(endsAt);
    assert.equal((await kept()).decor, 5 * rules.decor.level);
  });

  test('a look at the house asks the database once, and once more only to keep a new day', async () => {
    await stand(ala, 1, {}, { decor: 40 });
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const base = await db();
    // What time brought the character is settled by the game's own look.
    await character(ala);
    const asked = async () => {
      const { DB, count } = rounds(base);
      const answer = await getHouse({ env: { DB }, request: new Request('https://insightrpg.com/api/house', { headers: { Cookie: ala.cookie } }), now: NOON, params: {} });
      return { count: count(), data: await answer.json() };
    };
    assert.equal((await asked()).count, 2);
    const again = await asked();
    assert.equal(again.count, 1);
    assert.deepEqual(again.data.house, await look(ala));
  });

  test('in English for a page in English: the house, its rooms, the guest and the refusals', async () => {
    await stand(ala, 3);
    const inEnglish = async (method, path, body) => {
      const response = await server.server.fetch(path, { method, headers: { 'X-Lang': 'en', Cookie: ala.cookie, 'X-Test-Now': String(NOON), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
      return response.json();
    };
    const { house } = await inEnglish('GET', '/api/house');
    const polish = await look(ala);
    assert.deepEqual(house.rooms.map((one) => one.name), ['Main Room', 'Garden', 'Cellar', "Hunter's Room"]);
    const [[guest], [same]] = [house.guests, polish.guests];
    assert.deepEqual([guest.id, guest.asks.key, guest.asks.count, guest.leaves.key], [same.id, same.asks.key, same.asks.count, same.leaves.key]);
    assert.notEqual(guest.says, same.says);
    assert.equal((await inEnglish('POST', '/api/house/cancel', {})).error.message, 'Nothing is being built in your House right now.');
    const { camp } = (await inEnglish('GET', '/api/character')).character;
    assert.deepEqual([camp.house.name, camp.house.effect], ['House', 'Time Points a day: 7']);
    // The gifts of the Wystrój, and the frame and the title inside their names.
    assert.deepEqual(house.gives.steps.filter((step) => step.gift?.name).map((step) => step.gift.name), ['A painted stove that cannot be bought', 'A Carved House that cannot be bought', 'A legendary item for your class', 'Portrait frame “Carved Beam”', 'Title “Householder”']);
    assert.equal((await inEnglish('POST', '/api/house/gift', { gift: 'house' })).error.message, 'You can claim this gift once the Decor of your House reaches 700.');
  });

  // A cellar is shown and counted everywhere the toll is: on the Najeźdźca's
  // list and in its fights to come, as the invasion is settled, on the
  // explorer's report and in the results of both.
  test('the toll of the Najazdy is one number everywhere, less by the explorer’s cellar', async () => {
    const { toll, texts } = content.invasions;
    const back = NOON + HOUR + 2000;
    const rift = async (who, now = NOON) => (await call('GET', '/api/invasions', { cookie: who.cookie, now })).data.invasions;
    const explorers = [];
    // One without a cellar, one whose came with the house and nobody has looked
    // at yet, and two raised.
    for (const [name, cellar, percent] of [['Bolek', 0, 10], ['Alka', 1, 9.8], ['Cela', 3, 9.4], ['Darek', 5, 9]]) {
      const who = await player(name);
      if (cellar === 0) await stand(who, 1);
      else if (cellar === 1) await raise(who, 2);
      else await stand(who, TOP, { cellar });
      explorers.push({ ...who, cellar, percent });
    }
    const area = content.areas.filter((one) => one.maxLevel <= 60).at(-1);
    await run('UPDATE characters SET hp = 9999999, hp_at = 0');
    for (const who of [ala, ...explorers]) assert.equal((await call('POST', '/api/invasions/gate', { cookie: who.cookie, body: { open: true }, now: NOON })).status, 200);
    for (const who of explorers) {
      const went = await call('POST', '/api/hunts', { cookie: who.cookie, body: { areaId: area.id, minutes: 60 }, now: NOON });
      assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 300));
      const { hunt } = await first('SELECT hunt FROM hunt_runs WHERE character_id = ?', who.id);
      await run('UPDATE hunt_runs SET hunt = ? WHERE character_id = ?', JSON.stringify({ ...JSON.parse(hunt), result: 'success', gold: 10_000, materials: { 'material:common': 50 } }), who.id);
    }
    await run('UPDATE rift_trips SET power = ?', stronger());
    const { targets } = await rift(ala);
    assert.deepEqual(explorers.map((who) => targets.find((one) => one.id === who.id)).map((one) => [one.name, one.toll]), explorers.map((who) => [who.name, who.percent]));
    const attacked = explorers.filter((who) => who.cellar !== 1);
    for (const who of attacked) assert.equal((await call('POST', '/api/invasions/attack', { cookie: ala.cookie, body: { id: who.id }, now: NOON })).status, 200, who.name);
    // (Neither penalised nor strengthened by the trial fights, for the numbers here.)
    await run('UPDATE invasions SET ratio = ?', content.invasions.penalty.edge);
    // Cela builds on meanwhile: the Najeźdźca takes what it was shown.
    await stand(attacked[1], TOP, { cellar: 5 });
    const coming = await rift(ala, NOON + 1000);
    assert.deepEqual(attacked.map((who) => coming.underway.find((one) => one.other.name === who.name).toll), attacked.map((who) => who.percent));
    // The rules speak of the own cellar of whoever reads them.
    assert.equal(coming.numbers.toll, 10);
    // The Najeźdźca made far too strong, so that it wins.
    await run(`UPDATE invasions SET invader = json_set(invader, '$.fighter.character.points', json('{"strength": 90000, "vitality": 90000, "endurance": 90000, "dexterity": 90000}'))`);
    for (const { cellar, percent, name, cookie } of attacked) {
      const { report } = (await call('POST', '/api/hunts/claim', { cookie, body: {}, now: NOON + HOUR + 1000 })).data;
      assert.equal(report.invasion.won, false, name);
      const share = toll * (1 - 0.02 * cellar);
      assert.deepEqual([report.invasion.gold, report.invasion.materials.map((one) => one.count)], [Math.round(10_000 * share), [Math.round(50 * share)]], name);
      assert.equal(report.summary.gold, 10_000 - report.invasion.gold);
      assert.equal(report.invasion.texts.text, texts.lostDefenceText.replace('{name}', 'Ala').replace('{toll}', String(percent).replace('.', ',')));
      const own = await rift({ cookie }, back);
      assert.deepEqual([own.history[0].toll, own.numbers.toll], [percent, cellar === 0 ? 10 : 9], name);
    }
    const { history } = await rift(ala, back);
    assert.deepEqual(attacked.map((who) => history.find((one) => one.other.name === who.name)).map((one) => [one.toll, one.gold]), attacked.map((who) => [who.percent, Math.round(100 * who.percent)]));
  });
});

describe('the Chata, where HOUSE is off', () => {
  const server = useServer({ ...FLAGS, TEST_CLOCK: 'on' });
  const { call } = server;
  const { run, first, player, stand } = setting(server);

  test('there is nothing of it, not even of houses built while it was on', async () => {
    const ala = await player('Ala');
    assert.deepEqual(await code(call('POST', '/api/time/skip', { cookie: ala.cookie, body: { target: 'room' }, now: NOON })), [400, 'invalid_target']);
    const bolek = await player('Bolek');
    await stand(bolek, TOP, { main: 5, cellar: 5, hunter: 5 }, { decor: 900, likes: 3 });
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(trophies.slice(0, 3)), bolek.id);
    await run('UPDATE houses SET recount_at = 1');
    const raw = async (method, path, body) => {
      const response = await server.server.fetch(path, { method, headers: { Cookie: ala.cookie, 'X-Test-Now': String(NOON), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
      return [response.status, response.headers.get('Allow'), await response.text()];
    };
    // Its addresses answer as any the game does not have, whoever asks.
    const nowhere = await raw('GET', '/api/no-such-place');
    assert.equal(nowhere[0], 404);
    for (const [method, path, body] of [
      ['GET', '/api/house'],
      ['DELETE', '/api/house'],
      ['GET', '/api/house/build'],
      ['POST', '/api/house/build', { room: 'main' }],
      ['POST', '/api/house/cancel', {}],
      ['POST', '/api/house/look', { slot: 'main-stove', look: 'stone' }],
      ['POST', '/api/house/look/buy', { slot: 'main-stove', look: 'flowers' }],
      ['POST', '/api/house/wall', { trophies: [] }],
      ['GET', '/api/house/trophies'],
      ['POST', '/api/house/guest', { key: `${dayOf(NOON)}/1`, accept: true }],
      ['POST', '/api/house/points', {}],
      ['POST', '/api/house/attic', {}],
      ['POST', '/api/house/gift', { gift: 'time' }],
      ['GET', '/api/house/common'],
      ['GET', '/api/house/visit/Bolek'],
      ['POST', '/api/house/visit', { name: 'Bolek' }],
      ['POST', '/api/house/like', { name: 'Bolek' }],
      ['POST', '/api/house/book', { name: 'Bolek', text: 'Pozdrawiam!' }],
      ['POST', '/api/house/book/delete', { id: 1 }],
    ]) assert.deepEqual(await raw(method, path, body), nowhere, `${method} ${path}`);
    // The camp has no such building.
    assert.equal((await raw('POST', '/api/camp/build', { buildingId: 'house' }))[0], 400);

    const [, , game] = await raw('GET', '/api/content');
    assert.ok(!/"house"|"campBoard"|Izba łowcy|Podoba mi się/.test(game));
    const parsed = JSON.parse(game);
    assert.deepEqual([parsed.trophies, parsed.unlocks.some((unlock) => unlock.id === 'house')], [[], false]);
    const answers = {};
    for (const path of ['/api/character', '/api/profile/Bolek', '/api/settlement', '/api/encyclopedia', '/api/invasions', '/api/achievements', '/api/ranking?by=level']) {
      const [status, , text] = await raw('GET', path);
      assert.equal(status, 200, path);
      assert.ok(!/"house"|"decor"|"householder"|Chat[aęyi]\b(?! (zielarki|Pustelnika))/.test(text), path);
      answers[path] = JSON.parse(text);
    }
    // Asked for the houses, the Ranking gives what it does for an order it
    // does not know.
    assert.deepEqual(JSON.parse((await raw('GET', '/api/ranking?by=house'))[2]), answers['/api/ranking?by=level']);
    assert.deepEqual(answers['/api/character'].character.trophies, []);
    assert.ok(!answers['/api/encyclopedia'].encyclopedia.tabs.some((tab) => tab.id === 'trophies'));
    assert.equal(answers['/api/settlement'].settlement.wanted.texts.footer, content.settlement.wanted.texts.footer);
    assert.equal(answers['/api/invasions'].invasions.numbers.toll, 10);
    // Nor does the minute count anything.
    await server.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(NOON) });
    assert.deepEqual(await first('SELECT decor, recount_at FROM houses'), { decor: 900, recount_at: 1 });
    // A house still being built as it was switched off is told in the camp as
    // any of its builds, by its name.
    await run("UPDATE buildings SET level = 5, ends_at = ? WHERE character_id = ? AND building_id = 'house'", NOON + HOUR, bolek.id);
    const { status, data } = await call('GET', '/api/character', { cookie: bolek.cookie, now: NOON });
    assert.deepEqual([status, data.character.camp.construction.name], [200, 'Chata']);
  });

  test('a cellar built while it was on keeps nothing', async () => {
    const ala = await player('Ala');
    const bolek = await player('Bolek');
    await stand(bolek, TOP, { cellar: 5 });
    for (const who of [ala, bolek]) await call('POST', '/api/invasions/gate', { cookie: who.cookie, body: { open: true }, now: NOON });
    await run('UPDATE characters SET hp = 9999999, hp_at = 0');
    const area = content.areas.filter((one) => one.maxLevel <= 60).at(-1);
    assert.equal((await call('POST', '/api/hunts', { cookie: bolek.cookie, body: { areaId: area.id, minutes: 60 }, now: NOON })).status, 201);
    await run('UPDATE rift_trips SET power = ?', stronger());
    const [target] = (await call('GET', '/api/invasions', { cookie: ala.cookie, now: NOON })).data.invasions.targets;
    assert.equal(target.toll, 10);
    await call('POST', '/api/invasions/attack', { cookie: ala.cookie, body: { id: bolek.id }, now: NOON });
    assert.equal((await first('SELECT cellar FROM invasions')).cellar, 0);
  });
});

// The test version has both switches on: there the posters keep the module's
// own words, with the reputation it gives for them.
test('the creatures’ trophies are there with the Chata, with the Bractwa module or with both, and the posters say what each gives', () => {
  const footer = (vars, lang = 'pl') => {
    readFeatures({ ...FLAGS, ...vars });
    const game = contentIn(lang);
    assert.equal(game.trophies.length > 0 && Boolean(game.encyclopedia.milestones.trophies), Boolean(vars.HOUSE || vars.BROTHERHOODS));
    return game.settlement.wanted.texts.footer;
  };
  const { wanted, brotherhoodsModule } = content.settlement;
  assert.equal(footer({}), wanted.texts.footer);
  assert.equal(footer({ HOUSE: 'on' }), rules.posters.footer);
  assert.equal(footer({ BROTHERHOODS: 'on' }), brotherhoodsModule.trophies.wantedTexts.footer);
  assert.equal(footer({ HOUSE: 'on', BROTHERHOODS: 'on' }), brotherhoodsModule.trophies.wantedTexts.footer);
  assert.match(footer({ HOUSE: 'on' }, 'en'), /leaves its trophy/);
});

// The author, 27.12.2026 (3696-A): the hall keeps its bonus under a new name
// from the day the trophies hang in the Chata.
test('the Warownia’s Sala trofeów is the Sala Bestiariusza with the Chata, in both languages, and with the same bonus', () => {
  const hall = (vars, lang = 'pl') => {
    readFeatures({ ...FLAGS, ...vars });
    const game = contentIn(lang);
    assert.equal(game.buildings.find((one) => one.id === 'trophy-hall'), game.buildingsById['trophy-hall']);
    assert.equal(game.buildingsById.constructor, undefined);
    return game.buildingsById['trophy-hall'];
  };
  const before = hall({});
  const after = hall({ HOUSE: 'on' });
  assert.deepEqual([before.name, after.name, hall({}, 'en').name, hall({ HOUSE: 'on' }, 'en').name], ['Sala trofeów', 'Sala Bestiariusza', 'Trophy Hall', 'Hall of the Bestiary']);
  assert.deepEqual({ ...after, name: before.name, description: before.description }, before);
  // Nothing in the game speaks of the old name then.
  readFeatures({ ...FLAGS, HOUSE: 'on' });
  const { buildings, camp, encyclopedia, tutorial, faq } = contentIn('pl');
  assert.ok(!/Sal\p{L}* trofeów/u.test(JSON.stringify([buildings, camp, encyclopedia, tutorial, faq], (key, value) => (key === '$comment' ? undefined : value))));
});
