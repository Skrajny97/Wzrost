// The Rozszerzenia of the Sklep Systemu and the way to them from the queues
// they lengthen (src/client/space-offers.js, screens/shop.js; DECISIONS.md,
// „Przyciski zamiast odnośników, część pierwsza”): one row with one look in
// the Obóz and in the Profesje, each leading to its own card, marked for a
// moment, with „Powrót” to the queue; and the Dłuższa kolejka zleceń sold
// there, step by step. On just enough of a page (helpers/narrator-page.js);
// the server's side: work-orders.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const cosmetics = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));
const orders = JSON.parse(readFileSync(new URL('../data/professions.json', import.meta.url), 'utf8')).orders;
const [FIVE, EIGHT] = orders.spaces.map((space, index) => ({ step: index + 1, ...space }));

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, outfit: null, form: null, campStyle: null, nameFromFrame: false };
const queueOf = (steps) => ({
  places: [orders.places, FIVE.places, EIGHT.places][steps],
  hours: [orders.hours, FIVE.hours, EIGHT.hours][steps],
  next: [FIVE, EIGHT, null][steps],
  later: [EIGHT, null, null][steps],
  returns: null,
  workers: [{ worker: 0, done: [], waiting: [], left: 0 }],
});
const hero = ({ steps = 0, points = 620, space = {}, professions = { queue: queueOf(steps) } } = {}) => ({
  id: 1,
  name: 'Ala',
  classId: 'warrior',
  appearance: 'female',
  skin: 'tan',
  systemPoints: points,
  features: [],
  formLooks: [],
  chestLock: null,
  bagCapacity: 60,
  camp: { queueSize: space.queue ? 5 : 3 },
  space: { bag: false, queue: false, chest: false, chestSlots: 60, ...space },
  professions,
  cosmetics: NOTHING,
});

let mountShop;
let spaceRow;
let dialog;
let views;
let went;
let scrolled;
const names = ['SVGElement', 'HTMLElement', 'history', 'HashChangeEvent'];
const kept = new Map(names.map((name) => [name, globalThis[name]]));
before(async () => {
  await page.ready;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.HashChangeEvent = class HashChangeEvent {
    constructor(type) {
      this.type = type;
    }
  };
  globalThis.window.dispatchEvent = () => true;
  globalThis.Node.prototype.scrollIntoView = function scrollIntoView(options) {
    scrolled.push([this.getAttribute('data-space'), options.block]);
  };
  page.state.content = {
    ...page.state.content,
    cosmetics: { items: [], space: cosmetics.space, texts: cosmetics.texts },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }] },
  };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  ({ mountShop } = await import('../src/client/screens/shop.js'));
  ({ spaceRow } = await import('../src/client/space-offers.js'));
});
after(() => {
  for (const [name, value] of kept) {
    if (value === undefined) delete globalThis[name];
    else globalThis[name] = value;
  }
});
beforeEach(() => {
  page.sent.length = 0;
  dialog.open = false;
  dialog.replaceChildren();
  went = [];
  scrolled = [];
  views = [null];
  globalThis.history = {
    get state() {
      return views.at(-1);
    },
    pushState(state, _, hash) {
      views.push(state);
      went.push(hash);
    },
    replaceState() {},
    go(steps) {
      went.push(steps);
    },
  };
});

const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const named = (root, className) => root.find((node) => node.classList.contains(className));
const buttonNamed = (root, text) => root.find((node) => node.tagName === 'BUTTON' && textOf(node) === text)[0];
const card = (root, kind) => named(root, 'shop-item--space').find((one) => one.getAttribute('data-space') === kind);
async function shop(character, params = { tab: 'rozszerzenia' }) {
  page.state.character = character;
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const mounted = mountShop(screen, { params });
  await settled();
  page.sent.length = 0;
  return { screen, mounted };
}

test('the way to a longer queue is one row with one look: what it is, how much it gives and its price', () => {
  page.state.character = hero();
  const rows = [spaceRow('queue'), spaceRow('places', 'queue-places')];
  assert.deepEqual(rows.map((row) => [row.tagName, row.className]), [['A', 'space-row'], ['A', 'space-row']]);
  assert.deepEqual(rows.map((row) => row.getAttribute('href')), ['#/sklep/rozszerzenia/queue', '#/sklep/rozszerzenia/places']);
  assert.deepEqual(rows.map((row) => row.getAttribute('aria-label')), ['Dłuższa kolejka budowy: 5 budów zamiast 3, 500 Punktów Systemu', 'Dłuższa kolejka zleceń: 5 zleceń zamiast 3, 500 Punktów Systemu']);
  assert.deepEqual(rows.map((row) => named(row, 'space-row-price')[0].textContent), ['500', '500']);
  // The narrator's place (narrator.js) stays on the Profesje's.
  assert.equal(rows[1].getAttribute('data-guide'), 'queue-places');
  rows[1].click();
  assert.deepEqual([went, views.at(-1)], [['#/sklep/rozszerzenia/places'], { shop: 1 }]);
});

