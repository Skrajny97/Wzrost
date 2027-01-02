// The new board of the Obóz and the Warownia (src/client/camp-board.js, its plan
// and pictures, CAMP_BOARD; DECISIONS.md, „Nowa plansza Obozu i Warowni”): that
// every building of the game stands on it at every level, that every decoration a
// player may own has a place there (the author, 27.12.2026: „No i trzeba pamiętać
// tutaj też o rozmieszczeniu wszystkich istniejących już Ozdób”), in summer, in
// winter and in the look of the whole camp, and that nothing covers a name. Then the
// camp's screen with it (src/client/screens/camp.js), on just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';

import { CAMP } from '../src/client/camp-board-plan.js';
import { buildContent } from '../src/engine/content.js';
import enBuildings from '../data/en/buildings.json' with { type: 'json' };
import enHouse from '../data/en/house.json' with { type: 'json' };
import { loadData } from '../tools/validate-data.mjs';
import { drawnPage } from './helpers/drawn-page.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const data = loadData();
const content = buildContent(data);
const ART = new URL('../src/client/art/camp-board/', import.meta.url);
const sizeOf = (name) => {
  const file = readFileSync(new URL(`${name}.png`, ART));
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
};
const LOOKS = [
  { skin: 'own', winter: false, named: (name) => name },
  { skin: 'own', winter: true, named: (name) => `${name}-snow` },
  ...Object.keys(CAMP.skins)
    .filter((skin) => skin !== 'own')
    .map((skin) => ({ skin, winter: false, named: (name) => `${skin}-${name}` })),
];
const buildings = [...content.buildings, content.house.building];
// The looks the whole house has from outside, but the plain one.
const OUTSIDE = content.house.slots.find((slot) => !slot.room).looks.slice(1).map((look) => look.id);
const topOf = (building) => building.beyond?.maxLevel ?? building.maxLevel;
const decorations = Object.entries(content.winter.decorations);

const page = narratorPage();
let board;
let fitBoard;
before(async () => {
  await page.ready;
  board = await import('../src/client/camp-board.js');
  ({ fitBoard } = await import('../src/client/pixel-scene.js'));
});

