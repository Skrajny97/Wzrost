// A Kultywacja among the orders of the queue in the Profesje (DECISIONS.md,
// „Kultywacja w kolejce zleceń (29.12.2026)”; the author: „Kultywacja powinna
// móc też być kolejkowana w zleceniach”): through the API one behind a work
// and works behind one, each begun as the one before it ends; what it gives
// counted as it begins; one that would give nothing at all let out of the
// queue; one of the character and its Awatary with any at a time, that one
// with as many as it likes; „Odbierz wszystko”, two claims and two changes
// at once; „Przerwij”, „Wznów”, Punkty Czasu, the places and the hours; a
// character without the Profesje. The phone's notice: push.test.js.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { cultivationKept, cultivationProgress, cultivationRate, gainXp, newestArea, xpToLevel, xpToNext } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const LEVEL = 104;
const CLASS_LEVEL = 124;
const TOP = content.balance.cultivation.maxLevel;
const kept = (minutes, classLevel = CLASS_LEVEL, level = 0) => cultivationKept(cultivationRate(classLevel, content, level), minutes);

describe('a Kultywacja in the queue of orders', () => {
  const { server, call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', TEST_CLOCK: 'on' });
  const start = Date.UTC(2026, 11, 29, 18);
  let cookie;
  let marks = 0;

  beforeEach(async () => {
    ({ cookie } = await signUp('mniszka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Mniszka', classId: 'warrior', appearance: 'female' } });
    await set(`level = ${LEVEL}, xp = 0, class_level = ${CLASS_LEVEL}, time_points = 0`);
  });

  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  const rows = async (table) => (await (await db()).prepare(`SELECT * FROM ${table}`).all()).results;
  const own = async () => (await rows('characters'))[0];
  const at = (minutes) => start + minutes * MINUTE;
  const post = (path, body, minutes = 0) => call('POST', path, { cookie, body, now: at(minutes) });
  const look = async (minutes) => (await call('GET', '/api/character', { cookie, now: at(minutes) })).data.character;
  const mark = () => `order-${(marks += 1).toString().padStart(6, '0')}`;
  const meditate = (time, minutes = 0, more = {}) => post('/api/cultivation', { minutes: time, queue: mark(), ...more }, minutes);
  const gather = (time, minutes = 0, more = {}) => post('/api/professions/gather', { herbs: ['comfrey'], minutes: time, queue: mark(), ...more }, minutes);
  const collect = (minutes, minigame) => post('/api/professions/queue/collect', minigame ? { minigame } : {}, minutes);
  const queueOf = (character, worker = 0) => character.professions.queue.workers.find((one) => one.worker === worker);
  const times = (list) => list.map((one) => [one.kind, one.minutes, one.startedAt, one.endsAt]);
  const avatars = () => set('avatar_at = 1, avatar2_at = 1');
  const minuteRound = (minutes) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at(minutes)) });
  const refused = (answer, code, message) => assert.deepEqual([answer.status, answer.data.error?.code, answer.data.error?.message], [409, code, message]);

  test('it waits behind a work and works wait behind it, each begun as the one before it ends, with nobody in the game', async () => {
    await gather(60);
    const added = await meditate(120, 5);
    assert.equal(added.status, 201, JSON.stringify(added.data));
    assert.deepEqual(times(queueOf(added.data.character).waiting), [['cultivation', 120, at(60), at(180)]]);
    assert.equal(queueOf(added.data.character).waiting[0].placeName, 'Kultywacja');
    assert.equal(added.data.character.activity.kind, 'herbs');
    await gather(30, 6);
    // Under way at its turn, the first waiting for its report.
    const between = await look(100);
    assert.deepEqual(times([between.activity]), [['cultivation', 120, at(60), at(180)]]);
    assert.deepEqual([between.cultivation.running.xp, between.cultivation.running.cultivationXp], [kept(120), 120]);
    assert.deepEqual([queueOf(between).done.length, queueOf(between).waiting.length], [1, 1]);
    // The next day all of them, each with its own time and its own report.
    const next = await look(24 * 60);
    assert.deepEqual(times([...queueOf(next).done, next.activity]), [['herbs', 60, at(0), at(60)], ['cultivation', 120, at(60), at(180)], ['herbs', 30, at(180), at(210)]]);
    const { data } = await collect(24 * 60);
    assert.deepEqual(data.reports.map((report) => [report.kind, report.minutes]), [['herbs', 60], ['cultivation', 120], ['herbs', 30]]);
    assert.deepEqual(data.reports[1].cultivation, { xp: 120, levelBefore: 0, levelAfter: 0, bonus: 0, work: 0 });
    assert.equal(data.reports[1].xp, kept(120));
    assert.equal((await own()).cultivation_xp, 120);
    assert.deepEqual([(await rows('reports')).length, (await rows('work_orders')).length, (await rows('activities')).length], [3, 0, 0]);
    // In the Dziennik it stands by itself.
    const listed = (await call('GET', '/api/reports', { cookie })).data.reports.filter((report) => report.kind === 'cultivation');
    assert.deepEqual(listed.map((report) => [report.minutes, report.cultivation.xp]), [[120, 120]]);
  });

  test('works wait behind one under way, and several go one after another; without the queue asked for it refuses as before', async () => {
    assert.equal((await meditate(60)).status, 201);
    const more = await meditate(60, 1);
    assert.equal(more.status, 201, JSON.stringify(more.data));
    assert.equal((await gather(60, 2)).status, 201);
    assert.deepEqual(times(queueOf(await look(3)).waiting), [['cultivation', 60, at(60), at(120)], ['herbs', 60, at(120), at(180)]]);
    refused(await post('/api/cultivation', { minutes: 60 }, 3), 'busy', 'Postać medytuje. Poczekaj na koniec Kultywacji.');
    refused(await post('/api/professions/gather', { herbs: ['comfrey'], minutes: 60 }, 3), 'busy', 'Postać medytuje. Poczekaj na koniec Kultywacji.');
    // Sent twice after a lost answer, it is added once, also the one begun at once.
    await set('avatar_at = 1');
    const twice = { minutes: 10, queue: 'the-very-same' };
    await call('DELETE', '/api/nothing', { cookie });
    assert.equal((await post('/api/professions/queue/remove', { all: true }, 4)).status, 200);
    assert.equal((await post('/api/cultivation', twice, 4)).status, 201);
    refused(await post('/api/cultivation', twice, 4), 'already_added', 'To zlecenie jest już w kolejce.');
    assert.equal(queueOf(await look(4)).waiting.length, 1);
    // On an exploration it takes no orders behind it, as no work does.
    await post('/api/professions/queue/remove', { all: true }, 4);
    await post('/api/hunts/cancel', {}, 4);
    await post('/api/hunts', { areaId: 'windfalls-edge', minutes: 1 }, 4);
    refused(await meditate(60, 4), 'busy', 'Postać jest na wyprawie. Poczekaj na jej koniec.');
  });

  test('what it gives is counted as it begins, by the class and the Kultywacja of then; the claim stops at the class as it is then', async () => {
    await gather(60);
    await meditate(480, 1);
    const [order] = (await rows('work_orders')).filter((one) => one.kind === 'cultivation');
    // Counted already as it is added, for the version before, which begins it as it finds it.
    assert.deepEqual([JSON.parse(order.options).xp, order.region_id], [kept(480), newestArea(CLASS_LEVEL, content).id]);
    await set('class_level = 200, cultivation_level = 12');
    await look(61);
    const [begun] = await rows('activities');
    const options = JSON.parse(begun.options);
    assert.deepEqual([options.xp, options.levels, begun.region_id], [kept(480, 200, 12), { level: LEVEL, classLevel: 200 }, newestArea(200, content).id]);
    assert.notEqual(kept(480, 200, 12), kept(480));
    // Nothing of what comes after its start changes it but the class at the claim.
    await set(`class_level = ${LEVEL + 1}, cultivation_level = 20`);
    const { data } = await collect(24 * 60);
    const report = data.reports.at(-1);
    const [before] = data.reports;
    assert.equal(report.full, kept(480, 200, 12));
    assert.equal(report.capped, true);
    assert.equal(report.xp, xpToLevel(LEVEL, before.summary.xp, LEVEL + 1, content));
    const { level, xp } = await own();
    assert.deepEqual([level, xp], [LEVEL + 1, 0]);
  });

  test('of several the page counts each after those before it, and shows no more than they will give', async () => {
    // So near to its class that eight hours bring it there.
    await set(`level = ${CLASS_LEVEL - 1}, xp = ${xpToNext(CLASS_LEVEL - 1, content) - 5000}, cultivation_level = 3`);
    const first = await meditate(480);
    const { plan, running, avatarPlan } = first.data.character.cultivation;
    assert.deepEqual([running.xp, running.level, running.capped, running.from], [5000, CLASS_LEVEL, true, undefined]);
    assert.deepEqual(plan.from, { level: CLASS_LEVEL, cultivationLevel: cultivationProgress({ level: 3, xp: 0 }, 480, content).level });
    assert.deepEqual([plan.open, plan.possible, plan.cap], [false, true, 0]);
    // At the pace of the level the Kultywacja has till they are claimed.
    assert.equal(plan.factor, content.balance.cultivation.xpFactor * (1 + 3 * content.balance.cultivation.meditationBonus));
    const eight = plan.lengths.at(-1);
    const grown = cultivationProgress({ level: 3, xp: 0 }, 960, content);
    assert.deepEqual([eight.xp, eight.level, eight.cultivationLevel], [0, CLASS_LEVEL, grown.level]);
    assert.equal(avatarPlan, undefined);
    // The second one under way: what it gives comes after the first, still to be claimed.
    await meditate(420, 1);
    const later = (await look(500)).cultivation;
    assert.deepEqual([later.running.xp, later.running.cultivationLevel, later.running.from.level], [0, cultivationProgress({ level: 3, xp: 0 }, 900, content).level, CLASS_LEVEL]);
    const { data } = await collect(24 * 60);
    assert.deepEqual(data.reports.map((report) => [report.xp, report.summary.levelAfter]), [[5000, CLASS_LEVEL], [0, CLASS_LEVEL]]);
    const after = cultivationProgress({ level: 3, xp: 0 }, 900, content);
    assert.deepEqual([(await own()).cultivation_level, (await own()).cultivation_xp], [after.level, after.xp]);
  });

  test('one that would give nothing at all as its turn comes leaves the queue, and the next begins in its place', async () => {
    await gather(60);
    await meditate(60, 1);
    await gather(30, 2);
    // Meanwhile the character caught its class up, and the Kultywacja is at its top.
    await set(`level = ${CLASS_LEVEL}, cultivation_level = ${TOP}`);
    const next = await look(61);
    assert.deepEqual(times([next.activity]), [['herbs', 30, at(60), at(90)]]);
    assert.deepEqual([queueOf(next).done.length, queueOf(next).waiting.length], [1, 0]);
    refused(await meditate(60, 61), 'nothing_to_gain', 'Twoja postać dogoniła klasę, a Kultywacja ma najwyższy poziom: medytacja nic teraz nie da.');
    assert.deepEqual((await collect(200)).data.reports.map((report) => report.kind), ['herbs', 'herbs']);
    // The last of a queue: the work before it waits for its report in its place, as the last one does.
    await set(`level = ${LEVEL}, cultivation_level = 0`);
    await gather(60, 200);
    await meditate(60, 201);
    await set(`level = ${CLASS_LEVEL}, cultivation_level = ${TOP}`);
    const alone = await look(300);
    assert.deepEqual([alone.activity.kind, alone.activity.finished, queueOf(alone).done.length, queueOf(alone).waiting.length], ['herbs', true, 0, 0]);
    assert.equal((await rows('work_orders')).length, 0);
    // And in a queue that stands, at „Wznów”.
    await collect(300);
    await set(`level = ${LEVEL}, cultivation_level = 0`);
    await gather(60, 300);
    await meditate(60, 301);
    await gather(20, 302);
    await post('/api/hunts/cancel', {}, 303);
    await set(`level = ${CLASS_LEVEL}, cultivation_level = ${TOP}`);
    const on = await post('/api/professions/queue/resume', {}, 310);
    assert.deepEqual(times([on.data.character.activity]), [['herbs', 20, at(310), at(330)]]);
    assert.equal((await rows('work_orders')).length, 0);
  });

  test('while one has any, meditating or in its queue, nobody else begins or orders one, and the game says who has it', async () => {
    await avatars();
    const texts = content.avatar.texts;
    const second = content.avatar.second.texts;
    // The character's, waiting behind its work.
    await gather(60);
    await meditate(60, 1);
    await gather(60, 1, { avatar: true });
    const words = 'Twoja postać ma już Kultywację w kolejce. Dopóki jej nie skończy, nikt inny nie może medytować.';
    refused(await meditate(60, 2, { avatar: true }), 'busy', words);
    refused(await meditate(60, 2, { avatar: 2 }), 'busy', words);
    refused(await post('/api/cultivation', { minutes: 60, avatar: 2 }, 2), 'busy', words);
    const seen = (await look(2)).cultivation;
    assert.deepEqual([Boolean(seen.plan), seen.avatarPlan, seen.running], [true, undefined, undefined]);
    // Under way, and then not claimed yet while its queue goes on.
    refused(await meditate(60, 61, { avatar: true }), 'busy', 'Twoja postać już medytuje. Naraz może trwać tylko jedna Kultywacja.');
    await gather(60, 62);
    refused(await meditate(60, 130, { avatar: true }), 'claim_first', 'Postać skończyła Kultywację. Najpierw odbierz jej raport.');
    await collect(130);
    // The first Awatar's: neither the character nor the second one.
    await gather(60, 130, { avatar: true });
    assert.equal((await meditate(60, 131, { avatar: true })).status, 201);
    assert.equal((await meditate(60, 131, { avatar: true })).status, 201);
    assert.equal(texts.cultivationQueued[0], 'Awatar Systemu ma już Kultywację w kolejce. Dopóki jej nie skończy, nikt inny nie może medytować.');
    refused(await meditate(60, 132), 'busy', texts.cultivationQueued[0]);
    refused(await meditate(60, 132, { avatar: 2 }), 'busy', texts.cultivationQueued[0]);
    const theirs = (await look(132)).cultivation;
    assert.deepEqual([theirs.plan, Boolean(theirs.avatarPlan), theirs.running], [undefined, true, undefined]);
    // The first of its two ended and the second goes on.
    refused(await meditate(60, 260), 'busy', texts.cultivationTaken[0]);
    refused(await meditate(60, 400), 'claim_first', texts.meditated[0]);
    await collect(400);
    assert.equal((await meditate(60, 400, { avatar: 2 })).status, 201);
    await gather(60, 401, { avatar: 2 });
    refused(await meditate(60, 470), 'claim_first', second.meditated[0]);
    assert.equal((await meditate(60, 470, { avatar: 2 })).status, 201);
    refused(await meditate(60, 470), 'busy', second.cultivationQueued[0]);
  });

  test('of an order of the character and a start of an Awatar at once one gets through, and of two orders with one mark one', async () => {
    await avatars();
    await gather(60);
    const answers = await Promise.all([meditate(60, 1), meditate(60, 1, { avatar: true }), meditate(60, 1, { avatar: 2 })]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [201, 409, 409]);
    const having = [...(await rows('work_orders')), ...(await rows('avatar_activities')), ...(await rows('avatar2_activities'))].filter((one) => one.kind === 'cultivation');
    assert.equal(having.length, 1);
    // The same for the one that has it: both orders wait, or one of them is asked to try again.
    const same = { minutes: 20, queue: 'one-and-the-same' };
    const { kind } = having[0].worker === undefined ? { kind: 'avatar' } : { kind: 'character' };
    const body = kind === 'character' ? same : { ...same, avatar: (await rows('avatar_activities')).length > 0 ? true : 2 };
    const twice = await Promise.all([post('/api/cultivation', body, 2), post('/api/cultivation', body, 2)]);
    assert.deepEqual(twice.map((answer) => answer.status).sort(), [201, 409]);
  });

  test('two looks and two taps of „Odbierz wszystko” at once give each report once, and the XP of each once', async () => {
    await avatars();
    await meditate(60);
    await gather(60, 1);
    await meditate(60, 2);
    await gather(60, 2, { avatar: true });
    await Promise.all([look(200), look(200), collect(200), collect(200), post('/api/hunts/claim', {}, 200)]);
    await collect(200);
    const reports = await rows('reports');
    assert.deepEqual(reports.map((report) => report.kind).sort(), ['cultivation', 'cultivation', 'herbs', 'herbs']);
    assert.equal(new Set(reports.map((report) => report.activity_key)).size, 4);
    const row = await own();
    assert.equal(row.cultivation_xp, 120);
    const gained = reports.reduce((sum, report) => sum + JSON.parse(report.data).summary.xp, 0);
    const { level, xp } = gainXp(LEVEL, 0, gained, (one) => xpToNext(one, content), content.balance.progression.maxLevel);
    assert.deepEqual([row.level, row.xp], [level, xp]);
    assert.equal((await rows('work_orders')).length + (await rows('activities')).length + (await rows('avatar_activities')).length, 0);
  });

  test('one that begins as it is taken out of the queue is either under way or gone, never both', async () => {
    for (const round of [0, 1, 2]) {
      const from = round * 1000;
      await gather(60, from);
      await meditate(60, from + 1);
      const { id } = queueOf(await look(from + 2)).waiting[0];
      const [removed] = await Promise.all([post('/api/professions/queue/remove', { id }, from + 60), look(from + 60), minuteRound(from + 60)]);
      const seen = await look(from + 61);
      const here = [seen.activity, ...queueOf(seen).done, ...queueOf(seen).waiting].filter((one) => one?.kind === 'cultivation');
      assert.equal(here.length, removed.status === 200 ? 0 : 1, `${removed.status} ${JSON.stringify(removed.data.error)}`);
      // Out of the queue before its turn, it is simply gone.
      if (removed.status !== 200) assert.ok(['order_gone', 'character_changed'].includes(removed.data.error.code));
      await collect(from + 900);
      assert.equal((await rows('work_orders')).length + (await rows('activities')).length, 0);
    }
    // What it took, for it took nothing, is no worry of the bag's.
    await gather(60, 5000);
    await meditate(60, 5001);
    const { id } = queueOf(await look(5002)).waiting[0];
    const { data } = await post('/api/professions/queue/remove', { id }, 5002);
    assert.deepEqual([data.removed, queueOf(data.character).waiting], [1, []]);
  });

  test("„Przerwij” stops the character's queue till „Wznów”, and an Awatar goes on with its next order", async () => {
    await avatars();
    await meditate(60);
    await gather(30, 1);
    const back = await post('/api/hunts/cancel', {}, 5);
    assert.deepEqual([back.status, back.data.character.activity], [200, null]);
    assert.deepEqual(times(queueOf(back.data.character).waiting), [['herbs', 30, null, null]]);
    // Interrupted, it gives nothing. Another one goes behind the queue that stands.
    assert.equal((await own()).cultivation_xp, 0);
    const added = await meditate(60, 6);
    assert.deepEqual([added.data.character.activity, times(queueOf(added.data.character).waiting).length], [null, 2]);
    const on = await post('/api/professions/queue/resume', {}, 10);
    assert.deepEqual(times([on.data.character.activity, ...queueOf(on.data.character).waiting]), [['herbs', 30, at(10), at(40)], ['cultivation', 60, at(40), at(100)]]);
    await post('/api/professions/queue/remove', { all: true }, 11);
    // The Awatar's: a Kultywacja called back gives its place to the next, and so does a work before one.
    await meditate(60, 12, { avatar: true });
    await gather(30, 12, { avatar: true });
    await meditate(40, 12, { avatar: true });
    const theirs = (await post('/api/avatar/cancel', {}, 15)).data.character;
    assert.deepEqual(times([theirs.professions.avatar.activity]), [['herbs', 30, at(15), at(45)]]);
    const last = (await post('/api/avatar/cancel', {}, 16)).data.character;
    assert.deepEqual(times([last.professions.avatar.activity]), [['cultivation', 40, at(16), at(56)]]);
    assert.equal(JSON.parse((await rows('avatar_activities'))[0].options).xp, Math.round(kept(40) * content.avatar.cultivationShare));
  });

  test('Punkty Czasu shorten it, and the next begins right after', async () => {
    await set('time_points = 500');
    await meditate(60);
    await meditate(120, 1);
    const skipped = await post('/api/time/skip', { target: 'activity' }, 10);
    assert.equal(skipped.data.spent, 50);
    const { activity } = skipped.data.character;
    assert.deepEqual([activity.kind, activity.minutes, activity.finished], ['cultivation', 120, false]);
    assert.ok(activity.startedAt <= at(10) && activity.startedAt > at(9));
    // Both of them count their minutes whole.
    await collect(24 * 60);
    assert.equal((await own()).cultivation_xp, 180);
  });

  test('it takes a place and its hours, as a work does', async () => {
    await meditate(480);
    assert.equal(queueOf(await look(0)).left, 7 * HOUR);
    const long = await meditate(430);
    refused(long, 'queue_too_long', 'Cała kolejka może trwać najwyżej 15 h. Wybierz krótszą Kultywację.');
    assert.equal((await meditate(400)).status, 201);
    assert.equal((await gather(20)).status, 201);
    refused(await meditate(10), 'queue_full', 'Kolejka jest pełna (3 z 3).');
    // Ended and not claimed yet, it keeps its place.
    refused(await meditate(10, 481), 'queue_full', 'Kolejka jest pełna (3 z 3).');
    await set('system_points = 500');
    await post('/api/professions/queue/places', { step: 1 }, 481);
    assert.equal((await meditate(10, 481)).status, 201);
  });

  test('added behind one that ended, its report still waiting, an order begins as it is added', async () => {
    await meditate(60);
    const added = await gather(30, 200);
    assert.equal(added.status, 201, JSON.stringify(added.data));
    assert.deepEqual(times([added.data.character.activity]), [['herbs', 30, at(200), at(230)]]);
    assert.deepEqual(times(queueOf(added.data.character).done), [['cultivation', 60, at(0), at(60)]]);
    // It waits for its report there, and the one under way keeps going.
    assert.deepEqual((await collect(201)).data.reports.map((report) => report.kind), ['cultivation']);
    assert.equal((await look(201)).activity.kind, 'herbs');
  });

  test('the minute moves a queue nobody looks at', async () => {
    await gather(60);
    await meditate(60);
    await meditate(60);
    await minuteRound(61);
    let [going] = await rows('activities');
    assert.deepEqual([going.kind, going.started_at, going.ends_at], ['cultivation', at(60), at(120)]);
    await minuteRound(121);
    [going] = await rows('activities');
    assert.deepEqual([going.kind, going.started_at, going.ends_at], ['cultivation', at(120), at(180)]);
    assert.equal((await rows('work_orders')).filter((order) => order.started_at !== null).length, 2);
  });

  test('the minute reaches a queue past any number of those that stand behind an exploration not claimed yet', async () => {
    // As many others as one minute moves, all read before this one, each called back from its work, out exploring and back,
    // its report still waiting.
    const database = await db();
    const { id } = await own();
    const columns = (await database.prepare("SELECT name FROM pragma_table_info('characters')").all()).results.map(({ name }) => name);
    const other = { id: 'id - ?1', name: "name || ?1", name_key: "name_key || ?1", role: "'spare-' || ?1" };
    for (let n = 1; n <= 25; n += 1) {
      await database.prepare(`INSERT INTO characters (${columns.join(', ')}) SELECT ${columns.map((name) => other[name] ?? name).join(', ')} FROM characters WHERE id = ${id}`).bind(n).run();
      await database.prepare("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start) VALUES (?, 'hunt', 'windfalls-edge', 1, ?, ?, 'x', 100)").bind(id - n, at(-10), at(-9)).run();
      await database.prepare("INSERT INTO work_orders (character_id, worker, kind, region_id, minutes, span, seed, added_at) VALUES (?, 0, 'minerals', 'system-mine', 60, ?, 'y', ?)").bind(id - n, HOUR, at(-20)).run();
    }
    await meditate(60);
    await gather(60, 1);
    await minuteRound(61);
    const going = (await rows('activities')).find((one) => one.character_id === id);
    assert.deepEqual([going.kind, going.started_at], ['herbs', at(60)]);
    // Theirs stand as they stood.
    assert.equal((await rows('activities')).filter((one) => one.kind === 'hunt').length, 25);
    assert.equal((await rows('work_orders')).filter((order) => order.kind === 'minerals' && order.started_at === null).length, 25);
  });

  test('it has no mini-game: a work collected with it plays its own, and Kultywacje alone none', async () => {
    await meditate(60);
    await gather(60, 1);
    const { minigame } = (await post('/api/minigame', { all: true }, 200)).data;
    assert.deepEqual([minigame.kind, minigame.works, minigame.bonus], ['herbs', undefined, content.minigame.kinds.herbs.bonus]);
    const { data } = await collect(201, { taps: [], pause: content.minigame.pause });
    assert.deepEqual(data.reports.map((report) => [report.kind, Boolean(report.minigame)]), [['cultivation', false], ['herbs', true]]);
    await meditate(60, 300);
    await meditate(60, 301);
    assert.equal((await post('/api/minigame', { all: true }, 900)).data.error.code, 'no_minigame');
    assert.equal((await collect(900)).data.reports.length, 2);
  });

  test('the version before leaves an order as it was counted when it was added, and the claim takes it all the same', async () => {
    // As that version begins an order: its own options, the levels and that it came from the queue.
    await gather(60);
    await meditate(60, 1);
    const [order] = (await rows('work_orders')).filter((one) => one.kind === 'cultivation');
    const database = await db();
    await database.prepare('DELETE FROM activities').run();
    await database.prepare('DELETE FROM work_orders').run();
    await database
      .prepare("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'cultivation', ?, 60, ?, ?, ?, 100, ?)")
      .bind(order.character_id, order.region_id, at(60), at(120), order.seed, JSON.stringify({ ...JSON.parse(order.options), begun: at(60), queued: true }))
      .run();
    const { data } = await collect(121);
    assert.deepEqual(data.reports.map((report) => [report.kind, report.xp, report.cultivation.xp]), [['cultivation', kept(60), 60]]);
  });
});

