// The looks of evolution in the Sklep Systemu's Skórki on the page
// (screens/shop.js; the author, 2.12.2026: „chodzi także o te które
// uzyskujemy w trakcie ewolucji”). The part opens with two pictures alone,
// „Darmowe” and „Płatne”, and the tiles show only after a tap on one (the
// author, 1412: „po kliknięciu jednego z przycisków dopiero rozwijać się
// lista powinna”), never remembered: under „Darmowe” the class's
// look and each form's, the character in it on its portrait, the current
// one worn while no other look is, with "Załóż" and "Zdejmij" on their cards
// as the outfits have; under „Płatne” the outfits. A side with nothing for the character
// stays off, with why. The part is there for a character after its first
// evolution even without an outfit for its class. A look is drawn as the
// evolution worn (art.js formShown). On just enough of a page
// (helpers/narrator-page.js); the server's side: evolution-looks.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { NO_SPACE, buttonNamed, buttonsOf, cardOf, named, partNamed, shopWindow, textOf, tileName, tileNamed, tilesOf, tileWords } from './helpers/shop-page.js';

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
  ...NO_SPACE,
  features: [],
  evolution: { current: { id: 'ravager' } },
  formLooks: LOOKS,
  cosmetics: { ...NOTHING, ...worn },
  ...more,
});

let mountShop;
let dialog;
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
    cosmetics: { items: cosmetics.items, space: cosmetics.space, texts: cosmetics.texts },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] },
    evolutionArt: { forms: { berserker: 'barbarian', 'horde-slayer': 'berserker', ravager: 'horde-slayer' }, skills: {} },
    // (The whole of it: an epic skin among the outfits walks on its card.)
    animations: data('animations'),
  };
  dialog = shopWindow(page);
  globalThis.HTMLElement ??= globalThis.Node;
  ({ mountShop } = await import('../src/client/screens/shop.js'));
  ({ formShown } = await import('../src/client/art.js'));
  ({ characterLook } = await import('../src/client/cosmetics.js'));
});
after(() => {
  if (!hadSvg) delete globalThis.SVGElement;
  if (!hadHistory) delete globalThis.history;
});

// The shop on its Skórki for `character`, as the page has it, with the
// screen's redraw (`update`, as the page calls it after an answer).
let update;
async function skins(character, tab = 'skorki') {
  page.state.character = character;
  page.sent.length = 0;
  dialog.close();
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen, dialog);
  ({ update } = mountShop(screen, { params: { tab } }));
  await settled();
  return screen;
}
// „Darmowe” and „Płatne”: each one's name, whether open, whether off and why.
const side = (screen, id) => screen.find((node) => node.getAttribute('data-part') === id)[0];
const sides = (screen) =>
  ['free', 'paid'].map((id) => {
    const picture = side(screen, id);
    return {
      name: textOf(named(picture, 'part-row-name')[0]),
      open: picture.getAttribute('aria-selected'),
      off: picture.getAttribute('disabled') !== null,
      why: named(picture, 'lock-label')[0]?.textContent ?? null,
    };
  });
const tap = async (button) => {
  button.click();
  await settled();
};
// A good's card, opened in the window: its name, without the chip, whether it is worn and
// its button's words.
const cardWords = (tile) => {
  const card = cardOf(dialog, tile);
  return { id: card.getAttribute('data-form'), name: named(card, 'shop-item-name')[0].childNodes[0], worn: named(card, 'chip').length > 0, button: buttonsOf(card)[0]?.textContent ?? null };
};
const portraitOf = (card) => card.find((node) => node.tagName === 'IMG' && node.getAttribute('src')?.startsWith('/art/portraits/'))[0]?.getAttribute('src');

