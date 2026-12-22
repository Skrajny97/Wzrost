// The Sklep Systemu's tab „Limitowane” (screens/shop.js, limited-goods.js;
// the author, 22.12.2026: „osobna zakładka, wyświetlana na samej górze”):
// first, over the others and open at first, with everything the server says
// is sold only until some day, the soonest to leave first, and until when on
// each card, there and in its own tab, on an owned one too. No tab when
// nothing is limited. And the dot on the shop's stall and on the tab while a
// good is new to the player. On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { limitedGoods, loweredGoods } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const cosmetics = data('cosmetics');
const winter = data('winter');
// The hour of a day of December 2026 on the Polish clock.
const december = (day, hour = 12) => Date.UTC(2026, 11, day, hour - 1);

// The Fridays the server picked (friday-sale.js): the one of the Święta, and
// one with nothing limited beside it.
const fridayOf = (day, goods) => ({ id: day, percent: 20, from: day, until: day, goods });
const FRIDAYS = [fridayOf('2026-12-25', ['frame-dragon', 'trail-frost', 'fox', 'perun', 'eclipse', 'camp-style-future']), fridayOf('2027-01-29', ['bg-throne', 'stag', 'eclipse'])];

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, outfit: null, form: null, campStyle: null, nameFromFrame: false };
const hero = (at, worn = {}, rest = {}) => ({
  id: 1,
  name: 'Ala',
  classId: 'warrior',
  appearance: 'female',
  skin: 'tan',
  systemPoints: 2500,
  mount: { id: 'pony' },
  bagCapacity: 60,
  camp: { queueSize: 3 },
  space: { bag: false, chest: false, queue: false, chestSlots: 100 },
  features: [],
  formLooks: [],
  limitedGoods: limitedGoods(at, content),
  loweredGoods: loweredGoods(at, content, FRIDAYS),
  cosmetics: { ...NOTHING, ...worn },
  ...rest,
});

let mountShop;
let limited;
let dialog;
let address;
const hadSvg = 'SVGElement' in globalThis;
const hadHistory = 'history' in globalThis;
before(async () => {
  await page.ready;
  if (!hadSvg) globalThis.SVGElement = class SVGElement {};
  if (!hadHistory) globalThis.history = { state: null, replaceState: (_, __, to) => (address = to) };
  page.state.content = {
    ...page.state.content,
    cosmetics: { items: cosmetics.items, space: cosmetics.space, texts: cosmetics.texts },
    winter: { texts: winter.texts },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] },
    evolutionArt: { forms: {}, skills: {} },
    animations: { walk: { path: 'art/scenes/path.png' } },
  };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  ({ mountShop } = await import('../src/client/screens/shop.js'));
  limited = await import('../src/client/limited-goods.js');
});
after(() => {
  if (!hadSvg) delete globalThis.SVGElement;
  if (!hadHistory) delete globalThis.history;
});
beforeEach(() => {
  page.sent.length = 0;
  address = null;
  dialog.open = false;
  dialog.replaceChildren();
});

// The shop at the server's time `at`, on the tab of the address or, without
// one, as it opens.
async function shop(at, character, tab) {
  page.state.offset = at - Date.now();
  page.state.character = character;
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  mountShop(screen, { params: { tab } });
  await settled();
  page.state.offset = at - Date.now();
  page.sent.length = 0;
  return screen;
}
const named = (root, className) => root.find((node) => node.classList.contains(className));
const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const tabsOf = (screen) => named(screen, 'shop-sections')[0].find((node) => node.tagName === 'BUTTON');
const lit = (screen) => tabsOf(screen).filter((tab) => tab.getAttribute('aria-pressed') === 'true').map(textOf);
const cards = (screen) =>
  named(screen, 'shop-item').map((card) => [
    textOf(named(card, 'shop-item-name')[0]),
    named(card, 'shop-until').map(textOf)[0] ?? null,
    card.find((node) => node.tagName === 'BUTTON')[0].textContent,
  ]);

test('„Limitowane” stands first and opens first, the soonest to leave first, only this class’s outfit', async () => {
  const at = december(22);
  const screen = await shop(at, hero(at));
  assert.deepEqual(tabsOf(screen).map(textOf), ['Limitowane', 'Ramki', 'Tła', 'Aury', 'Ślady', 'Wierzchowiec', 'Chowańce', 'Skórki', 'Obóz', 'Rozszerzenia']);
  assert.deepEqual(lit(screen), ['Limitowane']);
  assert.deepEqual(cards(screen), [
    ['Szron', 'Do 24 grudnia, zostały 2 dni', 'Kup (300 PS)'],
    ['Szczodre Gody', 'Do 24 grudnia, zostały 2 dni', 'Kup (150 PS)'],
    ['Śnieżyca', 'Do 24 grudnia, zostały 2 dni', 'Kup (500 PS)'],
    ['Renifer', 'Do 31 grudnia', 'Kup (1000 PS)'],
    ['Zbroja Szczodrych Godów', 'Do 31 grudnia', 'Kup (800 PS)'],
  ]);
  // The address: the first tab's without a name, the others' with theirs.
  tabsOf(screen)[1].click();
  assert.equal(address, '#/sklep/ramki');
  assert.deepEqual(lit(screen), ['Ramki']);
  tabsOf(screen)[0].click();
  assert.equal(address, '#/sklep');
});