test('no row once it is bought, and the Profesje’s goes on with its next step', () => {
  page.state.character = hero({ steps: 1, space: { queue: true } });
  assert.equal(spaceRow('queue'), null);
  assert.match(spaceRow('places').getAttribute('aria-label'), /: 8 zleceń zamiast 5, 500 /);
  page.state.character = hero({ steps: 2 });
  assert.equal(spaceRow('places'), null);
  // Before the Profesje open there is no queue to lengthen.
  page.state.character = hero({ professions: null });
  assert.equal(spaceRow('places'), null);
});

test('the Rozszerzenia sell the Dłuższa kolejka zleceń: the next step with its hours, bought by its step after the shop’s question', async () => {
  const { screen, mounted } = await shop(hero());
  assert.deepEqual(named(screen, 'shop-item--space').map((one) => one.getAttribute('data-space')), ['chest', 'bag', 'queue', 'places']);
  const first = textOf(card(screen, 'places'));
  assert.match(first, /^Dłuższa kolejka zleceń.*Kolejka zleceń: 3 → 5 zleceń ?Łączny czas: 15 → 18 h ?500 Punktów Systemu.*Potem możesz dokupić miejsca do 8 zleceń i 24 h, za kolejne 500\.$/);
  buttonNamed(card(screen, 'places'), 'Kup (500 PS)').click();
  await settled();
  assert.match(textOf(dialog), /Kupić rozszerzenie\?.*Dłuższa kolejka zleceń \(5 zleceń\) za 500 Punktów Systemu\. Rozszerzenie zostanie przy tej postaci na stałe\./);
  assert.equal(page.sent.length, 0);
  buttonNamed(dialog, 'Kup').click();
  await settled();
  assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/professions/queue/places', body: { step: 1 } }]);
  assert.equal(page.toastBox.textContent, 'Kupiono: Dłuższa kolejka zleceń (5 zleceń).');
  // The next step in its place, too dear for what is left; then all bought.
  page.state.character = hero({ steps: 1, points: 120 });
  mounted.update();
  const second = card(screen, 'places');
  assert.match(textOf(second), /Kolejka zleceń: 5 → 8 zleceń ?Łączny czas: 18 → 24 h/);
  assert.doesNotMatch(textOf(second), /Potem możesz/);
  assert.notEqual(buttonNamed(second, 'Brakuje 380 PS').getAttribute('disabled'), null);
  page.state.character = hero({ steps: 2 });
  mounted.update();
  const whole = card(screen, 'places');
  assert.match(textOf(whole), /^Dłuższa kolejka zleceń Kupione.*Kolejka zleceń: 8 zleceń Kupione dla tej postaci\. ?Łączny czas: 24 h$/);
  assert.equal(whole.find((node) => node.tagName === 'BUTTON').length, 0);
});

test('the others are bought as before; without the Profesje their queue’s card is not there', async () => {
  const { screen } = await shop(hero({ points: 1240, professions: null }));
  assert.deepEqual(named(screen, 'shop-item--space').map((one) => one.getAttribute('data-space')), ['chest', 'bag', 'queue']);
  assert.match(textOf(card(screen, 'queue')), /Kolejka budowy: 3 → 5 budów ?500 Punktów Systemu/);
  buttonNamed(card(screen, 'queue'), 'Kup (500 PS)').click();
  await settled();
  buttonNamed(dialog, 'Kup').click();
  await settled();
  assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/space', body: { kind: 'queue' } }]);
});

test('opened from a queue: its card in sight and marked, till another tab is opened, with „Powrót” to the queue', async () => {
  views.push({ shop: 1 });
  const { screen } = await shop(hero(), { tab: 'rozszerzenia', card: 'places' });
  assert.deepEqual(named(screen, 'shop-item--pointed').map((one) => one.getAttribute('data-space')), ['places']);
  assert.deepEqual(scrolled[0], ['places', 'start']);
  buttonNamed(screen, 'Powrót').click();
  assert.deepEqual(went, [-1]);
  const tabs = named(screen, 'segmented-option');
  tabs.find((tab) => textOf(tab) === 'Obóz')?.click();
  tabs.find((tab) => textOf(tab) === 'Rozszerzenia').click();
  assert.equal(named(screen, 'shop-item--pointed').length, 0);
  // From the top bar the shop is no view below anything.
  views = [null];
  assert.equal(buttonNamed((await shop(hero())).screen, 'Powrót'), undefined);
});
