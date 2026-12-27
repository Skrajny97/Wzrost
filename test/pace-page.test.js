// The page of the game, whose Osada opens in modules (data/pace.json;
// DECISIONS.md, „Tempo serwera w jednym miejscu”, 3558-A, and „Dwa razy
// wolniejsze poziomy i ograniczenia poziomów na serwerze 0”), on just enough
// of a page (helpers/narrator-page.js): the board and the computer's menu show
// the open places and the one module that opens next, a closed place says from
// which level it opens, the narrator speaks of what is open, and whatever
// leads to a place waits for it. Server 1 opens the same at the same levels
// (test/pace.test.js). Where the data has no pace („data”) the whole Osada
// opens at once, as it did until 0.8.95. The names are synthetic.

import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { publicContent } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { runInLanguage } from '../src/server/i18n.js';
import { varsOf } from '../tools/legal-pages.mjs';
import { loadData } from '../tools/validate-data.mjs';
import { drawnPage } from './helpers/drawn-page.js';
import { button, cards, narratorPage, settled, tutorial } from './helpers/narrator-page.js';

const page = narratorPage();
const raw = loadData();
const VARS = varsOf();
// The page's content as a server of `pace` gives it, with the game's switches.
function contentOf(pace) {
  readFeatures({ ...VARS, PACE: pace });
  try {
    return runInLanguage('pl', () => JSON.parse(JSON.stringify(publicContent())));
  } finally {
    readFeatures(VARS);
  }
}
const CONTENT = { data: contentOf('data'), 0: contentOf('0') };
const ENGINE = { data: e.buildContent(raw), 0: e.buildContent(e.withPace(raw, '0')) };
const ALL = CONTENT.data.settlementPlaces.map((place) => place.id);

let state;
let client;
let narrator;
let settlement;
let answer;
const sheet = {};
before(async () => {
  await page.ready;
  ({ narrator, state } = page);
  client = await import('../src/client/state.js');
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.window.removeEventListener = () => {};
  globalThis.location = { hash: '#/osada', replace: (hash) => (sheet.replaced = hash) };
  // Opened from no view of the game: „Powrót” goes by its address.
  globalThis.history = { state: null };
  sheet.node = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [sheet.node]);
  const others = globalThis.fetch;
  globalThis.fetch = async (path, options) => (path === '/api/settlement' ? new Response(JSON.stringify({ settlement: answer }), { status: 200 }) : others(path, options));
  settlement = await import('../src/client/screens/settlement.js');
});
// A character of `level` and of its class's `classLevel` on the server of
// `pace`; `kept`: the level it had on the day the openings went up.
function on(pace, level, classLevel = level, { kept, ...more } = {}) {
  state.content = CONTENT[pace];
  state.character = {
    id: 1,
    name: 'Mira',
    classId: 'warrior',
    appearance: 'female',
    level,
    classLevel,
    xp: 0,
    gold: 0,
    activity: null,
    tutorial: [],
    features: e.unlockedFeatures(level, ENGINE[pace], classLevel, kept),
    settlementOpen: level >= 20,
    skills: { pools: [] },
    quickHunts: null,
    professions: null,
    bag: [],
    equipment: {},
    camp: { construction: null, buildings: [{ id: 'campfire', level: 1 }], cornerstone: { fortress: { stands: false } }, collector: { owned: false } },
    ...more,
  };
}
const byClass = (node, name) => node.find((one) => one.classList.contains(name));
const lockOf = (place) => (place.lock ? `${place.id}: ${place.lock.level ?? `class ${place.lock.classLevel}`}` : place.id);

