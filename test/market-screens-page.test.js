// The Targowisko's screens on the page (the author, 22.12.2026, 3173–3175;
// src/client/market-screens.js; DECISIONS.md, "Targowisko od nowa"), the whole of
// it (mountMarket) on just enough of a page (helpers/narrator-page.js), each
// screen from what the server gives it (market-screens.test.js): that
// everything the old Targowisko did is there and goes to the server as it
// should, what the buttons say and promise, and the edges: nothing on sale, no
// place left, a full bag, someone faster. The sheet goods go up from:
// market-bag-page.test.js.

import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { createRng, piecesCost, wholePrice } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let dialog;
let container;
let panel;
let screens;
let sent;
let opened;
let screenOf;
let postOf;
let kept;
const listeners = [];

const HOUR = 3600000;
const herb = (key, name, count) => ({ kind: 'herb', key, name, count });
const ringItem = (id, name, level, extra = {}) => ({ id, name, base: 'ring', slot: 'ring', slotName: 'Pierścień', level, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', properties: [], lines: [], ...extra });
const NUMBERS = { fee: 0.01, hours: 24, usualHours: 24, minHours: 1, maxPrice: 100000000, limit: 5, open: 1 };
const TRADE = { today: 3, daily: 30, perPoint: 100, toNext: 20 };
const RESIDENT = { id: 'merchant', name: 'Gościwit', title: 'kupiec', story: 'Przyjechał z karawaną.', greeting: 'Patrz i wybieraj.', standing: { name: 'Obcy' }, gift: { kind: 'gold' }, present: null };
const offer = (id, goods, fields = {}) => ({ id, seller: 'Zielarka', goods, startPrice: 100, buyNow: 100, minBid: 100, bid: null, bids: 0, own: false, leading: false, myBid: null, fixed: true, endsAt: Date.now() + 5 * HOUR, wearers: ['me'], wearFrom: [], ...fields });
const HOME = { at: 'home', numbers: NUMBERS, trade: TRADE, waiting: { gold: 0, sold: 0, returned: 0, won: 0, bought: 0 }, offers: 7, better: 2, bids: { bids: 0, outbid: 0 }, merchants: { endsAt: Date.now() + HOUR, wanderer: null } };
const ITEMS = (offers, more = {}) => ({ at: 'items', offers, found: offers.length, counts: { all: 3, better: 2, rarities: { rare: 2, epic: 1 }, tiers: { 1: 2, 2: 1 } }, view: { fit: 'near', who: 'me', way: null, tier: null, rarity: null }, near: { from: 24, to: 60 }, page: 30, most: 150, people: [], worn: 40, team: [], tiers: [{ id: '1', name: 'Ranga I', classLevel: 1 }, { id: '2', name: 'Ranga II', classLevel: 25 }], ...more });

before(async () => {
  await page.ready;
  const { state } = page;
  state.content = {
    ...state.content,
    rarities: [{ id: 'rare', name: 'rzadki', color: '#3aa655' }, { id: 'epic', name: 'epicki', color: '#a0f' }],
    slots: [{ id: 'head', name: 'Hełm' }, { id: 'ring', name: 'Pierścień' }, { id: 'core', name: 'Rdzeń', locked: true }],
    classes: [{ id: 'warrior', name: 'Wojownik' }, { id: 'mage', name: 'Mag' }],
    how: { market: content.settlement.market.how },
  };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  // What the page listens to on the document (the tab on show again), kept to
  // be called here.
  globalThis.document.addEventListener = (type, listener) => listeners.push({ type, listener });
  globalThis.document.removeEventListener = (type, listener) => listeners.splice(0, listeners.length, ...listeners.filter((one) => one.type !== type || one.listener !== listener));
  const { getItem } = globalThis.localStorage;
  globalThis.localStorage = { getItem: (key) => kept[key] ?? getItem(key), setItem: (key, value) => (kept[key] = value), removeItem: (key) => delete kept[key] };
  globalThis.fetch = async (path, options = {}) => {
    const url = new URL(String(path), 'http://local');
    const body = options.body ? JSON.parse(options.body) : null;
    const asked = Object.fromEntries(url.searchParams);
    sent.push({ path: url.pathname, asked, body });
    // An action's answer may come late (a promise), as on a slow connection.
    const answer = body ? await postOf(url.pathname, body) : url.pathname === '/api/market/screen' ? { screen: screenOf(asked) } : url.pathname === '/api/market/log' ? { since: '0.2.36', limit: 100, log: LOG } : { power: { now: 100, item: 50, change: 10, worn: 40 }, companions: {} };
    return answer.error ? new Response(JSON.stringify({ error: answer.error }), { status: answer.status ?? 409 }) : new Response(JSON.stringify(answer), { status: 200 });
  };
  screens = await import('../src/client/market-screens.js');
});

beforeEach(() => {
  kept = {};
  sent = [];
  opened = [];
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  page.state.character = { id: 7, name: 'Kupiec', classId: 'warrior', level: 30, classLevel: 30, gold: 1000, bag: [], equipment: { ring: ringItem(1, 'Pierścień Kruka', 28) }, stats: [], simpleMode: true };
  screenOf = (asked) => ({ home: HOME })[asked.at] ?? HOME;
  postOf = (path, body) => ({ screen: screenOf(body.at), bought: { price: body.price, count: body.count, sellers: 1, waits: false }, collected: { count: 1, left: 0, gold: 0 } });
});
afterEach(() => panel?.unmount());

async function mount(tab = null, sub = null, more = {}) {
  container = globalThis.document.createElement('div');
  panel = screens.mountMarket(container, {
    at: { tab, sub },
    place: { id: 'market', name: 'Targowisko' },
    resident: RESIDENT,
    open: (event, hash) => opened.push(hash),
    swap: (hash) => opened.push(`swap ${hash}`),
    back: (hash) => opened.push(`back ${hash}`),
    // Gościwit's card as the residents' everywhere (screens/settlement.js).
    host: () => Object.assign(globalThis.document.createElement('section'), { textContent: 'Karta Gościwita' }),
    onWaiting: () => {},
    ...more,
  });
  await settled();
}

const plain = (text) => text.replace(/\s+/g, ' ').trim();
const all = (node, match) => node.find(match);
const buttons = (node) => all(node, (one) => ['BUTTON', 'A'].includes(one.tagName));
const button = (node, name) => buttons(node).find((one) => (typeof name === 'string' ? plain(one.textContent) === name : name.test(plain(one.textContent))));
const by = (node, attribute, value) => all(node, (one) => one.getAttribute(attribute) === value)[0];
const rowsOf = (node) => all(node, (one) => one.classList.contains('mk-row')).map((one) => plain(one.textContent));
// The same without their last word, the moment in small print ("1 sty, 11:20"
// as well as "27 gru, 11:20").
const untimed = (node) =>
  all(node, (one) => one.classList.contains('mk-row')).map((row) => {
    const moment = plain(all(row, (one) => one.classList.contains('mk-note')).at(-1).textContent);
    assert.match(moment, /^\d{1,2} \p{L}+, \d\d:\d\d$/u);
    return plain(row.textContent).slice(0, -moment.length);
  });
const says = (node, text) => plain(node.textContent).includes(text);
const disabled = (one) => one.disabled === true || (one.disabled === undefined && one.getAttribute('disabled') !== null);
const posts = () => sent.filter((one) => one.body).map(({ path, body }) => [path.replace('/api/market/', ''), body]);
const asks = () => sent.filter((one) => one.path === '/api/market/screen').map((one) => one.asked);
const field = (id) => by(dialog, 'id', id);
const type = (input, value) => {
  input.value = String(value);
  input.dispatchEvent(new Event('input'));
};

describe('the Targowisko from square to square', () => {
  test('the addresses it has, and no others', () => {
    for (const [tab, sub] of [['buy'], ['better'], ['auctions'], ['items'], ['items', 'ring'], ['goods', 'herb'], ['goods', 'card'], ['find'], ['sell'], ['mine'], ['merchants']]) assert.ok(screens.marketPage(tab, sub ?? null), `${tab}/${sub}`);
    for (const [tab, sub] of [['auctions', 'herb'], ['items', 'core'], ['items', 'nowhere'], ['goods', null], ['goods', 'item'], ['mine', 'x'], ['nowhere', null], [null, null]]) assert.ok(!screens.marketPage(tab, sub), `${tab}/${sub}`);
  });

  test('the start: four squares, each with what it holds now; the rules a tap away', async () => {
    await mount();
    for (const words of ['Co chcesz zrobić?', 'Kupuję', 'lepsze niż Twoje: 2', 'Sprzedaję', 'wolne miejsca: 4 z 5', 'Moje oferty', 'wystawione: 1', 'Kupcy', 'nowy towar co dzień']) assert.ok(says(container, words), words);
    assert.ok(!says(container, 'Odbierz'));
    by(container, 'data-guide', 'market-door-buy').click();
    assert.deepEqual(opened, ['#/osada/market/buy']);
    button(container, 'Jak to działa?').click();
    for (const words of ['Targowisko', 'trafia do plecaka', 'Od 1 do 24 godzin.', 'bierze 1% ceny', 'Poprawia ją każdy handel na Targowisku.', 'Nie kupują od siebie nawzajem.']) assert.ok(says(dialog, words), words);
    button(container, 'Powrót').click();
    assert.deepEqual(opened.at(-1), 'back null');
  });

  // The author, 29.12.2026, of the gifts: „to jedyny z NPC, który nie otwiera się od razu jak
  // wchodzi się do lokacji (…) a powinien”.
  test('Gościwit’s card stands on the first page at once, over the squares, and on no other page', async () => {
    await mount();
    const text = plain(container.textContent);
    assert.ok(text.includes('Karta Gościwita') && text.indexOf('Karta Gościwita') < text.indexOf('Kupuję'), text.slice(0, 200));
    assert.deepEqual(all(container, (one) => one.classList.contains('community-dot')).length, 0);
    panel.unmount();
    screenOf = () => ({ at: 'merchants', team: [], merchant: { endsAt: Date.now() + HOUR, discount: 0, slower: 0, goods: [] }, wanderer: { goods: null, startsAt: Date.now() + HOUR } });
    await mount('merchants');
    assert.ok(!says(container, 'Karta Gościwita'));
  });

  test('what waits stands over the squares and is collected there; an outbid offer, no place left, nothing on sale', async () => {
    const waiting = { gold: 990, sold: 1, returned: 1, won: 1, bought: 0 };
    let left = 0;
    screenOf = () => ({ ...HOME, waiting: posts().length > 0 ? HOME.waiting : waiting, offers: 0, better: 0, numbers: { ...NUMBERS, open: 5 }, bids: { bids: 2, outbid: 1 }, merchants: { endsAt: 0, wanderer: Date.now() + HOUR } });
    postOf = (path, body) => ({ screen: screenOf(body.at), collected: { count: 2, left, gold: 990 } });
    left = 2;
    await mount();
    for (const words of ['990 czeka na Ciebie', 'sprzedane: 1, wygrane: 1, wróciło: 1', 'nikt nic nie wystawia', 'miejsca zajęte: 5 z 5', 'przebito Twoją ofertę', 'dziś jest wędrowny handlarz']) assert.ok(says(container, words), words);
    button(container, 'Odbierz').click();
    await settled();
    assert.deepEqual(posts(), [['collect', { at: { at: 'home', upgrades: 'off' } }]]);
    assert.equal(plain(page.toastBox.textContent), 'Odebrane: 990 zł. Reszta poczeka, aż zrobisz miejsce w plecaku: 2 paczki.');
    assert.ok(!says(container, 'czeka na Ciebie'));
  });

  test('"Kupuję": what is better, the places of the gear, the kinds of goods; with nothing on sale, only that', async () => {
    let offers = 9;
    screenOf = () => ({ at: 'buy', offers, better: 2, auctions: 6, items: 8, slots: [{ id: 'head', base: 'helmet', offers: 0, near: 0, better: 0 }, { id: 'ring', base: 'ring', offers: 4, near: 3, better: 2 }], kinds: [{ id: 'herb', offers: 5, goods: 5 }, { id: 'card', offers: 0, goods: 0 }], best: [{ base: 'ring', color: '#fff' }] });
    await mount('buy');
    for (const words of ['Czego szukasz?', 'Dla Ciebie', 'lepsze niż Twoje: 2', 'Hełm', 'ofert: 0', 'lepsze: 2', 'Zioła', 'ofert: 5', 'Wyszukaj', 'Licytacjeofert: 6', 'Wszystkie przedmiotyofert: 8']) assert.ok(says(container, words), words);
    by(container, 'data-square', 'auctions').click();
    by(container, 'data-square', 'items').click();
    assert.deepEqual(opened.splice(0), ['#/osada/market/auctions', '#/osada/market/items']);
    by(container, 'data-square', 'ring').click();
    // Each slot with its class's Tier I item, also where nothing is worn.
    assert.deepEqual(['head', 'ring'].map((id) => by(container, 'data-square', id).find((node) => node.tagName === 'IMG').map((node) => /items\/([a-z-]+)\.png/.exec(node.getAttribute('src') ?? node.src)?.[1])), [['helmet'], ['ring']]);
    by(container, 'data-square', 'herb').click();
    by(container, 'data-square', 'find').click();
    button(container, /^Dla Ciebie/).click();
    button(container, 'Powrót').click();
    assert.deepEqual(opened, ['#/osada/market/items/ring', '#/osada/market/goods/herb', '#/osada/market/find', '#/osada/market/better', 'back #/osada/market']);
    offers = 0;
    panel.unmount();
    await mount('buy');
    assert.ok(says(container, 'Nikt nic teraz nie wystawia.') && !by(container, 'data-square', 'ring'));
  });
});

describe('the offers of items in a list', () => {
  const OFFERS = [
    offer(1, { kind: 'item', item: ringItem(null, 'Pierścień Lisa', 40) }, { fixed: false, buyNow: null, minBid: 210, bid: 200, bids: 2, power: { item: 60, change: 20 } }),
    offer(2, { kind: 'item', item: ringItem(null, 'Pierścień Żmii', 30) }, { buyNow: 900, startPrice: 900, power: { item: 30, change: -10 } }),
    offer(3, { kind: 'item', item: ringItem(null, 'Pierścień Orła', 99, { wearLevel: 60 }) }, { fixed: false, buyNow: 5000, minBid: 300, power: null, equipBlock: 'item_level', wearers: [] }),
  ];

  test('each line: the name, the level and the time, the change of Moc and the price; what is worn over them', async () => {
    screenOf = () => ITEMS(OFFERS);
    await mount('items', 'ring');
    assert.deepEqual(asks(), [{ at: 'items', slot: 'ring', fit: 'near', sort: 'best', limit: '10', upgrades: 'off' }]);
    const lines = rowsOf(container);
    assert.match(lines[0], /^Pierścień Lisapoz\. 40 · licytacja, .+\+20od 210$/);
    assert.match(lines[1], /^Pierścień Żmiipoz\. 30 · jeszcze .+−10900$/);
    assert.match(lines[2], /od poz\. 605000$/);
    for (const words of ['Pierścień', 'lepsze niż Twoje: 2', 'Nosisz: Pierścień Kruka', 'Moc 40', '+20 to o tyle więcej Mocy niż to, co nosisz.']) assert.ok(says(container, words), words);
    // All of them.
    button(container, 'Wszystkie').click();
    await settled();
    assert.deepEqual(asks().at(-1), { at: 'items', slot: 'ring', fit: 'all', sort: 'best', limit: '10', upgrades: 'off' });
  });

  test('the rarity and the Tier in sight, each a tap and a choice, saying what is chosen; "Filtry" counts the rest', async () => {
    screenOf = (asked) => ITEMS(OFFERS, { view: { fit: 'near', who: 'me', way: null, tier: asked.tier ?? null, rarity: asked.rarity ?? null } });
    await mount('items', 'ring');
    button(container, 'Rzadkość').click();
    assert.deepEqual(buttons(dialog).filter((one) => one.classList.contains('mk-option')).map((one) => plain(one.textContent)), ['Każda', 'Rzadkiofert: 2', 'Epickiofert: 1']);
    button(dialog, /^Epicki/).click();
    await settled();
    assert.deepEqual([dialog.open, asks().at(-1).rarity], [false, 'epic']);
    button(container, 'Ranga').click();
    assert.ok(says(dialog, 'Ranga IIod poz. klasy 25 · ofert: 1'));
    button(dialog, /^Ranga II/).click();
    await settled();
    assert.deepEqual([asks().at(-1).rarity, asks().at(-1).tier], ['epic', '2']);
    // The chips say so, for the eye and for a reader, and only they.
    assert.ok(button(container, 'Epicki') && button(container, 'Ranga II') && button(container, 'Filtry') && !button(container, 'Rzadkość'));
    assert.equal(by(container, 'data-chip', 'rarity').getAttribute('aria-label'), 'Rzadkość: Epicki');
    button(container, 'Epicki').click();
    button(dialog, 'Każda').click();
    await settled();
    assert.deepEqual([asks().at(-1).rarity, asks().at(-1).tier], [undefined, '2']);
  });

  test('all the items of every place in one list, or those for the character; the choice of one place stays its own', async () => {
    screenOf = () => ITEMS(OFFERS);
    await mount('items');
    assert.deepEqual([asks().at(-1).fit, asks().at(-1).slot], ['all', undefined]);
    button(container, 'Dla mnie').click();
    await settled();
    assert.equal(asks().at(-1).fit, 'near');
    panel.go({ tab: 'items', sub: 'ring' });
    await settled();
    assert.equal(asks().at(-1).fit, 'near');
    button(container, 'Wszystkie').click();
    await settled();
    panel.go({ tab: 'items', sub: null });
    await settled();
    assert.deepEqual([asks().at(-1).fit, asks().at(-1).slot], ['near', undefined]);
  });

  test('the other filters in one window, sent together; the levels and the order stay for the next visit', async () => {
    screenOf = (asked) => ITEMS(OFFERS, { found: 45, view: { fit: 'all', who: 'me', way: asked.way ?? null, tier: asked.tier ?? null, rarity: asked.rarity ?? null } });
    await mount('items', 'ring');
    button(container, 'Wszystkie').click();
    await settled();
    button(container, 'Filtry').click();
    for (const name of ['Mag', 'Tylko „Kup teraz”', 'Najtańsze', 'Od–do']) button(dialog, name).click();
    type(field('market-level-from'), 80);
    type(field('market-level-to'), 40);
    button(dialog, 'Pokaż').click();
    await settled();
    assert.deepEqual(asks().at(-1), { at: 'items', slot: 'ring', fit: 'all', classId: 'mage', way: 'fixed', from: '40', to: '80', sort: 'cheap', limit: '10', upgrades: 'off' });
    assert.ok(says(container, 'Filtry: 3'));
    button(container, 'Pokaż kolejne (42)').click();
    await settled();
    assert.equal(asks().at(-1).limit, '33');
    panel.unmount();
    await mount('items', 'head');
    assert.deepEqual(asks().at(-1), { at: 'items', slot: 'head', fit: 'near', from: '40', to: '80', sort: 'cheap', limit: '10', upgrades: 'off' });
    // "Na mój", then all of it cleared.
    button(container, 'Filtry: 1').click();
    button(dialog, 'Na mój: 24–60').click();
    button(dialog, 'Pokaż').click();
    await settled();
    assert.equal(asks().at(-1).level, 'mine');
    button(container, 'Filtry: 1').click();
    button(dialog, 'Wyczyść').click();
    await settled();
    assert.deepEqual([asks().at(-1).level, asks().at(-1).from], [undefined, undefined]);
  });

  test('"Dla Ciebie" for each who could shop; nothing better, nothing at all', async () => {
    const team = [{ id: 'c1', name: 'Ziemowit', wear: [] }];
    let offers = OFFERS;
    screenOf = (asked) => ITEMS(offers, { team, people: [{ id: 'me', better: 1 }, { id: 'c1', better: 4 }], view: { fit: 'better', who: asked.who ?? 'me', way: null, tier: null, rarity: null } });
    await mount('better');
    button(container, 'Ziemowit 4').click();
    await settled();
    assert.deepEqual(asks().at(-1), { at: 'items', fit: 'better', who: 'c1', sort: 'best', limit: '10', upgrades: 'off' });
    for (const words of ['lepsze niż to, co nosi: 2', 'to o tyle więcej Mocy niż to, co nosi Ziemowit.']) assert.ok(says(container, words), words);
    offers = [];
    panel.unmount();
    await mount('better');
    assert.ok(says(container, 'Nikt nie wystawia teraz nic lepszego.'));
    panel.unmount();
    await mount('items', 'ring');
    assert.ok(says(container, 'co możesz założyć i co jest blisko Twojego poziomu.'));
    button(container, 'Pokaż wszystkie').click();
    await settled();
    assert.equal(asks().at(-1).fit, 'all');
  });

  test('an offer: bought at the price on the button with no second question, and to put on at once', async () => {
    screenOf = () => ITEMS(OFFERS);
    postOf = (path, body) => {
      if (path.endsWith('/buy')) page.state.character = { ...page.state.character, bag: [ringItem(77, 'Pierścień Żmii', 30, { bound: false })] };
      return { screen: ITEMS(OFFERS.slice(1)), bought: { price: body.price, waits: false } };
    };
    await mount('items', 'ring');
    by(container, 'data-row', 'offer:2').click();
    await settled();
    for (const words of ['Koniec:', 'Wystawia Zielarka', 'Moc przedmiotu']) assert.ok(says(dialog, words), words);
    assert.equal(button(dialog, 'Licytuj'), undefined);
    button(dialog, 'Kup za 900 zł').click();
    await settled();
    assert.deepEqual(posts(), [['buy', { offerId: 2, price: 900, at: { at: 'items', slot: 'ring', fit: 'near', sort: 'best', limit: 10, upgrades: 'off' } }]]);
    assert.ok(says(dialog, 'Kupione!') && says(dialog, 'Pierścień Żmii leży w plecaku.'));
    // To put on: bound by it, so the game asks, then the item goes on.
    button(dialog, 'Załóż').click();
    assert.ok(says(dialog, 'Przypisać do konta?'));
    button(dialog, 'Załóż').click();
    await settled();
    assert.deepEqual([sent.some((one) => one.path === '/api/items/77/equip'), dialog.open, page.toastBox.textContent], [true, false, 'Założone: Pierścień Żmii.']);
  });

  // A player, 27.12.2026: the market told only the item's own level.
  test('every item says from which level it is worn, by its level or by its Ranga, and its window says both', async () => {
    const worn = (id, item, more = {}) => offer(id, { kind: 'item', item: ringItem(null, 'Pierścień Rysia', 350, item) }, { buyNow: 100, power: null, ...more });
    screenOf = () => ITEMS([worn(1, { wearLevel: 300, classLevel: 250 }), worn(2, { wearLevel: 300, classLevel: 250 }, { equipBlock: 'class_level', wearers: [] }), worn(3, { wearLevel: 300 }, { equipBlock: 'wrong_class', wearers: [] }), worn(4, { wearLevel: 20, classLevel: 100 })]);
    await mount('items', 'ring');
    const lines = rowsOf(container);
    assert.match(lines[0], /od poz\. 300100$/);
    assert.match(lines[1], /od poz\. klasy 250100$/);
    assert.match(lines[2], /dla innej klasyod poz\. 300100$/);
    assert.match(lines[3], /od poz\. klasy 100100$/);
    by(container, 'data-row', 'offer:2').click();
    assert.ok(says(dialog, 'Założysz go od 300. poziomu postaci albo klasy.') && says(dialog, 'Jego Ranga wymaga 250. poziomu klasy.') && !says(dialog, 'Twoja klasa nie może go używać.'));
    by(container, 'data-row', 'offer:3').click();
    assert.ok(says(dialog, 'Twoja klasa nie może go używać.') && says(dialog, 'Założysz go od 300. poziomu postaci albo klasy.'));
  });

  test('a full bag says where the item waits; too little gold and what nobody can wear yet are said', async () => {
    screenOf = () => ITEMS(OFFERS);
    postOf = (path, body) => ({ screen: ITEMS([]), bought: { price: body.price, waits: true } });
    await mount('items', 'ring');
    by(container, 'data-row', 'offer:2').click();
    button(dialog, 'Kup za 900 zł').click();
    await settled();
    assert.ok(says(dialog, 'Plecak jest pełny, więc Pierścień Żmii czeka w „Moje oferty”.') && !button(dialog, 'Załóż'));
    button(dialog, 'Kupuję dalej').click();
    assert.equal(dialog.open, false);
    panel.unmount();
    await mount('items', 'ring');
    by(container, 'data-row', 'offer:3').click();
    assert.ok(disabled(button(dialog, 'Kup za 5000 zł')) && says(dialog, 'Brakuje Ci 4000 zł.') && says(dialog, 'Założysz go od 60. poziomu postaci albo klasy.'));
  });

  test('a bid: at least so much, and what it means; the leading one waits', async () => {
    const leads = offer(4, OFFERS[0].goods, { fixed: false, buyNow: null, bid: 500, leading: true, myBid: 500, power: { item: 1, change: 1 } });
    screenOf = () => ITEMS([OFFERS[0], leads]);
    postOf = (path, body) => ({ screen: screenOf(), bid: { amount: body.amount } });
    await mount('items', 'ring');
    assert.match(rowsOf(container)[1], /prowadzisz, /);
    by(container, 'data-row', 'offer:4').click();
    assert.ok(says(dialog, 'Prowadzisz: 500 zł.') && !button(dialog, 'Licytuj'));
    by(container, 'data-row', 'offer:1').click();
    assert.ok(says(dialog, 'Przebij, co najmniej 210 zł') && says(dialog, 'wraca, gdy ktoś Cię przebije'));
    type(field('market-bid'), 100);
    button(dialog, 'Licytuj').click();
    assert.deepEqual(posts(), []);
    type(field('market-bid'), 250);
    button(dialog, 'Licytuj').click();
    await settled();
    assert.deepEqual([posts()[0][0], posts()[0][1].amount, plain(page.toastBox.textContent)], ['bid', 250, 'Prowadzisz: 250 zł.']);
  });

  test('someone faster, or a price that rose: said, the sheet closed, the offers asked anew', async () => {
    screenOf = () => ITEMS(OFFERS);
    postOf = () => ({ error: { code: 'ended', message: 'Ta oferta już się skończyła.' } });
    await mount('items', 'ring');
    by(container, 'data-row', 'offer:2').click();
    const before_ = asks().length;
    button(dialog, 'Kup za 900 zł').click();
    await settled();
    assert.deepEqual([page.toastBox.textContent, dialog.open, asks().length], ['Ta oferta już się skończyła.', false, before_ + 1]);
  });
});

// Moc belongs to the tryb uproszczony alone (the author, 22.12.2026:
// „Targowisko pokazuje teraz moc nawet pomimo wyłączenia trybu uproszczonego -
// nie powinno tak być”).
describe('with the tryb uproszczony on and off', () => {
  const stat = (id, label, value, text = `+${value}`) => ({ id, label, value, text });
  const armour = (value) => stat('armor', 'Pancerz', value);
  const helm = (id, name, lines, extra = {}) => ringItem(id, name, 30, { base: 'hood', slot: 'head', slotName: 'Hełm', lines, properties: lines.map((line) => `${line.label}: ${line.text}`), ...extra });
  const LINES = [stat('strength', 'Siła', 12), stat('vitality', 'Witalność', 40), armour(1)];
  // Numbers no statistic has, so that none is mistaken for another.
  const power = { item: 7771, change: 7772 };
  const team = [{ id: 'c1', name: 'Milena', appearance: 'female', wear: [{ slot: 'head', slotName: 'Hełm', item: helm(null, 'Czepiec Mileny', [armour(30)]) }] }];
  const HELMS = [
    offer(1, { kind: 'item', item: helm(null, 'Hełm Lisa', [armour(1250), stat('strength', 'Siła', 5), stat('wisdom', 'Mądrość', 2)]) }, { power, wearers: ['me', 'c1'] }),
    offer(2, { kind: 'item', item: helm(null, 'Hełm Żmii', [armour(45)]) }, { power }),
    offer(3, { kind: 'item', item: helm(null, 'Hełm Orła', [armour(9)]) }, { equipBlock: 'wrong_class', wearers: [], power: null }),
  ];
  const RINGS = [offer(4, { kind: 'item', item: ringItem(null, 'Pierścień Lisa', 40, { lines: LINES }) }, { power }), offer(5, { kind: 'item', item: ringItem(null, 'Pierścień Żmii', 40, { slot: 'weapon', slotName: 'Broń', lines: [stat('damage', 'Obrażenia', 50.5, '40–61')] }) }, { power })];
  const WANDERER = { startsAt: 0, endsAt: Date.now() + HOUR, goods: [{ id: 'w', price: 800, bought: false, item: HELMS[0].goods.item, wearers: ['me'], wearFrom: [] }] };
  const SCREENS = {
    home: HOME,
    auctions: { at: 'auctions', cards: null, offers: HELMS.map((one) => ({ ...one, fixed: false, buyNow: null })), found: 3, counts: { all: 3, kinds: { item: 3 }, rarities: {}, tiers: {} }, view: { kind: null, tier: null, rarity: null }, near: { from: 1, to: 9 }, page: 30, most: 150, team, tiers: [] },
    buy: { at: 'buy', offers: 9, better: 2, auctions: 3, items: 3, slots: [{ id: 'head', offers: 3, better: 2 }], kinds: [], best: [{ base: 'hood', color: '#fff' }] },
    find: { at: 'find', q: 'heł', cards: null, team, goods: [], offers: HELMS, found: 3 },
    sell: { at: 'sell', cards: null, numbers: NUMBERS, days: 30, items: [helm(41, 'Hełm Kupca', [armour(3)], { price: 60, power, usual: null })], stacks: [] },
    worth: { at: 'worth', days: 30, usual: null, cheapest: null },
    mine: { at: 'mine', cards: null, numbers: NUMBERS, trade: TRADE, bids: { bids: 1, outbid: 0 }, parcels: [{ id: 4, reason: 'won', goods: HELMS[0].goods }], offers: [{ ...HELMS[1], own: true }] },
    bids: { at: 'bids', cards: null, offers: [{ ...HELMS[0], fixed: false, buyNow: null, bid: 100, myBid: 90 }], found: 1, team },
    merchants: { at: 'merchants', team, merchant: { endsAt: Date.now() + HOUR, discount: 0, slower: 0, goods: [] }, wanderer: WANDERER },
  };
  const itemsOf = (asked) => ITEMS(asked.slot === 'ring' ? RINGS : HELMS, { team, worn: 7773, people: [{ id: 'me', better: 1 }, { id: 'c1', better: 1 }], view: { fit: asked.fit, who: asked.who ?? 'me', way: null, tier: null, rarity: null } });
  // Every page of the Targowisko with the sheets that open on it, and all they
  // say.
  const PAGES = [
    [null, null, ['how']],
    ['buy', null, []],
    ['better', null, ['offer:1', 'offer:2', 'offer:3']],
    ['items', 'head', ['offer:1', 'offer:3']],
    ['items', 'ring', ['offer:4']],
    ['items', null, ['offer:2']],
    ['auctions', null, ['offer:1']],
    ['find', null, ['offer:1']],
    ['sell', null, ['item:41']],
    ['mine', null, ['parcel:4', 'mine:2', 'bids', 'bid:1']],
    ['merchants', null, ['w']],
  ];
  const marks = ['data-row', 'data-square', 'data-sell-pick', 'data-stall'];
  async function everything() {
    const said = [];
    screenOf = (asked) => (asked.at === 'items' ? itemsOf(asked) : (SCREENS[asked.at] ?? HOME));
    for (const [tab, sub, opens] of PAGES) {
      dialog.open = false;
      dialog.replaceChildren();
      await mount(tab, sub);
      if (tab === 'find') {
        type(by(container, 'id', 'market-find'), 'heł');
        await new Promise((resolve) => setTimeout(resolve, 340));
        await settled();
      }
      said.push([`${tab}/${sub}`, plain(container.textContent)]);
      for (const mark of opens) {
        const opener = marks.map((name) => by(container, name, mark) ?? by(dialog, name, mark)).find(Boolean) ?? button(container, 'Jak to działa?');
        opener.click();
        await settled();
        said.push([`${tab}/${sub} ${mark}`, plain(dialog.textContent)]);
      }
      panel.unmount();
    }
    return said;
  }
  const MOC = /\bMoc|7771|7772|7773/;

  beforeEach(() => {
    page.state.character = { ...page.state.character, equipment: { head: helm(2, 'Hełm Kruka', [armour(50)], { tier: 'Tier 2' }), ring: ringItem(1, 'Pierścień Kruka', 28, { lines: [stat('strength', 'Siła', 30)] }) } };
  });

  test('off: no Moc on any page or sheet, and none asked of the server', async () => {
    page.state.character.simpleMode = false;
    for (const [where, words] of await everything()) assert.doesNotMatch(words, MOC, where);
    assert.deepEqual(sent.filter((one) => one.path === '/api/market/power'), []);
  });

  test('on: the lists and the offers with Moc, as they were', async () => {
    const said = Object.fromEntries(await everything());
    for (const where of ['better/null', 'items/head', 'better/null offer:1', 'find/null', 'merchants/null w']) assert.match(said[where], where === 'find/null' ? /7772/ : MOC, where);
    assert.match(said['items/head'], /Moc 7773/);
    assert.doesNotMatch(said['items/head'], /Pancerz|siły w walce/);
    assert.ok(sent.some((one) => one.path === '/api/market/power'));
  });

  test('off: what the item changes against what is worn: of armour its armour, of a weapon its damage, of the rest the greatest gain and loss', async () => {
    page.state.character.simpleMode = false;
    screenOf = itemsOf;
    await mount('items', 'head');
    const lines = rowsOf(container);
    assert.match(lines[0], /100Pancerz \+1200Siła \+5$/);
    assert.match(lines[1], /100Pancerz −5$/);
    assert.match(lines[2], /dla innej klasy100$/);
    for (const words of ['Nosisz: Hełm KrukaPancerz +50', 'Liczby to różnica wobec tego, co nosisz.', '„Lepsze” to przedmioty, z którymi będziesz mieć więcej siły w walce.']) assert.ok(says(container, words), words);
    const colours = all(by(container, 'data-row', 'offer:1'), (one) => one.classList.contains('mk-good')).length;
    assert.deepEqual([colours, all(by(container, 'data-row', 'offer:2'), (one) => one.classList.contains('mk-bad')).length], [2, 1]);
    // Its sheet compares them all, as the bag's card.
    by(container, 'data-row', 'offer:1').click();
    for (const words of ['Pancerz: +1250', 'Porównanie z założonym', 'Porównanie z tym, co nosi Milena', '+1200', '+1220']) assert.ok(says(dialog, words), words);
    // What is worn now is named with its Tier too (a player, 26.12.2026).
    assert.ok(says(dialog, ' · rzadki · poz. 30 · Tier 2'));
    panel.unmount();
    await mount('items', 'ring');
    assert.match(rowsOf(container)[0], /100Witalność \+40Siła −18$/);
    assert.match(rowsOf(container)[1], /100Obrażenia \+50,5$/);
    // For a companion, against what she wears.
    panel.unmount();
    await mount('better');
    button(container, 'Milena 1').click();
    await settled();
    assert.match(rowsOf(container)[0], /100Pancerz \+1220Siła \+5$/);
    assert.ok(says(container, 'z którymi Milena będzie mieć więcej siły w walce.'));
  });

  test('switched in the Ustawienia, the page on show follows at once and is asked anew, and no answer of before stays', async () => {
    let now = 7772;
    screenOf = (asked) => {
      const view = itemsOf(asked);
      return { ...view, offers: view.offers.map((one) => ({ ...one, power: one.power && { ...one.power, change: now } })) };
    };
    await mount('items', 'head');
    assert.match(plain(container.textContent), MOC);
    const before_ = sent.length;
    page.state.character = { ...page.state.character, simpleMode: false };
    panel.refresh();
    assert.doesNotMatch(plain(container.textContent), MOC);
    await settled();
    assert.ok(says(container, 'Pancerz +1200') && !MOC.test(plain(container.textContent)));
    // The mode gives out the free points, so the numbers are others.
    now = 9100;
    page.state.character = { ...page.state.character, simpleMode: true };
    panel.refresh();
    assert.doesNotMatch(plain(container.textContent), /7772/);
    await settled();
    assert.match(plain(container.textContent), /\+9100/);
    // Any other change of the character asks for nothing.
    panel.refresh();
    assert.equal(sent.length, before_ + 2);
  });

  // The author, 1.01.2027: „najlepiej wszędzie domyślnie pokazuj z zaznaczoną tą
  // opcją, że porównuje bez ulepszeń i kamieni”. The server counts the way the page
  // says (market-screens.test.js); here the page says it, and its words are of the
  // numbers it got.
  describe('"Bez ulepszeń i kamieni" over the lists, as the box on their sheets has it', () => {
    let setCompareBare;
    // Worn with its +9: 50, and 30 by itself. Of the offers one has 40 and nothing in
    // it, the other 70 with its +8 and 28 by itself.
    const WORN = helm(2, 'Hełm Kruka', [armour(50)], { upgrade: 9, bareLines: [armour(30)] });
    const PLAIN = helm(null, 'Hełm Lisa', [armour(40)]);
    const RAISED = helm(null, 'Hełm Żmii', [armour(70)], { upgrade: 8, bareLines: [armour(28)] });
    const counted = (asked, more = {}) => {
      const bare = asked.upgrades === 'off';
      const [plain, raised] = [[1, PLAIN, bare ? 110 : -120], [2, RAISED, bare ? -130 : 140]].map(([id, item, change]) => offer(id, { kind: 'item', item }, { power: { item: 1, change } }));
      return ITEMS(bare ? [plain, raised] : [raised, plain], { worn: bare ? 300 : 500, ...(bare && { bare }), ...more });
    };
    const tick = (box, on) => {
      box.checked = on;
      for (const listener of [box.listeners.change].flat()) listener({ currentTarget: box });
    };
    const box = () => all(dialog, (one) => one.classList.contains('avoid-rare-box'))[0];
    const busy = () => all(container, (one) => one.classList.contains('market-results--busy')).length > 0;
    const WAY = 'Porównujemy bez ulepszeń i kamieni.';

    before(async () => ({ setCompareBare } = await import('../src/client/compare-bare.js')));
    beforeEach(() => {
      setCompareBare(true);
      page.state.character.equipment = { head: WORN };
      screenOf = (asked) => counted(asked);
    });
    after(() => setCompareBare(true));

    test('the pages that count what is better are asked with the word of the box, the others never', async () => {
      screenOf = (asked) => (asked.at === 'items' ? itemsOf(asked) : (SCREENS[asked.at] ?? HOME));
      for (const [on, word] of [[true, 'off'], [false, undefined]]) {
        setCompareBare(on);
        sent = [];
        for (const [tab, sub] of [[null], ['buy'], ['better'], ['items'], ['items', 'ring'], ['auctions'], ['find'], ['sell'], ['mine'], ['merchants']]) {
          await mount(tab, sub);
          panel.unmount();
        }
        assert.deepEqual(asks().map((one) => [one.at, one.upgrades]), [...['home', 'buy', 'items', 'items', 'items', 'auctions', 'find'].map((at) => [at, word]), ...['sell', 'mine', 'merchants'].map((at) => [at, undefined])]);
      }
    });

    test('changed on an offer’s sheet: the list stays, dimmed, till it is counted anew, and its numbers and words are of the way it was counted', async () => {
      page.state.character.simpleMode = false;
      await mount('items', 'head');
      const told = () => rowsOf(container).map((line) => [/^Hełm (Lisa|Żmii)/.exec(line)[1], /Pancerz (.+)$/.exec(line)[1]]);
      assert.deepEqual(told(), [['Lisa', '+10'], ['Żmii', '−2']]);
      for (const words of ['Nosisz: Hełm Kruka +9Bez ulepszeń i kamieni: Pancerz +30', `Liczby to różnica wobec tego, co nosisz. ${WAY} „Lepsze” to przedmioty, z którymi będziesz mieć więcej siły w walce przy takich samych ulepszeniach.`]) assert.ok(says(container, words), plain(container.textContent));
      by(container, 'data-row', 'offer:1').click();
      const questions = asks().length;
      tick(box(), false);
      assert.deepEqual([busy(), told(), says(container, WAY)], [true, [['Lisa', '+10'], ['Żmii', '−2']], true]);
      await settled();
      assert.deepEqual([asks().length, asks().at(-1).upgrades, busy(), dialog.open], [questions + 1, undefined, false, true]);
      assert.deepEqual(told(), [['Żmii', '+20'], ['Lisa', '−10']]);
      for (const words of ['Nosisz: Hełm Kruka +9Pancerz +50', 'Liczby to różnica wobec tego, co nosisz. „Lepsze” to przedmioty, z którymi będziesz mieć więcej siły w walce.']) assert.ok(says(container, words), plain(container.textContent));
      assert.ok(!says(container, 'kamieni'));
    });

    test('in the tryb uproszczony: the Moc of what is worn and of the offers, and what the first that is better means', async () => {
      await mount('items', 'head');
      for (const words of ['Nosisz: Hełm Kruka +9Bez ulepszeń i kamieni: Moc 300', `+110 to o tyle więcej Mocy niż to, co nosisz. ${WAY}`]) assert.ok(says(container, words), plain(container.textContent));
      setCompareBare(false);
      await settled();
      for (const words of ['Nosisz: Hełm Kruka +9Moc 500', '+140 to o tyle więcej Mocy niż to, co nosisz.']) assert.ok(says(container, words), plain(container.textContent));
      assert.ok(!says(container, 'kamieni'));
      panel.unmount();
      // None of them better, and nothing at all: still said how it was counted.
      setCompareBare(true);
      screenOf = (asked) => ({ ...counted(asked), offers: counted(asked).offers.slice(1) });
      await mount('items', 'head');
      assert.ok(says(container, WAY) && !says(container, 'o tyle więcej Mocy'));
      panel.unmount();
      screenOf = (asked) => counted(asked, { offers: [], found: 0 });
      await mount('better');
      assert.ok(says(container, `Nikt nie wystawia teraz nic lepszego. ${WAY}`));
    });

    test('a number is without upgrades only beside something worn, and said so only where there is something to take off', async () => {
      page.state.character.simpleMode = false;
      // For a bare head an offer counts with all that is in it.
      page.state.character.equipment = {};
      await mount('items', 'head');
      assert.match(rowsOf(container)[1], /Pancerz \+70$/);
      assert.ok(!says(container, 'kamieni'));
      panel.unmount();
      // Two plain helmets are the same either way.
      page.state.character.equipment = { head: helm(2, 'Hełm Kruka', [armour(30)]) };
      screenOf = (asked) => ({ ...counted(asked), offers: counted(asked).offers.slice(0, 1) });
      await mount('items', 'head');
      assert.match(rowsOf(container)[0], /Pancerz \+10$/);
      assert.ok(!says(container, 'kamieni'));
      panel.unmount();
      // For a companion, against what she wears, her own without its gem.
      const hers = helm(null, 'Czepiec Mileny', [armour(36)], { bareLines: [armour(33)] });
      const mates = [{ id: 'c1', name: 'Milena', appearance: 'female', wear: [{ slot: 'head', slotName: 'Hełm', item: hers }] }];
      screenOf = (asked) => counted(asked, { team: mates, people: [{ id: 'me', better: 1 }, { id: 'c1', better: 1 }], view: { fit: 'better', who: 'c1', way: null, tier: null, rarity: null }, offers: [offer(1, { kind: 'item', item: RAISED }, { wearers: ['c1'] })] });
      await mount('better');
      button(container, 'Milena 1').click();
      await settled();
      assert.match(rowsOf(container)[0], /Pancerz −5$/);
      assert.ok(says(container, `co nosi Milena. ${WAY} „Lepsze” to przedmioty, z którymi Milena będzie mieć więcej siły w walce przy takich samych ulepszeniach.`));
      panel.unmount();
      // A server that does not count so yet: its numbers are as they are, and so are the words.
      page.state.character.equipment = { head: WORN };
      screenOf = () => counted({});
      await mount('items', 'head');
      assert.match(rowsOf(container)[0], /Pancerz \+20$/);
      assert.ok(!says(container, 'kamieni'));
    });

    test('changed on a page that counts nothing: no question there, and none of the others shows what was counted before; nothing once the Targowisko is left', async () => {
      screenOf = (asked) => ({ buy: SCREENS.buy, mine: SCREENS.mine })[asked.at] ?? counted(asked);
      await mount('buy');
      panel.go({ tab: 'mine', sub: null });
      await settled();
      sent = [];
      setCompareBare(false);
      await settled();
      assert.deepEqual(asks(), []);
      assert.ok(says(container, 'Wystawione: 1 z 5'));
      panel.go({ tab: 'buy', sub: null });
      assert.ok(says(container, 'Wczytywanie Targowiska…'));
      await settled();
      assert.deepEqual(asks(), [{ at: 'buy' }]);
      panel.unmount();
      setCompareBare(true);
      await settled();
      assert.equal(asks().length, 1);
    });
  });
});

describe('every auction in one list', () => {
  const lot = (id, count, fields = {}) => offer(id, herb('yarrow', 'Krwawnik', count), { fixed: false, buyNow: null, minBid: 40, ...fields });
  const LOTS = [
    lot(11, 50, { myBid: 30, bid: 38 }),
    offer(12, { kind: 'item', item: ringItem(null, 'Pierścień Lisa', 40) }, { fixed: false, buyNow: 900, minBid: 210, power: { item: 60, change: 20 } }),
    lot(13, 1, { leading: true, bid: 77, myBid: 77, minBid: 81 }),
  ];
  const AUCTIONS = (asked, more = {}) => ({ at: 'auctions', cards: null, offers: LOTS, found: 30, counts: { all: 30, kinds: { item: 12, herb: 18 }, rarities: { rare: 4 }, tiers: asked.kind === 'item' ? { 1: 3 } : {} }, view: { kind: asked.kind ?? null, tier: asked.tier ?? null, rarity: asked.rarity ?? null }, near: { from: 24, to: 60 }, page: 30, most: 150, team: [], tiers: [{ id: '1', name: 'Ranga I', classLevel: 1 }], ...more });

  test('items and goods together, the soonest to end first: what is left, how the bid stands and what to bid', async () => {
    screenOf = (asked) => AUCTIONS(asked);
    await mount('auctions');
    assert.deepEqual(asks(), [{ at: 'auctions', sort: 'ends', limit: '10', upgrades: 'off' }]);
    const lines = rowsOf(container);
    assert.match(lines[0], /^Krwawnik ×50zioło · przebito Cię, .+0,8 za szt\.od 40$/);
    assert.match(lines[1], /^Pierścień Lisapoz\. 40 · .+\+20od 210$/);
    assert.match(lines[2], /^Krwawnikzioło · prowadzisz, .+77$/);
    for (const words of ['Licytacje', 'Kto da więcej?', 'Wszystko 30', 'Przedmioty 12', 'Zioła 18', 'Pokaż kolejne (27)']) assert.ok(says(container, words), words);
    button(container, 'Powrót').click();
    assert.equal(opened.at(-1), 'back #/osada/market/buy');
  });

  test('by kind; of items also the Tier, the level and the class; a filter of one kind does not follow to another', async () => {
    screenOf = (asked) => AUCTIONS(asked);
    await mount('auctions');
    assert.ok(!button(container, 'Ranga') && button(container, 'Rzadkość'));
    button(container, 'Filtry').click();
    for (const words of ['Klasa', 'Poziom', 'Sprzedaż', 'Najlepsze']) assert.ok(!says(dialog, words), words);
    button(dialog, 'Najtańsze').click();
    button(dialog, 'Pokaż').click();
    await settled();
    assert.deepEqual(asks().at(-1), { at: 'auctions', sort: 'cheap', limit: '10', upgrades: 'off' });
    button(container, 'Przedmioty 12').click();
    await settled();
    button(container, 'Ranga').click();
    button(dialog, /^Ranga I/).click();
    await settled();
    button(container, 'Filtry').click();
    button(dialog, 'Mag').click();
    button(dialog, 'Na mój: 24–60').click();
    button(dialog, 'Pokaż').click();
    await settled();
    assert.deepEqual(asks().at(-1), { at: 'auctions', kind: 'item', classId: 'mage', tier: '1', level: 'mine', sort: 'cheap', limit: '10', upgrades: 'off' });
    button(container, 'Zioła 18').click();
    await settled();
    assert.deepEqual(asks().at(-1), { at: 'auctions', kind: 'herb', sort: 'cheap', limit: '10', upgrades: 'off' });
    // The lists of items keep their own order and levels.
    panel.unmount();
    screenOf = () => ITEMS([]);
    await mount('items', 'ring');
    assert.deepEqual(asks().at(-1), { at: 'items', slot: 'ring', fit: 'near', sort: 'best', limit: '10', upgrades: 'off' });
  });

  test("a bid right from the line's sheet, for goods and for an item, and the list as it is after it", async () => {
    screenOf = (asked) => AUCTIONS(asked);
    postOf = (path, body) => ({ screen: AUCTIONS(body.at, { offers: LOTS.slice(1) }), bid: { amount: body.amount } });
    await mount('auctions');
    by(container, 'data-row', 'offer:12').click();
    await settled();
    assert.ok(button(dialog, 'Kup za 900 zł') && says(dialog, 'Licytuj, co najmniej 210 zł'));
    by(container, 'data-row', 'offer:11').click();
    for (const words of ['50 szt.', 'Co to jest?', 'Wystawia Zielarka', 'Przebij, co najmniej 40 zł']) assert.ok(says(dialog, words), words);
    type(field('market-bid'), 45);
    button(dialog, 'Licytuj').click();
    await settled();
    assert.deepEqual(posts(), [['bid', { offerId: 11, amount: 45, at: { at: 'auctions', sort: 'ends', limit: 10, upgrades: 'off' } }]]);
    assert.deepEqual([rowsOf(container).length, plain(page.toastBox.textContent)], [2, 'Prowadzisz: 45 zł.']);
  });

  test('nothing up for auction, and nothing for the filters', async () => {
    screenOf = (asked) => AUCTIONS(asked, { offers: [], found: 0, counts: { all: 0, kinds: {}, rarities: {}, tiers: {} } });
    await mount('auctions');
    assert.ok(says(container, 'Nikt nie wystawia teraz nic na licytację.') && !button(container, 'Filtry'));
    panel.unmount();
    screenOf = (asked) => AUCTIONS(asked, asked.rarity ? { offers: [], found: 0 } : {});
    await mount('auctions');
    button(container, 'Rzadkość').click();
    button(dialog, /^Rzadki/).click();
    await settled();
    assert.ok(says(container, 'Nic tu nie pasuje do wybranych filtrów.'));
    button(container, 'Wyczyść filtry').click();
    await settled();
    assert.equal(asks().at(-1).rarity, undefined);
  });
});

describe('the goods', () => {
  // The offers as the server gives them: a tile each, and one whole for its sheet.
  const tile = (id, goods, from, more = {}) => ({ id, goods, from, bid: false, whole: false, seller: 'Zielarka', ...more });
  const TILES = [tile(1, herb('yarrow', 'Krwawnik', 20), 11), tile(2, herb('yarrow', 'Krwawnik', 100), 12, { all: 11 }), tile(9, herb('yarrow', 'Krwawnik', 50), 14, { whole: true }), tile(10, herb('yarrow', 'Krwawnik', 10), 4, { bid: true }), tile(3, herb('nettle', 'Pokrzywa', 3), 21, { seller: 'Łucznik' })];
  const byPiece = (id, count, price, all = count * price) => offer(id, herb('yarrow', 'Krwawnik', count), { buyNow: all, pieces: { price, listed: count } });
  const OFFERS = { 1: byPiece(1, 20, 11), 2: byPiece(2, 100, 12, 1100), 9: offer(9, herb('yarrow', 'Krwawnik', 50), { buyNow: 700 }), 10: offer(10, herb('yarrow', 'Krwawnik', 10), { fixed: false, buyNow: null, minBid: 40 }) };
  const GOODS = { at: 'goods', kind: 'herb', goods: TILES, found: 60, page: 48, counts: { rarities: {} }, view: { sort: 'name', rarity: null } };
  let offers;
  beforeEach(() => {
    offers = { ...OFFERS };
    screenOf = (asked) => (asked.at === 'offer' ? { at: 'offer', offer: offers[asked.id] ?? null, have: 7, usual: { gold: 12.5, count: 200 }, days: 30 } : GOODS);
  });
  const openOffer = async (id) => {
    by(container, 'data-offer', String(id)).click();
    await settled();
  };

  test("the page's count of a purchase is the server's own", async () => {
    const { costOf, mostOf } = await import('../src/client/market-plan.js');
    const rng = createRng('parity');
    for (let round = 0; round < 300; round += 1) {
      const listed = rng.int(2, 50);
      const piecePrice = rng.int(1, 30);
      const row = { listed, count: rng.int(1, listed), piecePrice, buyNow: rng.int(1, listed * piecePrice) };
      const one = byPiece(1, row.count, piecePrice, wholePrice(row));
      for (let count = 1; count <= row.count; count += 1) assert.equal(costOf(one, count), piecesCost(row, count), JSON.stringify([row, count]));
      const money = rng.int(0, 2000);
      const most = mostOf(one, money);
      assert.ok(most === 0 || costOf(one, most) <= money, JSON.stringify([row, money, most]));
      assert.ok(most === row.count || costOf(one, most + 1) > money, JSON.stringify([row, money, most]));
    }
  });

  // The author, 26.12.2026: „to ma się wyświetlać jako osobne kafelki tego
  // samego”, after a player who asked for ten at what looked like 500 gold each
  // and paid 2000 for some of them.
  test('a tile an offer: the same good as many times as it is offered, each with its own price and count; the orders; more of them', async () => {
    await mount('goods', 'herb');
    const tiles = all(container, (one) => one.classList.contains('mk-good-tile')).map((one) => plain(one.textContent));
    assert.deepEqual(tiles, ['Krwawnik1120 szt.Zielarka', 'Krwawnik12100 szt.całość po 11Zielarka', 'Krwawnik14całe 50 szt.Zielarka', 'Krwawnikod 410 szt.licytacjaZielarka', 'Pokrzywa213 szt.Łucznik']);
    assert.ok(says(container, 'Zioła') && says(container, 'Cena za sztukę'));
    assert.equal(by(container, 'data-offer', '1').getAttribute('aria-label'), 'Krwawnik: 11 zł za sztukę, 20 szt., wystawia Zielarka');
    assert.equal(by(container, 'data-offer', '2').getAttribute('aria-label'), 'Krwawnik: 12 zł za sztukę, w całości po 11 zł, 100 szt., wystawia Zielarka');
    button(container, 'Najtańsze').click();
    await settled();
    button(container, 'Pokaż kolejne (55)').click();
    await settled();
    assert.deepEqual(asks().at(-1), { at: 'goods', kind: 'herb', sort: 'cheap', limit: '53' });
  });

  test('its window sells of that offer alone, for exactly what the button says', async () => {
    postOf = (path, body) => ({ screen: GOODS, bought: { price: body.price, count: body.count, sellers: 1 } });
    page.state.character.gold = 5000;
    await mount('goods', 'herb');
    await openOffer(1);
    for (const words of ['masz 7', '11 zł', '12,5 zł', 'Wystawia Zielarka', 'z 20']) assert.ok(says(dialog, words), words);
    assert.equal(field('market-pieces').value, '10');
    type(field('market-pieces'), 15);
    button(dialog, 'Kup 15 szt. za 165 zł').click();
    await settled();
    assert.deepEqual(posts(), [['buy', { offerId: 1, count: 15, price: 165, at: { at: 'goods', kind: 'herb', sort: 'name' } }]]);
    assert.equal(plain(page.toastBox.textContent), 'Kupione: Krwawnik ×15 za 165 zł.');
    assert.equal(dialog.open, false);
    // Never more than it has, and all of it for the price of the whole, which the window names
    // beside the price of one: the tile's own two.
    await openOffer(2);
    assert.ok(says(dialog, 'Cena za szt.12 zł') && says(dialog, 'Wszystkie 100 szt. kupisz za 1100 zł, czyli po 11 zł za sztukę.'));
    type(field('market-pieces'), 101);
    assert.ok(says(dialog, 'W tej ofercie jest 100 szt.') && disabled(by(dialog, 'data-market', 'buy-goods')));
    button(dialog, 'Wszystkie (100)').click();
    assert.ok(button(dialog, 'Kup 100 szt. za 1100 zł'));
  });

  test('more than the gold allows and more for no more gold are said', async () => {
    page.state.character.gold = 50;
    await mount('goods', 'herb');
    await openOffer(1);
    assert.equal(field('market-pieces').value, '4', 'at first as many as one can pay for');
    type(field('market-pieces'), 6);
    assert.ok(says(dialog, 'Brakuje Ci 16 zł.') && disabled(by(dialog, 'data-market', 'buy-goods')));
    button(dialog, 'Na ile Cię stać (4)').click();
    assert.ok(!disabled(by(dialog, 'data-market', 'buy-goods')));
    type(field('market-pieces'), '');
    assert.ok(says(dialog, 'Wpisz, ile sztuk kupujesz.'));
    page.state.character.gold = 5000;
    offers[2] = byPiece(2, 100, 12, 600);
    await openOffer(2);
    type(field('market-pieces'), 60);
    assert.ok(says(dialog, 'Za 600 zł kupisz nawet 100 szt.'));
  });

  test('one sold only as a whole, an auction, and one gone meanwhile', async () => {
    postOf = (path, body) => ({ screen: GOODS, bought: { price: body.price }, bid: { amount: body.amount } });
    page.state.character.gold = 5000;
    await mount('goods', 'herb');
    await openOffer(10);
    type(field('market-bid'), 45);
    button(dialog, 'Licytuj').click();
    await settled();
    await openOffer(9);
    assert.ok(says(dialog, '50 szt.') && !field('market-pieces'));
    button(dialog, /700 zł$/).click();
    await settled();
    assert.deepEqual(posts().map(([path, body]) => [path, body.offerId, body.amount ?? body.price]), [['bid', 10, 45], ['buy', 9, 700]]);
    delete offers[1];
    await openOffer(1);
    assert.equal(page.toastBox.textContent, 'Tej oferty już nie ma.');
    assert.equal(dialog.open, false);
  });

  test('anything by its name, the field staying while the answers change', async () => {
    screenOf = (asked) => ({ at: 'find', q: asked.q ?? '', cards: null, team: [], goods: asked.q === 'krw' ? [TILES[0]] : [], offers: asked.q === 'krw' ? [offer(5, { kind: 'item', item: ringItem(null, 'Krwawy Pierścień', 30) }, { power: null, equipBlock: 'wrong_class', wearers: [] })] : [], found: 1 });
    await mount('find');
    const input = by(container, 'id', 'market-find');
    type(input, 'krw');
    await new Promise((resolve) => setTimeout(resolve, 340));
    await settled();
    assert.equal(asks().at(-1).q, 'krw');
    assert.ok(says(container, 'Krwawnik') && says(container, 'dla innej klasy') && by(container, 'id', 'market-find') === input);
    type(input, 'zzz');
    await new Promise((resolve) => setTimeout(resolve, 340));
    await settled();
    assert.ok(says(container, 'Nikt nie wystawia teraz nic o takiej nazwie.'));
  });
});

const LOG = [
  { id: 1, event: 'sold', goods: { ...herb('yarrow', 'Krwawnik', 180) }, listed: 300, price: 2000, gold: 1980, many: true, with: null, at: Date.now() },
  { id: 2, event: 'bought', goods: herb('nettle', 'Pokrzywa', 5), price: 50, gold: null, with: 'Zielarka', at: Date.now() },
  { id: 3, event: 'lost', goods: herb('nettle', 'Pokrzywa', 5), price: 90, gold: 70, with: 'Handlarz', at: Date.now() },
  { id: 4, event: 'expired', goods: herb('nettle', 'Pokrzywa', 5), price: 0, gold: null, listed: 9, with: null, at: Date.now() },
];

describe('one\'s own trade', () => {
  const BAG = { at: 'sell', cards: null, numbers: NUMBERS, days: 30, items: [ringItem(41, 'Lisi Pierścień', 30, { price: 60, usual: { gold: 1400, count: 4 } })], stacks: [{ ...herb('yarrow', 'Krwawnik', 12), scrap: 2, usual: null }, { kind: 'card', key: 'wolf', name: 'Wilk', count: 2, busy: true, usual: null }] };
  const MINE = {
    at: 'mine',
    cards: null,
    numbers: { ...NUMBERS, open: 3 },
    trade: TRADE,
    bids: { bids: 2, outbid: 1 },
    parcels: [
      { id: 1, reason: 'sold', goods: { kind: 'gold', count: 32076 }, of: herb('yarrow', 'Krwawnik', 180), listed: 300 },
      { id: 2, reason: 'sold', goods: { kind: 'gold', count: 5 } },
      { id: 3, reason: 'returned', goods: herb('nettle', 'Pokrzywa', 40), relist: { startPrice: 900, buyNow: 900, piecePrice: 25, hours: 12 } },
      { id: 5, reason: 'returned', back: 'rest', goods: herb('yarrow', 'Krwawnik', 9), relist: { startPrice: null, buyNow: null, hours: 24 } },
      { id: 6, reason: 'returned', back: 'withdrawn', goods: { kind: 'item', item: ringItem(null, 'Pierścień Wilka', 30) } },
      { id: 4, reason: 'won', goods: { kind: 'item', item: ringItem(null, 'Pierścień Orła', 30) } },
    ],
    offers: [
      offer(21, herb('yarrow', 'Krwawnik', 120), { own: true, buyNow: 1400, pieces: { price: 12, listed: 300, takings: 2160 } }),
      offer(22, { kind: 'item', item: ringItem(null, 'Pierścień Bobra', 30) }, { own: true, fixed: false, buyNow: 900, bid: 500, bids: 3 }),
      offer(23, herb('nettle', 'Pokrzywa', 5), { own: true, buyNow: 60 }),
    ],
  };

  test('"Sprzedaję": the bag with what each thing goes for, by categories; a card in a match and a full market say why not', async () => {
    screenOf = (asked) => (asked.at === 'worth' ? { at: 'worth', days: 30, usual: null, cheapest: 9 } : BAG);
    await mount('sell');
    for (const words of ['Co wystawiasz?', 'Wszystko 3', 'Przedmioty 1', 'Zioła 1', '1400', 'Złota cena: za tyle zwykle sprzedają gracze.']) assert.ok(says(container, words), words);
    button(container, 'Zioła 1').click();
    assert.equal(all(container, (one) => one.classList.contains('mk-bag-tile')).length, 1);
    button(container, 'Wszystko 3').click();
    by(container, 'data-sell-pick', 'card:wolf').click();
    assert.equal(dialog.open, false);
    // A thing chosen goes up and the list of one's own offers follows.
    postOf = () => ({ screen: MINE });
    by(container, 'data-sell-pick', 'item:41').click();
    await settled();
    button(dialog, 'Wystaw').click();
    await settled();
    assert.deepEqual([posts()[0][0], posts()[0][1].itemId, posts()[0][1].at, opened], ['list', 41, { at: 'mine' }, ['swap #/osada/market/mine']]);
    // Opened from "Moje oferty", it goes back there.
    screenOf = (asked) => ({ worth: { at: 'worth', days: 30, usual: null, cheapest: 9 }, mine: MINE })[asked.at] ?? BAG;
    panel.go({ tab: 'mine', sub: null });
    await settled();
    panel.go({ tab: 'sell', sub: null });
    await settled();
    by(container, 'data-sell-pick', 'item:41').click();
    await settled();
    button(dialog, 'Wystaw').click();
    await settled();
    assert.equal(opened.at(-1), 'back #/osada/market/mine');
    panel.unmount();
    sent = [];
    dialog.open = false;
    screenOf = () => ({ ...BAG, numbers: { ...NUMBERS, open: 5 } });
    await mount('sell');
    by(container, 'data-sell-pick', 'item:41').click();
    await settled();
    assert.ok(says(container, 'Wszystkie miejsca zajęte') && dialog.open === false && /Masz już 5 ofert/.test(page.toastBox.textContent));
    panel.unmount();
    screenOf = () => ({ ...BAG, items: [], stacks: [] });
    await mount('sell');
    assert.ok(says(container, 'W plecaku nie ma nic do wystawienia.'));
  });

  test('"Sprzedaję": an item with its upgrade, its stars and its gem; its items by Tier too, the rest after them (two graczy, 25.12.2026)', async () => {
    const gem = { id: 'ruby', name: 'Rubin', color: '#d1435b' };
    const items = [ringItem(41, 'Lisi Pierścień', 30, { tier: 'Ranga II', classLevel: 10, upgrade: 10, stars: 2, gem }), ringItem(42, 'Pierścień Wilka', 30, { tier: 'Ranga X', classLevel: 200 })];
    screenOf = () => ({ ...BAG, items });
    await mount('sell');
    const marks = (id) => ['slot-level', 'slot-gem'].map((name) => all(by(container, 'data-sell-pick', `item:${id}`), (one) => one.classList.contains(name)).map((one) => one.textContent));
    assert.deepEqual([marks(41), marks(42)], [[['+10★2'], ['']], [[], []]]);
    assert.match(by(container, 'data-sell-pick', 'item:41').getAttribute('aria-label'), /Rubin/);
    const shown = () => all(container, (one) => one.classList.contains('mk-bag'))[0].children.map((one) => one.getAttribute('data-sell-pick') ?? one.textContent);
    const before = shown();
    assert.deepEqual(before.slice(0, 2), ['item:41', 'item:42']);
    button(container, 'Ranga').click();
    assert.deepEqual(shown(), ['Ranga X', 'item:42', 'Ranga II', 'item:41', 'Inne towary', ...before.slice(2)]);
    button(container, 'Najnowsze').click();
    assert.deepEqual(shown(), before);
  });

  test('"Moje oferty": what the gold is for, what came back, what stands and how it goes, the free places', async () => {
    screenOf = () => MINE;
    await mount('mine');
    const lines = rowsOf(container);
    assert.deepEqual(lines.slice(0, 6), ['Krwawniksprzedane 180 z 300 szt.32 076', 'Zapłata za sprzedażsprzedane5', 'Pokrzywa ×40nikt nie kupił', 'Krwawnik ×9reszta wróciła do Ciebie', 'Pierścień Wilkawycofane', 'Pierścień Orławygrana licytacja']);
    assert.match(lines[6], /^Krwawniksprzedane 180 z 300 szt\.12 za szt\./);
    assert.match(lines[7], /^Pierścień Bobranajwyższa oferta z 3 licytacji500/);
    assert.match(lines[8], /^Pokrzywa ×5jeszcze nikt nie kupił60/);
    for (const words of ['Wystawione: 3 z 5', 'Odbierz 32 081 zł', 'Wystaw coś jeszcze (wolne miejsca: 2)', 'przebito Cię']) assert.ok(says(container, words), words);
    button(container, /^\+Wystaw coś/).click();
    assert.deepEqual(opened, ['#/osada/market/sell']);
  });

  test('goods back go up again at the same price in one tap, or at another from their sheet; with no place left, neither', async () => {
    screenOf = (asked) => (asked.at === 'worth' ? { at: 'worth', days: 30, usual: null, cheapest: null } : MINE);
    postOf = () => ({ screen: MINE });
    await mount('mine');
    by(container, 'data-market', 'again').click();
    await settled();
    by(container, 'data-row', 'parcel:3').click();
    await settled();
    assert.equal(field('market-price').value, '25');
    type(field('market-price'), 30);
    by(dialog, 'data-sell', 'put-up').click();
    await settled();
    const [again, changed] = posts();
    assert.deepEqual([again[0], again[1].parcel, again[1].piecePrice, again[1].buyNow, again[1].hours], ['relist', 3, 25, 900, 12]);
    assert.deepEqual([changed[0], changed[1].parcel, changed[1].piecePrice, changed[1].hours], ['relist', 3, 30, 12]);
    // Goods of an offer too old to say its price: the sheet asks for one.
    all(container, (one) => one.getAttribute('data-market') === 'again')[1].click();
    await settled();
    assert.deepEqual([dialog.open, field('market-price').value, posts().length], [true, '', 2]);
    panel.unmount();
    screenOf = () => ({ ...MINE, numbers: { ...NUMBERS, limit: 3 } });
    await mount('mine');
    assert.ok(disabled(by(container, 'data-market', 'again')) && !says(container, 'wolne miejsca'));
  });

  test('an own offer: what it brought and taking it back, but not once someone bids', async () => {
    screenOf = () => MINE;
    postOf = () => ({ screen: MINE });
    await mount('mine');
    by(container, 'data-row', 'mine:21').click();
    for (const words of ['Sztuka: 12 zł · całość: 1400 zł', 'Sprzedane: 180 z 300 szt. za 2160 zł', 'to, co zostało: 120 szt.']) assert.ok(says(dialog, words), words);
    button(dialog, 'Wycofaj').click();
    await settled();
    assert.deepEqual([posts()[0][0], posts()[0][1].offerId, page.toastBox.textContent], ['cancel', 21, 'Oferta wycofana.']);
    by(container, 'data-row', 'mine:22').click();
    assert.ok(says(dialog, 'Ktoś licytuje, więc oferta zostaje do końca.') && says(dialog, '„Kup teraz”: 900 zł') && !button(dialog, 'Wycofaj'));
  });

  test('the bids, the history and the places', async () => {
    const bids = [offer(31, herb('yarrow', 'Krwawnik', 9), { fixed: false, buyNow: null, leading: true, bid: 300, myBid: 300 }), offer(32, { kind: 'item', item: ringItem(null, 'Pierścień Orła', 30) }, { fixed: false, buyNow: null, bid: 500, minBid: 525, myBid: 400 })];
    screenOf = (asked) => (asked.at === 'bids' ? { at: 'bids', cards: null, offers: bids, found: 2, team: [] } : MINE);
    await mount('mine');
    by(container, 'data-square', 'bids').click();
    await settled();
    // The outbid first, with what it takes to lead.
    assert.match(rowsOf(dialog)[0], /^Pierścień Orłaprzebito Cię · .+525Twoja: 400 zł$/);
    assert.match(rowsOf(dialog)[1], /^Krwawnik ×9prowadzisz · .+300$/);
    by(container, 'data-square', 'history').click();
    await settled();
    assert.deepEqual(untimed(dialog), ['Krwawniksprzedane 180 z 300 szt. · kilku graczy+1980', 'Pokrzywa ×5kupione · Zielarka−50', 'Pokrzywa ×5przegrana licytacja · wygrywa Handlarz · Twoja: 70 zł, wygrała 90 zł', 'Pokrzywa ×5wróciło bez kupca, reszta']);
    button(dialog, 'Kupione').click();
    assert.equal(rowsOf(dialog).length, 2);
    button(dialog, 'Sprzedane').click();
    assert.equal(rowsOf(dialog).length, 2);
    by(container, 'data-square', 'places').click();
    assert.ok(says(dialog, 'Naraz wystawisz 5 ofert.') && says(dialog, 'dziś 3 z 30 punktów.'));
  });

  test('"Kupcy": the goods of the day, the wandering trader and who he is', async () => {
    const stall = { at: 'merchants', team: [], merchant: { endsAt: Date.now() + HOUR, discount: 0.05, slower: 0.15, goods: [{ ...herb('yarrow', 'Krwawnik', 1), id: 'a', price: 20, left: 5 }, { ...herb('nettle', 'Pokrzywa', 1), id: 'b', price: 9, left: 0 }] }, wanderer: { startsAt: 0, endsAt: Date.now() + HOUR, goods: [{ id: 'w', price: 800, bought: false, item: ringItem(null, 'Pierścień Wędrowca', 30), wearers: ['me'], wearFrom: [] }] } };
    screenOf = () => stall;
    postOf = (path, body) => ({ screen: stall, bought: { name: 'Krwawnik', count: body.count, price: body.price } });
    await mount('merchants');
    for (const words of ['Dziś u Gościwita', 'Wędrowny handlarz']) assert.ok(says(container, words), words);
    by(container, 'data-stall', 'a').click();
    button(dialog, 'Kup za 20 zł').click();
    await settled();
    by(container, 'data-stall', 'w').click();
    button(dialog, 'Kup za 800 zł').click();
    await settled();
    assert.deepEqual(posts().map(([path, { at, ...body }]) => [path, body]), [['resident', { from: 'merchant', id: 'a', count: 1, price: 20 }], ['resident', { from: 'wanderer', id: 'w', price: 800 }]]);
    by(container, 'data-stall', 'b').click();
    assert.ok(says(dialog, 'Na dziś wykupione.'));
    by(container, 'data-market', 'about').click();
    for (const words of ['Przyjechał z karawaną.', 'Patrz i wybieraj.', 'ceny są niższe o 5%']) assert.ok(says(dialog, words), words);
    panel.unmount();
    screenOf = () => ({ ...stall, wanderer: { startsAt: Date.now() + HOUR, endsAt: 0, goods: null } });
    await mount('merchants');
    assert.ok(says(container, 'Przychodzi raz w tygodniu na jeden dzień.'));
  });

  test('a server that does not answer: said at first, and later the screen stays', async () => {
    const { fetch } = globalThis;
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'internal', message: 'Wystąpił błąd serwera.' } }), { status: 500 });
    await mount('mine');
    assert.ok(says(container, 'Wystąpił błąd serwera.'));
    globalThis.fetch = fetch;
  });
});

