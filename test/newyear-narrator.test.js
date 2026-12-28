// The narrator beside the window „Niebo życzeń” (src/client/newyear.js and
// narrator.js), on just enough of a page (helpers/narrator-page.js), as the
// checks of 27.12.2026 before the event found them at odds: the window never
// opens over a pointer of his nor between two of them, a pointer never comes
// under an open window, his card of New Year's Eve asks for a firework only
// while one waits, and his word on the new year comes after the show of
// midnight, never over it. The name is synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, test } from 'node:test';

import { button, cards, narratorPage, settled, tutorial } from './helpers/narrator-page.js';

const page = narratorPage();
const { newyear } = JSON.parse(readFileSync(new URL('../data/winter.json', import.meta.url), 'utf8'));
const MIDNIGHT = Date.UTC(2026, 11, 31, 23);
const HOUR = 3600000;
const CHEST = '#/oboz/skrzynia-konta';
const words = (id) => tutorial.lines.find((line) => line.id === id).text[0];
// Every line read but the event's, and but the ones left out.
const readBut = (...less) => tutorial.lines.filter((line) => (line.kind === 'card' || line.kind === 'point' || line.once === true) && line.chapter !== 'newyear' && !less.includes(line.id)).map((line) => line.id);

let narrator;
let state;
let game;
let sheet;
const kept = {};
before(async () => {
  await page.ready;
  ({ narrator, state } = page);
  const { document } = globalThis;
  Object.assign(kept, { fetch: globalThis.fetch, offset: state.offset, element: globalThis.HTMLElement });
  const { querySelector } = document;
  globalThis.HTMLElement ??= globalThis.Node;
  sheet = document.createElement('dialog');
  document.body.append(sheet);
  // Its close empties it and is told, as in a browser (ui.js, initSheet); its
  // pictures are drawn on nothing.
  sheet.close = () => {
    sheet.open = false;
    sheet.replaceChildren();
    sheet.dispatchEvent({ type: 'close' });
  };
  Object.getPrototypeOf(sheet).getContext = () => new Proxy({}, { get: () => () => ({ data: [] }), set: () => true });
  const open = () => document.body.find((node) => node.tagName === 'DIALOG' && node.open);
  const found = {
    '#sheet': () => sheet,
    'dialog[open]': () => open()[0],
    'dialog[open]:not(.narrator)': () => open().find((node) => !node.classList.contains('narrator')),
    '.newyear--show': () => document.body.find((node) => node.classList.contains('newyear--show'))[0],
  };
  document.querySelector = (selector) => (found[selector] ? (found[selector]() ?? null) : querySelector(selector));
  globalThis.fetch = async (path, { method }) => {
    const answer = (value) => new Response(JSON.stringify(value), { status: 200 });
    if (path === '/api/streak') return answer({ streak: { day: 1, taken: true, days: [] } });
    if (path === '/api/winter') return answer({ winter: null });
    if (path === '/api/newyear') return answer({ newyear: { key: '2027', year: 2027, eve: true, midnightAt: MIDNIGHT, endsAt: MIDNIGHT, lit: null, until: null, other: false, background: false }, sky: { count: 0, last: 0, latest: [] } });
    if (method === 'GET') return answer({});
    return answer({ character: { ...state.character, serverTime: Date.now() + state.offset } });
  };
  state.content = { ...state.content, winter: { newyear: { ...newyear, background: { id: 'bg-newyear', name: 'Noc fajerwerków', art: 'bg-newyear' } } } };
  game = { ...(await import('../src/client/daily-streak.js')), ...(await import('../src/client/winter-calendar.js')), ...(await import('../src/client/newyear.js')) };
});
after(() => {
  globalThis.fetch = kept.fetch;
  if (kept.element === undefined) delete globalThis.HTMLElement;
  state.offset = kept.offset;
});

