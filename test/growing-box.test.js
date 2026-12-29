// The box a message is written in, as high as its words (src/client/growing-box.js; a
// moderator, 29.12.2026: „Czy podczas pisania wiadomości okno mogło by się rozwijać?”),
// on just enough of a page (helpers/narrator-page.js); and the strip of a wanted poster's
// fallen target in the report (src/client/wanted.js; the same day).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let h;
let box;
let wanted;
before(async () => {
  await page.ready;
  ({ state } = page);
  ({ h } = await import('../src/client/dom.js'));
  box = await import('../src/client/growing-box.js');
  wanted = await import('../src/client/wanted.js');
});

describe('the box to write in', () => {
  // A line of the box is 22 px, with 26 round it; its words take one line for every
  // `wide` signs, twice as many once it has a row of its own.
  function form(wide = 20) {
    const field = h('textarea', {});
    const row = h('div', { class: 'chat-form-row' }, field);
    const tall = () => row.classList.contains('chat-form-row--tall');
    Object.defineProperty(field, 'scrollHeight', { get: () => 24 + 22 * Math.max(1, Math.ceil((field.value ?? '').length / (tall() ? 2 * wide : wide))) });
    Object.defineProperty(field, 'clientHeight', { get: () => 46 });
    return { field, row, tall };
  }

  test('one line stands among its buttons, more take a row of their own as high as they are, and one again goes back', () => {
    const { field, row, tall } = form();
    const write = (words) => {
      field.value = words;
      box.fitWords(field, row);
      return [tall(), field.style.height];
    };
    assert.deepEqual(write(''), [false, '']);
    assert.deepEqual(write('Cześć!'), [false, '']);
    assert.deepEqual(write('x'.repeat(21)), [true, '48px'], 'a row of its own holds them in one line');
    assert.deepEqual(write('x'.repeat(200)), [true, '136px']);
    assert.deepEqual(write('x'.repeat(20)), [false, '']);
  });

  test('Enter sends, and words pasted in several lines go on in one, the caret in its place', () => {
    const { field } = form();
    let sent = 0;
    box.enterSends(field, () => (sent += 1));
    let kept = false;
    field.dispatchEvent({ type: 'beforeinput', inputType: 'insertText', preventDefault: () => (kept = true) });
    assert.deepEqual([sent, kept], [0, false]);
    field.dispatchEvent({ type: 'beforeinput', inputType: 'insertLineBreak', preventDefault: () => (kept = true) });
    assert.deepEqual([sent, kept], [1, true]);
    let caret = null;
    Object.assign(field, { value: 'raz\ndwa\ntrzy', selectionStart: 7, setSelectionRange: (from, to) => (caret = [from, to]) });
    field.dispatchEvent({ type: 'input' });
    assert.equal(field.value, 'raz dwa trzy');
    assert.deepEqual(caret, [7, 7]);
  });
});

describe('the fallen target in the report', () => {
  const report = (more = {}) => ({ fights: [{ won: true, enemies: [{ monsterId: 'boar' }] }, { won: true, wanted: true, enemies: [{ monsterId: 'wolf' }], ...more }] });
  const poster = { kind: 'monster', monsterId: 'wolf', name: 'Wilk Samotnik', label: 'Poszukiwany', areaId: 'windfalls-edge', beaten: true, note: 'Pokonany! Nagroda czeka u sołtysa.' };

  test('while its bounty waits, on the way to it; not once it is claimed, nor of another poster or a fight lost', () => {
    const strip = (character, of = report()) => {
      const { character: kept } = state;
      state.character = character;
      try {
        return wanted.fallenStrip(of);
      } finally {
        state.character = kept;
      }
    };
    const shown = strip({ wanted: poster });
    assert.equal(shown.attributes.href ?? shown.href, '#/osada/board/wanted');
    for (const words of [poster.label, poster.name, poster.note]) assert.ok(shown.textContent.includes(words), words);
    assert.equal(strip({ wanted: null }), null);
    assert.equal(strip({ wanted: { ...poster, beaten: false } }), null);
    assert.equal(strip({ wanted: { ...poster, monsterId: 'boar' } }), null);
    assert.equal(strip({ wanted: poster }, report({ won: false })), null);
    assert.equal(strip({ wanted: poster }, { fights: undefined }), null);
  });
});