// A player's report on 0.8.66 (23.12.2026): „Nie aktualizuje się widok ilości
// ofert w Kupuję w Targowisku. W głównym widoku Kupuję jest np. Karty ofert 3, a
// po kliknięciu w Karty są tylko 2 oferty”. A square says how many lines or
// tiles a tap on it lists (the server counts them: market-counts.test.js), and
// the page asks for them each time it comes on show.
describe('the numbers on the squares of "Kupuję"', () => {
  const CARD = (id, key, name, count) => ({ id, goods: { kind: 'card', key, name, count }, from: 50, bid: false, whole: false, seller: 'Zielarka' });
  const BUY = (more = {}) => ({
    at: 'buy',
    offers: 20,
    better: 0,
    auctions: 6,
    items: 12,
    slots: [{ id: 'head', base: 'helmet', offers: 7, near: 0, better: 0 }, { id: 'ring', base: 'ring', offers: 5, near: 3, better: 0 }],
    kinds: [{ id: 'herb', offers: 5, goods: 5 }, { id: 'card', offers: 3, goods: 3 }, { id: 'potion', offers: 0, goods: 0 }],
    best: [],
    ...more,
  });
  const CARDS = (goods) => ({ at: 'goods', kind: 'card', goods, found: goods.length, page: 48, counts: { rarities: {} }, view: { sort: 'name', rarity: null }, cards: null });
  const THREE = [CARD(1, 'likho', 'Licho', 3), CARD(2, 'likho', 'Licho', 2), CARD(3, 'wisp', 'Błędny ognik', 1)];
  const value = (id) => plain(by(container, 'data-square', id).find((node) => node.classList.contains('ex-square-value'))[0].textContent);
  const off = (id) => by(container, 'data-square', id).classList.contains('mk-square--off');
  const tiles = () => all(container, (one) => one.classList.contains('mk-good-tile')).length;
  const go = async (tab, sub = null) => {
    panel.go({ tab, sub });
    await settled();
  };

  test('the report: three offers of two cards are "ofert: 3" on the square, and three tiles after the tap', async () => {
    screenOf = (asked) => (asked.at === 'goods' ? CARDS(THREE) : BUY());
    await mount('buy');
    assert.deepEqual([value('card'), value('herb'), value('potion'), off('card'), off('potion')], ['ofert: 3', 'ofert: 5', 'ofert: 0', false, true]);
    await go('goods', 'card');
    assert.equal(tiles(), 3);
  });

  test('a place of the gear says what its list opens with: "Dla mnie", and all of the place once "Wszystkie" was asked for there', async () => {
    const RING = offer(1, { kind: 'item', item: ringItem(null, 'Pierścień Lisa', 40) }, { power: { item: 60, change: -5 } });
    screenOf = (asked) => (asked.at === 'items' ? ITEMS(asked.fit === 'all' ? [RING, RING, RING, RING, RING].map((one, index) => ({ ...one, id: index + 1 })) : [RING, RING, RING].map((one, index) => ({ ...one, id: index + 1 })), { counts: { all: 5, better: 0, rarities: {}, tiers: {} }, view: { fit: asked.fit, who: 'me', way: null, tier: null, rarity: null } }) : BUY());
    await mount('buy');
    // Seven helmets stand, none for the character: nothing on the square, as in the list.
    assert.deepEqual([value('head'), off('head'), value('ring'), off('ring')], ['ofert: 0', true, 'ofert: 3', false]);
    await go('items', 'ring');
    assert.equal(rowsOf(container).length, 3);
    button(container, 'Wszystkie').click();
    await settled();
    assert.equal(rowsOf(container).length, 5);
    // The lists of the places now open on all of them, and the squares say so.
    await go('buy');
    assert.deepEqual([value('head'), off('head'), value('ring')], ['ofert: 7', false, 'ofert: 5']);
    await go('items', 'ring');
    assert.deepEqual([asks().at(-1).fit, rowsOf(container).length], ['all', 5]);
    // What is better is counted the same on the square and over the list.
    screenOf = (asked) => (asked.at === 'items' ? ITEMS([RING], { counts: { all: 5, better: 2, rarities: {}, tiers: {} } }) : BUY({ better: 2, slots: [{ id: 'head', base: 'helmet', offers: 7, near: 0, better: 0 }, { id: 'ring', base: 'ring', offers: 5, near: 3, better: 2 }] }));
    await go('buy');
    assert.deepEqual([value('ring'), by(container, 'data-square', 'ring').classList.contains('mk-square--good')], ['lepsze: 2', true]);
    await go('items', 'ring');
    assert.ok(says(container, 'lepsze niż Twoje: 2'));
  });

  test('each time "Kupuję" comes on show it is asked anew: back from a page, after a purchase with nothing of before shown, and when the tab is on show again', async () => {
    let cards = THREE;
    screenOf = (asked) => (asked.at === 'goods' ? CARDS(cards) : asked.at === 'offer' ? { at: 'offer', offer: offer(1, cards[0].goods, { buyNow: 150, pieces: { price: 50, listed: 3 } }), have: 0, usual: null, days: 30 } : BUY({ kinds: [{ id: 'card', offers: cards.length, goods: cards.length }] }));
    const buys = () => asks().filter((one) => one.at === 'buy').length;
    await mount('buy');
    assert.deepEqual([value('card'), buys()], ['ofert: 3', 1]);
    // Someone bought the last "Błędny ognik" meanwhile.
    cards = THREE.slice(0, 2);
    await go('goods', 'card');
    assert.equal(tiles(), 2);
    await go('buy');
    assert.deepEqual([value('card'), buys()], ['ofert: 2', 2]);
    // The character buys the rest: the next "Kupuję" waits for the server, with no number of before.
    await go('goods', 'card');
    by(container, 'data-offer', '1').click();
    await settled();
    cards = [];
    postOf = (path, body) => ({ screen: CARDS(cards), bought: { price: body.price, count: body.count, sellers: 1 } });
    button(dialog, /^Kup 3 szt\. za/).click();
    await settled();
    assert.deepEqual([posts().length, tiles()], [1, 0]);
    panel.go({ tab: 'buy', sub: null });
    assert.ok(says(container, 'Wczytywanie Targowiska…') && !by(container, 'data-square', 'card'));
    await settled();
    assert.deepEqual([value('card'), off('card'), buys()], ['ofert: 0', true, 3]);
    // The tab, or the app, on show again after a while: asked anew; hidden, or once the Targowisko is left, not.
    cards = THREE;
    const visible = (state_) => {
      globalThis.document.visibilityState = state_;
      for (const one of listeners.filter((entry) => entry.type === 'visibilitychange')) one.listener();
    };
    visible('hidden');
    await settled();
    assert.equal(buys(), 3);
    visible('visible');
    await settled();
    assert.deepEqual([value('card'), buys()], ['ofert: 3', 4]);
    panel.unmount();
    visible('visible');
    await settled();
    assert.equal(buys(), 4);
  });

  test('an answer to a purchase that comes after its page was left: the page on show is asked anew, not left waiting', async () => {
    let cards = THREE;
    let answer;
    screenOf = (asked) => (asked.at === 'goods' ? CARDS(cards) : asked.at === 'offer' ? { at: 'offer', offer: offer(1, cards[0].goods, { buyNow: 150, pieces: { price: 50, listed: 3 } }), have: 0, usual: null, days: 30 } : BUY({ kinds: [{ id: 'card', offers: cards.length, goods: cards.length }] }));
    postOf = (path, body) => new Promise((resolve) => (answer = () => resolve({ screen: CARDS(cards), bought: { price: body.price, count: body.count, sellers: 1 } })));
    await mount('goods', 'card');
    by(container, 'data-offer', '1').click();
    await settled();
    button(dialog, /^Kup 3 szt\. za/).click();
    await settled();
    // The answer is on its way; the player goes back to "Kupuję", which shows.
    await go('buy');
    assert.equal(value('card'), 'ofert: 3');
    cards = THREE.slice(1);
    answer();
    await settled();
    await settled();
    assert.ok(!says(container, 'Wczytywanie Targowiska…'));
    assert.equal(value('card'), 'ofert: 2');
  });
});

