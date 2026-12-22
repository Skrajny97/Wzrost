// The Targowisko's offers without bidding on the page (the author,
// 22.12.2026; DECISIONS.md, "Targowisko: „Tylko Kup teraz” i sprzedaż na
// sztuki"), the whole panel (mountMarket) on just enough of a page
// (helpers/narrator-page.js): what an auction's card, one with "Kup teraz"
// alone and one sold by the piece say and which buttons they have; "Kup
// sztuki" up to what is left and what the gold allows; what goes to the
// server; and what a buyer sees when someone else was faster. Over a list of
// items also their levels (22.12.2026; „Targowisko: poziom przedmiotów”):
// "Na mój poziom", from and to, the orders by level, and that the choice
// stays for the next visit. The rules and
// the server: market-pieces.test.js; the sheet of "Wystaw":
// market-bag-page.test.js.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let dialog;
let holder;
let panel;
let mountMarket;
let sent;
let offers;
let refusal;
let asKind;

const herbs = (count) => ({ kind: 'herb', key: 'yarrow', name: 'Krwawnik', count });
const OFFER = { seller: 'Zielarka', bid: null, bids: 0, own: false, leading: false, myBid: null, fixed: false };
const market = () => ({
  offers,
  mine: [],
  parcels: [],
  view: { show: 'all', kind: asKind, classId: null, who: null, way: null, level: null, from: null, to: null, tier: null, rarity: null, category: 'all', sort: 'ends', limit: 30 },
  counts: { shows: { all: 3, 'for-me': 0, bidding: 0 }, people: { me: 0 }, kinds: { item: 0, herb: 3 }, ways: { auction: 1, fixed: 2 }, near: 14 },
  near: { from: 24, to: 60 },
  found: offers.length,
  team: [],
  fee: 0.01,
  hours: 24,
  usualHours: 24,
  minHours: 1,
  maxPrice: 100000000,
  limit: 5,
  open: 0,
  trade: { today: 0, daily: 100 },
  merchant: { endsAt: Date.now() + 3600000, goods: [] },
  wanderer: { goods: [], endsAt: Date.now() + 7200000 },
  sellable: [],
});

before(async () => {
  await page.ready;
  const { state } = page;
  state.content = { ...state.content, rarities: [], slots: [], classes: [], herbs: [{ id: 'yarrow', name: 'Krwawnik', description: '' }] };
  state.character = { id: 7, name: 'Kupiec', classId: 'warrior', level: 30, classLevel: 30, gold: 1000, bag: [], equipment: {}, stats: [] };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  // What the page keeps on the device, kept here too.
  const kept = {};
  const { getItem } = globalThis.localStorage;
  globalThis.localStorage = { getItem: (key) => kept[key] ?? getItem(key), setItem: (key, value) => (kept[key] = value), removeItem: (key) => delete kept[key] };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ path: String(path).split('?')[0], query: String(path).split('?')[1] ?? '', body });
    if (body && refusal) return new Response(JSON.stringify({ error: refusal }), { status: 409 });
    const answer = String(path) === '/api/market/averages' ? { days: 30, prices: {} } : { market: market(), ...(body && { bought: { price: 1, count: body.count, left: 0 } }) };
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ mountMarket } = await import('../src/client/screens/market.js'));
});

beforeEach(async () => {
  sent = [];
  refusal = null;
  asKind = 'herb';
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  const endsAt = Date.now() + 3600000;
  offers = [
    { ...OFFER, id: 1, goods: herbs(50), startPrice: 600, buyNow: 900, minBid: 600, endsAt },
    { ...OFFER, id: 2, goods: herbs(40), startPrice: 800, buyNow: 800, minBid: 800, fixed: true, endsAt },
    { ...OFFER, id: 3, goods: herbs(460), startPrice: 4600, buyNow: 4600, minBid: 4600, fixed: true, pieces: { price: 12, listed: 500 }, endsAt },
  ];
  holder = globalThis.document.createElement('div');
  panel = mountMarket(holder);
  await settled();
});

// Its clock stops with it.
afterEach(() => panel.unmount());

const plain = (text) => text.replace(/\s/g, ' ');
const cards = () => holder.find((node) => node.classList.contains('market-offer'));
const buttons = (node) => node.find((one) => one.tagName === 'BUTTON').map((one) => plain(one.textContent));
const button = (node, name) => node.find((one) => one.tagName === 'BUTTON' && plain(one.textContent) === name)[0];
const said = (node, name) => node.find((one) => one.classList.contains(name)).map((one) => plain(one.textContent));
const bought = () => sent.filter((one) => one.path === '/api/market/buy').map((one) => ({ offerId: one.body.offerId, count: one.body.count }));
const pieces = () => dialog.find((node) => node.getAttribute('id') === 'market-pieces')[0];

