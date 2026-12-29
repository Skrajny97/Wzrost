// The Walka's board of squares (src/client/combat-modes.js; 1778 A, the
// author, 15.12.2026: „zamienie kafelków z napisami na Kwadraty
// przenoszące do danego modułu, do tych kwadratów tła odpowiednie z
// PixelLab i pod nimi podpisy”), on just enough of a page
// (helpers/narrator-page.js): its five parts in their order, each a square
// with its scene and its name under it, leading to its own address; a part
// still locked grey with its lock and level, and no link; a gold dot on
// the Eksploracja while an exploration's report waits, on the Postrach
// Krainy while a Skrzynia Bossa waits and on the Kultywacja once a
// meditation has ended, never on a part still locked; a part whose unlock
// the deployment lacks left out. An Awatar's Kultywacja ended lights the
// Kultywacja as the character's does (26.11.2026). The Walka tab lights
// while any square does (#423, 17.12.2026), and a Kultywacja ended lights the
// Profesje too, as an order of the queues (29.12.2026). A part's
// screen has its name with "Powrót" to the board; until a second part
// opens, the Walka tab goes straight to the Eksploracja under the Walka's
// name, and the board's address leads there.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const unlocks = [
  { id: 'portals', name: 'Portale', level: 5 },
  { id: 'world-boss', name: 'Postrach Krainy', level: 15 },
  { id: 'cultivation', name: 'Kultywacja', level: 20 },
  { id: 'towers', name: 'Wieże', level: 50 },
];
const ALL = ['portals', 'world-boss', 'cultivation', 'towers'];

