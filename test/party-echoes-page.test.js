// A trip of a member of a Przymierze takes the echoes of its allies by
// default, and goes without them only by the player's own choice or after
// a question in the game's sheet (screens/party.js: partyEchoes and
// setOutTrip), on just enough of a page (helpers/narrator-page.js): "Wyrusz
// ponownie" on a report (screens/report.js) and "Wyrusz" on a place
// (screens/combat.js). Before, a trip whose Przymierze did not load, or
// with no echo that fit, set out with the companions alone, unasked (gracz
// (poz. 254), 2.12.2026: „Straciłem 6mln expa bo nie wczytało mi przymierza
// tylko wrzuciło towarzyszy jak kliknąłem kolejną bitwę”; the author:
// „kliknięcie kolejna bitwa, wyprawa i wszystko ma dawać to domyślnie albo
// pytać”). The names are synthetic.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const area = { id: 'windfalls-edge', name: 'Skraj Wiatrołomów', minLevel: 1, maxLevel: 5, unlockClassLevel: 1, description: 'Polana.', dangers: [] };
const region = { id: 'windfalls', name: 'Wiatrołomy', minLevel: 1, maxLevel: 10, areas: [area] };
// The character's Przymierze as GET /api/party gives it: its ally's echo
// going, or staying home for their class levels (parties.js, copyOf).
const own = { name: 'Próbna', own: true, leader: false, status: 'free' };
const fitting = { members: [own, { name: 'Druhna', own: false, leader: true, status: 'free', copy: { goes: true } }] };
const apart = { members: [own, { name: 'Druhna', own: false, leader: true, status: 'free', copy: { goes: false, gap: 56, most: 50 } }] };
const threat = { 5: 'low', 15: 'low', 30: 'low' };

let state;
let boxes;
let dialog;
let kept;
// What the page asked the server for.
let sent = [];
// The answers to GET /api/party, one after another, the last one again
// and again: a party (null out of one), or 'fail' for one that never came
// right; the companions of the character's own explorations; and the
// refusal of POST /api/party/hunt, or null where it sets out.
let parties = [];
let mates = [];
let refusal = null;
let reports = 0;

before(async () => {
  await page.ready;
  ({ state } = page);
  boxes = await import('../src/client/state.js');
  kept = { fetch: globalThis.fetch, content: state.content, user: state.user, history: globalThis.history };
  state.content = { ...state.content, regions: [region], resources: [], lengths: [{ upTo: 30, name: 'krótka' }, { name: 'długa' }] };
  state.user = { testMode: false };
  // After "Wyrusz" the Walka goes back to the lands.
  globalThis.history = { state: null, go() {}, pushState() {} };
  globalThis.location.replace = () => {};
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    const url = String(path);
    const method = options.method ?? 'GET';
    sent.push({ method, path: url, body: options.body ? JSON.parse(options.body) : null });
    const reply = (status, data) => new Response(JSON.stringify(data), { status });
    if (url === '/api/party') {
      const next = parties.length > 1 ? parties.shift() : parties[0];
      return next === 'fail' ? reply(503, { error: { code: 'internal', message: 'Wystąpił błąd serwera. Spróbuj ponownie za chwilę.' } }) : reply(200, { party: next, ownCompanions: next ? mates : [] });
    }
    if (url === '/api/party/hunt') return refusal ? reply(409, { error: refusal }) : reply(201, { went: ['Druhna'], left: [] });
    // A Szybkie or a Błyskawiczne polowanie, its report at once; with the
    // echoes (`along`) refused as /api/party/hunt is, or saying who went.
    if (url === '/api/hunts/quick') {
      const along = JSON.parse(options.body).along === true;
      if (along && refusal) return reply(409, { error: refusal });
      return reply(200, { report: { id: `szybki-${sent.length}` }, ...(along && { went: ['Druhna'], left: [] }) });
    }
    if (url.startsWith('/api/hunts/options')) return reply(200, { areas: [{ id: area.id, threat, threatAvoiding: threat, threatSeeking: threat }] });
    return reply(method === 'GET' ? 200 : 201, {});
  };
});
after(() => {
  globalThis.fetch = kept.fetch;
  state.content = kept.content;
  state.user = kept.user;
  page.places.delete('#sheet');
  if (kept.history === undefined) delete globalThis.history;
  else globalThis.history = kept.history;
});
beforeEach(() => {
  sent = [];
  mates = [];
  refusal = null;
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
});

// A member of level 254 at home, with `allies` in its Przymierze by its own
// view (GET /api/character, src/server/characters.js).
function character({ allies = 1, ...extra } = {}) {
  return {
    id: 7,
    name: 'Próbna',
    level: 254,
    classLevel: 276,
    xp: 100,
    tutorial: null,
    features: ['party'],
    allies,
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
    quickHunts: null,
    hardHunt: null,
    hellHunt: null,
    wanted: null,
    camp: { buildings: [] },
    ...extra,
  };
}

