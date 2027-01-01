// The Pustelnik's hut on squares (#548, src/client/hermit.js and
// screens/settlement.js), on just enough of a page
// (helpers/narrator-page.js): its two spaces under Sambor's card, their
// pages by the address, his card table's address still opening the table
// under his bust and no page of the hut, and the Komora Czasu: „Odbierz”
// says the item is ready, so a page with a clock ahead of the server's
// never takes it out bound, and after a refusal the Osada is asked again.
// The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { hermit } = data('settlement');
const HOUR = 3600000;
const PLACE = '#/osada/hermitage';

const sword = (id) => ({ id, base: 'sword', slot: 'weapon', name: 'Miecz', rarity: 'rare', rarityName: 'rzadki', color: '#4a90d9', level: 50, properties: [], bound: true });
// The Osada as the server sends it, with the Pustelnik's hut and `items` in
// its Komora.
const osada = (items = []) => ({
  name: 'Rozstaje',
  description: 'Osada za puszczą.',
  places: [{ id: 'hermitage', name: 'Chata Pustelnika', x: 78, y: 81, resident: 'hermit' }],
  residents: [{ id: 'hermit', name: 'Sambor', title: 'pustelnik', story: 'Mieszka pod lasem.', greeting: 'Siadaj.', standing: { name: 'Obcy' }, relation: { points: 0, next: 50, line: null, now: [], then: null, grows: null }, service: 'hermit', cards: true }],
  residentRelation: { points: '{points} / {next}', pointsTop: '{points} pkt' },
  board: { slots: [], weekly: null, weeklyDone: false },
  hermit: {
    path: 5000,
    scroll: { gold: 5000, owned: 0 },
    evolution: null,
    time: { gold: 3009, daily: 30, left: 30 },
    chamber: { ...hermit.chamber, items },
    spaces: hermit.spaces,
  },
});

