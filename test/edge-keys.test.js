// The keys to the gates of the Skraj Wszechświata (src/engine/edge-keys.js; the author,
// 27.12.2026 and 29.12.2026): one of each Profesja from its level 180 and one of the
// Kultywacja, told by the levels alone; the System says it in the report of the work that
// brought it, once; and the game speaks of the keys to nobody who has none.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import edge from '../data/edge.json' with { type: 'json' };
import englishEdge from '../data/en/edge.json' with { type: 'json' };
import { keyLevel, keyLines, keysOf } from '../src/engine/edge-keys.js';
import { cultivationXpToNext } from '../src/engine/index.js';
import { professionLevelLines, professionXpToNext } from '../src/engine/professions.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { professionLevel, cultivationLevel, list } = edge.keys;
const name = (id) => list.find((key) => key.id === id).name;
const found = (id) => edge.keys.found[0].replace('{key}', name(id));
const MINUTE = 60000;

describe('the keys to the gates of the Skraj Wszechświata: the levels tell them', () => {
  test('one of each Profesja at its level 180, the last one of the Kultywacja', () => {
    assert.deepEqual(
      list.map(({ id }) => id),
      [...content.professions.map(({ id }) => id), 'cultivation'],
    );
    assert.equal(professionLevel, 180);
    assert.deepEqual([keyLevel('mining', content), keyLevel('cultivation', content)], [180, cultivationLevel]);
    assert.ok(cultivationLevel <= content.balance.cultivation.maxLevel);
  });

  test('a level short of it there is none, from it on there is one, and only its own', () => {
    const ids = (levels) => keysOf(levels, content).map(({ id }) => id);
    assert.deepEqual(ids({}), []);
    assert.deepEqual(ids({ mining: professionLevel - 1, cultivation: cultivationLevel - 1 }), []);
    assert.deepEqual(ids({ mining: professionLevel }), ['mining']);
    assert.deepEqual(ids({ cultivation: cultivationLevel, fishing: 200, mining: 200, cooking: 179 }), ['mining', 'fishing', 'cultivation']);
  });

  test('the System says it in the report that crossed the level, not before and not again', () => {
    assert.deepEqual(keyLines('mining', 178, 179, content), []);
    assert.deepEqual(keyLines('mining', 179, 180, content), [found('mining')]);
    assert.deepEqual(keyLines('mining', 170, 185, content), [found('mining')]);
    assert.deepEqual(keyLines('mining', 180, 181, content), []);
    const { mining } = content.professionsById;
    assert.ok(professionLevelLines(mining, { level: 179 }, { level: 180 }, content).includes(found('mining')));
    assert.ok(!professionLevelLines(mining, { level: 180 }, { level: 181 }, content).includes(found('mining')));
  });

  test('every key has its English name and words', () => {
    assert.deepEqual(Object.keys(englishEdge.keys.list), list.map(({ id }) => id));
  });
});

describe('the keys on the server', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on' });
  let cookie;
  const set = async (sql, ...values) => (await db()).prepare(`UPDATE characters SET ${sql} WHERE name = 'Klucznik'`).bind(...values).run();
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;

  beforeEach(async () => {
    ({ cookie } = await signUp('klucznik'));
    await call('POST', '/api/character', { cookie, body: { name: 'Klucznik', classId: 'warrior', appearance: 'male' } });
    await set('level = 200, xp = 0, class_level = 200');
    await (await db()).prepare("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) SELECT id, 'earlier-' || id, 'hunt', 0, '{}', '{}' FROM characters").run();
  });

  test('who has none is told nothing of them, in the character or in the game’s content', async () => {
    await set('professions = ?, cultivation_level = ?', JSON.stringify({ mining: { level: 179, xp: 0 } }), cultivationLevel - 1);
    assert.equal(Object.hasOwn(await character(), 'keys'), false);
    const text = JSON.stringify((await call('GET', '/api/content', { cookie })).data);
    for (const { name: key } of list) assert.ok(!text.includes(key), key);
  });

  test('who reached the level before the keys came has them at once, with their words', async () => {
    await set('professions = ?, cultivation_level = ?', JSON.stringify({ mining: { level: 183, xp: 5 }, cooking: { level: 180, xp: 0 }, fishing: { level: 90, xp: 0 } }), cultivationLevel);
    const { keys } = await character();
    assert.deepEqual(
      keys.map(({ id }) => id),
      ['mining', 'cooking', 'cultivation'],
    );
    assert.deepEqual([keys[0].name, keys[0].earned, keys[2].earned], ['Klucz Górnika', 'Za 180. poziom Górnictwa', `Za ${cultivationLevel}. poziom Kultywacji`]);
    assert.ok(keys.every(({ description, fits }) => description.length > 0 && fits === edge.keys.fits));
  });

  test('a gathering that reaches level 180 brings the Klucz Zielarza, told in its report', async () => {
    const { herbalism } = content.professionsById;
    await set('professions = ?', JSON.stringify({ herbalism: { level: 179, xp: professionXpToNext(herbalism, 179) - 5 } }));
    const started = await call('POST', '/api/professions/gather', { cookie, body: { herbs: [content.herbs[0].id], minutes: content.gathering.minutes?.min ?? 10 } });
    assert.equal(started.status, 201, JSON.stringify(started.data?.error));
    await (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(24 * 60 * MINUTE, 24 * 60 * MINUTE).run();
    const { data } = await call('POST', '/api/hunts/claim', { cookie, body: {} });
    assert.ok(data.report.system.includes(found('herbalism')), JSON.stringify(data.report?.system ?? data));
    assert.deepEqual(data.character.keys.map(({ id }) => id), ['herbalism']);
  });

  test('a meditation that reaches its level brings the Klucz Kultywacji, told in its report', async () => {
    await set('cultivation_level = ?, cultivation_xp = ?', cultivationLevel - 1, cultivationXpToNext(cultivationLevel - 1, content) - 5);
    const started = await call('POST', '/api/cultivation', { cookie, body: { minutes: 10 } });
    assert.equal(started.status, 201, JSON.stringify(started.data?.error));
    await (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(10 * MINUTE, 10 * MINUTE).run();
    const { data } = await call('POST', '/api/hunts/claim', { cookie, body: {} });
    assert.ok(data.report.system.includes(found('cultivation')), JSON.stringify(data.report?.system ?? data));
    assert.deepEqual(data.character.keys.map(({ id }) => id), ['cultivation']);
  });
});
