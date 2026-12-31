// The narrator's quests of the Labirynt Systemu (#401; the author,
// 16.12.2026: „Niech od odblokowania Labiryntu pojawiaja sie tez zadania
// dzienne i tygodniowe z nim związane (raczej łatwe)”): its fights won and
// its levels completed, daily and weekly only, easy, from its level, and
// only as much as the day's Labirynt still holds; counted as its creatures
// are, so not before the place of the defeat after it started again. In
// the engine and through the API.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { addQuestProgress, drawQuests, labyrinthLeft, questKinds, questText } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { makeClimber } from './helpers/climb.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const KINDS = ['labyrinthFights', 'labyrinthLevels'];
// A whole day of the Labirynt: its levels, and a room a row and the guardian on each.
const LEVELS = content.labyrinth.levels.length;
const PER_LEVEL = content.labyrinth.map.rows + 1;

// What the server's questContext gives a character of `level` with the
// Osada and the Labirynt, unless changed.
const drawAt = (level, more = {}) => ({
  character: newCharacter('warrior', { level, classLevel: Math.min(level, 30) }),
  hasSettlement: true,
  activities: ['labyrinth'],
  ...more,
});
const labyrinthKinds = (periodId, draw) => questKinds(periodId, draw, content).filter((id) => KINDS.includes(id));

// Today's Polish date and a state of its Labirynt as the server keeps it.
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: content.quests.timeZone }).format(new Date());
const stateOf = (fields = {}) => ({
  day: today(),
  level: 1,
  row: -1,
  room: null,
  path: [],
  cleared: 0,
  over: null,
  team: [],
  hp: { me: 1 },
  charLevel: 60,
  blessings: [],
  pending: null,
  gains: { xp: 0, gold: 0, shards: 0, artifacts: 0 },
  seed: 'test-seed',
  ...fields,
});

