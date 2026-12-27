// The new board of the guild's gród (src/client/guild-board.js, guild-court-plan.js
// and its pictures, COURT_BOARD; DECISIONS.md, „Nowa plansza grodu gildii”): that every
// place of the gród stands on it, that nothing covers a name, and that the siege has its
// sections on the same castle, in the order guild-fx.js finds their tags by. Then the
// guild's page with it, on just enough of a page (helpers/narrator-page.js,
// drawn-page.js).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';

import enGuilds from '../data/en/guilds.json' with { type: 'json' };
import guilds from '../data/guilds.json' with { type: 'json' };
import { COURT } from '../src/client/guild-court-plan.js';
import { drawnPage } from './helpers/drawn-page.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const { board, siege } = guilds;
const ART = new URL('../src/client/art/guild-court/', import.meta.url);
const sizeOf = (name) => {
  const file = readFileSync(new URL(`${name}.png`, ART));
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
};

const page = narratorPage();
let drawn;
before(async () => {
  await page.ready;
  drawn = drawnPage();
});
after(() => drawn.takeBack());

describe('what the gród’s new board is drawn from', () => {
  test('each place of the gród, in summer and under the snow, as large as the plan says; no picture for nothing', () => {
    assert.deepEqual(Object.keys(COURT.places).sort(), board.places.map(({ id }) => id).sort());
    const known = [];
    const both = (name, [, , ...size]) => {
      for (const one of [name, `${name}-snow`]) {
        known.push(one);
        assert.deepEqual(sizeOf(one), size, one);
      }
    };
    both('ground', [0, 0, COURT.width, COURT.height]);
    for (const [id, { box, dot }] of Object.entries(COURT.places)) {
      both(id, box);
      assert.ok(dot.every((at, side) => at > 0 && at < box[2 + side]), id);
    }
    for (const { art, box } of COURT.props) both(art, box);
    assert.deepEqual(readdirSync(ART).map((file) => file.replace(/\.png$/, '')).sort(), known.sort());
  });

  // By the drawings' own boxes, about 8.1 of the drawing's columns to a letter at the
  // letters' size on a phone 360 px wide (tools/layout-check.cjs measures the real ones).
  test('nothing goes past its edges, and no name lies on another nor on what stands there, in both languages', () => {
    const PLATE = { column: 8.1, sides: 14, rows: 26, under: 2, left: 27 * 1.5, right: 32 * 1.5 };
    const meet = ([x, y, wide, high], [left, top, columns, rows]) => x < left + columns && left < x + wide && y < top + rows && top < y + high;
    const places = Object.entries(COURT.places).map(([id, { box }]) => ({ name: id, box }));
    const others = COURT.props.map(({ art, box }) => ({ name: art, box }));
    for (const { name, box: [x, y, wide, high] } of [...places, ...others]) assert.ok(x >= 0 && y >= 0 && x + wide <= COURT.width && y + high <= COURT.height, name);
    for (const [language, nameOf] of [['pl', (id) => board.places.find((place) => place.id === id).name], ['en', (id) => enGuilds.board.places[id].name]]) {
      const plates = places.map(({ name, box: [x, y, wide, high] }) => {
        const columns = nameOf(name).length * PLATE.column + PLATE.sides;
        const left = Math.min(Math.max(x + wide / 2 - columns / 2, PLATE.left), COURT.width - PLATE.right - columns);
        return { name, box: [left, y + high + PLATE.under, columns, PLATE.rows] };
      });
      for (const plate of plates) {
        for (const { name, box } of [...places, ...others]) assert.ok(name === plate.name || !meet(plate.box, box), `${language}: ${name} and the name of ${plate.name}`);
        for (const other of plates) assert.ok(plate.name >= other.name || !meet(plate.box, other.box), `${language}: the names of ${plate.name} and ${other.name}`);
      }
    }
  });

  test('the siege has all its sections on this castle, inside the rows its field shows, in the order of the old ones', async () => {
    const { COURT_FIELD, DRAWN_FIELD, SIEGE_SECTIONS } = await import('../src/client/guild-board-art.js');
    assert.deepEqual(Object.keys(DRAWN_FIELD.sections), Object.keys(SIEGE_SECTIONS));
    assert.deepEqual(Object.keys(SIEGE_SECTIONS).sort(), siege.sections.map(({ id }) => id).sort());
    for (const { width, height, top, bottom, unit, hall, sections } of [COURT_FIELD, DRAWN_FIELD]) {
      assert.ok(top >= 0 && bottom <= height && Math.round(width / unit) === 320, String(unit));
      const inside = ([x, y], what) => assert.ok(x >= 0 && x <= width && y >= top && y <= bottom, `${what}: ${x}, ${y} of ${width}`);
      for (const [id, { walls, area, box, label, hall: stands }] of Object.entries(sections)) {
        assert.equal([walls, area, box, stands].filter(Boolean).length, 1, id);
        for (const point of [...(walls ?? area ?? []), label]) inside(point, id);
        if (box) [box.slice(0, 2), [box[0] + box[2], box[1] + box[3]]].forEach((corner) => inside(corner, id));
      }
      inside([hall.x, hall.y], 'hall');
      inside([hall.x + hall.width, hall.y + hall.height], 'hall');
    }
  });
});

