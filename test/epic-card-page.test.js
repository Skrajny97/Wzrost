// The card of an epic skin in the Sklep Systemu's Skórki (epic-card.js,
// screens/shop.js): the skin of the character's class comes before the other
// outfits, with a tag of its own, and the character stands in it alone, twice as
// large as on theirs. On just enough of a page (helpers/narrator-page.js); how
// the skins live: epic-fx.test.js, how large they are: epic-size.test.js, and
// that nothing of them is there while EPIC_SKINS is off: epic-skins.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { items, texts } = data('cosmetics');
const SKINS = items.filter((item) => item.living);

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, form: null, nameFromFrame: false };
const mage = (more = {}, worn = {}) => ({ id: 1, name: 'Ala', classId: 'mage', appearance: 'female', skin: 'tan', systemPoints: 0, features: [], evolution: { current: null, choices: [] }, formLooks: [], mount: null, cosmetics: { ...NOTHING, ...worn }, ...more });

const saved = { SVGElement: globalThis.SVGElement, history: globalThis.history };
let mountShop;
before(async () => {
  await page.ready;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.history ??= { state: null, replaceState() {} };
  page.state.content = { ...page.state.content, cosmetics: { items, texts }, skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }, { id: 'dark', drawn: false }] }, animations: data('animations') };
  ({ mountShop } = await import('../src/client/screens/shop.js'));
});
after(() => {
  for (const [name, one] of Object.entries(saved)) one === undefined ? delete globalThis[name] : (globalThis[name] = one);
});

const named = (node, name) => node.find((one) => one.classList.contains(name));
// The shop with „Płatne” open, for a character; `update` draws it anew.
async function paid(character) {
  page.state.character = character;
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.replaceChildren(screen);
  const { update } = mountShop(screen, { params: { tab: 'skorki' } });
  const open = () => screen.find((node) => node.getAttribute('data-side') === 'paid')[0].click();
  open();
  await settled();
  return { screen, open, update, cards: () => named(screen, 'shop-item'), shows: () => named(screen, 'shop-show') };
}
const nameOf = (card) => named(card, 'shop-item-name')[0].childNodes[0];
const pictureOf = (box) => named(box, 'sprite--portrait').find((one) => one.tagName === 'IMG').getAttribute('src');

describe('the card of an epic skin', () => {
  test('comes first of the class’s outfits, the others in their order after it, and alone has the tag', async () => {
    for (const { classId, name } of SKINS) {
      const { cards } = await paid(mage({ classId }));
      const others = items.filter((item) => item.kind === 'outfit' && item.classId === classId && !item.living).map((item) => item.name);
      const shown = cards().map(nameOf);
      assert.equal(shown[0], name);
      assert.deepEqual(shown.slice(1), others.filter((one) => shown.includes(one)));
      assert.ok(shown.length > 2);
      assert.deepEqual(cards().map((card) => named(card, 'shop-epic').map((tag) => tag.textContent)), cards().map((_, index) => (index === 0 ? ['Epicka'] : [])));
    }
  });

  test('has the character standing in the skin, in its own sex and skin tone, and none of the others has', async () => {
    const { cards, shows } = await paid(mage());
    assert.deepEqual(cards().map((card) => named(card, 'shop-show').length), cards().map((_, index) => (index === 0 ? 1 : 0)));
    assert.deepEqual(cards().map((card) => named(card, 'shop-preview').length), cards().map((_, index) => (index === 0 ? 0 : 1)));
    const [show] = shows();
    assert.equal(pictureOf(show), '/art/portraits/skin-wrath-of-heavens-female-tan.png');
    // The picture, and what lives in it over it; before the words.
    assert.equal(named(show, 'epic-portrait').length, 1);
    assert.equal(cards()[0].childNodes[0], show);
  });

  test('alone: without a scene, a mount, and all that the character wears besides', async () => {
    const { cards, shows } = await paid(mage({ mount: { id: 'horse' } }, { frame: 'frame-gold', background: 'bg-spring', aura: 'aura-spell', trail: 'trail-fire', pets: ['fox'], pet: 'fox' }));
    const about = ['scene', 'scene-walk', 'scene-ride', 'portrait-svg', 'portrait-background', 'portrait-frame', 'aura-halo', 'aura-motes', 'portrait-pet'];
    assert.deepEqual(about.filter((name) => named(cards()[0], name).length > 0), []);
    assert.equal(shows()[0].find((node) => node.tagName === 'IMG').length, 1);
    // (The others have them, as before.)
    assert.deepEqual(['portrait-background', 'portrait-frame', 'aura-halo', 'portrait-pet'].filter((name) => named(cards()[1], name).length === 0), []);
  });

  test('stays the same over a redraw of the page, and is made anew for another look or once the list was closed', async () => {
    const { screen, open, update, shows } = await paid(mage());
    const [show] = shows();
    update();
    assert.equal(shows()[0], show);
    page.state.character = mage({ skin: 'dark' });
    update();
    const [dark] = shows();
    assert.notEqual(dark, show);
    assert.match(pictureOf(dark), /female-dark\.png/);
    // Another tab and back: off the page its clock is let go (scene-clock.js).
    screen.find((node) => node.classList.contains('segmented-option') && node.textContent === 'Ramki')[0].click();
    screen.find((node) => node.classList.contains('segmented-option') && node.textContent === 'Skórki')[0].click();
    open();
    assert.notEqual(shows()[0], dark);
  });
});
