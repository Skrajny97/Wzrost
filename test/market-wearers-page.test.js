// The frame of who of the character's companions can wear an item, on the
// item's card at the Targowisko (the author, 1.12.2026: „Taka osobna ramka
// po kliknieciu danej ikonki przedmiotu "Może założyć: x i y"”), on just
// enough of a page (helpers/narrator-page.js): „Może założyć:” those who can
// now, „Jeszcze nie:” those who cannot yet with from when (the class level
// of the Tier, the level the lock asks for, or both), those of one "from
// when" together, and „Nie dla klasy:” those whose class never can, with
// their class; a line with nobody in it stays out, and there is no frame
// without companions, nor on the cards without `wearFrom` (the Rejestr's,
// the Salon Gier's). On the card it stands under the item's numbers, over
// the comparisons. The server's side: market-wearers.test.js.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
let itemEntry;
let wearersFrame;

// The companions as the Targowisko's `team` has them (teamView on the
// server): Radosław and Milena with shields, Bogdan an archer.
const line = (id, label, value) => ({ id, label, value, text: `+${value}` });
const shield = (name, armor) => ({ name, base: 'jousting-shield', slot: 'offhand', slotName: 'Druga ręka', level: 176, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', properties: [`Pancerz: +${armor}`], lines: [line('armor', 'Pancerz', armor)] });
const wear = (item) => [{ slot: 'offhand', slotName: 'Druga ręka', item }];
const TEAM = [
  { id: 'r', name: 'Radosław', className: 'Berserker', level: 168, wear: wear(shield('Tarcza husarska', 1175)) },
  { id: 'm', name: 'Milena', className: 'Wielki Inkwizytor', level: 168, wear: wear(shield('Tarcza herbowa', 1017)) },
  { id: 'b', name: 'Bogdan', className: 'Strzelec Wyborowy', level: 168, wear: [{ slot: 'offhand', slotName: 'Druga ręka', item: null }] },
];
// A legendary off-hand of Tier VI, as the offer's item view has it.
const OFFER = {
  name: 'Niedźwiedzia Tarcza turniejowa',
  base: 'jousting-shield',
  family: 'shield',
  slot: 'offhand',
  slotName: 'Druga ręka',
  level: 271,
  tier: 'Ranga VI',
  rarity: 'legendary',
  rarityName: 'legendarny',
  color: '#e8a33d',
  properties: ['Pancerz: +1870'],
  lines: [line('armor', 'Pancerz', 1870)],
  classIds: ['warrior', 'cleric'],
  classNames: ['Wojownik', 'Kleryk'],
  classLevel: 100,
  wearLevel: 229,
};

const frameLines = (frame) => (frame ? frame.find((node) => node.classList.contains('market-wearers-line')).map((node) => node.textContent) : null);

before(async () => {
  await page.ready;
  page.state.content = { ...page.state.content, rarities: [], slots: [] };
  page.state.character = { id: 7, name: 'Tarczowniczka', classId: 'warrior', level: 168, classLevel: 190, gear: ['sword', 'axe', 'shield', 'helmet', 'chainmail'], equipment: { offhand: null }, stats: [], bag: [] };
  ({ itemEntry, wearersFrame } = await import('../src/client/screens/market.js'));
});

describe("the frame of who of the companions can wear an item, on the Targowisko's card", () => {
  test('two who can now, and one whose class never can, with the class', () => {
    const frame = wearersFrame(TEAM, ['me', 'r', 'm'], [{ id: 'b', never: true }]);
    assert.ok(frame.classList.contains('market-wearers'));
    assert.deepEqual(frameLines(frame), ['Może założyć: Radosław i Milena', 'Nie dla klasy: Bogdan (Strzelec Wyborowy)']);
    // The start of each line apart, for its colour.
    assert.deepEqual(
      frame.find((node) => node.classList.contains('market-wearers-label')).map((node) => node.textContent),
      ['Może założyć:', 'Nie dla klasy:'],
    );
  });

  test('none can now: those who cannot yet with from when, together, and the one whose class never can', () => {
    // The player's case: the level lock of an item of level 271.
    const locked = wearersFrame(TEAM, [], [
      { id: 'r', classLevel: null, level: 229 },
      { id: 'm', classLevel: null, level: 229 },
      { id: 'b', never: true },
    ]);
    assert.deepEqual(frameLines(locked), ['Jeszcze nie: Radosław i Milena (od 229. poziomu postaci albo klasy)', 'Nie dla klasy: Bogdan (Strzelec Wyborowy)']);
    // The Tier's class level, and both at once.
    assert.deepEqual(frameLines(wearersFrame(TEAM.slice(0, 1), [], [{ id: 'r', classLevel: 200, level: null }])), ['Jeszcze nie: Radosław (od 200. poziomu klasy)']);
    assert.deepEqual(frameLines(wearersFrame(TEAM.slice(0, 1), [], [{ id: 'r', classLevel: 200, level: 229 }])), [
      'Jeszcze nie: Radosław (od 200. poziomu klasy i od 229. poziomu postaci albo klasy)',
    ]);
  });

  test('one who can now, one from a later form, and one never: all three lines; "from when" apart where it differs', () => {
    const frame = wearersFrame(TEAM, ['m'], [
      { id: 'r', classLevel: 100, level: null },
      { id: 'b', never: true },
    ]);
    assert.deepEqual(frameLines(frame), ['Może założyć: Milena', 'Jeszcze nie: Radosław (od 100. poziomu klasy)', 'Nie dla klasy: Bogdan (Strzelec Wyborowy)']);
    const apart = wearersFrame(TEAM, [], [
      { id: 'r', classLevel: 200, level: null },
      { id: 'm', classLevel: 100, level: null },
      { id: 'b', classLevel: 200, level: null },
    ]);
    assert.deepEqual(frameLines(apart), ['Jeszcze nie: Radosław i Bogdan (od 200. poziomu klasy), Milena (od 100. poziomu klasy)']);
    // Three names: "A, B i C".
    assert.deepEqual(frameLines(wearersFrame(TEAM, ['me', 'r', 'm', 'b'], [])), ['Może założyć: Radosław, Milena i Bogdan']);
  });

  test('no frame without companions, nor without from when (the Rejestr, the Salon Gier)', () => {
    assert.equal(wearersFrame([], ['me'], []), null);
    assert.equal(wearersFrame(TEAM, ['me', 'r'], null), null);
    assert.equal(wearersFrame(TEAM, null, undefined), null);
  });

  test("on the item's card the frame stands under its numbers and over the comparisons", () => {
    const [details] = itemEntry(OFFER, 'offer:1', new Set(), { wearers: ['me', 'r', 'm'], wearFrom: [{ id: 'b', never: true }], team: TEAM });
    const parts = details.children.map((node) => node.className || node.tagName.toLowerCase());
    // Then the character's own place, empty, and what Radosław and Milena wear.
    assert.deepEqual(parts, ['summary', 'item-properties', 'market-wearers', 'muted', 'compare', 'compare']);
    assert.deepEqual(frameLines(details.children[2]), ['Może założyć: Radosław i Milena', 'Nie dla klasy: Bogdan (Strzelec Wyborowy)']);
    // The Rejestr's goods, without who can wear them: no frame.
    const [logged] = itemEntry(OFFER, 'log:1', new Set(), { notes: false });
    assert.equal(logged.find((node) => node.classList.contains('market-wearers')).length, 0);
  });
});