describe('the places shown', () => {
  test('without a pace all of them, none closed, at every level of the Osada', () => {
    for (const level of [20, 24, 25, 45, 99, 100, 300]) {
      on('data', level);
      assert.deepEqual(client.placesShown(), CONTENT.data.settlementPlaces);
      assert.ok(ALL.every((id) => client.placeOpen(id)));
    }
    on('data', 19);
    assert.ok(!ALL.some((id) => client.placeOpen(id)));
  });

  test('the open ones and the one module that opens next, with its level', () => {
    const open = [];
    const steps = [
      [20, 22, ['board'], ['herbalist: 25', 'tannery: 25', 'forge: 25']],
      [25, 27, ['herbalist', 'tannery', 'forge'], ['tavern: 30', 'casino: 30', 'market: 30']],
      [30, 33, ['tavern', 'casino', 'market'], ['enchanter: 35']],
      [35, 40, ['enchanter'], ['arena: 40']],
      // From here the class's fiftieth level is nearer than the character's next.
      [40, 46, ['arena'], ['hermitage: class 50']],
      [43, 50, ['hermitage'], ['trial-hall: 45']],
      [45, 54, ['trial-hall'], ['stable: 50']],
      [50, 60, ['stable'], ['oak: 100']],
      [100, 115, ['oak'], []],
    ];
    for (const [level, classLevel, opened, next] of steps) {
      on('0', level, classLevel);
      open.push(...opened);
      assert.deepEqual(client.placesShown().map(lockOf).sort(), [...open, ...next].sort(), `level ${level}, class ${classLevel}`);
      assert.deepEqual(ALL.filter((id) => client.placeOpen(id)).sort(), [...open].sort(), `level ${level}, class ${classLevel}`);
    }
    // In the board's own order, so nothing on it changes places as one opens.
    on('0', 20);
    assert.deepEqual(client.placesShown().map((place) => place.id), ALL.filter((id) => ['board', 'herbalist', 'tannery', 'forge'].includes(id)));
  });

  test('all of them to a character who had them before they opened one after another, and the oak next', () => {
    for (const [level, kept] of [[28, 28], [29, 25], [60, 60], [99, 45]]) {
      on('0', level, level, { kept });
      assert.deepEqual(client.placesShown().map(lockOf), ALL.map((id) => (id === 'oak' ? 'oak: 100' : id)), `level ${level}, ${kept} on the day`);
      assert.deepEqual(ALL.filter((id) => !client.placeOpen(id)), ['oak']);
    }
    // One that had the Osada but not the Arena yet waits for its fortieth level.
    on('0', 24, 26, { kept: 22 });
    assert.deepEqual(client.placesShown().map(lockOf), ALL.filter((id) => id !== 'oak').map((id) => (id === 'arena' ? 'arena: 40' : id)));
  });
});

