// Wigilia: Mikołaj's gift (the author, 11.12.2026; data/winter.json,
// `wigilia`; src/engine/wigilia.js, src/server/wigilia.js). From 24 December
// 16:00 to 25 December 3:00, Polish time, each character takes the gift
// once a Wigilia: 100 Punktów Systemu, 100 Punktów Czasu, the gold of 8
// hours of exploring, the sleigh for the camp for good, the room by the
// hearth for the portrait and the snowman familiar. Where WIGILIA is "test"
// (the test version) the gift waits every day, once a day.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { explorationGold } from '../src/engine/mining.js';
import { questPeriod } from '../src/engine/quests.js';
import { campDecorations } from '../src/engine/winter.js';
import { wigiliaPeriod, wigiliaReward, wigiliaTaken, wigiliaTakenState } from '../src/engine/wigilia.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.winter.wigilia;
// A moment of December by the Polish clock (CET, an hour ahead of UTC).
const polish = (day, hour, minute = 0, year = 2026) => Date.UTC(year, 11, day, hour - 1, minute);
const periodAt = (now, test = false) => wigiliaPeriod(questPeriod('daily', now, content), now, rules, test);

describe("Mikołaj's gift (engine)", () => {
  test('it waits from 24 December 16:00 to 25 December 3:00, Polish time, one period a Wigilia', () => {
    assert.equal(periodAt(polish(24, 15, 59)), null);
    assert.equal(periodAt(polish(24, 16)), '2026');
    assert.equal(periodAt(polish(24, 23, 59)), '2026');
    // After midnight still the same Wigilia's gift.
    assert.equal(periodAt(polish(25, 0)), '2026');
    assert.equal(periodAt(polish(25, 2, 59)), '2026');
    assert.equal(periodAt(polish(25, 3)), null);
    assert.equal(periodAt(polish(23, 20)), null);
    assert.equal(periodAt(polish(26, 1)), null);
    assert.equal(periodAt(polish(24, 18, 0, 2027)), '2027');
  });

  test('on the test version it waits every day, a period a day', () => {
    assert.equal(periodAt(polish(11, 9), true), 'test-2026-12-11');
    assert.equal(periodAt(polish(12, 0, 30), true), 'test-2026-12-12');
  });

  test("the gift: 100 Punktów Systemu, 100 Punktów Czasu and the gold of 8 hours of exploring at the character's level", () => {
    const { goldRound } = content.winter.calendar;
    for (const level of [1, 64, 300]) {
      const gold = Math.max(goldRound, Math.round((explorationGold(level, content) * 480) / 60 / goldRound) * goldRound);
      assert.deepEqual(wigiliaReward(level, content), {
        gold,
        timePoints: 100,
        systemPoints: 100,
        packs: 0,
        potion: null,
        scroll: null,
        decoration: 'sanie',
        cosmetics: ['bg-izba', 'snowman'],
      });
    }
  });

  test('taken once a Wigilia; the sleigh among the decorations owned for good, the rest of the winter kept', () => {
    assert.equal(wigiliaTaken(null, '2026'), false);
    const quests = { key: '2026-12-24', minutes: 40, fish: 0, dishes: 0, claimed: [], chest: false };
    const winter = { period: '2026-12', taken: [12], off: ['podlaznniczka'], quests };
    const stored = wigiliaTakenState(winter, '2026', content);
    assert.deepEqual(stored, { ...winter, wigilia: '2026', decorations: ['podlaznniczka', 'sanie'] });
    assert.equal(wigiliaTaken(stored, '2026'), true);
    assert.equal(wigiliaTaken(stored, '2027'), false);
    assert.deepEqual(campDecorations(stored, content), [
      { id: 'podlaznniczka', day: 12, spot: 'fire-string', on: false },
      { id: 'sanie', day: null, spot: 'right', on: true },
    ]);
    // A character with no winter yet; the sleigh once, whatever the Wigilie.
    assert.deepEqual(wigiliaTakenState(null, '2026', content), { wigilia: '2026', decorations: ['sanie'] });
    assert.deepEqual(wigiliaTakenState(stored, '2027', content).decorations, ['podlaznniczka', 'sanie']);
  });

  test('the film, its poster and the curtain are in the game', () => {
    for (const path of [rules.film, rules.poster, rules.curtain]) assert.ok(existsSync(new URL(`../src/client${path}`, import.meta.url)), path);
  });
});

