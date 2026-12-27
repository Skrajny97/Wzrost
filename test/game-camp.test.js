// The camp through the API: a part of the game's tests split out of
// game.test.js (1.12.2026), so the deploy's eight shards share the
// longest of them and the game reaches the players sooner.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { classXpToNext, createRng, generateItem, itemName, meetingChances, notificationsDue, questPeriod, simulateHunt, unknownCreatures, upgradeCost, xpToNext } from '../src/engine/index.js';
import { engineCharacter } from '../src/server/characters.js';
import { skipTime } from '../src/server/testing.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { call, db, signUp: account } = useServer();
// What a new character finds in the abandoned camp (data/balance.json).
const supply = content.balance.startingSupply;

async function signUp(login = 'karol') {
  const { cookie } = await account(login);
  return cookie;
}

// A chapter's words of skipping, whatever else it has (its name in the
// Samouczki, whether it may be told again: 1039).
const skipWords = ({ skipLabel, skippedText }) => ({ skipLabel, skippedText });

async function newCharacter(cookie, classId = 'warrior', name = 'Mira', appearance = 'female') {
  return call('POST', '/api/character', { cookie, body: { name, classId, appearance } });
}

// Moves the current hunt into the past, as if its time had passed. The seed is
// fixed, so the outcome is always the same: a random one now and then starts
// with the elite and brings no XP.
async function finishHunt() {
  await (await db())
    .prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'")
    .bind(Date.now() - 1)
    .run();
}