describe('the guild’s page with the new board', () => {
  let mountGuildBoard;
  let mounted;
  let screen;
  let checkChat;
  // What waits in the guild, as the server says it.
  let todo;
  const { fetch } = globalThis;
  const byClass = (node, name) => node.find((one) => one.classList.contains(name));
  const link = (id) => screen.find((one) => one.getAttribute('data-guide') === `guild-place-${id}`)[0];

  before(async () => {
    globalThis.window.removeEventListener = () => {};
    globalThis.window.dispatchEvent = () => {};
    globalThis.HashChangeEvent ??= class {};
    const answers = {
      '/api/guild/todo': () => ({ todo, help: 0, asked: 0 }),
      '/api/chat/latest': () => ({ latest: 0, conversations: [], mentions: { private: {} }, guild: { name: 'Dębowa', tag: 'DĄB', latest: 0 }, seen: {} }),
    };
    globalThis.fetch = async (path) => new Response(JSON.stringify(answers[path]?.() ?? {}), { status: 200 });
    ({ mountGuildBoard } = await import('../src/client/guild-board.js'));
    ({ checkChat } = await import('../src/client/chat-news.js'));
  });
  after(() => (globalThis.fetch = fetch));
  beforeEach(() => {
    todo = {};
    globalThis.history = { state: null, replaceState() {}, pushState: (_, __, to) => (globalThis.location.hash = to), back() {} };
    globalThis.location = { hash: '#/gildia', replace: (to) => (globalThis.location.hash = to) };
    page.state.content = { ...page.state.content, guildBoard: board, courtBoard: true, guildPlace: 'guild', animations: { dayParts: [{ id: 'dusk', from: 0 }] } };
    page.state.character = { id: 7, name: 'Druh', classId: 'warrior', level: 60, classLevel: 60, gold: 5000, bag: [], equipment: {}, stats: [], guildTag: 'DĄB', features: ['community'], winterLook: false };
  });
  afterEach(() => mounted?.unmount());
  async function open() {
    screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mounted = mountGuildBoard(screen, { board, mounts: {}, asked: null });
    await settled();
  }

  test('every place with its name over its drawing, its way and the narrator’s pointer, and nothing of the old board', async () => {
    await open();
    assert.equal(byClass(screen, 'guild-court').length + byClass(screen, 'guild-place').length, 0);
    assert.ok(byClass(screen, 'place-board')[0].classList.contains('place-board--dusk'));
    const pictures = drawn.painted(screen);
    assert.deepEqual([pictures[0], [...pictures].sort()], ['ground', ['ground', ...Object.keys(COURT.places), ...COURT.props.map(({ art }) => art)].sort()]);
    for (const { id, name, parts } of board.places) {
      assert.deepEqual([link(id).getAttribute('href'), byClass(link(id), 'board-place-name')[0].textContent, link(id).getAttribute('aria-label')], [`#/gildia/${parts[0]}`, name, name]);
      assert.equal(byClass(link(id), 'board-place-dot')[0].getAttribute('hidden'), '', id);
    }
    // The narrator's first line points at the whole board, and a tap goes in.
    assert.ok(screen.find((one) => one.getAttribute('data-guide') === 'guild-tabs')[0].classList.contains('board-map'));
    link('market').click();
    assert.equal(globalThis.location.hash, '#/gildia/exchange');
  });

  test('a gold dot over the place where something waits, there from the first moment of the next look and gone with what waited', async () => {
    const lit = () => board.places.filter(({ id }) => byClass(link(id), 'board-place-dot')[0].getAttribute('hidden') === null).map(({ id }) => id);
    await checkChat({ now: true });
    todo = { chest: true };
    await open();
    assert.deepEqual(lit(), ['market']);
    mounted.unmount();
    // The next look has it at once, before the guild is asked again.
    todo = {};
    mounted = mountGuildBoard(screen, { board, mounts: {}, asked: null });
    assert.deepEqual(lit(), ['market']);
    await settled();
    assert.deepEqual(lit(), []);
  });

  test('under the snow in the winter look', async () => {
    page.state.character.winterLook = true;
    await open();
    assert.ok(drawn.painted(screen).every((name) => name.endsWith('-snow')), String(drawn.painted(screen)));
  });

  // Whoever wears „Stary Obóz” (old-boards.js) sees it as well.
  test('without the switch the page keeps its old board, and with „Stary Obóz” brings it back', async () => {
    page.state.content.courtBoard = false;
    await open();
    const boards = () => [byClass(screen, 'guild-place').length, byClass(screen, 'place-board').length];
    assert.deepEqual(boards(), [board.places.length, 0]);
    mounted.unmount();
    Object.assign(page.state, { content: { ...page.state.content, courtBoard: true }, character: { ...page.state.character, campStyle: 'old' } });
    await open();
    assert.deepEqual(boards(), [board.places.length, 0]);
    assert.ok(screen.find((one) => one.getAttribute('data-guide') === 'guild-tabs')[0].classList.contains('guild-court'));
  });
});
