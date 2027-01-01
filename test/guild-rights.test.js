// Who may do what in a guild (src/server/guild-rights.js; GUILD_PEOPLE; DECISIONS.md,
// „Gildia: członkowie, karta członka i własne rangi”): the usual rights of the ranks every
// guild has, those the leader changed, the guild's own ranks, and all of it as before
// without the switch.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { people, ranks } = content.guilds;
const ids = people.rights.map(({ id }) => id);

test('the data: each standing rank, seal and picture is there, and nobody may more than the deputy', () => {
  for (const rights of Object.values(people.standing)) for (const id of rights) assert.ok(ids.includes(id), id);
  assert.deepEqual(people.standing.deputy, ids);
  assert.ok(people.seals.some(({ id }) => id === people.seal));
  // One seal for each rank of the guild's own beside the deputy's.
  assert.ok(people.seals.length > people.own.most);
});

for (const [name, flags, here] of [
  ['with the Oblężenia', {}, ids.filter((id) => id !== 'keeper')],
  ['with the Opiekun Grodu', { GUILD_KEEPER: 'on' }, ids.filter((id) => id !== 'siege')],
]) {
  describe(`a guild and its ranks, ${name}`, () => {
    const { call, db, signUp } = useServer({ GUILD_BOARD: 'on', GUILD_PEOPLE: 'on', ...flags });
    test('the four every guild has, one of its own between them, and what each may do', async () => {
      const { cookie } = await signUp('lowczyni');
      await call('POST', '/api/character', { cookie, body: { name: 'Łowczyni', classId: 'warrior', appearance: 'female' } });
      const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
      await run("UPDATE characters SET level = 40, gold = 5000 WHERE name = 'Łowczyni'");
      await call('POST', '/api/guild/found', { cookie, body: { name: 'Sfora', tag: 'SF' } });
      const guild = async () => (await call('GET', '/api/guild', { cookie })).data.guild;
      const first = await guild();
      assert.deepEqual(first.ranks.map(({ id, name }) => [id, name]), Object.entries(ranks.names));
      assert.deepEqual(first.ranks.map(({ may }) => may), [here, here, ['chest', 'forum'], ['forum']]);
      assert.deepEqual([first.rankId, first.may, first.members[0].rankId], ['leader', here, 'leader']);
      // One of its own, and the Nowicjusz without the Forum.
      await run(`INSERT INTO guild_ranks (guild_id, name, name_key, seal, rights, created_at) VALUES (${first.id}, 'Taktyk', 'taktyk', 'hunters', '["rally","chest"]', 1)`);
      await run(`INSERT INTO guild_ranks (guild_id, standing, rights, created_at) VALUES (${first.id}, 'novice', '[]', 1)`);
      const { ranks: later } = await guild();
      assert.deepEqual(later.map(({ name }) => name), ['Lider', 'Zastępca', 'Taktyk', 'Członek', 'Nowicjusz']);
      assert.deepEqual([later[2].may, later[4].may], [['chest', 'rally'], []]);
      // As a member with that rank, as a Nowicjusz, and once the rank is gone.
      const as = async (rank, until = null) => {
        await run('UPDATE guild_members SET role = ?, rank_id = ?, probation_until = ?', 'member', rank, until);
        const { rankId, may, members } = await guild();
        assert.equal(members[0].rankId, rankId);
        return [rankId, may];
      };
      assert.deepEqual(await as(later[2].id, 9e12), [later[2].id, ['chest', 'rally']]);
      assert.deepEqual(await as(null, 9e12), ['novice', []]);
      assert.deepEqual(await as(987, null), ['member', ['chest', 'forum']]);
    });
  });
}

describe('without the switch', () => {
  const { call, db, signUp } = useServer({ GUILD_BOARD: 'on' });
  test('nothing of it is in the answer', async () => {
    const { cookie } = await signUp('lowczyni');
    await call('POST', '/api/character', { cookie, body: { name: 'Łowczyni', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET level = 40, gold = 5000 WHERE name = 'Łowczyni'").run();
    await call('POST', '/api/guild/found', { cookie, body: { name: 'Sfora', tag: 'SF' } });
    const { guild } = (await call('GET', '/api/guild', { cookie })).data;
    assert.deepEqual([guild.ranks, guild.may, guild.rankId, guild.members[0].rankId], [undefined, undefined, undefined, undefined]);
    assert.equal(guild.rankName, 'Lider');
  });
});
