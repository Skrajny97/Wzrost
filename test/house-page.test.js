// The Chata on the page (src/client/screens/house.js; DECISIONS.md, „Chata:
// ekran”). What it is drawn from: every room, every look of every slot and every
// guest of the data has its pictures in the plan and on the disk. And the screen,
// on just enough of a page (helpers/narrator-page.js): a room and what its next
// level takes, a look tried on and bought, the guest, the hunter's wall with its
// hundreds of trophies, somebody else's house, and the dot on the Obóz.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';

import { HOUSE } from '../src/client/house-plan.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const { rooms, slots, guests } = content.house;
const ART = new URL('../src/client/art/house/', import.meta.url);
// A picture's width and height, from the first bytes of its file.
const sizeOf = (name) => {
  const file = readFileSync(new URL(`${name}.png`, ART));
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
};

describe('what the Chata is drawn from', () => {
  const drawn = HOUSE.layers.filter((layer) => layer.art);

  test('each layer has its picture, and lies in the scene', () => {
    for (const { art, x, y } of drawn) {
      const [width, height] = sizeOf(art);
      assert.ok(x >= 0 && y >= 0 && x + width <= HOUSE.width && y + height <= HOUSE.height, `${art}: ${[x, y, width, height]}`);
    }
  });

  test('every look of every slot changes the room and has its tile, one no larger than the slot’s place for it', () => {
    for (const { id, looks } of slots) {
      for (const look of looks) {
        // A plain window is only the window every wall has.
        if (`${id}-${look.id}` !== 'main-window-plain') assert.ok(drawn.some((layer) => layer.slot === id && layer.look === look.id), `${id}: ${look.id}`);
        const [width, height] = sizeOf(`${id}-${look.id}-tile`);
        assert.ok(width <= HOUSE.tiles[id][0] && height <= HOUSE.tiles[id][1], `${id}-${look.id}-tile: ${[width, height]}`);
      }
    }
    // And nothing is drawn of a look or a room the data does not know.
    for (const { slot, look, room, art } of HOUSE.layers) {
      if (slot) assert.ok(slots.find((one) => one.id === slot)?.looks.some((one) => one.id === look), art);
      if (room) assert.ok(rooms.some((one) => one.id === room), art);
    }
  });

  // The author, 27.12.2026 (3684): „bielone ściany na przykład nie zmieniają
  // wyglądu drzwi i tego co tam jest nad nimi”.
  test('the walls of a look are all of them: the room’s and the entrance’s with its door', () => {
    const places = (look) => drawn.filter((layer) => layer.slot === 'main-walls' && layer.look === look).map(({ art, x, y }) => [x, y, ...sizeOf(art)]);
    const [first, ...others] = slots.find(({ id }) => id === 'main-walls').looks.map(({ id }) => places(id));
    assert.equal(first.length, 2);
    for (const other of others) assert.deepEqual(other, first);
  });

  test('every room has its place, every guest his picture, and no picture is there for nothing', () => {
    for (const { id } of rooms) assert.deepEqual([HOUSE.rooms[id]?.box.length, HOUSE.rooms[id]?.plate.length, HOUSE.rooms[id]?.view.length >= 3], [4, 2, true], id);
    assert.equal(HOUSE.wall.length, rooms.find(({ id }) => id === 'hunter').wall);
    const known = new Set([...drawn.map(({ art }) => art), ...slots.flatMap(({ id, looks }) => looks.map((look) => `${id}-${look.id}-tile`)), ...guests.map(({ id }) => `guest-${id}`)]);
    assert.deepEqual(readdirSync(ART).map((file) => file.replace(/\.png$/, '')).sort(), [...known].sort());
  });
});

const page = narratorPage();
const RARITIES = [
  { id: 'common', color: '#9b9b9b', forms: { pl: 'pospolite' } },
  { id: 'rare', color: '#7fae5c', forms: { pl: 'rzadkie' } },
];
const trophyOf = (number, more = {}) => ({ id: `trophy-${number}`, monster: `monster-${number}`, name: `Trofeum ${number}`, rarity: number % 5 === 0 ? 'rare' : 'common', land: number % 2 === 0 ? 'east' : 'west', ...more });

