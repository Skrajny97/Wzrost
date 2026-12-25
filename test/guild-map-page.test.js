// The Mapa za Bramą on its page (guild-map.js, guild-map-plan.js in
// src/client): where the places stand, what waits comes first by itself,
// the seat taken with a vote, everybody who went in the own five on its way,
// Sunday's two seats said plainly, the trip that brought nothing told once, and
// a guild's chest left to one without a guild. On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { mapPlan, roadPath } from '../src/client/guild-map-plan.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { texts: own } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8')).map;
const texts = { ...own, title: 'Brama Wypraw', hours: '4 h', opening: { opened: 'Skrzynia otwarta', gold: '{gold} złota', notInBag: '', gift: own.giftNew, gifts: own.giftNewOf, round: own.giftRound, title: own.giftTitleNew } };
const NOW = Date.UTC(2027, 0, 13, 9);

let mountGuildMap;
let state;
let sheet;
let answers;
const saved = {};
const kept = new Map();
const body = () => globalThis.document.body;
const named = (root, className) => root.find((node) => node.classList.contains(className));
const words = (root, className) => named(root, className).map((node) => node.textContent);

const place = (id, over = {}) => ({
  id,
  row: Math.floor((id - 1) / 2),
  road: (id - 1) % 2,
  after: id > 2 ? id - 2 : null,
  state: 'open',
  opened: false,
  kind: 'bridge',
  kind: 'bridge',
  name: `Miejsce ${id}`,
  band: 0,
  levels: 'poz. 40–45',
  own: true,
  danger: 'zagrożenie niskie',
  monsterId: 'wolf',
  deeds: { guild: { name: 'Naprawić most', text: 'Otworzy się dalsza droga.', done: 0, need: 2 }, chest: { name: 'Przeszukać brzeg', text: 'Każdy z drużyny dostanie drugą skrzynię.', done: 0, need: 1 } },
  seat: { can: true, why: null },
  ...over,
});
const person = (name, over = {}) => ({ name, level: 40, classId: 'warrior', appearance: 'female', own: false, vote: 'guild', ...over });
const five = (over = {}) => ({ id: 9, place: 1, name: 'Miejsce 1', band: 0, state: 'waiting', people: [person('Bogna')], own: false, vote: null, canVote: false, leavesBy: NOW + 3600000, backAt: null, won: null, deed: null, did: null, opened: false, ...over });
// The road of the great chests' gifts for who has opened `opened` of them.
const rarity = { legendary: '#e0a03c', mythic: '#e0506a', divine: '#ffffff' };
const item = (id) => ({ rarity: id, name: texts.giftItems[id], color: rarity[id], look: 'sword' });
const road = (opened) => ({
  opened,
  gifts: [
    { chests: 1, item: null, ornaments: [{ id: 'bg-expedition', kind: 'background', name: 'Za Bramą', description: '' }], titles: [] },
    { chests: 3, item: item('legendary'), ornaments: [], titles: [] },
    { chests: 5, item: item('legendary'), ornaments: [{ id: 'aura-expedition', kind: 'aura', name: 'Aura Wypraw', description: '' }], titles: [] },
    { chests: 50, item: item('divine'), ornaments: [], titles: ['Strażniczka Bramy'] },
  ],
});
const view = (over = {}, rest = {}) => ({
  map: {
    week: '2027-01-11',
    day: 2,
    starts: 0,
    land: { id: 'black-bog', name: 'Czarne Bagno', board: null },
    roads: 2,
    band: 0,
    bands: [{ from: 40, to: 45 }],
    advice: 1,
    places: [place(1), place(2, { own: false, seat: { can: false, why: null } }), place(3, { state: 'near', seat: { can: false, why: texts.errors.shut } }), { id: 4, row: 1, road: 1, after: 2, state: 'fog', opened: false }],
    heart: { reached: false, weaker: 0, doors: [{ id: 100, band: 0, levels: 'poz. 40–45', fallen: false, own: true, monsterId: 'wolf', seat: { can: false, why: texts.errors.heartShut } }], great: 'Wielka skrzynia dla każdego w gildii: 900 złota.', short: false, danger: 'zagrożenie duże' },
    fives: [],
    seats: { place: false, door: false },
    leavesBy: NOW + 7200000,
    doorBy: null,
    midnight: NOW + 7200000,
    ...over,
  },
  holds: 'W skrzyni dla każdego: 400 złota.',
  chests: [],
  road: road(0),
  texts,
  ...rest,
});