test('the same label on the item in its own tab, and none on what is always sold', async () => {
  const at = december(22);
  const frames = cards(await shop(at, hero(at), 'ramki'));
  assert.deepEqual(frames.find(([name]) => name === 'Szron'), ['Szron', 'Do 24 grudnia, zostały 2 dni', 'Kup (300 PS)']);
  assert.deepEqual(frames.filter(([, label]) => label).length, 1);
  assert.deepEqual(cards(await shop(at, hero(at), 'wierzchowiec')).find(([name]) => name === 'Renifer'), ['Renifer', 'Do 31 grudnia', 'Kup (1000 PS)']);
});

test('the label always has the date, and counts the last three days down', async () => {
  const label = async (at) => cards(await shop(at, hero(at), 'wierzchowiec')).find(([name]) => name === 'Renifer')?.[1];
  assert.equal(await label(december(27, 23)), 'Do 31 grudnia');
  assert.equal(await label(december(28, 0)), 'Do 31 grudnia, zostały 3 dni');
  assert.equal(await label(december(29)), 'Do 31 grudnia, zostały 2 dni');
  assert.equal(await label(december(30, 23)), 'Do 31 grudnia, został 1 dzień');
  assert.equal(await label(december(31, 0)), 'Do 31 grudnia, ostatni dzień');
  assert.equal(await label(december(31, 23)), 'Do 31 grudnia, ostatni dzień');
  assert.equal(await label(december(32, 0)), undefined);
});

test('an owned one: as in the other tabs, to wear or take off, with no price, and until when it is sold', async () => {
  const at = december(22);
  const screen = await shop(at, hero(at, { owned: ['frame-szron', 'winter-warrior'], frame: 'frame-szron' }), 'limitowane');
  assert.deepEqual(cards(screen)[0], ['Szron W użyciu', 'W sprzedaży do 24 grudnia', 'Zdejmij']);
  assert.deepEqual(cards(screen)[4], ['Zbroja Szczodrych Godów', 'W sprzedaży do 31 grudnia', 'Załóż']);
  assert.equal(named(named(screen, 'shop-item')[0], 'shop-price').length, 0);
});

test('bought from the tab for the sale’s price, after the game’s question', async () => {
  const at = december(22);
  const screen = await shop(at, hero(at));
  named(screen, 'shop-item')[0].find((node) => node.tagName === 'BUTTON')[0].click();
  await settled();
  assert.equal(textOf(named(dialog, 'sheet-text')[0]), 'Szron za 300 Punktów Systemu. Przedmiot zostanie przy tej postaci na stałe.');
  dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Kup')[0].click();
  await settled();
  assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/buy', body: { id: 'frame-szron', price: 300 } }]);
});

// The author, 22.12.2026: „poza kategorią Limitowane zrobić jeszcze
// kategorię "Przecenione"”.
test('„Przecenione” beside „Limitowane” while something is cheaper: the full price crossed out, by how much, and the lowest of the thirty days before', async () => {
  const eve = december(24);
  const screen = await shop(eve, hero(eve, { owned: ['bg-szczodre'] }));
  assert.deepEqual(tabsOf(screen).slice(0, 3).map(textOf), ['Limitowane', 'Przecenione', 'Ramki']);
  assert.deepEqual(lit(screen), ['Limitowane']);
  tabsOf(screen)[1].click();
  assert.equal(address, '#/sklep/przecenione');
  assert.deepEqual(lit(screen), ['Przecenione']);
  // The greatest discount first, without what the character has.
  assert.deepEqual(cards(screen), [
    ['Szron', 'Do 24 grudnia, ostatni dzień', 'Kup (150 PS)'],
    ['Śnieżyca', 'Do 24 grudnia, ostatni dzień', 'Kup (250 PS)'],
    ['Renifer', 'Do 31 grudnia', 'Kup (800 PS)'],
    ['Zbroja Szczodrych Godów', 'Do 31 grudnia', 'Kup (640 PS)'],
  ]);
  const card = named(screen, 'shop-item')[0];
  assert.match(textOf(named(card, 'shop-price')[0]), /Cena przed obniżką: ?300 ?150 PS ?−50%/);
  assert.equal(textOf(named(card, 'price-lowest')[0]), 'Najniższa cena z 30 dni przed obniżką: 300 PS');
  // The same price in the item's own tab, and none of it before the day.
  assert.deepEqual(cards(await shop(eve, hero(eve), 'ramki')).find(([name]) => name === 'Szron')?.[2], 'Kup (150 PS)');
  const day = december(23);
  const before = await shop(day, hero(day), 'przecenione');
  assert.equal(tabsOf(before).some((tab) => textOf(tab) === 'Przecenione'), false);
  assert.deepEqual(lit(before), ['Limitowane']);
  assert.equal(named(before, 'price-was').length + named(before, 'price-lowest').length, 0);
  // All of it bought: no tab.
  const all = ['frame-szron', 'bg-szczodre', 'aura-sniezyca', 'reindeer', 'winter-warrior'];
  assert.equal(tabsOf(await shop(eve, hero(eve, { owned: all }))).some((tab) => textOf(tab) === 'Przecenione'), false);
});