describe('what the camp’s new board is drawn from', () => {
  test('every picture is there in each look of the camp, as large as the plan says, and none for nothing', () => {
    const known = new Set(['style-plain', ...Object.values(content.cosmeticsById).filter((item) => item.kind === 'campStyle').map((item) => `style-${item.look}`)]);
    const drawn = (name, size) => {
      known.add(name);
      assert.deepEqual(sizeOf(name), size, name);
    };
    for (const { skin, named } of LOOKS) {
      const plan = CAMP.skins[skin];
      for (const [at, ground] of CAMP.grounds.entries()) drawn(named(ground), [CAMP.width, at < CAMP.grounds.length - 1 ? CAMP.heights.camp : CAMP.heights.fortress]);
      for (const [id, looks] of Object.entries(plan.looks)) {
        looks.forEach((box, look) => {
          if (box) drawn(named(look === 0 ? 'plot' : `${id}-${look}`), box.slice(2, 4));
        });
      }
      for (const [at, size] of plan.scaffolds.entries()) drawn(named(`scaffold-${at + 1}`), size);
      for (const [name, , , ...size] of Object.values(plan.decorations).flat()) drawn(named(name), size);
      const prefix = skin === 'own' ? '' : `${skin}-`;
      drawn(`${prefix}string`, plan.string.slice(2));
      drawn(`${prefix}lights`, plan.lights.slice(2));
    }
    // The house in each of its looks from outside, wherever it is drawn plain.
    assert.deepEqual(CAMP.outside, OUTSIDE);
    for (const outside of OUTSIDE) {
      for (const { skin, named } of LOOKS) {
        CAMP.skins[skin].looks.house.slice(1).forEach(([, , ...size], at) => drawn(named(`house-${at + 1}-${outside}`), size.slice(0, 2)));
      }
    }
    assert.deepEqual(readdirSync(ART).map((file) => file.replace(/\.png$/, '')).sort(), [...known].sort());
  });

  // A rule of the author for every building of the camp, 28.12.2026: „Tylko jeszcze
  // wersja pod Obóz przyszłości i Stary Obóz są potrzebne i trzeba te zasadę dopisać pod
  // każdy budynek Obozu jak coś się z zewnątrz ma zmieniać”.
  test('what changes on a building from outside is drawn on every board of the camp: the new one, the camp of the future and the old one, at every level', () => {
    const changed = readdirSync(ART)
      .map((file) => file.replace(/\.png$/, ''))
      .filter((name) => !name.endsWith('-snow') && buildings.some(({ id }) => new RegExp(`^${id}-\\d+-[a-z]`).test(name)));
    const levels = Array.from({ length: content.house.building.maxLevel }, (_, at) => at + 1);
    assert.deepEqual(changed.filter((name) => name.startsWith('house-')).sort(), levels.flatMap((level) => OUTSIDE.map((look) => `house-${level}-${look}`)).sort());
    for (const name of changed) {
      const plain = /^.*?-\d+/.exec(name)[0];
      // Each in the box of the plain one, so that it stands where that one does.
      for (const { named } of LOOKS) assert.deepEqual(sizeOf(named(name)), sizeOf(named(plain)), named(name));
      assert.deepEqual(sizeOf(`../camp/${name}`), sizeOf(`../camp/${plain}`), `${name} on the old board`);
    }
  });

  test('every building of the game has its place, an empty one too, and a look for each of its levels', async () => {
    const { buildingTier } = await import('../src/client/camp-art.js');
    for (const building of buildings) {
      const looks = building.id === 'house' ? building.maxLevel : building.looks ? Math.max(...building.looks) : buildingTier(topOf(building));
      for (const { looks: drawn } of Object.values(CAMP.skins)) assert.equal(drawn[building.id]?.filter(Boolean).length, looks + 1, building.id);
    }
    for (const plan of Object.values(CAMP.skins)) {
      for (const id of ['chest', 'collector', 'cornerstone']) assert.deepEqual([plan.looks[id][0], plan.looks[id].length], [null, 2], id);
      assert.equal(plan.fires.length, plan.looks.campfire.length - 1);
    }
  });

  test('every decoration has a place of its own there, and a name for it', () => {
    for (const [id, { art }] of decorations) {
      for (const plan of Object.values(CAMP.skins)) assert.ok(plan.decorations[art]?.length > 0, id);
      assert.ok(content.camp.board.places[id], id);
    }
    assert.equal(new Set(Object.values(content.camp.board.places)).size, decorations.length);
  });

  // By the drawings' own boxes and the longest names there are, about 8.4 of the
  // drawing's columns to a letter at the letters' size on a phone 360 px wide.
  test('no decoration meets a building or a name in any look of the Obóz and of the Warownia, nor one name another, in both languages', () => {
    const PLATE = { column: 8.4, sides: 14, rows: 28, under: 2 };
    const namesIn = {
      pl: (building) => (building.id === content.house.hall.id ? content.house.hall.name : building.name),
      en: (building) => (building.id === content.house.hall.id ? enHouse.hall.name : building.id === 'house' ? enHouse.building.name : enBuildings[building.id].name),
    };
    const meet = ([x, y, wide, high], [left, top, columns, rows]) => x < left + columns && left < x + wide && y < top + rows && top < y + high;
    // The Warownia's own stand in it alone, and many of the camp's elsewhere than in the camp.
    const shapes = Object.entries(CAMP.skins).flatMap(([skin, plan]) => [false, true].map((fortress) => [`${skin}${fortress ? ', the Warownia' : ''}`, plan, fortress]));
    for (const [skin, plan, fortress] of shapes) {
      const boxes = Object.entries(plan.looks).filter(([id]) => fortress || !buildings.find((one) => one.id === id)?.fortress).flatMap(([id, looks]) => {
        const [across, down] = (fortress && CAMP.stronghold[id]) || [0, 0];
        return looks.map((box, look) => box && { id, look, box: [box[0] + across, box[1] + down, box[2], box[3]] }).filter(Boolean);
      });
      const parts = Object.values(plan.decorations).flat();
      for (const nameOf of Object.values(namesIn)) {
        const plates = boxes.flatMap(({ id, look, box: [x, y, wide, high] }) => {
          const building = buildings.find((one) => one.id === id);
          if (!building) return [];
          const text = `${nameOf(building)}${look === 0 ? '' : ` ${topOf(building)}`}`;
          const columns = text.length * PLATE.column + PLATE.sides;
          return [{ id, look, box: [x + Math.floor(wide / 2) - columns / 2, y + high + PLATE.under, columns, PLATE.rows] }];
        });
        for (const [name, ...box] of parts) for (const plate of plates) assert.ok(!meet(box, plate.box), `${skin}: ${name} under the name of ${plate.id}`);
        for (const one of plates) for (const other of plates) assert.ok(one.id >= other.id || !meet(one.box, other.box), `${skin}: the names of ${one.id} and ${other.id}`);
      }
      // What stands by the fire, the string over it and the podłaźniczka, is its own.
      for (const [name, ...box] of parts) for (const { id, look, box: other } of boxes) assert.ok(id === 'campfire' || !meet(box, other), `${skin}: ${name} and ${id}-${look}`);
      parts.forEach(([name, ...box], at) => parts.slice(at + 1).forEach(([other, ...second]) => assert.ok(!meet(box, second), `${skin}: ${name} and ${other}`)));
    }
  });
});

