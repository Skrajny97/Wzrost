// The epic skins (DECISIONS.md, „Epickie skórki”; the author, 24.12.2026:
// „Trzeba też dodać skórki które są bardziej efektowne i epickie niż te
// wynikające z ewolucji”): outfits of the Sklep Systemu with `living` in
// data/cosmetics.json, behind EPIC_SKINS. While it is off nothing of them is
// on the page or for sale, and nobody can put one on; with it on they are
// goods as any outfit. And the check of the data keeps it off while a piece of
// one is still to come, and in the game until the author names their day. How
// they look: epic-fx.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkLiving, loadData, validateData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const skins = content.cosmetics.filter((item) => item.living);

/** A server with these switches, and a warrior with points enough. */
function world(vars) {
  const { call, db, signUp } = useServer(vars);
  let cookie;
  const as = (method, path, body) => call(method, path, { cookie, body });
  return {
    as,
    db,
    page: async () => JSON.stringify((await as('GET', '/api/content')).data),
    async warrior({ points = 3000 } = {}) {
      ({ cookie } = await signUp('gorski'));
      await as('POST', '/api/character', { name: 'Górski', classId: 'warrior', appearance: 'male' });
      await (await db()).prepare('UPDATE characters SET level = 30, class_level = 30, system_points = ?').bind(points).run();
    },
    goods: async () => (await as('GET', '/api/content')).data.cosmetics.items,
    row: async () => (await db()).prepare('SELECT system_points, cosmetics FROM characters').first(),
  };
}

test('one for the Warrior, one for the Mage and one for the Cień so far, 1500 Punktów Systemu each, behind their switch', () => {
  assert.deepEqual(skins.map(({ id, kind, classId, price, living, switch: by }) => [id, kind, classId, price, living, by]), [
    ['mountain-spirit', 'outfit', 'warrior', 1500, 'mountain', 'epicSkins'],
    ['wrath-of-heavens', 'outfit', 'mage', 1500, 'storm', 'epicSkins'],
    ['duskbringer', 'outfit', 'shadow', 1500, 'moth', 'epicSkins'],
  ]);
});

describe('while EPIC_SKINS is off', () => {
  const { as, db, page, row, warrior } = world();

  test('nothing of them is on the page, for sale or worn', async () => {
    await warrior();
    const told = await page();
    for (const word of ['epicSkins', '"living"', 'hooves', ...skins.flatMap(({ id, look, name }) => [id, look, name])]) assert.ok(!told.includes(word), `the page is told of ${word}`);
    for (const { id } of skins) {
      const bought = await as('POST', '/api/cosmetics/buy', { id });
      assert.deepEqual([bought.status, bought.data.error.code], [400, 'invalid_cosmetic'], id);
      const worn = await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id });
      assert.deepEqual([worn.status, worn.data.error.code], [400, 'invalid_cosmetic'], id);
    }
    assert.equal((await row()).system_points, 3000);
    // One from when it was on cannot be put on either, and taking one off goes.
    await (await db()).prepare('UPDATE characters SET cosmetics = ?').bind(JSON.stringify({ owned: ['mountain-spirit'], outfit: 'mountain-spirit' })).run();
    assert.equal((await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: 'mountain-spirit' })).status, 400);
    const bare = await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: null });
    assert.deepEqual([bare.status, bare.data.character.cosmetics.outfit], [200, null]);
  });
});

describe('with EPIC_SKINS on', () => {
  const { as, goods, page, row, warrior } = world({ EPIC_SKINS: 'on' });

  test('the page has them, a character buys the one of its class and wears it', async () => {
    await warrior();
    assert.deepEqual((await goods()).filter((item) => item.living).map((item) => item.id), skins.map((item) => item.id));
    const told = await page();
    for (const word of ['hooves', ...skins.map(({ look }) => `"${look}-female":1`)]) assert.ok(told.includes(word), `the page is not told of ${word}`);
    assert.equal((await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: 'mountain-spirit' })).data.error.code, 'not_owned');
    assert.equal((await as('POST', '/api/cosmetics/buy', { id: 'wrath-of-heavens' })).data.error.code, 'other_class');
    assert.equal((await as('POST', '/api/cosmetics/buy', { id: 'mountain-spirit' })).status, 200);
    assert.equal((await row()).system_points, 1500);
    const { character } = (await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: 'mountain-spirit' })).data;
    assert.equal(character.cosmetics.outfit, 'mountain-spirit');
  });
});

describe('before one of them is in the shop', () => {
  const [on, off] = [{ EPIC_SKINS: 'on' }, {}];
  const changed = (more) => {
    const data = loadData();
    Object.assign(data.cosmetics.items.find((item) => item.id === 'mountain-spirit'), more);
    return data;
  };
  const said = (data, game = off, trial = off) => checkLiving(data, game, trial).filter((error) => error.includes('mountain-spirit'));

  test('the data tells it as it is, and nothing of these is missing: the test version may have them', () => {
    assert.deepEqual(validateData(), []);
    assert.ok(skins.every((item) => !item.unfinished));
    assert.deepEqual(checkLiving(loadData(), off, on), []);
  });

  test('a piece said to be there and missing, or the other way round, stops the check', () => {
    assert.match(said(changed({ unfinished: ['tones'] })).join(), /tones jest w unfinished, a wszystkie odcienie już są/);
    assert.match(said(changed({ unfinished: ['walk-male'] })).join(), /walk-male jest w unfinished, a obrazek .* już jest/);
    assert.match(said(changed({ look: 'skin-nobody' })).join(), /brak obrazka src\/client\/art\/portraits\/skin-nobody-female\.png.*brak odcieni portraits\/skin-nobody-female/);
    assert.match(said(changed({ switch: undefined })).join(), /przełącznikiem epicSkins/);
  });

  test('so does the switch on too early: on the test version while a piece is missing, in the game while its day is not named either', () => {
    for (const [game, trial] of [[on, off], [off, on]]) assert.match(said(changed({ unfinished: ['tones'], since: '2027-01-10' }), game, trial).join(), /brakuje jeszcze: tones/);
    assert.match(said(changed({ since: undefined }), on).join(), /dzień premiery \(since\)/);
    assert.deepEqual(said(changed({ since: '2027-01-10' }), on, on), []);
  });
});
