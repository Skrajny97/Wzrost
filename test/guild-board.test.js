// The Gildia as a board (1348 A; src/server/guild-board.js, GUILD_BOARD):
// off, the page keeps its tabs and the board's routes answer "not found";
// on, the page has the board's places, holding every tab of before once,
// and the mock-ups of the Laboratorium Gildii (1349 A, 1354, 1387.2: seven
// technologies to level 30, four of them on the Siedziba's buildings' ids,
// each with its icon, each level from the 11th 35% dearer and half the
// bonus, the Tropienie with a second bonus), the Oblężenie Grodu
// (1376–1382: both sides, an order only on the ring under attack, scouting
// anywhere open) with its players' fights (1388: the clashes on the
// sections paired the strongest with the strongest, scouting and a ruse
// apart, the character's own clash, and at the Sala Narad, on ?siege=hall,
// no orders but the champions' duels, the champions drawn by the server
// when nobody put any up, put up by the leader, and a fight to watch) and
// the Skrzynia Sławy (1385 A) answer for a member, in the shape the page
// reads.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { drawChampions, pairClashes } from '../src/server/guild-board.js';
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

describe("the siege's players' fights (1388)", () => {
  test('the clashes pair the strongest with the strongest; scouting and a ruse do not fight', () => {
    const order = (name, way, strength) => ({ name, way, strength });
    const { pairs, alone } = pairClashes(
      [order('Ziemowit', 'storm', 1300), order('Bogna', 'scout', 9000), order('Radogost', 'sap', 980), order('Wszebora', 'volley', 1160)],
      [order('Lubomira', 'repair', 1136), order('Bożydar', 'man', 1232), order('Czcibor', 'feint', 9000)],
    );
    assert.deepEqual(
      pairs.map((pair) => [pair.attack.name, pair.defend.name]),
      [
        ['Ziemowit', 'Bożydar'],
        ['Wszebora', 'Lubomira'],
      ],
    );
    // Whoever is left has no pair; the scout and the ruse are no one's pair.
    assert.deepEqual(
      alone.map((one) => one.name),
      ['Radogost'],
    );
    const more = pairClashes([order('Ziemowit', 'storm', 1300)], [order('Bożydar', 'man', 1232), order('Lubomira', 'pitch', 1136)]);
    assert.deepEqual(
      more.alone.map((one) => one.name),
      ['Lubomira'],
    );
    assert.deepEqual(pairClashes([order('Bogna', 'feint', 1000)], [order('Bożydar', 'man', 1232)]), { pairs: [], alone: [order('Bożydar', 'man', 1232)] });
  });

  test("the server draws the champions from those who gave an order, from everyone when they are too few", () => {
    const members = Array.from({ length: 12 }, (_, index) => ({ id: index + 1 }));
    const ordered = members.filter((member) => member.id % 2 === 0);
    const drawn = drawChampions(members, ordered, 5, 'siege-hall:7:13');
    assert.equal(drawn.length, 5);
    assert.equal(new Set(drawn).size, 5);
    assert.ok(drawn.every((one) => ordered.includes(one)));
    // The same draw for the same guild and turn; another turn's differs.
    assert.deepEqual(drawChampions(members, ordered, 5, 'siege-hall:7:13'), drawn);
    assert.ok(['14', '15', '16', '17'].some((turn) => drawChampions(members, ordered, 5, `siege-hall:7:${turn}`).some((one, index) => one !== drawn[index])));
    // Four who gave an order are too few: the five come from all twelve.
    const few = drawChampions(members, ordered.slice(0, 4), 5, 'siege-hall:7:13');
    assert.equal(new Set(few).size, 5);
    assert.ok(few.every((one) => members.includes(one)));
    // A guild of three puts up all three.
    assert.deepEqual(new Set(drawChampions(members.slice(0, 3), [], 5, 'x')), new Set(members.slice(0, 3)));
  });
});

describe('the Gildia board, off', () => {
  const { as, call, leader } = guildServer({});

  test('the page keeps its tabs and the routes are not there', async () => {
    await leader();
    assert.equal((await call('GET', '/api/content')).data.guildBoard, null);
    for (const path of ['/api/guild/laboratory', '/api/guild/siege', '/api/guild/fame-chest']) assert.equal((await as('wodz', 'GET', path)).status, 404, path);
  });
});