describe('the board and a closed place', () => {
  // The Osada as the server sends it: its places with where they stand and
  // with what opens each; the smith has a reward to give.
  function osada(pace) {
    const { places, residents } = ENGINE[pace].settlement;
    return {
      name: 'Rozstaje',
      description: 'Osada za puszczą.',
      places,
      residents: residents.map(({ id, name, title }) => ({ id, name, title, story: '', greeting: 'Witaj.', standing: { name: 'Obcy' }, relation: { points: 0, next: 50, line: null, now: [], then: null, grows: null }, service: null, cards: false })),
      brotherhoods: ENGINE[pace].settlement.brotherhoods.map(({ id, resident }) => ({ id, resident, reward: resident === 'smith' })),
      board: { slots: [], weekly: null, weeklyDone: false },
      hermit: { chamber: { items: [] } },
    };
  }
  // `drawn`: on the new board (OSADA_BOARD).
  async function screenAt(params = {}, { pace = '0', drawn = false } = {}) {
    answer = osada(pace);
    sheet.replaced = null;
    state.content = { ...state.content, osadaBoard: drawn };
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    const mounted = settlement.mountSettlement(screen, { params });
    await settled();
    mounted.unmount();
    screen.remove();
    return screen;
  }

  // On the new board a place has other names in the page.
  for (const { board, drawn, names } of [
    { board: 'today’s board', drawn: false, names: { place: 'settlement-place', name: 'settlement-place-label', grey: 'settlement-place--locked', dot: 'settlement-place-dot' } },
    { board: 'the new board', drawn: true, names: { place: 'board-place', name: 'board-place-name', grey: 'board-place--shut', dot: 'board-place-dot' } },
  ]) {
    describe(board, () => {
      let canvas;
      before(() => (canvas = drawnPage()));
      after(() => canvas.takeBack());
      const placesAt = async (pace) =>
        byClass(await screenAt({}, { pace, drawn }), names.place).map((place) => ({
          name: byClass(place, names.name)[0].textContent,
          tag: place.tagName,
          href: place.getAttribute('href'),
          said: place.getAttribute('aria-label'),
          guide: place.getAttribute('data-guide'),
          grey: place.classList.contains(names.grey),
          padlock: byClass(place, 'settlement-place-lock').length > 0,
          dot: byClass(place, names.dot).some((dot) => !dot.hidden && dot.getAttribute('hidden') === null),
        }));

      test('without a pace every place is a link', async () => {
        on('data', 20);
        const shown = await placesAt('data');
        assert.deepEqual(shown.map(({ href }) => href), ALL.map((id) => `#/osada/${id}`));
        for (const place of shown) assert.deepEqual([place.tag, place.said, place.grey, place.padlock], ['A', place.name, false, false]);
        assert.deepEqual(shown.map(({ guide }) => guide), ALL.map((id) => `osada-${id}`));
      });

      test('the next module stands grey with its padlock and level, no link and no dot', async () => {
        on('0', 22);
        const shown = await placesAt();
        assert.deepEqual(shown.map(({ name }) => name), ['Tablica zleceń', 'Garbarniaod 25. poziomu', 'Chata zielarkiod 25. poziomu', 'Kuźniaod 25. poziomu']);
        const [first, ...next] = shown;
        assert.deepEqual([first.tag, first.grey, first.guide], ['A', false, 'osada-board']);
        for (const place of next) assert.deepEqual([place.tag, place.href, place.guide, place.grey, place.padlock, place.dot], ['DIV', null, null, true, true, false]);
        assert.equal(next[2].said, 'Kuźnia, zablokowane (od 25. poziomu)');
        // Open, the same reward lights its dot.
        on('0', 25);
        const later = await placesAt();
        assert.deepEqual(later.filter(({ dot }) => dot).map(({ name }) => name), ['Kuźnia']);
        assert.deepEqual(later.filter(({ grey }) => grey).map(({ name }) => name), ['Karczmaod 30. poziomu', 'Targowiskood 30. poziomu', 'Salon Gierod 30. poziomu']);
      });

      test('the Pustelnik waits for the class, and the oak, though asleep, still opens its window', async () => {
        on('0', 41, 47);
        const hut = (await placesAt()).find(({ grey }) => grey);
        assert.deepEqual([hut.name, hut.said], ['Chata Pustelnikaod 50. poziomu klasy', 'Chata Pustelnika, zablokowane (od 50. poziomu klasy)']);
        on('0', 60, 80);
        const oak = (await placesAt()).find(({ grey }) => grey);
        assert.deepEqual([oak.name, oak.tag, oak.href], ['Dąb Bractwod 100. poziomu', 'A', '#/osada/oak']);
      });
    });
  }

  test('the address of a closed place says from which level it opens, whatever page of it was asked for', async () => {
    const said = async (params) => {
      const screen = await screenAt(params);
      assert.equal(sheet.replaced, null, JSON.stringify(params));
      assert.equal(byClass(screen, 'back-button').length, 1);
      return [byClass(screen, 'page-title')[0].textContent, byClass(screen, 'system-panel').map((panel) => panel.textContent).join()];
    };
    on('0', 22, 24);
    for (const params of [{ place: 'casino' }, { place: 'casino', tab: 'cards', sub: 'play' }]) {
      const [title, words] = await said(params);
      assert.equal(title, 'Salon Gier');
      assert.ok(words.includes('Dostęp zablokowany. Salon Gier: od poziomu postaci 30. Twój poziom: 22.'), words);
    }
    // „Powrót” leads to the board, from a closed Targowisko too.
    for (const place of ['forge', 'market']) {
      const screen = await screenAt({ place });
      byClass(screen, 'back-button')[0].click();
      assert.equal(sheet.replaced, '#/osada', place);
    }
    const [, words] = await said({ place: 'hermitage' });
    assert.ok(words.includes('Dostęp zablokowany. Chata Pustelnika: od poziomu klasy 50. Twój poziom klasy: 24.'), words);
  });
});

