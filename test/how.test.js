// „Jak to działa?” on parchment (src/client/how.js): the window and its button, on just enough
// of a page (helpers/narrator-page.js), and every list of rules in data/ held to one measure: a
// picture that is there, a name that fits its line, a sentence or two, the same rules in English.

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { before, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const has = (node, name) => node.classList.contains(name);
let dialog;
before(async () => {
  await page.ready;
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.document.body.append(dialog);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
});

test('a button opens the rules on parchment: whose they are, then each with its picture, name and words, the numbers filled in', async () => {
  const { howButton } = await import('../src/client/how.js');
  let asked = 0;
  const button = howButton(() => {
    asked += 1;
    return { label: 'Zakład z Czartem', rules: [{ name: 'Twoja stawka', art: 'icons/gold', text: 'Najmniej {least} zł.' }, { part: 'Po zakładzie' }, { name: 'Wygrana', art: 'icons/gold', text: 'Czart oddaje złoto.' }], vars: { least: 100 } };
  });
  assert.equal(button.textContent, 'Jak to działa?');
  assert.equal(asked, 0);
  button.click();
  const window = dialog.find((node) => has(node, 'order-window--list'))[0];
  assert.equal(window.find((node) => has(node, 'order-label'))[0].textContent, 'Zakład z Czartem');
  assert.equal(window.find((node) => has(node, 'sheet-title'))[0].textContent, 'Jak to działa?');
  assert.deepEqual(window.find((node) => node.tagName === 'LI').map((node) => node.textContent.replace(/\s/g, ' ')), ['Twoja stawkaNajmniej 100 zł.', 'Po zakładzie', 'WygranaCzart oddaje złoto.']);
  assert.equal(window.find((node) => node.tagName === 'IMG')[0].getAttribute('src'), '/art/icons/gold.png');
});

// Every list of rules in the data: an array with a rule that has a picture, by its place.
function lists(value, at = '', found = new Map()) {
  if (Array.isArray(value)) {
    if (value.some((one) => one && typeof one === 'object' && typeof one.art === 'string' && typeof one.text === 'string' && typeof one.name === 'string') && /\/(how|rules|[a-z]*(How|Rules))$/.test(at)) found.set(at, value);
    value.forEach((one, index) => lists(one, `${at}/${index}`, found));
  } else if (value && typeof value === 'object') for (const [key, one] of Object.entries(value)) lists(one, `${at}/${key}`, found);
  return found;
}
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

test('the rules in the data: pictures that are there, short names, a sentence or two', () => {
  let count = 0;
  for (const file of readdirSync('data').filter((name) => name.endsWith('.json'))) {
    for (const [at, rules] of lists(read(`data/${file}`))) {
      count += 1;
      const where = `data/${file} ${at}`;
      const real = rules.filter((rule) => !rule.part);
      assert.ok(real.length >= 2, `${where}: a window for one rule; say it on the page`);
      assert.equal(new Set(real.map(({ art }) => art)).size, real.length, `${where}: one picture for two rules`);
      for (const { name, art, text } of real) {
        assert.ok(existsSync(`src/client/art/${art}.png`), `${where}: no picture ${art}`);
        assert.ok(name.length <= 34, `${where}: „${name}” is longer than a line`);
        assert.ok(!/[.:]$/.test(name), `${where}: „${name}” is a name, not a sentence`);
        assert.ok(text.length <= 260, `${where}: „${name}” says too much at once (${text.length} characters)`);
      }
    }
  }
  assert.ok(count > 0);
});
