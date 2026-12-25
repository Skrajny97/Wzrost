// The card of an epic skin in the Sklep Systemu's Skórki (epic-card.js,
// screens/shop.js): the skin of the character's class comes before the other
// outfits, with a tag of its own, and under its words the character walks in
// it, or rides its own mount. On just enough of a page
// (helpers/narrator-page.js); how the skins live: epic-fx.test.js, and that
// nothing of them is there while EPIC_SKINS is off: epic-skins.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { items, texts } = data('cosmetics');
const SKINS = items.filter((item) => item.living);

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, form: null, nameFromFrame: false };
const mage = (more = {}, worn = {}) => ({ id: 1, name: 'Ala', classId: 'mage', appearance: 'female', skin: 'tan', systemPoints: 0, features: [], evolution: { current: null, choices: [] }, formLooks: [], mount: null, cosmetics: { ...NOTHING, ...worn }, ...more });

// Those who watch what comes on the screen, by what they watch.
const watched = new Map();
const saved = { SVGElement: globalThis.SVGElement, history: globalThis.history, IntersectionObserver: globalThis.IntersectionObserver };
let mountShop;
before(async () => {
  await page.ready;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.history ??= { state: null, replaceState() {} };
  globalThis.IntersectionObserver = class {
    constructor(tell) {
      this.tell = tell;
    }
    observe(node) {
      watched.set(node, (isIntersecting) => this.tell([{ isIntersecting }]));
    }
  };
  page.state.content = { ...page.state.content, cosmetics: { items, texts }, skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }, { id: 'dark', drawn: false }] }, animations: data('animations') };
  ({ mountShop } = await import('../src/client/screens/shop.js'));
});
beforeEach(() => watched.clear());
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
  return { screen, open, update, cards: () => named(screen, 'shop-item'), strips: () => named(screen, 'shop-way') };
}
const nameOf = (card) => named(card, 'shop-item-name')[0].childNodes[0];
const sheetOf = (strip) => named(strip, 'scene-walker')[0]?.style.getPropertyValue('--sheet');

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

  test('has the character walking in the skin under its words, in its own sex and skin tone, and none of the others has', async () => {
    // Without the light, the trail and the pets it wears: the skin itself.
    const { cards, strips } = await paid(mage({}, { aura: 'aura-spell', trail: 'trail-fire', pets: ['fox'], pet: 'fox' }));
    assert.deepEqual(cards().map((card) => named(card, 'shop-way').length), cards().map((_, index) => (index === 0 ? 1 : 0)));
    const [strip] = strips();
    assert.match(sheetOf(strip), /\/art\/walkers\/skin-wrath-of-heavens-female-tan\.png/);
    for (const name of ['scene-aura', 'scene-aura-motes', 'scene-pet', 'scene-step', 'scene-ribbon']) assert.equal(named(strip, name).length, 0, name);
    assert.equal(strip.style.getPropertyValue('--high'), '158px');
    // It says that a trail from the shop would lie in place of the skin's own,
    // to whoever wears one.
    const note = (character) => paid(character).then(({ screen }) => named(screen, 'shop-way-note').map((one) => one.textContent));
    assert.deepEqual(await note(mage({}, { trail: 'trail-fire' })), ['Ślady skórki zobaczysz, gdy zdejmiesz swoje.']);
    assert.deepEqual(await note(mage()), []);
  });

  test('or riding its own mount, in a strip as high as that one needs, but never higher than an exploration’s scene', async () => {
    const high = async (id) => {
      const [strip] = (await paid(mage({ mount: { id } }))).strips();
      assert.equal(named(strip, 'scene-ride').length, 1, id);
      assert.equal(sheetOf(strip), undefined);
      return Number.parseFloat(strip.style.getPropertyValue('--high'));
    };
    // (The flights are drawn on canvases this page has not.)
    for (const [id, { layers }] of Object.entries(data('animations').walk.mounts)) {
      if (layers) continue;
      const tall = await high(id);
      assert.ok(tall > 140 && tall <= 192, `${id}: ${tall}`);
    }
    assert.ok((await high('horse')) < (await high('stag')));
  });

  test('goes on over a redraw of the page, and is made anew for another look or once the list was closed', async () => {
    const { screen, open, update, strips } = await paid(mage());
    const [strip] = strips();
    update();
    assert.equal(strips()[0], strip);
    assert.equal(named(strip, 'scene-walk').length, 1);
    page.state.character = mage({ skin: 'dark' });
    update();
    const [dark] = strips();
    assert.notEqual(dark, strip);
    assert.match(sheetOf(dark), /female-dark\.png/);
    // Another tab and back: a mount that a worker drew would stand still.
    screen.find((node) => node.classList.contains('segmented-option') && node.textContent === 'Ramki')[0].click();
    screen.find((node) => node.classList.contains('segmented-option') && node.textContent === 'Skórki')[0].click();
    open();
    assert.notEqual(strips()[0], dark);
  });

  test('its loops keep to the page’s own time while it is on the screen, and stand while it is not', async () => {
    const { update, strips } = await paid(mage());
    const [strip] = strips();
    const stage = named(strip, 'scene-walk')[0];
    const loop = (iterations) => ({ effect: { getTiming: () => ({ iterations }) }, startTime: 5, pause: () => (rests += 1) });
    let rests = 0;
    // The land's, and a bird that crosses the scene once and is left alone.
    const [land, bird] = [loop(Infinity), loop(1)];
    stage.getAnimations = () => [land, bird];
    const phase = () => Math.round(-1000 * Number.parseFloat(stage.style.getPropertyValue('--scene-phase')));
    watched.get(strip)(true);
    assert.deepEqual([Math.round(land.startTime), bird.startTime, rests], [phase(), 5, 0]);
    watched.get(strip)(false);
    assert.equal(rests, 1);
    // Drawn anew off the screen it still rests; back on it, it is where it
    // would be by now.
    update();
    await new Promise((done) => setTimeout(done, 40));
    assert.equal(rests, 2);
    watched.get(strip)(true);
    assert.deepEqual([Math.round(land.startTime), bird.startTime, rests], [phase(), 5, 2]);
  });
});
