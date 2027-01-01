// The colour of the character's name in the Sklep Systemu (name-color.js, screens/shop.js; the author,
// 1.01.2027: „opcja używania koloru nicku bez założonej ramki + pokazywanie go przed zakupem ramki”):
// every frame's card shows the name in the colour it gives, before it is bought too, and who has a
// frame chooses the colour of any of theirs. On just enough of a page (helpers/narrator-page.js); what
// the server does with the choice: cosmetics.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { NO_SPACE, buttonNamed, cardOf, named, shopWindow, textOf, tileNamed } from './helpers/shop-page.js';

const page = narratorPage();
const { items, space, texts } = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));
const WEARS = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, pets: [], outfit: null, form: null, campStyle: null, nameFromFrame: false };
const mage = (worn = {}, more = {}) => ({ id: 1, name: 'Ala', classId: 'mage', appearance: 'female', skin: 'tan', systemPoints: 1000, nameColor: null, ...NO_SPACE, features: [], evolution: { current: null, choices: [] }, formLooks: [], cosmetics: { ...WEARS, ...worn }, ...more });

const saved = { SVGElement: globalThis.SVGElement, HTMLElement: globalThis.HTMLElement, history: globalThis.history };
let mountShop;
let dialog;
before(async () => {
  await page.ready;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.history ??= { state: null, replaceState() {} };
  page.state.content = { ...page.state.content, cosmetics: { items: items.filter((item) => item.kind === 'frame' && !item.event && !item.season && !item.sale), space, texts }, skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] } };
  globalThis.HTMLElement ??= globalThis.Node;
  dialog = shopWindow(page);
  ({ mountShop } = await import('../src/client/screens/shop.js'));
});
after(() => {
  for (const [name, one] of Object.entries(saved)) one === undefined ? delete globalThis[name] : (globalThis[name] = one);
});

async function frames(character) {
  page.state.character = character;
  dialog.close();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.replaceChildren(screen, dialog);
  const { update } = mountShop(screen, { params: { tab: 'ramki' } });
  await settled();
  return { screen, update };
}
const nameOf = (box) => named(box, 'name-color-name')[0];
const colorOf = (name) => (name.classList.contains('name--framed') ? name.style.getPropertyValue('--name-color') : null);

describe('the colour of the name in the shop', () => {
  test('a frame’s card shows the name in the colour it gives, before it is bought and after', async () => {
    const { screen } = await frames(mage());
    const card = cardOf(dialog, tileNamed(screen, 'Leśna ramka'));
    assert.deepEqual([textOf(named(card, 'name-color-line')[0]), colorOf(nameOf(card))], ['Kolor imienia: Ala', '#7fd36b']);
    const own = await frames(mage({ owned: ['frame-gold'], frame: 'frame-gold' }));
    assert.equal(colorOf(nameOf(cardOf(dialog, tileNamed(own.screen, 'Złota ramka')))), '#ffd76a');
  });

  test('who has no frame has nothing to choose; who has one sees the name as the others do, and „Zmień”', async () => {
    const { screen } = await frames(mage());
    assert.equal(named(screen, 'shop-switch').length, 0);
    const own = await frames(mage({ owned: ['frame-gold'] }, { nameColor: '#ffd76a' }));
    const [line] = named(own.screen, 'shop-switch');
    assert.deepEqual([textOf(named(line, 'name-color-line')[0]), colorOf(nameOf(line)), textOf(buttonNamed(line, 'Zmień'))], ['Kolor imienia: Ala', '#ffd76a', 'Zmień']);
  });

  test('the window has the name’s own colour, the worn frame’s and each frame’s the character has; a tap chooses', async () => {
    const { screen } = await frames(mage({ owned: ['frame-gold', 'frame-forest'], frame: 'frame-gold', nameFromFrame: true }, { nameColor: '#ffd76a' }));
    buttonNamed(named(screen, 'shop-switch')[0], 'Zmień').click();
    const rows = named(dialog, 'name-color-choice');
    assert.deepEqual(
      rows.map((row) => [row.dataset.from, textOf(named(row, 'muted')[0]), colorOf(nameOf(row)), row.getAttribute('aria-checked')]),
      [
        ['own', 'Zwykły', null, 'false'],
        ['worn', 'Jak ramka na portrecie', '#ffd76a', 'true'],
        ['frame-gold', 'Złota ramka', '#ffd76a', 'false'],
        ['frame-forest', 'Leśna ramka', '#7fd36b', 'false'],
      ],
    );
    page.sent.length = 0;
    rows[3].click();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/name-color', body: { from: 'frame-forest' } }]);
    // One chosen stays marked, whatever is on the portrait.
    const green = await frames(mage({ owned: ['frame-gold', 'frame-forest'], frame: 'frame-gold', nameFrame: 'frame-forest' }, { nameColor: '#7fd36b' }));
    buttonNamed(named(green.screen, 'shop-switch')[0], 'Zmień').click();
    assert.deepEqual(named(dialog, 'name-color-choice').filter((row) => row.getAttribute('aria-checked') === 'true').map((row) => row.dataset.from), ['frame-forest']);
  });
});
