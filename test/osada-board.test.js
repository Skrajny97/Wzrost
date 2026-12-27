// The new board of the Osada (src/client/place-board.js, osada-board-plan.js and its
// pictures, OSADA_BOARD; DECISIONS.md, „Nowa plansza Osady”): that every place of the
// Osada stands on it with a picture for each way it is shown, that nothing covers a
// name, and that torches burn from dusk to dawn. Then the Osada's screen with it
// (src/client/screens/settlement.js), on just enough of a page
// (helpers/narrator-page.js, drawn-page.js). The dots and the places opening one
// after another are held to the old board's in pace-page.test.js,
// resident-relation-page.test.js and andrzejki-page.test.js.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';

import enSettlement from '../data/en/settlement.json' with { type: 'json' };
import { OSADA } from '../src/client/osada-board-plan.js';
import { content } from './helpers/content.js';
import { drawnPage } from './helpers/drawn-page.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const { settlement } = content;
const ART = new URL('../src/client/art/osada-board/', import.meta.url);
const sizeOf = (name) => {
  const file = readFileSync(new URL(`${name}.png`, ART));
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
};

const page = narratorPage();
let thingsOn;
let drawn;
before(async () => {
  await page.ready;
  ({ thingsOn } = await import('../src/client/place-board.js'));
  drawn = drawnPage();
});
after(() => drawn.takeBack());

describe('what the Osada’s new board is drawn from', () => {
  test('each place of the Osada, open and not yet, in summer and under the snow, as large as the plan says; no picture for nothing', () => {
    assert.deepEqual(Object.keys(OSADA.places).sort(), settlement.places.map(({ id }) => id).sort());
    const known = [];
    const both = (name, [, , ...size]) => {
      for (const one of [name, `${name}-snow`]) {
        known.push(one);
        assert.deepEqual(sizeOf(one), size, one);
      }
    };
    both('ground', [0, 0, OSADA.width, OSADA.height]);
    for (const [id, { box, dot }] of Object.entries(OSADA.places)) {
      both(id, box);
      both(`${id}-grey`, box);
      assert.ok(dot.every((at, side) => at > 0 && at < box[2 + side]), id);
    }
    for (const art of new Set(OSADA.props.map((prop) => prop.art))) both(art, OSADA.props.find((prop) => prop.art === art).box);
    both('torch-off', OSADA.torches[0].unlit);
    known.push('torch');
    assert.deepEqual(sizeOf('torch'), OSADA.torches[0].lit.slice(2));
    assert.deepEqual(readdirSync(ART).map((file) => file.replace(/\.png$/, '')).sort(), known.sort());
  });

  // By the drawings' own boxes, about 8.1 of the drawing's columns to a letter at the
  // letters' size on a phone 360 px wide (tools/layout-check.cjs measures the real ones).
  test('nothing goes past its edges, and no name lies on another nor on what stands there, in both languages', () => {
    const PLATE = { column: 8.1, sides: 14, rows: 28, under: 2, left: 27 * 1.5, right: 32 * 1.5 };
    const meet = ([x, y, wide, high], [left, top, columns, rows]) => x < left + columns && left < x + wide && y < top + rows && top < y + high;
    const places = Object.entries(OSADA.places).map(([id, { box }]) => ({ name: id, box }));
    const others = [...OSADA.props.map(({ art, box }) => ({ name: art, box })), ...OSADA.torches.map(({ lit }, at) => ({ name: `torch ${at}`, box: lit }))];
    for (const { name, box: [x, y, wide, high] } of [...places, ...others]) assert.ok(x >= 0 && y >= 0 && x + wide <= OSADA.width && y + high <= OSADA.height, name);
    for (const [language, nameOf] of [['pl', (id) => settlement.places.find((place) => place.id === id).name], ['en', (id) => enSettlement.places[id].name]]) {
      const plates = places.map(({ name, box: [x, y, wide, high] }) => {
        const columns = nameOf(name).length * PLATE.column + PLATE.sides;
        const left = Math.min(Math.max(x + wide / 2 - columns / 2, PLATE.left), OSADA.width - PLATE.right - columns);
        return { name, box: [left, y + high + PLATE.under, columns, PLATE.rows] };
      });
      for (const plate of plates) {
        for (const { name, box } of [...places, ...others]) assert.ok(name === plate.name || !meet(plate.box, box), `${language}: ${name} and the name of ${plate.name}`);
        for (const other of plates) assert.ok(plate.name >= other.name || !meet(plate.box, other.box), `${language}: the names of ${plate.name} and ${other.name}`);
      }
    }
  });

  test('from the back to the front, a place not open yet in grey, and the torches burning from dusk to dawn, with no snow on them', () => {
    const board = (more = {}) => ({ winter: false, hour: 'day', places: [{ id: 'board', shut: false }, { id: 'forge', shut: true }], ...more });
    const names = (more) => thingsOn(OSADA, board(more)).map(({ src }) => src.replace(OSADA.art, '').replace('.png', ''));
    const [ground, ...rest] = names();
    assert.equal(ground, 'ground');
    assert.ok(rest.includes('board') && rest.includes('forge-grey') && !rest.includes('forge') && !rest.includes('oak'), String(rest));
    const feet = thingsOn(OSADA, board()).slice(1).map(({ box: [, y, , rows] }) => y + rows);
    assert.deepEqual(feet, [...feet].sort((a, b) => a - b));
    assert.equal(rest.filter((name) => name === 'torch-off').length, OSADA.torches.length);
    for (const hour of ['dawn', 'dusk', 'night']) assert.equal(names({ hour }).filter((name) => name === 'torch').length, OSADA.torches.length, hour);
    const winter = names({ winter: true, hour: 'night' });
    assert.ok(winter.every((name) => name.endsWith('-snow') || name === 'torch') && winter.includes('forge-grey-snow'), String(winter));
  });
});