describe('the order of the buildings', () => {
  // The author, 29.12.2026: „budynki w które trzeba klikać, poza zasobowymi - powinny byc na gorze planszy, by nie trzeba byly scrollować / pasywne mogłyby być niżej”.
  const foot = (fortress, id) => {
    const [, y, , rows] = board.boxOf({ level: 10, fortress, style: null }, { id, level: 10 });
    return y + rows;
  };
  const feet = (fortress, ids) => ids.map((id) => foot(fortress, id));
  const ALONE = ['midas-lake', 'sawmill', 'quarry', 'mine', 'loot-shed'];

  test('in the Warownia what one comes to tap every day fills the rows seen without scrolling, over all the rest', () => {
    const daily = feet(true, ['chest', 'house', 'training-yard', 'system-altar', 'greenhouse', 'armory', 'quarters', 'watchtower']);
    const less = feet(true, ['craft-table', 'anvil', 'scrap-bench']);
    const alone = feet(true, [...ALONE, 'trophy-hall', 'shrine']);
    assert.ok(Math.max(...daily) <= 502 && Math.max(...daily) < Math.min(...less));
    assert.ok(Math.max(...less) <= Math.min(...alone), `${less} | ${alone}`);
  });

  test('in the Obóz the ones to tap stand over those that work by themselves, the chest in the middle of the top row', () => {
    const tapped = feet(false, ['chest', 'house', 'craft-table', 'anvil', 'scrap-bench', 'quarters']);
    assert.ok(Math.max(...tapped) < Math.min(...feet(false, ALONE)));
    for (const fortress of [false, true]) assert.equal(foot(fortress, 'chest'), Math.min(...tapped));
  });
});

