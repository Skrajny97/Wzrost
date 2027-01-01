// The player's own shortcuts in the top bar (src/client/shortcut.js; the author, 29.12.2026:
// „dać tam opcję personalizacji, wstawienia swojego najbardziej użytecznego miejsca”), where
// the scroll of "Co nowego?" stood, on just enough of a page (helpers/narrator-page.js): a
// circle under the number, empty at first, the window with the places open to the character,
// the choice each character keeps, the tap and the hold, a place closed since, the dots, and
// that a new entry of "Co nowego?" lights the way into the Czat on a phone. All three circles
// and both numbers are in camp-below-page.test.js. The names are synthetic.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import enFaq from '../data/en/faq.json' with { type: 'json' };
import faq from '../data/faq.json' with { type: 'json' };
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const client = (path) => new URL(`../src/client/${path}`, import.meta.url);

const PLACES = ['board', 'oak', 'market', 'tavern', 'casino', 'arena', 'trial-hall'];
const PARTS = ['hall', 'exchange', 'chest', 'beast', 'expedition', 'conquest', 'keeper'];
const UNLOCKS = ['portals', 'towers', 'arena', 'labyrinth', 'community', 'professions', 'settlement', 'oak'];
const ALL = {
  'Twoje rzeczy': ['chest', 'bag', 'house', 'queue'],
  Obóz: ['anvil', 'craft-table', 'quarters', 'training-yard', 'armory', 'system-altar', 'greenhouse', 'trophy-hall', 'campfire', 'scrap-bench'],
  Walka: ['portals', 'towers', 'invasions', 'arena', 'labyrinth'],
  Osada: ['board', 'oak', 'market', 'tavern', 'cards'],
  Gildia: ['guild', 'guild-chest', 'gate', 'den', 'conquest', 'keeper'],
  Gracze: ['ranking', 'chat', 'news'],
};
// The camp's buildings as the character's view has them: all of them stand, also those the
// shortcuts leave out, of the resources and without anything to tap inside.
const BUILDINGS = Object.entries({
  sawmill: 'Tartak',
  quarry: 'Kamieniołom',
  mine: 'Kopalnia',
  'midas-lake': 'Staw Midasa',
  'loot-shed': 'Magazyn',
  watchtower: 'Strażnica',
  shrine: 'Kapliczka',
  anvil: 'Kowadło',
  'craft-table': 'Stół rozbiórki',
  quarters: 'Kwatery',
  'training-yard': 'Plac treningowy',
  armory: 'Zbrojownia',
  'system-altar': 'Ołtarz Systemu',
  greenhouse: 'Szklarnia',
  'trophy-hall': 'Sala Bestiariusza',
  campfire: 'Ognisko',
  'scrap-bench': 'Skup złomu',
}).map(([id, name]) => ({ id, name, level: 3 }));
const standing = (change = {}) => ({ construction: null, buildings: BUILDINGS.map((building) => ({ ...building, ...change[building.id] })), house: { level: 2 } });
// A character that has everything, and one of the first level.
const old = (more = {}) => ({
  id: 7,
  name: 'Wytrwała',
  level: 146,
  classLevel: 99,
  features: UNLOCKS,
  tutorial: null,
  settlementOpen: true,
  guildTag: 'PRO',
  guildCrest: 'oak-green',
  camp: standing(),
  professions: { queue: { places: 3, workers: [{ worker: 0, done: [], waiting: [], left: 3 }] } },
  activity: null,
  ...more,
});
const young = { id: 8, name: 'Początkująca', level: 1, classLevel: 1, features: [], tutorial: null, chestLock: { level: 20 }, camp: { construction: null, buildings: [] }, activity: null };

