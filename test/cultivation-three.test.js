// The character and both its Awatary Systemu meditating at the same time
// (DECISIONS.md, „Kultywacja Awatarem”, point 10; the author, 1.01.2027:
// „niech da sie teraz Kultywacje ustawiać na dwoch awatarach i postaci na
// raz”), through the API: each in its own slot, with its own time, its own
// claim and its own report, all of them for the character's one Kultywacja;
// what the page shows of each, counted on from those that end before it;
// „Przerwij” and Punkty Czasu of one alone; claims at the same moment, beside
// looks and the minute's round, none lost and none twice; a level that one
// brings while another goes on; the cap at the class for all of them together;
// each with its own queue.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { cultivationKept, cultivationProgress, cultivationRate, gainXp, xpToNext } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;
const LEVEL = 104;
const CLASS_LEVEL = 124;
const { maxLevel: TOP } = content.balance.cultivation;
const toNext = (level) => xpToNext(level, content);
const kept = (minutes, level = 0) => cultivationKept(cultivationRate(CLASS_LEVEL, content, level), minutes);
const grown = (minutes, level = 0, xp = 0) => cultivationProgress({ level, xp }, minutes, content);

describe('the character and both its Awatary meditating at the same time', () => {
  const { server, call, db, signUp } = useServer({ PROFESSIONS: 'on', TEST_CLOCK: 'on' });
  const start = Date.UTC(2026, 11, 29, 18);
  const TABLES = ['activities', 'avatar_activities', 'avatar2_activities'];
  const WHO = [{}, { avatar: true }, { avatar: 2 }];
  let cookie;
  let marks = 0;

  beforeEach(async () => {
    ({ cookie } = await signUp('trojca'));
    await call('POST', '/api/character', { cookie, body: { name: 'Trojca', classId: 'warrior', appearance: 'female' } });
    await set(`level = ${LEVEL}, xp = 0, class_level = ${CLASS_LEVEL}, time_points = 1000, avatar_at = 1, avatar2_at = 1`);
  });

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const rows = async (table) => (await (await db()).prepare(`SELECT * FROM ${table}`).all()).results;
  const own = async () => (await rows('characters'))[0];
  const at = (minutes) => start + minutes * MINUTE;
  const post = (path, body, minutes = 0) => call('POST', path, { cookie, body, now: at(minutes) });
  const look = async (minutes) => (await call('GET', '/api/character', { cookie, now: at(minutes) })).data.character;
  const collect = (minutes) => post('/api/professions/queue/collect', {}, minutes);
  const minuteRound = (minutes) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at(minutes)) });
  const begin = async (minutes, who, now = 0) => {
    const answer = await post('/api/cultivation', { minutes, ...who }, now);
    assert.equal(answer.status, 201, JSON.stringify(answer.data));
    return answer.data.character;
  };
  const order = async (path, body, who, now = 0) => {
    const answer = await post(path, { ...body, queue: `three-${(marks += 1).toString().padStart(6, '0')}`, ...who }, now);
    assert.equal(answer.status, 201, JSON.stringify(answer.data));
    return answer.data.character;
  };
  const claim = (who, minutes) => post(who.avatar ? '/api/avatar/claim' : '/api/hunts/claim', who, minutes);
  const slots = async () => (await Promise.all(TABLES.map(rows))).map(([work]) => (work ? [work.kind, work.minutes, work.started_at, work.ends_at] : null));
  // Everything that `minutes` of meditation at level 0 in all, in `parts`, left the character with.
  async function counted(parts) {
    const reports = (await rows('reports')).filter((report) => report.kind === 'cultivation');
    assert.deepEqual(reports.map((report) => JSON.parse(report.data).minutes).sort(), [...parts].sort());
    assert.equal(new Set(reports.map((report) => report.activity_key)).size, parts.length);
    const row = await own();
    const whole = grown(parts.reduce((sum, minutes) => sum + minutes, 0));
    assert.deepEqual([row.cultivation_level, row.cultivation_xp], [whole.level, whole.xp]);
    const gained = reports.reduce((sum, report) => sum + JSON.parse(report.data).xp, 0);
    const { level, xp } = gainXp(LEVEL, 0, gained, toNext, content.balance.progression.maxLevel);
    assert.deepEqual([row.level, row.xp], [level, xp]);
    return gained;
  }

  test('each has its own time and its own claim, and the page shows of each what it gives after those that end before it', async () => {
    await begin(480, WHO[0]);
    await begin(60, WHO[1], 5);
    const { activity, professions, cultivation } = await begin(240, WHO[2], 10);
    assert.deepEqual(await slots(), [['cultivation', 480, at(0), at(480)], ['cultivation', 60, at(5), at(65)], ['cultivation', 240, at(10), at(250)]]);
    assert.deepEqual([activity, professions.avatar.activity, professions.avatar.second.activity].map((one) => one.kind), ['cultivation', 'cultivation', 'cultivation']);
    // In the order of their ends: the first Awatar's, the second's, the character's.
    const { running } = cultivation;
    assert.deepEqual(running.map((one) => [one.avatar ?? false, one.xp, one.cultivationXp, one.cultivationLevel]), [
      [true, kept(60), 60, grown(60).level],
      [2, kept(240), 240, grown(300).level],
      [false, kept(480), 480, grown(780).level],
    ]);
    assert.deepEqual([grown(60).level, grown(300).level, grown(780).level], [0, 1, 3]);
    assert.deepEqual(running.map((one) => one.from), [undefined, { level: running[0].level, cultivationLevel: 0 }, { level: running[1].level, cultivationLevel: 1 }]);
    // The next one of any of them counts on from all three.
    const all = { level: running[2].level, cultivationLevel: 3 };
    assert.deepEqual([cultivation.plan.from, cultivation.avatarPlan.from], [all, all]);
    assert.equal(cultivation.plan.lengths.at(-1).cultivationLevel, grown(1260).level);
    // None of them holds the others: a second one of each only the one who meditates refuses.
    const refusals = await Promise.all(WHO.map((who) => post('/api/cultivation', { minutes: 60, ...who }, 11)));
    assert.deepEqual(refusals.map(({ status, data }) => [status, data.error.message]), [
      [409, 'Postać medytuje. Poczekaj na koniec Kultywacji.'],
      [409, content.avatar.texts.meditating[0]],
      [409, content.avatar.second.texts.meditating[0]],
    ]);
    // Claimed as each ends, they give what was shown.
    for (const [index, [who, minutes]] of [[WHO[1], 66], [WHO[2], 251], [WHO[0], 481]].entries()) {
      const { status, data } = await claim(who, minutes);
      assert.equal(status, 200, JSON.stringify(data));
      assert.deepEqual([data.report.avatar ?? false, data.report.xp, data.report.summary.levelAfter, data.report.cultivation.levelAfter], [running[index].avatar ?? false, running[index].xp, running[index].level, running[index].cultivationLevel]);
      assert.equal(data.character.cultivation.running?.length ?? 0, 2 - index);
    }
    await counted([480, 60, 240]);
  });

  test('„Przerwij” of one leaves the others as they are, and Punkty Czasu move only the one they are spent on', async () => {
    for (const who of WHO) await begin(120, who);
    const back = await post('/api/avatar/cancel', {}, 10);
    assert.equal(back.status, 200, JSON.stringify(back.data));
    const whole = ['cultivation', 120, at(0), at(120)];
    assert.deepEqual(await slots(), [whole, null, whole]);
    assert.deepEqual(back.data.character.cultivation.running.map((one) => one.avatar ?? false), [false, 2]);
    // The slot is free at once.
    await begin(120, WHO[1], 10);
    // Twenty minutes of the second Awatar's, and then all the character's.
    const some = await post('/api/time/skip', { target: 'avatar2', minutes: 20 }, 20);
    assert.deepEqual([some.status, some.data.spent], [200, 20]);
    assert.deepEqual(await slots(), [whole, ['cultivation', 120, at(10), at(130)], ['cultivation', 120, at(-20), at(100)]]);
    const all = await post('/api/time/skip', { target: 'activity' }, 30);
    assert.deepEqual([all.status, all.data.spent, all.data.character.activity.finished], [200, 90, true]);
    const [, first, second] = await slots();
    assert.deepEqual([first.slice(2), second.slice(2)], [[at(10), at(130)], [at(-20), at(100)]]);
    // The two of the Awatary go on while the character's is claimed, with its minutes whole.
    assert.equal((await claim(WHO[0], 31)).data.report.cultivation.xp, 120);
    assert.equal((await claim(WHO[1], 31)).data.error.message, 'Kultywacja jeszcze trwa.');
    await post('/api/hunts', { areaId: 'windfalls-edge', minutes: 30 }, 32);
    // „Przerwij” and a claim of another one at the same moment: one gone, one counted.
    const [stopped, claimed] = await Promise.all([post('/api/avatar/cancel', {}, 101), claim(WHO[2], 101)]);
    assert.deepEqual([stopped.status, claimed.status], [200, 200], JSON.stringify([stopped.data.error, claimed.data.error]));
    await counted([120, 120]);
  });

  test('claims at the same moment, two taps on each, beside a look and the minute: each once, none lost, and all of it in the quest of the month', async () => {
    await look(0);
    const quests = JSON.parse((await own()).quests);
    quests.monthly.quests = [{ kind: 'cultivate', count: 1000, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }];
    await set('quests = ?', JSON.stringify(quests));
    for (const who of WHO) await begin(60, who);
    const taps = () => [...WHO, ...WHO].map((who) => claim(who, 61));
    for (let [left, tries] = [3, 0]; left > 0; tries += 1) {
      assert.ok(tries < 12);
      const answers = (await Promise.all([...taps(), look(61), minuteRound(61)])).slice(0, 6);
      // One that met another is told to try again, and its report waits on.
      for (const { status, data } of answers) assert.ok(status === 200 || (status === 409 && data.error), JSON.stringify(data));
      left -= answers.filter((answer) => answer.status === 200).length;
      assert.equal((await slots()).filter(Boolean).length, left);
    }
    assert.equal(await counted([60, 60, 60]), 3 * kept(60));
    assert.equal(JSON.parse((await own()).quests).monthly.quests[0].progress, 180);
    // „Odbierz wszystko” from two places at once, with a claim of one beside them.
    for (const who of WHO) await begin(60, who, 100);
    const [one, two] = await Promise.all([collect(161), collect(161), claim(WHO[2], 161), look(161), minuteRound(161)]);
    assert.ok([one, two].some((answer) => answer.status === 200));
    await collect(162);
    assert.deepEqual(await slots(), [null, null, null]);
    await counted([60, 60, 60, 60, 60, 60]);
    assert.equal(JSON.parse((await own()).quests).monthly.quests[0].progress, 360);
  });

  test('a level that one brings leaves those under way as they began; the class ends the character XP of all of them together', async () => {
    // Ten minutes short of the first level.
    await set('cultivation_xp = ?', content.balance.cultivation.firstLevelMinutes - 10);
    await begin(480, WHO[0]);
    await begin(10, WHO[1]);
    const brought = (await claim(WHO[1], 11)).data;
    assert.deepEqual([brought.report.cultivation.levelBefore, brought.report.cultivation.levelAfter], [0, 1]);
    assert.ok(brought.report.system.some((line) => line.startsWith('Kultywacja osiągnęła poziom 1:')));
    // The character's keeps what it began with; one begun now counts at the new level.
    await begin(480, WHO[2], 11);
    const options = (await Promise.all(TABLES.map(rows))).map(([work]) => work && JSON.parse(work.options).xp);
    assert.deepEqual(options, [kept(480, 0), undefined, kept(480, 1)]);
    assert.ok(kept(480, 1) > kept(480, 0));
    // So near to the class that either of the two is enough.
    await set('level = ?, xp = ?', CLASS_LEVEL - 1, toNext(CLASS_LEVEL - 1) - 5000);
    const { cultivation } = await look(12);
    assert.deepEqual(cultivation.running.map((one) => [one.xp, one.level, one.capped]), [[5000, CLASS_LEVEL, true], [0, CLASS_LEVEL, true]]);
    assert.deepEqual([cultivation.plan.open, cultivation.plan.cap, cultivation.plan.possible], [false, 0, true]);
    const { reports } = (await collect(500)).data;
    assert.deepEqual(reports.map((report) => [report.avatar ?? false, report.xp, report.capped]), [[false, 5000, true], [2, 0, true]]);
    const row = await own();
    const after = grown(960, 1, 0);
    assert.deepEqual([row.level, row.xp, row.cultivation_level, row.cultivation_xp], [CLASS_LEVEL, 0, after.level, after.xp]);
    // With the class caught up, and enough under way for the last level, one more would give nothing.
    await set('cultivation_level = ?, cultivation_xp = ?', TOP - 1, content.balance.cultivation.lastLevelMinutes - 60);
    await begin(60, WHO[0], 600);
    const more = await post('/api/cultivation', { minutes: 60, avatar: true }, 600);
    assert.deepEqual([more.status, more.data.error.code], [409, 'nothing_to_gain']);
    await post('/api/hunts/cancel', {}, 601);
    await begin(60, WHO[1], 601);
  });

  test('each has Kultywacje in its own queue, gone on by themselves with nobody in the game, and all of them are collected at once', async () => {
    const meditate = (minutes, who, now) => order('/api/cultivation', { minutes }, who, now);
    const gather = (minutes, who, now) => order('/api/professions/gather', { herbs: ['comfrey'], minutes }, who, now);
    await meditate(60, WHO[0]);
    await meditate(60, WHO[0]);
    await gather(60, WHO[1]);
    await meditate(120, WHO[1]);
    await meditate(30, WHO[2]);
    await gather(30, WHO[2]);
    await meditate(40, WHO[2]);
    await minuteRound(61);
    assert.deepEqual(await slots(), [['cultivation', 60, at(60), at(120)], ['cultivation', 120, at(60), at(180)], ['cultivation', 40, at(60), at(100)]]);
    // Of those in their places the page counts each after all that end before it, those waiting for their reports too.
    const { cultivation } = await look(62);
    assert.deepEqual(cultivation.running.map((one) => [one.avatar ?? false, one.cultivationXp, one.from.cultivationLevel, one.cultivationLevel]), [
      [2, 40, grown(90).level, grown(130).level],
      [false, 60, grown(130).level, grown(190).level],
      [true, 120, grown(190).level, grown(310).level],
    ]);
    const { data } = await collect(24 * 60);
    assert.deepEqual(data.reports.map((report) => [report.avatar ?? false, report.kind, report.minutes]), [
      [false, 'cultivation', 60],
      [false, 'cultivation', 60],
      [true, 'herbs', 60],
      [true, 'cultivation', 120],
      [2, 'cultivation', 30],
      [2, 'herbs', 30],
      [2, 'cultivation', 40],
    ]);
    const { cultivation_level: level, cultivation_xp: xp } = await own();
    assert.deepEqual([level, xp], [grown(310).level, grown(310).xp]);
    assert.deepEqual([(await rows('work_orders')).length, await slots()], [0, [null, null, null]]);
  });
});