// The author, 22.12.2026: „w piątki robić rabaty ogólne na rzeczy w sklepie
// systemu, które najrzadziej schodzą”.
test('a Friday: its goods in „Przecenione” with „Tylko dziś”, before those cheaper for longer, and at the same price in their own tab', async () => {
  const at = december(25);
  const screen = await shop(at, hero(at, { owned: ['fox'] }), 'przecenione');
  assert.deepEqual(lit(screen), ['Przecenione']);
  // Only this class's outfit, and not what the character has.
  assert.deepEqual(cards(screen), [
    ['Smocza ramka', 'Tylko dziś', 'Kup (400 PS)'],
    ['Szronowe ślady', 'Tylko dziś', 'Kup (240 PS)'],
    ['Pancerz Peruna', 'Tylko dziś', 'Kup (640 PS)'],
    ['Renifer', 'Do 31 grudnia', 'Kup (800 PS)'],
    ['Zbroja Szczodrych Godów', 'Do 31 grudnia', 'Kup (640 PS)'],
  ]);
  const card = named(screen, 'shop-item')[0];
  assert.match(textOf(named(card, 'shop-price')[0]), /Cena przed obniżką: ?500 ?400 PS ?−20%/);
  assert.equal(textOf(named(card, 'price-lowest')[0]), 'Najniższa cena z 30 dni przed obniżką: 500 PS');
  // The camp's look among them, with its own card.
  const [camp] = named(screen, 'camp-style');
  assert.equal(textOf(named(camp, 'shop-until')[0]), 'Tylko dziś');
  assert.match(textOf(named(camp, 'shop-price')[0]), /2000 ?1600 PS ?−20%/);
  assert.match(textOf(camp), /Najniższa cena z 30 dni przed obniżką: 2000 PS/);
  // Their own tabs; an owned one is quiet there.
  assert.deepEqual(cards(await shop(at, hero(at), 'slady')).filter(([, label]) => label), [['Szronowe ślady', 'Tylko dziś', 'Kup (240 PS)']]);
  // Not among what goes with some day.
  assert.deepEqual(cards(await shop(at, hero(at), 'limitowane')).map(([name]) => name), ['Renifer', 'Zbroja Szczodrych Godów']);
  // The day before and the day after: the full price.
  for (const day of [24, 26]) assert.deepEqual(cards(await shop(december(day), hero(december(day)), 'slady')).find(([name]) => name === 'Szronowe ślady'), ['Szronowe ślady', null, 'Kup (300 PS)']);
  // Past midnight on a page the server has not told yet.
  assert.deepEqual(cards(await shop(december(26, 0), hero(at), 'slady')).find(([name]) => name === 'Szronowe ślady'), ['Szronowe ślady', null, 'Kup (300 PS)']);
});

test('a Friday with nothing limited: „Przecenione” first and open, with a dot on it and on the stall until it is seen', async () => {
  const at = Date.UTC(2027, 0, 29, 11);
  const other = await shop(at, hero(at), 'rozszerzenia');
  assert.deepEqual(tabsOf(other).slice(0, 2).map(textOf), ['Przecenione', 'Ramki']);
  assert.equal(limited.limitedNews(), false);
  assert.equal(limited.loweredNews(), true);
  assert.ok(tabsOf(other)[0].classList.contains('shop-limited--ready'));
  assert.equal(tabsOf(other)[0].getAttribute('aria-label'), 'Przecenione, nowe obniżki');
  const screen = await shop(at, hero(at));
  assert.deepEqual(lit(screen), ['Przecenione']);
  assert.deepEqual(cards(screen).map(([name, label]) => [name, label]), [['Sala tronowa', 'Tylko dziś'], ['Jeleń', 'Tylko dziś']]);
  assert.equal(limited.loweredNews(), false);
  assert.equal(tabsOf(screen)[0].classList.contains('shop-limited--ready'), false);
  // Another character's outfit is new to it; what one has is not.
  page.state.character = { ...hero(at), classId: 'mage' };
  assert.equal(limited.loweredNews(), true);
  page.state.character = { ...hero(at, { owned: ['eclipse'] }), classId: 'mage' };
  assert.equal(limited.loweredNews(), false);
});

