// „Powtórz ostatnie” in the Profesje (src/server/last-work.js; the author,
// 29.12.2026: „W profesjach można zrobić opcję "Powtórz ostatnie" i jeśli to
// możliwe to będzie wykonywało dokładnie te sama aktywność”): what each
// worker was last sent to do comes with the character as the request that
// began it, and sent once more it begins the same work; what is lacking for
// it is named; a setting is not repeated.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;

describe('the last work of each worker, to be repeated', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', TEST_CLOCK: 'on' });
  const start = Date.UTC(2026, 11, 29, 20);
  let cookie;
  let marks = 0;

  const set = async (sql) => (await db()).prepare(`UPDATE characters SET ${sql}`).run();
  const rows = async (table) => (await (await db()).prepare(`SELECT * FROM ${table}`).all()).results;
  const at = (minutes) => start + minutes * MINUTE;
  const look = async (minutes = 0) => (await call('GET', '/api/character', { cookie, now: at(minutes) })).data.character;
  const post = (path, body, minutes = 0) => call('POST', path, { cookie, body, now: at(minutes) });
  const mark = () => `again-${(marks += 1).toString().padStart(6, '0')}`;
  const lastOf = (character, worker = 0) => character.professions.queue.workers.find((one) => one.worker === worker).last;
  const optionsOf = (work) => JSON.parse(work.options);

  const HERBS = `herbs = '{"comfrey":400,"nettle":400}'`;
  const GOODS = `${HERBS}, pantry = '{"turnip":400}', parts = '${JSON.stringify(Object.fromEntries(content.parts.map(({ id }) => [id, 2000])))}', minerals = '{"quartz":50,"silver-ore":400}', resources = '{"wood":50000,"stone":50000,"iron-ore":50000}'`;
  const SKILLED = `professions = '${JSON.stringify(Object.fromEntries(content.professions.map(({ id }) => [id, { level: 40, xp: 0 }])))}'`;

  beforeEach(async () => {
    ({ cookie } = await signUp('powtarzalna'));
    await call('POST', '/api/character', { cookie, body: { name: 'Powtarzalna', classId: 'warrior', appearance: 'female' } });
    await set(`level = 60, class_level = 80, xp = 0, time_points = 0, ${GOODS}, ${SKILLED}`);
  });

  // The path, the request, and the words the page has of it.
  const WORKS = {
    herbs: ['/api/professions/gather', { herbs: ['comfrey', 'nettle'], minutes: 60 }, (last) => assert.deepEqual(last.herbs.map((one) => one.id), ['comfrey', 'nettle'])],
    minerals: ['/api/professions/mine', { minutes: 120 }, (last) => assert.equal(last.placeName, content.mining.place.name)],
    fish: ['/api/professions/fish', { fish: ['roach'], minutes: 60 }, (last) => assert.equal(last.fish[0].name, content.fishById.roach.name)],
    crops: ['/api/professions/farm', { plots: ['turnip', null, 'turnip'], minutes: 60 }, (last) => assert.deepEqual(last.plots.slice(0, 3).map((one) => one?.id ?? null), ['turnip', null, 'turnip'])],
    potions: ['/api/professions/brew', { recipe: 'lesser-healing', count: 7 }, (last) => assert.deepEqual([last.potion.id, last.count], ['lesser-healing', 7])],
    dishes: ['/api/professions/cook', { recipe: 'baked-turnip', count: 5 }, (last) => assert.deepEqual([last.dish.id, last.count], ['baked-turnip', 5])],
    items: ['/api/professions/craft', { baseId: 'sword', rarity: 'rare', count: 2, level: 58 }, (last) => assert.deepEqual([last.base.id, last.count, last.rarityName], ['sword', 2, content.raritiesById.rare.name])],
    jewels: ['/api/professions/jewel', { baseId: 'ring', rarity: 'common', count: 3, level: 57 }, (last) => assert.deepEqual([last.base.id, last.count], ['ring', 3])],
    cultivation: ['/api/cultivation', { minutes: 60 }, () => {}],
  };

  for (const [kind, [path, body, said]] of Object.entries(WORKS)) {
    test(`${kind}: the last work begins again as it was`, async () => {
      assert.equal(lastOf(await look()), null);
      const first = await post(path, body);
      assert.equal(first.status, 201, JSON.stringify(first.data).slice(0, 300));
      const last = lastOf(first.data.character);
      assert.deepEqual([last.kind, last.path], [kind, path]);
      said(last);
      const [before] = await rows('activities');
      const claimed = await post('/api/hunts/claim', {}, 24 * 60);
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
      // It stays the last once its report is collected.
      assert.deepEqual(lastOf(claimed.data.character), last);
      assert.equal(claimed.data.character.activity, null);
      const again = await post(last.path, last.body, 24 * 60);
      assert.equal(again.status, 201, JSON.stringify(again.data).slice(0, 300));
      const [after] = await rows('activities');
      assert.equal(after.kind, before.kind);
      const asked = (work) => Object.fromEntries(['herbs', 'fish', 'plots', 'recipe', 'count', 'base', 'rarity', 'level'].map((key) => [key, optionsOf(work)[key]]));
      assert.deepEqual(asked(after), asked(before));
      if (body.minutes) assert.equal(after.minutes, before.minutes);
      assert.deepEqual(lastOf(again.data.character), last);
    });
  }

  test('zwoje are ordered again as many and of the same kind', async () => {
    const first = await post('/api/professions/craft', { scroll: true, count: 2 });
    assert.equal(first.status, 201, JSON.stringify(first.data).slice(0, 300));
    const last = lastOf(first.data.character);
    assert.deepEqual(last.body, { scroll: true, count: 2 });
    assert.equal(last.base.name, content.workshop.scroll.name);
  });

  // Orders of 39 hours and more were begun before the queue's hours took a single order too (2.01.2027).
  test('one begun longer than a queue may last now comes again with as many pieces as its hours hold', async () => {
    const was = (work) => set(`prefs = '${JSON.stringify({ works: { w0: work } })}'`);
    for (const [work, most] of [
      // At level 40 a common one takes 0.61 of half an hour: 49 of them in 15 hours.
      [{ kind: 'items', base: 'sword', rarity: 'common', count: 900 }, 49],
      [{ kind: 'jewels', base: 'ring', rarity: 'common', count: 200 }, 49],
      [{ kind: 'items', scroll: true, count: 60 }, 24],
      [{ kind: 'items', base: 'sword', rarity: 'common', count: 3 }, 3],
      [{ kind: 'potions', recipe: 'lesser-healing', count: 30 }, 30],
    ]) {
      await was(work);
      const last = lastOf(await look());
      assert.deepEqual([last.count, last.body.count], [most, most], JSON.stringify(work));
    }
    await was({ kind: 'jewels', base: 'ring', rarity: 'common', count: 200 });
    await set(`minerals = '{"quartz":999,"silver-ore":99999}'`);
    const { path, body } = lastOf(await look());
    assert.equal((await post(path, { ...body, count: 50 })).data.error.code, 'queue_too_long');
    assert.equal((await post(path, body)).status, 201);
  });

  test("the character's own level goes on with it, a chosen one stays", async () => {
    const order = { baseId: 'sword', rarity: 'common', count: 1 };
    const own = await post('/api/professions/craft', { ...order, level: 60 });
    assert.deepEqual(lastOf(own.data.character).body, { baseId: 'sword', rarity: 'common', count: 1 });
    await post('/api/hunts/claim', {}, 24 * 60);
    await set('level = 63');
    const again = await post('/api/professions/craft', lastOf(await look(24 * 60)).body, 24 * 60);
    assert.equal(again.status, 201);
    assert.equal(optionsOf((await rows('activities'))[0]).level, 63);
    await post('/api/hunts/claim', {}, 48 * 60);
    const chosen = await post('/api/professions/craft', { ...order, level: 55 }, 48 * 60);
    assert.equal(lastOf(chosen.data.character).body.level, 55);
  });

  test('each worker has its own last work, and an order put in the queue becomes it', async () => {
    await set('avatar_at = 1, avatar2_at = 1');
    await post('/api/professions/gather', { herbs: ['comfrey'], minutes: 60 });
    const [{ version }] = await rows('characters');
    const avatar = await post('/api/professions/mine', { minutes: 120, avatar: true });
    assert.equal(avatar.status, 201);
    // An Awatar's own start leaves the character's version be, as before.
    assert.equal((await rows('characters'))[0].version, version);
    await post('/api/professions/fish', { fish: ['roach'], minutes: 60, avatar: 2 });
    const queued = await post('/api/professions/brew', { recipe: 'lesser-healing', count: 3, queue: mark() });
    assert.equal(queued.status, 201);
    const { character } = queued.data;
    assert.deepEqual([0, 1, 2].map((worker) => lastOf(character, worker).kind), ['potions', 'minerals', 'fish']);
    // Asked for once more behind the others it waits there too.
    const { path, body } = lastOf(character);
    const more = await post(path, { ...body, queue: mark() });
    assert.equal(more.status, 201);
    assert.deepEqual(more.data.character.professions.queue.workers[0].waiting.map((one) => [one.kind, one.count]), [['potions', 3], ['potions', 3]]);
  });

  test('what it lacks is named, nothing begins and the last work stays', async () => {
    await set(`herbs = '{"comfrey":30}', pantry = '{"turnip":${content.dishesById['baked-turnip'].ingredients.turnip * 5}}'`);
    const brewed = await post('/api/professions/brew', { recipe: 'lesser-healing', count: 10 });
    assert.equal(brewed.status, 201, JSON.stringify(brewed.data).slice(0, 300));
    const potions = lastOf(brewed.data.character);
    await post('/api/hunts/claim', {}, 24 * 60);
    const need = content.potionsById['lesser-healing'].herbs.comfrey * 10;
    // None left, and a few left: the same words.
    for (const left of [0, need - 1]) {
      await set(`herbs = '{"comfrey":${left}}'`);
      const refused = await post(potions.path, potions.body, 24 * 60);
      assert.equal(refused.data.error.message, `Brakuje: ${content.herbsById.comfrey.name} (potrzeba ${need}).`);
    }
    const cooked = await post('/api/professions/cook', { recipe: 'baked-turnip', count: 5 }, 24 * 60);
    assert.equal(cooked.status, 201);
    await post('/api/hunts/claim', {}, 48 * 60);
    const dishes = lastOf(await look(48 * 60));
    await set(`pantry = '{"turnip":1}'`);
    const refused = await post(dishes.path, dishes.body, 48 * 60);
    assert.equal(refused.data.error.message, `Brakuje: ${content.pantryById.turnip.name} (potrzeba ${content.dishesById['baked-turnip'].ingredients.turnip * 5}).`);
    assert.deepEqual(lastOf(await look(48 * 60)), dishes);
    assert.equal((await rows('activities')).length, 0);
  });

  test('a setting is not repeated: the work before it stays the last', async () => {
    const mined = await post('/api/professions/mine', { minutes: 60 });
    const last = lastOf(mined.data.character);
    await post('/api/hunts/claim', {}, 24 * 60);
    const item = generateItem({ baseId: 'sword', level: 25, rarityId: 'rare' }, createRng('again-sword'), content);
    const [{ id }] = await rows('characters');
    const { meta } = await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify(item)).run();
    const setting = await post('/api/professions/jewel', { set: true, itemId: meta.last_row_id, gem: 'quartz' }, 24 * 60);
    assert.equal(setting.status, 201, JSON.stringify(setting.data).slice(0, 300));
    assert.deepEqual(lastOf(setting.data.character), last);
  });

  test('the works under way as the version comes are the last ones, a queue\'s last order before them (0364)', async () => {
    await set('avatar_at = 1, avatar2_at = 1');
    await post('/api/professions/craft', { baseId: 'sword', rarity: 'common', count: 2, level: 60 });
    await post('/api/professions/gather', { herbs: ['comfrey'], minutes: 60, avatar: true });
    await post('/api/professions/farm', { plots: ['turnip', null], minutes: 60, avatar: 2 });
    await post('/api/professions/cook', { recipe: 'baked-turnip', count: 4, avatar: 2, queue: mark() });
    const { professions } = await look();
    const kept = JSON.parse((await rows('characters'))[0].prefs).works;
    await set(`prefs = '{"kept":60}'`);
    await (await db()).prepare(readFileSync(new URL('../migrations/0364_last_works.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '')).run();
    assert.deepEqual(JSON.parse((await rows('characters'))[0].prefs), { kept: 60, works: kept });
    assert.deepEqual((await look()).professions.queue.workers.map((one) => one.last), professions.queue.workers.map((one) => one.last));
    assert.deepEqual(Object.values(kept).map((one) => one.kind), ['items', 'herbs', 'dishes']);
  });

  test('the other small settings stay, and what the game no longer has is not offered', async () => {
    await set(`prefs = '{"everyone":false,"kept":60}'`);
    await post('/api/professions/brew', { recipe: 'lesser-healing', count: 2 });
    const prefs = JSON.parse((await rows('characters'))[0].prefs);
    assert.deepEqual([prefs.everyone, prefs.kept, prefs.works], [false, 60, { w0: { kind: 'potions', recipe: 'lesser-healing', count: 2 } }]);
    await set(`prefs = '{"works":{"w0":{"kind":"potions","recipe":"no-longer","count":2}}}'`);
    assert.equal(lastOf(await look()), null);
    await set(`prefs = '{"works":{"w0":{"kind":"no-longer"}}}'`);
    assert.equal(lastOf(await look()), null);
  });
});
