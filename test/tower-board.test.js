// The Wieże as a board (TOWER_BOARD): the fixture of the new Wieże's floors
// the mock-up draws (src/engine/tower-board-fixture.js; DECISIONS.md, "Nowe
// Wieże: przebudowa", 1393–1400): every floor's fixed lineup, the same in
// every call and in both languages, of 2 to 5 creatures of the Bestiariusz,
// each of another land, an elite on every 10th floor, a champion with its
// guard on every 25th and three champions on every 100th, the chest on every
// 10th, and the floor's level, as today's floors (floor 1 of level 50) but
// never above 500 (1397 C). Then the board's routes: "not found" while the
// switch is off, and where it is on, the character's climb of both towers,
// without a cap by its class level (1398 A), and the floors' lineups with
// their names.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { newTowerFloor, newTowerLands, newTowerLevel } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.towers.board;
const FLOORS = Array.from({ length: rules.floors }, (_, index) => index + 1);
// The land of every creature of the Bestiariusz, by its id.
const landOf = new Map(newTowerLands(content).flatMap((land) => [...land.creature, ...land.elite, ...land.champion].map((id) => [id, land.land])));

describe('the new Wieże: the floors', () => {
  test('a floor is of level 49 + its number, floor 1 of level 50 as today, and from floor 451 on of level 500 (1397 C)', () => {
    assert.equal(newTowerLevel(1, content), 50);
    assert.equal(newTowerLevel(137, content), 186);
    assert.equal(newTowerLevel(450, content), 499);
    assert.equal(newTowerLevel(451, content), 500);
    assert.equal(newTowerLevel(1000, content), 500);
    for (const floor of [1, 42, 137, 450]) assert.equal(newTowerFloor(floor, content).level, 49 + floor);
    for (const floor of [451, 700, 1000]) assert.equal(newTowerFloor(floor, content).level, 500);
  });

  test('1000 floors at the start and 100 more a month (1396 A)', () => {
    assert.equal(rules.floors, 1000);
    assert.equal(rules.monthly, 100);
  });

  test('every floor has one lineup, the same at every call (1393 A: the same for everyone, and after a loss)', () => {
    for (const floor of [1, 10, 25, 100, 137, 999]) assert.deepEqual(newTowerFloor(floor, content), newTowerFloor(floor, content));
    assert.notDeepEqual(newTowerFloor(1, content).creatures, newTowerFloor(2, content).creatures);
  });

  test('the lineup is the same in English, but for the creatures’ names, which the server gives', () => {
    const english = contentIn('en');
    for (const floor of [1, 50, 100, 137, 500, 1000]) assert.deepEqual(newTowerFloor(floor, english), newTowerFloor(floor, content));
  });

  test('every floor has from 2 to 5 creatures of the Bestiariusz, each of another land, none twice, all at the floor’s level', () => {
    for (const floor of FLOORS) {
      const { creatures, level } = newTowerFloor(floor, content);
      assert.ok(creatures.length >= rules.creatures[0] && creatures.length <= rules.creatures[1], `piętro ${floor}: ${creatures.length}`);
      const ids = creatures.map((creature) => creature.monsterId);
      assert.equal(new Set(ids).size, ids.length, `piętro ${floor}: ${ids}`);
      const lands = ids.map((id) => landOf.get(id));
      assert.ok(!lands.includes(undefined), `piętro ${floor}: ${ids}`);
      assert.equal(new Set(lands).size, lands.length, `piętro ${floor}: ${lands}`);
      for (const creature of creatures) assert.equal(creature.level, level);
    }
  });

  test('an elite on every 10th floor, a champion with its guard on every 25th and three champions on every 100th, and none elsewhere', () => {
    for (const floor of FLOORS) {
      const one = newTowerFloor(floor, content);
      const count = (rank) => one.creatures.filter((creature) => creature.rank === rank).length;
      const champions = floor % 100 === 0 ? 3 : floor % 25 === 0 ? 1 : 0;
      assert.equal(count('elite'), floor % 10 === 0 ? 1 : 0, `piętro ${floor}`);
      assert.equal(count('champion'), champions, `piętro ${floor}`);
      assert.equal(one.elite, floor % 10 === 0);
      assert.equal(one.champions, champions);
      // A lone champion has its guard: a creature at least beside it.
      if (champions === 1) assert.ok(count('creature') >= 1, `piętro ${floor}: czempion bez obstawy`);
      // The champions first, then the elite, then the others.
      const order = { champion: 0, elite: 1, creature: 2 };
      assert.deepEqual(
        one.creatures.map((creature) => order[creature.rank]),
        one.creatures.map((creature) => order[creature.rank]).sort((a, b) => a - b),
      );
    }
  });

  test('a creature’s rank is its own: the elites and champions of the lands, the others neither', () => {
    for (const floor of FLOORS) {
      for (const { monsterId, rank } of newTowerFloor(floor, content).creatures) {
        const monster = content.monstersById[monsterId];
        assert.equal(Boolean(monster.champion), rank === 'champion', `${floor}: ${monsterId}`);
        if (rank === 'elite') assert.ok(monster.elite || content.areas.some((area) => area.elite === monsterId), `${floor}: ${monsterId}`);
        if (rank === 'creature') assert.ok(!monster.elite && !monster.champion, `${floor}: ${monsterId}`);
      }
    }
  });

  test('the chest on every 10th floor (1395 A)', () => {
    for (const floor of FLOORS) assert.equal(newTowerFloor(floor, content).chest, floor % content.towers.chestEvery === 0);
  });

  test('the floors mix the whole Bestiariusz: every land, most creatures and every number of them', () => {
    const seen = new Set();
    const counts = new Set();
    const lands = new Set();
    for (const floor of FLOORS) {
      const { creatures } = newTowerFloor(floor, content);
      counts.add(creatures.length);
      for (const creature of creatures) {
        seen.add(creature.monsterId);
        lands.add(landOf.get(creature.monsterId));
      }
    }
    assert.deepEqual([...counts].sort(), [2, 3, 4, 5]);
    assert.equal(lands.size, newTowerLands(content).length);
    const all = newTowerLands(content).reduce((sum, land) => sum + land.creature.length + land.elite.length + land.champion.length, 0);
    assert.ok(seen.size >= all * 0.8, `${seen.size} z ${all}`);
  });
});