// Szybkie and Błyskawiczne polowania left, as GET /api/character gives
// them (characters.js: quickHuntsView).
const quickHunts = { left: 5, backAt: null, count: 5, minutes: 15, refillHours: 12, flash: { left: 5, backAt: null, count: 5, minutes: 10, refillHours: 6 } };

// The requests that set out, and those that asked for the Przymierze.
const trips = () => sent.filter((one) => one.method === 'POST' && !one.path.startsWith('/api/character')).map((one) => one.path);
const partyAsks = () => sent.filter((one) => one.path === '/api/party').length;
// The question on the sheet while it is open: its title, its text, what it
// lists, and its buttons' words.
function question() {
  if (!dialog.open) return null;
  const text = (className) => dialog.find((node) => node.classList.contains(className)).map((node) => node.textContent);
  return {
    title: text('sheet-title')[0],
    text: text('sheet-text')[0],
    rows: dialog.find((node) => node.tagName === 'LI').map((node) => node.textContent),
    buttons: dialog.find((node) => node.tagName === 'BUTTON' && node.textContent).map((node) => node.textContent),
  };
}
async function answer(label) {
  const [button] = dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === label);
  assert.ok(button, `the button "${label}"`);
  button.click();
  await settled();
}
const tap = async (button) => {
  button.click();
  await settled();
};

const ASKED_TITLE = 'Wyruszyć bez przymierza?';
const NOT_LOADED = 'Wyprawa pójdzie bez ech przymierza: nie udało się wczytać przymierza. Wyruszyć mimo to?';
const APART = 'Wyprawa pójdzie bez ech przymierza: wasze poziomy klasy za bardzo się różnią. Wyruszyć mimo to?';

// The report of an exploration of 15 minutes there, just claimed.
async function report() {
  const { mountReport } = await import('../src/client/screens/report.js');
  reports += 1;
  const id = `raport-${reports}`;
  boxes.reportCache.set(id, {
    kind: 'hunt',
    areaId: area.id,
    areaName: area.name,
    regionId: region.id,
    regionName: region.name,
    minutes: 15,
    startedAt: Date.now() - 15 * 60000,
    endsAt: Date.now(),
    result: 'success',
    resultText: 'Wyprawa udana.',
    summary: { xp: 0, classXp: 0, gold: 0, resources: {}, materials: [], fights: 0, hpStart: 100, hpEnd: 100, maxHp: 100, timePoints: 0, bestFind: null },
    system: [],
    fights: [],
    items: [],
    entries: [],
  });
  state.freshReport = id;
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const view = mountReport(screen, { params: { id }, navigate() {} });
  await settled();
  return {
    // "Wyrusz ponownie", as the screen has it now.
    again: () => screen.find((node) => node.tagName === 'BUTTON' && node.textContent.startsWith('Wyrusz ponownie'))[0],
    unmount() {
      view.unmount?.();
      screen.remove();
    },
  };
}

