// The Sklep Systemu's part „Limitowane” (screens/shop.js, limited-goods.js;
// the author, 22.12.2026: „osobna zakładka, wyświetlana na samej górze”):
// first, a picture over the others and open at first, with everything the server says
// is sold only until some day, the soonest to leave first, and until when on
// each tile and its card, there and in its own part, on an owned one too. No such part when
// nothing is limited. And the dot on the shop's stall and on the picture while a
// good is new to the player. On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { limitedGoods, loweredGoods } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { buttonNamed, buttonsOf, cardOf, named, openParts, partName, partNamed, partsOf, shopWindow, textOf, tileNamed, tilesOf, tileWords } from './helpers/shop-page.js';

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
  dialog = shopWindow(page);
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

// The shop at the server's time `at`, on the part of the address or, without
// one, as it opens.
async function shop(at, character, tab) {
  page.state.offset = at - Date.now();
  page.state.character = character;
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen, dialog);
  mountShop(screen, { params: { tab } });
  await settled();
  page.state.offset = at - Date.now();
  page.sent.length = 0;
  return screen;
}
const partNames = (screen) => partsOf(screen).map(partName);
// Each good as its card in the window has it: its name, until when it is sold and its button;
// its tile says the same of when.
const cards = (screen) =>
  tilesOf(screen).flatMap((tile) => {
    const card = cardOf(dialog, tile);
    if (!card.classList.contains('shop-item')) return [];
    const label = named(card, 'shop-until').map(textOf)[0] ?? null;
    assert.equal(tileWords(tile)[1], label);
    return [[textOf(named(card, 'shop-item-name')[0]), label, buttonsOf(card)[0].textContent]];
  });

test('„Limitowane” stands first and opens first, the soonest to leave first, only this class’s outfit', async () => {
  const at = december(22);
  const screen = await shop(at, hero(at));
  assert.deepEqual(partNames(screen), ['Limitowane', 'Ramki', 'Tła', 'Aury', 'Ślady', 'Wierzchowiec', 'Chowańce', 'Skórki', 'Obóz', 'Rozszerzenia']);
  assert.deepEqual(openParts(screen), ['Limitowane']);
  assert.equal(textOf(named(partNamed(screen, 'Limitowane'), 'part-row-count')[0]), '5');
  assert.deepEqual(tilesOf(screen).map(tileWords).slice(2, 4), [
    ['Śnieżyca', 'Do 24 grudnia, zostały 2 dni', '500 PS'],
    ['Renifer', 'Do 31 grudnia', '1000 PS'],
  ]);
  assert.deepEqual(cards(screen), [
    ['Szron', 'Do 24 grudnia, zostały 2 dni', 'Kup (300 PS)'],
    ['Szczodre Gody', 'Do 24 grudnia, zostały 2 dni', 'Kup (150 PS)'],
    ['Śnieżyca', 'Do 24 grudnia, zostały 2 dni', 'Kup (500 PS)'],
    ['Renifer', 'Do 31 grudnia', 'Kup (1000 PS)'],
    ['Zbroja Szczodrych Godów', 'Do 31 grudnia', 'Kup (800 PS)'],
  ]);
  // The address: the first part's without a name, the others' with theirs.
  partNamed(screen, 'Ramki').click();
  assert.equal(address, '#/sklep/ramki');
  assert.deepEqual(openParts(screen), ['Ramki']);
  partNamed(screen, 'Limitowane').click();
  assert.equal(address, '#/sklep');
});

test('a skin made for a line of evolution is shown to that line alone, and to who has it', () => {
  const cut = cosmetics.items.find((item) => item.id === 'last-cut');
  const seen = (formLooks, owned = [], classId = 'warrior') => limited.inShop(cut, { classId, formLooks: formLooks.map((id) => ({ id })), cosmetics: { owned } });
  assert.deepEqual([['warrior', 'barbarian'], ['warrior', 'barbarian', 'berserker', 'horde-slayer']].map((looks) => seen(looks)), [true, true]);
  assert.deepEqual([[], ['warrior', 'gladiator'], ['warrior', 'guardian', 'bastion']].map((looks) => seen(looks)), [false, false, false]);
  assert.equal(seen(['warrior', 'guardian'], ['last-cut']), true);
  assert.equal(seen([], [], 'mage'), false);
  // One of a whole class is for each of its lines, as before.
  const spirit = cosmetics.items.find((item) => item.id === 'mountain-spirit');
  assert.equal(limited.inShop(spirit, { classId: 'warrior', formLooks: [], cosmetics: { owned: [] } }), true);
});