describe('a Kultywacja where the Profesje are not shown', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: '', TEST_CLOCK: 'on' });
  const start = Date.UTC(2026, 11, 29, 18);

  test('it begins and is claimed as ever, and has no queue to go into', async () => {
    const { cookie } = await signUp('samotnica');
    const post = (path, body, minutes = 0) => call('POST', path, { cookie, body, now: start + minutes * MINUTE });
    await post('/api/character', { name: 'Samotnica', classId: 'warrior', appearance: 'female' });
    await (await db()).prepare(`UPDATE characters SET level = ${LEVEL}, xp = 0, class_level = ${CLASS_LEVEL}`).run();
    const begun = await post('/api/cultivation', { minutes: 60 });
    assert.equal(begun.status, 201, JSON.stringify(begun.data));
    assert.equal(begun.data.character.professions, null);
    assert.equal(begun.data.character.cultivation.running.xp, kept(60));
    assert.equal((await post('/api/cultivation', { minutes: 60, queue: 'some-mark-1' }, 1)).status, 404);
    const claimed = await post('/api/hunts/claim', undefined, 61);
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    assert.deepEqual([claimed.data.report.kind, claimed.data.report.xp, claimed.data.report.cultivation.xp], ['cultivation', kept(60), 60]);
    assert.ok(claimed.data.character.cultivation.plan);
  });
});