describe('offers without bidding at the Targowisko', () => {
  test('a card says how its offer is sold, and only an auction has a bid', () => {
    const [auction, fixed, split] = cards();
    assert.deepEqual([said(auction, 'market-price'), said(auction, 'market-fixed')], [['Cena wywoławcza: 600 zł'], []]);
    assert.ok(buttons(auction).includes('Licytuj od 600 zł') && buttons(auction).includes('Kup teraz: 900 zł'));
    assert.deepEqual([said(fixed, 'market-price'), said(fixed, 'market-fixed')], [['Cena: 800 zł'], ['Tylko „Kup teraz”, bez licytacji']]);
    assert.deepEqual(buttons(fixed).filter((name) => /^(Licytuj|Kup)/.test(name)), ['Kup teraz: 800 zł']);
    assert.deepEqual([said(split, 'market-price'), said(split, 'market-fixed')], [['Sztuka: 12 zł · całość: 4600 zł'], ['Na sztuki, bez licytacji']]);
    assert.deepEqual(buttons(split).filter((name) => /^(Licytuj|Kup)/.test(name)), ['Kup sztuki', 'Kup całość']);
    assert.ok(said(split, 'market-piece').includes('Zostało 460 z 500 szt.'));
    // 1000 gold: pieces, but not the whole.
    assert.deepEqual(['Kup sztuki', 'Kup całość'].map((name) => button(split, name).getAttribute('disabled') !== null), [false, true]);
  });

  test('„Kup sztuki” takes as many as the gold allows, and sends how many', async () => {
    button(cards()[2], 'Kup sztuki').click();
    assert.ok(button(dialog, 'Kup 1 szt. za 12 zł'));
    button(dialog, 'Na ile Cię stać (83)').click();
    assert.equal(String(pieces().value), '83');
    pieces().value = '84';
    pieces().dispatchEvent(new Event('input'));
    assert.deepEqual([said(dialog, 'market-share'), button(dialog, 'Kup sztuki').disabled], [['Stać Cię na 83 szt.'], true]);
    pieces().value = '40';
    pieces().dispatchEvent(new Event('input'));
    button(dialog, 'Kup 40 szt. za 480 zł').click();
    await settled();
    assert.deepEqual(bought(), [{ offerId: 3, count: 40 }]);
    assert.equal(plain(page.toastBox.textContent), 'Kupione: Krwawnik ×40. Towar czeka w zakładce „Moje”.');
    assert.equal(dialog.open, false);
  });

  test('with gold for all of it, the sheet says when the whole is cheaper than so many pieces', async () => {
    page.state.character.gold = 5000;
    button(cards()[2], 'Kup sztuki').click();
    pieces().value = '400';
    pieces().dispatchEvent(new Event('input'));
    assert.deepEqual(said(dialog, 'market-share'), ['Całość (460 szt.) kosztuje 4600 zł, więc wyjdzie Ci taniej.']);
    button(dialog, 'Wszystkie (460)').click();
    assert.ok(button(dialog, 'Kup 460 szt. za 4600 zł'));
    page.state.character.gold = 1000;
  });

  test('someone faster: the page says so, closes the sheet and asks for the offers anew', async () => {
    refusal = { code: 'fewer_left', message: 'Ktoś był szybszy. Zostało 7 szt.' };
    button(cards()[2], 'Kup sztuki').click();
    button(dialog, '10').click();
    const before = sent.filter((one) => one.path === '/api/market').length;
    button(dialog, 'Kup 10 szt. za 120 zł').click();
    await settled();
    assert.equal(page.toastBox.textContent, 'Ktoś był szybszy. Zostało 7 szt.');
    assert.equal(dialog.open, false);
    assert.equal(sent.filter((one) => one.path === '/api/market').length, before + 1);
  });
});

describe('the items at the Targowisko by their level', () => {
  const lastAsked = () => Object.fromEntries(new URLSearchParams(sent.filter((one) => one.path === '/api/market').at(-1).query));
  const chip = (level) => holder.find((node) => node.getAttribute('data-level') === level)[0];
  const field = (id) => dialog.find((node) => node.getAttribute('id') === id)[0];
  const orders = () => holder.find((node) => node.classList.contains('bag-sort-options'))[0].children.map((node) => node.textContent);

  test('„Na mój poziom” in one tap, from and to in a sheet, and both kept for the next visit', async () => {
    // The Targowisko opens on the items.
    assert.equal(lastAsked().level, undefined);
    assert.equal(plain(chip('mine').textContent), 'Na mój poziom: 24–60 14');
    chip('mine').click();
    await settled();
    assert.deepEqual([lastAsked().level, chip('mine').getAttribute('aria-pressed')], ['mine', 'true']);
    // Another visit finds it as it was left.
    panel.unmount();
    holder = globalThis.document.createElement('div');
    panel = mountMarket(holder);
    await settled();
    assert.equal(lastAsked().level, 'mine');

    chip('range').click();
    field('market-level-from').value = '80';
    field('market-level-to').value = '40';
    button(dialog, 'Pokaż').click();
    await settled();
    assert.deepEqual([lastAsked().level, lastAsked().from, lastAsked().to], [undefined, '40', '80']);
    assert.deepEqual([chip('range').textContent, chip('range').getAttribute('aria-pressed'), chip('mine').getAttribute('aria-pressed')], ['Poziom 40–80', 'true', 'false']);
    chip('range').click();
    button(dialog, 'Każdy poziom').click();
    await settled();
    assert.deepEqual([lastAsked().from, lastAsked().to, chip('range').textContent], [undefined, undefined, 'Poziom od–do']);
  });

  test('the orders by level stand over the items only, and nothing of levels goes with the herbs', async () => {
    assert.deepEqual(orders(), ['Kończące się', 'Najtańsze', 'Najdroższe', 'Najnowsze', 'Poziom ↓', 'Poziom ↑']);
    chip('mine').click();
    button(holder, 'Zioła3').click();
    await settled();
    assert.deepEqual([lastAsked().kind, lastAsked().level], ['herb', undefined]);
    assert.equal(chip('mine'), undefined);
    assert.equal(orders().length, 4);
  });
});
