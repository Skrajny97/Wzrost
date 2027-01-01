// "Przewiń" with its slider (src/client/time.js; the author, 15.12.2026:
// „daj opcję używania ich częściowo, zamiast przewijania całej aktywności,
// będzie to wymagać zmiany kafelka Przewiń na suwak Przewiń”), on just
// enough of a page (helpers/narrator-page.js): it starts at all the minutes
// the points skip, the slider picks fewer, a smaller pick stays as the wait
// runs down until the wait gets shorter than it, and the request asks for
// the minutes picked (or for all, with no minutes).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const MINUTE = 60000;

describe('"Przewiń" with its slider', () => {
  let time;
  let state;
  before(async () => {
    await page.ready;
    ({ state } = page);
    time = await import('../src/client/time.js');
    // The sheet the question opens in (ui.js: confirmAction).
    const sheet = new globalThis.Node('dialog');
    sheet.dataset = {};
    page.places.set('#sheet', [sheet]);
    globalThis.HTMLElement ??= globalThis.Node;
  });

  // A control for a wait of `minutes` with `points` Punkty Czasu; `left`
  // can be changed to let the wait run down.
  function control(minutes, points) {
    state.character = { ...state.character, timePoints: points, timePointsGain: { since: Date.now(), minutes: 30 } };
    const wait = { left: minutes * MINUTE - 1000 };
    const made = time.skipControl('activity', () => wait.left, 'Eksploracja');
    const find = (match) => made.element.find(match)[0];
    const parts = {
      slider: find((node) => node.tagName === 'INPUT'),
      row: find((node) => node.classList.contains('duration-row')),
      button: find((node) => node.classList.contains('button--time')),
      less: find((node) => node.getAttribute('aria-label') === 'Mniej'),
      more: find((node) => node.getAttribute('aria-label') === 'Więcej'),
    };
    const label = () => parts.button.find((node) => node.tagName === 'SPAN')[0].textContent;
    const cost = () => parts.button.find((node) => node.classList.contains('time-cost'))[0].textContent;
    const slide = (value) => {
      parts.slider.value = String(value);
      parts.slider.dispatchEvent({ type: 'input', currentTarget: parts.slider, target: parts.slider });
    };
    return { ...made, ...parts, wait, label, cost, slide };
  }

  test('it starts at all the minutes and picks fewer on the slider', () => {
    const skip = control(30, 100);
    assert.equal(skip.element.hidden, false);
    assert.equal(skip.row.hidden, false);
    assert.deepEqual([skip.slider.max, skip.slider.value], ['30', '30']);
    assert.deepEqual([skip.label(), skip.cost()], ['Przewiń', '30']);
    assert.equal(skip.button.getAttribute('data-guide'), 'skip-activity');
    skip.slide(12);
    assert.deepEqual([skip.label(), skip.cost(), skip.slider.value], ['Przewiń o 12 min', '12', '12']);
    skip.less.click();
    assert.deepEqual([skip.cost(), skip.slider.value], ['11', '11']);
    skip.more.click();
    skip.more.click();
    assert.equal(skip.cost(), '13');
    // A smaller pick stays as the wait runs down...
    skip.wait.left = 20 * MINUTE - 1000;
    skip.update();
    assert.deepEqual([skip.slider.max, skip.slider.value, skip.cost()], ['20', '13', '13']);
    // ...until the wait gets shorter than it: then all that is left.
    skip.wait.left = 10 * MINUTE - 1000;
    skip.update();
    assert.deepEqual([skip.slider.max, skip.slider.value, skip.label(), skip.cost()], ['10', '10', 'Przewiń', '10']);
    // Back at the end, the pick is "all" again and follows the wait.
    skip.slide(10);
    skip.wait.left = 8 * MINUTE - 1000;
    skip.update();
    assert.deepEqual([skip.slider.value, skip.label()], ['8', 'Przewiń']);
  });

  test('fewer points than minutes end the slider at the points', () => {
    const skip = control(30, 10);
    assert.deepEqual([skip.slider.max, skip.slider.value, skip.label(), skip.cost()], ['10', '10', 'Przewiń o 10 min', '10']);
  });

  test('one minute to skip needs no slider, and none hides it all', () => {
    assert.equal(control(1, 100).row.hidden, true);
    assert.equal(control(1, 100).element.hidden, false);
    assert.equal(control(30, 0).element.hidden, true);
  });

  // A player, 27.12.2026: „jeśli zmniejszę liczbę minut do przeskoku, to suwak
  // po kilku sekundach przesuwa się z powrotem na maksimum”.
  test('a smaller pick stays when the screen is drawn anew, and is not another wait\'s', () => {
    control(60, 100).slide(20);
    assert.deepEqual([control(60, 100).cost(), control(60, 100).label()], ['20', 'Przewiń o 20 min']);
    // The HP at rest is whole, so the same wait ends a little apart each time.
    assert.equal(control(60 - 1 / 3, 100).cost(), '20');
    assert.equal(control(59, 100).cost(), '59');
    control(60, 100).slide(60);
    assert.equal(control(60, 100).cost(), '60');
  });

  test('the request asks for the minutes picked, or for all with none', async () => {
    const answer = async () => {
      await settled();
      const sheet = page.places.get('#sheet')[0];
      sheet.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Przewiń')[0].click();
      await settled();
    };
    let skip = control(30, 100);
    skip.slide(7);
    page.sent.length = 0;
    skip.button.click();
    await answer();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/time/skip', body: { target: 'activity', minutes: 7 } });
    skip = control(30, 100);
    page.sent.length = 0;
    skip.button.click();
    await answer();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/time/skip', body: { target: 'activity' } });
  });

  // A player through the author, 1.01.2027: „jak się kliknie anuluj i chce się ponownie przewinąć
  // ekspedycję to przycisk przewinięcia jest już wyszarzony”. The question takes the place of the
  // window the button stands in, so it is out of the page as the answer comes.
  test('„Anuluj” leaves the button ready for another try, also in a window', async () => {
    const { drawer } = await import('../src/client/explore-compact.js');
    const sheet = page.places.get('#sheet')[0];
    const press = (text) => sheet.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0].click();
    const skip = control(30, 100);
    const box = drawer('Przewiń', [skip.element]);
    page.sent.length = 0;
    for (let turn = 0; turn < 2; turn += 1) {
      box.open();
      skip.button.click();
      await settled();
      assert.equal(skip.button.isConnected, false);
      press('Anuluj');
      await settled();
      assert.equal(skip.button.disabled, false);
    }
    assert.equal(page.sent.length, 0);
    skip.button.click();
    await settled();
    press('Przewiń');
    await settled();
    assert.equal(page.sent.at(-1).path, '/api/time/skip');
  });
});