describe('the shortcut in the top bar', () => {
  let state;
  let shortcut;
  let news;
  let chat;
  // The number and its first circle.
  let holder;
  let number;
  let button;
  let answers;
  const stored = new Map();
  // What the page's document hears before anything on it.
  const heard = {};
  const sheet = () => globalThis.document.querySelector('#sheet');
  const named = (node, name) => node.find((one) => one.classList.contains(name));
  const tiles = () => named(sheet(), 'shortcut-tile');
  const ids = () => tiles().map((tile) => tile.getAttribute('data-place'));
  const pick = (id) => tiles().find((tile) => tile.getAttribute('data-place') === id).click();
  const picture = () => button.find((node) => node.tagName === 'IMG')[0]?.getAttribute('src') ?? null;
  const press = (type, more = {}) => button.dispatchEvent({ type, button: 0, clientX: 10, clientY: 10, preventDefault() {}, ...more });
  // The click the browser sends as a finger leaves: the document's own listener first.
  const click = () => {
    let stopped = false;
    for (const listener of heard.click) listener({ preventDefault() {}, stopPropagation: () => (stopped = true) });
    if (!stopped) button.click();
    return !stopped;
  };
  const unfold = () => named(holder, 'shortcut-fold')[0].hidden && number.click();
  const tap = () => {
    unfold();
    button.click();
  };
  const play = (character) => {
    state.character = character;
    unfold();
    shortcut.updateShortcut();
  };
  // A finger or the mouse goes down on the circle: the document's own listeners first.
  const down = (more) => {
    unfold();
    for (const listener of heard.pointerdown) listener({ target: button });
    press('pointerdown', more);
  };

  before(async () => {
    await page.ready;
    ({ state } = page);
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? ({ 'insight.motion': 'off' }[key] ?? null), setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    globalThis.document.addEventListener = (type, listener) => (heard[type] ??= []).push(listener);
    globalThis.window.scrollTo = (x, y) => (globalThis.window.scrollY = y);
    page.places.set('#sheet', [globalThis.document.createElement('dialog')]);
    globalThis.fetch = async (path) => new Response(JSON.stringify(answers[String(path)] ?? {}), { status: 200 });
    state.content = {
      ...state.content,
      unlocks: UNLOCKS.map((id) => ({ id, level: 5 })),
      settlementPlaces: PLACES.map((id) => ({ id, name: id })),
      guildBoard: { places: [{ id: 'hall', parts: PARTS }] },
      invasions: true,
      community: { sections: [] },
      guildCrest: { signs: [{ id: 'stag' }, { id: 'oak' }], colours: [{ id: 'blue' }, { id: 'green' }], default: 'stag-blue' },
    };
    shortcut = await import('../src/client/shortcut.js');
    news = await import('../src/client/news.js');
    chat = await import('../src/client/chat-news.js');
  });
  after(() => delete globalThis.window.scrollTo);
  beforeEach(() => {
    stored.clear();
    answers = {};
    globalThis.location.hash = '#/walka';
    sheet().close();
    page.toastBox.textContent = '';
    // Another character first: each test starts from what this device keeps.
    state.character = { ...young, id: 1 };
    holder = shortcut.shortcutButton();
    [number] = named(holder, 'shortcut-button');
    [button] = named(holder, 'shortcut-circle');
    play(old());
  });

  test('an empty circle with a plus until something is chosen: a tap opens the window, with every place in its row', () => {
    assert.equal(picture(), null);
    assert.equal(named(button, 'shortcut-frame--empty').length, 1);
    assert.equal(button.getAttribute('aria-label'), 'Dodaj skrót do ulubionego miejsca');
    button.click();
    assert.ok(sheet().open);
    assert.deepEqual(named(sheet(), 'shortcut-group').map((title) => title.textContent), Object.keys(ALL));
    assert.deepEqual(ids(), Object.values(ALL).flat());
    assert.ok(tiles().every((tile) => tile.getAttribute('aria-pressed') === 'false'));
    assert.equal(named(sheet(), 'shortcut-none')[0].getAttribute('aria-pressed'), 'true');
  });

  test('the window has only the places the character has unlocked, and no row without one', () => {
    play(young);
    button.click();
    assert.deepEqual(named(sheet(), 'shortcut-group').map((title) => title.textContent), ['Twoje rzeczy', 'Gracze']);
    assert.deepEqual(ids(), ['bag', 'news']);
    // Outside a guild none of its places, before the Chata stands no Chata, and of the
    // Osada what is open by now.
    play(old({ guildTag: null, camp: { buildings: [], house: { level: 0 } }, features: ['community', 'settlement'] }));
    state.content.settlementPlaces = PLACES.map((id) => ({ id, name: id, ...(id !== 'board' && { opens: 'later' }) }));
    button.click();
    assert.deepEqual(ids(), ['chest', 'bag', 'queue', 'board', 'ranking', 'chat', 'news']);
    state.content.settlementPlaces = PLACES.map((id) => ({ id, name: id }));
  });

  test('of the camp the buildings that stand and have something to tap inside, by the camp’s own names', () => {
    // Before the Warownia: what is built, and a building still to come is not there.
    const young = standing({ campfire: { level: 0 } });
    play(old({ camp: { ...young, buildings: young.buildings.filter(({ id }) => ['sawmill', 'loot-shed', 'anvil', 'campfire', 'scrap-bench'].includes(id)) } }));
    button.click();
    assert.deepEqual(ids().filter((id) => BUILDINGS.some((building) => building.id === id)), ['anvil', 'scrap-bench']);
    // The name is the camp's, in the player's language.
    play(old({ camp: standing({ greenhouse: { name: 'Greenhouse' } }) }));
    button.click();
    pick('greenhouse');
    assert.equal(button.getAttribute('aria-label'), 'Greenhouse');
    assert.equal(picture(), '/art/camp/greenhouse-1.png');
    tap();
    assert.equal(globalThis.location.hash, '#/oboz/greenhouse');
    globalThis.location.hash = '#/walka';
    // Its dot is of its own beds, and the yard's of its own training.
    const beds = { current: { herb: 'comfrey', since: 0, limit: 11, perDay: 10, capacity: 10 }, second: null };
    const training = { training: { current: { endsAt: 1 } } };
    play(old({ camp: standing({ greenhouse: { greenhouse: beds } }) }));
    assert.equal(button.getAttribute('aria-label'), 'Szklarnia, coś czeka');
    assert.ok(number.classList.contains('shortcut-button--ready'));
    play(old({ camp: standing({ 'training-yard': training }) }));
    assert.equal(button.getAttribute('aria-label'), 'Szklarnia');
    press('contextmenu');
    pick('training-yard');
    shortcut.updateShortcut();
    assert.equal(button.getAttribute('aria-label'), 'Plac treningowy, coś czeka');
  });

  test('the place chosen stands in the circle, a tap goes there, and each character keeps its own', () => {
    button.click();
    pick('guild-chest');
    assert.equal(sheet().open, false);
    assert.equal(page.toastBox.textContent, 'Gotowe. Przytrzymaj kółeczko, żeby zmienić skrót.');
    assert.equal(picture(), '/art/squares/market-chest.png');
    assert.equal(button.getAttribute('aria-label'), 'Skrzynia Gildii');
    assert.deepEqual([...stored], [['wzrost.shortcut.7', 'guild-chest']]);
    tap();
    assert.equal(globalThis.location.hash, '#/gildia/chest');
    assert.ok(named(holder, 'shortcut-fold')[0].hidden);
    unfold();
    assert.equal(button.getAttribute('aria-current'), 'page');
    // There already: a tap goes back to the top of the page.
    globalThis.window.scrollY = 500;
    tap();
    assert.equal(globalThis.window.scrollY, 0);
    play(young);
    assert.equal(picture(), null);
    play(old());
    assert.equal(picture(), '/art/squares/market-chest.png');
  });

  test('held for half a second, or pressed with the right button, it opens the window, and the finger that leaves it goes nowhere', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    button.click();
    pick('guild');
    // A short press is a tap.
    down();
    t.mock.timers.tick(300);
    press('pointerup');
    t.mock.timers.tick(1000);
    assert.equal(sheet().open, false);
    assert.ok(click());
    assert.equal(globalThis.location.hash, '#/gildia');
    globalThis.location.hash = '#/walka';
    // A finger that slides away scrolls.
    down();
    press('pointermove', { clientX: 10, clientY: 40 });
    t.mock.timers.tick(1000);
    assert.equal(sheet().open, false);
    // Held, with the place marked.
    down();
    t.mock.timers.tick(500);
    assert.ok(sheet().open);
    assert.deepEqual(tiles().filter((tile) => tile.getAttribute('aria-pressed') === 'true').map((tile) => tile.getAttribute('data-place')), ['guild']);
    // A phone's own long press comes just after: still the one window.
    press('contextmenu');
    press('pointerup');
    assert.equal(click(), false);
    assert.equal(globalThis.location.hash, '#/walka');
    // The next tap is a tap again.
    sheet().close();
    for (const listener of heard.pointerdown) listener({ target: button });
    assert.ok(click());
    assert.equal(globalThis.location.hash, '#/gildia');
    // The mouse's right button, without the browser's menu.
    let stopped = false;
    down({ button: 2 });
    press('contextmenu', { preventDefault: () => (stopped = true) });
    assert.ok(stopped && sheet().open);
    // „Bez skrótu” takes it off.
    named(sheet(), 'shortcut-none')[0].click();
    assert.equal(picture(), null);
    assert.equal(stored.size, 0);
  });

  test('a place closed since stands grey, and a tap opens the window with the reason', () => {
    button.click();
    pick('den');
    play(old({ guildTag: null }));
    assert.ok(button.classList.contains('shortcut-circle--closed'));
    assert.equal(picture(), '/art/guild-board/guild-den.png');
    assert.equal(button.getAttribute('aria-label'), 'Leże Bestii, teraz zamknięte');
    tap();
    assert.equal(globalThis.location.hash, '#/walka');
    assert.ok(sheet().open);
    assert.match(sheet().textContent, /Leże Bestii: wejdziesz tam, gdy znów będziesz w gildii\./);
    pick('towers');
    play(old({ features: [] }));
    button.click();
    assert.match(sheet().textContent, /Wieże: teraz tam nie wejdziesz\./);
    // Back, the place is there again.
    play(old());
    assert.equal(button.classList.contains('shortcut-circle--closed'), false);
  });

  // A moderator, 1.01.2027: „o dodanie kafelka »opiekun grodu« do tzw. szybkiego wyboru”.
  test('the Opiekun Grodu by its home, where the guild has one', () => {
    button.click();
    pick('keeper');
    assert.deepEqual([button.getAttribute('aria-label'), picture()], ['Opiekun Grodu', '/art/guild-board/guild-keeper.png']);
    tap();
    assert.equal(globalThis.location.hash, '#/gildia/keeper');
    globalThis.location.hash = '#/walka';
    // Where it is off, its place on the board is gone, and so it is from the window.
    const { guildBoard } = state.content;
    state.content.guildBoard = { places: [{ id: 'hall', parts: PARTS.filter((part) => part !== 'keeper') }] };
    play(old());
    assert.equal(button.getAttribute('aria-label'), 'Opiekun Grodu, teraz zamknięte');
    button.click();
    assert.ok(!ids().includes('keeper') && ids().includes('conquest'));
    state.content.guildBoard = guildBoard;
  });

  test('the gród has the crest of the guild, another once the guild has another', () => {
    const crests = () => named(button, 'crest').map((mark) => ['--sign', '--colour'].map((name) => mark.style.getPropertyValue(name)));
    button.click();
    pick('guild');
    assert.deepEqual(crests(), [['1', '1']]);
    play(old({ guildCrest: 'stag-green' }));
    assert.deepEqual(crests(), [['0', '1']]);
    // Of no guild any more: the one of a guild that has not chosen, grey.
    play(old({ guildTag: null, guildCrest: null }));
    assert.deepEqual(crests(), [['0', '0']]);
    assert.ok(button.classList.contains('shortcut-circle--closed'));
  });

  test('its row in the Ustawienia has the three places chosen, and each opens the window', () => {
    const row = () => shortcut.shortcutRows(() => {}).find((one) => named(one, 'shortcut-set').length > 0);
    const names = () => named(row(), 'shortcut-set').map((one) => one.getAttribute('aria-label'));
    const empty = 'Dodaj skrót do ulubionego miejsca';
    assert.match(row().textContent, /^Skróty pod numerkiem 1/);
    assert.deepEqual(names(), [empty, empty, empty]);
    // Tapped far down in the Ustawienia, the window opens from its top.
    sheet().scrollTop = 900;
    named(row(), 'shortcut-set')[1].click();
    assert.equal(sheet().scrollTop, 0);
    pick('news');
    assert.deepEqual(names(), [empty, 'Co nowego?', empty]);
  });

  test('the gold dot: a new entry of „Co nowego?”, and of other places only what waits in that very one', async () => {
    const lit = (id) => {
      unfold();
      press('contextmenu');
      pick(id);
      shortcut.updateShortcut();
      // The circle's, and the number's while the circles are folded too.
      assert.equal(number.classList.contains('shortcut-button--ready'), button.classList.contains('shortcut-circle--ready'));
      return button.classList.contains('shortcut-circle--ready');
    };
    // The Osada's dot is the whole Osada's: no place of it is lit by it.
    play(old({ settlementWaiting: true, professions: { queue: { places: 3, workers: [{ worker: 0, done: [{ kind: 'herbs' }], waiting: [], left: 2 }] } } }));
    assert.deepEqual(['board', 'market', 'news', 'chat', 'queue', 'guild-chest'].map(lit), [false, false, false, false, true, false]);
    answers = {
      '/api/chat/latest': { latest: 4, conversations: [], mentions: { private: {} }, guild: { name: 'Próbna', tag: 'PRO', latest: 0 } },
      '/api/guild/todo': { todo: { chest: true, beast: false, keeper: true }, help: 0 },
      '/api/news/latest': { newest: { id: 13, publishedAt: 5 }, seen: 12, since: 1 },
    };
    await chat.checkChat({ now: true });
    news.watchNews(Date.now());
    await settled();
    assert.deepEqual(['news', 'chat', 'guild-chest', 'guild', 'keeper', 'den', 'board'].map(lit), [true, true, true, true, true, false, false]);
    assert.equal(lit('news') && button.getAttribute('aria-label'), 'Co nowego?, coś czeka');
  });

  test('on a phone a new entry lights the way into the Czat: its round button, or the tab at the edge while it is hidden', async () => {
    const { document } = globalThis;
    const view = document.createElement('div');
    const side = document.createElement('aside');
    side.hidden = true;
    const edge = document.createElement('div');
    for (const [selector, node] of Object.entries({ '#view-game': view, '#side': side, '#edge-tabs': edge })) page.places.set(selector, [node]);
    Object.defineProperty(globalThis.Node.prototype, 'lastChild', { configurable: true, get() { return this.childNodes.at(-1) ?? null; } });
    const bubble = await import('../src/client/chat-bubble.js');
    const round = () => document.body.find((node) => node.classList.contains('chat-bubble'))[0];
    const later = Date.now() + 3600000;
    answers['/api/news/latest'] = { newest: { id: 13, publishedAt: 5 }, seen: 13, since: 1 };
    news.forgetNews();
    news.watchNews(later);
    await settled();
    // Read, all of it: in the chat too.
    chat.chatSeen(9);
    bubble.updateChatBubble();
    assert.equal(round().classList.contains('chat-bubble--news'), false);
    assert.equal(round().getAttribute('aria-label'), 'Czat');
    answers['/api/news/latest'] = { newest: { id: 14, publishedAt: 6 }, seen: 13, since: 1 };
    news.watchNews(later + 3600000);
    await settled();
    assert.ok(round().classList.contains('chat-bubble--news'));
    assert.equal(round().getAttribute('aria-label'), 'Czat, nowy wpis w „Co nowego?”');
    bubble.setChatBubbleOn(false);
    const [tab] = edge.children;
    assert.ok(tab.classList.contains('chat-back--news'));
    assert.equal(tab.getAttribute('aria-label'), 'Przywróć kółko czatu, nowy wpis w „Co nowego?”');
    // Opened, the entry puts them all out.
    news.newsSeen([{ id: 14 }]);
    assert.equal(tab.classList.contains('chat-back--news'), false);
    bubble.setChatBubbleOn(true);
    assert.equal(round().classList.contains('chat-bubble--news'), false);
  });

  test('every place has its picture among the game’s, as wide as it says, with the square within it', () => {
    const source = readFileSync(client('shortcut.js'), 'utf8');
    const squares = [
      ...[...source.matchAll(/art: \['([^']+)', (\d+), (-?\d+), (-?\d+), (\d+)\]/g)].map(([, path, ...numbers]) => [path, ...numbers.map(Number)]),
      ...[...source.matchAll(/campPlace\('[^']+', \['([^']+)', (\d+), (-?\d+), (-?\d+), (\d+)\]/g)].map(([, path, ...numbers]) => [path, ...numbers.map(Number)]),
      ...[...source.matchAll(/art: doorSquare\('([^']+)', (\d+), (\d+), (\d+)\)/g)].map(([, id, ...numbers]) => [`/art/squares/${id}.png`, 126, ...numbers.map(Number)]),
    ];
    // The Skrzynia Konta has two, one without the camp's new board; the gród has the guild's
    // crest and the chat its sign.
    assert.equal(squares.length, Object.values(ALL).flat().length - 1);
    for (const [path, width, left, top, side] of squares) {
      assert.ok(existsSync(client(path.slice(1))), path);
      const file = readFileSync(client(path.slice(1)));
      const [wide, high] = [file.readUInt32BE(16), file.readUInt32BE(20)];
      assert.equal(wide, width, path);
      // Either a part of a scene, whole within it, or a whole thing with some room round it.
      const within = left >= 0 && top >= 0 && left + side <= wide && top + side <= high;
      const whole = left + side >= wide && top + side >= high && left <= 0 && top <= 0;
      assert.ok(within || whole || path.endsWith('guild-gate.png'), path);
    }
  });
});

test('the FAQ no longer sends anyone to a scroll in the top bar', () => {
  assert.doesNotMatch(JSON.stringify(faq), /zwój w górnym pasku/);
  assert.doesNotMatch(JSON.stringify(enFaq), /scroll in the top bar/);
});
