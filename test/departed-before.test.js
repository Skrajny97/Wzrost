// For a while only, with src/server/departed-before.js: it can go after
// 4.01.2027. The companions sent away earlier this week, before 0.8.63 kept
// them, are drawn again and wait in the Kwatery too.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { questPeriod } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// The Wednesday of the release.
const NOW = Date.UTC(2026, 11, 23, 11, 0);
const WEEK = questPeriod('weekly', NOW, content);

describe('the companions sent away this week before they were kept', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', TEST_CLOCK: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('dawniej'));
    await call('POST', '/api/character', { cookie, body: { name: 'Dawniej', classId: 'warrior', appearance: 'male' }, now: NOW });
    const database = await db();
    await database.prepare('UPDATE characters SET level = 25, class_level = 25, gold = 1000000').run();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 2, 0, 0 FROM characters").run();
  });

  const post = (path, body, now = NOW) => call('POST', `/api/settlement/${path}`, { cookie, body, now });
  const view = async (now = NOW) => (await call('GET', '/api/settlement', { cookie, now })).data.settlement.companions;
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement);
  const keep = async (osada) => (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify(osada)).run();
  // Sent away as before 0.8.63: the Osada has its id alone.
  const leftBefore = async (id) => {
    const { departed: _, ...osada } = await stored();
    await keep({ ...osada, companions: osada.companions.filter((companion) => companion.id !== id), dismissed: [...(osada.dismissed ?? []), id] });
  };

  test('each is the same person as when hired, of the first four and of a new draw, at the levels of now', async () => {
    const [first] = (await view()).candidates;
    await post('hire', { candidateId: first.id });
    await post('redraw', {});
    const [, second] = (await post('redraw', {})).data.settlement.companions.candidates;
    assert.equal(second.id, `${WEEK.key}:2:1`);
    await post('hire', { candidateId: second.id });
    const hired = Object.fromEntries((await stored()).companions.map((companion) => [companion.id, companion]));
    await leftBefore(first.id);
    await leftBefore(second.id);
    // One of an earlier week is not offered.
    await keep({ ...(await stored()), dismissed: ['2026-12-14:1', ...(await stored()).dismissed] });
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 60').run();
    const { departed, candidates } = await view();
    assert.deepEqual(departed.map((one) => [one.id, one.name, one.until]), [second, first].map((one) => [one.id, one.name, WEEK.endsAt]));
    assert.ok(candidates.every((candidate) => candidate.id !== first.id && candidate.id !== second.id));

    const back = await post('recall', { companionId: second.id });
    assert.equal(back.status, 200, JSON.stringify(back.data));
    const now = await stored();
    const [companion] = now.companions;
    for (const field of ['id', 'name', 'appearance', 'classId', 'traits', 'skills', 'profession']) assert.deepEqual(companion[field], hired[second.id][field], field);
    assert.deepEqual([companion.level, companion.gear.map((item) => [item.base, item.level])], [40, hired[second.id].gear.map((item) => [item.base, 40])]);
    // Its gift of this week counts as taken; next week it has one again.
    assert.equal(back.data.settlement.companions.hired[0].gift, null);
    assert.notEqual((await view(WEEK.endsAt)).hired[0].gift, null);
    // The other waits on the Osada's own list from now on.
    assert.deepEqual([now.departed.map((one) => one.companion.id), now.dismissed], [[first.id], ['2026-12-14:1', first.id]]);
    assert.deepEqual((await view()).departed.map((one) => one.id), [first.id]);
  });

  test('they wait to the end of the week, and one sent away now goes on the same list', async () => {
    const [first, second] = (await view()).candidates;
    await post('hire', { candidateId: first.id });
    await leftBefore(first.id);
    assert.deepEqual((await view(WEEK.endsAt - 1)).departed.map((one) => one.id), [first.id]);
    assert.deepEqual((await view(WEEK.endsAt)).departed, []);
    await post('hire', { candidateId: second.id });
    const { departed } = (await post('dismiss', { companionId: second.id })).data.settlement.companions;
    assert.deepEqual(departed.map((one) => one.id), [second.id, first.id]);
    // The first of them still only to the end of its week.
    assert.deepEqual((await view(WEEK.endsAt)).departed.map((one) => one.id), [second.id]);
  });
});
