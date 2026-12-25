// The looks of evolution in the Sklep Systemu's Skórki on the page
// (screens/shop.js; the author, 2.12.2026: „chodzi także o te które
// uzyskujemy w trakcie ewolucji”). The tab opens with two buttons alone,
// „Darmowe” and „Płatne”, and a list shows only after a tap on one (the
// author, 1412: „po kliknięciu jednego z przycisków dopiero rozwijać się
// lista powinna”), never remembered: under „Darmowe” a card for the class's
// look and each form's, the character in it on its portrait, the current
// one worn while no other look is, "Załóż" and "Zdejmij" as the outfits
// have; under „Płatne” the outfits. A side with nothing for the character
// stays off, with why. The tab shows for a character after its first
// evolution even without an outfit for its class. A look is drawn as the
// evolution worn (art.js formShown). On just enough of a page
// (helpers/narrator-page.js); the server's side: evolution-looks.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const cosmetics = data('cosmetics');

// A Wojowniczka at her fourth form, as GET /api/character has her.
const LOOKS = [
  { id: 'warrior', name: 'Wojownik', level: null },
  { id: 'barbarian', name: 'Barbarzyńca', level: 50 },
  { id: 'berserker', name: 'Berserkerka', level: 100 },
  { id: 'horde-slayer', name: 'Pogromczyni Hord', level: 200 },
  { id: 'ravager', name: 'Burzycielka', level: 300 },
];
const NOTHING = { owned: ['perun'], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, outfit: null, form: null, nameFromFrame: false };
const heroine = (worn = {}, more = {}) => ({
  id: 1,
  name: 'Ala',
  classId: 'warrior',
  appearance: 'female',
  skin: 'tan',
  systemPoints: 0,
  features: [],
  evolution: { current: { id: 'ravager' } },
  formLooks: LOOKS,
  cosmetics: { ...NOTHING, ...worn },
  ...more,
});

let mountShop;
let formShown;
let characterLook;
// The portrait's forest is an SVG drawing; the fake page has no SVG nodes,
// nor the history a tab keeps in the address.
const hadSvg = 'SVGElement' in globalThis;
const hadHistory = 'history' in globalThis;
before(async () => {
  await page.ready;
  if (!hadSvg) globalThis.SVGElement = class SVGElement {};
  if (!hadHistory) globalThis.history = { state: null, replaceState() {} };
  page.state.content = {
    ...page.state.content,
    cosmetics: { items: cosmetics.items, texts: cosmetics.texts },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] },
    evolutionArt: { forms: { berserker: 'barbarian', 'horde-slayer': 'berserker', ravager: 'horde-slayer' }, skills: {} },
    // (The whole of it: an epic skin among the outfits walks on its card.)
    animations: data('animations'),
  };
  ({ mountShop } = await import('../src/client/screens/shop.js'));
  ({ formShown } = await import('../src/client/art.js'));
  ({ characterLook } = await import('../src/client/cosmetics.js'));
});
after(() => {
  if (!hadSvg) delete globalThis.SVGElement;
  if (!hadHistory) delete globalThis.history;
});

// The shop on its Skórki tab for `character`, as the page has it, with the
// screen's redraw (`update`, as the page calls it after an answer).
let update;
async function skins(character, tab = 'skorki') {
  page.state.character = character;
  page.sent.length = 0;
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  ({ update } = mountShop(screen, { params: { tab } }));
  await settled();
  return screen;
}
const named = (screen, className) => screen.find((node) => node.classList.contains(className));
const looks = (screen) => screen.find((node) => node.getAttribute('data-form') !== null);
const outfits = (screen) => named(screen, 'shop-item').filter((card) => card.getAttribute('data-form') === null);
const tabNamed = (screen, name) => named(screen, 'segmented-option').find((button) => button.textContent === name);
// „Darmowe” and „Płatne”: each one's name, whether pressed, whether off and why.
const side = (screen, id) => screen.find((node) => node.getAttribute('data-side') === id)[0];
const sides = (screen) =>
  ['free', 'paid'].map((id) => {
    const button = side(screen, id);
    return { name: button.childNodes[0], pressed: button.getAttribute('aria-pressed'), off: button.getAttribute('disabled') !== null, why: named(button, 'lock-label')[0]?.textContent ?? null };
  });