describe('the looks of evolution in the Skórki', () => {
  test('the part opens with „Darmowe” and „Płatne” alone; a tap on one shows its tiles, a tap on the other the other’s', async () => {
    const screen = await skins(heroine());
    assert.ok(partNamed(screen, 'Skórki'));
    assert.deepEqual(sides(screen), [
      { name: 'Darmowe', open: 'false', off: false, why: null },
      { name: 'Płatne', open: 'false', off: false, why: null },
    ]);
    assert.equal(tilesOf(screen).length + named(screen, 'shop-goods').length, 0);
    // „Darmowe”: the class's look and each form's, the current one worn.
    await tap(side(screen, 'free'));
    assert.deepEqual(sides(screen).map((one) => one.open), ['true', 'false']);
    assert.deepEqual(tilesOf(screen).map(tileWords), [
      ['Wojownik', null, 'Masz'],
      ['Barbarzyńca', null, 'Masz'],
      ['Berserkerka', null, 'Masz'],
      ['Pogromczyni Hord', null, 'Masz'],
      ['Burzycielka', null, 'W użyciu'],
    ]);
    assert.deepEqual(tilesOf(screen).map(cardWords), [
      { id: 'warrior', name: 'Wojownik', worn: false, button: 'Załóż' },
      { id: 'barbarian', name: 'Barbarzyńca', worn: false, button: 'Załóż' },
      { id: 'berserker', name: 'Berserkerka', worn: false, button: 'Załóż' },
      { id: 'horde-slayer', name: 'Pogromczyni Hord', worn: false, button: 'Załóż' },
      // The current form's, worn while no other look is: nothing to take off.
      { id: 'ravager', name: 'Burzycielka', worn: true, button: null },
    ]);
    // When each came, in words.
    assert.deepEqual(
      tilesOf(screen).map((tile) => cardOf(dialog, tile).find((node) => node.tagName === 'P')[0].textContent),
      ['Wygląd sprzed pierwszej ewolucji.', 'Ewolucja na 50. poziomie klasy.', 'Ewolucja na 100. poziomie klasy.', 'Ewolucja na 200. poziomie klasy.', 'Twoja obecna forma.'],
    );
    // Each on the character's portrait, in her skin tone, in that look, on the tile and on
    // the card.
    const drawn = ['warrior', 'barbarian', 'berserker', 'horde-slayer', 'ravager'].map((form) => `/art/portraits/${form}-female-tan.png`);
    assert.deepEqual(tilesOf(screen).map(portraitOf), drawn);
    assert.deepEqual(tilesOf(screen).map((tile) => portraitOf(cardOf(dialog, tile))), drawn);
    // "Załóż" wears an earlier form's look, free.
    await tap(buttonNamed(cardOf(dialog, tilesOf(screen)[2]), 'Załóż'));
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'form', id: 'berserker' } });
    // „Płatne”: the Wojownik's outfits in their place, the winter one only in December.
    await tap(side(screen, 'paid'));
    assert.deepEqual(sides(screen).map((one) => one.open), ['false', 'true']);
    assert.ok(tileNamed(screen, 'Pancerz Peruna'));
    assert.ok(tilesOf(screen).every((tile) => cardWords(tile).id === null && outfitOf(tile).classId === 'warrior'));
  });

  test('an earlier look worn: its card has "Zdejmij", back to the current form, whose card has "Załóż"; the tiles stay through a redraw, not a visit', async () => {
    const screen = await skins(heroine({ form: 'berserker' }));
    await tap(side(screen, 'free'));
    assert.deepEqual(
      tilesOf(screen).map(cardWords).map(({ id, worn, button }) => [id, worn, button]),
      [
        ['warrior', false, 'Załóż'],
        ['barbarian', false, 'Załóż'],
        ['berserker', true, 'Zdejmij'],
        ['horde-slayer', false, 'Załóż'],
        ['ravager', false, 'Załóż'],
      ],
    );
    await tap(buttonNamed(cardOf(dialog, tilesOf(screen)[2]), 'Zdejmij'));
    assert.deepEqual(page.sent.at(-1).body, { kind: 'form', id: null });
    // The answer redraws the screen: the tiles stay, and the card in the window has "Załóż"
    // in the place of "Zdejmij".
    page.state.character = heroine();
    update();
    assert.deepEqual(tilesOf(screen).map((tile) => tileWords(tile)[2]), ['Masz', 'Masz', 'Masz', 'Masz', 'W użyciu']);
    assert.equal(dialog.open, true);
    assert.deepEqual([textOf(named(dialog, 'shop-item-name')[0]), buttonsOf(named(dialog, 'shop-item')[0]).map(textOf)], ['Berserkerka', ['Załóż']]);
    // Another part and back: the two pictures alone again.
    await tap(partNamed(screen, 'Ramki'));
    await tap(partNamed(screen, 'Skórki'));
    assert.deepEqual(sides(screen).map((one) => one.open), ['false', 'false']);
    assert.equal(tilesOf(screen).length, 0);
    // A new visit too.
    assert.equal(tilesOf(await skins(heroine({ form: 'berserker' }))).length, 0);
    // Every other part's tiles show her in the look worn.
    const frames = await skins(heroine({ form: 'berserker' }), 'ramki');
    assert.equal(side(frames, 'free'), undefined);
    assert.ok(tilesOf(frames).length > 0);
    assert.ok(tilesOf(frames).every((tile) => portraitOf(tile) === '/art/portraits/berserker-female-tan.png'));
  });

  test('an outfit worn: no look of evolution is, and the current form’s "Załóż" takes the outfit off', async () => {
    const screen = await skins(heroine({ outfit: 'perun' }));
    await tap(side(screen, 'free'));
    assert.ok(tilesOf(screen).every((tile) => tileWords(tile)[2] === 'Masz' && !cardWords(tile).worn));
    await tap(buttonNamed(cardOf(dialog, tilesOf(screen)[4]), 'Załóż'));
    assert.deepEqual(page.sent.at(-1).body, { kind: 'form', id: 'ravager' });
    await tap(side(screen, 'paid'));
    assert.equal(tileWords(tileNamed(screen, 'Pancerz Peruna'))[2], 'W użyciu');
    assert.equal(cardWords(tileNamed(screen, 'Pancerz Peruna')).button, 'Zdejmij');
  });

  test('a side with nothing for the character stays off, with why; the part is there after the first evolution without an outfit for the class, and not before it', async () => {
    // Before the first evolution: no free look yet, the outfits under „Płatne”.
    const before = await skins(heroine({ owned: [] }, { evolution: { current: null, choices: [] }, formLooks: [] }));
    assert.deepEqual(sides(before), [
      { name: 'Darmowe', open: 'false', off: true, why: 'po ewolucji' },
      { name: 'Płatne', open: 'false', off: false, why: null },
    ]);
    await tap(side(before, 'paid'));
    assert.ok(tilesOf(before).length > 0);
    const all = page.state.content.cosmetics.items;
    page.state.content.cosmetics.items = all.filter((item) => item.kind !== 'outfit');
    try {
      // A class without an outfit: the looks of evolution alone.
      const screen = await skins(heroine({ owned: [] }));
      assert.ok(partNamed(screen, 'Skórki'));
      assert.deepEqual(sides(screen), [
        { name: 'Darmowe', open: 'false', off: false, why: null },
        { name: 'Płatne', open: 'false', off: true, why: 'brak dla tej klasy' },
      ]);
      await tap(side(screen, 'free'));
      assert.equal(tilesOf(screen).length, 5);
      // Neither: no Skórki.
      const neither = await skins(heroine({ owned: [] }, { evolution: { current: null, choices: [] }, formLooks: [] }));
      assert.equal(partNamed(neither, 'Skórki'), undefined);
      assert.equal(side(neither, 'free'), undefined);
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

// The outfit a tile offers, by its name (the data's).
const outfitOf = (tile) => cosmetics.items.find((item) => item.kind === 'outfit' && tileName(tile) === item.name);
