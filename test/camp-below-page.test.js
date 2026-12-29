// The Obóz on a phone's bar below (campBelow in src/client/shortcut.js; the author, 29.12.2026:
// „opcję menu alternatywnego, do wyboru dla graczy, w którym Obóz jest na dole na pasku obok
// Społeczności […] i będą tam wtedy dwa miejsca na wybrane przez gracza odnośniki do miejsc”),
// on just enough of a page (helpers/narrator-page.js): the choice in the Ustawienia, the six
// tabs with the camp's time and dot, the second shortcut in the tent's place, each kept on its
// own and no place in both, today's menu again, with the golden tent („I tę nową ikonkę Obozu
// daj tam na górę nawet w widoku podstawowym”), and a computer, where nothing changes. The
// names are synthetic.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import enFaq from '../data/en/faq.json' with { type: 'json' };
import english from '../data/en/strings.json' with { type: 'json' };
import faq from '../data/faq.json' with { type: 'json' };
import { narratorPage, settled, tutorial } from './helpers/narrator-page.js';

const page = narratorPage();

const TODAY = ['Postać', 'Walka', 'Profesje', 'Osada', 'Społeczność'];
const SIX = ['Postać', 'Walka', 'Profesje', 'Osada', 'Obóz', 'Gracze'];
const EMPTY = 'Dodaj skrót do ulubionego miejsca';
const character = (more = {}) => ({
  id: 7,
  name: 'Wytrwała',
  className: 'Wojownik',
  level: 146,
  classLevel: 99,
  features: ['stats', 'skills', 'professions', 'settlement', 'community', 'towers'],
  freePoints: 0,
  gold: 92200000,
  systemPoints: 740,
  resources: {},
  timePoints: 0,
  timePointsGain: { since: Date.now(), minutes: 10 },
  camp: { construction: null, buildings: [] },
  ...Object.fromEntries(['hp', 'maxHp', 'mana', 'maxMana', 'xp', 'xpToNext', 'classXp', 'classXpToNext'].map((name) => [name, 100])),
  skills: { ready: false },
  guildTag: 'PRO',
  activity: null,
  tutorial: null,
  ...more,
});

