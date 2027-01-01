// What an answer with the character counts is kept in the Worker's memory for the next one
// (src/server/kept-counts.js; DECISIONS.md, „Lżejsze odpowiedzi serwera”): every answer says just
// what a Worker that has just started would say, whatever changed in between, in the simplified
// mode and out of it, for the character and for its companions; and the counts are really kept.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, generateItem } from '../src/engine/index.js';
import { characterView, loadPlayer } from '../src/server/characters.js';
import { readFeatures } from '../src/server/features.js';
import { runInLanguage } from '../src/server/i18n.js';
import { forgetCounts, keptCounts, keptSize, once } from '../src/server/kept-counts.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

test('a count is made once for what it hangs on, and anew once any of that changes', () => {
  let made = 0;
  const count = (about, key) => once(keptCounts(about), key, () => (made += 1));
  assert.deepEqual([count(['bag', { level: 5 }], 'a'), count(['bag', { level: 5 }], 'a'), count(['bag', { level: 5 }], 'b')], [1, 1, 2]);
  assert.deepEqual([count(['bag', { level: 6 }], 'a'), count(['bag', { level: 5 }], 'a')], [3, 1]);
  // Null is an answer too.
  const counts = keptCounts(['null']);
  assert.equal(once(counts, 'x', () => null), null);
  assert.equal(once(counts, 'x', () => 7), null);
  forgetCounts();
  assert.equal(count(['bag', { level: 5 }], 'a'), 4);
});

test('the memory stays small: those asked for longest ago go first', () => {
  forgetCounts();
  const long = 'x'.repeat(100_000);
  for (let n = 0; n < 300; n += 1) {
    assert.equal(once(keptCounts(['one', n]), `${n} ${long}`, () => n), n);
    // The first one is asked for all the time.
    keptCounts(['one', 0]);
    assert.ok(keptSize() < 10_300_000, String(keptSize()));
  }
  assert.ok(keptSize() > 9_000_000);
  const still = (n) => keptCounts(['one', n]).has(`${n} ${long}`);
  assert.deepEqual([still(0), still(1), still(150), still(298), still(299)], [true, false, false, true, true]);
  forgetCounts();
  assert.equal(keptSize(), 0);
});

describe('the answer with the character', () => {
  const ENV = { PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', ENGLISH: 'on' };
  const { call, db, signUp } = useServer(ENV);
  const item = (baseId, level, rarityId, seed, more = {}) => ({ ...generateItem({ baseId, level, rarityId }, createRng(seed), content), ...more });

  // The answer is made here, in the test's own process, from the server's base: the Worker's memory
  // is the Worker's own, out of the test's reach.
  test('says the same as one counted anew, through changes of the gear, the level, the points, the mode and the language', async () => {
    const { cookie } = await signUp('pamiec');
    await call('POST', '/api/character', { cookie, body: { name: 'Pamiec', classId: 'warrior', appearance: 'female' } });
    const base = await db();
    readFeatures(ENV);
    const run = (sql, ...binds) => base.prepare(sql).bind(...binds).run();
    const give = async (data, slot = null) => (await run('INSERT INTO items (character_id, slot, data, created_at) VALUES ((SELECT id FROM characters LIMIT 1), ?, ?, 0)', slot, JSON.stringify(data))).meta.last_row_id;
    await run('UPDATE characters SET level = 40, class_level = 40, gold = 90000, tutorial = NULL');
    await give(item('sword', 30, 'common', 'w', { upgrade: 9 }), 'weapon');
    const bag = [];
    for (const [n, baseId] of ['sword', 'sword', 'chainmail', 'helmet', 'boots', 'shield', 'ring', 'aspergillum', 'staff'].entries()) bag.push(await give(item(baseId, 30 + n, n % 2 ? 'rare' : 'epic', `b${n}`, { upgrade: n % 3 })));
    await run("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 2, 0, 0 FROM characters");
    const [candidate] = (await call('GET', '/api/settlement', { cookie })).data.settlement.companions.candidates;
    assert.equal((await call('POST', '/api/settlement/hire', { cookie, body: { candidateId: candidate.id } })).status, 200);

    const { id: userId } = await base.prepare('SELECT user_id AS id FROM characters LIMIT 1').first();
    const now = Date.now();
    let counted = 0;
    const seen = async (lang) => {
      const player = await loadPlayer(base, userId, now);
      const view = runInLanguage(lang, () => characterView(player, now));
      counted += view.bag.filter((one) => one.bare || one.verdict || one.companionBare || one.companionVerdicts).length;
      return structuredClone(JSON.parse(JSON.stringify(view)));
    };
    const steps = [
      () => {},
      () => call('POST', '/api/character/simple', { cookie, body: { on: true } }),
      () => call('POST', `/api/items/${bag[1]}/equip`, { cookie }),
      () => run('UPDATE characters SET level = 43, class_level = 42'),
      () => run("UPDATE items SET data = json_set(data, '$.upgrade', 7) WHERE id = ?", bag[2]),
      () => call('POST', '/api/character/simple', { cookie, body: { on: false } }),
      () => run('DELETE FROM items WHERE id = ?', bag[4]),
    ];
    forgetCounts();
    for (const [n, step] of steps.entries()) {
      await step();
      for (const lang of ['pl', 'en']) {
        const first = await seen(lang);
        assert.deepEqual(await seen(lang), first, `krok ${n}, ${lang}: z pamięci`);
      }
      const kept = await seen('pl');
      forgetCounts();
      assert.deepEqual(await seen('pl'), kept, `krok ${n}: od nowa`);
    }
    assert.ok(counted > 0);
  });
});
