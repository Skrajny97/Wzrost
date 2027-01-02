// The queue of orders in the Profesje (22.12.2026, 3139-3143 A, the look
// 3197): the rules in the engine, and through the API an order behind a
// work, begun as that one ends, with nobody in the game; what an order
// takes and gives back; the reports of all that ended, each once, with one
// mini-game; the queues of the character and of its Awatary apart; the
// places and their price; a day at most ahead.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { chainWorks, createRng, generateItem, itemMinutes, jewelMinutes, jewelOrderMinutes, minigameChallenge, nextWorkPlaces, orderMinutes, piecesWithin, plannedTimes, setMinutes, workHours, workOrderBlock, workPlaces, workSpan, workTimeLeft } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;

describe('the queue of orders in the engine', () => {
  const work = (startedAt, minutes) => ({ id: 'first', startedAt, endsAt: startedAt + minutes * MINUTE });
  const order = (id, minutes, addedAt = 0) => ({ id, span: minutes * MINUTE, addedAt });

  test('each order begins as the one before it ends, however late anyone looks', () => {
    const queue = [order('second', 30), order('third', 60)];
    // The work goes on: nothing moves.
    assert.deepEqual(chainWorks(work(0, 10), queue, 9 * MINUTE), { done: [], running: work(0, 10), waiting: queue, gone: [] });
    // The first ended 5 minutes ago.
    const second = chainWorks(work(0, 10), queue, 15 * MINUTE);
    assert.deepEqual(second.done.map((one) => one.id), ['first']);
    assert.deepEqual([second.running.id, second.running.startedAt, second.running.endsAt], ['second', 10 * MINUTE, 40 * MINUTE]);
    assert.deepEqual(second.waiting.map((one) => one.id), ['third']);
    // A day later: the last one ended too, and waits in its place.
    const all = chainWorks(work(0, 10), queue, 24 * HOUR);
    assert.deepEqual(all.done.map((one) => one.id), ['first', 'second']);
    assert.deepEqual([all.running.id, all.running.endsAt, all.waiting.length], ['third', 100 * MINUTE, 0]);
    // Looked at in between or once at the end, the times are the same.
    const step = chainWorks(second.running, second.waiting, 24 * HOUR);
    assert.deepEqual(step.running, all.running);
  });

  test('an order never begins before it was added, and a queue with no work under way stands', () => {
    const late = chainWorks(work(0, 10), [order('late', 30, 50 * MINUTE)], 55 * MINUTE);
    assert.equal(late.running.startedAt, 50 * MINUTE);
    assert.deepEqual(chainWorks(null, [order('waits', 30)], 24 * HOUR), { done: [], running: null, waiting: [order('waits', 30)], gone: [] });
    assert.deepEqual(plannedTimes(10 * MINUTE, [order('a', 30), order('b', 60)]), [
      { startedAt: 10 * MINUTE, endsAt: 40 * MINUTE },
      { startedAt: 40 * MINUTE, endsAt: 100 * MINUTE },
    ]);
    assert.deepEqual(plannedTimes(null, [order('a', 30)]), [null]);
  });

  test('an order that can no longer go on as its turn comes leaves the queue, and the next begins in its place', () => {
    const goes = (one) => !one.id.startsWith('useless');
    const queue = [order('useless', 30), order('second', 60), order('useless too', 30)];
    // Till its turn it waits, and so does the one behind the work under way.
    assert.deepEqual(chainWorks(work(0, 10), queue, 9 * MINUTE, goes).gone, []);
    const next = chainWorks(work(0, 10), queue, 15 * MINUTE, goes);
    assert.deepEqual([next.running.id, next.running.startedAt, next.gone.map((one) => one.id), next.waiting.map((one) => one.id)], ['second', 10 * MINUTE, ['useless'], ['useless too']]);
    // With nothing after it, the last work waits for its report where it is.
    const last = chainWorks(next.running, next.waiting, 24 * HOUR, goes);
    assert.deepEqual([last.done, last.running, last.gone.map((one) => one.id), last.waiting], [[], next.running, ['useless too'], []]);
  });

  // The author, 22.12.2026, on a player's idea: „mądre z tym ograniczeniem
  // godzin” and „przy 8 kolejkach wtedy maksymalne zlecenia ustawione do 24h”.
  test('three places, five and eight for 500 Punkty Systemu each, set 15, 18 and 24 hours ahead', () => {
    assert.deepEqual([[], [1], [1, 2]].map((steps) => workPlaces(steps, content)), [3, 5, 8]);
    assert.deepEqual([[], [1], [1, 2]].map((steps) => workHours(steps, content)), [15, 18, 24]);
    assert.deepEqual([[], [1], [1, 2]].map((steps) => nextWorkPlaces(steps, content)), [{ step: 1, places: 5, hours: 18, price: 500 }, { step: 2, places: 8, hours: 24, price: 500 }, null]);
    // What is left of the work under way counts, not what has passed of it.
    const queue = { hours: 15, endsAt: 7 * HOUR, waiting: [order('a', 4 * 60)], now: 1 * HOUR };
    assert.equal(workTimeLeft(queue), 5 * HOUR);
    assert.equal(workTimeLeft({ ...queue, now: 5 * HOUR }), 9 * HOUR);
    assert.equal(workTimeLeft({ ...queue, now: 8 * HOUR }), 11 * HOUR);
    assert.equal(workTimeLeft({ ...queue, endsAt: null }), 11 * HOUR);
    assert.equal(workTimeLeft({ ...queue, waiting: [order('a', 12 * 60), order('b', 12 * 60)] }), 0);
    const block = (more) => workOrderBlock({ taken: 2, places: 5, left: 4 * HOUR, span: 4 * HOUR, ...more });
    assert.equal(block({}), null);
    assert.equal(block({ span: 4 * HOUR + 1 }), 'long');
    assert.equal(block({ taken: 5 }), 'full');
  });

  // The author, 2.01.2027, on a player's jewels of 39 hours: „kolejka zleceń powinna obowiązywać
  // także na jedno zadanie” and „zmniejszyć jeśli trzeba czas tworzenia odpowiednich produktów”.
  test('one piece of whatever can be made goes into the shortest queue, and an order holds as many as the hours take', () => {
    const { hours } = content.orders;
    for (let level = 1; level <= 200; level += 1) {
      for (const { id, level: from } of content.workshop.rarities) if (from <= level) assert.ok(itemMinutes(id, level, content) <= 12 * 60 && 12 < hours, `${id} at ${level}`);
      for (const gem of content.minerals.filter((mineral) => mineral.kind === 'gem' && mineral.level <= level)) {
        assert.ok(jewelMinutes(gem.rarity, level, content) <= 12 * 60, `a jewel of ${gem.id} at ${level}`);
        assert.ok(setMinutes(gem.id, level, content) <= 12 * 60, `setting ${gem.id} at ${level}`);
      }
    }
    assert.deepEqual(['mythic', 'divine'].map((rarity) => [itemMinutes(rarity, 120, content), jewelMinutes(rarity, 120, content)]), [[480, 480], [720, 720]]);
    for (const limit of [15, 18, 24]) {
      for (const haste of [0, 0.1, 0.35]) {
        for (const [rarity, level] of [['common', 1], ['rare', 7], ['epic', 33], ['divine', 120]]) {
          const fits = (count, minutes) => workSpan(minutes(count, rarity, level, content), haste) <= limit * HOUR;
          const most = piecesWithin({ hours: limit, each: itemMinutes(rarity, level, content), haste });
          for (const minutes of [orderMinutes, jewelOrderMinutes]) assert.deepEqual([fits(most, minutes), fits(most + 1, minutes)], [true, false], `${rarity} at ${level}, ${limit} h, ${haste}`);
        }
      }
    }
  });
});

