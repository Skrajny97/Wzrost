// The Chata on the page (src/client/screens/house.js; DECISIONS.md, „Chata:
// ekran”). What it is drawn from: every room, every look of every slot and every
// guest of the data has its pictures in the plan and on the disk. And the screen,
// on just enough of a page (helpers/narrator-page.js): a room and what its next
// level takes, a look tried on and bought, what the Wystrój gives, the guest,
// the hunter's wall with its hundreds of trophies, somebody else's house and the
// way there from a card and from the Znajomi, who walks about it and who has looked
// in, and the dot on the Obóz.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';

import { HOUSE } from '../src/client/house-plan.js';
import { lengthOf, wayThrough } from '../src/client/house-way.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const { rooms, slots, guests } = content.house;
const animations = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8'));
const ART = new URL('../src/client/art/house/', import.meta.url);
// A picture's width and height, from the first bytes of its file.
const sizeOf = (name) => {
  const file = readFileSync(new URL(`${name}.png`, ART));
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
};

describe('what the Chata is drawn from', () => {
  const drawn = HOUSE.layers.filter((layer) => layer.art);
  const LEVELS = [1, 2, 3, 4, 5];
  const at = (level) => drawn.filter((layer) => (layer.from ?? 1) <= level && level <= (layer.to ?? LEVELS.length));

  test('each layer has its picture, and begins in the scene', () => {
    for (const { art, x, y } of drawn) {
      const [width, height] = sizeOf(art);
      assert.ok(x >= 0 && y >= 0 && x < HOUSE.width && y < HOUSE.height && width <= HOUSE.width && height <= HOUSE.height, `${art}: ${[x, y, width, height]}`);
    }
  });

  // The author, 27.12.2026 (3712): „Powinna się dosłownie Chata zmieniać, rosnąć
  // i rozszerzać.”
  test('the house grows with each of its levels, and shows no room before it comes', () => {
    assert.equal(HOUSE.tops.length, content.house.building.maxLevel);
    for (const level of LEVELS.slice(1)) {
      assert.ok(HOUSE.tops[level - 1] <= HOUSE.tops[level - 2]);
      assert.ok(at(level).some((layer) => (layer.from ?? 1) === level), `level ${level} brings nothing`);
    }
    // What lies in a room is there from its level of the house on.
    for (const { id, from } of rooms.filter((room) => room.from > 1)) {
      const [x, y, width, height] = HOUSE.rooms[id].box;
      const inside = drawn.filter((layer) => {
        const [wide, high] = sizeOf(layer.art);
        const across = Math.min(layer.x + wide, x + width) - Math.max(layer.x, x);
        const down = Math.min(layer.y + high, y + height) - Math.max(layer.y, y);
        return across > 0 && down > 0 && across * down > 0.8 * wide * high;
      });
      assert.ok(inside.some((layer) => (layer.from ?? 1) === from), id);
      assert.deepEqual(inside.filter((layer) => (layer.from ?? 1) < from && (layer.to ?? LEVELS.length) >= from).map((layer) => layer.art), [], id);
    }
    assert.equal(HOUSE.sleeps, rooms.find(({ id }) => id === 'guest').from);
  });

  test('every look of every slot changes the house wherever the slot is, and has its tile, one no larger than the slot’s place for it', () => {
    for (const { id, looks } of slots) {
      const from = slots.find((slot) => slot.id === id).room ? rooms.find((room) => room.id === slots.find((slot) => slot.id === id).room).from : 1;
      for (const look of looks) {
        // A plain window is only the window every wall has.
        if (`${id}-${look.id}` !== 'main-window-plain') for (const level of LEVELS.filter((one) => one >= from)) assert.ok(at(level).some((layer) => layer.slot === id && layer.look === look.id), `${id}: ${look.id} at level ${level}`);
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
    const { looks } = slots.find(({ id }) => id === 'main-walls');
    const places = (look, open) => drawn.filter((layer) => layer.slot === 'main-walls' && layer.look === look && Boolean(layer.open) === open).map(({ art, x, y }) => [x, y, ...sizeOf(art)]);
    const [first, ...others] = looks.map(({ id }) => places(id, false));
    assert.equal(first.length, 2);
    for (const other of others) assert.deepEqual(other, first);
    // And each has its door standing open for whoever comes in, inside its entrance.
    const [x, y, wide, high] = first[0];
    for (const { id } of looks) {
      const [door, ...more] = places(id, true);
      assert.ok(more.length === 0 && door[0] > x && door[1] > y && door[0] + door[2] < x + wide && door[1] + door[3] <= y + high, `${id}: ${door}`);
    }
  });

  test('every room has its place, every guest his picture, and no picture is there for nothing', () => {
    for (const { id } of rooms) assert.deepEqual([HOUSE.rooms[id]?.box.length, HOUSE.rooms[id]?.name.length, HOUSE.rooms[id]?.view.length], [4, 2, 4], id);
    assert.equal(HOUSE.wall.length, rooms.find(({ id }) => id === 'hunter').wall);
    assert.deepEqual(HOUSE.layers.flatMap(({ place }) => place ?? []).sort(), ['beds', 'door', 'wall']);
    // The attic's chest is shut before the week's search and open after it.
    assert.deepEqual(drawn.filter((layer) => 'searched' in layer).map((layer) => [layer.art, layer.searched]), [['attic-chest', false], ['attic-chest-open', true]]);
    const known = new Set([...drawn.map(({ art }) => art), ...slots.flatMap(({ id, looks }) => looks.map((look) => `${id}-${look.id}-tile`)), ...guests.map(({ id }) => `guest-${id}`)]);
    assert.deepEqual(readdirSync(ART).map((file) => file.replace(/\.png$/, '')).sort(), [...known].sort());
  });
});

const page = narratorPage();
const RARITIES = [
  { id: 'common', name: 'pospolity', color: '#9b9b9b', forms: { pl: 'pospolite' } },
  { id: 'rare', name: 'rzadki', color: '#7fae5c', forms: { pl: 'rzadkie' } },
];
const trophyOf = (number, more = {}) => ({ id: `trophy-${number}`, monster: `monster-${number}`, name: `Trofeum ${number}`, rarity: number % 5 === 0 ? 'rare' : 'common', land: number % 2 === 0 ? 'east' : 'west', ...more });

describe('the screen of the Chata', () => {
  let state;
  let screen;
  let sheet;
  let answers;
  let mounted;
  let painted;
  let motion;
  const saved = {};

  before(async () => {
    await page.ready;
    ({ state } = page);
    state.content = { ...state.content, house: true, rarities: RARITIES, resources: content.resources, chat: content.chat.rules && { rules: [{ name: 'Uprzejmie', art: 'icons/guild-help', text: 'Bądź miły.' }] }, animations };
    for (const name of ['Image', 'HTMLElement', 'SVGElement', 'history', 'location', 'HashChangeEvent']) saved[name] = globalThis[name];
    const Node = globalThis.Node;
    globalThis.HTMLElement ??= Node;
    globalThis.SVGElement ??= class {};
    globalThis.HashChangeEvent ??= class {};
    // What the drawing asks of a page: sizes, pictures, canvases.
    for (const [name, value] of Object.entries({ clientWidth: 390, clientHeight: 80 })) Object.defineProperty(Node.prototype, name, { configurable: true, get: () => value });
    Object.defineProperty(Node.prototype, 'parentElement', { configurable: true, get() { return this.parentNode; } });
    Object.defineProperty(Node.prototype, 'firstElementChild', { configurable: true, get() { return this.children[0] ?? null; } });
    globalThis.getComputedStyle = () => ({ paddingLeft: '0px', paddingRight: '0px', overflow: 'visible' });
    globalThis.window.removeEventListener = () => {};
    globalThis.window.dispatchEvent = () => {};
    globalThis.Image = class {
      naturalWidth = 8;
      naturalHeight = 8;
      decode = async () => {};
    };
    Node.prototype.getContext = function getContext() {
      return {
        clearRect: () => {
          this.pieces = [];
          this.pictures = [];
        },
        drawImage: (picture) => {
          (this.pieces ??= []).push(picture.src ?? 'trophy');
          (this.pictures ??= []).push(picture);
        },
        getImageData: () => ({ data: new Uint8ClampedArray(8 * 8 * 4).fill(255) }),
        putImageData() {},
        ...Object.fromEntries(['save', 'restore', 'beginPath', 'rect', 'clip', 'translate', 'scale'].map((name) => [name, () => {}])),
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
    motion = await import('../src/client/motion.js');
  });
  after(() => {
    delete globalThis.Node.prototype.getContext;
    for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
  });
  beforeEach(() => {
    answers = {};
    page.sent.length = 0;
    state.houseNews = null;
    globalThis.history = { state: null, replaceState() {}, pushState: (_, __, to) => (globalThis.location.hash = to), back() {} };
    globalThis.location = { hash: '#/chata', replace: (to) => (globalThis.location.hash = to) };
  });
  afterEach(() => {
    mounted?.unmount?.();
    sheet.close();
  });

  // The character with its Chata at a level of the camp, and what that brings
  // next (campView, src/server/characters.js).
  const inCamp = (level, more = {}) => {
    const { building } = content.house;
    const next = level < building.maxLevel ? { level: level + 1, effect: building.adds[level], minutes: 240, cost: { wood: 140000, stone: 140000, 'iron-ore': 6000 } } : null;
    state.character = {
      id: 7,
      name: 'Zorka',
      level: 80,
      gold: 0,
      activity: null,
      timePoints: 5,
      timePointsGain: { since: 0, minutes: 30 },
      resources: { wood: 500000, stone: 500000, 'iron-ore': 10000 },
      camp: { house: { id: 'house', name: 'Chata', level, maxLevel: building.maxLevel, next, queued: [] }, level: { id: 'camp', level: 1 }, buildings: [], queue: [], queueSize: 3, construction: null, ...more },
    };
  };
  // What the Wystrój gives, as the server tells it (givesView there): the steps of
  // the guests and of the gifts, those of `taken` taken already.
  const { gifts } = content.house.decor;
  const givesAt = (decor, taken = []) => ({
    daily: { house: 6, decor: Math.floor(decor / 100), each: 100 },
    steps: [
      ...[...new Set(guests.map((guest) => guest.from))].filter((at) => at > 0).map((at) => ({ at, guests: guests.filter((guest) => guest.from === at).map(({ id, name }) => ({ id, name })) })),
      ...gifts.map(({ id, at, name, timePoints, slot, look, rarity, cosmetic }) => ({
        at,
        gift: { id, name, taken: taken.includes(id), waits: decor >= at && !taken.includes(id), ...(timePoints ? { kind: 'time', count: timePoints } : look ? { kind: 'look', slot, look } : rarity ? { kind: 'item', color: '#e0a03c', look: 'sabre' } : cosmetic ? { kind: 'frame', look: cosmetic } : { kind: 'title' }) },
      })),
    ].sort((a, b) => a.at - b.at),
  });
  // The house as the server tells it (houseView, src/server/house.js), at its
  // last level but one or another.
  const own = (id) => rooms.find((one) => one.id === id);
  const room = (id, level, more = {}) => ({ id, name: own(id).name, description: 'Opis izby.', level: own(id).cost ? level : null, effect: null, next: own(id).cost ? { level: level + 1, effect: null, decor: 20, cost: { wood: 60000, stone: 60000 }, minutes: 240, house: null } : null, ...more });
  const houseOf = ({ level = 3, ...more } = {}) => ({
    level,
    decor: 466,
    likes: 3,
    build: null,
    queue: [],
    rooms: rooms.filter((one) => one.from <= level).map(({ id }) => room(id, 1, id === 'cellar' ? { effect: 'o 2% mniej', next: { level: 2, effect: 'o 4% mniej', decor: 20, cost: { wood: 600000, stone: 10 }, minutes: 60, house: null } } : {})),
    looks: Object.fromEntries(slots.map(({ id, looks }) => [id, looks[0].id])),
    gives: givesAt(466, ['time']),
    slots: slots.map(({ id, room: at = null, name, worn, put, looks }) => ({ id, room: at, name, worn, put, looks: looks.map(({ gift, ...look }, index) => ({ ...look, decor: 5, owned: index < 2, worn: index === 0, ...(gift && { gift: gifts.find((one) => one.look === look.id).at }) })) })),
    trophies: { held: 60, next: { count: 100, left: 40 }, wall: [{ id: 'trophy-1', monster: 'monster-1', name: 'Trofeum 1' }, null, null, null, null] },
    guests: [],
    points: { count: 2 * level, at: Date.now() + 1e7 },
    attic: level < 5 ? null : { at: 0, found: null },
    visits: level < 5 ? 0 : 1,
    ...more,
  });
  const byClass = (node, name) => node.find((one) => one.classList.contains(name));
  const words = (node) => node.textContent.replaceAll('\u00a0', ' ');
  const buttons = (node, said) => node.find((one) => one.tagName === 'BUTTON' && words(one).includes(said));
  const press = async (node, said) => {
    const [found] = buttons(node, said);
    assert.ok(found, `no button „${said}” in: ${words(node)}`);
    found.click();
    await settled();
  };
  const says = (node, ...parts) => {
    for (const part of parts) assert.ok(words(node).includes(part), `${part}: ${words(node)}`);
  };
  async function open(house, params = {}) {
    answers['/api/house'] = { house };
    if (!params.name) inCamp(house.level, state.camp);
    const container = globalThis.document.createElement('main');
    globalThis.document.body.append(container);
    mounted = screen.mountHouse(container, { params });
    await settled();
    return container;
  }
  // A tile of the Wystrój's road by its step; a random item has a question mark.
  const tile = (at) => byClass(sheet, 'great-tile').find((one) => words(one).replace('?', '') === String(at));
  const roomButton = (container, id) => byClass(container, 'house-room').find((one) => one.getAttribute('data-room') === id);
  const spots = (container, id) => byClass(container, 'house-room').filter((one) => one.getAttribute('data-spot') === id);

  test('the house as it stands at its level: its rooms and no word of those to come, but by the button that raises it', async () => {
    const container = await open(houseOf());
    says(container, 'Poziom 3 z 5', 'Wystrój 466');
    assert.deepEqual(byClass(container, 'house-plate').map(words), ['Izba główna 1', 'Ogród', 'Piwnica 1', 'Izba łowcy 1']);
    assert.ok(painted(container).includes('wall-hunter') && !painted(container).includes('wall-guest'));
    const [raising] = byClass(container, 'house-raise');
    for (const name of ['Izba gościnna', 'Izbą gościnną', 'Świetlica', 'Strych']) assert.ok(!words(container).replace(words(raising), '').includes(name), name);
    says(raising, content.house.building.adds[3].replaceAll('\u00a0', ' '), 'Rozbuduj do 4. poziomu');
    answers['/api/camp/build'] = {};
    await press(raising, 'Rozbuduj do 4. poziomu');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/camp/build', body: { buildingId: 'house' } });
    // Under way it counts down there, and what the next level brings stands anew
    // once the camp has it.
    const now = Date.now();
    inCamp(3, { construction: { buildingId: 'house', name: 'Chata', level: 4, startedAt: now, endsAt: now + 3_600_000, cost: {} } });
    mounted.update();
    says(raising, 'Budowa: Chata, poziom 4.', 'Przerwij budowę');
    inCamp(4);
    answers['/api/house'] = { house: houseOf({ level: 4 }) };
    mounted.update();
    await settled();
    assert.ok(painted(container).includes('wall-guest'));
    assert.equal(byClass(container, 'house-plate').length, 5);
  });

  test('before the camp has raised it, its address leads to where it is raised, and to the camp without a house', async () => {
    for (const [house, hash] of [[{ id: 'house', level: 0 }, '#/oboz/house'], [null, '#/oboz']]) {
      state.character = { id: 7, level: 80, resources: {}, camp: { house } };
      const container = globalThis.document.createElement('main');
      mounted = screen.mountHouse(container, { params: {} });
      assert.deepEqual([globalThis.location.hash, container.children.length], [hash, 0]);
    }
    state.content.house = false;
    screen.mountHouse(globalThis.document.createElement('main'), { params: { name: 'Ala' } });
    assert.equal(globalThis.location.hash, '#/oboz');
    state.content.house = true;
  });

  test('a room: what it gives, what its next level takes and the build; none above the house itself', async () => {
    const house = houseOf();
    const container = await open(house);
    // The cellar's next level takes more wood than there is.
    roomButton(container, 'cellar').click();
    says(sheet, 'Piwnica', 'Poziom 1', 'Teraz: o 2% mniej', 'Na 2. poziomie: o 4% mniej, +20 Wystroju', 'Brakuje: 100 000 drewna');
    // The main room's can begin, and its plate counts the time down.
    roomButton(container, 'main').click();
    const now = Date.now();
    answers['/api/house/build'] = { house: houseOf({ build: { room: 'main', level: 2, startedAt: now, endsAt: now + 3_600_000, cost: { wood: 60000 } } }) };
    await press(sheet, 'Rozbuduj');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/build', body: { room: 'main' } });
    assert.match(words(byClass(container, 'house-plate--building')[0]), /Izba główna.*\d:\d\d/);
    assert.equal(sheet.open, false);
    // While it lasts, another room waits for it in the queue (the author, 30.12.2026).
    const hour = 3_600_000;
    const main = { room: 'main', level: 2, startedAt: now, endsAt: now + hour, cost: { wood: 60000 } };
    const hunter = { room: 'hunter', level: 2, startedAt: now + hour, endsAt: now + 2 * hour, cost: { wood: 60000 } };
    roomButton(container, 'hunter').click();
    says(sheet, 'Trwa budowa: Izba główna');
    answers['/api/house/build'] = { house: houseOf({ build: main, queue: [hunter] }) };
    await press(sheet, 'Dodaj do kolejki: poziom 2');
    assert.deepEqual(page.sent.at(-1).body, { room: 'hunter' });
    says(container, 'Kolejka izb: 2 z 3', 'Izba łowcy, poziom 2');
    assert.match(byClass(container, 'house-plate--building').map(words).join('|'), /w kolejce/);
    roomButton(container, 'hunter').click();
    says(sheet, 'W kolejce: poziom 2, start');
    // As many as the camp's queue holds, and no more.
    state.character = { ...state.character, camp: { ...state.character.camp, queueSize: 2 } };
    roomButton(container, 'cellar').click();
    says(sheet, 'Naraz można mieć 2 budowy: trwającą i czekające w kolejce.');
    assert.equal(buttons(sheet, 'Dodaj do kolejki').length, 0);
    // One that waits is called off after a question.
    answers['/api/house/cancel'] = { refund: hunter.cost, house: houseOf({ build: main }) };
    roomButton(container, 'hunter').click();
    await press(sheet, 'Anuluj');
    says(sheet, 'Anulować budowę?', 'Izba łowcy, poziom 2: koszt wróci w całości');
    await press(sheet, 'Anuluj budowę');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/cancel', body: { room: 'hunter', level: 2 } });
    assert.ok(!words(container).includes('Kolejka izb'));
    // One as high as the house waits for the house.
    answers['/api/house/cancel'] = { house: houseOf({ rooms: house.rooms.map((one) => (one.id === 'main' ? room('main', 3, { next: { ...one.next, level: 4, house: 4 } }) : one)) }) };
    roomButton(container, 'main').click();
    // Punkty Czasu shorten it (the author, 28.12.2026); after the question, whatever
    // the answer, its room's window is there again.
    state.character = { ...state.character, timePoints: 500, timePointsGain: { since: Date.now(), minutes: 30 } };
    roomButton(container, 'main').click();
    const skipper = () => byClass(sheet, 'button--time')[0];
    skipper().click();
    await settled();
    says(sheet, 'Przewinąć czas?', 'Izba główna, poziom 2: od razu do końca.', 'zostanie 440.');
    await press(sheet, 'Anuluj');
    says(sheet, 'Izba główna', 'Budowa: Izba główna, poziom 2.');
    answers['/api/time/skip'] = { spent: 60, house: houseOf({ rooms: house.rooms.map((one) => (one.id === 'main' ? room('main', 2, { next: { ...one.next, level: 3 } }) : one)) }) };
    skipper().click();
    await settled();
    await press(sheet, 'Przewiń');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/time/skip', body: { target: 'room' } });
    says(sheet, 'Izba główna', 'Poziom 2');
    assert.equal(buttons(sheet, 'Przerwij budowę').length, 0);
    // Begun again, and called off.
    answers['/api/house/build'] = { house: houseOf({ build: { room: 'main', level: 2, startedAt: now, endsAt: now + 3_600_000, cost: { wood: 60000 } } }) };
    await press(sheet, 'Rozbuduj');
    roomButton(container, 'main').click();
    await press(sheet, 'Przerwij budowę');
    await press(sheet, 'Przerwij budowę');
    says(sheet, 'Izbę rozbudujesz do 4. poziomu, gdy cała Chata też będzie miała 4. poziom.');
    assert.equal(buttons(sheet, 'Rozbuduj').length, 0);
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
    assert.ok(painted(sheet).includes('wall-white') && painted(sheet).includes('entrance-white') && !painted(sheet).includes('entrance-logs'));
    assert.ok(!page.sent.some(({ method }) => method === 'POST'));
    // One that is stays on.
    answers['/api/house/look'] = { house: houseOf({ looks: { ...houseOf().looks, 'main-walls': 'clay' } }) };
    byClass(tiles()[1], 'house-look-choose')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/look', body: { slot: 'main-walls', look: 'clay' } });
    assert.ok(painted(container).includes('entrance-clay'));
    // The price: a question with the room in that look, and the look.
    answers['/api/house/look/buy'] = { house: houseOf() };
    byClass(tiles()[2], 'house-look-price')[0].click();
    await settled();
    assert.match(words(sheet), /Kupić ten wygląd\?.*Ściany: Bielone za 8000 kamienia/);
    await press(sheet, 'Kup');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/look/buy', body: { slot: 'main-walls', look: 'white' } });
    assert.equal(tiles().length, 3);
  });

  test('the garden opens on its looks, and the house has a look of its own', async () => {
    const container = await open(houseOf());
    roomButton(container, 'garden').click();
    await settled();
    assert.deepEqual(byClass(sheet, 'house-tab').map(words), ['Ścieżka', 'Płot', 'Grządki', 'Studnia', 'Ławka']);
    // One that is the player's goes on with the word of its place.
    const word = () => words(byClass(sheet, 'house-look-put')[0]);
    assert.equal(word(), 'Ułóż');
    await press(sheet, 'Grządki');
    assert.equal(word(), 'Obsiej');
    await press(sheet, 'Studnia');
    byClass(sheet, 'house-look').find((tile) => tile.dataset.look === 'sweep').find((one) => one.classList.contains('house-look-choose'))[0].click();
    await settled();
    assert.ok(painted(sheet).includes('well-sweep') && !painted(sheet).includes('well-logs'));
    await press(container, 'Zmień wygląd domu');
    says(sheet, 'Wygląd domu', 'Gont', 'Strzecha', 'Czerwona dachówka', 'Bielone ściany', 'Rzeźbiona Chata');
    assert.equal(byClass(sheet, 'house-tab').length, 0);
    byClass(sheet, 'house-look')[2].find((one) => one.classList.contains('house-look-choose'))[0].click();
    await settled();
    assert.ok(painted(sheet).includes('roof-red'));
  });

  // The author, 28.12.2026: „Na starym wyglądzie i obozie przyszłości ogólnie te
  // zewnętrzne zmiany jeśli chodzi o chatę nie działają, a muszą”.
  test('a look of the whole house is tried on where the house stands in the camp one has: the new one, that of the future, and the old one', async () => {
    const { campBoard } = state.content;
    state.content.campBoard = {};
    globalThis.window.innerHeight = 800;
    const tryOn = async (look) => {
      // One that is the player's stays on.
      answers['/api/house/look'] = { house: houseOf({ looks: { ...houseOf().looks, house: look } }) };
      byClass(sheet, 'house-look').find((one) => one.dataset.look === look).find((one) => one.classList.contains('house-look-choose'))[0].click();
      await settled();
    };
    for (const [campStyle, shown] of [[null, 'house-3'], ['future', 'future-house-3']]) {
      const container = await open(houseOf());
      state.character.campStyle = campStyle;
      await press(container, 'Zmień wygląd domu');
      await settled();
      for (const look of ['shingle', 'thatch', 'red', 'white', 'carved']) {
        await tryOn(look);
        assert.deepEqual(painted(sheet).slice(1), [look === 'shingle' ? shown : `${shown}-${look}`], `${campStyle} ${look}`);
      }
      assert.deepEqual(byClass(sheet, 'house-note').map(words), ['Każdy kupiony wygląd na stałe podnosi Wystrój.']);
      mounted.unmount();
    }
    const container = await open(houseOf());
    state.character.campStyle = 'old';
    await press(container, 'Zmień wygląd domu');
    for (const [look, name] of [['shingle', 'house-3'], ['thatch', 'house-3-thatch'], ['carved', 'house-3-carved']]) {
      await tryOn(look);
      const [piece] = sheet.find((one) => one.getAttribute('class') === 'house-on-glade');
      assert.ok(piece.innerHTML.includes(`/art/camp/${name}.png`) && piece.innerHTML.includes('/art/board-home/camp-1.png'), look);
    }
    delete state.character.campStyle;
    state.content.campBoard = campBoard;
  });

  // The author, 28.12.2026 (3759): „„Wystrój” obok tytułu staje się przyciskiem.
  // Okno pokazuje, co już masz, co czeka na następnym progu i ile brakuje. Każdy
  // kafelek można stuknąć”.
  test('the Wystrój beside the title opens what it gives: first a gift that waits, taken with a tap, then the next step and how far it is', async () => {
    const container = await open(houseOf());
    const [badge] = byClass(container, 'house-badge--open');
    assert.deepEqual([words(badge), byClass(badge, 'community-dot').length], ['Wystrój 466', 1]);
    badge.click();
    says(sheet, 'Wystrój 466', '10 Punktów Czasu', '6 za poziom Chaty i 4 za Wystrój, po 1 za każde 100.', 'następny przy 500');
    const card = () => words(byClass(sheet, 'great-next')[1]);
    // The one that waits is shown at once, and its tile has the dot.
    says({ textContent: card() }, 'Prezent za 350 Wystroju', 'Malowany piec, którego nie da się kupić', 'Odbierz');
    assert.deepEqual([200, 250, 350, 500].map((at) => [byClass(tile(at), 'great-check').length, byClass(tile(at), 'community-dot').length]), [[1, 0], [1, 0], [0, 1], [0, 0]]);
    // Another tile shows its own step: a guest who looks in already, one to come,
    // a gift taken before and one far away.
    for (const [at, ...parts] of [
      [100, 'Od 100 Wystroju zagląda', 'Łowczyni', 'Karczmarka z traktu', 'Już zagląda'],
      [500, 'Od 500 Wystroju zagląda', 'Budowniczy mostów', '466 / 500'],
      [200, 'Prezent za 200 Wystroju', '120 Punktów Czasu', 'Odebrany'],
      [700, 'Rzeźbiona Chata, której nie da się kupić', '466 / 700'],
    ]) {
      tile(at).click();
      says({ textContent: card() }, ...parts);
      assert.equal(tile(at).getAttribute('aria-pressed'), 'true');
    }
    assert.ok(!card().includes('Odbierz'));
    // Taken: the window stays at its step, with nothing more waiting, and leads to
    // the looks it is now among.
    tile(350).click();
    const { gives } = houseOf({ gives: givesAt(466, ['time', 'stove']) });
    answers['/api/house/gift'] = { house: houseOf({ gives }), gift: { id: 'stove' } };
    await press(sheet, 'Odbierz');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/gift', body: { gift: 'stove' } });
    says({ textContent: card() }, 'Malowany piec', 'Odebrany', 'Zobacz');
    assert.equal(byClass(byClass(container, 'house-badge--open')[0], 'community-dot').length, 0);
    await press(sheet, 'Zobacz');
    says(sheet, 'Izba główna', 'Malowany');
    // Another look at the window begins with the next step.
    byClass(container, 'house-badge--open')[0].click();
    says({ textContent: card() }, 'Od 500 Wystroju zagląda');
  });

  test('what each gift says as it is taken: Punkty Czasu and an item at once, a frame and a title where they are put on', async () => {
    const container = await open(houseOf({ decor: 2_100, gives: givesAt(2_100) }));
    byClass(container, 'house-badge--open')[0].click();
    const taken = [];
    for (const [id, answer, toast, card] of [
      ['time', {}, 'Odebrano: 120 Punktów Czasu.', 'Odebrany'],
      ['item', { item: 'Szabla Świtu' }, 'Szabla Świtu: w plecaku.', 'Odebrany'],
      ['frame', {}, null, 'Założysz ją w Sklepie Systemu, w zakładce Ramki.'],
      ['title', {}, null, 'Założysz go w Osiągnięciach, w zakładce Postać.'],
    ]) {
      tile(gifts.find((gift) => gift.id === id).at).click();
      taken.push(id);
      answers['/api/house/gift'] = { house: houseOf({ decor: 2_100, gives: givesAt(2_100, taken) }), gift: { id, ...answer } };
      await press(byClass(sheet, 'great-next')[1], 'Odbierz');
      if (toast) says(page.toastBox, toast);
      says(byClass(sheet, 'great-next')[1], card);
    }
    // One refused says why, and still waits.
    tile(700).click();
    answers['/api/house/gift'] = { error: { code: 'gift_early', message: 'Za wcześnie.' } };
    await press(byClass(sheet, 'great-next')[1], 'Odbierz');
    says(page.toastBox, 'Za wcześnie.');
    says(byClass(sheet, 'great-next')[1], 'Odbierz');
  });

  test('a look that is a gift stands among the others, says from how much Wystrój it comes and is never sold', async () => {
    const container = await open(houseOf());
    await press(container, 'Zmień wygląd domu');
    const gift = () => byClass(sheet, 'house-look').find((tile) => tile.dataset.look === 'carved');
    assert.equal(words(byClass(gift(), 'house-look-price')[0]), 'Za 700 Wystroju');
    // A tap tries it on as any other, and the words lead to the Wystrój.
    byClass(gift(), 'house-look-choose')[0].click();
    await settled();
    assert.ok(painted(sheet).includes('roof-carved') && !page.sent.some(({ method }) => method === 'POST'));
    byClass(gift(), 'house-look-price')[0].click();
    says(byClass(sheet, 'great-next')[1], 'Prezent za 700 Wystroju', '466 / 700');
    // One reached is there to be taken.
    roomButton(container, 'main').click();
    await press(sheet, 'Zmień wygląd');
    byClass(sheet, 'house-look').find((tile) => tile.dataset.look === 'painted').find((one) => one.classList.contains('house-look-price'))[0].click();
    says(byClass(sheet, 'great-next')[1], 'Prezent za 350 Wystroju', 'Odbierz');
  });

  const guest = { key: '2026-12-27/1', id: 'merchant', name: 'Wędrowny kupiec', says: 'Dasz trochę drewna?', asks: { kind: 'resource', key: 'wood', name: 'Drewno', count: 1500, have: 9000 }, leaves: { kind: 'herb', key: 'nettle', name: 'Pokrzywa', count: 12 }, acorn: 1.2 };
  test('the guest: he stands in the room, says what he asks for and leaves, and goes with an answer', async () => {
    const container = await open(houseOf({ guests: [guest] }));
    assert.ok(painted(container).includes('guest-merchant'));
    spots(container, 'guest')[0].click();
    says(sheet, 'Wędrowny kupiec', 'Dasz trochę drewna?', '1500 drewna', 'Masz: 9000', '12 × Pokrzywa', '+1,2%');
    answers['/api/house/guest'] = { house: houseOf(), left: { ...guest.leaves }, acorn: 1.2 };
    await press(sheet, 'Daj drewno');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/guest', body: { key: guest.key, accept: true } });
    assert.deepEqual([sheet.open, spots(container, 'guest').length], [false, 0]);
    says(page.toastBox, 'Wędrowny kupiec zostawia: Pokrzywa ×12. +1,2% żołędzia');
  });

  test('those who stayed the night are in the guest room, each with a window of his own, and what is missing is named', async () => {
    const night = { ...guest, key: '2026-12-26/1', id: 'innkeeper', name: 'Karczmarka z traktu', stayed: true, asks: { kind: 'fish', key: 'trout', name: 'Pstrąg', count: 5, have: 2 }, acorn: undefined };
    const container = await open(houseOf({ level: 4, guests: [night, guest] }));
    assert.deepEqual(spots(container, 'guest').map((one) => one.getAttribute('aria-label')), ['Wędrowny kupiec', 'Karczmarka z traktu']);
    roomButton(container, 'guest').click();
    assert.deepEqual(byClass(sheet, 'house-guest-name').map(words), ['Karczmarka z traktuod wczoraj', 'Wędrowny kupiec']);
    byClass(sheet, 'house-guest')[0].click();
    says(sheet, '5 × Pstrąg', 'Brakuje: 3 × Pstrąg');
    assert.equal(byClass(sheet, 'acorn-chip').length, 0);
    // The next one who waits after an answer.
    answers['/api/house/guest'] = { house: houseOf({ level: 4, guests: [guest] }) };
    await press(sheet, 'Nie tym razem');
    says(sheet, 'Wędrowny kupiec');
  });

  test('the day’s Punkty Czasu wait over the house until they are taken', async () => {
    const container = await open(houseOf({ points: { count: 6, at: 0 } }));
    const [bubble] = byClass(container, 'house-points');
    assert.deepEqual([words(bubble), bubble.getAttribute('aria-label').replaceAll('\u00a0', ' ')], ['+6', 'Odbierz: 6 Punktów Czasu']);
    answers['/api/house/points'] = { house: houseOf(), points: 6 };
    bubble.click();
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/points', body: {} });
    assert.equal(byClass(container, 'house-points').length, 0);
    says(page.toastBox, 'Odebrano: 6 Punktów Czasu.');
  });

  test('the attic: searched once, then it says what was there and when it can be searched again', async () => {
    const container = await open(houseOf({ level: 5 }));
    assert.ok(painted(container).includes('attic-chest'));
    spots(container, 'chest')[0].click();
    const found = { kind: 'herb', key: 'nettle', name: 'Pokrzywa', count: 12 };
    answers['/api/house/attic'] = { found, house: houseOf({ level: 5, attic: { at: Date.now() + 1e8, found } }) };
    await press(sheet, 'Przeszukaj Strych');
    says(page.toastBox, 'Na Strychu: 12 × Pokrzywa.');
    says(sheet, 'W tym tygodniu', '12 × Pokrzywa', 'Znowu przeszukasz go w poniedziałek.');
    assert.equal(buttons(sheet, 'Przeszukaj').length, 0);
    assert.ok(painted(container).includes('attic-chest-open') && !painted(container).includes('attic-chest'));
    assert.equal(spots(container, 'chest').length, 0);
    // An item, long in the bag, by its rarity.
    answers['/api/house'] = { house: houseOf({ level: 5, attic: { at: Date.now() + 1e8, found: { kind: 'item', rarity: 'rare', count: 1 } } }) };
    mounted.unmount();
    const again = await open(answers['/api/house'].house);
    roomButton(again, 'attic').click();
    says(sheet, 'Przedmiot: rzadki');
  });

  test('the Świetlica at home: the day’s visits, where one may still go, and the book its host may take entries out of', async () => {
    const book = [{ id: 5, name: 'Ala', text: 'Ładnie tu!', at: Date.now(), own: false }];
    answers['/api/house/common'] = { common: { book, visits: { today: 1, of: 2 }, made: { today: 0, of: 5 }, hosts: [{ name: 'Bolek', level: 120 }] } };
    const container = await open(houseOf({ level: 5 }));
    spots(container, 'book')[0].click();
    await settled();
    says(sheet, 'Goście u Ciebie dziś1 / 2', 'Twoje odwiedziny dziś0 / 5', 'Możesz dziś odwiedzić', 'Ładnie tu!');
    answers['/api/house/book/delete'] = { deleted: 5, text: 'Wpis usunięty.' };
    await press(sheet, 'Usuń');
    says(sheet, 'Usunąć wpis?', 'Ala: Ładnie tu!');
    await press(sheet, 'Usuń');
    assert.deepEqual(page.sent.find(({ path }) => path === '/api/house/book/delete').body, { id: 5 });
    await press(sheet, 'Bolek');
    assert.equal(globalThis.location.hash, '#/chata/Bolek');
  });

  test('the dot on the Obóz: while a guest, the Punkty Czasu, the attic, a gift or a new visitor wait, and not before', async () => {
    const { houseWaits } = await import('../src/client/state.js');
    const none = { guest: null, points: null, attic: null, gifts: null, visitors: null };
    for (const [news, now, waits] of [[null, 5, false], [none, 5, false], [{ ...none, guest: 0 }, 5, true], [{ ...none, points: 9 }, 5, false], [{ ...none, points: 9 }, 9, true], [{ ...none, visitors: 0 }, 5, true], [{ guest: 9, points: 9, attic: 0 }, 5, true], [{ ...none, look: 'carved' }, 5, false], [{ guest: 9, points: 9, attic: 9, gifts: 0 }, 5, true]]) {
      state.houseNews = news;
      assert.equal(houseWaits(now), waits, JSON.stringify([news, now]));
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
    says(sheet, 'Na ścianie: 1 z 5', 'Masz 60 trofeów. Jeszcze 40 do następnej skrzyni.');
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
    says(sheet, 'Na ścianie: 2 z 5');
    // A place with a trophy names it and takes it down.
    byClass(sheet, 'house-place')[0].click();
    says(byClass(sheet, 'house-place-said')[0], 'Trofeum 1');
    await press(sheet, 'Zdejmij');
    assert.deepEqual(page.sent.at(-1).body, { trophies: [null, 'monster-60', null, null, null] });
  });

  const visit = (more = {}) => ({ name: 'Jarzebina', own: false, level: 5, decor: 340, place: 2, likes: 128, liked: false, rooms: rooms.map(({ id, name, cost }) => ({ id, name, level: cost ? 1 : null })), looks: houseOf().looks, wall: [null, trophyOf(3), null, null, null], common: { received: false }, ...more });

  test('somebody else’s house: its Wystrój and place, no way to change it, and one heart a day', async () => {
    answers['/api/house/visit/Jarzebina'] = { visit: visit() };
    const container = await open(houseOf(), { name: 'Jarzebina' });
    assert.match(words(container), /Chata: Jarzebina.*Wystrój 340 · 2\. miejsce w rankingu/);
    assert.deepEqual([byClass(container, 'house-room').length, painted(container).includes('trophy'), painted(container).includes('attic-chest')], [0, true, true]);
    says(container, 'Do księgi gości wpisują się znajomi gospodarza i ludzie z jego gildii.');
    assert.ok(!page.sent.some(({ method }) => method === 'POST'));
    answers['/api/house/like'] = { liked: true, likes: 129 };
    await press(container, 'Podoba mi się');
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/like', body: { name: 'Jarzebina' } });
    assert.match(words(container), /Podoba Ci się129/);
  });

  // The author, 28.12.2026: „możemy też pozwolić podejrzeć Obóz/Warownię osobnym
  // przyciskiem na tym samym ekranie […] ale tylko do obejrzenia sobie”.
  test('from somebody else’s house one looks into its camp, on the board its player chose, with nothing there to tap but the way back', async () => {
    for (const [fortress, name, title] of [[false, 'Obóz', 'Obóz: Jarzebina'], [true, 'Warownia', 'Warownia: Jarzebina']]) {
      answers['/api/house/visit/Jarzebina'] = { visit: visit({ fortress }) };
      const house = await open(houseOf(), { name: 'Jarzebina' });
      await press(house, name);
      assert.equal(globalThis.location.hash, '#/chata/Jarzebina/oboz');
      mounted.unmount();
      const camp = {
        name: 'Jarzebina',
        level: 10,
        fortress,
        settlement: true,
        winter: false,
        underway: 'mine',
        buildings: [{ id: 'sawmill', name: 'Tartak', level: 12 }, { id: 'mine', name: 'Kopalnia', level: 9 }, { id: 'quarry', name: 'Kamieniołom', level: 0 }, { id: 'house', name: 'Chata', level: 5, outside: 'thatch' }],
        decorations: [{ spot: 'east', art: 'decor-well' }],
      };
      for (const [style, board] of [[null, 'camp-scene'], ['old', 'camp-board']]) {
        state.content.campBoard = content.camp.board;
        answers['/api/house/camp/Jarzebina'] = { camp: { ...camp, style } };
        const container = await open(houseOf(), { name: 'Jarzebina', camp: 'oboz' });
        delete state.content.campBoard;
        says(container, title, 'Poziom 10', 'Tartak12', 'Kopalnia9', 'Chata5');
        assert.ok(!words(container).includes('Kamieniołom'), words(container));
        assert.deepEqual([byClass(container, board).length, container.find((one) => ['A', 'BUTTON'].includes(one.tagName)).map(words)], [1, ['Powrót']], String(style));
        mounted.unmount();
      }
    }
    answers['/api/house/camp/Jarzebina'] = { error: { code: 'no_house', message: 'Tu nie stoi jeszcze Chata.' } };
    says(await open(houseOf(), { name: 'Jarzebina', camp: 'oboz' }), 'Tu nie stoi jeszcze Chata.', 'Powrót');
  });

  // The author, 28.12.2026: „przycisk "Odwiedź" z ikonką Chaty na karcie postaci i
  // taki sam w "Znajomych"”.
  test('„Odwiedź” leads there from the card of whoever has one, home from one’s own, and a card without one says so', async () => {
    const { openProfile } = await import('../src/client/profile.js');
    inCamp(3);
    const profile = { id: 9, name: 'Jarzebina', classId: 'warrior', className: 'Wojownik', appearance: 'female', level: 80, classLevel: 60, equipment: [], skills: [], heroes: [], others: [], relation: { state: 'self' } };
    const card = async (name, more) => {
      answers[`/api/profile/${name}`] = { profile: { ...profile, name, ...more } };
      await openProfile(name);
      await settled();
    };
    await card('Jarzebina', { house: { decor: 1340 } });
    says(sheet, 'Chata: Wystrój 1340');
    const [button] = buttons(sheet, 'Odwiedź');
    assert.deepEqual([button.getAttribute('aria-label'), button.find((one) => one.tagName === 'IMG')[0].getAttribute('src')], ['Odwiedź: Jarzebina', '/art/icons/house.png']);
    button.click();
    assert.deepEqual([globalThis.location.hash, sheet.open], ['#/chata/Jarzebina', false]);
    // One's own leads to where it is furnished, not to a look from outside.
    await card('Zorka', { house: { decor: 340 } });
    assert.equal(buttons(sheet, 'Odwiedź').length, 0);
    await press(sheet, 'Twoja Chata');
    assert.deepEqual([globalThis.location.hash, sheet.open], ['#/chata', false]);
    await card('Bolek', { house: null });
    says(sheet, 'Nie ma jeszcze Chaty.');
    assert.equal(buttons(sheet, 'Odwiedź').length, 0);
    // Where the game has no houses, nothing of them.
    await card('Bolek', {});
    assert.ok(!words(sheet).includes('Chat'));
  });

  test('the same „Odwiedź” stands by a friend who has a Chata, and by no other', async () => {
    const { mountFriends } = await import('../src/client/screens/friends.js');
    inCamp(3);
    state.character.features = ['community'];
    const kept = state.content;
    state.content = { ...kept, chat: { channels: [] }, community: { gift: { name: 'Upominek', claimsPerDay: 30, timePoints: 1 }, suggestions: { texts: {} } } };
    const friend = (name, house) => ({ id: name.length, characterId: name.length, name, classId: 'warrior', level: 60, classLevel: 5, status: 'offline', lastSeen: null, sentToday: false, waiting: 0, house });
    const list = async (...friends) => {
      answers['/api/friends'] = { friends, incoming: [], outgoing: [], gifts: { waiting: 0, claimedToday: 0, claimsPerDay: 30 }, max: friends.length };
      const container = globalThis.document.createElement('main');
      const shown = mountFriends(container);
      await settled();
      shown.unmount();
      return byClass(container, 'friend').map((row) => [row, byClass(row, 'friend-gift').map(words)]);
    };
    const [[one, own], [, other]] = await list(friend('Jarzebina', true), friend('Bolek', false));
    assert.deepEqual([own, other], [['Wymiana', 'Wyślij', 'Odwiedź'], ['Wymiana', 'Wyślij']]);
    await press(one, 'Odwiedź');
    assert.equal(globalThis.location.hash, '#/chata/Jarzebina');
    // As many columns as there are kinds of buttons.
    const columns = async (...friends) => (await list(...friends))[0][0].parentNode;
    assert.equal((await columns(friend('Jarzebina', true))).style.getPropertyValue('--buttons'), 3);
    assert.ok(!(await columns(friend('Bolek', false))).classList.contains('friends-list--columns'));
    state.content = kept;
  });

  // Whoever stands or walks in the house: the pictures of their walks, by their names,
  // under the canvases they are enlarged on; and a wait for the first of them.
  const drawnFrom = (picture) => picture.src ?? drawnFrom(picture.pictures[0]);
  const walkers = (container) => (byClass(container, 'house-walk')[0].pictures ?? []).map((large) => drawnFrom(large).match(/walkers\/([\w-]+)\.png/)[1]);
  const names = (container) => byClass(container, 'house-walk-name').filter((one) => !one.hidden).map(words);
  const until = async (come) => {
    for (let turn = 0; turn < 200 && !come(); turn += 1) await settled();
  };

  // The author, 28.12.2026: „postać odwiedzająca chodzi po tym domu, jej skin w trakcie
  // oglądania go”.
  test('whoever looks into a house is there himself, in the look he wears, and stands where nothing moves', async () => {
    answers['/api/house/visit/Jarzebina'] = { visit: visit() };
    inCamp(3);
    Object.assign(state.character, { classId: 'archer', appearance: 'female', evolution: { current: { id: 'druid' } }, cosmetics: { form: 'archer' } });
    const container = await open(houseOf(), { name: 'Jarzebina' });
    await until(() => walkers(container).length > 0);
    assert.deepEqual([walkers(container), names(container)], [['archer-female'], []]);
    assert.ok(!painted(container).some((art) => art.startsWith('door-open')));
    // The way to its camp is still there beside him.
    assert.equal(buttons(container, 'Obóz').length, 1);
    // A look without a walk of its own leaves the house as it is.
    mounted.unmount();
    Object.assign(state.character, { classId: 'nobody', evolution: null, cosmetics: {} });
    const alone = await open(houseOf(), { name: 'Jarzebina' });
    await settled();
    assert.deepEqual([walkers(alone), painted(alone).includes('entrance-logs')], [[], true]);
  });

  const visitor = (name, more = {}) => ({ name, level: 60, className: 'Druidka', look: { classId: 'mage', appearance: 'female', skin: null, evolution: 'druid', outfit: null, form: null }, at: Date.now() - 7_200_000, house: true, ...more });

  // „jak posiadacz sprawdza Chatę to widzi jak przechodzi raz po domu ten właśnie skin i
  // może zobaczyć też w jakimś miejscu osobnym kto go odwiedził”.
  test('the host sees who came: the faces beside the house with a dot, and behind them each in his look, when he came and the ways back to him', async () => {
    const container = await open(houseOf({ visitors: [visitor('Lubomira', { fresh: true }), visitor('Bolek', { house: false, at: Date.now() - 100_000_000 }), ...Array.from({ length: 10 }, (_, index) => visitor(`Dawny ${index}`))] }));
    const [faces] = byClass(container, 'house-visitors');
    assert.deepEqual([byClass(faces, 'house-visitors-face').length, byClass(faces, 'community-dot').length, faces.getAttribute('aria-label')], [3, 1, 'Odwiedzili Cię, ktoś nowy']);
    // The new one stands in the house, as nothing moves, with the name over the head.
    await until(() => walkers(container).length > 0);
    assert.deepEqual([walkers(container), names(container)], [['druid-female'], ['Lubomira']]);
    faces.click();
    says(sheet, 'Odwiedzili Cię');
    const rows = () => byClass(sheet, 'house-visitor');
    assert.equal(rows().length, 10);
    assert.match(words(rows()[0]), /^LubomiraDruidka · poz\. 60Nowy gość · 2 godz\. temuOdwiedź$/);
    assert.match(words(rows()[1]), /^BolekDruidka · poz\. 60wczoraj$/);
    await press(sheet, 'Pokaż kolejne (2)');
    assert.equal(rows().length, 12);
    // Seen, so without the dot.
    assert.equal(byClass(byClass(container, 'house-visitors')[0], 'community-dot').length, 0);
    await press(rows()[0], 'Odwiedź');
    assert.deepEqual([globalThis.location.hash, sheet.open], ['#/chata/Lubomira', false]);
    // Another answer of the server leaves the list as it was, and a house nobody has
    // looked into has none.
    answers['/api/house/points'] = { house: houseOf({ points: { count: 6, at: Date.now() + 1e7 } }), points: 6 };
    mounted.unmount();
    const waiting = await open(houseOf({ visitors: [visitor('Lubomira')], points: { count: 6, at: 0 } }));
    byClass(waiting, 'house-points')[0].click();
    await settled();
    assert.equal(byClass(waiting, 'house-visitors').length, 1);
    mounted.unmount();
    assert.equal(byClass(await open(houseOf({ visitors: [] })), 'house-visitors').length, 0);
  });

  test('those who came since walk through the house once, one after another, the first of the last three first, through the door that opens for them', async (context) => {
    const frames = [];
    let now = 0;
    context.mock.method(performance, 'now', () => now);
    context.mock.method(Math, 'random', () => 0);
    globalThis.requestAnimationFrame = (run) => frames.push(run);
    globalThis.cancelAnimationFrame = () => {};
    motion.setMotion('on');
    try {
      const container = await open(houseOf({ level: 5, visitors: ['Czwarty', 'Trzeci', 'Drugi', 'Pierwszy'].map((name) => visitor(name, { fresh: true })) }));
      await until(() => frames.length > 0);
      const pass = async (ms) => {
        for (let gone = 0; gone < ms; gone += 50) {
          now += 50;
          for (const run of frames.splice(0)) run(now);
        }
        await settled();
      };
      const opened = () => painted(container).includes('door-open-logs');
      // The last three of the four, 6.5 s apart; the first of all is only on the list.
      assert.deepEqual(byClass(container, 'house-walk-name').map(words), ['Drugi', 'Trzeci', 'Czwarty']);
      await pass(600);
      assert.deepEqual([names(container), opened()], [['Drugi'], true]);
      await pass(2_000);
      assert.deepEqual([names(container), opened()], [['Drugi'], false]);
      await pass(5_000);
      assert.deepEqual(names(container), ['Drugi', 'Trzeci']);
      await pass(6_000);
      assert.ok(names(container).includes('Czwarty'), names(container).join());
      // Each once, and then nobody is there.
      await pass(lengthOf(wayThrough(content.house.rooms.map(({ id }) => id), { leaves: true, random: () => 0 })));
      assert.deepEqual([walkers(container), byClass(container, 'house-walk-name').length, opened(), frames.length], [[], 0, false, 0]);
    } finally {
      motion.setMotion('off');
      mounted.unmount();
      delete globalThis.requestAnimationFrame;
      delete globalThis.cancelAnimationFrame;
    }
  });

  test('a house that receives the visitor: the visit counts by itself, and the book takes an entry once the chat’s rules are accepted', async () => {
    const common = { received: true, counts: true, book: [], signs: true, length: 140 };
    answers['/api/house/visit/Jarzebina'] = { visit: visit({ common }) };
    answers['/api/house/visit'] = { counted: true, points: 1 };
    const container = await open(houseOf(), { name: 'Jarzebina' });
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/house/visit', body: { name: 'Jarzebina' } });
    says(page.toastBox, 'Za odwiedziny oboje dostajecie Punkt Czasu.');
    says(container, 'Twój wpis na dziś', '0 / 140', 'Nikt się tu jeszcze nie wpisał.');
    const field = () => container.find((one) => one.tagName === 'TEXTAREA')[0];
    const type = (value) => {
      field().value = value;
      for (const listener of field().listeners.input) listener({ target: field(), currentTarget: field() });
    };
    assert.equal(buttons(container, 'Wpisz się')[0].disabled, true);
    type('Ładnie tu!');
    says(container, '10 / 140');
    answers['/api/house/book'] = { error: { code: 'rules', message: 'Najpierw zaakceptuj zasady czatu.' } };
    await press(container, 'Wpisz się');
    says(sheet, 'W księdze gości obowiązują te same zasady co na czacie.');
    await press(sheet, 'Akceptuję zasady czatu');
    // What was typed is still there.
    assert.equal(field().value, 'Ładnie tu!');
    answers['/api/house/book'] = { book: [{ id: 9, name: 'Zorka', text: 'Ładnie tu!', at: Date.now(), own: true }], signs: false };
    await press(container, 'Wpisz się');
    assert.deepEqual(page.sent.at(-1).body, { name: 'Jarzebina', text: 'Ładnie tu!' });
    assert.deepEqual([field(), byClass(container, 'house-entry').length, buttons(container, 'Zgłoś').length, buttons(container, 'Usuń').length], [undefined, 1, 0, 1]);
    // Another's entry goes to the moderation.
    answers['/api/house/visit/Jarzebina'] = { visit: visit({ common: { ...common, counts: false, signs: false, book: [{ id: 4, name: 'Bolek', text: 'Psst', at: 1, own: false }] } }) };
    mounted.unmount();
    const again = await open(houseOf(), { name: 'Jarzebina' });
    await press(again, 'Zgłoś');
    await press(sheet, 'Zgłoś moderacji');
    assert.deepEqual(page.sent.find(({ path }) => path === '/api/chat/report').body, { messageId: 4 });
  });
});
