// The achievements of 0.8.114 count what the characters had done before them, as far as
// the base still remembers (migration 0371; a player, 31.12.2026: no team fight won,
// though there had been many; the author: „żeby sczytywało stare walki”): each count
// becomes the greater of what was counted and what stands in the rows.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const statements = readFileSync(new URL('../migrations/0371_deeds_before.sql', import.meta.url), 'utf8')
  .replace(/^--.*$/gm, '')
  .split(';')
  .map((one) => one.trim())
  .filter(Boolean);

describe('what was done before the achievements counted it', () => {
  const { call, db, signUp } = useServer();

  test('the team fights won, the blows in the lair, the help, the trips and the trials, each once', async () => {
    const database = await db();
    const ids = [];
    for (const [who, name] of [['pierwszy', 'Pierwsza'], ['drugi', 'Druga'], ['trzeci', 'Trzecia']]) {
      const { cookie } = await signUp(who);
      await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' } });
      ids.push((await database.prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id);
    }
    const [one, two, three] = ids;
    const run = (sql, ...binds) => database.prepare(sql).bind(...binds).run();
    const fight = (attacker, defender, result) =>
      run('INSERT INTO team_arena_fights (attacker_id, defender_id, created_at, result, attacker_change, defender_change, attacker_rating, defender_rating, seed) VALUES (?, ?, 1, ?, 0, 0, 1000, 1000, ?)', attacker, defender, result, 's');
    for (const result of ['win', 'win', 'loss', 'win']) await fight(one, two, result);
    await fight(two, one, 'loss');
    for (let hit = 0; hit < 5; hit += 1) await run("INSERT INTO guild_beast_hits (beast_id, character_id, day, damage, created_at) VALUES (1, ?, '2026-12-30', 10, 1)", one);
    for (let help = 0; help < 2; help += 1) await run("INSERT INTO guild_helps (guild_id, week, helper_id, owner_id, target, cut, created_at) VALUES (1, '2026-12-28', ?, ?, ?, 1, 1)", two, one, `t${help}`);
    // A chest taken and one that waits still.
    await run("INSERT INTO guild_five_members (five_id, character_id, user_id, day, vote, sat_at, claimed_at) VALUES (1, ?, 1, '2026-12-29', 'guild', 1, 2), (2, ?, 1, '2026-12-30', 'guild', 1, NULL)", one, one);
    // Two trials done, one of which has brought its points already.
    for (const [trial, [state, known]] of [['done', true], ['done', false], ['active', false]].entries()) {
      const { meta } = await run("INSERT INTO guild_trials (guild_id, week, character_id, trial, kind, count, state, taken_at) VALUES (1, '2026-12-28', ?, ?, 'killAny', 1, ?, 1)", two, trial, state);
      if (known) await run("INSERT INTO fame_trials (trial_id, week) VALUES (?, '2026-12-28')", meta.last_row_id);
    }
    // The first counted one win already, the second more blows than the rows hold.
    await run('UPDATE characters SET feats = ? WHERE id = ?', JSON.stringify({ teamWins: 1, monsters: 7 }), one);
    await run('UPDATE characters SET feats = ? WHERE id = ?', JSON.stringify({ guildHelps: 9 }), two);
    const feats = async (id) => JSON.parse((await database.prepare('SELECT feats FROM characters WHERE id = ?').bind(id).first()).feats ?? '{}');
    const untouched = await feats(three);
    assert.equal(statements.length, 5);
    for (let twice = 0; twice < 2; twice += 1) {
      for (const sql of statements) await database.prepare(sql).run();
      assert.deepEqual(await feats(one), { teamWins: 3, monsters: 7, beastHits: 5, gateTrips: 1 });
      assert.deepEqual(await feats(two), { guildHelps: 9, trialsDone: 1 });
      assert.deepEqual(await feats(three), untouched);
    }
  });
});