describe("the Walka's board of squares", () => {
  let state;
  let modes;
  let kept;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { content: state.content, character: state.character, chests: state.worldBossChests };
    state.content = { ...state.content, unlocks };
    modes = await import('../src/client/combat-modes.js');
  });
  after(() => {
    state.content = kept.content;
    state.character = kept.character;
    state.worldBossChests = kept.chests;
  });

  const character = (features, activity = null, level = features.length > 0 ? 146 : 1) => {
    state.character = { id: 1, level, features, activity };
  };
  const byClass = (node, name) => node.find((one) => one.classList.contains(name));
  // The board's squares, each with its part, tag, address, name, level and
  // dot, and whether its scene is there.
  function shown() {
    const container = globalThis.document.createElement('main');
    modes.mountCombatHub(container);
    const [heading, nav] = container.children;
    assert.equal(heading.textContent, 'Walka');
    assert.equal(nav.getAttribute('aria-label'), 'Rodzaj walki');
    const doors = byClass(nav, 'combat-door').map((door) => ({
      door,
      mode: door.getAttribute('data-mode'),
      tag: door.tagName,
      href: door.getAttribute('href'),
      name: byClass(door, 'combat-door-name')[0].childNodes[0],
      locked: door.classList.contains('combat-door--locked'),
      level: byClass(door, 'combat-door-level')[0]?.textContent ?? null,
      lock: byClass(door, 'combat-door-lock').length > 0,
      scene: byClass(door, 'combat-door-art')[0]?.getAttribute('src') ?? null,
      dot: byClass(door, 'community-dot')[0]?.getAttribute('aria-label') ?? null,
    }));
    return { container, doors };
  }
  const door = (doors, mode) => doors.find((one) => one.mode === mode);

  test('five squares in their order, each with its scene and its name, a link to its own address', () => {
    character(ALL);
    const { doors } = shown();
    assert.deepEqual(
      doors.map((one) => [one.mode, one.name, one.tag, one.href]),
      [
        ['explore', 'Eksploracja', 'A', '#/walka'],
        ['portals', 'Portale', 'A', '#/portale'],
        ['towers', 'Wieże', 'A', '#/wieze'],
        ['world-boss', 'Postrach Krainy', 'A', '#/postrach'],
        ['cultivation', 'Kultywacja', 'A', '#/kultywacja'],
      ],
    );
    assert.deepEqual(
      doors.map((one) => one.scene),
      doors.map((one) => `/art/squares/combat-${one.mode}.png`),
    );
    assert.ok(doors.every((one) => !one.locked && !one.lock && one.level === null));
  });

  test('a part still locked is grey with its lock and level, no link, and no dot lights it', () => {
    character(['portals'], { kind: 'cultivation', endsAt: Date.now() - 5000 }, 5);
    state.worldBossChests = 2;
    const { doors } = shown();
    assert.deepEqual(
      doors.map((one) => [one.mode, one.tag, one.locked, one.lock, one.level]),
      [
        ['explore', 'A', false, false, null],
        ['portals', 'A', false, false, null],
        ['towers', 'DIV', true, true, 'poz. 50'],
        ['world-boss', 'DIV', true, true, 'poz. 15'],
        ['cultivation', 'DIV', true, true, 'poz. 20'],
      ],
    );
    assert.equal(door(doors, 'towers').href, null);
    assert.equal(door(doors, 'towers').door.getAttribute('aria-label'), 'Wieże: od poziomu postaci 50');
    assert.ok(doors.every((one) => one.dot === null));
    assert.equal(modes.combatModeNews('world-boss'), null);
    state.worldBossChests = 0;
  });

  test('a dot on the Eksploracja while its report waits, on the Postrach Krainy while a chest waits, on the Kultywacja once a meditation has ended', () => {
    character(ALL);
    state.worldBossChests = 0;
    assert.ok(shown().doors.every((one) => one.dot === null));
    state.worldBossChests = 1;
    let { doors } = shown();
    assert.equal(door(doors, 'world-boss').dot, 'czeka do odebrania');
    assert.equal(door(doors, 'cultivation').dot, null);
    // A meditation under way lights nothing; one ended does, a hunt ended not.
    state.worldBossChests = 0;
    character(ALL, { kind: 'cultivation', endsAt: Date.now() + 60000 });
    assert.equal(door(shown().doors, 'cultivation').dot, null);
    character(ALL, { kind: 'cultivation', endsAt: Date.now() - 5000 });
    ({ doors } = shown());
    assert.equal(door(doors, 'cultivation').dot, 'raport czeka');
    assert.deepEqual(
      doors.filter((one) => one.dot).map((one) => one.mode),
      ['cultivation'],
    );
    // An exploration under way lights nothing; one ended lights the
    // Eksploracja alone (#423).
    character(ALL, { kind: 'hunt', endsAt: Date.now() + 60000 });
    assert.ok(shown().doors.every((one) => one.dot === null));
    character(ALL, { kind: 'hunt', endsAt: Date.now() - 5000 });
    ({ doors } = shown());
    assert.deepEqual(
      doors.filter((one) => one.dot).map((one) => [one.mode, one.dot]),
      [['explore', 'raport czeka']],
    );
  });

  test("the Walka tab lights while any square does (#423); an Awatar's Kultywacja ended lights the Walka and the Profesje, where its queue is", async () => {
    const layout = await import('../src/client/layout.js');
    page.places.set('#nav-main', [globalThis.document.createElement('nav')]);
    page.places.set('#nav-character', [globalThis.document.createElement('nav')]);
    const tabs = () => {
      layout.updateNav({ kind: 'main', active: 'postac' });
      const all = globalThis.document.querySelector('#nav-main').children;
      const tab = (id) => all.find((node) => node.getAttribute('data-tab') === id);
      return { walka: tab('walka'), profesje: tab('profesje') };
    };
    const lit = (node) => node.classList.contains('nav-item--ready');
    const setUp = (activity = null, avatar = null) => {
      character([...ALL, 'stats', 'skills', 'professions', 'settlement', 'community'], activity);
      state.character.professions = { avatar: { owned: true, activity: avatar, second: { owned: false, activity: null } } };
    };
    state.worldBossChests = 0;
    setUp();
    assert.equal(modes.combatNews(), null);
    let { walka, profesje } = tabs();
    assert.equal(lit(walka), false);
    assert.equal(lit(profesje), false);
    // An exploration ended.
    setUp({ kind: 'hunt', endsAt: Date.now() - 5000 });
    assert.equal(modes.combatNews(), 'raport czeka');
    ({ walka } = tabs());
    assert.equal(lit(walka), true);
    assert.equal(walka.getAttribute('aria-label'), 'Walka, raport czeka');
    // A Skrzynia Bossa to open.
    setUp();
    state.worldBossChests = 2;
    assert.equal(modes.combatNews(), 'czeka do odebrania');
    ({ walka } = tabs());
    assert.equal(lit(walka), true);
    assert.equal(walka.getAttribute('aria-label'), 'Walka, czeka do odebrania');
    state.worldBossChests = 0;
    // The Awatar's Kultywacja ended: the Walka lights, and the Profesje, where
    // it is an order of its queue as a work is; its work in a profession
    // ended lights the Profesje alone.
    setUp(null, { kind: 'cultivation', endsAt: Date.now() + 60000 });
    ({ walka, profesje } = tabs());
    assert.deepEqual([lit(walka), lit(profesje)], [false, false]);
    setUp(null, { kind: 'cultivation', endsAt: Date.now() - 5000 });
    ({ walka, profesje } = tabs());
    assert.deepEqual([lit(walka), lit(profesje)], [true, true]);
    setUp(null, { kind: 'herbs', endsAt: Date.now() - 5000 });
    ({ walka, profesje } = tabs());
    assert.equal(lit(walka), false);
    assert.equal(lit(profesje), true);
    // A part still locked never lights the tab.
    character(['stats', 'skills', 'professions', 'settlement', 'community'], { kind: 'cultivation', endsAt: Date.now() - 5000 });
    assert.equal(modes.combatNews(), null);
  });

  test("an Awatar's Kultywacja ended lights the Kultywacja too, its work ended not (26.11.2026)", () => {
    state.worldBossChests = 0;
    const withAvatars = (first, second = null) => {
      character(ALL);
      state.character.professions = { avatar: { owned: true, activity: first, second: { owned: true, activity: second } } };
    };
    withAvatars({ kind: 'cultivation', endsAt: Date.now() + 60000 });
    assert.equal(door(shown().doors, 'cultivation').dot, null);
    withAvatars({ kind: 'cultivation', endsAt: Date.now() - 5000 });
    assert.equal(door(shown().doors, 'cultivation').dot, 'raport czeka');
    withAvatars(null, { kind: 'cultivation', endsAt: Date.now() - 5000 });
    assert.equal(door(shown().doors, 'cultivation').dot, 'raport czeka');
    withAvatars({ kind: 'herbs', endsAt: Date.now() - 5000 });
    assert.equal(door(shown().doors, 'cultivation').dot, null);
  });

  test("a Kultywacja ended lights the Kultywacja also while the queue it was in goes on to something else (29.12.2026)", () => {
    state.worldBossChests = 0;
    character(ALL, { kind: 'herbs', endsAt: Date.now() + 60000 });
    const queue = (done) => ({ places: 3, workers: [{ worker: 0, done, waiting: [], left: 0 }] });
    state.character.professions = { avatar: { owned: false, activity: null }, queue: queue([{ id: 1, kind: 'cultivation', endsAt: Date.now() - 5000 }]) };
    assert.equal(door(shown().doors, 'cultivation').dot, 'raport czeka');
    state.character.professions.queue = queue([{ id: 1, kind: 'herbs', endsAt: Date.now() - 5000 }]);
    assert.equal(door(shown().doors, 'cultivation').dot, null);
  });

  test('a part whose unlock the deployment lacks is left out', () => {
    character(ALL);
    state.content = { ...state.content, unlocks: unlocks.filter((unlock) => unlock.id !== 'world-boss') };
    try {
      assert.deepEqual(
        shown().doors.map((one) => one.mode),
        ['explore', 'portals', 'towers', 'cultivation'],
      );
    } finally {
      state.content = { ...state.content, unlocks };
    }
  });

  test('a part\'s screen has its name with "Powrót" to the board', () => {
    character(ALL);
    assert.equal(modes.combatHome(), '#/walki');
    for (const [mode, name] of [
      ['explore', 'Eksploracja'],
      ['world-boss', 'Postrach Krainy'],
    ]) {
      const [heading, ...rest] = modes.combatHeading(mode);
      assert.deepEqual(rest, []);
      assert.ok(heading.classList.contains('page-heading--back'));
      assert.equal(byClass(heading, 'page-title')[0].textContent, name);
      const back = byClass(heading, 'back-button')[0];
      assert.equal(back.getAttribute('href'), '#/walki');
      assert.equal(back.textContent, 'Powrót');
    }
  });

  test('until a second part opens, the tab goes to the Eksploracja under the Walka\'s name, and the board\'s address leads there', () => {
    character([], null, 2);
    assert.equal(modes.combatHubOn(), false);
    assert.equal(modes.combatHome(), '#/walka');
    const [heading, ...rest] = modes.combatHeading('explore');
    assert.deepEqual(rest, []);
    assert.equal(heading.textContent, 'Walka');
    assert.equal(byClass(heading, 'back-button').length, 0);
    const replaced = [];
    globalThis.location.replace = (hash) => replaced.push(hash);
    try {
      const container = globalThis.document.createElement('main');
      modes.mountCombatHub(container);
      assert.deepEqual(replaced, ['#/walka']);
      assert.equal(container.children.length, 0);
    } finally {
      delete globalThis.location.replace;
    }
    // With the Portale open the tab leads to the board.
    character(['portals'], null, 5);
    assert.equal(modes.combatHubOn(), true);
    assert.equal(modes.combatHome(), '#/walki');
  });
});