before(async () => {
  await page.ready;
  for (const name of ['HTMLElement', 'SVGElement', 'localStorage', 'Image']) saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.document.createElementNS ??= (_, tag) => globalThis.document.createElement(tag);
  globalThis.window.removeEventListener ??= () => {};
  globalThis.Image = function Image() {
    const image = globalThis.document.createElement('img');
    image.decode = async () => {};
    return image;
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) } });
  sheet = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [sheet]);
  globalThis.fetch = async (path, { method, body: sent }) => {
    page.sent.push({ method, path, body: sent ? JSON.parse(sent) : null });
    return new Response(JSON.stringify(answers[`${method} ${path}`] ?? {}), { status: 200 });
  };
  ({ mountGuildMap } = await import('../src/client/guild-map.js'));
  ({ state } = await import('../src/client/state.js'));
});
after(() => {
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete globalThis[name];
    else Object.defineProperty(globalThis, name, value);
  }
});
beforeEach(() => {
  page.sent.length = 0;
  answers = {};
  kept.clear();
  sheet.open = false;
  sheet.replaceChildren();
  body().replaceChildren(sheet);
});

async function mounted(answer) {
  answers['GET /api/guild/map'] = answer;
  const container = globalThis.document.createElement('main');
  body().append(container);
  const map = mountGuildMap(container);
  await settled();
  return { container, map, title: () => words(container, 'gate-name')[0], lines: () => words(container, 'gate-line'), buttons: () => named(container, 'button--system').map((node) => node.textContent) };
}

test('on a phone the roads go up and on a wide screen to the right, all on the picture', () => {
  for (const wide of [false, true]) {
    for (const roads of [1, 2, 3, 4]) {
      const plan = mapPlan({ roads, rows: 3, wide });
      const along = wide ? 'x' : 'y';
      const way = [plan.gate, ...[0, 1, 2].map((row) => plan.spot(0, row)), plan.heart].map((at) => at[along]);
      const sorted = [...way].sort((a, b) => (wide ? a - b : b - a));
      assert.deepEqual(way, sorted);
      const spots = Array.from({ length: roads * 3 }, (_, index) => plan.spot(index % roads, Math.floor(index / roads)));
      for (const { x, y } of spots) assert.ok(x >= 8 && x <= 92 && y >= 4 && y <= 92, `${roads} ${wide}: ${x} ${y}`);
      // No two of them on one another: a place takes 11 hundredths of a phone's width, and 14 of its height.
      for (const [index, one] of spots.entries()) for (const other of spots.slice(index + 1)) assert.ok(Math.abs(one.x - other.x) > 11 || Math.abs(one.y - other.y) > 14, `${roads} ${wide}`);
    }
  }
  assert.match(roadPath({ x: 0, y: 0 }, { x: 10, y: 20 }, 1), /^M0\.0 0\.0Q.+ 10\.0 20\.0$/);
});

test('first comes the place where one helps most, and the others say what holds them', async () => {
  const { container, map, title, lines, buttons } = await mounted(view());
  assert.equal(title(), 'Miejsce 1');
  assert.deepEqual(lines(), ['poz. 40–45 · 4 h · zagrożenie niskie', 'Do zrobienia: naprawić most (0 z 2)']);
  assert.deepEqual(buttons(), [texts.seat]);
  // Which day of the week's map it is, for who listens to the page.
  assert.equal(named(container, 'gmap-spots')[0].getAttribute('aria-label'), texts.sub.replace('{day}', '3'));
  // A place in the fog has no name, a near one says which opens it.
  const places = named(container, 'gmap-layer--tall')[0].find((node) => node.classList.contains('gmap-place'));
  assert.deepEqual(places.map((node) => node.getAttribute('aria-label').split(',')[0]), ['Miejsce 1', 'Miejsce 2', 'Miejsce 3', texts.states.fog, texts.heart]);
  places[2].click();
  assert.equal(title(), 'Miejsce 3');
  assert.ok(lines()[1].includes('Miejsce 1'), lines()[1]);
  assert.deepEqual(buttons(), []);
  places[3].click();
  assert.deepEqual(lines(), [texts.inFog]);
  map.unmount();
  assert.equal(named(container, 'guild-map').length, 0);
});