describe('the quests of the Labirynt in the engine', () => {
  test('from its level, in every period, never without the Labirynt or the Osada', () => {
    assert.equal(content.unlocksById.labyrinth.level, 30);
    assert.deepEqual(labyrinthKinds('daily', drawAt(29)), []);
    assert.deepEqual(labyrinthKinds('weekly', drawAt(29)), []);
    assert.deepEqual(labyrinthKinds('daily', drawAt(30)), KINDS);
    assert.deepEqual(labyrinthKinds('weekly', drawAt(30)), KINDS);
    // The month's since January 2027 (the author, 31.12.2026).
    assert.deepEqual(labyrinthKinds('monthly', drawAt(30)), KINDS);
    assert.deepEqual(labyrinthKinds('daily', drawAt(60, { activities: [] })), []);
    assert.deepEqual(labyrinthKinds('daily', drawAt(60, { hasSettlement: false })), []);
  });

  test('easy: three fights or a level a day, a few more in a week, in Polish and English', () => {
    const drawn = (periodId, level) =>
      Array.from({ length: 300 }, (_, seed) => drawQuests(periodId, { ...drawAt(level), seed: `l${seed}` }, content))
        .flat()
        .filter((quest) => KINDS.includes(quest.kind));
    const counts = (periodId, level) => {
      const quests = drawn(periodId, level);
      return Object.fromEntries(KINDS.map((id) => [id, [...new Set(quests.filter((quest) => quest.kind === id).map((quest) => quest.count))]]));
    };
    assert.deepEqual(counts('daily', 30), { labyrinthFights: [3], labyrinthLevels: [1] });
    // A week: the share of its curve at the level, twice (targetFactor).
    assert.deepEqual(counts('weekly', 30), { labyrinthFights: [6], labyrinthLevels: [2] });
    assert.deepEqual(counts('weekly', 200), { labyrinthFights: [16], labyrinthLevels: [6] });
    // Never more than a whole day's Labirynt, or a week of them, holds.
    for (const kind of content.quests.kinds.filter((one) => KINDS.includes(one.id))) {
      const perDay = kind.id === 'labyrinthLevels' ? LEVELS : LEVELS * PER_LEVEL;
      assert.ok(kind.daily.count[1] <= perDay, kind.id);
      assert.ok(kind.weekly.count[1] * content.quests.periods.weekly.targetFactor <= perDay * 7, kind.id);
    }
    const english = contentIn('en');
    const texts = (id, count) => [questText({ kind: id, count }, content), questText({ kind: id, count }, english)];
    assert.deepEqual(texts('labyrinthFights', 3), ['Wygraj 3 walki w Labiryncie.', 'Win 3 fights in the Labyrinth.']);
    assert.deepEqual(texts('labyrinthFights', 16), ['Wygraj 16 walk w Labiryncie.', 'Win 16 fights in the Labyrinth.']);
    assert.deepEqual(texts('labyrinthLevels', 1), ['Ukończ 1 poziom Labiryntu.', 'Complete 1 level of the Labyrinth.']);
    assert.deepEqual(texts('labyrinthLevels', 2), ['Ukończ 2 poziomy Labiryntu.', 'Complete 2 levels of the Labyrinth.']);
    assert.deepEqual(texts('labyrinthLevels', 6), ['Ukończ 6 poziomów Labiryntu.', 'Complete 6 levels of the Labyrinth.']);
  });

  test("what the day's Labirynt still holds: the levels from where the party stands and the rooms still ahead of it, nothing once it is over", () => {
    const left = (levels, behind = 0) => ({ levels, fights: levels * PER_LEVEL - behind });
    assert.deepEqual(labyrinthLeft(null, content), left(LEVELS));
    assert.deepEqual(labyrinthLeft(stateOf(), content), left(LEVELS));
    // In the third level's third row: its rows up to its own are behind it
    // (the code review, #370: they counted whole).
    assert.deepEqual(labyrinthLeft(stateOf({ level: 3, row: 2, cleared: 2 }), content), left(LEVELS - 2, 3));
    // In the last row before the last level's guardian: the guardian alone.
    assert.deepEqual(labyrinthLeft(stateOf({ level: LEVELS, row: PER_LEVEL - 2, cleared: LEVELS - 1 }), content), { levels: 1, fights: 1 });
    assert.deepEqual(labyrinthLeft(stateOf({ level: LEVELS, cleared: LEVELS, over: 'done' }), content), left(0));
    // A fight lost: with a new start left, from the place of the defeat on
    // (its room pays again); with none left, nothing.
    assert.deepEqual(labyrinthLeft(stateOf({ level: 2, row: 3, over: 'fainted' }), content), left(LEVELS - 1, 3));
    assert.deepEqual(labyrinthLeft(stateOf({ level: 2, row: 3, over: 'fainted', resets: content.labyrinth.reset.perDay, lost: { level: 2, row: 3 } }), content), left(0));
    // Lost again before the place of the first defeat, where a day has two
    // new starts: the second keeps the furthest place.
    const twice = { ...content, labyrinth: { ...content.labyrinth, reset: { ...content.labyrinth.reset, perDay: 2 } } };
    assert.deepEqual(labyrinthLeft(stateOf({ level: 1, row: 4, over: 'fainted', resets: 1, lost: { level: 3, row: 1 } }), twice), left(LEVELS - 2, 1));
    // Started again: the rooms before the place of the defeat count for nothing.
    assert.deepEqual(labyrinthLeft(stateOf({ resets: 1, lost: { level: 3, row: 1 } }), content), left(LEVELS - 2, 1));
  });

  test('none asks for more than is left: the fights and the levels each by their own limit', () => {
    const left = (fights, levels, periodId = 'daily') => ({ left: { labyrinth: { [periodId]: fights }, 'labyrinth-levels': { [periodId]: levels } } });
    assert.deepEqual(labyrinthKinds('daily', drawAt(60, left(0, 0))), []);
    assert.deepEqual(labyrinthKinds('daily', drawAt(60, left(2, 1))), ['labyrinthLevels']);
    assert.deepEqual(labyrinthKinds('daily', drawAt(60, left(3, 0))), ['labyrinthFights']);
    assert.deepEqual(labyrinthKinds('daily', drawAt(60, left(LEVELS * PER_LEVEL, LEVELS))), KINDS);
    assert.deepEqual(labyrinthKinds('weekly', drawAt(60, left(0, 0, 'weekly'))), []);
    // A day with nothing left keeps the week's: the days after it count.
    assert.deepEqual(labyrinthKinds('weekly', drawAt(60, left(0, 0))), KINDS);
  });

  test('its fights won and its levels completed move its quests, and nothing else does', () => {
    const quests = { daily: { period: 'd', chest: false, quests: KINDS.map((kind) => ({ kind, count: 3, progress: 0, claimed: false })) } };
    const moved = addQuestProgress(quests, { labyrinthWins: 2, labyrinthLevels: 1 });
    assert.deepEqual(
      moved.daily.quests.map((quest) => [quest.kind, quest.progress]),
      [['labyrinthFights', 2], ['labyrinthLevels', 1]],
    );
    const other = addQuestProgress(quests, { kills: { wolf: 3 }, minutes: 60, duels: 2, cardGames: 2, quickHunts: 1, wanted: 1, orders: 1, opened: 1 });
    assert.ok(other.daily.quests.every((quest) => quest.progress === 0));
  });
});