describe("Mikołaj's gift (wigilia.js)", () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on' });
  let cookie;
  const row = async () =>
    (await db()).prepare('SELECT gold, time_points, system_points, cosmetics, winter FROM characters WHERE name = ?').bind('Pasterka').first();
  const look = async (now) => (await call('GET', '/api/wigilia', { cookie, now })).data.wigilia;
  const take = (now) => call('POST', '/api/wigilia', { cookie, now });
  const owned = (one) => JSON.parse(one.cosmetics ?? '{}').owned ?? [];

  beforeEach(async () => {
    ({ cookie } = await signUp('pasterka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Pasterka', classId: 'mage', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET level = 64 WHERE name = 'Pasterka'").run();
    // The session lasts past Christmas (30 days from today's sign-up), to the next one.
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.UTC(2028, 0, 1)).run();
  });

  test('before 24 December 16:00 and from 25 December 3:00 nothing waits and nothing can be taken', async () => {
    for (const now of [polish(11, 12), polish(24, 15, 59), polish(25, 3)]) {
      const answer = await call('GET', '/api/wigilia', { cookie, now });
      assert.equal(answer.status, 200, JSON.stringify(answer.data));
      assert.equal(answer.data.wigilia, null);
    }
    const closed = await take(polish(24, 15, 59));
    assert.deepEqual(
      [closed.status, closed.data.error.code, closed.data.error.message],
      [409, 'wigilia_closed', 'Prezent od Mikołaja czeka w Wigilię, od 24 grudnia 16:00 do 25 grudnia 3:00.'],
    );
  });

  test('in its window the gift once a character: the points, the gold of 8 hours, the cosmetics and the sleigh for good', async () => {
    const { gold } = wigiliaReward(64, content);
    assert.deepEqual(await look(polish(24, 16)), {
      taken: false,
      gold,
      timePoints: 100,
      systemPoints: 100,
      decoration: { id: 'sanie', name: 'Sanie Mikołaja', art: 'sanie' },
      cosmetics: [
        { id: 'bg-izba', kind: 'background', name: 'Izba z kominkiem', art: 'bg-izba', portrait: null },
        { id: 'snowman', kind: 'pet', name: 'Chowaniec: Bałwanek', art: null, portrait: 'art/pets/snowman-portrait.png' },
      ],
    });
    const before = await row();
    const answer = await take(polish(24, 21));
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.equal(answer.data.wigilia.taken, true);
    const after = await row();
    assert.deepEqual([after.gold - before.gold, after.system_points - before.system_points], [gold, 100]);
    // The Punkty Czasu grow with the hours too, so the gift's at least.
    assert.ok(after.time_points - before.time_points >= 100, String(after.time_points - before.time_points));
    assert.deepEqual(
      owned(after).filter((id) => !owned(before).includes(id)),
      ['bg-izba', 'snowman'],
    );
    assert.deepEqual(JSON.parse(after.winter), { wigilia: '2026', decorations: ['sanie'] });
    // The sleigh stands in the camp, saying where it came from.
    assert.deepEqual(answer.data.character.campDecorations, [
      { id: 'sanie', day: null, spot: 'right', on: true, name: 'Sanie Mikołaja', art: 'sanie', gender: 'pl', from: 'Prezent od Mikołaja w Wigilię.' },
    ]);
    // Once: again that evening, and after midnight, refused.
    for (const now of [polish(24, 23), polish(25, 2, 59)]) {
      const again = await take(now);
      assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'wigilia_taken', 'Ta postać ma już prezent od Mikołaja.']);
      assert.equal((await look(now)).taken, true);
    }
    assert.equal((await row()).gold, after.gold);
  });

  test('two taps at once take it once', async () => {
    const before = await row();
    const answers = await Promise.all([take(polish(24, 18)), take(polish(24, 18))]);
    assert.deepEqual(answers.map((one) => one.status).sort(), [200, 409]);
    assert.equal((await row()).system_points - before.system_points, 100);
  });

  test('the next Wigilia brings the gift again, the sleigh kept once', async () => {
    assert.equal((await take(polish(24, 20))).status, 200);
    const next = await take(polish(24, 20, 0, 2027));
    assert.equal(next.status, 200, JSON.stringify(next.data));
    assert.deepEqual(JSON.parse((await row()).winter), { wigilia: '2027', decorations: ['sanie'] });
  });
});

describe('Mikołaj\'s gift where WIGILIA is "test"', () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', WIGILIA: 'test' });

  test('it waits every day, once a day', async () => {
    const { cookie } = await signUp('pastuszek');
    await call('POST', '/api/character', { cookie, body: { name: 'Pastuszek', classId: 'mage', appearance: 'male' } });
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.UTC(2028, 0, 1)).run();
    const look = async (now) => (await call('GET', '/api/wigilia', { cookie, now })).data.wigilia;
    const take = (now) => call('POST', '/api/wigilia', { cookie, now });
    assert.equal((await look(polish(11, 12))).taken, false);
    assert.equal((await take(polish(11, 12))).status, 200);
    assert.equal((await take(polish(11, 20))).data.error.code, 'wigilia_taken');
    // The next day, again.
    assert.equal((await look(polish(12, 9))).taken, false);
    assert.equal((await take(polish(12, 9))).status, 200);
  });
});