test('a chest that waits comes before everything, then the five of now', async () => {
  const mine = five({ own: true, state: 'road', backAt: Date.now() + 3600000, people: [person('Ada', { own: true })] });
  const chest = { five: 3, place: 2, name: 'Miejsce 2', second: true, until: null };
  const { title, buttons, map } = await mounted(view({ fives: [mine] }, { chests: [chest] }));
  assert.equal(title(), texts.chestTwo.replace('{place}', 'Miejsce 2'));
  assert.deepEqual(buttons(), [texts.claimTwo]);
  map.unmount();
  const next = await mounted(view({ fives: [mine] }));
  assert.equal(next.title(), 'Miejsce 1');
  assert.deepEqual(next.buttons(), [texts.mine]);
  next.map.unmount();
});

test('a seat is taken with the vote chosen on the sheet', async () => {
  const { map, title, container, buttons } = await mounted(view({ fives: [five()] }));
  named(container, 'button--system')[0].click();
  assert.equal(sheet.open, true);
  assert.deepEqual(words(sheet, 'gmap-chair-name'), ['Bogna', texts.free, texts.free, texts.free, texts.free]);
  const deeds = () => named(sheet, 'gmap-deed');
  assert.deepEqual(deeds().map((node) => node.getAttribute('aria-checked')), ['true', 'false']);
  deeds()[1].click();
  await settled();
  assert.deepEqual(deeds().map((node) => node.getAttribute('aria-checked')), ['false', 'true']);
  answers['POST /api/guild/map/seat'] = view({ fives: [five({ own: true, vote: 'chest', canVote: true, people: [person('Bogna'), person('Ada', { own: true, vote: 'chest' })] })], seats: { place: true, door: false } });
  named(sheet, 'button--system')[0].click();
  await settled();
  assert.deepEqual(page.sent.find((one) => one.path.endsWith('/seat')).body, { place: 1, vote: 'chest' });
  // The same sheet now shows its own five, with the seat to give back.
  assert.deepEqual(words(sheet, 'gmap-chair-name').slice(0, 2), ['Bogna', 'Ada']);
  assert.equal(named(sheet, 'button--system').length, 0);
  assert.deepEqual(words(sheet, 'gate-link'), [texts.leave]);
  assert.equal(title(), 'Miejsce 1');
  assert.deepEqual(buttons(), [texts.mine]);
  map.unmount();
});

