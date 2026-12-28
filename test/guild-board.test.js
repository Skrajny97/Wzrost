// The Gildia as a board (1348 A; src/server/guild-board.js, GUILD_BOARD):
// off, the page keeps its tabs and the board's routes answer "not found";
// on, the page has the board's places, holding every tab of before once,
// and the mock-ups of the Laboratorium Gildii (1349 A, 1354, 1387.2: seven
// technologies to level 30, four of them on the Siedziba's buildings' ids,
// each with its icon, each level from the 11th 35% dearer and half the
// bonus, the Tropienie with a second bonus) and the Skrzynia Sławy (1385 A)
// answer for a member, in the shape the page reads. The Oblężenie Grodu is
// built: guild-siege.test.js and guild-siege-api.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
// Tuesday of the week of 30 November 2026, at noon in Poland.
const TUESDAY = Date.UTC(2026, 11, 1, 11);

function guildServer(vars) {
  const server = useServer({ TEST_CLOCK: 'on', ...vars });
  const cookies = {};
  const as = (login, method, path, body) => server.call(method, path, { cookie: cookies[login], body, now: TUESDAY });
  const run = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).run();
  async function leader() {
    ({ cookie: cookies.wodz } = await server.signUp('wodz'));
    await server.call('POST', '/api/character', { cookie: cookies.wodz, body: { name: 'Wódz', classId: 'warrior', appearance: 'female' }, now: TUESDAY });
    await run('UPDATE characters SET level = 146, class_level = 99, gold = 5000 WHERE name = ?', 'Wódz');
    await run('UPDATE sessions SET expires_at = ?', TUESDAY + 60 * DAY);
    assert.equal((await as('wodz', 'POST', '/api/guild/found', { name: 'Gontyna', tag: 'GT' })).status, 200);
  }
  // A member of the leader's guild, of an account of its own.
  async function member(login, name) {
    ({ cookie: cookies[login] } = await server.signUp(login));
    await server.call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'archer', appearance: 'male' }, now: TUESDAY });
    await run('UPDATE characters SET level = 120 WHERE name = ?', name);
    await run('UPDATE sessions SET expires_at = ?', TUESDAY + 60 * DAY);
    await run(
      "INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT c.id, m.guild_id, 'member', 2 FROM characters c, guild_members m JOIN characters l ON l.id = m.character_id WHERE c.name = ? AND l.name = ?",
      name,
      'Wódz',
    );
  }
  return { ...server, as, leader, member };
}

describe('the Gildia board, off', () => {
  const { as, call, leader } = guildServer({});

  test('the page keeps its tabs and the routes are not there', async () => {
    await leader();
    assert.equal((await call('GET', '/api/content')).data.guildBoard, null);
    for (const path of ['/api/guild/laboratory', '/api/guild/siege', '/api/guild/fame-chest']) assert.equal((await as('wodz', 'GET', path)).status, 404, path);
  });
});

describe('the Gildia board, on', () => {
  const { as, call, leader } = guildServer({ GUILD_BOARD: 'on', GUILD_WARS: 'on' });

  test('the places hold every tab of the page once, with the Oblężenie, the Kącina, the Członkowie (#448), the Kronika and the Sala Narad’s first page', async () => {
    const { guildBoard, guildTabs } = (await call('GET', '/api/content')).data;
    const parts = guildBoard.places.flatMap((place) => place.parts).sort();
    assert.deepEqual(parts, [...guildTabs.map((tab) => tab.id), 'siege', 'shrine', 'members', 'chronicle', 'hall'].sort());
    // The Sala Narad opens on its first page (guild-hall.js, 3786), then its Członkowie (#448).
    assert.deepEqual(guildBoard.places.find((place) => place.id === 'hall').parts, ['hall', 'members', 'guild', 'chronicle', 'stall']);
    assert.equal(guildBoard.art, content.guilds.board.art);
  });
});
