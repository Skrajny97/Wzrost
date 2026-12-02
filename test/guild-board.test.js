// The Gildia as a board (1348 A; src/server/guild-board.js, GUILD_BOARD):
// off, the page keeps its tabs and the board's routes answer "not found";
// on, the page has the board's places, holding every tab of before once,
// and the mock-ups of the Laboratorium Gildii (1349 A, 1354, 1387.2: seven
// technologies to level 30, four of them on the Siedziba's buildings' ids,
// each with its icon, each level from the 11th 35% dearer and half the
// bonus, the Tropienie with a second bonus), the Oblężenie Grodu
// (1376–1382: both sides, an order only on the ring under attack, scouting
// anywhere open) and the Skrzynia Sławy (1385 A) answer for a member, in
// the shape the page reads.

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
  return { ...server, as, leader };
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

  test('the places hold every tab of the page once, with the Oblężenie and the Kącina', async () => {
    const { guildBoard, guildTabs } = (await call('GET', '/api/content')).data;
    const parts = guildBoard.places.flatMap((place) => place.parts).sort();
    assert.deepEqual(parts, [...guildTabs.map((tab) => tab.id), 'siege', 'shrine'].sort());
    assert.equal(guildBoard.art, content.guilds.board.art);
  });

  test('the Laboratorium: seven technologies to level 30, dearer and half the bonus from the 11th', async () => {
    await leader();
    const lab = (await as('wodz', 'GET', '/api/guild/laboratory')).data;
    const { technologies } = content.guilds.laboratory;
    assert.deepEqual(
      lab.buildings.map((technology) => [technology.id, technology.name, technology.art]),
      technologies.map((technology) => [technology.id, technology.name, technology.art]),
    );
    // The Siedziba's buildings keep their ids there, so their levels carry
    // over, under the technologies' names (1387.2).
    for (const building of content.guilds.seat.buildings) {
      const technology = lab.buildings.find((one) => one.id === building.id);
      assert.ok(technology && technology.name !== building.name, building.id);
    }
    assert.ok(lab.buildings.every((technology) => technology.maxLevel === 30));
    const banner = lab.buildings.find((technology) => technology.id === 'guild-banner');
    // Level 14 at 1% a level to the 10th and half of it after: 12%.
    assert.equal(banner.level, 14);
    assert.match(banner.effect, /^\+12% /);
    // Level 15 costs 50 000 gold × 1.35^5, to the hundred.
    assert.equal(banner.next.cost.gold, Math.round((50000 * 1.35 ** 5) / 100) * 100);
    const scouts = lab.buildings.find((technology) => technology.id === 'scouts-house');
    assert.equal(scouts.effect.split(', ').length, 2);
    assert.equal(lab.texts.title, content.guilds.laboratory.texts.title);
    assert.equal((await as('wodz', 'POST', '/api/guild/laboratory/donate', { buildingId: 'workshop', gold: 1000, resource: 0 })).status, 409);
  });

  test('the Oblężenie: both sides, an order on the ring under attack, scouting on it too', async () => {
    await leader();
    const siege = (await as('wodz', 'GET', '/api/guild/siege')).data;
    assert.deepEqual(Object.keys(siege.sides).sort(), ['attack', 'defend']);
    const attack = siege.sides.attack;
    assert.equal(attack.turn.of, 18);
    assert.ok(attack.turn.endsAt > TUESDAY && attack.turn.endsAt <= TUESDAY + 4 * 3600000);
    assert.equal(attack.orders.of, 1);
    // The ring under attack is the walls: the Sala Narad is shut.
    assert.equal((await as('wodz', 'POST', '/api/guild/siege/order', { side: 'attack', section: 'hall', way: 'storm' })).status, 409);
    const given = await as('wodz', 'POST', '/api/guild/siege/order', { side: 'defend', section: 'lower-yard', way: 'repair' });
    assert.equal(given.status, 200);
    assert.deepEqual(given.data.sides.defend.order, { section: 'lower-yard', way: 'repair' });
    assert.equal(given.data.sides.defend.sections['lower-yard'].ours, 1);
    assert.equal((await as('wodz', 'POST', '/api/guild/siege/order', { side: 'attack', section: 'gate', way: 'scout' })).status, 200);
    assert.equal((await as('wodz', 'POST', '/api/guild/siege/order', { side: 'attack', section: 'gate', way: 'pitch' })).status, 400);
  });

  test('the Skrzynia Sławy: the tiers, the one reached and what the next lacks', async () => {
    await leader();
    const chest = (await as('wodz', 'GET', '/api/guild/fame-chest')).data;
    assert.deepEqual(chest.tiers.map((tier) => tier.roman), ['I', 'II', 'III', 'IV', 'V']);
    assert.deepEqual(chest.tiers.map((tier) => tier.fame), [100, 250, 500, 1000, 2000]);
    assert.equal(chest.reached, '3');
    assert.deepEqual(chest.next, { id: '4', roman: 'IV', missing: 1000 - chest.fame });
    assert.equal(chest.low, true);
  });
});