const chest = () => {
  const element = globalThis.document.createElement('section');
  globalThis.document.body.append(element);
  page.places.set('[data-guide="account-chest"]', [element]);
  return element;
};
beforeEach(() => {
  state.offset = MIDNIGHT - 5 * HOUR - Date.now();
  page.toastBox.hidden = true;
  state.user = { skipTutorials: false };
});
// The window, the light and the look for a place go with their test.
afterEach(async () => {
  if (sheet.open) sheet.close();
  state.character = null;
  narrator.narrate();
  page.places.clear();
  await settled();
});
let visits = 0;
// A character at home that went through all the game had to tell, but for
// `less`; a new one each time, so that the page asks for its windows anew.
function character({ less = [], ...event } = {}) {
  visits += 1;
  return {
    id: visits,
    name: `Próbna ${visits}`,
    classId: 'warrior',
    appearance: 'female',
    level: 20,
    classLevel: 20,
    xp: 0,
    activity: null,
    tutorial: readBut(...less),
    features: ['community'],
    skills: { pools: [] },
    quickHunts: { left: 5, count: 5 },
    professions: null,
    settlementOpen: true,
    camp: { construction: null, buildings: [{ id: 'campfire', level: 1 }], cornerstone: { fortress: { stands: false } }, collector: { owned: false } },
    cosmetics: { owned: [] },
    newyear: { on: true, eve: true, lit: false, wishes: [], ...event },
  };
}
const card = () => cards().find((one) => one !== sheet);
const lights = () => globalThis.document.body.find((node) => node.classList.contains('guide'));
const skyOpen = () => sheet.open && sheet.classList.contains('sheet--newyear');
// The app's second going by, `times` over.
async function seconds(times) {
  for (let second = 0; second < times; second += 1) {
    game.offerStreak();
    game.offerWinter();
    game.offerNewYear();
    await settled();
  }
}

test('the window waits as long as a pointer of the narrator’s is on the screen, then for his card of the day', async () => {
  chest();
  state.character = character({ less: ['account-chest'] });
  narrator.narrate(CHEST);
  assert.equal(lights().length, 1);
  assert.equal(narrator.narratorLine(), 'account-chest');
  await seconds(30);
  assert.equal(skyOpen(), false);
  button('guide-next').click();
  await settled();
  // The pointer passed, his card asks for a firework, and then comes the window.
  assert.equal(lights().length, 0);
  assert.equal(narrator.narratorLine(), 'newyear-eve');
  assert.ok(card().textContent.includes(words('newyear-eve')));
  await seconds(4);
  assert.equal(skyOpen(), false);
  button('narrator-next').click();
  await settled();
  await seconds(4);
  assert.equal(skyOpen(), true);
});

test('between two pointers the window does not slip in: it waits till he has been silent for a while', async () => {
  chest();
  state.character = character({ less: ['account-chest'] });
  state.character.tutorial.push('newyear-eve');
  narrator.narrate(CHEST);
  await seconds(5);
  button('guide-next').click();
  await settled();
  assert.equal(narrator.narratorLine(), null);
  await seconds(2);
  assert.equal(skyOpen(), false);
  await seconds(1);
  assert.equal(skyOpen(), true);
});

test('a pointer due while a window is open comes as the window closes, not under it', async () => {
  chest();
  state.character = character({ less: ['account-chest'], lit: true });
  sheet.showModal();
  narrator.narrate(CHEST);
  assert.equal(lights().length, 0);
  assert.equal(narrator.narratorLine(), 'account-chest');
  sheet.close();
  assert.equal(lights().length, 1);
});

test('his card of New Year’s Eve asks for a firework only while one waits', () => {
  state.character = character({ lit: true });
  narrator.narrate('#/walka');
  assert.equal(narrator.narratorLine(), null);
  state.character = character();
  narrator.narrate('#/walka');
  assert.equal(narrator.narratorLine(), 'newyear-eve');
});

test('his word on the new year waits for the end of the show of midnight', () => {
  const show = globalThis.document.createElement('div');
  show.className = 'newyear newyear--show';
  sheet.append(show);
  sheet.showModal();
  state.character = character({ eve: false });
  narrator.narrate('#/walka');
  assert.equal(narrator.narratorLine(), null);
  show.classList.remove('newyear--show');
  narrator.narrate('#/walka');
  assert.equal(narrator.narratorLine(), 'newyear-midnight');
  assert.ok(card().textContent.includes(words('newyear-midnight')));
  show.remove();
});

test('midnight in the open window: the year stands in the sky and he says nothing over it; closed then, he speaks and the window does not come back', async () => {
  state.character = character();
  state.character.tutorial.push('newyear-eve');
  narrator.narrate('#/walka');
  await seconds(4);
  assert.equal(skyOpen(), true);
  // The year turns, and the page asks the server for the character of the new day.
  state.offset += 5 * HOUR;
  Object.assign(state.character.newyear, { eve: false, lit: false });
  await new Promise((resolve) => setTimeout(resolve, 450));
  const [year] = sheet.find((node) => node.classList.contains('newyear-big'));
  assert.deepEqual([year.textContent, year.hidden], ['2027', false]);
  narrator.narrate('#/walka');
  assert.equal(narrator.narratorLine(), null);
  sheet.close();
  await settled();
  assert.equal(narrator.narratorLine(), 'newyear-midnight');
  button('narrator-next').click();
  await settled();
  await seconds(12);
  assert.equal(skyOpen(), false);
});