describe('the Osada’s screen with the new board', () => {
  let state;
  let screen;
  let mounted;
  const saved = {};
  const byClass = (node, name) => node.find((one) => one.classList.contains(name));
  const link = (id) => screen.find((one) => one.getAttribute('data-guide') === `osada-${id}`)[0];

  before(() => {
    ({ state } = page);
    for (const name of ['fetch', 'location', 'history']) saved[name] = globalThis[name];
    globalThis.window.removeEventListener = () => {};
    globalThis.window.dispatchEvent = () => {};
    globalThis.HashChangeEvent ??= class {};
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ settlement: { name: 'Rozstaje', description: 'Osada za puszczą.', places: settlement.places, residents: [], brotherhoods: [], brotherhoodsPanel: settlement.brotherhoodsPanel, board: { slots: [] }, hermit: { chamber: { items: [] } } } }), { status: 200 });
  });
  after(() => {
    for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
  });
  beforeEach(() => {
    globalThis.history = { state: null, replaceState() {}, pushState: (_, __, to) => (globalThis.location.hash = to), back() {} };
    globalThis.location = { hash: '#/osada', replace: (to) => (globalThis.location.hash = to) };
    state.content = { ...state.content, osadaBoard: true, resources: [], rarities: [], animations: { dayParts: [{ id: 'night', from: 0 }] } };
    state.character = { id: 1, name: 'Próbna', level: 120, classLevel: 100, gold: 1000, features: [], activity: null, bag: [], equipment: {}, winterLook: false };
  });
  afterEach(() => mounted?.unmount());
  async function open() {
    const { mountSettlement } = await import('../src/client/screens/settlement.js');
    screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mounted = mountSettlement(screen, { params: {} });
    await settled();
  }

  test('every place with its name over its drawing, its way and the narrator’s pointer, and nothing of the old board', async () => {
    await open();
    assert.equal(byClass(screen, 'settlement-map').length + byClass(screen, 'settlement-place').length, 0);
    const pictures = drawn.painted(screen);
    assert.equal(pictures[0], 'ground');
    for (const { id, name } of settlement.places) {
      assert.ok(pictures.includes(id), id);
      assert.deepEqual([link(id).tagName, link(id).getAttribute('href'), byClass(link(id), 'board-place-name')[0].textContent, link(id).getAttribute('aria-label')], ['A', `#/osada/${id}`, name, name]);
    }
    assert.equal(byClass(screen, 'board-place').length, settlement.places.length);
    // At night, with the flame of each torch at its own beat.
    assert.ok(byClass(screen, 'place-board')[0].classList.contains('place-board--night'));
    assert.deepEqual([pictures.filter((name) => name === 'torch').length, byClass(screen, 'board-torch-flame').length], [OSADA.torches.length, OSADA.torches.length]);
    // The tree and the cart that stand the other way.
    assert.equal(pictures.filter((name) => name.endsWith(' turned')).length, OSADA.props.filter(({ turned }) => turned).length);
    link('forge').click();
    assert.equal(globalThis.location.hash, '#/osada/forge');
  });

  test('under the snow in the winter look, by day with the torches put out', async () => {
    state.character.winterLook = true;
    state.content.animations = { dayParts: [{ id: 'day', from: 0 }] };
    await open();
    const pictures = drawn.painted(screen);
    assert.ok(pictures.every((name) => /-snow( turned)?$/.test(name)), String(pictures));
    assert.equal(byClass(screen, 'board-torch').length, 0);
  });

  // old-boards.js; the author, 27.12.2026: „Co do nowych plansz Obozu, osady itd. to
  // daj opcję powrotu do starych wersji”.
  test('whoever wears „Stary Obóz” has the old board, every place on it leading where it led', async () => {
    state.character.campStyle = 'old';
    await open();
    assert.deepEqual([byClass(screen, 'place-board').length, byClass(screen, 'settlement-map').length, byClass(screen, 'settlement-board-view--drawn').length], [0, 1, 0]);
    assert.deepEqual(byClass(screen, 'settlement-place').map((one) => one.getAttribute('href')), settlement.places.map(({ id }) => `#/osada/${id}`));
    for (const { id, name } of settlement.places) assert.equal(link(id).getAttribute('aria-label') ?? byClass(link(id), 'settlement-place-label')[0].textContent, name);
  });
});