test('bought at the price on the button; where the discount is over since, the page takes the prices anew', async () => {
  const at = Date.UTC(2027, 0, 29, 11);
  const screen = await shop(at, hero(at));
  const kept = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (path, options = {}) => {
    asked.push([options.method ?? 'GET', String(path), options.body ? JSON.parse(options.body) : null]);
    return String(path) === '/api/cosmetics/buy'
      ? new Response(JSON.stringify({ error: { code: 'dearer', message: 'Obniżka już się skończyła. Teraz ten przedmiot kosztuje 300 PS.' } }), { status: 409 })
      : new Response('{}', { status: 200 });
  };
  try {
    named(screen, 'shop-item')[0].find((node) => node.tagName === 'BUTTON')[0].click();
    await settled();
    dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Kup')[0].click();
    await settled();
    assert.deepEqual(asked, [['POST', '/api/cosmetics/buy', { id: 'bg-throne', price: 240 }], ['GET', '/api/character', null]]);
  } finally {
    globalThis.fetch = kept;
  }
});

test('nothing limited: no tab, the shop opens on Ramki, and what is over is gone, but for its owner', async () => {
  const january = Date.UTC(2027, 0, 5, 12);
  const screen = await shop(january, hero(january, { owned: ['frame-szron'] }), 'limitowane');
  assert.equal(named(screen, 'shop-limited').length, 0);
  assert.deepEqual(lit(screen), ['Ramki']);
  assert.deepEqual(cards(screen).find(([name]) => name === 'Szron'), ['Szron', null, 'Załóż']);
  assert.equal(cards(await shop(january, hero(january), 'wierzchowiec')).some(([name]) => name === 'Renifer'), false);
  // Past midnight on a page the server has not told yet: over all the same.
  const late = await shop(january, hero(december(31)));
  assert.equal(named(late, 'shop-limited').length, 0);
});

test('the look of the whole camp on sale for some days: its own card in the tab, with the label', async () => {
  const at = december(22);
  const heart = { id: 'camp-heart', kind: 'campStyle', name: 'Obóz serc', description: 'Na próbę.', price: 2000, look: 'future', sale: { until: '2026-12-26' } };
  const before = page.state.content.cosmetics;
  page.state.content.cosmetics = { ...before, items: [...before.items, heart] };
  try {
    const character = hero(at);
    character.limitedGoods = limitedGoods(at, { ...content, cosmetics: [...content.cosmetics, heart] });
    const [card] = named(await shop(at, character), 'camp-style');
    assert.equal(textOf(named(card, 'shop-until')[0]), 'Do 26 grudnia');
    assert.equal(named(await shop(at, character, 'oboz'), 'camp-style').length, 3);
    // Not on sale: only the camp's own and the one always sold.
    assert.equal(named(await shop(at, hero(at), 'oboz'), 'camp-style').length, 2);
  } finally {
    page.state.content.cosmetics = before;
  }
});

test('the dot: while a good is new to the player, till the tab shows it; an owned one is never new', async () => {
  // Next year's goods: new again, whatever the tests above showed.
  const at = Date.UTC(2027, 11, 5, 12);
  const other = await shop(at, hero(at), 'rozszerzenia');
  assert.equal(limited.limitedNews(), true);
  const tab = tabsOf(other)[0];
  assert.ok(tab.classList.contains('shop-limited--ready'));
  assert.equal(tab.getAttribute('aria-label'), 'Limitowane, nowe przedmioty');
  tab.click();
  assert.equal(limited.limitedNews(), false);
  assert.equal(tabsOf(other)[0].classList.contains('shop-limited--ready'), false);
  // The set's sale opens on the 12th: new goods, a dot again, unless owned.
  const set = Date.UTC(2027, 11, 12, 12);
  page.state.offset = set - Date.now();
  page.state.character = hero(set);
  assert.equal(limited.limitedNews(), true);
  page.state.character = hero(set, { owned: ['frame-szron', 'bg-szczodre', 'aura-sniezyca'] });
  assert.equal(limited.limitedNews(), false);
  // Another character of the player's, of another class: its outfit is new to it.
  page.state.character = { ...hero(at), classId: 'mage' };
  assert.equal(limited.limitedNews(), true);
  page.state.character = null;
  assert.equal(limited.limitedNews(), false);
});