describe('the screen of the Chata', () => {
  let state;
  let screen;
  let sheet;
  let answers;
  let mounted;
  let painted;
  const saved = {};

  before(async () => {
    await page.ready;
    ({ state } = page);
    state.content = { ...state.content, house: true, rarities: RARITIES, resources: content.resources };
    state.character = { id: 7, name: 'Zorka', level: 80, gold: 0, activity: null, resources: { wood: 500000, stone: 500000, 'iron-ore': 100 } };
    for (const name of ['Image', 'HTMLElement', 'SVGElement', 'history', 'location']) saved[name] = globalThis[name];
    const Node = globalThis.Node;
    globalThis.HTMLElement ??= Node;
    globalThis.SVGElement ??= class {};
    globalThis.history = { state: null, replaceState() {}, pushState() {}, back() {} };
    globalThis.location = { hash: '#/chata', replace: (to) => (globalThis.location.hash = to) };
    // What the drawing asks of a page: sizes, pictures, canvases.
    for (const [name, value] of Object.entries({ clientWidth: 390, clientHeight: 80 })) Object.defineProperty(Node.prototype, name, { configurable: true, get: () => value });
    Object.defineProperty(Node.prototype, 'parentElement', { configurable: true, get() { return this.parentNode; } });
    Object.defineProperty(Node.prototype, 'firstElementChild', { configurable: true, get() { return this.children[0] ?? null; } });
    globalThis.getComputedStyle = () => ({ paddingLeft: '0px', paddingRight: '0px', overflow: 'visible' });
    globalThis.window.removeEventListener = () => {};
    globalThis.Image = class {
      naturalWidth = 8;
      naturalHeight = 8;
      decode = async () => {};
    };
    Node.prototype.getContext = function getContext() {
      this.pieces ??= [];
      return {
        drawImage: (picture) => this.pieces.push(picture.src ?? 'trophy'),
        getImageData: () => ({ data: new Uint8ClampedArray(8 * 8 * 4).fill(255) }),
        putImageData() {},
      };
    };
    painted = (node) => (node.find((one) => one.tagName === 'CANVAS')[0].pieces ?? []).map((src) => src.split('/').pop().replace('.png', ''));
    sheet = new Node('dialog');
    page.places.set('#sheet', [sheet]);
    globalThis.fetch = async (path, options = {}) => {
      page.sent.push({ method: options.method ?? 'GET', path, body: options.body ? JSON.parse(options.body) : null });
      const answer = answers[path];
      return new Response(JSON.stringify(answer?.error ? { error: answer.error } : (answer ?? {})), { status: answer?.error ? 409 : 200 });
    };
    screen = await import('../src/client/screens/house.js');
  });
  after(() => {
    delete globalThis.Node.prototype.getContext;
    for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
  });
  beforeEach(() => {
    answers = {};
    page.sent.length = 0;
  });
  afterEach(() => {
    mounted?.unmount?.();
    sheet.close();
  });

  // The house as the server tells it (houseView, src/server/house.js).
  const room = (id, level, more = {}) => ({ id, name: rooms.find((one) => one.id === id).name, description: 'Opis izby.', level, effect: null, shut: null, next: { level: level + 1, effect: null, decor: 20, cost: { wood: 60000, stone: 60000 }, minutes: 240 }, ...more });
  const houseOf = (more = {}) => ({
    decor: 466,
    likes: 3,
    build: null,
    rooms: [room('main', 2), room('cellar', 1, { effect: 'o 2% mniej', next: { level: 2, effect: 'o 4% mniej', decor: 20, cost: { wood: 600000, stone: 10 }, minutes: 60 } }), room('hunter', 1)],
    looks: { 'main-walls': 'logs', 'main-stove': 'stone', 'main-window': 'plain', 'main-table': 'plain' },
    slots: slots.map(({ id, room: at, name, worn, looks }) => ({ id, room: at, name, worn, looks: looks.map((look, index) => ({ ...look, decor: 5, owned: index < 2, worn: index === 0 })) })),
    trophies: { held: 60, next: { count: 100, left: 40 }, wall: [{ id: 'trophy-1', monster: 'monster-1', name: 'Trofeum 1' }, null, null, null, null] },
    guests: [],
    ...more,
  });
  const byClass = (node, name) => node.find((one) => one.classList.contains(name));
  const press = async (node, words) => {
    const found = node.find((one) => one.tagName === 'BUTTON' && one.textContent.includes(words))[0];
    assert.ok(found, `no button „${words}” in: ${node.textContent}`);
    found.click();
    await settled();
  };
  async function open(house, params = {}) {
    answers['/api/house'] = { house };
    const container = globalThis.document.createElement('main');
    globalThis.document.body.append(container);
    mounted = screen.mountHouse(container, { params });
    await settled();
    return container;
  }
  const roomButton = (container, id) => byClass(container, 'house-room').find((one) => one.getAttribute('data-room') === id);

  test('the house: its Wystrój, its rooms with their levels, and in a room what it gives, what the next level takes and the build', async () => {
    const container = await open(houseOf());
    assert.match(container.textContent, /Wystrój 466/);
    assert.deepEqual(byClass(container, 'house-plate').map((plate) => plate.textContent), ['Izba główna 2', 'Piwnica 1', 'Izba łowcy 1']);
    assert.ok(painted(container).includes('main-walls-logs-entrance') && !painted(container).includes('main-walls-white'));
    // The cellar's next level takes more wood than there is.
    roomButton(container, 'cellar').click();
    for (const part of ['Piwnica', 'Poziom 1', 'Teraz: o 2% mniej', 'Na 2. poziomie: o 4% mniej, +20 Wystroju', 'Brakuje: 100 000 drewna']) assert.ok(sheet.textContent.replace(/\u00a0/g, ' ').includes(part), `${part}: ${sheet.textContent}`);
    // The main room's can begin, and its plate counts the time down.
    roomButton(container, 'main').click();
    const now = Date.now();
    answers['/api/house/build'] = { house: houseOf({ build: { room: 'main', level: 3, startedAt: now, endsAt: now + 3_600_000, cost: { wood: 60000 } } }) };
    await press(sheet, 'Rozbuduj');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/build', body: { room: 'main' } });
    assert.match(byClass(container, 'house-plate--building')[0].textContent, /Izba główna.*\d:\d\d/);
    assert.equal(sheet.open, false);
    // While it lasts, no other room can.
    roomButton(container, 'cellar').click();
    assert.match(sheet.textContent, /Trwa budowa: Izba główna/);
    assert.equal(sheet.find((one) => one.tagName === 'BUTTON' && /Rozbuduj/.test(one.textContent)).length, 0);
  });

  test('a look: a tap tries it on in the room, one bought stays on, and a price is asked about before it is paid', async () => {
    const container = await open(houseOf());
    roomButton(container, 'main').click();
    await press(sheet, 'Zmień wygląd');
    await press(sheet, 'Ściany');
    const tiles = () => byClass(sheet, 'house-look');
    assert.deepEqual(tiles().map((tile) => tile.dataset.look), ['logs', 'clay', 'white']);
    // One that is not the player's is only seen, over what is kept.
    byClass(tiles()[2], 'house-look-choose')[0].click();
    await settled();
    assert.ok(painted(sheet).includes('main-walls-white') && painted(sheet).includes('main-walls-white-entrance'));
    assert.ok(!page.sent.some(({ method }) => method === 'POST'));
    // One that is stays on.
    answers['/api/house/look'] = { house: houseOf({ looks: { ...houseOf().looks, 'main-walls': 'clay' } }) };
    byClass(tiles()[1], 'house-look-choose')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/look', body: { slot: 'main-walls', look: 'clay' } });
    assert.ok(painted(container).includes('main-walls-clay-entrance'));
    // The price: a question with the room in that look, and the look.
    answers['/api/house/look/buy'] = { house: houseOf() };
    byClass(tiles()[2], 'house-look-price')[0].click();
    await settled();
    assert.match(sheet.textContent.replace(/\u00a0/g, ' '), /Kupić ten wygląd\?.*Ściany: Bielone za 120 000 kamienia/);
    await press(sheet, 'Kup');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/look/buy', body: { slot: 'main-walls', look: 'white' } });
    assert.equal(tiles().length, 3);
  });

  const guest = { key: '2026-12-27', id: 'merchant', name: 'Wędrowny kupiec', says: 'Dasz trochę drewna?', asks: { resource: 'wood', amount: 1500 }, leaves: { kind: 'herb', key: 'nettle', name: 'Pokrzywa', count: 12 } };
  test('the guest: he stands in the room, says what he asks for and leaves, and goes with an answer', async () => {
    const container = await open(houseOf({ guests: [guest] }));
    assert.ok(painted(container).includes('guest-merchant'));
    byClass(container, 'house-room--guest')[0].click();
    for (const part of ['Wędrowny kupiec', 'Dasz trochę drewna?', '1500 drewna', '12 × Pokrzywa']) assert.ok(sheet.textContent.replace(/\u00a0/g, ' ').includes(part), `${part}: ${sheet.textContent}`);
    answers['/api/house/guest'] = { house: houseOf(), left: { name: 'Pokrzywa', count: 12 } };
    await press(sheet, 'Daj drewno');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/guest', body: { key: guest.key, accept: true } });
    assert.deepEqual([sheet.open, byClass(container, 'house-room--guest').length], [false, 0]);
    assert.match(page.toastBox.textContent, /Wędrowny kupiec zostawia: Pokrzywa ×12/);
  });

  test('the dot on the Obóz: once a guest stands at the door, and not before', async () => {
    const { guestWaits } = await import('../src/client/state.js');
    for (const [news, now, waits] of [[null, 5, false], [{ guestAt: null }, 5, false], [{ guestAt: 0 }, 5, true], [{ guestAt: 9 }, 5, false], [{ guestAt: 9 }, 9, true]]) {
      state.houseNews = news;
      assert.equal(guestWaits(now), waits, JSON.stringify([news, now]));
    }
  });

  // The author, 27.12.2026 (3686): „Tylko trzeba wybór, listę jakoś dobrze
  // zrobić, bo tych trofeów jest mnóstwo”.
  test('the wall: sixty trophies a page at a time, found by a word, a rarity and a land, hung with one tap at the place chosen', async () => {
    const container = await open(houseOf());
    const trophies = Array.from({ length: 60 }, (_, index) => trophyOf(60 - index));
    trophies[10] = trophyOf(50, { name: 'Skorupa żółwia' });
    answers['/api/house/trophies'] = { trophies, lands: [{ id: 'east', name: 'Wschód' }, { id: 'west', name: 'Zachód' }] };
    roomButton(container, 'hunter').click();
    await press(sheet, 'Powieś trofea');
    const list = () => byClass(sheet, 'house-trophy').map((one) => one.textContent);
    assert.match(sheet.textContent, /Na ścianie: 1 z 5/);
    assert.match(sheet.textContent, /Masz 60 trofeów\. Jeszcze 40 do następnej skrzyni\./);
    assert.deepEqual([list().length, list()[0]], [24, 'Trofeum 60']);
    await press(sheet, 'Pokaż kolejne (36)');
    assert.equal(list().length, 48);
    // By a word, without its Polish marks too.
    const field = sheet.find((one) => one.tagName === 'INPUT')[0];
    const type = (value) => {
      field.value = value;
      for (const listener of field.listeners.input) listener({ target: field, currentTarget: field });
    };
    type('zolw');
    assert.deepEqual(list(), ['Skorupa żółwia']);
    type('');
    await press(sheet, 'Rzadkie');
    assert.deepEqual([list().length, list()[0]], [12, 'Trofeum 60']);
    // The first empty place is chosen, and the next one after it.
    answers['/api/house/wall'] = { house: houseOf() };
    byClass(sheet, 'house-trophy')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/wall', body: { trophies: ['monster-1', 'monster-60', null, null, null] } });
    assert.match(sheet.textContent, /Na ścianie: 2 z 5/);
    // A place with a trophy names it and takes it down.
    byClass(sheet, 'house-place')[0].click();
    assert.match(byClass(sheet, 'house-place-said')[0].textContent, /Trofeum 1/);
    await press(sheet, 'Zdejmij');
    assert.deepEqual(page.sent.at(-1).body, { trophies: [null, 'monster-60', null, null, null] });
  });

  test('somebody else’s house: its Wystrój and place, no way to change it, and one heart a day', async () => {
    const visit = { name: 'Jarzebina', own: false, decor: 340, place: 2, likes: 128, liked: false, rooms: [{ id: 'main', level: 4 }, { id: 'cellar', level: 0 }, { id: 'hunter', level: 1 }], looks: houseOf().looks, wall: [null, trophyOf(3), null, null, null] };
    answers['/api/house/visit/Jarzebina'] = { visit };
    const container = await open(houseOf(), { name: 'Jarzebina' });
    assert.match(container.textContent.replace(/\u00a0/g, ' '), /Chata: Jarzebina.*Wystrój 340 · 2\. miejsce w rankingu/);
    assert.deepEqual([byClass(container, 'house-room').length, painted(container).includes('trophy')], [0, true]);
    answers['/api/house/like'] = { liked: true, likes: 129 };
    await press(container, 'Podoba mi się');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/like', body: { name: 'Jarzebina' } });
    assert.match(container.textContent, /Podoba Ci się129/);
  });

  test('where the game has no houses its address leads to the camp', async () => {
    state.content.house = false;
    const container = globalThis.document.createElement('main');
    mounted = screen.mountHouse(container, { params: {} });
    assert.deepEqual([globalThis.location.hash, container.children.length], ['#/oboz', 0]);
    state.content.house = true;
  });
});
