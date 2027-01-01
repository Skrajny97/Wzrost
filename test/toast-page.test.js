// The message at the top of the screen (toast in src/client/ui.js) closes by a tap on it (a player,
// 1.01.2027: „Chociaż żeby był x, żeby można było to od razu zamknąć, bo cały czas zasłania
// wszystkie cztery górne paski”), on just enough of a page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();

describe('the message at the top of the screen', () => {
  let ui;
  let element;
  let taps;
  const tap = (clientX, clientY) => {
    const event = { clientX, clientY, stopped: false, prevented: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; } };
    taps.forEach((listener) => listener(event));
    return [event.stopped, event.prevented];
  };
  before(async () => {
    await page.ready;
    element = globalThis.document.createElement('div');
    element.hidden = true;
    element.getBoundingClientRect = () => ({ left: 16, right: 368, top: 60, bottom: 104 });
    page.toastBox = element;
    ui = await import('../src/client/ui.js');
    taps = [];
    globalThis.window ??= globalThis;
    const { addEventListener } = globalThis.window;
    globalThis.window.addEventListener = (type, listener, capture) => type === 'click' && capture === true && taps.push(listener);
    ui.initToast();
    globalThis.window.addEventListener = addEventListener;
  });

  test('a tap on it closes it and reaches nothing under it; one beside it goes its way', () => {
    ui.toast('Przewinięto 30 min.');
    assert.deepEqual([element.hidden, element.textContent], [false, 'Przewinięto 30 min.']);
    assert.deepEqual([tap(200, 300), element.hidden], [[false, false], false]);
    assert.deepEqual([tap(355, 80), element.hidden], [[true, true], true]);
    // Gone, its place takes no taps.
    assert.deepEqual(tap(355, 80), [false, false]);
    ui.toast('Druga.');
    assert.equal(element.hidden, false);
    tap(20, 62);
    assert.equal(element.hidden, true);
  });
});