describe("the Pustelnik's hut on squares", () => {
  let state;
  let kept;
  let answer;
  let refusal;
  const sheet = {};
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, remove: globalThis.window.removeEventListener, location: globalThis.location, element: globalThis.HTMLElement, find: globalThis.document.querySelector };
    state.content = { ...state.content, animations: data('animations'), rarities: data('rarities'), cards: null };
    globalThis.HTMLElement = globalThis.Node;
    globalThis.location = { hash: PLACE, replace: (hash) => (sheet.replaced = hash) };
    globalThis.window.removeEventListener = () => {};
    sheet.node = globalThis.document.createElement('dialog');
    globalThis.document.body.append(sheet.node);
    globalThis.document.querySelector = (selector) => (selector === '#sheet' ? sheet.node : kept.find(selector));
    globalThis.fetch = async (path, options) => {
      page.sent.push({ method: options.method, path, body: options.body ? JSON.parse(options.body) : null });
      if (path === '/api/settlement') return new Response(JSON.stringify({ settlement: answer }), { status: 200 });
      if (path === '/api/settlement/hermit' && refusal) return new Response(JSON.stringify({ error: refusal }), { status: 409 });
      return new Response(JSON.stringify({ taken: { unbound: true } }), { status: 200 });
    };
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    globalThis.window.removeEventListener = kept.remove;
    globalThis.location = kept.location;
    if (kept.element) globalThis.HTMLElement = kept.element;
    else delete globalThis.HTMLElement;
    globalThis.document.querySelector = kept.find;
    state.content = kept.content;
  });

  // The hut's screen at `tab` and `sub`, with the Osada `view`.
  async function hutAt(tab, sub, view = osada()) {
    const { mountSettlement } = await import('../src/client/screens/settlement.js');
    answer = view;
    refusal = null;
    sheet.replaced = null;
    sheet.node.close();
    state.character = { id: 1, name: 'Próbna', level: 150, classLevel: 100, gold: 100000, features: [], activity: null, bag: [], equipment: {}, timePoints: 0, timePointsGain: { since: Date.now(), minutes: 30 } };
    const screen = globalThis.document.createElement('main');
    const mounted = mountSettlement(screen, { params: { place: 'hermitage', ...(tab && { tab }), ...(sub && { sub }) } });
    await settled();
    return { screen, mounted };
  }
  const withClass = (node, name) => node.find((one) => one.classList.contains(name));
  const squares = (screen) => withClass(screen, 'combat-door').map((door) => door.getAttribute('href'));
  const button = (words) => sheet.node.find((node) => node.tagName === 'BUTTON' && node.textContent === words)[0];

  test('two squares under his card, each space its own more, each of those a page', async () => {
    const hut = await hutAt();
    assert.deepEqual(squares(hut.screen), [`${PLACE}/growth`, `${PLACE}/time`]);
    assert.equal(withClass(hut.screen, 'settlement-resident').length, 1);
    // The next page without the Osada mounted anew.
    assert.equal(hut.mounted.follow({ place: 'hermitage', tab: 'time' }), true);
    assert.deepEqual(squares(hut.screen), [`${PLACE}/time/points`, `${PLACE}/time/chamber`, `${PLACE}/time/level`]);
    assert.equal(hut.mounted.follow({ place: 'hermitage', tab: 'time', sub: 'chamber' }), true);
    assert.equal(withClass(hut.screen, 'chamber-niche').length, hermit.chamber.places);
    assert.equal(sheet.replaced, null);
    hut.mounted.unmount();
  });

  // The author, 27.12.2026: „To pokazuj w grze obok pierwszej darmowej ile
  // będzie kosztować kolejna zmiana też”.
  test('the free first change of evolution says what the next one will cost', async () => {
    const view = osada();
    view.hermit.evolution = { price: 0, next: 13500000, current: 'Strażnik', choices: [{ id: 'gladiator', name: 'Gladiator' }] };
    const doors = await hutAt('growth', null, view);
    assert.match(doors.screen.textContent, /Pierwsza za darmo, kolejna 13,5\smln zł/);
    doors.mounted.unmount();
    const change = await hutAt('growth', 'evolution', view);
    assert.match(change.screen.textContent, /Cena: za darmo, pierwszy raz\.Kolejna zmiana na Twoim poziomie: 13\s500\s000 złota\./);
    change.mounted.unmount();
  });

  test('his card table by its address opens under his card, not as a page of the hut', async () => {
    const hut = await hutAt('cards');
    assert.equal(sheet.replaced, null);
    assert.equal(withClass(hut.screen, 'settlement-resident').length, 1);
    assert.equal(withClass(hut.screen, 'resident-cards-holder').length, 1);
    assert.deepEqual(squares(hut.screen), [`${PLACE}/growth`, `${PLACE}/time`]);
    // To the table's address or from it the hut is mounted anew.
    assert.equal(hut.mounted.follow({ place: 'hermitage' }), false);
    hut.mounted.unmount();
    const board = await hutAt();
    assert.equal(board.mounted.follow({ place: 'hermitage', tab: 'cards' }), false);
    board.mounted.unmount();
  });

  test('„Odbierz” sends that the item is ready; refused, the Osada is asked again', async () => {
    const now = Date.now();
    const { screen, mounted } = await hutAt('time', 'chamber', osada([{ id: 7, item: sword(7), since: now - 13 * HOUR, until: now - HOUR }, { id: 8, item: sword(8), since: now, until: now + 12 * HOUR }]));
    const [ready, waiting] = withClass(screen, 'chamber-slot');
    ready.click();
    assert.equal(button('Wyjmij'), undefined);
    page.sent.length = 0;
    refusal = { code: 'not_ready', message: 'Jeszcze nie.' };
    button('Odbierz').click();
    await settled();
    assert.deepEqual(page.sent[0], { method: 'POST', path: '/api/settlement/hermit', body: { service: 'chamber-take', id: 7, ready: true } });
    assert.equal(page.sent.filter((one) => one.path === '/api/settlement').length, 1);
    // One still lying there is taken out bound, on purpose.
    refusal = null;
    page.sent.length = 0;
    waiting.click();
    assert.equal(button('Odbierz'), undefined);
    button('Wyjmij').click();
    await settled();
    sheet.node.find((node) => node.tagName === 'BUTTON' && node.classList.contains('button--danger'))[0].click();
    await settled();
    assert.deepEqual(page.sent[0].body, { service: 'chamber-take', id: 8 });
    mounted.unmount();
  });
});
