// The hand-over of a Drużyna's founder role (src/server/parties.js:
// handPartyLead; the author, 20.11.2026: „Dodaj też opcje przekazania
// pozycji lidera w drużynie”; since 1.12.2026 the role is the founder's,
// Założyciel, 1285): the founder names a member, who invites, takes back
// invitations and removes members from then on, and stays in the party as
// an ordinary member. The role gives nothing else: every member sets out
// with the copies of the others, and a trip under way goes on as it set out.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { handPartyLead } from '../src/server/parties.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

describe("the hand-over of a Drużyna's founder role", () => {
  const { call, db, signUp } = useServer();
  const cookies = {};

  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, class_level = 30 WHERE name = ?').bind(name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const idOf = async (name) => (await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
  const founderName = async () => (await (await db()).prepare('SELECT c.name FROM parties p JOIN characters c ON c.id = p.leader_id').first())?.name;
  const trip = { areaId: 'mossy-boulders', minutes: 30 };

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
    await player('trzeci', 'Trzeci');
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
  });

  test('the founder hands its role to a member and stays in the party as an ordinary one', async () => {
    const handed = await as('lider', 'POST', '/api/party/lead', { characterId: await idOf('Druh') });
    assert.equal(handed.status, 200, JSON.stringify(handed.data));
    assert.equal(handed.data.text, 'Rola założyciela należy teraz do: Druh.');
    assert.deepEqual(
      handed.data.party.members.map((one) => [one.name, one.leader, one.own]),
      [
        ['Lider', false, true],
        ['Druh', true, false],
      ],
    );
    assert.equal(await founderName(), 'Druh');
  });

  test('refused to one who is not the founder, for one not in the party and for the founder itself, with nothing changed', async () => {
    const druh = await idOf('Druh');
    const notFounder = await as('druh', 'POST', '/api/party/lead', { characterId: await idOf('Lider') });
    assert.equal(notFounder.status, 403);
    assert.equal(notFounder.data.error.code, 'not_leader');
    assert.equal(notFounder.data.error.message, 'Rolę założyciela przekazuje założyciel.');
    assert.equal((await as('trzeci', 'POST', '/api/party/lead', { characterId: druh })).data.error.code, 'not_leader');
    for (const characterId of [await idOf('Trzeci'), 999999, 'Druh', null]) {
      const stranger = await as('lider', 'POST', '/api/party/lead', { characterId });
      assert.equal(stranger.status, 404, String(characterId));
      assert.equal(stranger.data.error.code, 'no_member');
    }
    const self = await as('lider', 'POST', '/api/party/lead', { characterId: await idOf('Lider') });
    assert.equal(self.status, 400);
    assert.equal(self.data.error.message, 'Ta rola już należy do Ciebie.');
    assert.equal(await founderName(), 'Lider');
  });

  test('two hand-overs at once (a double tap): one saves, the other hears the party changed', async () => {
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' });
    await as('trzeci', 'POST', '/api/party/accept', { partyId: data.party.id });
    const [druh, trzeci] = [await idOf('Druh'), await idOf('Trzeci')];
    const database = await db();
    const racing = meanwhile(database, /UPDATE parties SET leader_id = \? WHERE id = \? AND leader_id = \?/, () =>
      database.prepare('UPDATE parties SET leader_id = ? WHERE id = ?').bind(druh, data.party.id).run(),
    );
    await assert.rejects(
      handPartyLead({ request: posted('/api/party/lead', cookies.lider, { characterId: trzeci }), env: { DB: racing }, now: Date.now() }),
      (error) => error.status === 409 && error.code === 'changed',
    );
    assert.ok(racing.done);
    assert.equal(await founderName(), 'Druh');
  });

  test('the new founder invites, takes back and removes; the old one no longer does; both set out with the copies, asked nothing', async () => {
    await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' });
    assert.equal((await as('lider', 'POST', '/api/party/lead', { characterId: await idOf('Druh') })).status, 200);
    assert.deepEqual((await as('druh', 'GET', '/api/party')).data.party.invited.map((one) => one.name), ['Trzeci']);
    assert.equal((await as('lider', 'POST', '/api/party/cancel', { characterId: await idOf('Trzeci') })).data.error.code, 'not_leader');
    assert.equal((await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' })).data.error.code, 'not_leader');
    assert.equal((await as('lider', 'POST', '/api/party/kick', { characterId: await idOf('Druh') })).data.error.code, 'not_leader');
    assert.deepEqual((await as('druh', 'POST', '/api/party/cancel', { characterId: await idOf('Trzeci') })).data.party.invited, []);
    // Either sets out with the other's copy, the old founder too.
    const went = await as('lider', 'POST', '/api/party/hunt', trip);
    assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 300));
    assert.deepEqual(went.data.went, ['Druh']);
    assert.equal((await as('lider', 'POST', '/api/hunts/cancel')).status, 200);
    assert.equal((await as('lider', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    await (await db()).prepare('DELETE FROM activities').run();
    const kicked = await as('druh', 'POST', '/api/party/kick', { characterId: await idOf('Lider') });
    assert.equal(kicked.status, 200, JSON.stringify(kicked.data));
  });

  test('a trip under way keeps its crew as it set out when the role is handed over', async () => {
    assert.equal((await as('lider', 'POST', '/api/party/hunt', { ...trip, avoidRare: true })).status, 201);
    const read = async () => (await (await db()).prepare('SELECT c.name, a.options, a.seed, a.ends_at FROM activities a JOIN characters c ON c.id = a.character_id ORDER BY c.name').all()).results;
    const before = await read();
    assert.equal((await as('lider', 'POST', '/api/party/lead', { characterId: await idOf('Druh') })).status, 200);
    assert.deepEqual(await read(), before);
    const { party } = JSON.parse(before[0].options);
    assert.deepEqual([party.leader, party.roster.map((one) => one.name), party.encounter.avoidRare], ['Lider', ['Lider', 'Druh'], true]);
  });
});
