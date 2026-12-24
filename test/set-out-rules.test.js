// An exploration ends by the character and the rules it set out with,
// whatever they are by the time its report is claimed (the author,
// 22.12.2026, of the change of the statistics: „niech wyprawa ma zapisany
// stary tryb jakby”): it is simulated as it sets out and kept (hunt_runs,
// 1581 A), and its report is read from what was kept. A Szybkie and a
// Błyskawiczne polowanie too, though each is over as it starts and claimed
// in the same request: one whose claim fails is claimed later. The names
// are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const AREA = 'windfalls-edge';
const POINTS = '{"strength":200,"vitality":190}';

describe('what sets out keeps its character and its rules', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds);
  const run = async (text, ...binds) => (await sql(text, ...binds)).run();
  const first = async (text, ...binds) => (await sql(text, ...binds)).first();
  const claim = () => call('POST', '/api/hunts/claim', { cookie });
  // The fights as the report and the kept run tell them alike.
  const told = (hunt) => ({
    result: hunt.result,
    fights: hunt.fights.map((fight) => [fight.won ?? null, fight.enemies.map((enemy) => enemy.name)]),
  });

  beforeEach(async () => {
    ({ cookie } = await signUp('wyruszajaca'));
    await call('POST', '/api/character', { cookie, body: { name: 'Wyruszająca', classId: 'warrior', appearance: 'female' } });
    await run('UPDATE characters SET level = 40, class_level = 40, xp = 0, hp = 99999, points = ?', POINTS);
  });

  test('a „Wyrusz”: every point gone on the way changes nothing in its report', async () => {
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: AREA, minutes: 30 } })).status, 201);
    const stored = JSON.parse((await first('SELECT hunt FROM hunt_runs')).hunt);
    assert.equal(stored.result, 'success');
    await run("UPDATE characters SET points = '{}', version = version + 1");
    await run('UPDATE activities SET started_at = started_at - 90000000, ends_at = ends_at - 90000000');
    const claimed = await claim();
    assert.equal(claimed.status, 200);
    assert.deepEqual(told(claimed.data.report), told(stored));
  });

  for (const [name, body] of [
    ['a Szybkie polowanie', {}],
    ['a Błyskawiczne polowanie', { kind: 'flash' }],
  ]) {
    const quick = () => call('POST', '/api/hunts/quick', { cookie, body: { areaId: AREA, ...body } });
    // Its claim fails as the connection to the database would: the start is
    // written, the report is not.
    const unclaimed = async () => {
      await run("CREATE TRIGGER no_report BEFORE INSERT ON reports BEGIN SELECT RAISE(ABORT, 'no report'); END");
      const answer = await quick();
      await run('DROP TRIGGER no_report');
      assert.ok(answer.status >= 400, `${answer.status}`);
      return JSON.parse((await first('SELECT hunt FROM hunt_runs')).hunt);
    };

    test(`${name}: its report comes at once, and nothing of it is kept after`, async () => {
      const { status, data } = await quick();
      assert.equal(status, 200);
      assert.ok(data.report.fights.length >= 1);
      assert.equal(await first('SELECT * FROM hunt_runs'), null);
      assert.equal(await first('SELECT * FROM activities'), null);
    });

    test(`${name} whose claim failed: claimed later, it is the one that set out, and it has no news`, async () => {
      const stored = await unclaimed();
      assert.equal((await call('GET', '/api/hunts/news', { cookie })).data.news, null);
      await run("UPDATE characters SET points = '{}', version = version + 1");
      const claimed = await claim();
      assert.equal(claimed.status, 200);
      assert.deepEqual(told(claimed.data.report), told(stored));
      assert.equal(await first('SELECT * FROM hunt_runs'), null);
    });

    test(`${name}: what it keeps is what its claim worked out before`, async () => {
      const stored = await unclaimed();
      // As one that set out before it was kept: simulated at its claim.
      await run('DELETE FROM hunt_runs');
      const claimed = await claim();
      assert.equal(claimed.status, 200);
      assert.deepEqual(told(claimed.data.report), told(stored));
      assert.deepEqual(claimed.data.report.fights.map((fight) => fight.events?.length), stored.fights.map((fight) => fight.events?.length));
    });
  }
});
