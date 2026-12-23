// What the privileges of the brotherhoods' oak (3369) do in the rest of the game (src/server/oak.js), each only for whoever has taken it and only
// with the Bractwa module. The names are synthetic.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const power = Object.fromEntries(content.brotherhoodPlace.oak.leaves.map((leaf) => [leaf.id, leaf.power]));

describe('the oak’s privileges in the engine', () => {
  test('every privilege has a number, and the random parts and gems are of the game', () => {
    for (const { id, power: one } of content.brotherhoodPlace.oak.leaves) assert.ok(one > 0, id);
    const parts = e.oakParts(2000, 's', content);
    assert.equal(Object.values(parts).reduce((sum, count) => sum + count, 0), 2000);
    assert.ok(Object.keys(parts).every((id) => content.partsById[id]));
    assert.ok(parts.scraps > parts.amber && parts.amber > (parts.bloodstone ?? 0));
    assert.deepEqual(e.oakParts(3, 's', content), e.oakParts(3, 's', content));
    // The gem of the week's order is never a common one (3369 F).
    for (let i = 0; i < 60; i += 1) assert.ok(content.mineralsById[e.oakGem(`w${i}`, content)].level >= content.mineralsById.emerald.level);
  });

  test('Ocalone łupy leave a quarter of what a lost exploration brought, but no XP', () => {
    const lost = { result: 'fainted', gold: 4000, xp: 900, resources: { wood: 41, stone: 3 }, materials: { 'wolf-pelt:common': 9 }, timePoints: 5, items: Array.from({ length: 200 }, (_, id) => ({ id })), herbs: {}, fights: [{ chests: [1] }], cards: ['a'] };
    const none = e.faintForfeit(lost);
    assert.deepEqual([none.gold, none.resources, none.items.length, none.kept], [0, {}, 0, undefined]);
    const kept = e.faintForfeit(lost, { keep: power['saved-loot'], seed: 's' });
    assert.deepEqual([kept.gold, kept.xp, kept.resources, kept.materials, kept.timePoints, kept.cards, kept.kept], [1000, 0, { wood: 10 }, { 'wolf-pelt:common': 2 }, 0, [], true]);
    assert.ok(kept.items.length > 30 && kept.items.length < 70, String(kept.items.length));
    assert.equal(e.faintForfeit({ ...lost, result: 'success' }, { keep: 0.25 }).gold, 4000);
  });

  test('Pewne trofeum comes at its count of won fights, and the count goes with the trophy', () => {
    const most = power['sure-trophy'];
    const game = { ...content, trophyByMonster: { wolf: { id: 'w' }, boar: { id: 'b' } } };
    const wolves = (count) => Array.from({ length: count }, () => ({ monsterId: 'wolf' }));
    const first = e.trophiesAtCount([...wolves(3), { monsterId: 'boar' }, { monsterId: 'no-trophy' }], {}, [], most, game);
    assert.deepEqual(first, { won: [], counts: { 'wins:wolf': 3, 'wins:boar': 1 } });
    assert.deepEqual(e.trophiesAtCount(wolves(1), { 'wins:wolf': most - 2 }, [], most, game).won, []);
    assert.deepEqual(e.trophiesAtCount(wolves(1), { 'wins:wolf': most - 1 }, [], most, game), { won: ['wolf'], counts: { 'wins:wolf': null } });
    // One that came by chance needs no count, and one held is counted no more.
    assert.deepEqual(e.trophiesAtCount(wolves(2), { 'wins:wolf': 7 }, ['wolf'], most, game), { won: [], counts: { 'wins:wolf': null } });
    assert.deepEqual(e.trophiesAtCount(wolves(2), { [e.trophyKey('wolf')]: 1 }, [], most, game), { won: [], counts: {} });
  });
});