describe('how a camp is painted', () => {
  const standing = (level, more = {}) => ({ ...more, level });
  const camp = (more = {}) => ({ level: 10, fortress: false, winter: false, style: null, buildings: [], decorations: [], ...more });
  const names = (of) => board.thingsOf(of).map(([name]) => name);

  test('from the back to the front, the scaffold right before the building it is raised for', () => {
    const of = camp({ buildings: [standing(9, { id: 'campfire' }), standing(4, { id: 'sawmill', underway: true }), standing(0, { id: 'quarry' }), standing(2, { id: 'house', outside: 'red' })] });
    assert.deepEqual(names(of), ['house-2-red', 'plot', 'campfire-3', 'sawmill-2', 'scaffold-2']);
    assert.deepEqual(names({ ...of, winter: true }), ['house-2-red-snow', 'plot-snow', 'lights', 'campfire-3-snow', 'sawmill-2-snow', 'scaffold-2-snow']);
    // The look of the whole camp draws the one bought for the house in its own way.
    assert.deepEqual(names({ ...of, style: 'future', winter: true }), ['future-house-2-red', 'future-plot', 'future-lights', 'future-campfire-3', 'future-sawmill-2', 'future-scaffold-2']);
    // A look the board has not keeps the camp's own.
    assert.deepEqual(names({ ...of, style: 'some-other' }), names(of));
  });

  test('all the decorations kept on, in every look of the camp, the string only for what hangs on it', () => {
    const arts = decorations.map(([, { art }]) => art);
    for (const { skin, winter, named } of LOOKS) {
      const of = camp({ style: skin === 'own' ? null : skin, winter, buildings: [standing(10, { id: 'campfire' })], decorations: arts });
      const shown = names(of);
      for (const art of arts) for (const [part] of CAMP.skins[skin].decorations[art]) assert.ok(shown.includes(named(part)), `${named(part)}: ${shown}`);
      const strung = shown.filter((name) => /string|lights/.test(name));
      assert.deepEqual(strung, [`${skin === 'own' ? '' : `${skin}-`}${winter ? 'lights' : 'string'}`]);
      assert.deepEqual(names({ ...of, decorations: arts.filter((art) => art !== 'podlaznniczka') }).filter((name) => /string/.test(name)), []);
    }
  });

  test('a building has the look of its level, the Warownia’s and the Kwatery their own', () => {
    const drawn = (building) => names(camp({ buildings: [building] }))[0];
    assert.deepEqual([1, 4, 8, 10, 20].map((level) => drawn(standing(level, { id: 'mine' }))), ['mine-1', 'mine-2', 'mine-3', 'mine-3', 'mine-4']);
    assert.deepEqual([1, 3, 5].map((level) => drawn(standing(level, { id: 'house' }))), ['house-1', 'house-3', 'house-5']);
    assert.equal(drawn(standing(5, { id: 'watchtower', look: 3 })), 'watchtower-3');
    assert.deepEqual([board.buildingFile('mine', 20), board.buildingFile('house', 4), board.buildingFile('camp', 3)], ['/art/camp-board/mine-4.png', '/art/camp-board/house-4.png', null]);
  });

  test('its pixels are whole ones of the screen, but where the board would be left small in the middle of it', () => {
    const phone = (wide, ratio) => fitBoard(CAMP, wide * ratio, true, ratio);
    for (const [wide, ratio] of [[384, 2.8125], [360, 3], [390, 3], [412, 2.625], [430, 3], [768, 2]]) assert.deepEqual(phone(wide, ratio), { times: 2 }, `${wide} × ${ratio}`);
    for (const [wide, ratio] of [[320, 2], [360, 2], [375, 2], [414, 2]]) assert.deepEqual(phone(wide, ratio), { times: 2, px: wide / CAMP.width }, `${wide} × ${ratio}`);
    // The whole of it also in a narrow window of a computer, too narrow for one pixel to one.
    for (const wide of [320, 390, 500]) assert.deepEqual(phone(wide, 1), { times: 1, px: wide / CAMP.width }, `${wide} × 1`);
    assert.deepEqual([1, 1.25, 1.5, 2].map((ratio) => fitBoard(CAMP, 712 * ratio, false, ratio).times), [1, 1, 1, 2]);
  });

  test('what shows over a building begins under the name above it and the button in the corner', () => {
    // The camp's left column from its third row down, with one across the board from it.
    const of = camp({ buildings: [standing(20, { id: 'sawmill' }), standing(20, { id: 'mine' }), standing(10, { id: 'midas-lake' }), standing(10, { id: 'quarry' })] });
    const startOf = (drawn, building) => board.boxOf(drawn, building)[1] - board.raisedOver(drawn, building);
    const starts = Object.fromEntries(of.buildings.map((building) => [building.id, startOf(of, building)]));
    const under = (id) => {
      const [, y, , rows] = board.boxOf(of, of.buildings.find((building) => building.id === id));
      return y + rows + 28;
    };
    assert.ok(starts.mine >= under('sawmill') && starts['midas-lake'] >= under('mine'), JSON.stringify(starts));
    assert.equal(starts.quarry, board.boxOf(of, of.buildings[3])[1] - 26);
    // The Plac treningowy, the Warownia's first, has the button of the corner over it.
    const yard = standing(10, { id: 'training-yard' });
    assert.ok(startOf(camp({ fortress: true, buildings: [yard] }), yard) >= 50);
  });
});

