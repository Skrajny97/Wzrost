// The Drzewko ewolucji (#540, 3012 A, 0.8.40): every path of a class with its
// forms in order, from the first, by the look asked, without signing in
// (src/server/evolutions.js, evolutionTree; DECISIONS.md, "Drzewko ewolucji").

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

describe('the Drzewko ewolucji through the API', () => {
  const { call } = useServer({ FOURTH_EVOLUTION: 'on', FIFTH_EVOLUTION: 'on' });

  test('three paths of the class, each its five forms with their class levels, by the look asked', async () => {
    const tree = await call('GET', '/api/evolution/tree?class=cleric&look=female');
    assert.equal(tree.status, 200);
    assert.deepEqual([tree.data.classId, tree.data.appearance], ['cleric', 'female']);
    assert.equal(tree.data.paths.length, 3);
    for (const path of tree.data.paths) {
      assert.deepEqual(path.forms.map((form) => form.stage), [1, 2, 3, 4, 5]);
      assert.deepEqual(path.forms.map((form) => form.level), [50, 100, 200, 300, 400]);
      // Each form grows from the one before it.
      path.forms.slice(1).forEach((form, index) => assert.equal(form.fromName, path.forms[index].name));
      assert.ok(path.forms.every((form) => form.skills.length > 0));
    }
    // The first forms have their women's names too.
    assert.deepEqual(tree.data.paths.map((path) => path.forms[0].name), ['Uzdrowicielka', 'Inkwizytorka', 'Kapłanka']);
    const male = await call('GET', '/api/evolution/tree?class=cleric&look=male');
    assert.deepEqual(male.data.paths.map((path) => path.forms[0].name), ['Uzdrowiciel', 'Inkwizytor', 'Kapłan']);
    assert.equal((await call('GET', '/api/evolution/tree?class=nope')).status, 400);
  });
});

describe('the Drzewko ewolucji with the fourth and fifth forms off', () => {
  const { call } = useServer({ FOURTH_EVOLUTION: 'off', FIFTH_EVOLUTION: 'off' });

  test('only the forms the game has on', async () => {
    const tree = await call('GET', '/api/evolution/tree?class=warrior&look=male');
    assert.ok(tree.data.paths.every((path) => path.forms.map((form) => form.stage).join() === '1,2,3'));
  });
});

describe('the Drzewko ewolucji where the deployment has no evolutions', () => {
  const { call } = useServer({ EVOLUTIONS: 'off' });

  test('is not there', async () => {
    assert.equal((await call('GET', '/api/evolution/tree?class=warrior')).status, 404);
  });
});
