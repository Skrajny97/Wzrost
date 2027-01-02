// The epic skins (DECISIONS.md, „Epickie skórki”; the author, 24.12.2026:
// „Trzeba też dodać skórki które są bardziej efektowne i epickie niż te
// wynikające z ewolucji”): outfits of the Sklep Systemu with `living` in
// data/cosmetics.json, behind EPIC_SKINS. While it is off nothing of them is
// on the page or for sale, and nobody can put one on. "test" (the test version)
// has all that are whole, goods as any outfit; "on" (the game) those alone whose
// day the author has named, so that one goes out while another waits. The check
// of the data looks after both. How they look: epic-fx.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { epicSkinShown } from '../src/engine/cosmetics.js';
import { contentIn, publicContent } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { varsOf } from '../tools/legal-pages.mjs';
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
    // Of one that is not there: its id is a word like any other.
    async refused(id) {
      for (const [path, body] of [['buy', { id }], ['wear', { kind: 'outfit', id }]]) {
        const answer = await as('POST', `/api/cosmetics/${path}`, body);
        assert.deepEqual([answer.status, answer.data.error.code], [400, 'invalid_cosmetic'], `${path} ${id}`);
      }
    },
    row: async () => (await db()).prepare('SELECT system_points, cosmetics FROM characters').first(),
  };
}

test('one for every class and a second one for the warrior, 1500 Punktów Systemu each, behind their switch', () => {
  assert.deepEqual(skins.map(({ id, kind, classId, price, living, switch: by }) => [id, kind, classId, price, living, by]), [
    ['mountain-spirit', 'outfit', 'warrior', 1500, 'mountain', 'epicSkins'],
    ['wrath-of-heavens', 'outfit', 'mage', 1500, 'storm', 'epicSkins'],
    ['duskbringer', 'outfit', 'shadow', 1500, 'moth', 'epicSkins'],
    ['plumes-of-vyraj', 'outfit', 'archer', 1500, 'bird', 'epicSkins'],
    ['glassheart', 'outfit', 'cleric', 1500, 'glass', 'epicSkins'],
    ['last-cut', 'outfit', 'warrior', 1500, 'fire', 'epicSkins'],
  ]);
  assert.equal(new Set(skins.map(({ classId }) => classId)).size, content.classes.length);
});

describe('while EPIC_SKINS is off', () => {
  const { as, db, page, refused, row, warrior } = world();

  test('nothing of them is on the page, for sale or worn', async () => {
    await warrior();
    const told = await page();
    for (const word of ['epicSkins', '"living"', 'hooves', ...skins.flatMap(({ id, look, name }) => [id, look, name])]) assert.ok(!told.includes(word), `the page is told of ${word}`);
    for (const { id } of skins) await refused(id);
    assert.equal((await row()).system_points, 3000);
    // One from when it was on cannot be put on either, and taking one off goes.
    await (await db()).prepare('UPDATE characters SET cosmetics = ?').bind(JSON.stringify({ owned: ['mountain-spirit'], outfit: 'mountain-spirit' })).run();
    assert.equal((await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: 'mountain-spirit' })).status, 400);
    const bare = await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: null });
    assert.deepEqual([bare.status, bare.data.character.cosmetics.outfit], [200, null]);
  });
});

describe('with EPIC_SKINS on "test", as on the test version', () => {
  const { as, db, goods, page, refused, row, warrior } = world({ EPIC_SKINS: 'test' });

  test('the page has every one that is whole, a character buys the one of its class and wears it', async () => {
    await warrior();
    const whole = skins.filter((item) => !item.unfinished);
    for (const { id } of skins.filter((item) => item.unfinished)) await refused(id);
    assert.deepEqual((await goods()).filter((item) => item.living).map((item) => item.id), whole.map((item) => item.id));
    const told = await page();
    for (const word of ['hooves', ...whole.map(({ look }) => `"${look}-female":1`)]) assert.ok(told.includes(word), `the page is not told of ${word}`);
    assert.equal((await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: 'mountain-spirit' })).data.error.code, 'not_owned');
    assert.equal((await as('POST', '/api/cosmetics/buy', { id: 'wrath-of-heavens' })).data.error.code, 'other_class');
    assert.equal((await as('POST', '/api/cosmetics/buy', { id: 'mountain-spirit' })).status, 200);
    assert.equal((await row()).system_points, 1500);
    const { character } = (await as('POST', '/api/cosmetics/wear', { kind: 'outfit', id: 'mountain-spirit' })).data;
    assert.equal(character.cosmetics.outfit, 'mountain-spirit');
  });

  // The author, 2.01.2027, of „Ostatnie Cięcie”: „ustaw ją tylko dla linii Barbarzyńcy, bo taki był zamiar”.
  // And then: „niech zachowują te skorke ale moga kupic i zakladac tylko bedac w linii Barbarzyńcy”.
  test('the one of a line of evolution is sold to that line alone and worn in it alone, and stays its own through a change of the line', async () => {
    await warrior();
    const grown = async (evolution) => (await db()).prepare('UPDATE characters SET level = 60, class_level = 120, evolution = ?').bind(evolution).run();
    for (const evolution of [null, 'gladiator', 'guardian']) {
      await grown(evolution);
      const refusal = await as('POST', '/api/cosmetics/buy', { id: 'last-cut' });
      assert.deepEqual([refusal.status, refusal.data.error.code], [409, 'other_line'], String(evolution));
    }
    assert.equal((await row()).system_points, 3000);
    await grown('berserker');
    assert.equal((await as('POST', '/api/cosmetics/buy', { id: 'last-cut' })).status, 200);
    const wear = (id) => as('POST', '/api/cosmetics/wear', { kind: 'outfit', id });
    const on = await wear('last-cut');
    assert.equal(on.data.character?.cosmetics.outfit, 'last-cut', JSON.stringify(on.data.error));
    await grown('guardian');
    const look = (await as('GET', '/api/character')).data.character.cosmetics;
    assert.deepEqual([look.outfit, look.owned.includes('last-cut')], [null, true]);
    assert.deepEqual([(await wear('last-cut')).data.error.code, (await wear(null)).status], ['other_line', 200]);
    await grown('horde-slayer');
    const back = await wear('last-cut');
    assert.equal(back.data.character?.cosmetics.outfit, 'last-cut', JSON.stringify(back.data.error));
  });
});