describe('the queue of orders through the API', () => {
  const { server, call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', TEST_CLOCK: 'on' });
  const start = Date.UTC(2026, 11, 22, 18);
  let cookie;
  let marks = 0;

  beforeEach(async () => {
    ({ cookie } = await signUp('kolejkowa'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kolejkowa', classId: 'warrior', appearance: 'female' } });
    await set('level = 40, xp = 0, time_points = 0');
  });

  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  const rows = async (table) => (await (await db()).prepare(`SELECT * FROM ${table}`).all()).results;
  const at = (minutes) => start + minutes * MINUTE;
  const look = async (minutes) => (await call('GET', '/api/character', { cookie, now: at(minutes) })).data.character;
  const post = (path, body, minutes = 0) => call('POST', path, { cookie, body, now: at(minutes) });
  const mark = () => `order-${(marks += 1).toString().padStart(6, '0')}`;
  const gather = (time, minutes = 0, more = {}) => post('/api/professions/gather', { herbs: ['comfrey'], minutes: time, queue: mark(), ...more }, minutes);
  const queueOf = (character, worker = 0) => character.professions.queue.workers.find((one) => one.worker === worker);
  const herb = (character, id = 'comfrey') => character.herbs.find((one) => one.id === id)?.count ?? 0;
  const collect = (minutes, minigame) => post('/api/professions/queue/collect', minigame ? { minigame } : {}, minutes);
  const avatars = () => set('avatar_at = 1, avatar2_at = 1');

  test('an order behind a work waits, begins as it ends and ends in its own time, with nobody in the game', async () => {
    const first = await gather(60);
    assert.equal(first.status, 201);
    assert.equal(first.data.character.activity.kind, 'herbs');
    assert.deepEqual([queueOf(first.data.character).waiting, queueOf(first.data.character).done], [[], []]);
    const second = await post('/api/professions/mine', { minutes: 120, queue: mark() }, 10);
    assert.equal(second.status, 201);
    const [waiting] = queueOf(second.data.character).waiting;
    assert.deepEqual([waiting.kind, waiting.minutes, waiting.startedAt, waiting.endsAt], ['minerals', 120, at(60), at(180)]);
    assert.equal(second.data.character.activity.kind, 'herbs');
    // A minute after the first ended the second is under way, and the first waits for its report.
    const between = await look(61);
    assert.deepEqual([between.activity.kind, between.activity.startedAt, between.activity.endsAt, between.activity.finished], ['minerals', at(60), at(180), false]);
    assert.deepEqual(queueOf(between).done.map((one) => [one.kind, one.endsAt]), [['herbs', at(60)]]);
    assert.equal(queueOf(between).waiting.length, 0);
    assert.equal(herb(between), 0);
    // The next day both wait for theirs.
    const claimed = await collect(24 * 60);
    assert.equal(claimed.status, 200);
    assert.deepEqual(claimed.data.reports.map((report) => [report.kind, report.minutes]), [['herbs', 60], ['minerals', 120]]);
    const after = claimed.data.character;
    assert.equal(herb(after), claimed.data.reports[0].herbs.find((one) => one.id === 'comfrey').count);
    assert.ok(after.minerals.length > 0);
    assert.equal(after.activity, null);
    assert.deepEqual(queueOf(after).done, []);
    assert.equal(after.xp > 0 || after.level > 40, true);
    // Once and only once.
    assert.equal((await collect(24 * 60)).data.error.code, 'nothing_ended');
    assert.equal((await rows('reports')).length, 2);
    assert.equal((await rows('work_orders')).length, 0);
  });

  test('nobody looks for a day: each order has its own time, whoever looks first', async () => {
    await gather(60);
    await gather(120, 1);
    await gather(180, 2);
    const next = await look(24 * 60);
    assert.deepEqual(queueOf(next).done.map((one) => [one.startedAt, one.endsAt]), [[at(0), at(60)], [at(60), at(180)]]);
    assert.deepEqual([next.activity.startedAt, next.activity.endsAt, next.activity.finished], [at(180), at(360), true]);
  });

  test('two looks at once move the queue once, and two taps of „Odbierz wszystko” give each report once', async () => {
    await gather(60);
    await gather(60, 1);
    await gather(60, 2);
    await Promise.all([look(200), look(200), look(200), collect(200), collect(200)]);
    await collect(200);
    const reports = await rows('reports');
    assert.equal(reports.length, 3);
    assert.equal(new Set(reports.map((report) => report.activity_key)).size, 3);
    const found = reports.reduce((sum, report) => sum + JSON.parse(report.data).herbs.find((one) => one.id === 'comfrey').count, 0);
    assert.equal(herb(await look(200)), found);
    assert.deepEqual([(await rows('work_orders')).length, (await rows('activities')).length], [0, 0]);
  });

  test('an order sent twice is added once', async () => {
    await gather(60);
    const body = { herbs: ['comfrey'], minutes: 60, queue: 'the-very-same' };
    assert.equal((await post('/api/professions/gather', body)).status, 201);
    const again = await post('/api/professions/gather', body);
    assert.deepEqual([again.status, again.data.error.code], [409, 'already_added']);
    assert.equal(queueOf(await look(0)).waiting.length, 1);
    // Also the one that began at once, with the worker free.
    await avatars();
    const own = { herbs: ['comfrey'], minutes: 60, avatar: true, queue: 'began-at-once' };
    assert.equal((await post('/api/professions/gather', own)).status, 201);
    assert.equal((await post('/api/professions/gather', own)).data.error.code, 'already_added');
    assert.equal(queueOf(await look(0), 1).waiting.length, 0);
  });

  test('without the queue asked for, a busy worker refuses as before; an exploration takes no orders behind it', async () => {
    await gather(60);
    assert.equal((await post('/api/professions/gather', { herbs: ['comfrey'], minutes: 60 })).data.error.code, 'busy');
    await post('/api/hunts/cancel', {});
    await post('/api/hunts', { areaId: 'windfalls-edge', minutes: 1 });
    assert.equal((await gather(60)).data.error.code, 'busy');
  });

  test('an order takes its goods as it is added, and gives them back whole when it leaves the queue', async () => {
    await set(`herbs = '{"comfrey":60}', parts = '{"scraps":60}', resources = '{"wood":500,"stone":500,"iron-ore":500}'`);
    await gather(60);
    const brewed = await post('/api/professions/brew', { recipe: 'lesser-healing', count: 10, queue: mark() });
    assert.equal(brewed.status, 201);
    assert.equal(herb(brewed.data.character), 30);
    const crafted = await post('/api/professions/craft', { baseId: 'sword', rarity: 'common', count: 2, queue: mark() });
    assert.equal(crafted.status, 201);
    const left = crafted.data.character;
    assert.ok(left.crafting.parts.find((part) => part.id === 'scraps').count < 60 && left.resources['iron-ore'] < 500);
    const [potions] = queueOf(left).waiting;
    assert.deepEqual([potions.potion.id, potions.count], ['lesser-healing', 10]);
    const removed = await post('/api/professions/queue/remove', { id: potions.id });
    assert.equal(removed.status, 200);
    assert.equal(herb(removed.data.character), 60);
    // The order behind it begins the sooner.
    assert.equal(queueOf(removed.data.character).waiting[0].startedAt, at(60));
    assert.equal((await post('/api/professions/queue/remove', { id: potions.id })).data.error.code, 'order_gone');
    const cleared = await post('/api/professions/queue/remove', { all: true });
    assert.equal(cleared.data.removed, 1);
    assert.equal(cleared.data.character.crafting.parts.find((part) => part.id === 'scraps').count, 60);
    assert.deepEqual([cleared.data.character.resources.wood, cleared.data.character.resources['iron-ore']], [500, 500]);
    // One that began is no longer in the queue.
    await gather(60, 1);
    const { id } = queueOf(await look(1)).waiting[0];
    assert.equal((await post('/api/professions/queue/remove', { id }, 61)).data.error.code, 'order_gone');
  });

  test('three places with the work under way and those waiting for their report; five and eight are bought once each', async () => {
    await gather(60);
    await gather(60);
    assert.equal((await gather(60)).status, 201);
    const full = await gather(60);
    assert.deepEqual([full.status, full.data.error.code, full.data.error.message], [409, 'queue_full', 'Kolejka jest pełna (3 z 3).']);
    // The first ended and waits for its report: it keeps its place.
    assert.equal((await gather(60, 61)).data.error.code, 'queue_full');
    const buy = (step) => post('/api/professions/queue/places', { step });
    assert.equal((await buy(1)).data.error.code, 'not_enough_points');
    await set('system_points = 1200, system_points_paid = 900');
    assert.equal((await buy(2)).data.error.code, 'owned');
    const answers = await Promise.all([buy(1), buy(1)]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
    assert.equal((await buy(1)).data.error.code, 'owned');
    const five = await look(0);
    assert.deepEqual([five.systemPoints, five.professions.queue.places, five.professions.queue.next, five.professions.queue.later], [700, 5, { step: 2, places: 8, hours: 24, price: 500 }, null]);
    assert.equal((await rows('characters'))[0].system_points_paid, 700);
    await gather(60);
    await gather(60);
    assert.equal((await gather(60)).data.error.code, 'queue_full');
    assert.equal((await buy(2)).data.character.professions.queue.places, 8);
    assert.equal((await buy(3)).data.error.code, 'owned');
    assert.deepEqual([(await look(0)).systemPoints, (await look(0)).professions.queue.next], [200, null]);
    for (let more = 0; more < 3; more += 1) assert.equal((await gather(60)).status, 201);
    assert.equal((await gather(60)).data.error.code, 'queue_full');
  });

  test('places bought before the queues had their hours are given back for a week, for what they cost', async () => {
    const day = async (key, hour = 12) => (await db()).prepare('UPDATE work_places SET bought_at = ?').bind(Date.parse(`${key}T${String(hour).padStart(2, '0')}:00:00Z`)).run();
    const back = () => post('/api/professions/queue/places/return', {}, BACK);
    const BACK = (Date.parse('2026-12-29T12:00:00Z') - start) / 60000;
    const givenOn = async (key) => (await look((Date.parse(key) - start) / 60000)).professions.queue.returns;
    assert.deepEqual([(await back()).data.error.code, await givenOn('2026-12-29T12:00:00Z')], ['no_return', null]);
    // 700 won and 500 of a pack: the first step takes the won ones alone,
    // the second the rest of them and some of the pack's.
    await set('system_points = 1200, system_points_paid = 500');
    await post('/api/professions/queue/places', { step: 1 });
    await post('/api/professions/queue/places', { step: 2 });
    const [{ id }] = await rows('characters');
    await (await db()).prepare(`INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at) VALUES ('p1', 1, ?, 'ps_500', 500, 1199, 'PLN', 'fake', 'paid', '{}', 0)`).bind(id).run();
    for (let more = 0; more < 5; more += 1) await gather(60);
    // Bought after the hours came: nothing to give back.
    await day('2026-12-23');
    assert.deepEqual([(await back()).data.error.code, await givenOn('2026-12-29T12:00:00Z')], ['no_return', null]);
    await day('2026-12-22');
    assert.deepEqual(await givenOn('2026-12-29T12:00:00Z'), { points: 1000, places: 3, hours: 15, endsAt: Date.parse('2026-12-30T23:00:00Z') });
    assert.equal((await givenOn('2026-12-30T22:59:00Z')).points, 1000);
    assert.equal(await givenOn('2026-12-30T23:01:00Z'), null);
    const answers = await Promise.all([back(), back()]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
    const { data } = answers.find((answer) => answer.status === 200);
    assert.deepEqual([data.returned, data.character.systemPoints], [{ points: 1000 }, 1200]);
    const { queue } = data.character.professions;
    assert.deepEqual([queue.places, queue.hours, queue.next.step, queue.returns], [3, 15, 1, null]);
    // The pack's points are whole again, so it can be given back itself.
    assert.equal((await rows('characters'))[0].system_points_paid, 500);
    assert.equal((await rows('work_places')).length, 0);
    assert.equal((await back()).data.error.code, 'no_return');
  });

  test('a queue is set 15 hours ahead at most with three places, 18 with five and 24 with eight, the work under way counted', async () => {
    await gather(720);
    assert.deepEqual([queueOf(await look(0)).left, (await look(0)).professions.queue.hours], [3 * HOUR, 15]);
    const long = await gather(240);
    assert.deepEqual([long.status, long.data.error.code], [409, 'queue_too_long']);
    assert.match(long.data.error.message, /najwyżej 15 h/);
    assert.equal((await gather(180)).status, 201);
    assert.equal((await gather(30)).data.error.code, 'queue_too_long');
    await set('system_points = 1000');
    await post('/api/professions/queue/places', { step: 1 });
    assert.deepEqual([queueOf(await look(0)).left, (await look(0)).professions.queue.hours], [3 * HOUR, 18]);
    await post('/api/professions/queue/places', { step: 2 });
    assert.deepEqual([queueOf(await look(0)).left, (await look(0)).professions.queue.hours], [9 * HOUR, 24]);
    // Two hours on there are two more to set.
    assert.equal(queueOf(await look(120)).left, 11 * HOUR);
  });

  test('one order alone keeps to the same hours, of the character and of its Awatar', async () => {
    await avatars();
    await set(`professions = '{"crafting":{"level":51,"xp":0},"jewelcrafting":{"level":51,"xp":0}}', parts = '{"scraps":9999}', resources = '{"wood":99999,"stone":99999,"iron-ore":99999}', minerals = '{"quartz":999,"silver-ore":99999}'`);
    const items = (count, more) => post('/api/professions/craft', { baseId: 'sword', rarity: 'common', count, ...more });
    const jewels = (count, more) => post('/api/professions/jewel', { baseId: 'ring', rarity: 'common', count, ...more });
    // A quarter of an hour each: sixty of them in 15 hours.
    for (const [make, more] of [[items, {}], [jewels, { avatar: true }], [jewels, { avatar: 2 }]]) {
      const long = await make(61, more);
      assert.deepEqual([long.status, long.data.error?.code, long.data.error?.message], [409, 'queue_too_long', 'Cała kolejka może trwać najwyżej 15 h. Wybierz krótszą pracę.']);
      assert.equal((await make(60, more)).status, 201);
    }
    const [item, jewel] = [(await look(0)).activity, (await look(0)).professions.avatar.activity];
    assert.deepEqual([item, jewel].map((work) => [work.kind, work.count, work.minutes]), [['items', 60, 900], ['jewels', 60, 900]]);
  });

  test('a queue set longer before stays as it is, and takes an order again once it is short enough', async () => {
    await gather(720);
    await gather(180);
    // As the queue of 0.8.57 let it: 24 hours of waiting orders.
    await (await db()).prepare('UPDATE work_orders SET minutes = 1440, span = ?').bind(24 * HOUR).run();
    const own = queueOf(await look(0));
    assert.deepEqual([own.waiting.length, own.waiting[0].span, own.left], [1, 24 * HOUR, 0]);
    assert.equal((await gather(30)).data.error.code, 'queue_too_long');
    // The long one is under way with 14 hours of it left.
    assert.equal((await gather(60, 22 * 60)).status, 201);
  });

  test('the character and each Awatar have queues of their own', async () => {
    await avatars();
    for (const avatar of [false, true, 2]) for (let one = 0; one < 3; one += 1) assert.equal((await gather(60, 0, avatar && { avatar })).status, 201);
    const now = await look(0);
    assert.deepEqual(now.professions.queue.workers.map((one) => [one.worker, one.waiting.length]), [[0, 2], [1, 2], [2, 2]]);
    const claimed = await collect(600);
    assert.equal(claimed.data.reports.length, 9);
    assert.deepEqual(claimed.data.reports.map((report) => report.avatar ?? 0), [0, 0, 0, true, true, true, 2, 2, 2]);
    // An Awatar's work gives half of the XP (avatar.share).
    const [own, , , theirs] = claimed.data.reports;
    assert.equal(theirs.summary.xp, Math.round(own.summary.xp * content.avatar.share));
  });

  test('works of several workers with one very start are told apart', async () => {
    await avatars();
    await gather(60);
    await gather(60);
    await gather(60, 0, { avatar: true });
    await gather(60, 0, { avatar: true });
    await collect(61);
    const left = await look(61);
    assert.deepEqual([queueOf(left).done.length, queueOf(left, 1).done.length], [0, 0]);
    assert.equal((await rows('reports')).length, 2);
    assert.equal((await collect(121)).data.reports.length, 2);
  });

  test('an order skipped to the very start of the one before it has a report of its own', async () => {
    await set('time_points = 500');
    await gather(60);
    await gather(60);
    // The first ended to the minute; the second, begun then, skips an hour less the slack.
    await look(60);
    assert.equal((await post('/api/time/skip', { target: 'activity', minutes: 59 }, 60)).status, 200);
    await (await db()).prepare('UPDATE activities SET started_at = ?, ends_at = ?').bind(at(0), at(60)).run();
    const claimed = await collect(61);
    assert.equal(claimed.data.reports.length, 2);
  });

  test('Punkty Czasu shorten the work under way, and the next begins right after it', async () => {
    await set('time_points = 500');
    await gather(60);
    await gather(120);
    const skipped = await post('/api/time/skip', { target: 'activity' }, 10);
    assert.equal(skipped.data.spent, 50);
    const { activity } = skipped.data.character;
    assert.deepEqual([activity.minutes, activity.finished], [120, false]);
    assert.ok(activity.startedAt <= at(10) && activity.startedAt > at(9));
    assert.equal(queueOf(skipped.data.character).done.length, 1);
  });

  test("the character's work called back stops its queue until „Wznów”, so it can go on an exploration", async () => {
    await gather(60);
    await gather(120);
    const back = await post('/api/hunts/cancel', {}, 5);
    assert.equal(back.status, 200);
    assert.equal(back.data.character.activity, null);
    assert.deepEqual(queueOf(back.data.character).waiting.map((one) => [one.minutes, one.startedAt]), [[120, null]]);
    // Hours later nothing has begun by itself.
    assert.equal((await look(300)).activity, null);
    assert.equal((await post('/api/hunts', { areaId: 'windfalls-edge', minutes: 1 }, 300)).status, 201);
    assert.equal((await post('/api/professions/queue/resume', {}, 300)).data.error.code, 'busy');
    await post('/api/hunts/cancel', {}, 300);
    // Another order goes behind the one that stands.
    assert.equal(queueOf((await gather(60, 301)).data.character).waiting.length, 2);
    const on = await post('/api/professions/queue/resume', {}, 302);
    assert.deepEqual([on.data.character.activity.minutes, on.data.character.activity.startedAt], [120, at(302)]);
    assert.deepEqual(queueOf(on.data.character).waiting.map((one) => one.startedAt), [at(422)]);
    assert.equal((await post('/api/professions/queue/resume', {}, 302)).status, 409);
  });

  test("an Awatar's work called back gives its place to the next order at once", async () => {
    await avatars();
    await gather(60, 0, { avatar: true });
    await gather(120, 0, { avatar: true });
    const back = await post('/api/avatar/cancel', {}, 5);
    const { activity } = back.data.character.professions.avatar;
    assert.deepEqual([activity.minutes, activity.startedAt], [120, at(5)]);
    assert.equal(queueOf(back.data.character, 1).waiting.length, 0);
  });

  test('an order behind a work that ended, its report still waiting, begins as it is added', async () => {
    await gather(60);
    const added = await gather(120, 200);
    assert.equal(added.status, 201);
    assert.deepEqual([added.data.character.activity.minutes, added.data.character.activity.startedAt], [120, at(200)]);
    assert.equal(queueOf(added.data.character).done.length, 1);
  });

  test('one mini-game for all: its hits raise each of them, and it is begun once', async () => {
    await gather(60);
    await post('/api/professions/mine', { minutes: 60, queue: mark() });
    assert.equal((await post('/api/minigame', { all: true }, 30)).data.error.code, 'no_minigame');
    const { minigame } = (await post('/api/minigame', { all: true }, 200)).data;
    assert.deepEqual([minigame.kind, minigame.at, minigame.works, minigame.bonus], ['herbs', at(200), 2, content.orders.game.bonus]);
    assert.ok(minigame.text.includes(content.minigame.kinds.herbs.button));
    assert.equal((await post('/api/minigame', { all: true }, 201)).data.minigame.at, at(200));
    const [row] = await rows('work_orders');
    const { period, zones } = minigameChallenge(row.seed, content);
    assert.deepEqual(minigame.zones, zones);
    const pause = content.minigame.pause;
    const taps = [zones[0].center * (period / 2), period - zones[1].center * (period / 2), period + zones[2].center * (period / 2)].map((tap, index) => Math.round(tap) + index * pause);
    const claimed = await collect(201, { taps, pause });
    assert.deepEqual(claimed.data.reports.map((report) => report.minigame.hits), [3, 3]);
    assert.ok(claimed.data.reports[1].system[0].includes('+20%'));
  });

  test('a gem goes from the queue into a worn item, once, and that item waits for no other', async () => {
    const item = generateItem({ baseId: 'sword', level: 25, rarityId: 'rare' }, createRng('queue-sword'), content);
    await set(`professions = '{"jewelcrafting":{"level":60,"xp":0}}', minerals = '{"quartz":5,"agate":5}'`);
    const { id } = (await rows('characters'))[0];
    await (await db()).prepare("DELETE FROM items WHERE slot = 'weapon'").run();
    const { meta } = await (await db()).prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0)").bind(id, JSON.stringify(item)).run();
    await gather(60);
    const setting = { set: true, itemId: meta.last_row_id, gem: 'quartz' };
    const added = await post('/api/professions/jewel', { ...setting, queue: mark() });
    assert.equal(added.status, 201);
    assert.equal(queueOf(added.data.character).waiting[0].set.gem, content.mineralsById.quartz.name);
    assert.equal((await post('/api/professions/jewel', { ...setting, gem: 'agate', queue: mark() })).data.error.code, 'setting_under_way');
    const claimed = await collect(600);
    assert.equal(claimed.data.reports.length, 2);
    assert.equal(claimed.data.character.equipment.weapon.gem.id, 'quartz');
    assert.equal(claimed.data.character.minerals.find((one) => one.id === 'quartz').count, 4);
  });

  test('the minute moves a queue nobody looks at, and the notice of the phone waits for its last order', async () => {
    await gather(60);
    await gather(60);
    await server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at(61)) });
    const [going] = await rows('activities');
    assert.deepEqual([going.started_at, going.ends_at], [at(60), at(120)]);
    assert.equal((await rows('work_orders')).filter((order) => order.started_at !== null).length, 1);
  });

  test('a removed character takes its queue and its places with it', async () => {
    await set('system_points = 500');
    await gather(60);
    await gather(60);
    await post('/api/professions/queue/places', { step: 1 });
    const { id } = (await rows('characters'))[0];
    await (await db()).prepare('INSERT INTO work_places (character_id, step, bought_at) VALUES (?, 2, 0)').bind(id).run();
    const gone = await call('DELETE', '/api/character', { cookie, body: { name: 'Kolejkowa' }, now: at(1) });
    assert.equal(gone.status, 200, JSON.stringify(gone.data));
    assert.deepEqual([(await rows('work_orders')).length, (await rows('work_places')).length], [0, 0]);
  });
});
