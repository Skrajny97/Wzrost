// Trophies won in fights through the API (#343, 1870 A): the Sala prób's
// last fight is its place's elite, which always leaves its trophy; the
// trophy goes into the record of discoveries, the report says so, and the
// Encyklopedia shows it won. The names are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { trophyKey } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('trophies won through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });
  let cookie;

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const row = async () => (await db()).prepare('SELECT * FROM characters').first();

  beforeEach(async () => {
    ({ cookie } = await signUp('trofeistka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Trofeistka', classId: 'warrior', appearance: 'female' } });
    // Far stronger than the place the Sala prób opens next, so that the
    // trial is won.
    await set(`level = 200, class_level = 30, tutorial = NULL, met = '["wolf"]', gold = 100000, points = ?`, JSON.stringify({ strength: 500, endurance: 500, dexterity: 200 }));
  });

  test("the Sala prób's elite leaves its trophy for the Encyklopedia, and the report says so", async () => {
    const entered = await call('POST', '/api/settlement/trial-hall', { cookie });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    const { report } = entered.data;
    assert.equal(report.hall.won, true, JSON.stringify(report.fights.map((fight) => [fight.won, fight.hpBefore, fight.hpAfter, fight.enemies.map((enemy) => enemy.level)])));
    const elite = content.areas.find((area) => area.id === report.hall.areaId).elite;
    assert.ok(elite, report.hall.areaId);
    const discovered = JSON.parse((await row()).discovered ?? '{}');
    assert.equal(discovered[trophyKey(elite)], 1);
    // Every trophy won is of a creature beaten there, and the report names them.
    const beaten = new Set(report.fights.flatMap((fight) => fight.enemies.map((enemy) => enemy.monsterId)));
    const won = Object.keys(discovered).filter((key) => key.startsWith('trophy:')).map((key) => key.slice('trophy:'.length));
    assert.ok(won.every((id) => beaten.has(id)), won.join(', '));
    const line = report.system.find((text) => text.includes(content.trophyByMonster[elite].name));
    assert.ok(line, report.system.join(' | '));
    const encyclopedia = await call('GET', '/api/encyclopedia', { cookie });
    assert.equal(encyclopedia.status, 200);
    const after = JSON.parse((await row()).discovered ?? '{}');
    assert.equal(encyclopedia.data.encyclopedia.trophies.found, Object.keys(after).filter((key) => key.startsWith('trophy:')).length);
    assert.ok(encyclopedia.data.encyclopedia.trophies.found >= won.length);
  });
});