// As on an exploration (scenes.js walkScene; the author, 25.12.2026).
describe('the own five on its way', () => {
  const animations = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8'));
  const look = { level: 40, classId: 'warrior', appearance: 'male', skin: null, evolution: null, outfit: null, form: null, mount: 'steed', mountSkin: null, aura: null, trail: null, pets: [] };
  const mate = (name, over) => ({ role: 'companion', name, classId: 'mage', appearance: 'female', form: null, ...over });
  const crew = [
    { ...look, role: 'seat', name: 'Bogna' },
    { role: 'seat', name: 'Ada', level: 41, own: true, classId: 'cleric', appearance: 'female' },
    { ...look, role: 'echo', name: 'Cis', level: 39, mount: null },
    mate('Dobrawa', { rides: true }),
    mate('Mirek', { classId: 'archer', appearance: 'male', rides: false }),
  ];
  const mine = (over = {}) => five({ own: true, state: 'road', canVote: true, backAt: Date.now() + 3600000, people: [person('Bogna'), person('Ada', { own: true, vote: 'chest' })], way: { areaId: 'boar-thicket', crew }, ...over });
  let was;
  beforeEach(() => {
    was = { content: state.content, character: state.character };
    state.content = { ...was.content, animations: { ...animations, moments: { firstSeconds: [0, 0], seconds: [0, 0] } } };
    state.character = { ...was.character, classId: 'cleric', appearance: 'female', skin: null, evolution: null, mount: { id: 'horse' }, cosmetics: {} };
  });
  afterEach(() => Object.assign(state, was));
  const free = (root) => named(root, 'gmap-face--free').length + named(root, 'gmap-chair--free').length;

  test('everybody in it goes side by side under the map, and nowhere else', async () => {
    const theirs = five({ id: 10, place: 2, state: 'road', backAt: Date.now() + 3600000 });
    const { container, map, lines } = await mounted(view({ fives: [mine(), theirs] }));
    const scenes = () => named(container, 'scene-walk').length;
    // The character ahead, then the others in the order they went.
    assert.deepEqual([scenes(), named(container, 'scene-member').map((holder) => holder.querySelector('.scene-ride') !== null)], [1, [true, true, false, true, false]]);
    // It stands between the map and the words of the five.
    const [card] = named(container, 'gmap-card');
    assert.deepEqual(card.children.map((node) => node.className), ['gmap-land', 'gmap-way', 'gmap-info']);
    assert.match(lines()[0], /w drodze/);
    assert.ok(card.classList.contains('gmap-card--away'));
    // Another place picked: no scene, but the map stays as high.
    named(card, 'gmap-place')[1].click();
    assert.equal(scenes(), 0);
    assert.ok(named(container, 'gmap-card')[0].classList.contains('gmap-card--away'));
    map.unmount();
  });

  test('the faces and its window show everybody who went, and no free seat', async () => {
    const { container, map } = await mounted(view({ fives: [mine()] }));
    const [head] = named(container, 'gmap-head');
    assert.deepEqual(named(head, 'gmap-face').map((node) => node.classList.contains('gmap-face--own')), [false, true, false, false, false]);
    // Of a companion's bust a small circle would hold only the nose.
    const mates = (root) => named(root, 'gmap-face').slice(3, 5).map((node) => named(node, 'sprite--face')[0].getAttribute('src'));
    assert.deepEqual(mates(head), ['/art/companion-portraits/mage-female.png', '/art/companion-portraits/archer-male.png']);
    named(container, 'button--system')[0].click();
    assert.deepEqual(mates(sheet), ['/art/companions/mage-female.png', '/art/companions/archer-male.png']);
    assert.deepEqual(words(sheet, 'gmap-chair-name'), ['Bogna', 'Ada', 'Cis', 'Dobrawa', 'Mirek']);
    assert.deepEqual(words(sheet, 'gmap-chair-level'), ['40', '41', `39 · ${texts.echo}`, texts.companion, texts.companion]);
    assert.deepEqual([free(container), free(sheet)], [0, 0]);
    // Only those who sat down have a vote.
    assert.deepEqual(named(sheet, 'gmap-deed').map((deed) => named(deed, 'gmap-face').length), [1, 1]);
    map.unmount();
  });

  test('of three who went there are three, with no seat to take', async () => {
    const { container, map } = await mounted(view({ fives: [mine({ way: { areaId: 'boar-thicket', crew: crew.slice(0, 3) } })] }));
    named(container, 'button--system')[0].click();
    assert.deepEqual([named(container, 'scene-member').length, named(named(container, 'gmap-head')[0], 'gmap-face').length, words(sheet, 'gmap-chair-name').length, free(sheet)], [3, 3, 3, 0]);
    map.unmount();
  });

  // So also on its way when a server of before, which does not say who went,
  // still answers a new page.
  test('while it waits the free seats are free, and there is no scene', async () => {
    for (const over of [{ state: 'waiting', backAt: null }, {}]) {
      const { container, map } = await mounted(view({ fives: [mine({ way: undefined, ...over })] }));
      assert.equal(named(container, 'scene-walk').length, 0);
      assert.equal(named(container, 'gmap-card')[0].classList.contains('gmap-card--away'), false);
      assert.equal(free(container), 3);
      named(container, 'button--system')[0].click();
      assert.deepEqual(words(sheet, 'gmap-chair-name'), ['Bogna', 'Ada', texts.free, texts.free, texts.free]);
      map.unmount();
    }
  });
});