test("the computer's menu lists the same places, a closed one with its level and no link", async () => {
  const layout = await import('../src/client/layout.js');
  const phone = globalThis.localStorage;
  globalThis.localStorage = { ...phone, getItem: (key) => (key === 'insight.layout' ? 'desktop' : phone.getItem(key)) };
  page.places.set('#nav-main', [globalThis.document.createElement('nav')]);
  page.places.set('#nav-character', [globalThis.document.createElement('nav')]);
  const menu = () => {
    layout.updateNav({ kind: 'main', active: 'osada' });
    const [parts] = byClass(globalThis.document.querySelector('#nav-main'), 'nav-parts');
    return parts.children.map((item) => [byClass(item, 'nav-label')[0].textContent, item.getAttribute('href'), byClass(item, 'nav-hint')[0]?.textContent ?? null]);
  };
  try {
    on('data', 20);
    assert.deepEqual(menu(), CONTENT.data.settlementPlaces.map(({ id, name }) => [name, `#/osada/${id}`, null]));
    on('0', 20);
    assert.deepEqual(menu(), [['Tablica zleceń', '#/osada/board', null], ['Garbarnia', null, 'poz. 25'], ['Chata zielarki', null, 'poz. 25'], ['Kuźnia', null, 'poz. 25']]);
    on('0', 41, 47);
    assert.deepEqual(menu().filter(([, href]) => href === null), [['Chata Pustelnika', null, 'poz. kl. 50']]);
  } finally {
    globalThis.localStorage = phone;
    page.places.clear();
    page.places.set('#sheet', [sheet.node]);
  }
});

describe('the narrator', () => {
  const kind = (line) => line.kind === 'card' || line.kind === 'point' || line.once === true;
  // All the lines a character has behind it, but those of a chapter from one on.
  const upTo = (chapter, from = null) => {
    const lines = tutorial.lines.filter(kind);
    const own = lines.filter((line) => line.chapter === chapter);
    const later = own.slice(from === null ? 0 : own.findIndex((line) => line.id === from));
    return lines.filter((line) => !later.includes(line)).map((line) => line.id);
  };
  const words = (id) => tutorial.lines.find((line) => line.id === id).text[0];
  const lights = () => globalThis.document.body.find((node) => node.classList.contains('guide'));
  const told = () => (cards()[0] ?? lights()[0])?.textContent ?? '';
  const drawn = [];
  function draw(...marks) {
    for (const mark of marks) {
      const element = globalThis.document.createElement('section');
      globalThis.document.body.append(element);
      page.places.set(`[data-guide="${mark}"]`, [element]);
      drawn.push(element);
    }
  }
  afterEach(() => {
    state.character = null;
    narrator.narrate();
    page.places.clear();
    page.places.set('#sheet', [sheet.node]);
    for (const element of drawn.splice(0)) element.remove();
  });
  const at = async (hash) => {
    narrator.narrate(hash);
    await settled();
  };
  const go = async () => {
    button('guide-next').click();
    await settled();
  };
  const tab = '#nav-main > .nav-item[data-tab="osada"]';
  const residents = ['tavern', 'enchanter', 'hermitage', 'herbalist', 'market', 'forge', 'tannery', 'stable', 'casino', 'trial-hall'].map((id) => `[data-guide="osada-${id}"]`).join(', ');

  test('the last line of the Osada follows the Tablica at once where the others are open too', async () => {
    on('0', 22, 24, { kept: 22, tutorial: upTo('settlement', 'settlement-board') });
    draw('osada-board');
    page.places.set(residents, page.places.get('[data-guide="osada-board"]'));
    await at('#/osada');
    assert.ok(told().includes(words('settlement-board')), told());
    await go();
    assert.ok(told().includes(words('settlement-ending')), told());
  });

  test('it waits for the first resident after the sołtys, holding nothing up, and then leads back there', async () => {
    on('0', 20, 22, { tutorial: upTo('settlement', 'settlement-board') });
    draw('osada-board', 'board-door-wanted');
    page.places.set(residents, page.places.get('[data-guide="osada-board"]'));
    await at('#/osada');
    assert.ok(told().includes(words('settlement-board')), told());
    await go();
    assert.deepEqual([cards().length, lights().length, narrator.narratorIdle()], [0, 0, true]);
    // The Tablica's own line comes on its first visit all the same.
    await at('#/osada/board');
    assert.ok(told().includes(words('settlement-board-wanted')), told());
    await go();
    // A place still closed is told of nothing, by its address either.
    draw('forge-scrolls');
    await at('#/osada/forge');
    assert.equal(lights().length, 0);
    // Once the first of the others opens the narrator leads to the Osada again.
    const heard = state.character.tutorial;
    on('0', 25, 27, { tutorial: heard });
    draw('tab');
    page.places.set(tab, page.places.get('[data-guide="tab"]'));
    await at('#/walka');
    assert.ok(told().includes(words('settlement-lead')), told());
    await at('#/osada');
    assert.ok(told().includes(words('settlement-ending')), told());
    await go();
    await at('#/osada/forge');
    assert.ok(told().includes(words('settlement-forge-scrolls')), told());
  });

  test('fishing, farming and cooking are not told of on the day of the Górnictwo where they open later', async () => {
    for (const [pace, level, following] of [['data', 25, 'mining-more'], ['0', 15, 'mining-ending'], ['0', 20, 'mining-more']]) {
      on(pace, level, level, { tutorial: upTo('mining', 'mining-setting').filter((id) => id !== 'settlement-ending'), professions: { avatar: null } });
      // At the 25th level of the data the Osada is behind the character too.
      state.character.tutorial.push('settlement-ending');
      draw('jewel-tab-set');
      await at('#/profesje/jubilerstwo');
      assert.ok(told().includes(words('mining-setting')), `${pace} ${level}: ${told()}`);
      await go();
      assert.ok(told().includes(words(following)), `${pace} ${level}: ${told()}`);
      state.character = null;
      narrator.narrate();
    }
  });
});

