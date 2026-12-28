// The row of a screen's parts as small pictures (src/client/part-row.js; DECISIONS.md,
// „Rzemiosło i Jubilerstwo w kafelkach”), on just enough of a page
// (helpers/narrator-page.js): the parts as tabs with the open one marked, what waits in
// one, where a tap and a keyboard's arrows lead.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const PARTS = [
  { id: 'craft', name: 'Biżuteria', art: 'professions-jewelcrafting', guide: 'jewel-tab-craft' },
  { id: 'set', name: 'Oprawianie', art: 'board-orders', dot: 'coś czeka' },
  { id: 'storage', name: 'Przechowalnia', art: 'market-mine', count: 1240, said: 'Przechowalnia, przedmiotów: 1240' },
  { id: 'none', name: 'Bez obrazka', art: 'no-such-scene', count: 0 },
];

describe('the row of a screen’s parts', () => {
  let partRow;
  let picked;
  before(async () => {
    await page.ready;
    ({ partRow } = await import('../src/client/part-row.js'));
  });
  beforeEach(() => {
    picked = [];
  });
  const row = (open = 'craft', parts = PARTS) => partRow(parts, { open, label: 'Szlifiernia', onPick: (id) => picked.push(id) });
  const tiles = (node) => node.find((one) => one.getAttribute('role') === 'tab');
  const press = (node, key) => {
    let stopped = false;
    for (const listener of node.listeners.keydown) listener({ key, preventDefault: () => (stopped = true) });
    return stopped;
  };

  test('a list of tabs with a name, each part a tab with its name under its picture, the open one marked', () => {
    const node = row('set');
    assert.deepEqual([node.getAttribute('role'), node.getAttribute('aria-label')], ['tablist', 'Szlifiernia']);
    assert.deepEqual(tiles(node).map((tile) => [tile.tagName, tile.getAttribute('aria-selected'), tile.getAttribute('data-guide'), tile.find((one) => one.classList.contains('part-row-name'))[0].textContent]), [
      ['BUTTON', 'false', 'jewel-tab-craft', 'Biżuteria'],
      ['BUTTON', 'true', null, 'Oprawianie'],
      ['BUTTON', 'false', null, 'Przechowalnia'],
      ['BUTTON', 'false', null, 'Bez obrazka'],
    ]);
    // A picture says nothing its name does not, and a scene the game lacks is left out.
    const pictures = tiles(node).map((tile) => tile.find((one) => one.tagName === 'IMG'));
    assert.deepEqual(pictures.map((found) => found.map((img) => [img.getAttribute('src'), img.getAttribute('alt')])), [[['/art/squares/professions-jewelcrafting.png', '']], [['/art/squares/board-orders.png', '']], [['/art/squares/market-mine.png', '']], []]);
  });

  test('how much waits in a part stands on its picture and a dot in the other corner; a screen reader hears both', () => {
    const node = row();
    const words = (name) => tiles(node).map((tile) => tile.find((one) => one.classList.contains(name)).map((one) => one.textContent));
    assert.deepEqual(words('part-row-count'), [[], [], [(1240).toLocaleString('pl-PL')], []]);
    assert.deepEqual(words('community-dot').map((dots) => dots.length), [0, 1, 0, 0]);
    assert.deepEqual(tiles(node).map((tile) => tile.getAttribute('aria-label')), ['Biżuteria', 'Oprawianie, coś czeka', 'Przechowalnia, przedmiotów: 1240', 'Bez obrazka']);
    assert.equal(tiles(row('craft', [{ id: 'craft', name: 'Kram', art: 'board-orders', count: 3 }]))[0].getAttribute('aria-label'), 'Kram: 3');
  });

  test('a tap opens another part, on the open one it does nothing; the arrows go along the row and round its ends', () => {
    const node = row('craft');
    // The new row, drawn by the screen: a tap leaves the focus alone, as Safari on an
    // iPhone would draw a frame round it.
    const focused = [];
    for (const { id } of PARTS) page.places.set(`.part-row [data-part="${id}"]`, [{ focus: (options) => focused.push([id, options]) }]);
    tiles(node)[0].click();
    assert.deepEqual(picked, []);
    tiles(node)[2].click();
    assert.deepEqual([picked, focused], [['storage'], []]);
    assert.equal(press(node, 'ArrowRight'), true);
    assert.equal(press(node, 'ArrowLeft'), true);
    assert.equal(press(node, 'Enter'), false);
    assert.deepEqual(picked, ['storage', 'set', 'none']);
    assert.deepEqual(focused, [['set', { preventScroll: true }], ['none', { preventScroll: true }]]);
    // A row of one part has nowhere to go.
    assert.equal(press(row('craft', PARTS.slice(0, 1)), 'ArrowRight'), true);
    assert.equal(picked.length, 3);
  });
});