test('on Sunday the two seats are said plainly, whatever of them is left', async () => {
  const door = (over) => ({ id: 100, band: 0, levels: 'poz. 40–45', fallen: false, own: true, monsterId: 'wolf', seat: { can: true, why: null }, ...over });
  const sundayOf = (over, doors, reached = true) => ({ day: 6, doorBy: NOW + 7200000, advice: 100, heart: { ...view().map.heart, reached, doors }, ...over });
  const seats = (root) => words(root, 'gmap-seat');
  const open = await mounted(view(sundayOf({}, [door(), door({ id: 101, own: false })])));
  assert.equal(open.container.find((node) => node.classList.contains('gmap-sunday'))[0].children[0].textContent, texts.sundayLine);
  assert.deepEqual(seats(open.container), [`${texts.sundayPlace}${texts.seatFree}`, `${texts.sundayDoor}${texts.seatFree}`]);
  assert.equal(open.title(), texts.heart);
  assert.deepEqual(open.buttons(), [texts.seat]);
  open.map.unmount();
  const shut = await mounted(view(sundayOf({ advice: 1, seats: { place: true, door: false } }, [door({ seat: { can: false, why: texts.errors.heartShut } })], false)));
  assert.deepEqual(seats(shut.container), [`${texts.sundayPlace}${texts.seatTaken}`, `${texts.sundayDoor}${texts.seatShut}`]);
  shut.map.unmount();
  const down = await mounted(view(sundayOf({}, [door({ fallen: true, seat: { can: false, why: texts.errors.doorFell } }), door({ id: 101, own: false })])));
  assert.equal(seats(down.container)[1], `${texts.sundayDoor}${texts.states.fallen}`);
  down.map.unmount();
  const done = await mounted(view(sundayOf({}, [door({ fallen: true, seat: { can: false, why: texts.errors.doorFell } })])));
  assert.equal(named(done.container, 'gmap-sunday').length, 0);
  done.map.unmount();
});

test('a trip that brought nothing is told until another place is looked at', async () => {
  const lost = five({ own: true, state: 'home', won: false, backAt: NOW - 3600000 });
  const { container, map, title, lines } = await mounted(view({ fives: [lost], places: [place(1), place(2), place(3)], advice: 2 }));
  assert.equal(title(), 'Miejsce 1');
  assert.deepEqual(lines(), [texts.lostLine]);
  assert.ok(words(container, 'gate-link').includes(texts.watch));
  named(container, 'gmap-place')[1].click();
  assert.equal(title(), 'Miejsce 2');
  map.unmount();
  const again = await mounted(view({ fives: [lost], places: [place(1), place(2), place(3)], advice: 2 }));
  assert.equal(again.title(), 'Miejsce 2');
  again.map.unmount();
});

test('the Kronika tells whose choice it was, and when nothing else was left', async () => {
  const home = (id, over) => five({ id, state: 'home', won: true, deed: 'guild', did: 'Naprawić most', swapped: false, backAt: NOW - id * 3600000, ...over });
  const { container, map } = await mounted(view({ fives: [home(1, { own: true }), home(2), home(3, { own: true, swapped: true }), home(4, { won: false, deed: null, did: null })] }));
  named(container, 'gate-link').find((node) => node.textContent === texts.chronicle).click();
  const lines = words(sheet, 'gmap-chronicle-line');
  assert.deepEqual(lines.map((line) => line.split(' · ').slice(1, -1).join()), ['Wasz wybór: naprawić most', 'Wybór drużyny: naprawić most', 'Zostało już tylko jedno: naprawić most', '']);
  map.unmount();
});

test('without a guild the rules stand there, and a chest that still waits', async () => {
  const { container, map, title, buttons } = await mounted({ map: null, holds: null, chests: [{ five: 3, place: 1, name: 'Miejsce 1', second: false, until: null }], road: road(0), texts, noGuild: texts.errors.noGuild });
  assert.ok(container.textContent.includes(texts.errors.noGuild));
  assert.equal(title(), texts.chestFrom.replace('{place}', 'Miejsce 1'));
  assert.deepEqual(buttons(), [texts.claim]);
  map.unmount();
});