describe('the new Wieże’s board, where TOWER_BOARD is off', () => {
  const { call, signUp } = useServer();

  test('its routes answer "not found" and the page has no board', async () => {
    const { cookie } = await signUp('Wspinacz');
    await call('POST', '/api/character', { cookie, body: { name: 'Wspinacz', classId: 'warrior', appearance: 'female' } });
    assert.equal((await call('GET', '/api/towers/board', { cookie })).status, 404);
    assert.equal((await call('GET', '/api/towers/board/floors?from=1&to=10', { cookie })).status, 404);
    assert.equal((await call('GET', '/api/content')).data.towerBoard, null);
  });
});

describe('the new Wieże’s board, where TOWER_BOARD is on', () => {
  const { call, db, signUp } = useServer({ TOWER_BOARD: 'on' });

  async function climber(level = 60, classLevel = 200) {
    const { cookie } = await signUp('Wspinacz');
    await call('POST', '/api/character', { cookie, body: { name: 'Wspinacz', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ?, class_level = ?, towers = ? WHERE name = ?').bind(level, classLevel, JSON.stringify({ best: { solo: 136, party: 41 } }), 'Wspinacz').run();
    return cookie;
  }

  test('the page gets the floors’ rules', async () => {
    const { towerBoard } = (await call('GET', '/api/content')).data;
    assert.deepEqual(towerBoard, { floors: 1000, monthly: 100, eliteEvery: 10, championEvery: 25, championsEvery: 100, champions: 3, creatures: [2, 5], chestEvery: 10 });
    assert.equal(content.towers.board.maxLevel, 500);
  });

  test('the character’s climb of both towers, each with its own progress', async () => {
    const cookie = await climber();
    const answer = await call('GET', '/api/towers/board', { cookie });
    assert.equal(answer.status, 200);
    const [solo, party] = answer.data.board.towers;
    assert.deepEqual([solo.id, solo.best, solo.next, solo.missing], ['solo', 136, 137, null]);
    assert.deepEqual([party.id, party.best, party.next], ['party', 41, 42]);
    // Alone, the character may not go into the Wieża Przymierzy.
    assert.match(party.missing, /Wieży Przymierzy/);
  });

  test('the new Wieże have no cap by the class level (1398 A): a next floor far above it is open', async () => {
    const cookie = await climber(160, 99);
    const [solo, party] = (await call('GET', '/api/towers/board', { cookie })).data.board.towers;
    assert.equal(solo.next, 137);
    assert.equal(solo.missing, null);
    // The Wieża Przymierzy still asks for company, and only for it.
    assert.doesNotMatch(party.missing, /poziomu klasy/);
  });

  test('the floors’ lineups with the creatures’ names, at most 60 floors at once', async () => {
    const cookie = await climber();
    const answer = await call('GET', '/api/towers/board/floors?from=121&to=150', { cookie });
    assert.equal(answer.status, 200);
    assert.equal(answer.data.floors.length, 30);
    const floor = answer.data.floors.find((one) => one.floor === 150);
    const expected = newTowerFloor(150, content);
    assert.deepEqual(
      floor.creatures.map(({ monsterId, rank, level }) => ({ monsterId, rank, level })),
      expected.creatures,
    );
    assert.deepEqual(
      floor.creatures.map((creature) => creature.name),
      expected.creatures.map((creature) => content.monstersById[creature.monsterId].name),
    );
    assert.equal((await call('GET', '/api/towers/board/floors?from=1&to=500', { cookie })).data.floors.length, 60);
    assert.equal((await call('GET', '/api/towers/board/floors?from=999&to=1200', { cookie })).data.floors.at(-1).floor, 1000);
  });

  test('below character level 50 the Wieże are shut', async () => {
    const cookie = await climber(49);
    assert.equal((await call('GET', '/api/towers/board', { cookie })).status, 403);
  });
});
