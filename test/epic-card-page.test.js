// The epic skin in the Sklep Systemu's Skórki (epic-card.js, screens/shop.js): the
// skin of the character's class comes before the other outfits, across the whole
// row, with a tag of its own, and the character stands in it alone, twice as
// large as on theirs, on its tile and on its card. On just enough of a page (helpers/narrator-page.js); how
// the skins live: epic-fx.test.js, how large they are: epic-size.test.js, and
// that nothing of them is there while EPIC_SKINS is off: epic-skins.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { NO_SPACE, cardOf, named, partNamed, shopWindow, tileName, tilesOf } from './helpers/shop-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { items, space, texts } = data('cosmetics');
const SKINS = items.filter((item) => item.living);

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, form: null, nameFromFrame: false };
const mage = (more = {}, worn = {}) => ({ id: 1, name: 'Ala', classId: 'mage', appearance: 'female', skin: 'tan', systemPoints: 0, ...NO_SPACE, features: [], evolution: { current: null, choices: [] }, formLooks: [], mount: null, cosmetics: { ...NOTHING, ...worn }, ...more });

const saved = { SVGElement: globalThis.SVGElement, HTMLElement: globalThis.HTMLElement, history: globalThis.history };
let mountShop;
let dialog;
before(async () => {
  await page.ready;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.history ??= { state: null, replaceState() {} };
  page.state.content = { ...page.state.content, cosmetics: { items, space, texts }, skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }, { id: 'dark', drawn: false }] }, animations: data('animations') };
  globalThis.HTMLElement ??= globalThis.Node;
  dialog = shopWindow(page);
  ({ mountShop } = await import('../src/client/screens/shop.js'));
});
after(() => {
  for (const [name, one] of Object.entries(saved)) one === undefined ? delete globalThis[name] : (globalThis[name] = one);
});

// The shop with „Płatne” open, for a character; `update` draws it anew.
async function paid(character) {
  page.state.character = character;
  dialog.close();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.replaceChildren(screen, dialog);
  const { update } = mountShop(screen, { params: { tab: 'skorki' } });
  const open = () => screen.find((node) => node.getAttribute('data-part') === 'paid')[0].click();
  open();
  await settled();
  return { screen, open, update, tiles: () => tilesOf(screen), shows: () => named(screen, 'shop-show') };
}
const pictureOf = (box) => named(box, 'sprite--portrait').find((one) => one.tagName === 'IMG').getAttribute('src');

describe('an epic skin in the shop', () => {
  test('comes first of the class’s outfits, the others in their order after it, and alone has the tag and the whole row', async () => {
    for (const classId of new Set(SKINS.map((skin) => skin.classId))) {
      const { tiles } = await paid(mage({ classId }));
      // (One made for a line of evolution is that line's alone: the next test.)
      const epic = SKINS.filter((skin) => skin.classId === classId && !skin.line).map((skin) => skin.name);
      const others = items.filter((item) => item.kind === 'outfit' && item.classId === classId && !item.living).map((item) => item.name);
      const shown = tiles().map(tileName);
      assert.deepEqual(shown, [...epic, ...others.filter((one) => shown.includes(one))]);
      assert.ok(shown.length > epic.length + 1);
      const first = tiles().map((_, index) => index < epic.length);
      assert.deepEqual(tiles().map((tile) => named(tile, 'shop-epic').map((tag) => tag.textContent)), first.map((epic) => (epic ? ['Epicka'] : [])));
      assert.deepEqual(tiles().map((tile) => tile.parentNode.classList.contains('shop-goods-wide')), first);
    }
  });

  // The author, 2.01.2027, of „Ostatnie Cięcie”: „ustaw ją tylko dla linii Barbarzyńcy, bo taki był zamiar”.
  test('made for a line of evolution, it stands beside the class’s own for that line alone', async () => {
    const epics = async (...forms) => (await paid(mage({ classId: 'warrior', formLooks: forms.map((id) => ({ id, name: id, level: 50 })) }))).tiles().filter((tile) => named(tile, 'shop-epic').length > 0).map(tileName);
    assert.deepEqual(await epics('warrior', 'barbarian'), ['Duch Gór', 'Ostatnie Cięcie']);
    assert.deepEqual(await epics('warrior', 'barbarian', 'berserker'), ['Duch Gór', 'Ostatnie Cięcie']);
    assert.deepEqual(await epics('warrior', 'guardian'), ['Duch Gór']);
    assert.deepEqual(await epics(), ['Duch Gór']);
  });

  test('has the character standing in the skin, in its own sex and skin tone, and none of the others has', async () => {
    const { tiles, shows } = await paid(mage());
    const first = tiles().map((_, index) => index === 0);
    assert.deepEqual(tiles().map((tile) => named(tile, 'shop-show').length), first.map(Number));
    assert.deepEqual(tiles().map((tile) => named(tile, 'shop-preview').length), first.map((epic) => Number(!epic)));
    const [show] = shows();
    assert.equal(pictureOf(show), '/art/portraits/skin-wrath-of-heavens-female-tan.png');
    // The picture, and what lives in it over it.
    assert.equal(named(show, 'epic-portrait').length, 1);
  });

  test('alone: without a scene, a mount, and all that the character wears besides', async () => {
    const { tiles, shows } = await paid(mage({ mount: { id: 'horse' } }, { frame: 'frame-gold', background: 'bg-spring', aura: 'aura-spell', trail: 'trail-fire', pets: ['fox'], pet: 'fox' }));
    const about = ['scene', 'scene-walk', 'scene-ride', 'portrait-svg', 'portrait-background', 'portrait-frame', 'aura-halo', 'aura-motes', 'portrait-pet'];
    for (const one of [tiles()[0], cardOf(dialog, tiles()[0])]) assert.deepEqual(about.filter((name) => named(one, name).length > 0), []);
    assert.equal(shows()[0].find((node) => node.tagName === 'IMG').length, 1);
    // (The others have them, as before.)
    assert.deepEqual(['portrait-background', 'portrait-frame', 'aura-halo', 'portrait-pet'].filter((name) => named(tiles()[1], name).length === 0), []);
  });

  test('its card in the window has the same, tag and all, and leaves the tile its own', async () => {
    const { tiles, shows } = await paid(mage());
    const [show] = shows();
    const card = cardOf(dialog, tiles()[0]);
    assert.ok(card.classList.contains('shop-item--epic'));
    assert.equal(named(card, 'shop-epic').length, 1);
    const [large] = named(card, 'shop-show');
    assert.equal(card.childNodes[0], large);
    assert.equal(pictureOf(large), pictureOf(show));
    assert.notEqual(large, show);
    assert.equal(shows()[0], show);
  });

  test('stays the same over a redraw of the page, and is made anew for another look or once the tiles were closed', async () => {
    const { screen, open, update, tiles, shows } = await paid(mage());
    const [show] = shows();
    const [large] = named(cardOf(dialog, tiles()[0]), 'shop-show');
    update();
    assert.equal(shows()[0], show);
    assert.equal(named(dialog, 'shop-show')[0], large);
    page.state.character = mage({ skin: 'dark' });
    update();
    const [dark] = shows();
    assert.notEqual(dark, show);
    assert.match(pictureOf(dark), /female-dark\.png/);
    assert.match(pictureOf(named(dialog, 'shop-show')[0]), /female-dark\.png/);
    // Another part and back: off the page its clock is let go (scene-clock.js).
    partNamed(screen, 'Ramki').click();
    partNamed(screen, 'Skórki').click();
    open();
    assert.notEqual(shows()[0], dark);
  });
});