test('the Samouczki tell of the places that are open, and of them all where the Osada opens at once', async () => {
  const { mountTutorials } = await import('../src/client/screens/tutorials.js');
  const words = { board: 'Sołtys rozwiesza tu też listy gończe', others: 'Zajrzyj też do pozostałych mieszkańców', forge: 'Żelisław sprzedaje dwa rodzaje zwojów', tavern: 'Za kufel Zbylut', quarters: 'Tu mieszkają Twoi towarzysze', market: 'Na Targowisku gracze sprzedają', enchanter: 'Wiedana zaklina jeden afiks', hermitage: 'Sambor pomoże Ci zacząć od nowa', works: 'Od dziś możesz też łowić ryby' };
  const told = (pace, level, classLevel = level) => {
    on(pace, level, classLevel, { tutorial: ['settlement-welcome', 'mining-welcome'] });
    const screen = globalThis.document.createElement('main');
    mountTutorials(screen).unmount();
    return Object.keys(words).filter((id) => screen.textContent.includes(words[id]));
  };
  // Below the Osada too, whoever played before the narrator came.
  for (const level of [19, 20, 100]) assert.deepEqual(told('data', level), Object.keys(words));
  assert.deepEqual([told('0', 15), told('0', 20, 22), told('0', 25, 27), told('0', 30, 33), told('0', 35, 41), told('0', 43, 50)], [
    ['board'],
    ['board', 'works'],
    ['board', 'others', 'forge', 'works'],
    ['board', 'others', 'forge', 'tavern', 'quarters', 'market', 'works'],
    ['board', 'others', 'forge', 'tavern', 'quarters', 'market', 'enchanter', 'works'],
    Object.keys(words),
  ]);
});

