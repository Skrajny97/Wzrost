// The page keeps its place while a screen is drawn anew (inPlace) and while
// a countdown goes on (setTimer), src/client/dom.js. What Safari does with a
// page's place is looked at in WebKit itself, by tools/iphone-check.mjs.

import assert from 'node:assert/strict';
import { test } from 'node:test';

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.childNodes = [];
    this.className = '';
  }
  get firstElementChild() {
    return this.childNodes.find((child) => child instanceof Element) ?? null;
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get textContent() {
    return this.childNodes.map((child) => child.textContent).join('');
  }
  set textContent(text) {
    this.replaceChildren(String(text));
  }
  append(...children) {
    this.childNodes.push(...children.map((child) => (child instanceof Element ? child : { nodeValue: child, get textContent() { return this.nodeValue; } })));
  }
  replaceChildren(...children) {
    this.childNodes = [];
    this.append(...children);
  }
  querySelectorAll(selector) {
    const deeper = this.childNodes.filter((child) => child instanceof Element);
    return deeper.flatMap((child) => [...(`.${child.className}` === selector ? [child] : []), ...child.querySelectorAll(selector)]);
  }
}
globalThis.Node = Element;
globalThis.document = { createElement: (tag) => new Element(tag) };
const { inPlace, setTimer } = await import('../src/client/dom.js');

test('a screen drawn anew is held as high as it was until the new content is laid out', () => {
  const steps = [];
  const box = {
    style: { set minHeight(value) { steps.push(`min-height ${value || 'off'}`); } },
    get offsetHeight() { steps.push('laid out'); return 860; },
  };
  inPlace(box, () => steps.push('drawn'));
  assert.deepEqual(steps, ['laid out', 'min-height 860px', 'drawn', 'laid out', 'min-height off']);
  steps.length = 0;
  assert.throws(() => inPlace(box, () => { throw new Error('a screen that fails'); }), /a screen that fails/);
  assert.equal(steps.at(-1), 'min-height off', 'let go also after a failure');
});

test('a countdown changes only the digits that are others now', () => {
  const line = new Element('p');
  setTimer(line, 'Koniec za 1:20:10');
  const boxes = line.querySelectorAll('.timer-digit');
  assert.equal(boxes.length, 5);
  setTimer(line, 'Koniec za 1:20:09');
  assert.equal(line.textContent, 'Koniec za 1:20:09');
  assert.deepEqual(line.querySelectorAll('.timer-digit'), boxes, 'the same boxes');
  assert.equal(line.querySelectorAll('.timer-run').length, 1);
  setTimer(line, 'Koniec za 59:59');
  assert.equal(line.textContent, 'Koniec za 59:59', 'fewer digits: the line written anew');
  assert.equal(line.querySelectorAll('.timer-digit').length, 4);
  setTimer(line, 'Gotowe za 58:07');
  assert.equal(line.textContent, 'Gotowe za 58:07', 'other words too');
});
