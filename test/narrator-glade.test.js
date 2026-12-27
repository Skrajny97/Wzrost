// The narrator on the Teren Bractw (src/client/narrator.js; the author,
// 25.12.2026, after his first walk there: „nie wyświetlił mi się też
// samouczek”): his lines come on the first visit whatever other part waits,
// the page's own window (huts-arrival.js) after the
// first of them, and the characters made before the narrator hear them too
// (migration 0332). On the page of test/helpers/narrator-page.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, before, beforeEach, test } from 'node:test';
import { button, cards, intro, narratorPage, part, settled, tutorial } from './helpers/narrator-page.js';

const page = narratorPage();
const { sent, toastBox } = page;
let narrator;
let state;
before(async () => {
  await page.ready;
  ({ narrator, state } = page);
});

const words = (id) => tutorial.lines.find((line) => line.id === id).text[0];
const drawn = [];
function place(selector) {
  const element = globalThis.document.createElement('section');
  globalThis.document.body.append(element);
  page.places.set(selector, [element]);
  drawn.push(element);
}
const lights = () => globalThis.document.body.find((node) => node.classList.contains('guide'));
async function next() {
  (cards()[0] ? button('narrator-next') : button('guide-next')).click();
  await settled();
}

let content;
function clean() {
  state.character = null;
  narrator.narrate();
  page.places.clear();
  for (const element of drawn.splice(0)) element.remove();
  state.glade = null;
}
beforeEach(() => {
  clean();
  sent.length = 0;
  toastBox.textContent = '';
  state.user = { skipTutorials: false };
  content = state.content;
  state.content = { ...content, brotherhoodsGlade: { name: 'Teren Bractw' } };
  for (const id of ['bractwa-kitchen', 'bractwa-counting-room', 'bractwa-dab', 'osada-board']) place(`[data-guide="${id}"]`);
});
afterEach(() => {
  clean();
  state.content = content;
});

// A character with the introduction behind it and everything else to come.
const character = (more = {}) => ({ name: 'Mira', classId: 'warrior', appearance: 'female', level: 25, classLevel: 25, xp: 0, activity: null, tutorial: [...intro], features: ['community', 'skills'], skills: { pools: [] }, quickHunts: { left: 5, count: 5 }, professions: { mining: { level: 1 } }, settlementOpen: true, camp: { construction: null, buildings: [{ id: 'campfire', level: 1 }], collector: { owned: false } }, ...more });
const read = () => sent.filter((one) => one.path === '/api/tutorial').map((one) => one.body.card);

test('on the glade its lines come first, whatever part waits, and nothing between them', async () => {
  state.character = character();
  state.glade = { arrives: true };
  narrator.narrate('#/bractwa');
  assert.equal(cards().length, 1);
  assert.ok(cards()[0].textContent.includes(words('brotherhoods-glade')));
  await next();
  // The window is the page's now: not a word till it has been closed, though
  // the Osada's part and others wait.
  assert.deepEqual([cards().length, lights().length], [0, 0]);
  assert.equal(narrator.narratorIdle(), true);
  state.glade = { arrives: false };
  narrator.narrate();
  for (const id of ['brotherhoods-rooms', 'brotherhoods-people', 'brotherhoods-oak']) {
    assert.ok(lights()[0].textContent.includes(words(id)), id);
    await next();
  }
  assert.deepEqual(read(), ['brotherhoods-glade', 'brotherhoods-rooms', 'brotherhoods-people', 'brotherhoods-oak']);
  // The other parts leave the player to look round, and go on elsewhere.
  assert.deepEqual([cards().length, lights().length], [0, 0]);
  narrator.narrate('#/walka');
  assert.equal(cards().length + lights().length, 1);
});

test('„Pomiń objaśnienie” there passes the glade alone, and the Osada’s tour is still to come', async () => {
  state.character = character();
  narrator.narrate('#/bractwa');
  button('narrator-skip').click();
  await settled();
  assert.deepEqual(sent.at(-1).body, { skip: true, chapter: 'brotherhoods' });
  assert.ok(part('brotherhoods').every((id) => state.character.tutorial.includes(id)));
  assert.ok(!state.character.tutorial.includes('settlement-welcome'));
});

test('the Łowisko has its line on its first visit, also before the glade’s', () => {
  state.character = character();
  narrator.narrate('#/bractwa/hunting-ground');
  assert.ok(cards()[0].textContent.includes(words('brotherhoods-hunting-ground')));
});

test('without the module nothing of it is told or listed', () => {
  state.content = content;
  state.character = character({ tutorial: tutorial.lines.filter((line) => line.chapter !== 'brotherhoods').map((line) => line.id) });
  narrator.narrate('#/bractwa');
  assert.deepEqual([cards().length, lights().length], [0, 0]);
  assert.ok(part('brotherhoods').every((id) => !narrator.lineHere(id)));
  assert.ok(narrator.lineHere('settlement-welcome'));
});

// The author, 25.12.2026: every relation is one with a resident, and orders
// raise none with the Bractwa but on the glade.
test('the Osada’s tour says that orders raise the regard of the Bractwa only with the module, at the line that leads to the glade', async () => {
  // The line on every other place of the Osada's comes after it.
  const others = ['tavern', 'enchanter', 'hermitage', 'herbalist', 'market', 'forge', 'tannery', 'stable', 'casino', 'trial-hall'].map((id) => `[data-guide="osada-${id}"]`).join(', ');
  const heard = [...intro, 'quick-hunts-welcome', 'community-ending', ...['skills', 'professions', 'community', 'crafting'].flatMap(part), 'settlement-welcome', 'settlement-lead', 'settlement-board'];
  for (const [module, line] of [[state.content, 'settlement-brotherhoods'], [content, 'settlement-ending']]) {
    clean();
    for (const selector of ['[data-guide="osada-standings"]', others]) place(selector);
    state.content = module;
    assert.equal(narrator.lineHere('settlement-brotherhoods'), module !== content);
    state.character = character({ tutorial: heard });
    narrator.narrate('#/osada');
    await settled();
    assert.ok(lights()[0]?.textContent.includes(words(line)), line);
  }
});

test('migration 0332: characters made before the narrator have heard all there was but the glade, and nobody has passed it unheard', () => {
  const sql = readFileSync(new URL('../migrations/0332_narrator_for_all.sql', import.meta.url), 'utf8');
  const list = JSON.parse(/SET tutorial = '(\[.*?\])' WHERE tutorial IS NULL/.exec(sql)[1]);
  assert.ok(list.includes('ending') && list.length > 130);
  assert.deepEqual(part('brotherhoods').filter((id) => list.includes(id)), []);
  assert.equal(new Set(list).size, list.length);
  // The oak's line (0.8.92) is younger than the migration: new to everybody.
  const settlement = part('settlement').filter((id) => id !== 'settlement-oak');
  for (const id of [...intro, ...settlement, ...part('invasions')]) assert.ok(list.includes(id), id);
  assert.match(sql, /value NOT LIKE 'brotherhoods-%'/);
});
