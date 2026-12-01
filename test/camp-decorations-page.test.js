// „Ozdoby Obozu” under the camp's board (the author, 1.12.2026: „osobny
// moduł rozwijany z opcją włączania konkretnych ozdób i wyłączania jak ktoś
// je zdobędzie”; src/client/camp-decorations.js), on just enough of a page
// (helpers/narrator-page.js): nothing until the character owns a
// decoration; then a card folded at first, each decoration with its
// picture, its name, the calendar's day it came from and a switch whose
// words agree with the name, a tap sending the change to the server. And
// the board's touches (camp-art.js, campTouches): the decorations kept on
// all year, the podłaźniczka on her string between two poles; the lights
// only in the winter look. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const winter = JSON.parse(readFileSync(new URL('../data/winter.json', import.meta.url), 'utf8'));
const decoration = (id, day, on) => ({ id, day, on, name: winter.decorations[id].name, art: winter.decorations[id].art, gender: winter.decorations[id].gender });

describe('„Ozdoby Obozu”', () => {
  let state;
  let campDecorationsPart;
  before(async () => {
    await page.ready;
    ({ state } = page);
    state.content = { ...state.content, winter: { texts: winter.texts, decorations: winter.decorations } };
    ({ campDecorationsPart } = await import('../src/client/camp-decorations.js'));
  });

  test('nothing until the character owns a decoration', () => {
    state.character = { id: 1, name: 'Próbna', campDecorations: [] };
    assert.equal(campDecorationsPart(), null);
  });

  test('a card folded at first: each decoration with its picture, name, day and switch; a tap asks the server', async () => {
    state.character = { id: 1, name: 'Próbna', campDecorations: [decoration('podlaznniczka', 12, true), decoration('snopek', 19, false)] };
    const part = campDecorationsPart();
    assert.ok(part.classList.contains('card') && part.classList.contains('camp-decor'));
    const [fold] = part.find((node) => node.tagName === 'DETAILS');
    assert.equal(fold.open, false);
    assert.equal(part.find((node) => node.classList.contains('card-title'))[0].textContent, 'Ozdoby Obozu');
    assert.equal(part.find((node) => node.classList.contains('fold-part-line'))[0].textContent, winter.texts.decorLine);
    const rows = part.find((node) => node.classList.contains('camp-decor-item'));
    const look = (row) => {
      const [art] = row.find((node) => node.tagName === 'IMG');
      const [name] = row.find((node) => node.classList.contains('camp-decor-name'));
      const [from] = row.find((node) => node.classList.contains('camp-decor-from'));
      const [toggle] = row.find((node) => node.getAttribute('role') === 'switch');
      return [art.getAttribute('src'), name.textContent, from.textContent, toggle.getAttribute('aria-checked'), toggle.textContent, row.classList.contains('camp-decor-item--off')];
    };
    // The day and its month on one line (a no-break space between them).
    const from = (day) => `Nagroda z kalendarza Szczodrych Godów, ${day}\u00a0grudnia.`;
    assert.deepEqual(rows.map(look), [
      ['/art/winter/podlaznniczka.png', 'Podłaźniczka', from(12), 'true', 'Włączona', false],
      ['/art/winter/snopek.png', 'Snopek', from(19), 'false', 'Wyłączony', true],
    ]);
    page.sent.length = 0;
    rows[0].find((node) => node.getAttribute('role') === 'switch')[0].click();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/camp/decorations', body: { id: 'podlaznniczka', on: false } }]);
    rows[1].find((node) => node.getAttribute('role') === 'switch')[0].click();
    await settled();
    assert.deepEqual(page.sent[1].body, { id: 'snopek', on: true });
  });
});

describe("the camp board's touches", () => {
  let campTouches;
  before(async () => {
    await page.ready;
    ({ campTouches } = await import('../src/client/camp-art.js'));
  });
  const count = (markup, pattern) => (markup.match(pattern) ?? []).length;

  test('the decorations kept on stand all year; the podłaźniczka on her string between two poles, without lights', () => {
    const both = campTouches(false, ['podlaznniczka', 'snopek']);
    assert.equal(count(both.things, /<image /g), 2);
    assert.equal(count(both.things, /stroke-linecap="round"/g), 2);
    assert.equal(both.lights, '');
    // The snopek alone needs no string.
    const snopek = campTouches(false, ['snopek']);
    assert.equal(count(snopek.things, /<image /g), 1);
    assert.equal(count(snopek.things, /<path /g), 0);
    assert.deepEqual(campTouches(false, []), { things: '', lights: '' });
  });

  test('the winter look hangs its lights on the string, with or without the decorations', () => {
    const bare = campTouches(false, [], true);
    assert.equal(count(bare.things, /<path /g), 3);
    assert.equal(count(bare.lights, /class="camp-light /g), 11);
    assert.equal(count(campTouches(false, ['podlaznniczka', 'snopek'], true).things, /<image /g), 2);
  });
});