test('the Łupy show the next gift of the great chests and how far it is, and a tile tapped shows its own', async () => {
  const { container, map } = await mounted(view({}, { road: road(3) }));
  named(container, 'gate-link').find((node) => node.textContent === texts.loot).click();
  const tiles = named(sheet, 'great-tile');
  const card = () => named(sheet, 'great-next')[0].textContent;
  const pressed = () => tiles.map((tile) => tile.getAttribute('aria-pressed'));
  assert.deepEqual(tiles.map((tile) => tile.children.at(-1).textContent), ['1', '3', '5', '50']);
  // The fifth is next: the aura and an item; those behind are ticked.
  assert.deepEqual(pressed(), ['false', 'false', 'true', 'false']);
  assert.equal(named(sheet, 'great-check').length, 2);
  for (const words of ['Następna nagroda: 5. skrzynia', 'Aura Wypraw', 'Losowy legendarny przedmiot', '3 z 5']) assert.ok(card().includes(words), card());
  assert.equal(tiles[0].getAttribute('aria-label'), '1. wielka skrzynia: Za Bramą, odebrane');
  assert.equal(tiles[2].getAttribute('aria-label'), '5. wielka skrzynia: Aura Wypraw, Losowy legendarny przedmiot');
  tiles[3].click();
  assert.deepEqual(pressed(), ['false', 'false', 'false', 'true']);
  for (const words of ['50. wielka skrzynia', 'Losowy boski przedmiot', 'Tytuł: Strażniczka Bramy', '3 z 50']) assert.ok(card().includes(words), card());
  tiles[0].click();
  assert.ok(card().includes('Za Bramą') && card().includes(texts.giftTaken) && !card().includes(' z '), card());
  map.unmount();
});

test("a great chest of a round number has its card: the number, its item, the ornament and the title", async () => {
  const { setMotion } = await import('../src/client/motion.js');
  setMotion('off');
  const chest = { week: '2027-01-11', great: true, name: texts.greatChest, until: null };
  const own = { id: 7, name: 'Gończe Berło', color: '#9a6ad0', rarityName: 'epicki', base: 'sword' };
  const gift = { id: 8, name: 'Zaćmiona Księga', color: rarity.divine, rarityName: 'boski', base: 'tome' };
  const before = view({}, { chests: [chest], road: road(49) });
  const { container, map } = await mounted(before);
  const character = { ...state.character, simpleMode: false, bag: [own, gift], equipment: {}, crafting: { materials: [] }, features: [], tutorial: null, position: null, serverTime: Date.now() };
  const held = { gold: 900, items: [own, gift], materials: [], great: true, week: chest.week, gifts: [{ id: 'aura-expedition', kind: 'aura', name: 'Aura Wypraw' }], round: { chests: 50, item: 8, titles: ['Strażniczka Bramy'] } };
  answers['POST /api/guild/map/claim'] = { chest: held, character, ...view({}, { road: road(50) }) };
  named(container, 'gate-link').find((node) => node.textContent === texts.loot).click();
  named(sheet, 'gmap-list')[0].find((node) => node.tagName?.toLowerCase() === 'button')[0].click();
  await settled();
  await settled();
  const [card] = named(sheet, 'gate-round');
  assert.ok(card, sheet.textContent);
  for (const words of ['To Twoja 50. wielka skrzynia!', gift.name, 'Aura Wypraw. Założysz ją w Sklepie Systemu.', 'Nowy tytuł: Strażniczka Bramy.']) assert.ok(card.textContent.includes(words), card.textContent);
  assert.ok(!card.textContent.includes(own.name));
  // The chest's own item keeps its place above, once.
  assert.deepEqual(words(sheet, 'gate-item'), [own.name, gift.name]);
  // Its item lies on the card alone.
  assert.equal(named(card, 'slot').length, 1);
  assert.equal(named(sheet, 'slot').length, 2);
  setMotion('on');
  map.unmount();
});
