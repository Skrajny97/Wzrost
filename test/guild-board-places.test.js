// The plac grodu wired to the real parts (1348 A, 1387.1, 1387.6; GUILD_BOARD):
// the Tablica holds the Próby and the Prośby Gildii as they are, with their
// real data and their dots (the accepted mock-up 1387.6: „Próby i Prośby,
// bez zmian”); the Laboratorium's part answers with the guild's real
// technologies; the Sława over the board is the guild's own of this week.
// The Oblężenie stays the siege's own (guild-board.test.js).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('the plac grodu on its real parts', () => {
  const { call, db, signUp } = useServer({ GUILD_BOARD: 'on', GUILD_WARS: 'on' });
  const cookies = {};
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await run("UPDATE characters SET level = 30, class_level = 25, gold = 5000, herbs = '{}', potions = '{}' WHERE name = ?", name);
  }

  beforeEach(async () => {
    await player('mistrz', 'Mistrz');
    await player('druh', 'Druh');
    await as('mistrz', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const guildId = (await as('mistrz', 'GET', '/api/guild')).data.guild.id;
    await as('mistrz', 'POST', '/api/guild/invite', { name: 'Druh' });
    assert.equal((await as('druh', 'POST', '/api/guild/accept', { guildId })).status, 200);
  });

  test('the Tablica holds the Próby and the Prośby, the Laboratorium the technologies', async () => {
    const { guildBoard, guildTabs } = (await call('GET', '/api/content')).data;
    const notice = guildBoard.places.find((place) => place.id === 'notice');
    assert.deepEqual([notice.name, notice.parts, notice.line], ['Tablica', ['trials', 'requests'], 'Próby i Prośby Gildii']);
    // Each part under its tab's name of before.
    assert.deepEqual(
      notice.parts.map((part) => guildTabs.find((tab) => tab.id === part)?.name),
      content.guilds.tabs.filter((tab) => notice.parts.includes(tab.id)).map((tab) => tab.name),
    );
    assert.deepEqual(guildBoard.places.find((place) => place.id === 'laboratory').parts, ['seat']);
    const lab = (await as('druh', 'GET', '/api/guild/laboratory')).data;
    assert.equal(lab.guild.tag, 'LB');
    assert.equal(lab.buildings.length, content.guilds.laboratory.technologies.length);
  });

  // The page (guild-war.js, landsAlone) shows the Wojna's league as the tab
  // of before while the one drawn before the Oblężenia is fought, till that
  // week's end, under the tab's name; with no league, the Krainy alone,
  // under their own (1382 A).
  test("the Namiot Wojenny's second part: with no league of the wars, the Krainy alone, under their own name (1382 A)", async () => {
    const { guildBoard, guildTabs } = (await call('GET', '/api/content')).data;
    const tent = guildBoard.places.find((place) => place.id === 'tent');
    assert.deepEqual([tent.parts, tent.line], [['siege', 'war'], 'Oblężenia i krainy pod sztandarem']);
    assert.equal(guildBoard.partNames.war, 'Krainy');
    assert.equal(guildTabs.find((tab) => tab.id === 'war').name, 'Wojna');
    // The guild has no league this week (no rival here, and no new league
    // is drawn where the Oblężenia are on): the Wojna answers with none, so
    // the part is the Krainy alone till the week's end.
    const war = await as('druh', 'GET', '/api/guild/war');
    assert.equal(war.status, 200, JSON.stringify(war.data).slice(0, 200));
    assert.deepEqual([war.data.league, war.data.week.endsAt > war.data.now], [null, true]);
    const lands = await as('druh', 'GET', '/api/guild/lands');
    assert.equal(lands.status, 200, JSON.stringify(lands.data).slice(0, 200));
  });

  test("the Tablica's Prośby and Próby answer with the guild's own, and a gift lights the asker's dot", async () => {
    await run(`UPDATE characters SET materials = '{"wolf-pelt:common":4}' WHERE name = 'Druh'`);
    const asked = await as('mistrz', 'POST', '/api/guild/requests', { kind: 'material', key: 'wolf-pelt:common', count: 5 });
    assert.equal(asked.status, 200, JSON.stringify(asked.data).slice(0, 300));
    const seen = (await as('druh', 'GET', '/api/guild/requests')).data;
    assert.deepEqual(
      seen.requests.map((request) => [request.name, request.goods.key, request.left, request.have]),
      [['Mistrz', 'wolf-pelt:common', 5, 4]],
    );
    assert.equal((await as('mistrz', 'GET', '/api/guild/todo')).data.todo.requests, false);
    assert.equal((await as('druh', 'POST', '/api/guild/requests/give', { requestId: seen.requests[0].id, count: 2 })).status, 200);
    // A gift to thank for: the Tablica's dot on the board (its Prośby).
    assert.equal((await as('mistrz', 'GET', '/api/guild/todo')).data.todo.requests, true);
    const trials = await as('druh', 'GET', '/api/guild/trials');
    assert.equal(trials.status, 200);
    assert.ok(trials.data.bar, JSON.stringify(trials.data).slice(0, 200));
  });

  test("the Sława over the board is the guild's own of this week", async () => {
    const chest = (await as('mistrz', 'GET', '/api/guild/fame-chest')).data;
    assert.equal(chest.guild.tag, 'LB');
    assert.equal(chest.guildFame, 0);
    assert.equal(chest.reached, null);
    assert.deepEqual(chest.next, { id: '1', roman: 'I', missing: 100 });
  });
});
