// A picture over the whole screen (src/client/picture-view.js; the author, 1.01.2027: „Zrób tak by
// gracz na telefonie mógł klikać i powiększać screeny w Autorskim Wglądzie”): how large it opens,
// where a tap and two fingers take it, and the way through several and out, on just enough of a
// page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();

describe('a picture over the whole screen', () => {
  let view;
  before(async () => {
    await page.ready;
    Object.defineProperties(globalThis.Node.prototype, { clientWidth: { get: () => 400, configurable: true }, clientHeight: { get: () => 800, configurable: true } });
    Object.assign(globalThis.Node.prototype, { setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }) });
    globalThis.window ??= globalThis;
    globalThis.window.addEventListener ??= () => {};
    globalThis.window.removeEventListener ??= () => {};
    view = await import('../src/client/picture-view.js');
  });

  test('all of it at first: a screenshot no larger than it is, a drawing by whole pixels of the screen', () => {
    const room = { width: 400, height: 800 };
    assert.equal(view.fitted({ width: 1080, height: 1732 }, room), 400 / 1080);
    assert.equal(view.fitted({ width: 300, height: 300 }, room), 1);
    assert.deepEqual([view.fitted({ width: 96, height: 128, drawn: true }, room), view.fitted({ width: 96, height: 128, drawn: true }, room, 2)], [4, 4]);
    assert.equal(view.fitted({ width: 90, height: 120, drawn: true }, room, 2), 4);
  });

  test('larger about the finger, and never away from the screen', () => {
    const at = view.closer({ scale: 1, x: 0, y: 0 }, 2.5, { x: 100, y: -200 });
    assert.deepEqual(at, { scale: 2.5, x: -150, y: 300 });
    const shown = { width: 400, height: 640 };
    assert.deepEqual(view.kept({ scale: 2.5, x: -900, y: 300 }, shown, { width: 400, height: 800 }), { scale: 2.5, x: -300, y: 300 });
    // Where it fits it stays in the middle.
    assert.deepEqual(view.kept({ scale: 1, x: 50, y: 50 }, shown, { width: 400, height: 800 }), { scale: 1, x: 0, y: 0 });
  });

  test('a tap enlarges and brings back, a swipe turns to the next, a tap beside it closes', () => {
    const pictures = ['one', 'two'].map((src) => ({ src, width: 1080, height: 1728, drawn: false }));
    const dialog = view.viewPictures(pictures, 0);
    const [image] = dialog.find((node) => node.tagName === 'IMG');
    const [stage] = dialog.find((node) => node.classList.contains('picture-view-stage'));
    const [count] = dialog.find((node) => node.classList.contains('picture-view-count'));
    const hidden = () => dialog.find((node) => node.classList.contains('picture-view-turn')).map((node) => Boolean(node.hidden));
    const finger = (type, x, y, id = 1, target = image) => stage.dispatchEvent({ type, pointerId: id, button: 0, clientX: x, clientY: y, target });
    const tap = (x, y, target) => ['pointerdown', 'pointerup'].forEach((type) => finger(type, x, y, 1, target));
    const drag = (from, to) => {
      finger('pointerdown', ...from);
      finger('pointermove', ...to);
      finger('pointerup', ...to);
    };
    assert.deepEqual([dialog.open, image.src, count.textContent, hidden()], [true, 'one', '1 z 2', [true, false]]);
    assert.equal(image.style.transform, 'translate(0px, 0px) scale(1)');
    tap(300, 400);
    assert.equal(image.style.transform, 'translate(-150px, 0px) scale(2.5)');
    drag([300, 400], [350, 440]);
    assert.equal(image.style.transform, 'translate(-100px, 40px) scale(2.5)');
    tap(300, 400);
    assert.equal(image.style.transform, 'translate(0px, 0px) scale(1)');
    // Two fingers: twice as far apart, twice as large; the one left moves it on, no swipe.
    finger('pointerdown', 150, 400, 1);
    finger('pointerdown', 250, 400, 2);
    finger('pointermove', 350, 400, 2);
    assert.match(image.style.transform, /scale\(2\)$/);
    finger('pointerup', 350, 400, 2);
    finger('pointerup', 20, 400, 1);
    assert.equal(image.src, 'one');
    tap(200, 400);
    drag([300, 400], [200, 405]);
    assert.deepEqual([image.src, count.textContent, hidden()], ['two', '2 z 2', [false, true]]);
    // Nothing further that way, and too short a way.
    drag([300, 400], [200, 405]);
    drag([200, 400], [230, 400]);
    assert.equal(image.src, 'two');
    drag([200, 400], [300, 400]);
    assert.equal(image.src, 'one');
    tap(10, 10, stage);
    assert.equal(dialog.open, false);
  });
});