test('the same label on the item in its own part, and none on what is always sold', async () => {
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

test('an owned one: as in the other parts, to wear or take off, with no price, and until when it is sold', async () => {
  const at = december(22);
  const screen = await shop(at, hero(at, { owned: ['frame-szron', 'winter-warrior'], frame: 'frame-szron' }), 'limitowane');
  assert.deepEqual(cards(screen)[0], ['Szron W użyciu', 'W sprzedaży do 24 grudnia', 'Zdejmij']);
  assert.deepEqual(cards(screen)[4], ['Zbroja Szczodrych Godów', 'W sprzedaży do 31 grudnia', 'Załóż']);
  assert.deepEqual([tilesOf(screen)[0], tilesOf(screen)[4]].map((tile) => tileWords(tile)[2]), ['W użyciu', 'Masz']);
  assert.equal(named(tilesOf(screen)[0], 'shop-price').length + named(cardOf(dialog, tilesOf(screen)[0]), 'shop-price').length, 0);
});

test('bought for the sale’s price, after the game’s question', async () => {
  const at = december(22);
  const screen = await shop(at, hero(at));
  buttonsOf(cardOf(dialog, tilesOf(screen)[0]))[0].click();
  await settled();
  assert.equal(textOf(named(dialog, 'sheet-text')[0]), 'Szron za 300 Punktów Systemu. Przedmiot zostanie przy tej postaci na stałe.');
  // The server's answer has it among the character's.
  page.state.character = hero(at, { owned: ['frame-szron'] });
  buttonNamed(dialog, 'Kup').click();
  await settled();
  assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/buy', body: { id: 'frame-szron', price: 300 } }]);
  // The question stood in the window: the card is there again, to wear what was bought.
  assert.equal(dialog.open, true);
  assert.equal(textOf(named(dialog, 'shop-item-name')[0]), 'Szron');
  buttonNamed(dialog, 'Załóż').click();
  await settled();
  assert.deepEqual(page.sent.at(-1).body, { kind: 'frame', id: 'frame-szron' });
});

// The author, 22.12.2026: „poza kategorią Limitowane zrobić jeszcze
// kategorię "Przecenione"”.
test('„Przecenione” beside „Limitowane” while something is cheaper: the full price crossed out, by how much, and the lowest of the thirty days before', async () => {
  const eve = december(24);
  const screen = await shop(eve, hero(eve, { owned: ['bg-szczodre'] }));
  assert.deepEqual(partNames(screen).slice(0, 3), ['Limitowane', 'Przecenione', 'Ramki']);
  assert.deepEqual(openParts(screen), ['Limitowane']);
  partNamed(screen, 'Przecenione').click();
  assert.equal(address, '#/sklep/przecenione');
  assert.deepEqual(openParts(screen), ['Przecenione']);
  // The greatest discount first, without what the character has.
  assert.deepEqual(cards(screen), [
    ['Szron', 'Do 24 grudnia, ostatni dzień', 'Kup (150 PS)'],
    ['Śnieżyca', 'Do 24 grudnia, ostatni dzień', 'Kup (250 PS)'],
    ['Renifer', 'Do 31 grudnia', 'Kup (800 PS)'],
    ['Zbroja Szczodrych Godów', 'Do 31 grudnia', 'Kup (640 PS)'],
  ]);
  const card = cardOf(dialog, tilesOf(screen)[0]);
  assert.match(textOf(named(card, 'shop-price')[0]), /Cena przed obniżką: ?300 ?150 PS ?−50%/);
  assert.equal(textOf(named(card, 'price-lowest')[0]), 'Najniższa cena z 30 dni przed obniżką: 300 PS');
  // The tile, which has the lowered price, has the lowest one too, as the law wants.
  assert.match(tileWords(tilesOf(screen)[0])[2], /^Cena przed obniżką: ?300 ?150 PS ?Najniższa cena z 30 dni przed obniżką: 300 PS$/);
  // The same price in the item's own part, and none of it before the day.
  assert.deepEqual(cards(await shop(eve, hero(eve), 'ramki')).find(([name]) => name === 'Szron')?.[2], 'Kup (150 PS)');
  const day = december(23);
  const before = await shop(day, hero(day), 'przecenione');
  assert.equal(partNamed(before, 'Przecenione'), undefined);
  assert.deepEqual(openParts(before), ['Limitowane']);
  assert.equal(named(before, 'price-was').length + named(before, 'price-lowest').length, 0);
  // All of it bought: no such part.
  const all = ['frame-szron', 'bg-szczodre', 'aura-sniezyca', 'reindeer', 'winter-warrior'];
  assert.equal(partNamed(await shop(eve, hero(eve, { owned: all })), 'Przecenione'), undefined);
});

// The author, 22.12.2026: „w piątki robić rabaty ogólne na rzeczy w sklepie
// systemu, które najrzadziej schodzą”.
test('a Friday: its goods in „Przecenione” with „Tylko dziś”, before those cheaper for longer, and at the same price in their own part', async () => {
  const at = december(25);
  const screen = await shop(at, hero(at, { owned: ['fox'] }), 'przecenione');
  assert.deepEqual(openParts(screen), ['Przecenione']);
  // Only this class's outfit, and not what the character has.
  assert.deepEqual(cards(screen), [
    ['Smocza ramka', 'Tylko dziś', 'Kup (400 PS)'],
    ['Szronowe ślady', 'Tylko dziś', 'Kup (240 PS)'],
    ['Pancerz Peruna', 'Tylko dziś', 'Kup (640 PS)'],
    ['Renifer', 'Do 31 grudnia', 'Kup (800 PS)'],
    ['Zbroja Szczodrych Godów', 'Do 31 grudnia', 'Kup (640 PS)'],
  ]);
  const card = cardOf(dialog, tilesOf(screen)[0]);
  assert.match(textOf(named(card, 'shop-price')[0]), /Cena przed obniżką: ?500 ?400 PS ?−20%/);
  assert.equal(textOf(named(card, 'price-lowest')[0]), 'Najniższa cena z 30 dni przed obniżką: 500 PS');
  // The camp's look among them, with its own card.
  const camp = cardOf(dialog, tileNamed(screen, 'Obóz przyszłości'));
  assert.equal(textOf(named(camp, 'shop-until')[0]), 'Tylko dziś');
  assert.match(textOf(named(camp, 'shop-price')[0]), /2000 ?1600 PS ?−20%/);
  assert.match(textOf(camp), /Najniższa cena z 30 dni przed obniżką: 2000 PS/);
  // Their own parts; an owned one is quiet there.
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
  assert.deepEqual(partNames(other).slice(0, 2), ['Przecenione', 'Ramki']);
  assert.equal(limited.limitedNews(), false);
  assert.equal(limited.loweredNews(), true);
  assert.equal(named(partsOf(other)[0], 'community-dot').length, 1);
  assert.equal(partsOf(other)[0].getAttribute('aria-label'), 'Przecenione: 2, nowe obniżki');
  const screen = await shop(at, hero(at));
  assert.deepEqual(openParts(screen), ['Przecenione']);
  assert.deepEqual(cards(screen).map(([name, label]) => [name, label]), [['Sala tronowa', 'Tylko dziś'], ['Jeleń', 'Tylko dziś']]);
  assert.equal(limited.loweredNews(), false);
  assert.equal(named(partsOf(screen)[0], 'community-dot').length, 0);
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
    buttonsOf(cardOf(dialog, tilesOf(screen)[0]))[0].click();
    await settled();
    buttonNamed(dialog, 'Kup').click();
    await settled();
    assert.deepEqual(asked, [['POST', '/api/cosmetics/buy', { id: 'bg-throne', price: 240 }], ['GET', '/api/character', null]]);
  } finally {
    globalThis.fetch = kept;
  }
});

test('nothing limited: no such part, the shop opens on Ramki, and what is over is gone, but for its owner', async () => {
  const january = Date.UTC(2027, 0, 5, 12);
  const screen = await shop(january, hero(january, { owned: ['frame-szron'] }), 'limitowane');
  assert.equal(partNamed(screen, 'Limitowane'), undefined);
  assert.deepEqual(openParts(screen), ['Ramki']);
  assert.deepEqual(cards(screen).find(([name]) => name === 'Szron'), ['Szron', null, 'Załóż']);
  assert.equal(cards(await shop(january, hero(january), 'wierzchowiec')).some(([name]) => name === 'Renifer'), false);
  // Past midnight on a page the server has not told yet: over all the same.
  const late = await shop(january, hero(december(31)));
  assert.equal(partNamed(late, 'Limitowane'), undefined);
});

test('the look of the whole camp on sale for some days: its own card, with the label', async () => {
  const at = december(22);
  const heart = { id: 'camp-heart', kind: 'campStyle', name: 'Obóz serc', description: 'Na próbę.', price: 2000, look: 'future', sale: { until: '2026-12-26' } };
  const before = page.state.content.cosmetics;
  page.state.content.cosmetics = { ...before, items: [...before.items, heart] };
  try {
    const character = hero(at);
    character.limitedGoods = limitedGoods(at, { ...content, cosmetics: [...content.cosmetics, heart] });
    const card = cardOf(dialog, tileNamed(await shop(at, character), 'Obóz serc'));
    assert.ok(card.classList.contains('camp-style'));
    assert.equal(textOf(named(card, 'shop-until')[0]), 'Do 26 grudnia');
    assert.equal(tilesOf(await shop(at, character, 'oboz')).length, 4);
    // Not on sale: only the camp's own and the two always sold.
    assert.equal(tilesOf(await shop(at, hero(at), 'oboz')).length, 3);
  } finally {
    page.state.content.cosmetics = before;
  }
});

test('the dot: while a good is new to the player, till the shop shows it; an owned one is never new', async () => {
  // Next year's goods: new again, whatever the tests above showed.
  const at = Date.UTC(2027, 11, 5, 12);
  const other = await shop(at, hero(at), 'rozszerzenia');
  assert.equal(limited.limitedNews(), true);
  const part = partNamed(other, 'Limitowane');
  assert.equal(named(part, 'community-dot').length, 1);
  assert.match(part.getAttribute('aria-label'), /^Limitowane: \d+, nowe przedmioty$/);
  part.click();
  assert.equal(limited.limitedNews(), false);
  assert.equal(named(partNamed(other, 'Limitowane'), 'community-dot').length, 0);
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