describe('camp', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const build = (buildingId) => call('POST', '/api/camp/build', { cookie, body: { buildingId } });
  const finishBuilding = async () => (await db()).prepare('UPDATE buildings SET ends_at = ?').bind(Date.now() - 1).run();
  // Gold and resources for building, as if gathered on explorations.
  const stock = async (gold, resources) =>
    (await db()).prepare('UPDATE characters SET gold = ?, resources = ?').bind(gold, JSON.stringify(resources)).run();
  // Items straight into the bag, as if found earlier.
  async function fillBag(count, { baseId = 'helmet', rarityId = 'common', level = 3 } = {}) {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const rng = createRng('bag');
    for (let i = 0; i < count; i++) {
      const item = generateItem({ baseId, level, rarityId }, rng, content);
      await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(id, JSON.stringify(item), i).run();
    }
  }

  // As a new version comes out, it and the one before answer side by side.
  test('a build of a building this version does not know is told by its id', async () => {
    await (await db()).prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at, cost) SELECT id, 'of-tomorrow', 1, 0, ?, '{\"wood\":5}' FROM characters").bind(Date.now() + 3600000).run();
    const { construction } = (await character()).camp;
    assert.deepEqual([construction.buildingId, construction.name, construction.level, construction.cost], ['of-tomorrow', 'of-tomorrow', 1, { wood: 5 }]);
  });

  test("starts with nine buildings at level 0, the abandoned camp's supply and a bag of 30", async () => {
    const start = await character();
    assert.deepEqual(
      start.camp.buildings.map((building) => [building.id, building.level]),
      [['sawmill', 0], ['quarry', 0], ['mine', 0], ['midas-lake', 0], ['campfire', 0], ['loot-shed', 0], ['scrap-bench', 0], ['anvil', 0], ['craft-table', 0]],
    );
    assert.equal(start.camp.construction, null);
    // The Kwatery belong to the Osada: without it they are not in the camp.
    assert.equal((await build('quarters')).data.error.code, 'invalid_building');
    const campfire = start.camp.buildings.find((building) => building.id === 'campfire');
    assert.deepEqual(campfire.next, { level: 1, effect: 'Odpoczynek między wyprawami szybszy o 10%', minutes: 1, cost: { gold: 5, wood: 3 } });
    assert.equal(campfire.production, null);
    assert.deepEqual(start.resources, { wood: 15, stone: 3, 'iron-ore': 0 });
    assert.equal(start.gold, 15);
    assert.equal(start.systemPoints, 0);
    assert.equal(start.bagCapacity, 30);
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.resources.map((resource) => resource.name), ['Drewno', 'Kamień', 'Ruda żelaza']);
    assert.deepEqual(
      data.buildings.map((building) => building.name),
      ['Tartak', 'Kamieniołom', 'Kopalnia', 'Staw Midasa', 'Ognisko', 'Magazyn', 'Skup złomu', 'Kowadło', 'Stół rozbiórki'],
    );
  });

  test('the camp grows for gold alone, slowly, one level at a time up to 10, and then builds faster', async () => {
    const start = (await character()).camp.level;
    assert.deepEqual([start.id, start.name, start.level, start.maxLevel, start.effect], ['camp', 'Obóz', 1, 10, 'Budowy w zwykłym tempie']);
    assert.deepEqual(start.next, { level: 2, effect: 'Budowy szybsze o 10%', minutes: 240, cost: { gold: 500 } });
    assert.equal(start.evolution, null);
    // Gold alone: wood or stone do not help.
    await stock(499, { wood: 999, stone: 999, 'iron-ore': 999 });
    assert.equal((await build('camp')).data.error.code, 'not_enough');
    await stock(520, {});
    const started = await build('camp');
    assert.equal(started.status, 201);
    const running = started.data.character.camp.construction;
    assert.deepEqual([running.buildingId, running.name, running.level, running.endsAt - running.startedAt], ['camp', 'Obóz', 2, 4 * 3600000]);
    assert.equal(started.data.character.gold, 20);
    // It is a build like a building's: the Ognisko now waits for its end.
    await stock(100, { wood: 20 });
    const queued = await build('campfire');
    assert.equal(queued.status, 201);
    assert.deepEqual(queued.data.character.camp.queue.map((entry) => [entry.buildingId, entry.level, entry.startsAt]), [['campfire', 1, running.endsAt]]);
    await (await db()).prepare("UPDATE characters SET build_queue = '[]'").run();
    await finishBuilding();
    const grown = await character();
    assert.deepEqual([grown.camp.level.level, grown.camp.level.effect, grown.camp.level.next.cost], [2, 'Budowy szybsze o 10%', { gold: 1000 }]);
    // The buildings build 10% faster: the crafting table's 10 minutes to level 2 take 9.
    const table = (view) => view.camp.buildings.find((building) => building.id === 'craft-table');
    await (await db()).prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters").run();
    assert.equal(table(await character()).next.minutes, 9);
    // The highest level leaves only the Warownia to come.
    await (await db()).prepare("UPDATE buildings SET level = 10 WHERE building_id = 'camp'").run();
    const top = (await character()).camp.level;
    assert.deepEqual([top.level, top.next, top.effect], [10, null, 'Budowy szybsze o 90%']);
    assert.match(top.evolution, /Warownią/);
    // The Kamień węgielny Warowni counts the buildings at their highest level
    // and the camp's level; with all of them full it says the camp is ready.
    const waiting = (await character()).camp.cornerstone;
    assert.equal(waiting.name, 'Kamień węgielny Warowni');
    assert.deepEqual(waiting.rows.map((row) => [row.done, row.of]), [[0, 9], [10, 10]]);
    assert.equal(waiting.ready, null);
    const ids = ['sawmill', 'quarry', 'mine', 'midas-lake', 'campfire', 'loot-shed', 'scrap-bench', 'anvil', 'craft-table'];
    await (await db()).prepare("DELETE FROM buildings WHERE building_id != 'camp'").run();
    for (const id of ids) await (await db()).prepare('INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, ?, 10, 0, 1 FROM characters').bind(id).run();
    const ready = (await character()).camp.cornerstone;
    assert.deepEqual(ready.rows.map((row) => row.done), [9, 10]);
    assert.match(ready.ready, /Warownię/);
    await stock(10 ** 9, {});
    assert.equal((await build('camp')).data.error.code, 'max_level');
  });

  test('the strong inner regions say to go there with two companions (438.2 A)', async () => {
    const { data } = await call('GET', '/api/content');
    const areas = data.regions.flatMap((region) => region.areas);
    const advice = (id) => areas.find((area) => area.id === id).companionsAdvice ?? null;
    assert.equal(advice('drowned-forest'), null);
    assert.match(advice('willow-isles'), /dwoma towarzyszami/);
    assert.match(advice('old-diggings'), /dwoma towarzyszami/);
  });

  test('a building is paid in gold and resources and takes time', async () => {
    await stock(0, {});
    assert.equal((await build('campfire')).data.error.code, 'not_enough');
    assert.equal((await build('tower')).data.error.code, 'invalid_building');
    await stock(100, { wood: 20, stone: 5 });
    const before = await character();

    const started = await build('campfire');
    assert.equal(started.status, 201);
    const running = started.data.character.camp.construction;
    assert.deepEqual([running.buildingId, running.name, running.level, running.endsAt - running.startedAt], ['campfire', 'Ognisko', 1, 60000]);
    assert.equal(started.data.character.gold, 95);
    assert.deepEqual(started.data.character.resources, { wood: 17, stone: 5, 'iron-ore': 0 });
    // Until the end the building keeps its old level.
    const campfire = (view) => view.camp.buildings.find((building) => building.id === 'campfire');
    assert.equal(campfire(started.data.character).level, 0);

    await finishBuilding();
    const done = await character();
    assert.equal(done.camp.construction, null);
    assert.equal(campfire(done).level, 1);
    assert.equal(campfire(done).effect, 'Odpoczynek między wyprawami szybszy o 10%');
    // Ognisko: resting 10% faster from the end of the upgrade on, which came
    // after the HP saved at its start.
    assert.equal(done.regen.perMinute, before.regen.perMinute);
    assert.ok(Math.abs(done.regen.change.perMinute / before.regen.perMinute - 1.1) < 1e-6);

    // Level 2 takes more gold and wood, and stone too.
    const second = await build('campfire');
    assert.equal(second.status, 201);
    assert.equal(second.data.character.gold, 85);
    assert.deepEqual(second.data.character.resources, { wood: 12, stone: 2, 'iron-ore': 0 });
    assert.equal(second.data.character.camp.construction.endsAt - second.data.character.camp.construction.startedAt, 2 * 60000);
  });

  // Time passes for the camp: the builds, their stores and the queue move back.
  async function travel(ms) {
    const database = await db();
    await database
      .prepare('UPDATE buildings SET started_at = started_at - ?, ends_at = ends_at - ?, collected_at = collected_at - ?')
      .bind(ms, ms, ms)
      .run();
    const { build_queue: queue } = await database.prepare('SELECT build_queue FROM characters').first();
    const moved = JSON.parse(queue).map((entry) => ({ ...entry, startsAt: entry.startsAt - ms, endsAt: entry.endsAt - ms }));
    await database.prepare('UPDATE characters SET build_queue = ?').bind(JSON.stringify(moved)).run();
  }
  const find = (view, id) => view.camp.buildings.find((building) => building.id === id);

  test('up to three builds at once: the others wait in the queue, paid at once, and start one after another', async () => {
    await stock(1000, { wood: 200, stone: 100, 'iron-ore': 50 });
    const first = await build('sawmill');
    const running = first.data.character.camp.construction;
    assert.equal((await build('quarry')).status, 201);
    const third = await build('sawmill');
    assert.equal(third.status, 201);
    const { camp } = third.data.character;
    assert.deepEqual(camp.queue.map((entry) => [entry.buildingId, entry.name, entry.level]), [['quarry', 'Kamieniołom', 1], ['sawmill', 'Tartak', 2]]);
    assert.equal(camp.queue[0].startsAt, running.endsAt);
    assert.equal(camp.queue[1].startsAt, camp.queue[0].endsAt);
    assert.deepEqual([camp.underWay, camp.queueSize], [3, 3]);
    // Each was paid when it was queued: the Tartak twice and the Kamieniołom once.
    assert.equal(third.data.character.gold, 1000 - 8 - 8 - 16);
    assert.deepEqual(third.data.character.resources, { wood: 200 - 4 - 5 - 7, stone: 100 - 4 - 5, 'iron-ore': 50 });
    // The Tartak's next level comes after the queue.
    assert.deepEqual([find(third.data.character, 'sawmill').next.level, find(third.data.character, 'sawmill').queued], [3, [2]]);
    // A fourth build does not fit, and a waiting one cannot be paid twice.
    const fourth = await build('mine');
    assert.equal(fourth.data.error.code, 'queue_full');
    assert.equal((await character()).gold, 968);

    // The build under way skipped ("Pomiń czas"): the next one starts at once.
    const skipped = (await call('POST', '/api/test/skip-build', { cookie })).data.character;
    assert.equal(skipped.camp.construction.buildingId, 'quarry');
    assert.deepEqual(skipped.camp.queue.map((entry) => [entry.buildingId, entry.level]), [['sawmill', 2]]);
    assert.equal(skipped.camp.queue[0].startsAt, skipped.camp.construction.endsAt);
    assert.equal(find(skipped, 'sawmill').level, 1);
    // There is room again.
    assert.equal((await build('mine')).status, 201);

    // Hours later everything has started and ended by itself.
    await travel(3 * 3600000);
    const later = await character();
    assert.equal(later.camp.construction, null);
    assert.deepEqual(later.camp.queue, []);
    assert.deepEqual(['sawmill', 'quarry', 'mine'].map((id) => find(later, id).level), [2, 1, 1]);
  });

  test('a waiting build starts at its own time: the store made until then goes to the resources', async () => {
    await stock(3000, { wood: 100, stone: 50 });
    for (const id of ['craft-table', 'sawmill']) {
      await build(id);
      await call('POST', '/api/test/skip-build', { cookie });
    }
    // The Tartak works while the camp grows for 4 hours, then its upgrade starts.
    assert.equal((await build('camp')).status, 201);
    await build('sawmill');
    const queued = (await build('craft-table')).data.character;
    const [upgrade, table] = queued.camp.queue;
    assert.deepEqual([upgrade.buildingId, upgrade.level, upgrade.startsAt], ['sawmill', 2, queued.camp.construction.endsAt]);
    // They build in the camp the growth leaves behind: the table's 10 minutes take 9.
    assert.deepEqual([table.buildingId, table.level, table.endsAt - table.startsAt], ['craft-table', 2, 9 * 60000]);
    const wood = queued.resources.wood;
    await travel(4 * 3600000 + 30 * 60000);
    const later = await character();
    assert.equal(later.camp.level.level, 2);
    assert.equal(later.camp.construction?.buildingId ?? null, null);
    // Its store was full (2 hours, 12 wood) when the upgrade started, and went to the resources.
    assert.equal(later.resources.wood, wood + 12);
    assert.deepEqual([find(later, 'sawmill').level, find(later, 'craft-table').level], [2, 2]);
  });

  test('"Anuluj" gives a waiting build its whole cost back, with the higher levels that need it', async () => {
    await stock(1000, { wood: 200, stone: 100, 'iron-ore': 50 });
    const cost = (id, level) => upgradeCost(content.buildingsById[id], level);
    await build('sawmill');
    await build('sawmill');
    const before = (await build('quarry')).data.character;
    const [sawmill, quarry] = before.camp.queue;
    assert.deepEqual([sawmill.cost, quarry.cost], [cost('sawmill', 2), cost('quarry', 1)]);
    // The Tartak's level 2 called off: what it cost comes back, and the
    // Kamieniołom moves up to start as the build under way ends.
    const cancelled = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 2 } });
    assert.equal(cancelled.status, 200);
    assert.deepEqual(cancelled.data.refund, cost('sawmill', 2));
    const after = cancelled.data.character;
    assert.equal(after.gold, before.gold + cost('sawmill', 2).gold);
    assert.deepEqual(after.resources, { wood: before.resources.wood + cost('sawmill', 2).wood, stone: before.resources.stone + cost('sawmill', 2).stone, 'iron-ore': 50 });
    assert.deepEqual(after.camp.queue.map((entry) => [entry.buildingId, entry.level, entry.startsAt]), [['quarry', 1, before.camp.construction.endsAt]]);
    assert.equal(find(after, 'sawmill').next.level, 2);
    assert.equal((await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 2 } })).data.error.code, 'not_queued');
    // A level with a higher one waiting after it takes that one along.
    await build('quarry');
    const both = (await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'quarry', level: 1 } })).data;
    assert.deepEqual(both.cancelled, [{ buildingId: 'quarry', level: 1 }, { buildingId: 'quarry', level: 2 }]);
    assert.deepEqual(both.refund, { gold: cost('quarry', 1).gold + cost('quarry', 2).gold, wood: cost('quarry', 1).wood + cost('quarry', 2).wood, stone: cost('quarry', 1).stone + cost('quarry', 2).stone });
    assert.deepEqual(both.character.camp.queue, []);
    assert.equal(both.character.gold, 1000 - cost('sawmill', 1).gold);
  });

  test('"Przerwij budowę" stops the build under way: the building as it was, its whole cost back, the queue from now', async () => {
    await stock(1000, { wood: 200, stone: 100, 'iron-ore': 50 });
    const cost = (id, level) => upgradeCost(content.buildingsById[id], level);
    await build('sawmill');
    await build('sawmill');
    const before = (await build('quarry')).data.character;
    assert.deepEqual([before.camp.construction.buildingId, before.camp.construction.level], ['sawmill', 1]);
    assert.deepEqual(before.camp.construction.cost, cost('sawmill', 1));
    // The Tartak's first level stopped: it and its level 2 waiting in the
    // queue give back all they cost, the plot is empty again, and the
    // Kamieniołom starts at once.
    const stopped = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 1 } });
    assert.equal(stopped.status, 200, JSON.stringify(stopped.data).slice(0, 300));
    assert.deepEqual(stopped.data.cancelled, [{ buildingId: 'sawmill', level: 1 }, { buildingId: 'sawmill', level: 2 }]);
    const refund = { gold: cost('sawmill', 1).gold + cost('sawmill', 2).gold, wood: (cost('sawmill', 1).wood ?? 0) + (cost('sawmill', 2).wood ?? 0) };
    assert.equal(stopped.data.refund.gold, refund.gold);
    const after = stopped.data.character;
    assert.equal(after.gold, before.gold + refund.gold);
    assert.equal(after.resources.wood, before.resources.wood + refund.wood);
    assert.equal(find(after, 'sawmill').level, 0);
    assert.deepEqual([after.camp.construction?.buildingId, after.camp.construction?.level], ['quarry', 1]);
    assert.deepEqual(after.camp.queue, []);
    // Nothing left to stop: the same call again finds no such build.
    assert.equal((await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 1 } })).data.error.code, 'not_queued');
  });

  test('"Przerwij budowę" on a higher level: the building keeps the level it had, and a production building fills again from now', async () => {
    await stock(3000, { wood: 200, stone: 100 });
    await build('sawmill');
    await call('POST', '/api/test/skip-build', { cookie });
    await travel(3600000);
    const upgrading = (await build('sawmill')).data.character;
    assert.deepEqual([upgrading.camp.construction.buildingId, upgrading.camp.construction.level], ['sawmill', 2]);
    const stopped = (await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 2 } })).data.character;
    assert.equal(stopped.camp.construction, null);
    assert.equal(find(stopped, 'sawmill').level, 1);
    assert.equal(stopped.gold, upgrading.gold + upgradeCost(content.buildingsById.sawmill, 2).gold);
    // An hour later its store holds an hour of wood again.
    await travel(3600000);
    const later = await character();
    assert.ok(find(later, 'sawmill').production.amount > 0, JSON.stringify(find(later, 'sawmill').production));
    assert.equal(find(later, 'sawmill').production.paused, false);
  });

  test('"Przerwij budowę" gives back what the build was paid, also when the prices changed since', async () => {
    await stock(1000, { wood: 200, stone: 100 });
    const cost = (id, level) => upgradeCost(content.buildingsById[id], level);
    const database = await db();
    const kept = async (id) => JSON.parse((await database.prepare('SELECT cost FROM buildings WHERE building_id = ?').bind(id).first()).cost ?? 'null');
    // Started by hand, the build keeps what it cost.
    await build('sawmill');
    assert.deepEqual(await kept('sawmill'), cost('sawmill', 1));
    // A Kamieniołom waiting after it was paid 100 gold, a price changed by a
    // deployment since; it keeps that when it starts.
    await build('quarry');
    const { build_queue: queue } = await database.prepare('SELECT build_queue FROM characters').first();
    const paid = { gold: 100 };
    await database.prepare('UPDATE characters SET build_queue = ?').bind(JSON.stringify(JSON.parse(queue).map((entry) => ({ ...entry, cost: paid })))).run();
    const started = (await call('POST', '/api/test/skip-build', { cookie })).data.character;
    assert.deepEqual([started.camp.construction.buildingId, started.camp.construction.cost], ['quarry', paid]);
    assert.deepEqual(await kept('quarry'), paid);
    const stopped = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'quarry', level: 1 } });
    assert.equal(stopped.status, 200, JSON.stringify(stopped.data).slice(0, 300));
    assert.deepEqual(stopped.data.refund, paid);
    assert.equal(stopped.data.character.gold, started.gold + 100);
    // A build from before the cost was kept gives back the price of its level now.
    await build('quarry');
    await database.prepare("UPDATE buildings SET cost = NULL WHERE building_id = 'quarry'").run();
    const old = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'quarry', level: 1 } });
    assert.deepEqual(old.data.refund, cost('quarry', 1));
  });

  test('a build stopped leaves the level it had as of old: no change of the rest\'s pace before it, and no build ended for the phone', async () => {
    await stock(1000, { wood: 200, stone: 100 });
    const database = await db();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'campfire', 1, 0, 1 FROM characters").run();
    // An exploration that ended an hour ago, its report not claimed yet: the
    // rest after it counts from its end.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    await database
      .prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'")
      .bind(Date.now() - 3600000)
      .run();
    // The Ognisko's next level, begun and stopped meanwhile.
    assert.equal((await build('campfire')).status, 201);
    assert.equal((await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'campfire', level: 2 } })).status, 200);
    const row = await database.prepare("SELECT level, ends_at, cost FROM buildings WHERE building_id = 'campfire'").first();
    assert.deepEqual(row, { level: 1, ends_at: 0, cost: null });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    // The Ognisko stood at level 1 all the time: one pace of rest since the
    // exploration's end.
    const view = await character();
    assert.equal(view.regen.change, undefined, JSON.stringify(view.regen));
    assert.equal(find(view, 'campfire').level, 1);
    // Nothing for the phone: no build ended in any minute.
    const due = notificationsDue({ level: view.level, buildings: { campfire: { level: 1, startedAt: 0, endsAt: row.ends_at, collectedAt: null } }, queue: [] }, Date.now() - 120000, Date.now(), content);
    assert.deepEqual(due, []);
  });

  test('a camp level called off makes the builds after it slow again', async () => {
    await stock(3000, { wood: 100, stone: 50 });
    await build('craft-table');
    await call('POST', '/api/test/skip-build', { cookie });
    await build('sawmill');
    await build('camp');
    const fast = (await build('craft-table')).data.character.camp.queue[1];
    assert.equal(fast.endsAt - fast.startsAt, 9 * 60000);
    const slow = (await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'camp', level: 2 } })).data.character.camp.queue[0];
    assert.deepEqual([slow.buildingId, slow.level, slow.endsAt - slow.startsAt], ['craft-table', 2, 10 * 60000]);
  });

  test('a full queue in a growing camp: the camp too can wait in the queue', async () => {
    await stock(5000, { wood: 100, stone: 50 });
    await build('campfire');
    assert.equal((await build('camp')).status, 201);
    const view = (await build('camp')).data.character;
    assert.deepEqual(view.camp.queue.map((entry) => [entry.buildingId, entry.level]), [['camp', 2], ['camp', 3]]);
    assert.deepEqual([view.camp.level.next.level, view.camp.level.queued], [4, [2, 3]]);
    assert.equal(view.gold, 5000 - 5 - 500 - 1000);
  });

  test('building goes on during an exploration', async () => {
    await stock(100, { wood: 20 });
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const started = await build('loot-shed');
    assert.equal(started.status, 201);
    assert.equal(started.data.character.activity.areaId, 'windfalls-edge');
  });

  test('"Pomiń czas" in test mode finishes the upgrade', async () => {
    await stock(100, { wood: 20 });
    await build('loot-shed');
    const skipped = await call('POST', '/api/test/skip-build', { cookie });
    assert.equal(skipped.status, 200);
    assert.equal(skipped.data.character.camp.construction, null);
    assert.equal(skipped.data.character.bagCapacity, 35);
  });

  test('a full bag: the scrapper buys the weakest items, and nothing can be taken off', async () => {
    await fillBag(31, { rarityId: 'common', level: 3 });
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 15 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(after.bag.length, 30);
    assert.ok(report.system.some((line) => line.startsWith('Plecak był pełny (30 miejsc).')));
    // The first weapon went into the hand; with a full bag it cannot be taken off.
    const weapon = after.equipment.weapon;
    assert.ok(weapon);
    const off = await call('POST', `/api/items/${weapon.id}/unequip`, { cookie });
    assert.equal(off.status, 409);
    assert.equal(off.data.error.code, 'bag_full');
  });

  test('a production building fills its store, which the player collects', async () => {
    await stock(200, { wood: 4 });
    const built = await build('sawmill');
    const store = (view) => view.camp.buildings.find((building) => building.id === 'sawmill').production;
    // The store comes with the building.
    assert.equal(store(built.data.character), null);
    await call('POST', '/api/test/skip-build', { cookie });
    const ready = await character();
    assert.deepEqual([store(ready).paused, store(ready).perHour, store(ready).capacity], [false, 6, 12]);
    assert.equal((await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } })).data.error.code, 'nothing_to_collect');
    assert.equal((await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'campfire' } })).data.error.code, 'invalid_building');

    // With nothing being built, "Pomiń czas" fills the stores.
    const full = await call('POST', '/api/test/skip-build', { cookie });
    assert.equal(store(full.data.character).amount, 12);
    const collected = await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } });
    assert.equal(collected.status, 200);
    assert.deepEqual(collected.data.collected, { resource: 'wood', amount: 12 });
    assert.equal(collected.data.character.resources.wood, 12);
    assert.equal(collected.data.character.gold, 200 - 8);
    assert.equal((await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } })).data.error.code, 'nothing_to_collect');

    // An upgrade first collects the store: level 2 costs 16 gold, 7 wood and 5 stone.
    await stock(192, { wood: 7, stone: 5 });
    await call('POST', '/api/test/skip-build', { cookie });
    const upgraded = await build('sawmill');
    assert.equal(upgraded.status, 201);
    assert.deepEqual(upgraded.data.character.resources, { wood: 7 + 12 - 7, stone: 0, 'iron-ore': 0 });
    assert.equal(upgraded.data.character.gold, 192 - 16);
    assert.deepEqual([store(upgraded.data.character).paused, store(upgraded.data.character).amount], [true, 0]);
  });

  test('the fire spirit trades gold for resources up to the pieces of a day, cheaper with each level', async () => {
    const trade = (resource, amount) => call('POST', '/api/camp/trade', { cookie, body: { resource, amount } });
    const fire = (view) => view.camp.buildings.find((building) => building.id === 'campfire').trade;
    await stock(3000, {});
    // Before the Ognisko stands there is no trade.
    assert.equal(fire(await character()), null);
    assert.equal((await trade('wood', 1)).data.error.code, 'not_built');
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'campfire', 3, 0, 1)").bind(id).run();
    // Level 3: 9 gold a piece, 250 pieces a day.
    const open = fire(await character());
    assert.deepEqual([open.title, open.resources, open.unitGold, open.perDay, open.left], ['Duch ognia', ['wood', 'stone', 'iron-ore'], 9, 250, 250]);
    assert.deepEqual(open.next, { level: 4, unitGold: 8, perDay: 250 });
    assert.equal((await trade('gold', 1)).status, 400);
    assert.equal((await trade('wood')).data.error.code, 'invalid_amount');
    const first = await trade('wood', 50);
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.traded, { resource: 'wood', amount: 50, gold: 450 });
    assert.deepEqual([first.data.character.gold, first.data.character.resources.wood, fire(first.data.character).left], [2550, 50, 200]);
    // Two taps at once: each trade made is paid and counted once.
    const taps = await Promise.all([trade('stone', 10), trade('stone', 10)]);
    const made = taps.filter((tap) => tap.status === 200).length;
    const tapped = await character();
    assert.ok(made >= 1);
    assert.deepEqual([tapped.gold, tapped.resources.stone, fire(tapped).left], [2550 - 90 * made, 10 * made, 200 - 10 * made]);
    // More than is left today is refused; all that is left goes in one trade.
    const left = fire(tapped).left;
    assert.equal((await trade('iron-ore', left + 1)).data.error.code, 'invalid_amount');
    const rest = await trade('iron-ore', left);
    assert.equal(rest.status, 200);
    assert.deepEqual([rest.data.character.gold, fire(rest.data.character).left], [2550 - 90 * made - 9 * left, 0]);
    assert.equal((await trade('wood', 1)).data.error.code, 'no_trades');
    const spent = await character();
    assert.equal(Object.values(spent.resources).reduce((sum, amount) => sum + amount, 0), 250);
    // A new day brings the pieces back; without the gold there is none.
    await database.prepare("UPDATE characters SET fire_day = '2000-01-01'").run();
    assert.equal(fire(await character()).left, 250);
    await stock(449, {});
    assert.equal((await trade('wood', 50)).data.error.code, 'not_enough');
    const small = await trade('wood', 5);
    assert.deepEqual(small.data.traded, { resource: 'wood', amount: 5, gold: 45 });
    assert.deepEqual([small.data.character.gold, fire(small.data.character).left], [404, 245]);
    assert.equal((await trade('wood', 45)).data.error.code, 'not_enough');
  });

  test('the scrap dealer sells parts for gold, rarer and cheaper ones with each level of the Skup złomu', async () => {
    const buy = (partId, count) => call('POST', '/api/camp/buy', { cookie, body: { partId, count } });
    const shop = (view) => view.camp.buildings.find((building) => building.id === 'scrap-bench').shop;
    const owned = (view, partId) => view.crafting.parts.find((part) => part.id === partId).count;
    await stock(1000, {});
    // Before the Skup złomu stands there is nothing to buy.
    assert.equal(shop(await character()), null);
    assert.equal((await buy('scraps', 1)).data.error.code, 'not_built');
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'scrap-bench', 2, 0, 1)").bind(id).run();
    // Level 2: Ścinki and Rzemienie, and Okucia at the next level.
    const open = shop(await character());
    assert.deepEqual([open.title, open.parts], ['Lada złomiarza', [{ id: 'scraps', price: 38, daily: 30, left: 30 }, { id: 'straps', price: 75, daily: 20, left: 20 }]]);
    assert.deepEqual(open.next, { level: 3, added: [{ id: 'fittings', name: 'Okucia', gender: 'pl' }], discount: 0.06 });
    assert.equal((await buy('fittings', 1)).data.error.code, 'not_sold');
    assert.equal((await buy('scraps', 0)).status, 400);
    assert.equal((await buy('scraps', 2.5)).status, 400);
    assert.equal((await buy('constructor', 1)).status, 400);
    const first = await buy('scraps', 10);
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.bought, { partId: 'scraps', count: 10, gold: 380 });
    assert.deepEqual([first.data.character.gold, owned(first.data.character, 'scraps')], [620, 10]);
    // Two taps at once: each purchase made is paid once.
    const taps = await Promise.all([buy('straps', 1), buy('straps', 1)]);
    const made = taps.filter((tap) => tap.status === 200).length;
    const tapped = await character();
    assert.ok(made >= 1);
    assert.deepEqual([tapped.gold, owned(tapped, 'straps'), owned(tapped, 'scraps')], [620 - 75 * made, made, 10]);
    await stock(74, {});
    assert.equal((await buy('straps', 1)).data.error.code, 'not_enough');
    assert.equal((await buy('scraps', 1)).status, 200);
    // Any number at once, up to what he still sells today (#330): 11 of 30
    // Ścinki are gone, 7 more leave 12.
    await stock(1000, {});
    const picked = await buy('scraps', 7);
    assert.deepEqual([picked.status, picked.data.bought], [200, { partId: 'scraps', count: 7, gold: 266 }]);
    const over = await buy('scraps', 13);
    assert.deepEqual([over.status, over.data.error.code, over.data.error.message], [409, 'daily_limit', 'Złomiarz sprzeda Ci dziś jeszcze 12 szt.: Ścinki.']);
    assert.equal(shop(await character()).parts.find((part) => part.id === 'scraps').left, 12);
  });

  test('at the Stół rozbiórki one resource goes for another: ten pieces for one at level 1, one for one at level 10', async () => {
    const exchange = (body) => call('POST', '/api/camp/exchange', { cookie, body });
    const table = (view) => view.camp.buildings.find((building) => building.id === 'craft-table').exchange;
    await stock(0, { wood: 100, stone: 5, 'iron-ore': 0 });
    // Before the table stands there is no exchange.
    assert.equal(table(await character()), null);
    assert.equal((await exchange({ from: 'wood', to: 'stone', amount: 1 })).data.error.code, 'not_built');
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'craft-table', 1, 0, 1)").bind(id).run();
    const open = table(await character());
    assert.deepEqual([open.title, open.resources, open.rate, open.next], ['Wymiana zasobów', ['wood', 'stone', 'iron-ore'], 10, { level: 2, rate: 9 }]);
    assert.equal((await exchange({ from: 'wood', to: 'gold', amount: 1 })).status, 400);
    assert.equal((await exchange({ from: 'wood', to: 'wood', amount: 1 })).status, 400);
    assert.equal((await exchange({ from: 'wood', to: 'stone', amount: 0 })).data.error.code, 'invalid_amount');
    const short = await exchange({ from: 'stone', to: 'wood', amount: 1 });
    assert.deepEqual([short.status, short.data.error.message], [409, 'Brakuje zasobów: Kamień (potrzeba 10).']);
    const first = await exchange({ from: 'wood', to: 'iron-ore', amount: 3 });
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.exchanged, { from: 'wood', to: 'iron-ore', given: 30, amount: 3 });
    assert.deepEqual(first.data.character.resources, { wood: 70, stone: 5, 'iron-ore': 3 });
    // Two taps at once: each exchange made takes its pieces once.
    const taps = await Promise.all([exchange({ from: 'wood', to: 'stone', amount: 3 }), exchange({ from: 'wood', to: 'stone', amount: 3 })]);
    const made = taps.filter((tap) => tap.status === 200).length;
    assert.ok(made >= 1);
    assert.deepEqual((await character()).resources, { wood: 70 - 30 * made, stone: 5 + 3 * made, 'iron-ore': 3 });
    // At level 10 one for one, and no level after it.
    await database.prepare("UPDATE buildings SET level = 10 WHERE building_id = 'craft-table'").run();
    assert.deepEqual([table(await character()).rate, table(await character()).next], [1, null]);
    const even = await exchange({ from: 'stone', to: 'iron-ore', amount: 5 + 3 * made });
    assert.equal(even.status, 200);
    assert.deepEqual(even.data.character.resources, { wood: 70 - 30 * made, stone: 0, 'iron-ore': 8 + 3 * made });
  });

  test('Staw Midasa fills its store with gold, which goes to the gold, also when an upgrade collects it', async () => {
    await stock(500, { wood: 50, stone: 20, 'iron-ore': 20 });
    const lake = (view) => view.camp.buildings.find((building) => building.id === 'midas-lake');
    const built = await build('midas-lake');
    assert.equal(built.status, 201);
    assert.equal(built.data.character.gold, 500 - 10);
    await call('POST', '/api/test/skip-build', { cookie });
    const ready = lake(await character());
    // Twice the gold since 0.1.31 (the author: "złoto jednak w Stawie Midasa
    // trzeba zwiększyć dwukrotnie na wszystkich poziomach").
    assert.deepEqual([ready.production.resource, ready.production.perHour, ready.production.capacity], ['gold', 8, 16]);
    assert.equal(ready.effect, 'Odsącza 8 złota na godzinę, magazyn na 2\u00a0h produkcji');
    // A full store goes to the gold, not to the resources.
    await call('POST', '/api/test/skip-build', { cookie });
    const collected = await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'midas-lake' } });
    assert.equal(collected.status, 200);
    assert.deepEqual(collected.data.collected, { resource: 'gold', amount: 16 });
    assert.equal(collected.data.character.gold, 490 + 16);
    assert.equal(collected.data.character.resources.gold, undefined);
    // An upgrade first collects the store, into the gold that pays for it:
    // level 2 costs 20 gold, 9 wood and 6 stone.
    await call('POST', '/api/test/skip-build', { cookie });
    const upgraded = await build('midas-lake');
    assert.equal(upgraded.status, 201);
    assert.equal(upgraded.data.character.gold, 506 + 16 - 20);
    assert.equal(upgraded.data.character.resources.gold, undefined);
  });

  test('two taps on "Zbierz" collect once', async () => {
    await stock(200, { wood: 4 });
    await build('sawmill');
    await finishBuilding();
    // Half an hour of 6 wood an hour: 3 wood, the store not full.
    await (await db()).prepare("UPDATE buildings SET collected_at = ? WHERE building_id = 'sawmill'").bind(Date.now() - 31 * 60000).run();
    const taps = await Promise.all([
      call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } }),
      call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } }),
    ]);
    const [won, lost] = taps.sort((a, b) => a.status - b.status);
    assert.deepEqual([won.status, won.data.collected.amount, lost.status], [200, 3, 409]);
    assert.equal((await character()).resources.wood, 3);
  });

  test('Skup złomu raises the prices', async () => {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'scrap-bench', 5, 0, 1)")
      .bind(id)
      .run();
    await fillBag(1, { rarityId: 'common', level: 10 });
    const view = await character();
    // Level 10, common: 10 gold, and 50% more at level 5.
    assert.equal(view.bag[0].price, 15);
    const sold = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'common' } });
    assert.deepEqual(sold.data.sold, { count: 1, gold: 15 });
    assert.equal(sold.data.character.gold, supply.gold + 15);
  });

  test('resources found on an exploration go to the camp', async () => {
    // Four-hour explorations open at level 50.
    await (await db()).prepare('UPDATE characters SET level = 50, class_level = 2').run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    const found = report.summary.resources;
    assert.ok(Object.values(found).some((amount) => amount > 0));
    for (const [resource, amount] of Object.entries(after.resources)) {
      assert.equal(amount, (found[resource] ?? 0) + (supply.resources[resource] ?? 0));
    }
    assert.ok(report.entries.some((entry) => /\+\d+\.$/.test(entry.text) && entry.type === 'find'));
  });
});
