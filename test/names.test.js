// A character's name through the API: the filter of names on creation
// (its words: name-filter.test.js; the names already in the game:
// refused-names.test.js), and the change of the Ustawienia, once for free
// and then for Punkty Systemu.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('names through the API', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('imiennik'));
  });

  test('a new character cannot take a blocked name, with the reason given', async () => {
    const refused = await call('POST', '/api/character', { cookie, body: { name: 'Kurw4', classId: 'archer', appearance: 'female' } });
    assert.equal(refused.status, 400);
    assert.equal(refused.data.error.code, 'invalid_name');
    assert.equal(refused.data.error.message, 'Nazwa nie może zawierać wulgaryzmów. Wybierz inną.');
  });

  test('any character changes its name once in the Ustawienia, then the option locks; a taken name is refused', async () => {
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Pierwsza', classId: 'mage', appearance: 'female' } })).status, 201);
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.canRename, true);
    const second = await signUp('drugiimiennik');
    assert.equal((await call('POST', '/api/character', { cookie: second.cookie, body: { name: 'Zajeta', classId: 'mage', appearance: 'male' } })).status, 201);
    assert.equal((await call('POST', '/api/character/name', { cookie, body: { name: 'ZAJETA' } })).data.error.code, 'name_taken');
    assert.equal((await call('POST', '/api/character/name', { cookie, body: { name: 'Kurwiszon' } })).data.error.code, 'invalid_name');
    const changed = await call('POST', '/api/character/name', { cookie, body: { name: 'Druga' } });
    assert.deepEqual([changed.data.character.name, changed.data.character.canRename], ['Druga', false]);
    assert.equal((await call('POST', '/api/character/name', { cookie, body: { name: 'Trzecia' } })).data.error.code, 'name_locked');
  });

  test('after the free change every next one costs 100 Punkty Systemu, only when asked to pay (#434)', async () => {
    const names = content.chat.names;
    assert.equal(names.price, 100);
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Pierwsza', classId: 'mage', appearance: 'female' } })).status, 201);
    const database = await db();
    const row = async () => ({ ...(await database.prepare('SELECT name, name_changed, system_points, system_points_paid FROM characters').first()) });
    // The same name is no change, and takes nothing.
    assert.equal((await call('POST', '/api/character/name', { cookie, body: { name: 'Pierwsza' } })).data.error.code, 'same_name');
    // The free one takes no points, even when asked to pay.
    await database.prepare('UPDATE characters SET system_points = 40').run();
    const free = await call('POST', '/api/character/name', { cookie, body: { name: 'Druga', paid: true } });
    assert.deepEqual([free.status, free.data.character.canRename, free.data.character.systemPoints], [200, false, 40]);
    const pay = (name) => call('POST', '/api/character/name', { cookie, body: { name, paid: true } });
    const poor = await pay('Trzecia');
    assert.deepEqual([poor.status, poor.data.error.code, poor.data.error.message], [409, 'not_enough_points', 'Zmiana nazwy kosztuje 100 Punktów Systemu, a ta postać ma 40.']);
    await database.prepare('UPDATE characters SET system_points = 1250, system_points_paid = 1200').run();
    const unasked = await call('POST', '/api/character/name', { cookie, body: { name: 'Trzecia' } });
    assert.deepEqual([unasked.status, unasked.data.error.code], [409, 'name_locked']);
    const third = await pay('Trzecia');
    assert.equal(third.status, 200, JSON.stringify(third.data));
    assert.deepEqual([third.data.character.name, third.data.character.systemPoints], ['Trzecia', 1150]);
    // And again, each time for the price; the points won in the game go first.
    assert.equal((await pay('Czwarta')).status, 200);
    assert.deepEqual(await row(), { name: 'Czwarta', name_changed: 3, system_points: 1050, system_points_paid: 1050 });
    assert.equal((await pay('Czwarta')).data.error.code, 'same_name');
    assert.equal((await row()).system_points, 1050);
  });
});