describe('with EPIC_SKINS "on", as in the game', () => {
  const { goods, refused, row, warrior } = world({ EPIC_SKINS: 'on' });

  test('one whose day is not named is neither on the page nor for sale', async () => {
    await warrior();
    assert.deepEqual((await goods()).filter((item) => item.living).map((item) => item.id), skins.filter((item) => item.since).map((item) => item.id));
    for (const { id } of skins.filter((item) => !item.since)) await refused(id);
    assert.equal((await row()).system_points, 3000);
  });

  test('one goes out by its day alone, and of the others the page hears nothing', (t) => {
    const own = Object.values(contentIn('pl').cosmeticsById).filter((item) => item.living && !item.unfinished);
    const days = own.map((item) => item.since);
    readFeatures({ EPIC_SKINS: 'on' });
    t.after(() => {
      own.forEach((item, at) => (item.since = days[at]));
      readFeatures({});
    });
    own.forEach((item, at) => (item.since = at === 1 ? '2027-01-10' : undefined));
    const told = JSON.stringify(publicContent());
    for (const [at, { id, look }] of own.entries()) for (const word of [`"id":"${id}"`, `"${look}-female":1`]) assert.equal(told.includes(word), at === 1, word);
    // Where a mount's hooves come down is known for the first of them already.
    assert.ok(told.includes('"hooves"'));
  });
});

describe('before one of them is in the shop', () => {
  const changed = (more) => {
    const data = loadData();
    Object.assign(data.cosmetics.items.find((item) => item.id === 'mountain-spirit'), more);
    return data;
  };
  const said = (data) => checkLiving(data, {}).filter((error) => error.includes('mountain-spirit'));

  test('the data tells it as it is, and only the test version has those without a day', () => {
    assert.deepEqual(validateData(), []);
    assert.equal(varsOf('test').EPIC_SKINS, 'test');
    assert.deepEqual(['test', 'on', 'off', undefined].map((state) => [{}, { since: '2027-01-10' }, { unfinished: ['tones'] }].map((item) => epicSkinShown(item, state))), [
      [true, true, false],
      [false, true, false],
      [false, false, false],
      [false, false, false],
    ]);
  });

  test('a piece said to be there and missing, or the other way round, stops the check', () => {
    assert.match(said(changed({ unfinished: ['tones'] })).join(), /tones jest w unfinished, a wszystkie odcienie już są/);
    assert.match(said(changed({ unfinished: ['walk-male'] })).join(), /walk-male jest w unfinished, a obrazek .* już jest/);
    assert.match(said(changed({ look: 'skin-nobody' })).join(), /brak obrazka src\/client\/art\/portraits\/skin-nobody-female\.png.*brak odcieni portraits\/skin-nobody-female/);
    assert.match(said(changed({ switch: undefined })).join(), /przełącznikiem epicSkins/);
  });

  test('so does a day named for one still without a piece, and the game with those of the test version or with none', () => {
    assert.match(said(changed({ unfinished: ['walk-male'], since: '2027-01-10' })).join(), /ma dzień premiery \(since\), a brakuje jeszcze: walk-male/);
    assert.deepEqual(said(changed({ since: '2027-01-10' })), []);
    const game = (data, state) => checkLiving(data, { EPIC_SKINS: state }).filter((error) => error.startsWith('wrangler.jsonc')).join();
    assert.match(game(loadData(), 'test'), /w grze tylko „on” albo „off”/);
    const dayless = loadData();
    for (const item of dayless.cosmetics.items) if (item.living) delete item.since;
    assert.match(game(dayless, 'on'), /żadna epicka skórka nie ma jeszcze dnia premiery/);
    assert.equal(game(changed({ since: '2027-01-10' }), 'on'), '');
    assert.equal(game(dayless, 'off'), '');
  });
});