describe('what leads to a place waits for it', () => {
  test('„Zagraj w karty” on another player’s card comes with the Salon Gier', async () => {
    const { duelButton } = await import('../src/client/card-duel.js');
    const shown = (pace, level, kept) => {
      on(pace, level, level, { kept });
      return Boolean(duelButton({ id: 2, name: 'Bogna', cardDuel: true }));
    };
    assert.deepEqual([shown('data', 19), shown('data', 20), shown('0', 29), shown('0', 30), shown('0', 22, 22)], [false, true, false, true, true]);
  });

  test('the way from an item to the Zaklinaczka comes with her place', async () => {
    const { enchanterLink } = await import('../src/client/screens/character.js');
    const shown = (pace, level) => {
      on(pace, level);
      return Boolean(enchanterLink({ id: 7, enchant: { reforge: true, imbue: true } }));
    };
    assert.deepEqual([shown('data', 19), shown('data', 20), shown('0', 34), shown('0', 35)], [false, true, false, true]);
  });

  test('the Kowadło sends to the smith for a scroll once the Kuźnia is open, and to the Warsztat before', async () => {
    const { anvilSection } = await import('../src/client/screens/character.js');
    const next = { level: 6, cost: {}, materials: null, properties: [], chance: 0.6, breakChance: 0.1 };
    const hints = (pace, level, workshop = null) => {
      on(pace, level, level, { scrolls: 0, steadyScrolls: 0, resources: {}, professions: { workshop } });
      const section = anvilSection({ id: 7, name: 'Miecz', level: 20, anvil: { level: 5, max: 10, cap: 10, next } }, false, true);
      return byClass(section, 'system-hint').map((hint) => hint.textContent.replace(/^.*Kowadle\. /, ''));
    };
    const smith = 'Kupisz go u kowala w Kuźni w Osadzie.';
    assert.deepEqual([hints('data', 19), hints('data', 20), hints('0', 24), hints('0', 25)], [[], [smith, smith], [], [smith, smith]]);
    const both = ['Zrobisz go w Systemowym Warsztacie albo kupisz u kowala w Kuźni w Osadzie.', 'Zrobisz go w Systemowym Warsztacie albo kupisz u kowala w Kuźni w Osadzie.'];
    const made = ['Zrobisz go w Systemowym Warsztacie.', 'Zrobisz go w Systemowym Warsztacie.'];
    assert.deepEqual([hints('data', 20, {}), hints('0', 24, {}), hints('0', 25, {})], [both, made, both]);
  });

  test('the daily window says where its pack of cards waits, only while the Salon Gier is closed', async () => {
    const { openStreak } = await import('../src/client/daily-streak.js');
    const words = (pace, level) => {
      on(pace, level);
      sheet.node.replaceChildren();
      openStreak({ day: 1, taken: false, fresh: false, days: [{ day: 1, gold: 100 }, { day: 7, packs: 1 }] }, async () => {});
      return sheet.node.textContent.includes('Pakiet kart poczeka w Salonie Gier, który otworzy się na 30. poziomie postaci.');
    };
    assert.deepEqual([words('data', 1), words('data', 20), words('0', 1), words('0', 29), words('0', 30)], [false, false, true, true, false]);
  });
});

test('the points reset says till when it is free: by the level of the class, and of the character where the data has no pace', async () => {
  const { mountStats } = await import('../src/client/screens/stats.js');
  const asked = async (pace, level, classLevel) => {
    on(pace, level, classLevel, {
      xpToNext: 1000, hoursToNext: 2, className: 'Wojownik', classXp: 0, classXpToNext: 900, freePoints: 0, canResetPoints: true, resetWithScroll: false, oblivionScrolls: 0,
      evolution: { current: null, choices: [] },
      stats: [{ id: 'strength', name: 'Siła', effect: '', total: 10, sources: { class: 5, character: 5, professions: 0, equipment: 0, core: 0 }, gives: {} }],
      combat: { damage: '10–20', damageKind: 'fizyczne', reduction: 10, maxHp: 1000, maxMana: 100, perClassLevel: { hp: 10, mana: 2 }, extra: null },
    });
    sheet.node.replaceChildren();
    const screen = globalThis.document.createElement('main');
    mountStats(screen);
    screen.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Wyzeruj punkty')[0].click();
    await settled();
    return byClass(sheet.node, 'sheet-text').map((node) => node.textContent).join(' ');
  };
  assert.equal(await asked('data', 12, 14), 'Wszystkie rozdane punkty wrócą do puli. Do poziomu 20 zerowanie jest darmowe.');
  assert.equal(await asked('0', 41, 46), 'Wszystkie rozdane punkty wrócą do puli. Zerowanie jest darmowe, dopóki klasa nie osiągnie 50. poziomu.');
});
