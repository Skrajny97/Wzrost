// The condensed screens of the Eksploracja (EXPLORE_COMPACT, in the game from
// 0.8.46; src/client/explore-compact.js; the author, 22.12.2026: „strasznie
// dużo scrolluje się w wyprawach”): the page learns of them from the game's
// content only where they are on, and a place's screen keeps every part of
// the long one, the start and the threat on the screen and the rest behind
// its square, with the marks the narrator points at, on just enough of a
// page (helpers/narrator-page.js). The names are synthetic.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { RECOMMENDED_BELOW, THREAT_LIMITS, threatLevel } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';
import { useServer } from './helpers/server.js';

for (const [vars, on] of [
  [{}, false],
  [{ EXPLORE_COMPACT: 'on' }, true],
]) {
  describe(`the condensed screens with ${JSON.stringify(vars)}`, () => {
    const { call } = useServer(vars);
    test(on ? 'are on for the page' : 'are off for the page', async () => {
      const { status, data } = await call('GET', '/api/content');
      assert.equal(status, 200);
      assert.equal(data.exploreCompact, on);
    });
  });
}

describe('a place on the condensed screens', () => {
  const page = narratorPage();
  const area = { id: 'windfalls-edge', name: 'Skraj Wiatrołomów', minLevel: 1, maxLevel: 5, unlockClassLevel: 1, description: 'Polana.', dangers: [{ monsterId: 'boar' }], chest: { gold: 10, timePoints: 1, systemPoints: 1 } };
  const region = { id: 'windfalls', name: 'Wiatrołomy', minLevel: 1, maxLevel: 10, description: 'Las.', trait: { name: 'Wiatr', description: 'Wieje.' }, areas: [area] };
  let state;
  let kept;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, user: state.user, localStorage: globalThis.localStorage };
    state.content = { ...state.content, regions: [region], resources: [], lengths: [{ upTo: 30, name: 'krótka' }, { name: 'długa' }] };
    state.user = { testMode: false };
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.fetch = async (path) => {
      const threat = { 5: 'low', 15: 'moderate', 30: 'high' };
      const answer = String(path).startsWith('/api/hunts/options') ? { areas: [{ id: area.id, threat, threatAvoiding: threat, threatSeeking: threat, faint: { 5: 0, 15: 0.03, 30: 0.1 } }] } : {};
      return new Response(JSON.stringify(answer), { status: 200 });
    };
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    globalThis.localStorage = kept.localStorage;
    state.content = kept.content;
    state.user = kept.user;
  });
  // Whether a part waits hidden, in a window's drawer.
  const hidden = (node) => {
    for (let one = node; one; one = one.parentElement ?? one.parentNode) if (one.hidden || (one.getAttribute?.('hidden') ?? null) !== null) return true;
    return false;
  };
  const character = (id) => ({
    id,
    name: `Skrotny${id}`,
    level: 30,
    classLevel: 30,
    xp: 100,
    tutorial: null,
    features: [],
    hp: 100,
    maxHp: 100,
    regen: null,
    timePoints: 0,
    timePointsGain: { since: Date.now(), minutes: 30 },
    stats: [],
    equipment: {},
    bag: [],
    skills: [],
    buffs: [],
    activity: null,
    huntDurations: [5, 15, 30],
    huntNext: null,
    mount: null,
    quickHunts: { left: 4, count: 5, minutes: 15, refillHours: 12, backAt: null, flash: null },
    hardHunt: null,
    hellHunt: null,
    wanted: null,
    potions: [],
    quests: { daily: { quests: [] } },
    met: ['boar'],
    pantry: [],
    meal: null,
  });

  // The narrator's marks: the first exploration has only the Bestiariusz's
  // square, the threat and the start beside the length.
  for (const [who, id, squares] of [
    ['a character past the introduction', 41, ['options', 'party', 'loot', 'creatures', 'quick']],
    ['the narrator’s first exploration', 42, ['creatures']],
  ]) {
    test(`${who}: the start, the threat in words and a square for each other part`, async () => {
      const first = id === 42;
      state.content = { ...state.content, exploreCompact: true };
      state.character = first ? { ...character(id), level: 1, classLevel: 1, xp: 0, tutorial: [], quickHunts: null, huntDurations: [5, 15] } : character(id);
      const { mountCombat } = await import('../src/client/screens/combat.js');
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
      await settled();
      const all = (name) => screen.find((node) => node.classList.contains(name));
      const drawn = screen.find((node) => node.getAttribute('data-square') !== null);
      assert.deepEqual(
        drawn.map((node) => node.getAttribute('data-square')),
        squares,
      );
      const start = screen.find((node) => node.getAttribute('data-guide') === 'start');
      assert.equal(start.length, 1);
      assert.equal(start[0].textContent, 'Wyrusz · 15 min');
      assert.match(all('ex-threat-line')[0].textContent, /umiarkowane/);
      // Every part of the long screen is there still, in the windows.
      for (const part of ['threat-gauge', 'duration-end', ...(first ? [] : ['hunt-yield', 'hunt-choices', 'quick-hunt'])]) assert.equal(all(part).length, 1, part);
      // What the narrator points at stands on the screen, not in a window.
      const shown = (guide) => screen.find((node) => node.getAttribute('data-guide') === guide && !hidden(node)).length;
      const marks = first ? ['duration', 'start', `bestiary-${area.id}`] : ['duration', 'start', `bestiary-${area.id}`, 'hard-hunt', 'quick-hunt'];
      for (const guide of marks) assert.equal(shown(guide), 1, guide);
      assert.equal(screen.find((node) => node.getAttribute('data-guide') === 'duration').length, 1);
      const words = (square) => drawn.find((node) => node.getAttribute('data-square') === square).textContent;
      assert.match(words('creatures'), /1\/1/);
      if (!first) assert.match(words('quick'), /4 z 5/);
      // Its window never opens empty, also before the server's answer.
      if (!first) assert.match(all('hunt-yield')[0].textContent, /Liczę, co przyniesie wyprawa/);
      // „Co przyniesie wyprawa” is asked a moment after the length rests.
      await new Promise((done) => setTimeout(done, 450));
      view.unmount?.();
      screen.remove();
    });
  }

  // Ticket #0015, 2.01.2027: a player set out for eight hours with a dish for the last half an hour
  // of it, and nothing on the screen said so.
  test('a meal that will not last the exploration is said under the length, and on „Twoja wyprawa”', async () => {
    const { mountCombat } = await import('../src/client/screens/combat.js');
    const meal = { id: 'zurek', name: 'Żurek', bonus: '+12% XP z wyprawy', portions: 1, left: 10, minutes: 240, adds: [], swap: { title: '', text: '', eat: '', note: '' } };
    const calm = { 5: 'low', 15: 'low', 30: 'low' };
    const kept = globalThis.fetch;
    globalThis.fetch = async (path) => new Response(JSON.stringify(String(path).startsWith('/api/hunts/options') ? { areas: [{ id: area.id, threat: calm, threatAvoiding: calm, threatSeeking: calm, faint: { 5: 0, 15: 0, 30: 0 } }] } : {}), { status: 200 });
    state.content = { ...state.content, exploreCompact: true, unlocks: [], threatLimits: THREAT_LIMITS, recommendedBelow: RECOMMENDED_BELOW };
    const open = async (id, more, params) => {
      // Of a level the place is not too easy for, which the same line would say.
      state.character = { ...character(id), level: 6, classLevel: 6, ...more };
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params, navigate() {} });
      await settled();
      return { screen, all: (name) => screen.find((node) => node.classList.contains(name)), close: () => (view.unmount?.(), screen.remove()) };
    };
    const place = { region: region.id, area: area.id };
    try {
      const short = await open(51, { meal }, place);
      assert.equal(short.all('ex-hint')[0].textContent, 'Posiłek starczy na 10 min z 15 min');
      // Shorter, it lasts.
      short.screen.find((node) => node.getAttribute('aria-label') === 'Krócej')[0].click();
      await settled();
      assert.equal(short.all('ex-hint')[0].hidden, true);
      short.close();
      for (const more of [{}, { meal: { ...meal, left: 15 } }]) {
        const enough = await open(52, more, place);
        assert.equal(enough.all('ex-hint')[0].hidden, true);
        enough.close();
      }
      const home = await open(53, { meal }, {});
      assert.deepEqual(home.all('trip-meal').map((node) => node.textContent), ['Posiłek starczy na 10 min z 30 min']);
      home.close();
    } finally {
      globalThis.fetch = kept;
    }
  });

  // The author, 22.12.2026: „List gończy w nowej Eksploracji musi być
  // podpisany ikonką stwora też, najlepiej starym paskiem tak naprawdę”.
  test('the wanted poster in hand has its strip with the target’s picture on the lands, on its land and on its place', async () => {
    state.content = { ...state.content, exploreCompact: true, unlocks: [] };
    const { mountCombat } = await import('../src/client/screens/combat.js');
    const strips = async (params, wanted) => {
      state.character = { ...character(60), wanted };
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params, navigate() {} });
      await settled();
      const found = screen.find((node) => node.classList.contains('wanted-strip') && !hidden(node));
      const told = found.map((node) => [node.textContent, node.find((one) => one.tagName === 'IMG').length, node.getAttribute('href')]);
      const tags = screen.find((node) => node.classList.contains('ex-line') && /List gończy/.test(node.textContent)).length;
      await new Promise((done) => setTimeout(done, 450));
      view.unmount?.();
      screen.remove();
      return [told, tags];
    };
    const poster = { monsterId: 'boar', areaId: area.id, label: 'List gończy', name: 'Stary Odyniec', note: 'Szukaj na Skraju.', beaten: false };
    const words = 'List gończyStary OdyniecSzukaj na Skraju.';
    assert.deepEqual(await strips({}, poster), [[[words, 1, '#/walka/windfalls/windfalls-edge']], 0]);
    assert.deepEqual(await strips({ region: region.id }, poster), [[[words, 1, '#/walka/windfalls/windfalls-edge']], 0]);
    assert.deepEqual(await strips({ region: region.id, area: area.id }, poster), [[[words, 1, null]], 0]);
    // Beaten: the way to the bounty; and nothing without a poster.
    const [[[, , claim]]] = await strips({}, { ...poster, beaten: true });
    assert.equal(claim, '#/osada/board/wanted');
    assert.deepEqual(await strips({}, null), [[], 0]);
  });

  // The author, 29.12.2026, on the trip's own screen: „O co chodzi z tym paskiem z nazwą
  // gracza”. The strip had the character's name in place of the target's.
  test('on the exploration under way the strip tells the target, not the character', async () => {
    state.content = { ...state.content, exploreCompact: true, unlocks: [] };
    const { mountCombat } = await import('../src/client/screens/combat.js');
    const now = Date.now();
    const activity = { kind: 'hunt', id: 7, areaId: area.id, areaName: area.name, minutes: 30, startedAt: now - 60000, endsAt: now + 29 * 60000 };
    const poster = { monsterId: 'boar', areaId: area.id, label: 'List gończy', name: 'Stary Odyniec', note: 'Szukaj na Skraju.', beaten: false };
    const strip = async (wanted) => {
      state.character = { ...character(61), activity, wanted };
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params: {}, navigate() {} });
      await settled();
      const found = screen.find((node) => node.classList.contains('wanted-strip')).map((node) => [node.textContent, node.find((one) => one.tagName === 'IMG').length, node.getAttribute('href')]);
      assert.equal(screen.find((node) => node.classList.contains('ex-time')).length, 1);
      view.unmount?.();
      screen.remove();
      return found;
    };
    assert.deepEqual(await strip(poster), [['List gończyStary OdyniecSzukaj na Skraju.', 1, null]]);
    assert.deepEqual(await strip({ ...poster, beaten: true }), [['List gończyStary OdyniecSzukaj na Skraju.', 1, '#/osada/board/wanted']]);
    // Another place's poster, or none, has no strip here.
    assert.deepEqual(await strip({ ...poster, areaId: 'elsewhere' }), []);
    assert.deepEqual(await strip(null), []);
  });

  // Who waits at the end where nobody has invaded the character for a day
  // (invasions.js; the author, 1.01.2027: „3 - A i B”), in both views, until
  // the news tell a faint, after which nobody does.
  test('on the exploration under way a line tells of the echo that waits at its end', async () => {
    state.content = { ...state.content, exploreCompact: true, unlocks: [] };
    const { setExploreView } = await import('../src/client/explore-compact.js');
    const { mountCombat } = await import('../src/client/screens/combat.js');
    const { fetch } = globalThis;
    let news = null;
    globalThis.fetch = async (path, options) => (String(path).startsWith('/api/hunts/news') ? new Response(JSON.stringify({ news }), { status: 200 }) : fetch(path, options));
    const now = Date.now();
    let id = 70;
    const line = async (echo, told = null) => {
      news = told;
      const activity = { kind: 'hunt', id, areaId: area.id, areaName: area.name, minutes: 60, startedAt: now - 60000 - id, endsAt: now + 59 * 60000, ...(echo && { echo }) };
      state.character = { ...character((id += 1)), activity };
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params: {}, navigate() {} });
      await settled();
      const found = screen.find((node) => node.classList.contains('ex-echo')).map((node) => [node.textContent, hidden(node)]);
      view.unmount?.();
      screen.remove();
      return found;
    };
    const words = 'Na końcu czeka echo ze Szczeliny, jeśli nikt Cię nie najedzie.';
    const faint = { startedAt: now, items: [{ kind: 'fight', at: now, number: 1, of: 2, foes: [{ monsterId: 'boar', name: 'Dzik', count: 1 }], won: false, end: 'fainted', hp: 0 }], next: null };
    try {
      for (const way of ['basic', 'alternative']) {
        setExploreView(way);
        assert.deepEqual([await line(false), await line(true), await line(true, faint)], [[], [[words, false]], [[words, true]]], way);
      }
    } finally {
      setExploreView('basic');
      globalThis.fetch = fetch;
    }
  });

  // What the chance is of (the author, 22.12.2026: „Po prostu powinno liczyć
  // zawsze jakbyś spotkał elitę lub czempiona (silniejszego)”), what
  // "Unikaj" brings it down to, and the poster in hand for the place.
  test('the chance says of what it is, what avoiding brings it down to, and that the poster in hand counts', async () => {
    state.content = { ...state.content, exploreCompact: true };
    const kept = globalThis.fetch;
    const boxes = {};
    const answered = async (more) => {
      globalThis.fetch = async (path) => {
        const answer = {
          id: area.id,
          threat: { 5: 'high', 15: 'very-high', 30: 'very-high' },
          threatAvoiding: { 5: 'low', 15: 'low', 30: 'moderate' },
          threatSeeking: { 5: 'high', 15: 'very-high', 30: 'very-high' },
          faint: { 5: 0.1, 15: 0.81, 30: 0.9 },
          faintAvoiding: { 5: 0, 15: 0.002, 30: 0.02 },
          faintSeeking: { 5: 0.1, 15: 0.82, 30: 0.92 },
          ...more,
        };
        return new Response(JSON.stringify(String(path).startsWith('/api/hunts/options') ? { areas: [answer] } : {}), { status: 200 });
      };
      state.character = { ...character(44 + Object.keys(boxes).length), wanted: more.wanted ? { areaId: area.id } : null };
      boxes[state.character.id] = true;
      const { mountCombat } = await import('../src/client/screens/combat.js');
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
      await settled();
      const text = (name) => screen.find((node) => node.classList.contains(name) && !node.hidden).map((node) => node.textContent).join(' | ');
      const press = async (id) => {
        screen.find((node) => node.getAttribute('id') === id)[0].click();
        await settled();
      };
      return { text, press, close: async () => (await new Promise((done) => setTimeout(done, 450)), view.unmount?.(), screen.remove()) };
    };
    try {
      const elite = await answered({ foe: 'elite' });
      assert.match(elite.text('threat-gauge-chance'), /^Szansa porażki, gdy trafisz na elitę: ok\.\s81%\./);
      assert.match(elite.text('ex-threat-line'), /z elitą ok\.\s81%/);
      // Both chances in one line where they stand on different steps, and a
      // tap on it leads to the choice; the advice does not say „do not go”.
      assert.match(elite.text('threat-gauge-both'), /na elitę: ok\.\s81%\. Z „Unikaj elit i czempionów”: poniżej\s1%\.$/);
      assert.equal(elite.text('ex-hint'), 'Z „Unikaj elit i czempionów”: poniżej\u00a01%');
      assert.match(elite.text('threat-gauge-advice'), /^Elita jest na razie za silna\./);
      assert.equal(elite.text('threat-gauge-wanted'), '');
      await elite.press('avoid-rare');
      assert.match(elite.text('threat-gauge-chance'), /^Szansa porażki bez elit i czempionów: poniżej\s1%\./);
      assert.equal(elite.text('threat-gauge-both'), '');
      await elite.press('plain-rare');
      await elite.close();

      const listed = await answered({ foe: 'champion', wanted: { name: 'Stary Basior', female: false, faint: { 5: 0.1, 15: 0.1, 30: 0.85 }, faintAvoiding: { 5: 0, 15: 0.002, 30: 0 }, faintSeeking: { 5: 0.1, 15: 0.5, 30: 0.9 } } });
      assert.match(listed.text('threat-gauge-chance'), /^Szansa porażki, gdy trafisz na czempiona: ok\.\s81%\./);
      assert.equal(listed.text('threat-gauge-wanted'), 'Liczymy też poszukiwanego z Twojego listu: Stary Basior. Bez niego ok.\u00a010%.');
      await listed.press('avoid-rare');
      // The same step without him: only that he counts, and by the choice
      // that avoiding does not keep him away.
      assert.equal(listed.text('threat-gauge-wanted'), 'Liczymy też poszukiwanego z Twojego listu: Stary Basior.');
      assert.match(listed.text('hunt-choice-note'), /Poszukiwanego z Twojego listu i tak możesz spotkać\./);
      await listed.press('plain-rare');
      await listed.close();

      // A safe place, or one without them: the chance as it is.
      const plain = await answered({});
      assert.match(plain.text('threat-gauge-chance'), /^Szansa porażki: ok\.\s81%\./);
      assert.equal(plain.text('threat-gauge-both'), '');
      assert.match(plain.text('threat-gauge-advice'), /^Za trudne na teraz\./);
      await plain.close();
    } finally {
      globalThis.fetch = kept;
    }
  });

  // The author's steps (3299 B, 22.12.2026): „umiarkowane od 5%, wysokie od
  // 20%, bardzo wysokie od 50%”. "Niskie" goes up to 5%, so the chance is said
  // as it is, „poniżej 1%” only below it; "Unikaj" is offered where it is
  // another step or at least ten points less.
  test('the chance itself in every step, and "Unikaj" where it helps, within a wide step too', async () => {
    state.content = { ...state.content, exploreCompact: true, threatLimits: THREAT_LIMITS };
    const keptFetch = globalThis.fetch;
    const { mountCombat } = await import('../src/client/screens/combat.js');
    const levels = (chances) => Object.fromEntries(Object.entries(chances).map(([minutes, chance]) => [minutes, threatLevel(chance)]));
    const cases = [
      { met: 0.004, calm: 0, level: 'niskie', said: 'poniżej 1%', offered: null, left: 4.5 },
      { met: 0.03, calm: 0, level: 'niskie', said: 'ok. 3%', offered: null, left: 14.4 },
      { met: 0.12, calm: 0.01, level: 'umiarkowane', said: 'ok. 12%', offered: 'ok. 1%', left: 36.9 },
      { met: 0.28, calm: 0.02, level: 'wysokie', said: 'ok. 28%', offered: 'ok. 2%', left: 58.1, advice: 'Spore ryzyko. Przy 5 min szansa porażki spada do ok. 3% (niskie).' },
      { met: 0.47, calm: 0.25, level: 'wysokie', said: 'ok. 47%', offered: 'ok. 25%', left: 70.1 },
      { met: 0.47, calm: 0.41, level: 'wysokie', said: 'ok. 47%', offered: null, left: 70.1 },
      { met: 0.6, calm: 0.03, level: 'bardzo wysokie', said: 'ok. 60%', offered: 'ok. 3%', left: 81.8, advice: 'Elita jest na razie za silna. Przy 5 min szansa porażki spada do ok. 3% (niskie).' },
      { met: 0.6, calm: 0.55, level: 'bardzo wysokie', said: 'ok. 60%', offered: null, left: 81.8 },
    ];
    try {
      for (const [index, one] of cases.entries()) {
        const faint = { 5: Math.min(0.03, one.met), 15: one.met, 30: one.met };
        const faintAvoiding = { 5: 0, 15: one.calm, 30: one.calm };
        globalThis.fetch = async (path) => new Response(JSON.stringify(String(path).startsWith('/api/hunts/options') ? { areas: [{ id: area.id, foe: 'elite', faint, faintAvoiding, faintSeeking: faint, threat: levels(faint), threatAvoiding: levels(faintAvoiding), threatSeeking: levels(faint) }] } : {}), { status: 200 });
        state.character = { ...character(60 + index), level: 5, classLevel: 5 };
        const screen = globalThis.document.createElement('main');
        globalThis.document.body.append(screen);
        const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
        await settled();
        const nodes = (name) => screen.find((node) => node.classList.contains(name) && !node.hidden);
        const text = (name) => nodes(name).map((node) => node.textContent.replaceAll('\u00a0', ' ')).join(' | ');
        const what = `${one.met} / ${one.calm}`;
        assert.equal(text('ex-threat-line'), `Zagrożenie ${one.level}z elitą ${one.said}`, what);
        assert.ok(text('threat-gauge-chance').startsWith(`Szansa porażki, gdy trafisz na elitę: ${one.said}.`), what);
        assert.equal(text('threat-gauge-both').includes('Unikaj'), one.offered !== null, what);
        assert.equal(text('ex-hint'), one.offered ? `Z „Unikaj elit i czempionów”: ${one.offered}` : '', what);
        assert.equal(Number.parseFloat(nodes('threat-gauge-marker')[0].style.getPropertyValue('left')), one.left, what);
        if (one.advice) assert.equal(text('threat-gauge-advice'), one.advice, what);
        await new Promise((done) => setTimeout(done, 450));
        view.unmount?.();
        screen.remove();
      }
    } finally {
      globalThis.fetch = keptFetch;
    }
  });

  // The recommended place: the highest of a low or a moderate threat, but
  // for one whose explorations are often lost without any elite.
  test('the recommended place is the highest one that is seldom lost', async () => {
    state.content = { ...state.content, exploreCompact: true, threatLimits: THREAT_LIMITS, recommendedBelow: RECOMMENDED_BELOW };
    const kept = { fetch: globalThis.fetch, regions: state.content.regions };
    const places = ['one', 'two', 'three', 'four'].map((id, index) => ({ ...area, id, name: `Miejsce ${index + 1}`, minLevel: 1 + 5 * index, maxLevel: 5 + 5 * index }));
    const land = { ...region, id: 'four-places', description: 'Kraina.', trait: { name: 'Cisza', description: 'Nic tu nie słychać.' }, areas: places };
    const { mountCombat } = await import('../src/client/screens/combat.js');
    try {
      // The third is moderate, but half of its chance comes without the elite.
      for (const [calm, best] of [[0.15, 'Miejsce 2'], [0.04, 'Miejsce 3']]) {
        const chances = { one: [0, 0], two: [0.12, 0], three: [0.18, calm], four: [0.7, 0] };
        const each = (value) => Object.fromEntries([5, 15, 30].map((minutes) => [minutes, value]));
        globalThis.fetch = async (path) =>
          new Response(JSON.stringify(String(path).startsWith('/api/hunts/options') ? { areas: places.map(({ id }) => ({ id, foe: 'elite', threat: each(threatLevel(chances[id][0])), threatAvoiding: each(threatLevel(chances[id][1])), threatSeeking: each(threatLevel(chances[id][0])), faint: each(chances[id][0]), faintAvoiding: each(chances[id][1]), faintSeeking: each(chances[id][0]) })) } : {}), { status: 200 });
        state.content = { ...state.content, regions: [land] };
        state.character = character(80 + Math.round(calm * 100));
        const screen = globalThis.document.createElement('main');
        globalThis.document.body.append(screen);
        const view = mountCombat(screen, { params: { region: land.id }, navigate() {} });
        await settled();
        await new Promise((done) => setTimeout(done, 100));
        const marked = screen.find((node) => node.classList.contains('ex-node--best'));
        assert.equal(marked.length, 1);
        assert.ok(marked[0].textContent.includes(best), `${best}: ${marked[0].textContent}`);
        view.unmount?.();
        screen.remove();
      }
    } finally {
      globalThis.fetch = kept.fetch;
      state.content = { ...state.content, regions: kept.regions };
    }
  });

  // „Powtórz ostatnią” with the threat of its own trip under it (src/client/
  // threat.js; a player's idea, 1.01.2027: „nacięłam się na ten przycisk”), in
  // both views of the lands: from the land's answer, which goes up to the
  // circles' length, an hour; only a longer trip, or one without the echoes,
  // is asked for.
  test('the last trip to repeat tells its own threat, asked for only where the land’s answer has none', async () => {
    const { setExploreView } = await import('../src/client/explore-compact.js');
    const { mountCombat } = await import('../src/client/screens/combat.js');
    state.content = { ...state.content, exploreCompact: true, unlocks: [], threatLimits: THREAT_LIMITS, recommendedBelow: RECOMMENDED_BELOW };
    const kept = { fetch: globalThis.fetch, regions: state.content.regions, storage: globalThis.localStorage };
    const places = ['calm', 'harsh'].map((id, index) => ({ ...area, id, name: `Miejsce ${index + 1}`, minLevel: 1 + 5 * index, maxLevel: 5 + 5 * index }));
    const faint = { calm: { 15: 0, 60: 0.01, 120: 0.02 }, harsh: { 15: 0.3, 60: 0.55, 120: 0.8 } };
    const upTo = (chances, minutes) => Object.fromEntries(Object.entries(chances).filter(([at]) => Number(at) <= minutes));
    let last = null;
    let asked = [];
    try {
      state.content = { ...state.content, regions: [{ ...region, areas: places }] };
      globalThis.localStorage = { getItem: (key) => (key.startsWith('wzrost.last-trip.') ? JSON.stringify(last) : null), setItem() {}, removeItem() {} };
      globalThis.fetch = async (path) => {
        const url = new URL(String(path), 'http://game');
        if (url.pathname !== '/api/hunts/options') return new Response('{}', { status: 200 });
        asked.push(url.search);
        const minutes = Number(url.searchParams.get('minutes'));
        const answers = places
          .filter((place) => [place.id, null].includes(url.searchParams.get('area')))
          .map(({ id }) => {
            const chances = upTo(faint[id], minutes);
            const levels = Object.fromEntries(Object.entries(chances).map(([at, chance]) => [at, threatLevel(chance)]));
            return { id, foe: 'champion', faint: chances, faintAvoiding: chances, faintSeeking: chances, threat: levels, threatAvoiding: levels, threatSeeking: levels };
          });
        return new Response(JSON.stringify({ areas: answers }), { status: 200 });
      };
      let id = 90;
      for (const look of ['basic', 'alternative']) {
        setExploreView(look);
        for (const [trip, words, questions] of [
          [{ areaId: 'harsh', minutes: 15 }, 'Zagrożenie: wysokie · z czempionem ok. 30%', ['?land=windfalls&party=1&minutes=60']],
          [{ areaId: 'harsh', minutes: 120 }, 'Zagrożenie: bardzo wysokie · z czempionem ok. 80%', ['?land=windfalls&party=1&minutes=60', '?area=harsh&party=1&minutes=120']],
          [{ areaId: 'harsh', minutes: 15, pact: false }, 'Zagrożenie: wysokie · z czempionem ok. 30%', ['?land=windfalls&party=1&minutes=60', '?area=harsh&minutes=15']],
          // The recommended trip itself: nothing to repeat beside it.
          [{ areaId: 'calm', minutes: 60 }, null, ['?land=windfalls&party=1&minutes=60']],
        ]) {
          last = trip;
          asked = [];
          state.character = { ...character((id += 1)), features: ['party'], huntDurations: [15, 60, 120] };
          const screen = globalThis.document.createElement('main');
          globalThis.document.body.append(screen);
          const view = mountCombat(screen, { params: {}, navigate() {} });
          await settled();
          const said = () => screen.find((node) => node.classList.contains('trip-threat')).map((node) => node.textContent.replaceAll('\u00a0', ' '));
          assert.deepEqual(said(), words ? [words] : [], look);
          // Drawn anew, it asks nothing more.
          view.update();
          await settled();
          assert.deepEqual([said(), asked], [words ? [words] : [], questions], look);
          view.unmount?.();
          screen.remove();
        }
      }
    } finally {
      setExploreView('basic');
      globalThis.fetch = kept.fetch;
      globalThis.localStorage = kept.storage;
      state.content = { ...state.content, regions: kept.regions };
    }
  });

  // The potions' and the meal's rules (data/texts.json, suppliesHow) have one
  // button at the end of the choices. Opened from their window they take its
  // place, and once closed the choices are back; the long screen has them too.
  test('the rules of what one takes along stand behind one button, and lead back to the choices', async () => {
    const { setExploreView } = await import('../src/client/explore-compact.js');
    state.content = { ...state.content, exploreCompact: true, how: { supplies: content.texts.suppliesHow } };
    const stacks = [1, 2, 3, 4].map((portions) => ({ name: 'Zupa', bonus: '+10% XP', strength: Math.min(3, portions), minutes: 80 * Math.max(3, portions) }));
    const potion = (id, effect, more = {}) => ({ id, name: id, count: 3, fight: true, usable: true, effect, amount: 0.3, level: 1, ...more });
    state.character = { ...character(44), pantry: [{ id: 'soup', group: 'dish', name: 'Zupa', count: 4, bonus: '+10% XP', stacks }], potions: [potion('antidote', 'cure', { cures: 'poisoned' })], professions: { potionUse: { fightsByMinutes: [[0, 2]], healBelow: 0.4, healBelowChoices: [0.4] } } };
    const sheet = globalThis.document.createElement('dialog');
    sheet.removeEventListener = (type, listener) => (sheet.listeners[type] = sheet.listeners[type].filter((one) => one !== listener));
    sheet.close = () => {
      sheet.open = false;
      for (const closed of [...(sheet.listeners.close ?? [])]) closed();
    };
    page.places.set('#sheet', [sheet]);
    globalThis.document.body.append(sheet);
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.SVGElement ??= class {};
    const { mountCombat } = await import('../src/client/screens/combat.js');
    const show = async () => {
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
      await settled();
      return { screen, leave: async () => (await new Promise((done) => setTimeout(done, 450)), view.unmount?.(), screen.remove()) };
    };
    const buttons = (root) => root.find((node) => node.classList.contains('how-button'));
    const names = (rules) => rules.map((rule) => rule.match(/^(Mikstury$|Posiłek$|Gdy postać padnie|Jeden posiłek|Więcej porcji)/)?.[1]).filter(Boolean);
    const basic = await show();
    basic.screen.find((node) => node.getAttribute('data-square') === 'options')[0].click();
    assert.match(sheet.textContent, /^Opcje wyprawy/);
    assert.equal(buttons(sheet).length, 1);
    const rules = rulesOf(page, sheet);
    assert.deepEqual(names(rules), ['Mikstury', 'Gdy postać padnie', 'Posiłek', 'Jeden posiłek', 'Więcej porcji']);
    assert.ok(rules.some((rule) => rule.includes('do 4 porcji. Premie pierwszych 3 się sumują') && rule.includes('4 porcji działa ×3 przez 5 h 20 min')), rules.join('\n'));
    sheet.close();
    assert.equal(sheet.open, true);
    assert.match(sheet.textContent, /^Opcje wyprawy/);
    assert.equal(sheet.find((node) => node.classList.contains('meal-picker')).length, 1);
    sheet.close();
    assert.equal(sheet.open, false);
    assert.equal(basic.screen.find((node) => node.classList.contains('meal-picker')).length, 1);
    await basic.leave();
    setExploreView('alternative');
    try {
      const long = await show();
      assert.equal(buttons(long.screen).length, 1);
      assert.deepEqual(names(rulesOf(page, long.screen)), names(rules));
      await long.leave();
    } finally {
      setExploreView('basic');
      sheet.remove();
      page.places.delete('#sheet');
    }
  });

  // "Widok eksploracji" in the Ustawienia (the author, 22.12.2026): the long
  // screens of before 0.8.46 for who likes them better, kept on the device.
  test('the alternative view shows the long screen, and the choice stays', async () => {
    const { compactPages, exploreView, setExploreView } = await import('../src/client/explore-compact.js');
    state.content = { ...state.content, exploreCompact: true };
    state.character = character(43);
    assert.equal(exploreView(), 'basic');
    assert.equal(compactPages(), true);
    setExploreView('alternative');
    try {
      assert.equal(compactPages(), false);
      const { mountCombat } = await import('../src/client/screens/combat.js');
      const screen = globalThis.document.createElement('main');
      globalThis.document.body.append(screen);
      const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
      await settled();
      assert.equal(screen.find((node) => node.getAttribute('data-square') !== null).length, 0);
      for (const part of ['area-card', 'threat-gauge', 'hunt-yield', 'start-bar']) assert.equal(screen.find((node) => node.classList.contains(part)).length, 1, part);
      await new Promise((done) => setTimeout(done, 450));
      view.unmount?.();
      screen.remove();
    } finally {
      setExploreView('basic');
    }
    assert.equal(compactPages(), true);
    // Where the deployment has no condensed screens, there is no choice.
    state.content = { ...state.content, exploreCompact: false };
    assert.equal(compactPages(), false);
  });
});
