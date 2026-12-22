// The condensed screens of the Eksploracja (EXPLORE_COMPACT, in the game from
// 0.8.46; src/client/explore-compact.js; the author, 22.12.2026: „strasznie
// dużo scrolluje się w wyprawach”): the page learns of them from the game's
// content only where they are on, and a place's screen keeps every part of
// the long one, the start and the threat on the screen and the rest behind
// its square, with the marks the narrator points at, on just enough of a
// page (helpers/narrator-page.js). The names are synthetic.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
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
  const region = { id: 'windfalls', name: 'Wiatrołomy', minLevel: 1, maxLevel: 10, areas: [area] };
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
