// What the camp's production buildings make grows with the character's level too (the author,
// 2.01.2027: „Budynki zasobotwórcze, wszystkie, generują chyba za mało zasobów, z kolei Portale
// dają ich za dużo. Podniósłbym sporo generowanie z budynków typu tartak a za to troche obniżył z
// Portali. Łącznie tak by gracze i tak byli na plus w porównaniu do tego co teraz dziennie.”;
// DECISIONS.md, „Budynki rosną z poziomem postaci, a Portale dają mniej zasobów”): the hour of
// each building at its level and at the character's, never less than before, and the server, which
// counts a store with the character's level as it is looked at and collected. The Portale's side:
// portals.test.js.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { collect, collectorTakes, collectWithFills, effectAt, effectText, exploringGold, production, upgradeCost, wholeFills } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const IDS = ['sawmill', 'quarry', 'mine', 'midas-lake'];
const building = (id) => content.buildingsById[id];
const perHour = (id, level, characterLevel) => effectAt(building(id).effect, level, characterLevel, content);

describe('an hour of a production building', () => {
  // Up to 2.01.2027: so many pieces for each level of the building, the Staw Midasa by its list.
  const LAKE = [8, 16, 24, 34, 44, 56, 70, 85, 100, 130, 175, 230, 300, 400, 525, 700, 920, 1210, 1600, 2100];
  const BEFORE = { sawmill: (level) => 6 * level, quarry: (level) => 4 * level, mine: (level) => 3 * level, 'midas-lake': (level) => LAKE[level - 1] };

  test('nobody gets less than before: no building at any of its levels, for no character of levels 1 to 500', () => {
    assert.deepEqual(content.buildings.filter(({ effect }) => effect.kind === 'production').map(({ id }) => id), IDS);
    for (const id of IDS) {
      assert.equal(building(id).beyond.maxLevel, 20);
      for (let level = 1; level <= 20; level += 1) {
        for (let own = 1; own <= 500; own += 1) {
          const made = perHour(id, level, own);
          assert.ok(Number.isInteger(made) && made >= BEFORE[id](level), `${id} ${level}, character ${own}: ${made}, before ${BEFORE[id](level)}`);
        }
      }
    }
  });

  test('it grows with both levels: with every one of the building, and with the character\'s', () => {
    for (const id of IDS) {
      for (const own of [1, 10, 60, 264, 500]) for (let level = 2; level <= 20; level += 1) assert.ok(perHour(id, level, own) > perHour(id, level - 1, own), `${id} ${level}, character ${own}`);
      for (const level of [1, 5, 10, 20]) {
        for (let own = 2; own <= 500; own += 1) assert.ok(perHour(id, level, own) >= perHour(id, level, own - 1), `${id} ${level}, character ${own}`);
        const grown = [1, 25, 50, 75, 100, 150, 200, 264, 300, 400, 500].map((own) => perHour(id, level, own));
        assert.deepEqual(grown, [...new Set(grown)], `${id} ${level}: ${grown}`);
      }
    }
  });

  test('each level of the building: 8 wood, 6 stone and 5 ore, and one more for every 5 levels of the character, for every 6 in ore; the whole building in whole pieces', () => {
    const at = (id) => [10, 50, 100, 200, 264].map((own) => perHour(id, 10, own));
    assert.deepEqual(at('sawmill'), [100, 180, 280, 480, 608]);
    assert.deepEqual(at('quarry'), [80, 160, 260, 460, 588]);
    assert.deepEqual(at('mine'), [67, 133, 217, 383, 490]);
    for (const own of [1, 4, 7, 33, 500]) {
      for (const level of [1, 3, 10, 20]) {
        for (const [id, each, every] of [['sawmill', 8, 5], ['quarry', 6, 5], ['mine', 5, 6]]) assert.equal(perHour(id, level, own), Math.round(level * each + (level * own) / every), `${id} ${level}, character ${own}`);
      }
    }
  });

  test('the Staw Midasa: its list and 1% of an hour of exploring for each of its levels, at most 10%', () => {
    assert.deepEqual([10, 50, 100, 200, 264].map((own) => perHour('midas-lake', 10, own)), [209, 315, 565, 1495, 2291]);
    const { levels } = building('midas-lake').effect;
    assert.deepEqual(levels, [12, 24, 36, 50, 66, 84, 105, 128, 150, 195, 240, 290, 350, 440, 560, 725, 940, 1225, 1610, 2100]);
    for (const own of [1, 60, 264, 500]) {
      for (let level = 1; level <= 20; level += 1) assert.equal(perHour('midas-lake', level, own), Math.round(levels[level - 1] + (Math.min(level, 10) * exploringGold(own, content)) / 100), `${level}, character ${own}`);
    }
  });

  test('the store holds two hours of it for each level, and the page tells the same numbers', () => {
    for (const id of IDS) {
      for (const level of [1, 7, 10, 20]) {
        const made = perHour(id, level, 120);
        const store = production(building(id), { level, startedAt: 0, endsAt: 0, collectedAt: 0 }, 100 * HOUR, 120, content);
        assert.deepEqual([store.perHour, store.capacity, store.amount, store.fullAt], [made, made * 2 * level, made * 2 * level, 2 * level * HOUR], `${id} ${level}`);
        assert.equal(effectText(building(id), level, content, { level: 120 }), building(id).effect.text.replace('{value}', made).replace('{hours}', `${2 * level}\u00a0h`));
      }
    }
  });

  test('all in the store counts at the level of the character now', () => {
    const stored = { level: 10, startedAt: 0, endsAt: 0, collectedAt: 0 };
    assert.equal(production(building('sawmill'), stored, 5 * HOUR, 100, content).amount, 5 * 280);
    assert.equal(production(building('sawmill'), stored, 5 * HOUR, 200, content).amount, 5 * 480);
    assert.equal(collect(building('sawmill'), stored, 5 * HOUR, 200, content).amount, 5 * 480);
    assert.equal(wholeFills(building('sawmill'), stored, 50 * HOUR, 200, content).amount, 2 * 20 * 480);
    assert.equal(collectWithFills(building('sawmill'), stored, 50 * HOUR, 200, content).amount, 50 * 480);
    assert.equal(collectorTakes(building('sawmill'), stored, 50 * HOUR, 200, content, null, 60000).amount, 50 * 480);
  });

  test('a caller that forgot the character\'s level is told so, and no store of nothing comes out', () => {
    const stored = { level: 3, startedAt: 0, endsAt: 0, collectedAt: 0 };
    const said = /character's level/;
    for (const id of IDS) {
      assert.throws(() => production(building(id), stored, HOUR), said);
      // As it was called before: the week's share in the place of the level.
      assert.throws(() => collect(building(id), stored, HOUR, 1.05), said);
      assert.throws(() => collectorTakes(building(id), stored, HOUR, null, 60000), said);
      assert.throws(() => effectText(building(id), 3, content), said);
    }
    // A building that makes nothing asks for none.
    assert.equal(production(building('campfire'), stored, HOUR), null);
    assert.equal(effectText(building('campfire'), 3, content), 'Odpoczynek między wyprawami szybszy o 30%');
  });
});