describe('the camp’s screen with the new board', () => {
  let state;
  let screen;
  let mounted;
  const saved = {};
  const building = (id, level, more = {}) => ({ id, name: content.buildingsById[id].name, level, maxLevel: 10, look: null, next: null, queued: [], ...more });
  const byClass = (node, name) => node.find((one) => one.classList.contains(name));
  const words = (node) => node.textContent.replaceAll('\u00a0', ' ');
  let painted;
  let takeBack;

  before(async () => {
    ({ state } = page);
    for (const name of ['location', 'history']) saved[name] = globalThis[name];
    ({ painted, takeBack } = drawnPage());
    globalThis.window.removeEventListener = () => {};
    globalThis.window.dispatchEvent = () => {};
    globalThis.fetch = async (path, options = {}) => {
      page.sent.push({ method: options.method ?? 'GET', path, body: options.body ? JSON.parse(options.body) : null });
      return new Response(JSON.stringify({ collected: { resource: 'wood', amount: 12 } }), { status: 200 });
    };
    screen = await import('../src/client/screens/camp.js');
  });
  after(() => {
    takeBack();
    for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
  });
  beforeEach(() => {
    page.sent.length = 0;
    globalThis.history = { state: null, replaceState() {}, pushState: (_, __, to) => (globalThis.location.hash = to), back() {} };
    globalThis.location = { hash: '#/oboz', replace: (to) => (globalThis.location.hash = to) };
    state.content = { ...state.content, campBoard: content.camp.board, animations: data.animations, resources: content.resources, winter: { texts: content.winter.texts, decorations: content.winter.decorations, decorationCategories: content.winter.decorationCategories } };
    state.user = { testMode: false };
    state.houseNews = { guest: null, points: null, attic: null, look: 'thatch' };
    state.character = {
      id: 7,
      name: 'Zorka',
      level: 80,
      gold: 500,
      activity: null,
      timePoints: 5,
      timePointsGain: { since: 0, minutes: 30 },
      resources: { wood: 10, stone: 10, 'iron-ore': 10 },
      winterLook: false,
      campStyle: null,
      campDecorations: decorations.map(([id, { art, name, gender }]) => ({ id, art, name, gender, day: null, on: id !== 'decor-well' })),
      settlementOpen: true,
      camp: {
        level: { id: 'camp', level: 6, name: 'Obóz' },
        buildings: [building('sawmill', 6, { production: { resource: 'wood', perHour: 10, capacity: 100, stored: 12, since: Date.now() } }), building('campfire', 6), building('anvil', 0), building('quarters', 2, { look: 2 })],
        house: { id: 'house', name: 'Chata', level: 3, maxLevel: 5, next: null, queued: [] },
        cornerstone: { name: 'Kamień węgielny Warowni', label: 'Kamień węgielny', text: '', rows: [] },
        collector: { name: 'Zbieracz Systemu', art: 'collector', owned: false },
        queue: [],
        queueSize: 3,
        construction: null,
      },
    };
  });
  afterEach(() => mounted?.unmount?.());

  async function open(params = {}) {
    const container = globalThis.document.createElement('main');
    globalThis.document.body.append(container);
    mounted = screen.mountCamp(container, { params });
    await settled();
    return container;
  }
  const link = (container, id) => container.find((one) => one.getAttribute('data-guide') === `plot-${id}`)[0];

  test('all that stands on the old one, each with its name over its drawing and the way it led', async () => {
    const container = await open();
    assert.equal(byClass(container, 'camp-board').length, 0);
    const drawn = painted(container);
    assert.equal(drawn[0], 'ground-middle');
    for (const name of ['sawmill-2', 'campfire-2', 'plot', 'quarters-2', 'house-3-thatch', 'chest-1', 'cornerstone-1', 'string']) assert.ok(drawn.includes(name), `${name}: ${drawn}`);
    // Every decoration but the one turned off, and the Zbieracz on a canvas of his own.
    assert.deepEqual([drawn.includes('decor-well'), drawn.filter((name) => /^(decor|snopek|sanie|podlaz)/.test(name)).length], [false, 10]);
    assert.ok(!drawn.includes('collector-1') && byClass(container, 'camp-collector')[0].find((one) => one.tagName === 'CANVAS').length === 1);
    assert.deepEqual(
      byClass(container, 'camp-plot').map((one) => [words(byClass(one, 'camp-plot-label')[0]), one.getAttribute('href')]),
      [['Tartak6', '#/oboz/sawmill'], ['Ognisko6', '#/oboz/campfire'], ['Kowadło', '#/oboz/anvil'], ['Kwatery2', '#/oboz/quarters'], ['Chata3', '#/chata'], ['Skrzynia Konta', '#/oboz/skrzynia-konta'], ['Kamień węgielny', null]],
    );
    assert.equal(link(container, 'anvil').getAttribute('aria-label'), 'Pusty plac: Kowadło');
    // A store is collected from its bubble.
    byClass(container, 'camp-bubble')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/camp/collect', body: { buildingId: 'sawmill' } });
  });

  test('under the snow, in the look of the whole camp and as a Warownia', async () => {
    const { character } = state;
    character.winterLook = true;
    assert.ok(painted(await open()).includes('house-3-thatch-snow'));
    mounted.unmount();
    character.campStyle = 'future';
    character.camp.cornerstone.fortress = { stands: true };
    const container = await open();
    const drawn = painted(container);
    assert.deepEqual([drawn[0], drawn.includes('future-lights'), drawn.includes('future-house-3-thatch')], ['future-ground-fort', true, true]);
    assert.ok(drawn.slice(1).every((name) => name.startsWith('future-')), String(drawn));
  });

  test('a house still to be raised leads to where it is, and shows a dot once something waits in it', async () => {
    state.character.camp.house = { ...state.character.camp.house, level: 0 };
    const container = await open();
    assert.equal(link(container, 'house').getAttribute('href'), '#/oboz/house');
    assert.equal(byClass(container, 'camp-plot-dot')[0].hidden, true);
    state.character.camp.house = { ...state.character.camp.house, level: 1 };
    state.houseNews = { guest: 0, points: null, attic: null, look: 'thatch' };
    mounted.update();
    await settled();
    assert.deepEqual([link(container, 'house').getAttribute('href'), byClass(container, 'camp-plot-dot')[0].hidden], ['#/chata', false]);
    // None below the level the Chata opens at.
    state.character.camp.house = null;
    mounted.update();
    await settled();
    assert.equal(link(container, 'house'), undefined);
  });

  // A player, 28.12.2026: „Fajnie by było jakby szklarnia też komunikowała
  // kropką że jest już pełna i gotowa do zbioru, tak jak plac treningowy”.
  test('the Szklarnia full of herbs has „Zbierz” over it, for the oak’s second herb too, on the new board and the old one', async () => {
    const DAY = 86400000;
    const herb = (id, days) => ({ herb: id, name: id, perDay: 24, limit: 25, capacity: 24, amount: 0, since: Date.now() - days * DAY });
    const { character } = state;
    character.camp.cornerstone.fortress = { stands: true };
    const greenhouse = { hours: 1, herbs: [], current: herb('sage', 0.9), second: { slower: 4, current: herb('mint', 0.5) } };
    character.camp.buildings.push(building('greenhouse', 5, { greenhouse }));
    const signs = (container) => byClass(container, 'camp-bubble').filter((one) => one.getAttribute('aria-label') === 'Zbierz zioła');
    for (const campStyle of [null, 'old']) {
      character.campStyle = campStyle;
      greenhouse.current = herb('sage', 0.9);
      greenhouse.second.current = herb('mint', 0.5);
      const container = await open();
      assert.deepEqual(signs(container).map((one) => one.hidden), [true], 'nothing full yet');
      greenhouse.current = herb('sage', 1.1);
      mounted.tick(Date.now());
      assert.deepEqual(signs(container).map((one) => [one.hidden, words(one)]), [[false, 'Zbierz']]);
      greenhouse.second.current = herb('mint', 3);
      page.sent.length = 0;
      signs(container)[0].click();
      await settled();
      assert.deepEqual(page.sent.map((one) => [one.path, one.body]), [['/api/fortress/greenhouse/collect', {}], ['/api/fortress/greenhouse/collect', { second: true }]]);
      mounted.unmount();
    }
    // The Zbieracz Systemu takes the herbs himself: nothing waits.
    character.camp.collector.owned = true;
    assert.deepEqual(signs(await open()), []);
  });

  test('a build under way: its scaffold, and the time it has left over it', async () => {
    const now = Date.now();
    Object.assign(state.character.camp, { construction: { buildingId: 'anvil', name: 'Kowadło', level: 1, startedAt: now, endsAt: now + 3_600_000, cost: {} } });
    const container = await open();
    assert.ok(painted(container).includes('scaffold-1'));
    assert.match(words(byClass(container, 'camp-plot-timer')[0]), /\d:\d\d/);
    // Its own screen has it too, faint, as it will stand first.
    mounted.unmount();
    const own = await open({ building: 'anvil' });
    assert.deepEqual(painted(byClass(own, 'building-art--ahead')[0]), ['anvil-1', 'scaffold-1']);
  });

  // The author, 2.01.2027: the buildings that produce grow with the character (camp-yield.test.js).
  test('the screen of a building that produces says it gives more the higher the character’s level, no other does', async () => {
    const said = 'Tartak daje tym więcej, im wyższy poziom ma Twoja postać.';
    state.character.camp.buildings[0].effect = 'Wytwarza 144 drewna na godzinę, magazyn na 12 h produkcji';
    const own = byClass(await open({ building: 'sawmill' }), 'building-view')[0];
    assert.match(words(own), /Teraz: Wytwarza 144 drewna na godzinę, magazyn na 12 h produkcjiTartak daje tym więcej, im wyższy poziom ma Twoja postać\.Magazyn: Drewno/);
    assert.equal(words(own).split(said).length, 2);
    mounted.unmount();
    state.character.camp.buildings[1].effect = 'Odpoczynek między wyprawami szybszy o 60%';
    assert.doesNotMatch(words(byClass(await open({ building: 'campfire' }), 'building-view')[0]), /im wyższy poziom/);
  });

  // „Stary Obóz” (old-boards.js; the author, 27.12.2026: „daj opcję powrotu do starych
  // wersji, tylko wygeneruj i dodaj Chatę w tej starszej wersji”).
  const svg = (container, name) => container.find((one) => one.getAttribute('class') === name)[0].innerHTML;
  const old = (container) => ({
    boards: ['camp-scene', 'camp-board', 'camp-board--home', 'camp-board--fortress'].map((name) => byClass(container, name).length),
    ground: svg(container, 'camp-board-art').match(/<image href="([^"]+)"/)[1],
    names: byClass(container, 'camp-plot').map((one) => [words(byClass(one, 'camp-plot-label')[0]), one.getAttribute('href')]),
  });
  test('whoever wears „Stary Obóz” has the old board, with the Chata on it in a band of its own and the way it led', async () => {
    state.character.campStyle = 'old';
    const container = await open();
    const seen = old(container);
    assert.deepEqual([seen.boards, seen.ground], [[0, 1, 1, 0], '/art/board-home/camp-2.png']);
    // The chest and the Zbieracz have links of their own there.
    assert.deepEqual(seen.names, [['Tartak6', '#/oboz/sawmill'], ['Ognisko6', '#/oboz/campfire'], ['Kowadło', '#/oboz/anvil'], ['Kwatery2', '#/oboz/quarters'], ['Chata3', '#/chata'], ['Kamień węgielny', null]]);
    assert.deepEqual([byClass(container, 'camp-chest').length, byClass(container, 'camp-collector--drawn').length, byClass(container, 'camp-collector').length], [1, 0, 1]);
    assert.match(svg(link(container, 'house'), 'camp-plot-art'), /href="\/art\/camp\/house-3-thatch\.png"/);
    // Larger than the others, and all of it on the board.
    const [house, mill] = ['house', 'sawmill'].map((id) => link(container, id).parentElement.style);
    assert.ok(parseFloat(house.width) > parseFloat(mill.width) && parseFloat(house.left) + parseFloat(house.width) < 100 && parseFloat(house.top) < 100);
    assert.equal(byClass(container, 'camp-plot-dot').length, 1);
    // Taken off under the board, the new one is there at once and alone, and the old
    // one the same way when put on again.
    for (const [look, scenes, boards] of [[null, 1, 0], ['old', 0, 1], [null, 1, 0]]) {
      state.character.campStyle = look;
      mounted.update();
      await settled();
      assert.deepEqual([byClass(container, 'camp-scene').length, byClass(container, 'camp-board').length], [scenes, boards], String(look));
    }
    assert.equal(painted(container)[0], 'ground-middle');
  });

  test('the old board in winter, as a Warownia, and before the character has reached the Chata', async () => {
    const { character } = state;
    Object.assign(character, { campStyle: 'old', winterLook: true });
    character.camp.cornerstone.fortress = { stands: true };
    const walls = old(await open());
    assert.deepEqual([walls.boards, walls.ground], [[0, 1, 1, 1], '/art/board-fortress-home-winter/fortress.png']);
    mounted.unmount();
    Object.assign(character, { winterLook: false });
    Object.assign(character.camp, { house: null, cornerstone: { ...character.camp.cornerstone, fortress: null } });
    const young = old(await open());
    assert.deepEqual([young.boards, young.ground, young.names.length], [[0, 1, 0, 0], '/art/board-tall/camp-2.png', 5]);
  });

  test('a building’s own screen shows it as the old board does, the Chata too', async () => {
    state.character.campStyle = 'old';
    const own = await open({ building: 'house' });
    assert.match(svg(byClass(own, 'building-art')[0], 'camp-plot-art'), /\/art\/camp\/house-3-thatch\.png/);
    assert.equal(own.find((one) => one.tagName === 'CANVAS').length, 0);
    // The plain one, once nothing is worn on it.
    mounted.unmount();
    state.houseNews.look = null;
    assert.match(svg(byClass(await open({ building: 'house' }), 'building-art')[0], 'camp-plot-art'), /\/art\/camp\/house-3\.png/);
  });

  // The author, 28.12.2026: „Trzeba dać też opcję włączenia Obozu przyszlości w starym stylu”.
  test('whoever wears „Stary obóz przyszłości” has the old board of the camp of the future, with the Chata in each look it has from outside, snow or not', async () => {
    const { character } = state;
    Object.assign(character, { campStyle: 'old-future', winterLook: true });
    const container = await open();
    const seen = old(container);
    assert.deepEqual([seen.boards, seen.ground], [[0, 1, 1, 0], '/art/board-home-future/camp-2.png']);
    assert.equal(byClass(container, 'camp-board--style-future').length, 1);
    assert.match(svg(link(container, 'house'), 'camp-plot-art'), /href="\/art\/camp-future\/house-3-thatch\.png"/);
    assert.match(svg(link(container, 'sawmill'), 'camp-plot-art'), /href="\/art\/camp-future\/sawmill-/);
    mounted.unmount();
    character.camp.cornerstone.fortress = { stands: true };
    const walls = old(await open());
    assert.deepEqual([walls.boards, walls.ground], [[0, 1, 1, 1], '/art/board-fortress-home-future/fortress.png']);
    mounted.unmount();
    // On its own screen too.
    assert.match(svg(byClass(await open({ building: 'house' }), 'building-art')[0], 'camp-plot-art'), /\/art\/camp-future\/house-3-thatch\.png/);
  });

  test('without the switch the camp keeps its old board, the Chata on it, in the look of the camp of the future too', async () => {
    delete state.content.campBoard;
    assert.deepEqual(old(await open()).boards, [0, 1, 1, 0]);
    mounted.unmount();
    state.character.campStyle = 'future';
    const future = old(await open());
    assert.deepEqual([future.boards, future.ground], [[0, 1, 1, 0], '/art/board-home-future/camp-2.png']);
  });
});