// The place on the Walka screen.
async function place() {
  const { mountCombat } = await import('../src/client/screens/combat.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
  await settled();
  return {
    screen,
    start: () => screen.find((node) => node.tagName === 'BUTTON' && node.getAttribute('data-guide') === 'start')[0],
    // "Szybkie Polowanie" or "Błyskawiczne polowanie".
    quick: (label) => screen.find((node) => node.tagName === 'BUTTON' && node.textContent === label)[0],
    unmount() {
      view.unmount?.();
      screen.remove();
    },
  };
}

describe('"Wyrusz ponownie" of a member of a Przymierze', () => {
  test('with an echo that fits it sets out with the Przymierze, unasked', async () => {
    parties = [fitting];
    state.character = character();
    const shown = await report();
    assert.ok(shown.again().textContent.startsWith('Wyrusz ponownie z przymierzem:'), shown.again().textContent);
    await tap(shown.again());
    assert.equal(question(), null);
    assert.deepEqual(trips(), ['/api/party/hunt']);
    assert.equal(page.toastBox.textContent, 'Wyruszasz z przymierzem: Druhna.');
    shown.unmount();
  });

  test('a Przymierze that did not load is asked for anew at the tap, and the echoes go', async () => {
    parties = ['fail', fitting];
    state.character = character();
    const shown = await report();
    // Until it loads, the button says nothing of it.
    assert.ok(shown.again().textContent.startsWith('Wyrusz ponownie: '), shown.again().textContent);
    await tap(shown.again());
    assert.equal(question(), null);
    assert.equal(partyAsks(), 2);
    assert.deepEqual(trips(), ['/api/party/hunt']);
    shown.unmount();
  });

  test('when it does not load again, the question: "Anuluj" stays, "Spróbuj jeszcze raz" asks anew and the echoes go', async () => {
    parties = ['fail', 'fail', 'fail', fitting];
    state.character = character();
    const shown = await report();
    await tap(shown.again());
    assert.deepEqual(question(), { title: ASKED_TITLE, text: NOT_LOADED, rows: [], buttons: ['Spróbuj jeszcze raz', 'Anuluj', 'Wyrusz bez przymierza'] });
    await answer('Anuluj');
    assert.equal(question(), null);
    assert.deepEqual(trips(), []);
    await tap(shown.again());
    assert.equal(question()?.text, NOT_LOADED);
    await answer('Spróbuj jeszcze raz');
    assert.equal(question(), null);
    assert.equal(partyAsks(), 4);
    assert.deepEqual(trips(), ['/api/party/hunt']);
    shown.unmount();
  });

  test('"Wyrusz bez przymierza" sets out without the echoes, as asked', async () => {
    parties = ['fail'];
    state.character = character();
    const shown = await report();
    await tap(shown.again());
    assert.equal(question()?.text, NOT_LOADED);
    await answer('Wyrusz bez przymierza');
    assert.deepEqual(trips(), ['/api/hunts']);
    assert.equal(sent.at(-1).body.areaId, area.id);
    assert.equal(sent.at(-1).body.minutes, 15);
    shown.unmount();
  });

  test('a character with no allies by its own view sets out as before, unasked, also when the Przymierze does not load', async () => {
    for (const answers of [[null], ['fail']]) {
      sent = [];
      parties = answers;
      state.character = character({ allies: 0 });
      const shown = await report();
      assert.ok(shown.again().textContent.startsWith('Wyrusz ponownie: '), shown.again().textContent);
      await tap(shown.again());
      assert.equal(question(), null);
      assert.deepEqual(trips(), ['/api/hunts']);
      shown.unmount();
    }
  });

  test('with no echo that fits the question names the ally and why, and nothing goes unasked', async () => {
    parties = [apart];
    state.character = character();
    const shown = await report();
    assert.ok(shown.again().textContent.startsWith('Wyrusz ponownie bez przymierza:'), shown.again().textContent);
    await tap(shown.again());
    assert.deepEqual(question(), {
      title: ASKED_TITLE,
      text: APART,
      rows: ['Druhnaecho nie pójdzie: różnica poziomów klasy 56, najwyżej 50'],
      buttons: ['Anuluj', 'Wyrusz bez przymierza'],
    });
    await answer('Anuluj');
    assert.deepEqual(trips(), []);
    await tap(shown.again());
    await answer('Wyrusz bez przymierza');
    assert.deepEqual(trips(), ['/api/hunts']);
    shown.unmount();
  });

  test('a trip with the Przymierze the server refuses for the echoes asks before it goes without them; any other refusal only says so', async () => {
    parties = [fitting];
    state.character = character();
    const shown = await report();
    refusal = { code: 'nobody_fits', message: 'Nikt z przymierza nie pasuje teraz do Ciebie poziomem klasy.' };
    await tap(shown.again());
    assert.deepEqual(question(), { title: ASKED_TITLE, text: APART, rows: [], buttons: ['Anuluj', 'Wyrusz bez przymierza'] });
    await answer('Wyrusz bez przymierza');
    assert.deepEqual(trips(), ['/api/party/hunt', '/api/hunts']);
    sent = [];
    refusal = { code: 'no_party', message: 'Nie masz przymierza.' };
    await tap(shown.again());
    assert.equal(question()?.text, 'Wyprawa pójdzie bez ech przymierza: nie jesteś już w przymierzu. Wyruszyć mimo to?');
    await answer('Anuluj');
    assert.deepEqual(trips(), ['/api/party/hunt']);
    sent = [];
    refusal = { code: 'busy', message: 'Postać jest już na wyprawie.' };
    await tap(shown.again());
    assert.equal(question(), null);
    assert.equal(page.toastBox.textContent, 'Postać jest już na wyprawie.');
    assert.deepEqual(trips(), ['/api/party/hunt']);
    shown.unmount();
  });
});

describe('"Wyrusz" on a place of a member of a Przymierze', () => {
  test('a Przymierze that did not load as the place opened is asked for anew at the tap; when it fails again, the question', async () => {
    parties = ['fail', fitting];
    state.character = character();
    const shown = await place();
    await tap(shown.start());
    assert.equal(question(), null);
    assert.deepEqual(trips(), ['/api/party/hunt']);
    shown.unmount();
    sent = [];
    parties = ['fail', 'fail', fitting];
    const again = await place();
    await tap(again.start());
    assert.equal(question()?.text, NOT_LOADED);
    await answer('Spróbuj jeszcze raz');
    assert.deepEqual(trips(), ['/api/party/hunt']);
    again.unmount();
  });

  test('with no echo that fits "Wyrusz" asks before it goes without them', async () => {
    parties = [apart];
    state.character = character();
    const shown = await place();
    await tap(shown.start());
    assert.equal(question()?.text, APART);
    await answer('Anuluj');
    assert.deepEqual(trips(), []);
    await tap(shown.start());
    await answer('Wyrusz bez przymierza');
    assert.deepEqual(trips(), ['/api/hunts']);
    shown.unmount();
  });

  test('the player\'s own choice goes without the echoes, unasked: "Z przymierzem" unticked, or "Z towarzyszami"', async () => {
    parties = [fitting];
    state.character = character();
    const ticked = await place();
    const [box] = ticked.screen.find((node) => node.getAttribute('id') === 'party-along');
    assert.ok(box, 'the box "Z przymierzem"');
    box.checked = false;
    box.dispatchEvent({ type: 'change' });
    await tap(ticked.start());
    assert.equal(question(), null);
    assert.deepEqual(trips(), ['/api/hunts']);
    ticked.unmount();
    sent = [];
    mates = ['Wilczyca'];
    const picked = await place();
    const [companions] = picked.screen.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Z towarzyszami');
    assert.ok(companions, 'the choice "Z towarzyszami"');
    companions.click();
    await tap(picked.start());
    assert.equal(question(), null);
    assert.deepEqual(trips(), ['/api/hunts']);
    picked.unmount();
  });

  test('with the echoes by default, and out of a Przymierze unasked', async () => {
    parties = [fitting];
    state.character = character();
    const along = await place();
    await tap(along.start());
    assert.equal(question(), null);
    assert.deepEqual(trips(), ['/api/party/hunt']);
    along.unmount();
    sent = [];
    parties = [null];
    state.character = character({ allies: 0 });
    const alone = await place();
    await tap(alone.start());
    assert.equal(question(), null);
    assert.deepEqual(trips(), ['/api/hunts']);
    alone.unmount();
  });
});

describe('Szybkie and Błyskawiczne polowanie of a member of a Przymierze', () => {
  // The author, 4.12.2026: „Powinny byc szybkie/blyskawiczne ze
  // sprzymierzeńcami” (gracz (poz. 261) asked whether they go with the
  // Przymierze): as "Wyrusz" does, by default, or after a question.
  const quick = () => sent.filter((one) => one.method === 'POST' && one.path === '/api/hunts/quick').map((one) => ({ along: one.body.along ?? false, kind: one.body.kind ?? null }));

  test('with an echo that fits both go with the Przymierze, unasked, and the toast names who went', async () => {
    parties = [fitting];
    state.character = character({ quickHunts });
    const shown = await place();
    await tap(shown.quick('Szybkie Polowanie'));
    assert.equal(question(), null);
    assert.match(page.toastBox.textContent, /Wyruszasz z przymierzem: Druhna\./);
    await tap(shown.quick('Błyskawiczne polowanie'));
    assert.equal(question(), null);
    assert.deepEqual(quick(), [
      { along: true, kind: null },
      { along: true, kind: 'flash' },
    ]);
    shown.unmount();
  });

  test('with no echo that fits the question comes first, and "Wyrusz bez przymierza" goes alone', async () => {
    parties = [apart];
    state.character = character({ quickHunts });
    const shown = await place();
    await tap(shown.quick('Szybkie Polowanie'));
    assert.equal(question()?.text, APART);
    await answer('Anuluj');
    assert.deepEqual(quick(), []);
    await tap(shown.quick('Błyskawiczne polowanie'));
    await answer('Wyrusz bez przymierza');
    assert.deepEqual(quick(), [{ along: false, kind: 'flash' }]);
    shown.unmount();
  });

  test('"Z przymierzem" unticked goes alone, unasked; refused for the echoes, it asks before it goes without them', async () => {
    parties = [fitting];
    state.character = character({ quickHunts });
    const ticked = await place();
    const [box] = ticked.screen.find((node) => node.getAttribute('id') === 'party-along');
    box.checked = false;
    box.dispatchEvent({ type: 'change' });
    await tap(ticked.quick('Szybkie Polowanie'));
    assert.equal(question(), null);
    assert.deepEqual(quick(), [{ along: false, kind: null }]);
    ticked.unmount();
    sent = [];
    refusal = { code: 'nobody_fits', message: 'Nikt z przymierza nie pasuje teraz do Ciebie poziomem klasy.' };
    const refused = await place();
    await tap(refused.quick('Szybkie Polowanie'));
    assert.equal(question()?.text, APART);
    await answer('Wyrusz bez przymierza');
    assert.deepEqual(quick(), [
      { along: true, kind: null },
      { along: false, kind: null },
    ]);
    refused.unmount();
  });
});