describe('the quests of the Labirynt through the API', () => {
  const { call, db, signUp } = useServer({ LABYRINTH: 'on', SETTLEMENT: 'on' });
  let cookie;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
  const enter = (body) => call('POST', '/api/labyrinth/room', { cookie, body });
  const progress = async () => Object.fromEntries((await stored()).daily.quests.map((quest) => [quest.kind, quest.progress]));
  const last = content.labyrinth.map.rows;
  // The party before the 1st level's guardian, its creatures of level 30.
  const beforeGuardian = (fields = {}) => run('UPDATE characters SET labyrinth = ?', JSON.stringify(stateOf({ row: last - 1, room: 0, path: Array(last).fill(0), charLevel: 30, ...fields })));
  // The guardian fought until beaten (a test's luck aside), as in labyrinth-api.test.js.
  async function beatGuardian(fields = {}) {
    let answer = null;
    for (let i = 0; i < 4 && !answer?.room?.won; i++) {
      await beforeGuardian(fields);
      answer = (await enter({ level: 1, row: last, room: 0 })).data;
    }
    assert.equal(answer.room.won, true, 'the guardian is beaten');
    return answer;
  }

  beforeEach(async () => {
    ({ cookie } = await signUp('labzadania'));
    await call('POST', '/api/character', { cookie, body: { name: 'Wedrowiec', classId: 'warrior', appearance: 'female' } });
    await run('UPDATE characters SET level = 60, class_level = 50, tutorial = NULL');
    // The day's quests as drawn, then those of the Labirynt in their place.
    await call('GET', '/api/character', { cookie });
    const quests = await stored();
    quests.daily.quests = KINDS.map((kind) => ({ kind, count: 5, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }));
    await run('UPDATE characters SET quests = ?', JSON.stringify(quests));
  });

  test('a fight lost counts nothing', async () => {
    // A character without gear against Piekielny's creatures.
    await run('UPDATE characters SET labyrinth = ?', JSON.stringify(stateOf({ level: LEVELS, cleared: LEVELS - 1 })));
    const lost = await enter({ level: LEVELS, row: 0, room: 0 });
    assert.equal(lost.status, 200, JSON.stringify(lost.data).slice(0, 300));
    assert.equal(lost.data.room.won, false);
    assert.deepEqual(await progress(), { labyrinthFights: 0, labyrinthLevels: 0 });
  });

  test('a guardian beaten is a fight won and a level completed; not before the place of the defeat after starting again', async () => {
    await makeClimber(await db(), (await (await db()).prepare('SELECT id FROM characters').first()).id);
    await beatGuardian();
    assert.deepEqual(await progress(), { labyrinthFights: 1, labyrinthLevels: 1 });
    // The place of the defeat on the 2nd level: the 1st level's guardian
    // beaten again pays nothing, and counts nothing either.
    const again = await beatGuardian({ resets: 1, lost: { level: 2, row: 3 } });
    assert.equal(again.room.completion, null);
    assert.deepEqual(await progress(), { labyrinthFights: 1, labyrinthLevels: 1 });
    // A fight of the first row, a fight won and no level.
    let fight = null;
    for (let i = 0; i < 4 && !fight?.room?.won; i++) {
      await run('UPDATE characters SET labyrinth = ?', JSON.stringify(stateOf({ charLevel: 30 })));
      fight = (await enter({ level: 1, row: 0, room: 0 })).data;
    }
    assert.equal(fight.room.won, true);
    assert.deepEqual(await progress(), { labyrinthFights: 2, labyrinthLevels: 1 });
  });
});
