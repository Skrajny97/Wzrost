// The Obóz on a phone's bar below (campBelow in src/client/shortcut.js; the author, 29.12.2026:
// „opcję menu alternatywnego, do wyboru dla graczy, w którym Obóz jest na dole na pasku obok
// Społeczności […] i będą tam wtedy dwa miejsca na wybrane przez gracza odnośniki do miejsc”),
// on just enough of a page (helpers/narrator-page.js): the choice in the Ustawienia, the six
// tabs with the camp's time and dot, the second number with shortcuts beside the first, today's
// menu again, with the golden tent („I tę nową ikonkę Obozu daj tam na górę nawet w widoku
// podstawowym”), and a computer, where nothing changes. And the three circles under a number
// (the author, 31.12.2026: „takie rozwijane kółeczka jak kliknie w slot a sloty po prostu z
// ikonkami "1" i "2"”), each kept on its own and no place in two. The names are synthetic.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import enFaq from '../data/en/faq.json' with { type: 'json' };
import english from '../data/en/strings.json' with { type: 'json' };
import faq from '../data/faq.json' with { type: 'json' };
import { narratorPage, settled, tutorial } from './helpers/narrator-page.js';

const page = narratorPage();

const TODAY = ['Postać', 'Walka', 'Profesje', 'Osada', 'Gracze'];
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
  // The numbers in sight, in the order they stand, and the circles under one of them.
  const holders = () => named(bar, 'shortcut-holder').filter((holder) => !holder.hidden);
  const numbers = () => holders().map((holder) => named(holder, 'shortcut-number')[0].textContent);
  const press = (number) => named(holders()[number - 1], 'shortcut-button')[0].click();
  const unfolded = (number) => !named(holders()[number - 1], 'shortcut-fold')[0].hidden;
  const circles = (number) => {
    if (!unfolded(number)) press(number);
    return named(holders()[number - 1], 'shortcut-circle');
  };
  const places = (number) => circles(number).map((circle) => circle.getAttribute('aria-label'));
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

  test('nobody’s menu changes by itself: the tent up there, five tabs below and one number with shortcuts', () => {
    assert.deepEqual([tent().hidden, tabs(), numbers()], [false, TODAY, ['1']]);
    assert.equal(nav.classList.contains('nav--six'), false);
    assert.deepEqual(settings(), ['Układ menu', 'Skróty pod numerkiem 1']);
    assert.equal(stored.size, 0);
  });

  test('chosen in the Ustawienia, the Obóz stands below beside the Społeczność, and two numbers above, at once', () => {
    menu('Alternatywny');
    assert.deepEqual([tent().hidden, tabs(), numbers()], [true, SIX, ['1', '2']]);
    assert.ok(nav.classList.contains('nav--six'));
    assert.equal(camp().find((node) => node.tagName === 'IMG')[0].getAttribute('src'), '/art/nav/camp.png');
    assert.deepEqual([...stored], [['wzrost.menu.7', 'camp']]);
    // The window still open has the second one's row now.
    assert.deepEqual(rows.map((row) => Boolean(row.hidden)), [false, false, false]);
    assert.deepEqual(settings(), ['Układ menu', 'Skróty pod numerkiem 1', 'Skróty pod numerkiem 2']);
    draw('oboz');
    assert.equal(camp().getAttribute('aria-current'), 'page');
    // Another character on the device has its own menu.
    state.character = character({ id: 8 });
    draw();
    assert.deepEqual([tent().hidden, tabs(), numbers()], [false, TODAY, ['1']]);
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

  test('the tab of the players, closed, says when it opens', () => {
    menu('Alternatywny');
    state.character = character({ features: ['stats'] });
    draw();
    const people = nav.children.at(-1);
    assert.deepEqual([label(people), named(people, 'nav-hint')[0].textContent, people.getAttribute('href')], ['Gracze', 'poz. 5', '#/spolecznosc']);
    assert.equal(english.Gracze, 'Players');
  });

  test('a number unfolds its three circles and folds them again; only one of the two is open', () => {
    menu('Alternatywny');
    assert.deepEqual([unfolded(1), unfolded(2)], [false, false]);
    press(1);
    assert.deepEqual([unfolded(1), unfolded(2), named(holders()[0], 'shortcut-button')[0].getAttribute('aria-expanded')], [true, false, 'true']);
    assert.deepEqual(places(1), [EMPTY, EMPTY, EMPTY]);
    press(2);
    assert.deepEqual([unfolded(1), unfolded(2)], [false, true]);
    press(2);
    assert.deepEqual([unfolded(1), unfolded(2), named(holders()[1], 'shortcut-button')[0].getAttribute('aria-expanded')], [false, false, 'false']);
  });

  test('the place a player had before 31.12.2026 is in the first circle of its number', () => {
    stored.set('wzrost.shortcut.7', 'guild').set('wzrost.shortcut-2.7', 'bag').set('wzrost.menu.7', 'camp');
    state.character = character({ id: 1 });
    draw();
    state.character = character();
    draw();
    assert.deepEqual([places(1), places(2)], [['Gród', EMPTY, EMPTY], ['Plecak', EMPTY, EMPTY]]);
  });

  const withHouse = () => {
    state.character = character({ camp: { construction: null, buildings: [], house: { level: 1 } } });
    menu('Alternatywny');
  };
  test('each circle is chosen, changed and emptied on its own, and no place stands in two', () => {
    withHouse();
    // An empty one opens the window with a tap; one chosen, the circles are open to choose the
    // next at once.
    circles(1)[0].click();
    assert.equal(named(sheet(), 'sheet-title')[0].textContent, 'Nowy skrót');
    tile('guild').click();
    assert.equal(page.toastBox.textContent, 'Gotowe. Przytrzymaj kółeczko, żeby zmienić skrót.');
    assert.ok(unfolded(1));
    choose(circles(1)[2], 'house');
    choose(circles(2)[1], 'bag');
    assert.deepEqual([places(1), places(2)], [['Gród', EMPTY, 'Chata'], [EMPTY, 'Plecak', EMPTY]]);
    assert.deepEqual(['wzrost.shortcut.7', 'wzrost.shortcut-c.7', 'wzrost.shortcut-2b.7'].map((key) => stored.get(key)), ['guild', 'house', 'bag']);
    // A tap goes there, and the circles fold.
    circles(2)[1].click();
    assert.equal(globalThis.location.hash, '#/postac/plecak');
    assert.equal(unfolded(2), false);
    circles(1)[0].click();
    assert.equal(globalThis.location.hash, '#/gildia');
    // The window marks the circle's own place and dims the others'; one of theirs taken, the
    // two change places.
    hold(circles(2)[1]);
    assert.equal(named(sheet(), 'sheet-title')[0].textContent, 'Zmień skrót');
    assert.deepEqual([tile('bag').getAttribute('aria-pressed'), tile('guild').getAttribute('aria-pressed')], ['true', 'false']);
    assert.deepEqual(['bag', 'guild', 'house', 'queue'].map((id) => tile(id)?.classList.contains('shortcut-tile--beside')), [false, true, true, undefined]);
    tile('guild').click();
    assert.deepEqual([places(1), places(2)], [['Plecak', EMPTY, 'Chata'], [EMPTY, 'Gród', EMPTY]]);
    // To an empty one it moves, and „Bez skrótu” empties one.
    choose(circles(1)[1], 'house');
    assert.deepEqual(places(1), ['Plecak', 'Chata', EMPTY]);
    hold(circles(1)[0]);
    named(sheet(), 'shortcut-none')[0].click();
    assert.equal(page.toastBox.textContent, 'Skrót usunięty.');
    assert.deepEqual(places(1), [EMPTY, 'Chata', EMPTY]);
  });

  test('the number has a dot while something waits in one of its places', () => {
    withHouse();
    choose(circles(1)[1], 'house');
    const button = (number) => named(holders()[number - 1], 'shortcut-button')[0];
    const dots = () => [1, 2].map((number) => button(number).classList.contains('shortcut-button--ready'));
    assert.deepEqual([dots(), button(1).getAttribute('aria-label')], [[false, false], 'Skróty 1']);
    try {
      state.houseNews = { room: 0 };
      shortcut.updateShortcut();
      assert.deepEqual([dots(), button(1).getAttribute('aria-label')], [[true, false], 'Skróty 1, coś czeka']);
      assert.equal(places(1)[1], 'Chata, coś czeka');
    } finally {
      state.houseNews = null;
    }
  });

  test('today’s menu again keeps the second number’s places for later, still in one place only', () => {
    menu('Alternatywny');
    choose(circles(1)[0], 'guild');
    choose(circles(2)[0], 'bag');
    menu('Podstawowy');
    assert.deepEqual([tent().hidden, tabs(), numbers(), places(1)], [false, TODAY, ['1'], ['Gród', EMPTY, EMPTY]]);
    assert.deepEqual([...stored.keys()].sort(), ['wzrost.shortcut-2.7', 'wzrost.shortcut.7']);
    menu('Alternatywny');
    assert.deepEqual(places(2), ['Plecak', EMPTY, EMPTY]);
    // The hidden one's place chosen for the first meanwhile: not dimmed in its window, and
    // not in both afterwards.
    menu('Podstawowy');
    hold(circles(1)[0]);
    assert.equal(tile('bag').classList.contains('shortcut-tile--beside'), false);
    tile('bag').click();
    menu('Alternatywny');
    assert.deepEqual([places(1), places(2)], [['Plecak', EMPTY, EMPTY], ['Gród', EMPTY, EMPTY]]);
  });

  test('a computer has the camp in its menu anyway: no choice, one number and the whole name', () => {
    menu('Alternatywny');
    stored.set('insight.layout', 'desktop');
    draw();
    assert.deepEqual(tabs(), ['Postać', 'Walka', 'Obóz', 'Profesje', 'Osada', 'Gracze']);
    assert.equal(nav.classList.contains('nav--six'), false);
    assert.deepEqual(numbers(), ['1']);
    assert.deepEqual(settings(), ['Skróty pod numerkiem 1']);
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
  const first = (text) => text.replace('{number}', '1');
  for (const name of ['Skróty pod numerkiem {number}', 'Układ menu', 'Alternatywny']) {
    assert.ok(answer.includes(`„${first(name)}”`), name);
    assert.ok(translated.includes(`“${first(english[name])}”`), english[name]);
  }
});