describe('the Gildia board, on', () => {
  const { as, call, leader, member } = guildServer({ GUILD_BOARD: 'on', GUILD_WARS: 'on' });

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

  test("the Oblężenie's clashes: the pairs of each section, who had no pair and the character's own", async () => {
    await leader();
    const { sides } = (await as('wodz', 'GET', '/api/guild/siege')).data;
    // Attacking, the guild's only member on the Gate fought the Wilcza
    // Wataha's strongest there, and won; the other two had no pair.
    const { clashes } = sides.attack;
    assert.equal(clashes.turn, sides.attack.turn.number - 1);
    const gate = clashes.sections.find((one) => one.section === 'gate');
    assert.deepEqual(
      gate.pairs.map((pair) => [pair.ours.name, pair.theirs.name, pair.won]),
      [['Wódz', 'Bożydar', true]],
    );
    assert.deepEqual(
      gate.alone.map((one) => one.name),
      ['Czcibor', 'Lubomira'],
    );
    assert.deepEqual(clashes.own, { result: 'won', rival: gate.pairs[0].theirs });
    // Where only one guild stood, nobody fought.
    assert.deepEqual(
      clashes.sections.map((one) => one.section),
      ['gate'],
    );
    // Defending, the Krucza Straż's strongest beat it on the Lower Courtyard.
    assert.equal(sides.defend.clashes.own.result, 'lost');
    assert.equal(sides.defend.clashes.own.rival.name, 'Gniewosz');
    // Each fight to watch, on the Arena's sand: one duel, a character on
    // each side.
    const replay = (await as('wodz', 'GET', '/api/guild/siege/replay')).data;
    assert.equal(replay.board, 'arena-board');
    assert.equal(replay.fight.allies.length, 1);
    assert.equal(replay.fight.enemies.length, 1);
    assert.ok(replay.fight.events.length > 0);
  });

  test('the Sala Narad: no orders, the champions drawn by the server or put up by the leader', async () => {
    await leader();
    await member('woj', 'Wojsław');
    const attack = (await as('wodz', 'GET', '/api/guild/siege?siege=hall')).data.sides.attack;
    assert.equal(attack.ring, 3);
    assert.equal(attack.order, null);
    assert.equal(attack.clashes, null);
    const { hall } = attack;
    assert.equal(hall.count, content.guilds.siege.champions);
    assert.equal(hall.canSet, true);
    // A guild of two puts up both; last turn the server drew them.
    assert.deepEqual(hall.champions.map((one) => one.name).sort(), ['Wojsław', 'Wódz']);
    assert.equal(hall.last.drawn, true);
    assert.deepEqual(
      hall.last.duels.map((duel) => duel.theirs.name),
      ['Bożydar', 'Czcibor'],
    );
    assert.deepEqual(hall.last.duels.map((duel) => duel.ours.name).sort(), ['Wojsław', 'Wódz']);
    // They won fewer than half, the Sala Narad held: none of two.
    assert.deepEqual([hall.last.ours, hall.last.theirs, hall.last.result], [0, 2, 'lost']);
    // No order goes to the Sala Narad, not even scouting: the duels decide it.
    for (const way of ['storm', 'scout']) assert.equal((await as('wodz', 'POST', '/api/guild/siege/order?siege=hall', { side: 'attack', section: 'hall', way })).status, 409, way);
    assert.equal((await as('wodz', 'POST', '/api/guild/siege/order?siege=hall', { side: 'defend', section: 'lower-yard', way: 'man' })).status, 200);
    // The leader puts up the champions, each once, all members of a guild
    // of two; a member may not.
    const [first, second] = hall.members.map((one) => one.id);
    assert.equal((await as('wodz', 'POST', '/api/guild/siege/champions?siege=hall', { champions: [first, first] })).status, 400);
    assert.equal((await as('wodz', 'POST', '/api/guild/siege/champions?siege=hall', { champions: [first] })).status, 400);
    const set = await as('wodz', 'POST', '/api/guild/siege/champions?siege=hall', { champions: [second, first] });
    assert.equal(set.status, 200);
    assert.deepEqual(
      set.data.sides.attack.hall.champions.map((one) => one.id),
      [second, first],
    );
    assert.equal((await as('woj', 'GET', '/api/guild/siege?siege=hall')).data.sides.attack.hall.canSet, false);
    assert.equal((await as('woj', 'POST', '/api/guild/siege/champions?siege=hall', { champions: [second, first] })).status, 403);
    // Before the courtyard falls there are none to put up.
    assert.equal((await as('wodz', 'POST', '/api/guild/siege/champions', { champions: [second, first] })).status, 409);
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