describe('the Obóz on the bar below', () => {
  const stored = new Map();
  let state;
  let layout;
  let shortcut;
  let bar;
  let nav;
  let rows;
  const named = (node, name) => node.find((one) => one.classList.contains(name));
  const label = (item) => named(item, 'nav-label')[0].textContent;
  const tabs = () => nav.children.filter((item) => item.classList.contains('nav-item')).map(label);
  const camp = () => nav.children.find((item) => item.getAttribute('href') === '#/oboz');
  const tent = () => named(bar, 'camp-button')[0];
  // The shortcuts in sight, in the order they stand.
  const buttons = () => named(bar, 'shortcut-button').filter((button) => !button.hidden);
  const places = () => buttons().map((button) => button.getAttribute('aria-label'));
  const sheet = () => globalThis.document.querySelector('#sheet');
  const tile = (id) => named(sheet(), 'shortcut-tile').find((one) => one.getAttribute('data-place') === id);
  const draw = (active = 'walka') => {
    layout.updateTopbar();
    layout.updateNav({ kind: 'main', active });
  };
  // The Ustawienia opened: their rows of the menu and the shortcuts.
  const settings = () => {
    rows = [shortcut.shortcutRows(() => draw())].flat();
    return rows.filter((row) => !row.hidden).map((row) => row.children[0].textContent);
  };
  const menu = (name) => {
    settings();
    rows[0].find((node) => node.tagName === 'BUTTON' && node.textContent === name)[0].click();
  };
  const hold = (button) => button.dispatchEvent({ type: 'contextmenu', preventDefault() {} });
  const choose = (button, id) => {
    hold(button);
    tile(id).click();
  };

  before(async () => {
    await page.ready;
    ({ state } = page);
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? ({ 'insight.motion': 'off', 'insight.narratorVoice': 'off' }[key] ?? null), setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    page.places.set('#sheet', [globalThis.document.createElement('dialog')]);
    // A tab of the bar as the game looks for it.
    const lookUp = globalThis.document.querySelector;
    globalThis.document.querySelector = (selector) => (selector.startsWith('#nav-main > ') ? (nav.children.find((item) => item.matches(selector.slice(12))) ?? null) : lookUp(selector));
    state.content = { ...state.content, resources: [], unlocks: ['stats', 'skills', 'professions', 'settlement', 'community', 'towers'].map((id) => ({ id, level: 5 })), settlementPlaces: [], community: { sections: [] }, guildBoard: { places: [{ id: 'hall', parts: ['chest', 'beast'] }] } };
    layout = await import('../src/client/layout.js');
    shortcut = await import('../src/client/shortcut.js');
  });
  beforeEach(() => {
    stored.clear();
    globalThis.location.hash = '#/walka';
    globalThis.window.innerWidth = 390;
    page.toastBox.textContent = '';
    // Another character first: each test starts from what this device keeps.
    state.character = character({ id: 1 });
    bar = globalThis.document.createElement('header');
    nav = globalThis.document.createElement('nav');
    page.places.set('#topbar', [bar]);
    page.places.set('#nav-main', [nav]);
    page.places.set('#nav-character', [globalThis.document.createElement('nav')]);
    layout.buildTopbar(() => {});
    state.character = character();
    draw();
  });

  test('today’s menu has the golden tent up there too, with its word, each pixel of it as many whole ones of the screen', () => {
    const picture = () => tent().find((node) => node.tagName === 'IMG')[0];
    assert.equal(picture().getAttribute('src'), '/art/nav/camp.png');
    assert.equal(tent().find((node) => node.tagName === 'SVG').length, 0);
    assert.equal(named(tent(), 'camp-label')[0].textContent, 'Obóz');
    const { devicePixelRatio, innerWidth } = globalThis.window;
    // How many pixels of the screen one of the picture's 32 takes, and how wide the tent, 24
    // of them, is on the page.
    const at = (ratio, width) => {
      Object.assign(globalThis.window, { devicePixelRatio: ratio, innerWidth: width });
      layout.updateTopbar();
      const side = Number.parseFloat(picture().style.width);
      return [Math.round((side * ratio) / 32 * 1000) / 1000, (side * 24) / 32];
    };
    try {
      for (const [ratio, width, pixels] of [[1, 390, 1], [1.5, 600, 1], [2, 390, 2], [2.625, 412, 3], [2.75, 393, 3], [2.8125, 384, 3], [3, 360, 3], [3.5, 412, 4], [2, 320, 2], [2.3, 313, 2], [2.6, 277, 2], [3.9, 277, 4]]) {
        const [whole, wide] = at(ratio, width);
        assert.equal(whole, pixels, `${ratio} at ${width} px`);
        assert.ok(wide <= (width > 340 ? 30 : 26), `${wide} px at ${width} px`);
      }
    } finally {
      Object.assign(globalThis.window, { devicePixelRatio, innerWidth });
    }
  });

  test('nobody’s menu changes by itself: the tent up there, five tabs below and one shortcut', () => {
    assert.deepEqual([tent().hidden, tabs(), places()], [false, TODAY, [EMPTY]]);
    assert.equal(nav.classList.contains('nav--six'), false);
    assert.deepEqual(settings(), ['Układ menu', 'Skrót na górnym pasku']);
    assert.equal(stored.size, 0);
  });

  test('chosen in the Ustawienia, the Obóz stands below beside the Społeczność, and two shortcuts above, at once', () => {
    menu('Alternatywny');
    assert.deepEqual([tent().hidden, tabs(), places()], [true, SIX, [EMPTY, EMPTY]]);
    assert.ok(nav.classList.contains('nav--six'));
    assert.equal(camp().find((node) => node.tagName === 'IMG')[0].getAttribute('src'), '/art/nav/camp.png');
    assert.deepEqual([...stored], [['wzrost.menu.7', 'camp']]);
    // The window still open has the second one's row now.
    assert.deepEqual(rows.map((row) => Boolean(row.hidden)), [false, false, false]);
    assert.deepEqual(settings(), ['Układ menu', 'Skrót na górnym pasku', 'Drugi skrót na górnym pasku']);
    draw('oboz');
    assert.equal(camp().getAttribute('aria-current'), 'page');
    // Another character on the device has its own menu.
    state.character = character({ id: 8 });
    draw();
    assert.deepEqual([tent().hidden, tabs(), places()], [false, TODAY, [EMPTY]]);
  });

  test('the tab has the tent’s time and dot; the narrowest phones light it without the time, as the tent', () => {
    menu('Alternatywny');
    const building = { id: 'sawmill', name: 'Tartak', endsAt: Date.now() + 2 * 3600000 - 500 };
    state.character = character({ camp: { construction: building, buildings: [] } });
    draw();
    assert.ok(camp().classList.contains('nav-item--busy'));
    assert.match(label(camp()), /^(2:00:00|1:59:59)$/);
    assert.equal(camp().getAttribute('aria-label'), 'Obóz, budowa: Tartak');
    globalThis.window.innerWidth = 340;
    draw();
    assert.equal(label(camp()), 'Obóz');
    assert.ok(camp().classList.contains('nav-item--busy'));
    globalThis.window.innerWidth = 341;
    layout.updateNavTimers();
    assert.notEqual(label(camp()), 'Obóz');
    // The build done: the name again.
    state.character = character();
    layout.updateNavTimers();
    assert.deepEqual([label(camp()), camp().classList.contains('nav-item--busy'), camp().getAttribute('aria-label')], ['Obóz', false, 'Obóz']);
    // The gold dot once something waits there, as on the tent: a training that has ended.
    assert.equal(camp().classList.contains('nav-item--ready'), false);
    state.character = character({ camp: { construction: null, buildings: [{ id: 'training-yard', training: { current: { endsAt: Date.now() - 1000 } } }] } });
    layout.updateNavTimers();
    assert.ok(camp().classList.contains('nav-item--ready'));
    assert.equal(camp().getAttribute('aria-label'), 'Obóz, trening do odebrania');
  });

  test('the short name is only on this bar, and a closed Społeczność says when it opens', () => {
    menu('Alternatywny');
    state.character = character({ features: ['stats'] });
    draw();
    const people = nav.children.at(-1);
    assert.deepEqual([label(people), named(people, 'nav-hint')[0].textContent, people.getAttribute('href')], ['Gracze', 'poz. 5', '#/spolecznosc']);
    assert.equal(english.Gracze, 'Players');
    assert.equal(english['Społeczność'], 'Community');
  });

  test('each shortcut is chosen, changed and emptied on its own, and no place stands in both', () => {
    menu('Alternatywny');
    const [second, first] = buttons();
    choose(first, 'guild');
    choose(second, 'bag');
    assert.deepEqual(places(), ['Plecak', 'Gród']);
    assert.deepEqual([stored.get('wzrost.shortcut.7'), stored.get('wzrost.shortcut-2.7')], ['guild', 'bag']);
    second.click();
    assert.equal(globalThis.location.hash, '#/postac/plecak');
    first.click();
    assert.equal(globalThis.location.hash, '#/gildia');
    // The window says whose it is, marks its place and dims the other's; that one taken, the
    // two change places.
    hold(second);
    assert.equal(named(sheet(), 'sheet-title')[0].textContent, 'Drugi skrót na górnym pasku');
    assert.deepEqual([tile('bag').getAttribute('aria-pressed'), tile('guild').getAttribute('aria-pressed')], ['true', 'false']);
    assert.deepEqual([tile('bag'), tile('guild')].map((one) => one.classList.contains('shortcut-tile--beside')), [false, true]);
    tile('guild').click();
    assert.deepEqual(places(), ['Gród', 'Plecak']);
    // To an empty one it moves.
    hold(first);
    named(sheet(), 'shortcut-none')[0].click();
    assert.equal(page.toastBox.textContent, 'Skrót usunięty.');
    assert.deepEqual(places(), ['Gród', EMPTY]);
    choose(first, 'guild');
    assert.deepEqual(places(), [EMPTY, 'Gród']);
    // An empty one opens its own window.
    second.click();
    assert.equal(named(sheet(), 'sheet-title')[0].textContent, 'Drugi skrót na górnym pasku');
  });

  test('today’s menu again keeps the second choice for later, still in one place only', () => {
    menu('Alternatywny');
    choose(buttons()[1], 'guild');
    choose(buttons()[0], 'bag');
    menu('Podstawowy');
    assert.deepEqual([tent().hidden, tabs(), places()], [false, TODAY, ['Gród']]);
    assert.deepEqual([...stored.keys()].sort(), ['wzrost.shortcut-2.7', 'wzrost.shortcut.7']);
    menu('Alternatywny');
    assert.deepEqual(places(), ['Plecak', 'Gród']);
    // The hidden one's place chosen for the first meanwhile: not dimmed in its window, and
    // not in both afterwards.
    menu('Podstawowy');
    hold(buttons()[0]);
    assert.equal(tile('bag').classList.contains('shortcut-tile--beside'), false);
    tile('bag').click();
    menu('Alternatywny');
    assert.deepEqual(places(), ['Gród', 'Plecak']);
  });

  test('a computer has the camp in its menu anyway: no choice, one shortcut and the whole name', () => {
    menu('Alternatywny');
    stored.set('insight.layout', 'desktop');
    draw();
    assert.deepEqual(tabs(), ['Postać', 'Walka', 'Obóz', 'Profesje', 'Osada', 'Społeczność']);
    assert.equal(nav.classList.contains('nav--six'), false);
    assert.equal(buttons().length, 1);
    assert.deepEqual(settings(), ['Skrót na górnym pasku']);
  });

  test('the narrator’s lead to the camp finds the tab with the tent gone', async () => {
    menu('Alternatywny');
    const lines = tutorial.lines.slice(0, tutorial.lines.findIndex(({ id }) => id === 'lead-camp'));
    state.user = { skipTutorials: false };
    state.character = character({ features: ['stats'], level: 2, tutorial: lines.map(({ id }) => id) });
    draw();
    page.places.set('.camp-button, #nav-main > .nav-item[href="#/oboz"]', [tent(), camp()]);
    const lights = () => globalThis.document.body.find((node) => node.classList.contains('guide'));
    try {
      page.narrator.narrate('#/walka');
      await settled();
      assert.equal(lights().length, 1);
      assert.match(lights()[0].textContent, /Zajrzyjmy do Twojego obozu\./);
    } finally {
      state.character = null;
      page.narrator.narrate();
    }
  });
});

test('the FAQ calls the choice as the Ustawienia do, in both languages', () => {
  const answer = faq.entries.find(({ id }) => id === 'top-shortcut').answer;
  const translated = enFaq.entries['top-shortcut'].answer;
  for (const name of ['Skrót na górnym pasku', 'Układ menu', 'Alternatywny']) {
    assert.ok(answer.includes(`„${name}”`), name);
    assert.ok(translated.includes(`“${english[name]}”`), english[name]);
  }
});