const tap = async (button) => {
  button.click();
  await settled();
};
// A card's name, without the chip, its chip and its button's words.
const cardOf = (card) => ({
  id: card.getAttribute('data-form'),
  name: named(card, 'shop-item-name')[0].childNodes[0],
  worn: named(card, 'chip').length > 0,
  button: card.find((node) => node.tagName === 'BUTTON')[0]?.textContent ?? null,
});
const portraitOf = (card) => card.find((node) => node.tagName === 'IMG' && node.getAttribute('src')?.startsWith('/art/portraits/'))[0]?.getAttribute('src');

describe('the looks of evolution in the Skórki', () => {
  test('the tab opens with „Darmowe” and „Płatne” alone; a tap on one shows its list, a tap on the other switches it', async () => {
    const screen = await skins(heroine());
    assert.ok(tabNamed(screen, 'Skórki'));
    assert.deepEqual(sides(screen), [
      { name: 'Darmowe', pressed: 'false', off: false, why: null },
      { name: 'Płatne', pressed: 'false', off: false, why: null },
    ]);
    assert.ok(side(screen, 'free').parentNode.classList.contains('segmented'));
    assert.equal(named(screen, 'shop-item').length, 0);
    assert.equal(named(screen, 'shop-items').length, 0);
    // „Darmowe”: the class's look and each form's, the current one worn.
    await tap(side(screen, 'free'));
    assert.deepEqual(sides(screen).map((one) => one.pressed), ['true', 'false']);
    assert.deepEqual(looks(screen).map(cardOf), [
      { id: 'warrior', name: 'Wojownik', worn: false, button: 'Załóż' },
      { id: 'barbarian', name: 'Barbarzyńca', worn: false, button: 'Załóż' },
      { id: 'berserker', name: 'Berserkerka', worn: false, button: 'Załóż' },
      { id: 'horde-slayer', name: 'Pogromczyni Hord', worn: false, button: 'Załóż' },
      // The current form's, worn while no other look is: nothing to take off.
      { id: 'ravager', name: 'Burzycielka', worn: true, button: null },
    ]);
    assert.equal(outfits(screen).length, 0);
    // When each came, in words.
    assert.deepEqual(
      looks(screen).map((card) => card.find((node) => node.tagName === 'P')[0].textContent),
      ['Wygląd sprzed pierwszej ewolucji.', 'Ewolucja na 50. poziomie klasy.', 'Ewolucja na 100. poziomie klasy.', 'Ewolucja na 200. poziomie klasy.', 'Twoja obecna forma.'],
    );
    // Each on the character's portrait, in her skin tone, in that look.
    assert.deepEqual(looks(screen).map(portraitOf), [
      '/art/portraits/warrior-female-tan.png',
      '/art/portraits/barbarian-female-tan.png',
      '/art/portraits/berserker-female-tan.png',
      '/art/portraits/horde-slayer-female-tan.png',
      '/art/portraits/ravager-female-tan.png',
    ]);
    // "Załóż" wears an earlier form's look, free.
    looks(screen)[2].find((node) => node.tagName === 'BUTTON')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'form', id: 'berserker' } });
    // „Płatne”: the Wojownik's outfits in their place, the winter one only in December.
    await tap(side(screen, 'paid'));
    assert.deepEqual(sides(screen).map((one) => one.pressed), ['false', 'true']);
    assert.equal(looks(screen).length, 0);
    assert.ok(outfits(screen).some((card) => named(card, 'shop-item-name')[0].textContent === 'Pancerz Peruna'));
    assert.ok(outfits(screen).every((card) => outfitOf(card).classId === 'warrior'));
  });

  test('an earlier look worn: its card has "Zdejmij", back to the current form, whose card has "Załóż"; the list stays through a redraw, not a visit', async () => {
    const screen = await skins(heroine({ form: 'berserker' }));
    await tap(side(screen, 'free'));
    assert.deepEqual(
      looks(screen).map(cardOf).map(({ id, worn, button }) => [id, worn, button]),
      [
        ['warrior', false, 'Załóż'],
        ['barbarian', false, 'Załóż'],
        ['berserker', true, 'Zdejmij'],
        ['horde-slayer', false, 'Załóż'],
        ['ravager', false, 'Załóż'],
      ],
    );
    looks(screen)[2].find((node) => node.tagName === 'BUTTON')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1).body, { kind: 'form', id: null });
    // The answer redraws the screen: the list stays open.
    page.state.character = heroine();
    update();
    assert.equal(looks(screen).length, 5);
    assert.equal(cardOf(looks(screen)[4]).worn, true);
    // Another tab and back: the two buttons alone again.
    await tap(tabNamed(screen, 'Ramki'));
    await tap(tabNamed(screen, 'Skórki'));
    assert.deepEqual(sides(screen).map((one) => one.pressed), ['false', 'false']);
    assert.equal(named(screen, 'shop-item').length, 0);
    // A new visit too.
    assert.equal(named(await skins(heroine({ form: 'berserker' })), 'shop-item').length, 0);
    // Every other tab's preview shows her in the look worn.
    const frames = await skins(heroine({ form: 'berserker' }), 'ramki');
    assert.equal(named(frames, 'shop-sides').length, 0);
    assert.ok(named(frames, 'shop-item').length > 0);
    assert.ok(named(frames, 'shop-item').every((card) => portraitOf(card) === '/art/portraits/berserker-female-tan.png'));
  });

  test('an outfit worn: no look of evolution is, and the current form’s "Załóż" takes the outfit off', async () => {
    const screen = await skins(heroine({ outfit: 'perun' }));
    await tap(side(screen, 'free'));
    assert.ok(looks(screen).every((card) => !cardOf(card).worn));
    assert.equal(cardOf(looks(screen)[4]).button, 'Załóż');
    looks(screen)[4].find((node) => node.tagName === 'BUTTON')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1).body, { kind: 'form', id: 'ravager' });
    await tap(side(screen, 'paid'));
    const perun = outfits(screen).find((card) => named(card, 'shop-item-name')[0].textContent.startsWith('Pancerz Peruna'));
    assert.equal(perun.find((node) => node.tagName === 'BUTTON')[0].textContent, 'Zdejmij');
  });

  test('a side with nothing for the character stays off, with why; the tab is there after the first evolution without an outfit for the class, and not before it', async () => {
    // Before the first evolution: no free look yet, the outfits under „Płatne”.
    const before = await skins(heroine({ owned: [] }, { evolution: { current: null, choices: [] }, formLooks: [] }));
    assert.deepEqual(sides(before), [
      { name: 'Darmowe', pressed: 'false', off: true, why: 'po ewolucji' },
      { name: 'Płatne', pressed: 'false', off: false, why: null },
    ]);
    await tap(side(before, 'paid'));
    assert.ok(outfits(before).length > 0);
    const all = page.state.content.cosmetics.items;
    page.state.content.cosmetics.items = all.filter((item) => item.kind !== 'outfit');
    try {
      // A class without an outfit: the looks of evolution alone.
      const screen = await skins(heroine({ owned: [] }));
      assert.ok(tabNamed(screen, 'Skórki'));
      assert.deepEqual(sides(screen), [
        { name: 'Darmowe', pressed: 'false', off: false, why: null },
        { name: 'Płatne', pressed: 'false', off: true, why: 'brak dla tej klasy' },
      ]);
      await tap(side(screen, 'free'));
      assert.equal(looks(screen).length, 5);
      // Neither: no Skórki tab.
      const neither = await skins(heroine({ owned: [] }, { evolution: { current: null, choices: [] }, formLooks: [] }));
      assert.equal(tabNamed(neither, 'Skórki'), undefined);
      assert.equal(named(neither, 'shop-sides').length, 0);
    } finally {
      page.state.content.cosmetics.items = all;
    }
  });

  test('a look is drawn as the evolution worn: an earlier form, the class (none) or the current one', () => {
    assert.equal(formShown({ classId: 'warrior', evolution: 'ravager', form: 'berserker' }), 'berserker');
    assert.equal(formShown({ classId: 'warrior', evolution: 'ravager', form: 'warrior' }), null);
    assert.equal(formShown({ classId: 'warrior', evolution: 'ravager', form: null }), 'ravager');
    // An older record without `form`, and a character before the first evolution.
    assert.equal(formShown({ classId: 'warrior', evolution: 'ravager' }), 'ravager');
    assert.equal(formShown({ classId: 'warrior', evolution: null }), null);
    // The player's own character: its cosmetics' form over its current form.
    assert.equal(characterLook(heroine({ form: 'barbarian' })).evolution, 'barbarian');
    assert.equal(characterLook(heroine({ form: 'warrior' })).evolution, null);
    assert.equal(characterLook(heroine()).evolution, 'ravager');
    assert.deepEqual(characterLook(heroine({ outfit: 'perun' })), { classId: 'warrior', appearance: 'female', skin: 'tan', evolution: 'ravager', outfit: 'perun' });
  });
});

// The outfit a card offers, by its name (the data's).
const outfitOf = (card) => cosmetics.items.find((item) => item.kind === 'outfit' && named(card, 'shop-item-name')[0].textContent.startsWith(item.name));