for (const on of [true, false]) {
  describe(`the oak's privileges over the API, ${on ? 'with' : 'without'} the Bractwa module`, () => {
    const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ...(on && { BROTHERHOODS: 'on' }) });
    let cookie;
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();
    const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
    const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
    // The privileges taken, whatever the oak's acorns.
    const take = async (...leaves) => (await db()).prepare('INSERT OR REPLACE INTO brotherhood_places (character_id, state) VALUES (?, ?)').bind((await row()).id, JSON.stringify({ leaves, feasts: {} })).run();
    const skip = (minutes = 600) => (async () => (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run())();

    beforeEach(async () => {
      ({ cookie } = await signUp('dab'));
      await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
      await set(`level = 60, class_level = 60, tutorial = NULL, gold = 100000, hp = 99999, points = '{"strength":200,"vitality":200}'`);
    });

    test('Szóste polowanie: six of each a day', async () => {
      assert.deepEqual([(await character()).quickHunts.count, (await character()).quickHunts.left], [5, 5]);
      await take('sixth-hunt');
      const { quickHunts } = await character();
      assert.deepEqual([quickHunts.count, quickHunts.left, quickHunts.flash.count], on ? [6, 6, 6] : [5, 5, 5]);
      let done = 0;
      while ((await call('POST', '/api/hunts/quick', { cookie, body: { areaId: 'windfalls-edge', kind: 'flash' } })).status === 200) { done += 1; await set('hp = 99999, hp_at = 0'); }
      assert.equal(done, on ? 6 : 5);
      assert.equal((await character()).quickHunts.flash.left, 0);
    });

    test('Krótsza droga and Pełne juki: the day’s first exploration, given back when it is called back', async () => {
      await take('shortcut', 'full-bags');
      const setOut = async (minutes) => {
        const answer = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes } });
        assert.equal(answer.status, 201, JSON.stringify(answer.data).slice(0, 200));
        const { started_at: from, ends_at: till, options } = await (await db()).prepare('SELECT * FROM activities').first();
        return { wait: (till - from) / 60000, options: JSON.parse(options), view: answer.data.character };
      };
      const cancel = () => call('POST', '/api/hunts/cancel', { cookie });
      assert.deepEqual((await character()).oak, on ? { shortcut: { minutes: 30, from: 240 }, bags: true } : null);
      // Too short for the shorter way, which waits; the bags do not.
      const short = await setOut(60);
      assert.deepEqual([short.wait, short.options.bags, short.options.shortcut], [60, on ? 0.5 : undefined, undefined]);
      assert.deepEqual(short.view.oak, on ? { shortcut: { minutes: 30, from: 240 }, bags: false } : null);
      assert.equal((await cancel()).status, 200);
      const long = await setOut(240);
      assert.deepEqual([long.wait, long.options.bags, long.options.shortcut], on ? [210, 0.5, 30] : [240, undefined, undefined]);
      if (on) assert.deepEqual(long.view.oak, { shortcut: null, bags: false });
      assert.equal((await cancel()).status, 200);
      assert.deepEqual((await character()).oak, on ? { shortcut: { minutes: 30, from: 240 }, bags: true } : null);
      await setOut(240);
      await skip();
      const report = (await call('POST', '/api/hunts/claim', { cookie })).data.report;
      if (report.result === 'success') assert.equal(report.system.some((line) => line.includes('Pełne juki')), on);
      // The same day no more of either.
      await set('hp = 99999, hp_at = 0');
      const second = await setOut(240);
      assert.deepEqual([second.wait, second.options.bags], [240, undefined]);
    });

    test('Części z elit and Pewne trofeum reach the character with the report', async () => {
      await take('elite-parts', 'sure-trophy');
      let elites = 0;
      for (let i = 0; i < 12 && elites === 0; i += 1) {
        await set('hp = 99999, hp_at = 0');
        const before = JSON.parse((await row()).parts ?? '{}');
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240, seekRare: true } })).status, 201);
        await skip();
        const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
        if (report.result !== 'success') continue;
        elites = report.fights.filter((fight) => fight.elite && fight.won).length;
        const after = JSON.parse((await row()).parts ?? '{}');
        const more = Object.keys(after).reduce((sum, id) => sum + after[id] - (before[id] ?? 0), 0);
        assert.equal(more, on ? 3 * elites : 0);
        assert.equal(report.system.some((line) => line.startsWith('Części z elit: ')), on && elites > 0);
      }
      assert.ok(elites > 0, 'no elite met');
      const wins = Object.keys(JSON.parse((await row()).discovered ?? '{}')).filter((key) => key.startsWith('wins:'));
      assert.equal(wins.length > 0, on);
    });
  });
}