describe('the server counts a store with the character\'s level', () => {
  const { call, db, signUp } = useServer();
  let cookie;
  const run = async (sql, ...values) => (await db()).prepare(sql).bind(...values).run();
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const of = (view, id) => view.camp.buildings.find((one) => one.id === id);
  const reach = (level) => run('UPDATE characters SET level = ?', level);
  // A building at `level`, standing, its store filling for `hours` hours by now.
  const stand = (id, level, hours) =>
    run('INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at) SELECT id, ?, ?, 0, 1, ? FROM characters', id, level, Date.now() - hours * HOUR);

  beforeEach(async () => {
    ({ cookie } = await signUp('drwalka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Drwalka', classId: 'warrior', appearance: 'female' } });
  });

  test('the camp\'s view and "Zbierz": the same store, full, is worth more once the character has grown', async () => {
    await stand('sawmill', 5, 30);
    await stand('midas-lake', 5, 30);
    for (const level of [50, 200]) {
      await reach(level);
      const view = await character();
      for (const id of ['sawmill', 'midas-lake']) {
        const { production: store, effect, next } = of(view, id);
        const made = perHour(id, 5, level);
        assert.deepEqual([store.perHour, store.capacity, store.amount], [made, 10 * made, 10 * made], `${id} at ${level}`);
        assert.equal(effect, effectText(building(id), 5, content, { level }));
        // The next level as it will be at the character's level of now.
        assert.equal(next.effect, effectText(building(id), 6, content, { level }));
      }
    }
    const before = await character();
    const wood = await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } });
    assert.deepEqual(wood.data.collected, { resource: 'wood', amount: 10 * 240 });
    const gold = await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'midas-lake' } });
    assert.deepEqual(gold.data.collected, { resource: 'gold', amount: 10 * 716 });
    const after = await character();
    assert.deepEqual([after.resources.wood - before.resources.wood, after.gold - before.gold], [2400, 7160]);
  });

  test('the Zbieracz Systemu takes as much: whole fills and the rest', async () => {
    await reach(100);
    await run('UPDATE characters SET collector_at = ?', Date.now() - 100 * HOUR);
    const before = await character();
    await stand('quarry', 2, 9);
    const after = await character();
    assert.equal(after.resources.stone - before.resources.stone, 9 * 52);
    assert.equal(of(after, 'quarry').production.amount, 0);
  });

  test('a build takes the store along at the character\'s level, begun by hand and from the queue, with the Zbieracz Systemu too', async () => {
    await reach(60);
    const cost = upgradeCost(building('mine'), 3);
    const rich = () => run('UPDATE characters SET gold = ?, resources = ?', cost.gold, JSON.stringify({ wood: cost.wood, stone: cost.stone, 'iron-ore': cost['iron-ore'] }));
    await rich();
    await stand('mine', 2, 3);
    const built = await call('POST', '/api/camp/build', { cookie, body: { buildingId: 'mine' } });
    assert.equal(built.status, 201, JSON.stringify(built.data).slice(0, 300));
    assert.equal(built.data.character.resources['iron-ore'], 3 * 30);

    // Queued, its turn came two hours ago: three hours of the store by then.
    for (const collector of [null, Date.now() - 100 * HOUR]) {
      await run('DELETE FROM buildings');
      await rich();
      await stand('mine', 2, 5);
      const now = Date.now();
      await run('UPDATE characters SET collector_at = ?, build_queue = ?', collector, JSON.stringify([{ buildingId: 'mine', level: 3, startsAt: now - 2 * HOUR, endsAt: now + HOUR, cost }]));
      const view = await character();
      assert.equal(view.camp.construction.buildingId, 'mine');
      assert.equal(view.resources['iron-ore'] - cost['iron-ore'], 3 * 30, String(collector));
    }
  });
});
