// The sheet goods go up from (sellSheet in src/client/market-sell.js), on just
// enough of a page (helpers/narrator-page.js). First from the bag's cards,
// "Wystaw na Targowisku" (a player's proposal passed on by the author,
// 27.11.2026: „brak możliwości wystawienia przedmiotu bezpośrednio z menu
// plecaka”): an item's card has the button by "Sprzedaj"; a stack's starts at
// the pieces chosen on it. No button before the Osada opens, on a worn item's
// card nor on a report's copy; with every offer the character may have open,
// the button is disabled with why. DECISIONS.md, „Wystaw z plecaka”. Then what
// the sheet says and sends (the author, 22.12.2026, 3173 and 3175): what the
// thing is worth, the price filled in with it, the three ways to sell, and
// goods back from an offer (`again`). DECISIONS.md, „Targowisko od nowa”.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let itemSheet;
let materialSheet;
let bagListing;
let sellSheet;
let setCards;
let dialog;
// What the page asked the server, and how the server answers a listing.
let sent = [];
let listedAnswer;

// The Targowisko's numbers in the character's view (bagMarket on the server).
const MARKET = { fee: 0.01, hours: 24, usualHours: 24, minHours: 1, maxPrice: 100000000, limit: 5, open: 0 };
const AMULET = { id: 41, base: 'amulet', name: 'Lisi Amulet', slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', price: 60, properties: ['Wola +2'], lines: [] };
// What the server says a thing is worth (at=worth, market-pages.js): the material
// sold lately, nothing else, unless a test says more.
const NOTHING = { days: 30, usual: null, cheapest: null };
const SOLD = { days: 30, usual: { gold: 15, count: 3 }, cheapest: 14 };
let worthOf;
const MATERIAL = { key: 'tick-shell:common', materialId: 'tick-shell', name: 'Pancerz kleszcza', label: 'pancerz kleszcza', rarity: 'common', rarityName: 'pospolity', color: '#999', count: 12, part: 'Ścinki', price: 10 };

function character({ market = MARKET, bag = [AMULET], equipment = {} } = {}) {
  return {
    id: 7,
    name: 'Kramarka',
    level: 30,
    classLevel: 30,
    classId: 'warrior',
    features: [],
    tutorial: null,
    activity: null,
    settlementOpen: market !== null,
    market,
    bag,
    equipment: { amulet: null, ...equipment },
    stats: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [MATERIAL], parts: [] },
    camp: { buildings: [] },
    professions: null,
    herbStack: 20,
  };
}

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, rarities: [], materials: [{ id: 'tick-shell', name: 'Pancerz kleszcza', description: 'Twarda skorupka.' }], slots: [] };
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const answer =
      String(path) === '/api/market/list'
        ? listedAnswer(body)
        : String(path).startsWith('/api/market/screen?at=worth')
          ? { screen: { at: 'worth', ...worthOf(new URLSearchParams(String(path).split('?')[1])) } }
          : String(path).includes('/preview')
            ? { changes: {}, verdict: 'same' }
            : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ itemSheet } = await import('../src/client/screens/character.js'));
  ({ materialSheet } = await import('../src/client/craft-table.js'));
  ({ setCards } = await import('../src/client/screens/market.js'));
  ({ bagListing, sellSheet } = await import('../src/client/market-sell.js'));
});

beforeEach(() => {
  sent = [];
  worthOf = (asked) => (asked.get('key') === 'tick-shell:common' ? SOLD : NOTHING);
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  // The server takes the goods and counts the offer.
  listedAnswer = (body) => ({
    screen: { at: 'home' },
    character: {
      ...state.character,
      bag: state.character.bag.filter((item) => item.id !== body.itemId),
      market: { ...state.character.market, open: state.character.market.open + 1 },
      serverTime: Date.now(),
    },
  });
});

const inSheet = (match) => dialog.find(match);
const buttonNamed = (text) => inSheet((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const listButton = () => buttonNamed('Wystaw na Targowisku');
const saidIn = (text) => dialog.textContent.replace(/\s+/g, ' ').includes(text);
const field = (id) => inSheet((node) => node.getAttribute('id') === id)[0];
const listings = () => sent.filter((one) => one.path === '/api/market/list').map((one) => one.body);
const HOME = { at: 'home' };
const texts = (className) => inSheet((node) => node.classList.contains(className)).map((node) => node.textContent);
const type = (id, value) => {
  field(id).value = String(value);
  field(id).dispatchEvent(new Event('input'));
};
const choose = (way) => inSheet((node) => node.getAttribute('data-way') === way)[0].click();
const putUp = () => inSheet((node) => node.getAttribute('data-sell') === 'put-up')[0];
// A message with the numbers' spaces as they are shown.
const spaced = (text) => text.replace(/\s/g, ' ');

describe("the bag's „Wystaw na Targowisku” on the page", () => {
  test("an item's card has the button by „Sprzedaj”, and it opens the sheet with the item chosen; „Wystaw” puts it up and the bag shows the server's answer", async () => {
    state.character = character();
    itemSheet(AMULET, { equipped: false });
    await settled();
    const button = listButton();
    assert.ok(button, 'Wystaw na Targowisku');
    assert.equal(button.getAttribute('disabled'), null);
    // Between "Sprzedaj za … złota" and the row of "Wyrzuć" and "Załóż".
    const body = dialog.children[0].children;
    const at = (node) => body.findIndex((one) => one === node || one.contains(node));
    assert.equal(at(button), at(buttonNamed('Sprzedaj za 60 złota')) + 1);
    assert.equal(at(button) + 1, at(buttonNamed('Wyrzuć')));
    button.click();
    await settled();
    assert.deepEqual(texts('item-title'), ['Lisi Amulet']);
    assert.ok(saidIn('U złomiarza60 zł') && saidIn('W ostatnich 30 dniach nikt nie sprzedał podobnego przedmiotu.'));
    assert.equal(field('market-count'), undefined);
    choose('auction');
    type('market-price', 500);
    assert.ok(saidIn('Dostaniesz co najmniej 495 zł, już po opłacie 1%.'));
    putUp().click();
    await settled();
    assert.deepEqual(listings(), [{ kind: 'item', itemId: 41, startPrice: 500, buyNow: null, hours: 24, at: HOME }]);
    assert.equal(dialog.open, false);
    assert.equal(page.toastBox.textContent, 'Wystawione na Targowisku.');
    assert.deepEqual(state.character.bag, []);
    assert.equal(state.character.market.open, 1);
  });

  test('with every offer the character may have open, the button is disabled and says why', async () => {
    state.character = character({ market: { ...MARKET, open: 5 } });
    itemSheet(AMULET, { equipped: false });
    await settled();
    assert.equal(listButton().getAttribute('disabled'), '');
    assert.ok(texts('muted').includes('Masz już 5 ofert na Targowisku. Wystawisz więcej, gdy któraś się skończy.'));
    // One more place with the Kompania Kupców: open again.
    state.character = character({ market: { ...MARKET, open: 5, limit: 6 } });
    itemSheet(AMULET, { equipped: false });
    await settled();
    assert.equal(listButton().getAttribute('disabled'), null);
    assert.ok(!texts('muted').some((text) => text.startsWith('Masz już')));
  });

  test('no button before the Osada opens, on a worn item\'s card, nor on an item no longer in the bag', async () => {
    state.character = character({ market: null });
    itemSheet(AMULET, { equipped: false });
    await settled();
    assert.equal(listButton(), undefined);
    assert.ok(buttonNamed('Sprzedaj za 60 złota'));
    // Worn: "Zdejmij" alone, as without "Sprzedaj" and "Wyrzuć".
    state.character = character({ bag: [], equipment: { amulet: AMULET } });
    itemSheet(AMULET, { equipped: true });
    await settled();
    assert.equal(listButton(), undefined);
    assert.ok(buttonNamed('Zdejmij'));
    // A report's copy has no id; an item gone from the bag is not there.
    state.character = character({ bag: [] });
    itemSheet({ ...AMULET, id: undefined }, { equipped: false });
    await settled();
    assert.equal(listButton(), undefined);
    itemSheet(AMULET, { equipped: false });
    await settled();
    assert.equal(listButton(), undefined);
  });

  test("a material's card starts the sheet at the pieces chosen on it, and puts up as many as the count says", async () => {
    state.character = character();
    materialSheet(MATERIAL);
    await settled();
    // Three pieces chosen with "+".
    const more = inSheet((node) => node.getAttribute('aria-label') === 'Więcej')[0];
    more.click();
    more.click();
    listButton().click();
    await settled();
    assert.deepEqual(texts('item-title'), ['Pancerz kleszcza']);
    // What it goes for, first: lately, now and at the scrapper's.
    for (const words of ['masz 12', 'Zwykle za szt.15 zł', 'Najtaniej teraz14 zł', 'U złomiarza10 zł', 'W 30 dni sprzedano 3 szt.']) assert.ok(saidIn(words), words);
    assert.deepEqual([field('market-count').value, field('market-count').getAttribute('max'), field('market-price').value], ['3', '12', '15']);
    putUp().click();
    await settled();
    assert.deepEqual(listings(), [{ kind: 'material', key: 'tick-shell:common', count: 3, piecePrice: 15, buyNow: null, hours: 24, at: HOME }]);
    assert.equal(dialog.open, false);
  });

  test('the other stacks of the bag go up by their kind and key; a part, with no count on its card, starts at all of it', async () => {
    state.character = character();
    for (const [goods, pieces, expected] of [
      [{ kind: 'herb', key: 'comfrey', name: 'Żywokost', count: 40, scrap: 2 }, 5, 5],
      [{ kind: 'potion', key: 'lesser-healing', name: 'Mniejsza mikstura leczenia', count: 7, scrap: 9 }, 1, 1],
      [{ kind: 'mineral', key: 'ruby', name: 'Rubin', count: 3, scrap: 16 }, 9, 3],
      [{ kind: 'pantry', key: 'roach', name: 'Płoć', count: 12, scrap: 4 }, 2, 2],
      [{ kind: 'part', key: 'scraps', name: 'Ścinki', count: 25 }, undefined, 25],
    ]) {
      const [, button] = bagListing(goods, pieces === undefined ? undefined : () => pieces);
      button.click();
      await settled();
      assert.equal(field('market-count').value, String(expected), goods.kind);
      // The innkeeper buys the Spiżarnia's goods, the scrapper the others;
      // nobody the parts.
      assert.ok(saidIn(goods.kind === 'pantry' ? 'U karczmarza4 zł' : `U złomiarza${goods.scrap ? `${goods.scrap} zł` : '—'}`), goods.kind);
      assert.ok(saidIn('W ostatnich 30 dniach nikt tego nie sprzedał.'), goods.kind);
      choose('fixed');
      type('market-price', 10);
      sent = [];
      putUp().click();
      await settled();
      assert.deepEqual(listings(), [{ kind: goods.kind, key: goods.key, count: expected, startPrice: 10, buyNow: 10, hours: 24, at: HOME }], goods.kind);
    }
  });

  test('a price left out or wrong is said, and nothing goes to the server; without an answer of what it is worth the sheet opens all the same', async () => {
    worthOf = () => {
      throw new Error('no answer');
    };
    state.character = character();
    itemSheet(AMULET, { equipped: false });
    await settled();
    listButton().click();
    await settled();
    choose('fixed');
    assert.equal(field('market-price').value, '');
    putUp().click();
    assert.equal(spaced(page.toastBox.textContent), 'Cena (zł): wpisz od 1 do 100 000 000.');
    assert.equal(dialog.open, true);
    assert.deepEqual(listings(), []);
  });
});

// The sheet itself: the ways, what each asks for, says and sends.
describe('the ways to sell, on the page', () => {
  // The row of a field or a line, hidden or not.
  const seen = (from) => {
    for (let node = from; node; node = node.parentNode) if (node.hidden || (node.getAttribute?.('hidden') ?? null) !== null) return false;
    return true;
  };
  const shown = (id) => seen(field(id));
  const fold = (id) => inSheet((node) => node.getAttribute('data-sell-fold') === id)[0];
  const HERBS = { kind: 'herb', key: 'yarrow', name: 'Krwawnik', count: 500, scrap: 2 };
  const ITEM = { kind: 'item', item: AMULET, itemId: 41, name: 'Lisi Amulet', count: 1, scrap: 60 };
  const open = async (goods, options = {}) => {
    const sends = [];
    state.character = character();
    await sellSheet(goods, MARKET, { send: (button, body) => sends.push(body), ...options });
    return sends;
  };

  test("an item: one price or an auction, the price of what is like it filled in, and what is above or under it", async () => {
    worthOf = () => ({ days: 30, usual: { gold: 900, count: 4, from: 24, to: 36 }, cheapest: 700 });
    const sends = await open(ITEM);
    assert.ok(saidIn('W 30 dni sprzedano 4 podobne przedmioty (rzadki, poz. 24–36).') && saidIn('Podobne zwykle900 zł'));
    assert.equal(inSheet((node) => node.getAttribute('data-way') === 'pieces').length, 0);
    choose('fixed');
    assert.deepEqual([field('market-price').value, shown('market-buy-now')], ['900', false]);
    assert.ok(saidIn('tyle co zwykle') && saidIn('Dostaniesz 891 zł, już po opłacie 1%.'));
    type('market-price', 1800);
    assert.ok(saidIn('o 100% drożej niż zwykle'));
    type('market-price', 450);
    assert.ok(saidIn('o 50% taniej niż zwykle'));
    putUp().click();
    choose('auction');
    assert.ok(shown('market-buy-now') && saidIn('Kupuje ten, kto da najwięcej do końca czasu.'));
    // What was typed stays when the way changes.
    assert.equal(field('market-price').value, '450');
    type('market-buy-now', 2000);
    putUp().click();
    assert.deepEqual(sends, [
      { kind: 'item', itemId: 41, startPrice: 450, buyNow: 450, hours: 24 },
      { kind: 'item', itemId: 41, startPrice: 450, buyNow: 2000, hours: 24 },
    ]);
  });

  test('the picture at the top opens the card of the thing, and „Wróć” gives the sheet back with what was typed', async () => {
    const picture = () => inSheet((node) => node.tagName === 'BUTTON' && node.classList.contains('item-art--open'))[0];
    const back = () => buttonNamed('Wróć');
    const { fetch } = globalThis;
    globalThis.fetch = async (path, options) =>
      String(path).startsWith('/api/goods/card') ? new Response(JSON.stringify({ goods: { ...HERBS, description: 'Zatrzymuje krew.' } }), { status: 200 }) : fetch(path, options);
    try {
      await open(HERBS, { pieces: 40 });
      choose('pieces');
      type('market-price', 7);
      assert.equal(picture().getAttribute('aria-label'), 'Krwawnik: szczegóły');
      picture().click();
      await new Promise((resolve) => setTimeout(resolve, 20));
      assert.ok(saidIn('Zatrzymuje krew.') && !field('market-price') && back());
      back().click();
      assert.deepEqual([field('market-price').value, field('market-count').value, back()], ['7', '40', undefined]);
      // An item of the bag opens its own card.
      await open(ITEM);
      picture().click();
      assert.ok(saidIn('Lisi Amulet') && !field('market-price') && back());
      back().click();
      assert.ok(field('market-price'));
    } finally {
      globalThis.fetch = fetch;
    }
  });

  test('too few like it sold to tell: the cheapest that stands now is filled in', async () => {
    worthOf = () => ({ days: 30, usual: { gold: 5000, count: 1, from: 24, to: 36 }, cheapest: 700 });
    await open(ITEM);
    assert.equal(field('market-price').value, '700');
  });

  test('a stack by the piece: the price of one, all of it cheaper a tap away, and all of it within the highest price', async () => {
    const sends = await open(HERBS);
    choose('pieces');
    assert.deepEqual([shown('market-price'), shown('market-whole'), shown('market-buy-now')], [true, false, false]);
    type('market-price', 12);
    assert.ok(saidIn('Dostaniesz 5940 zł, gdy sprzeda się wszystko (po opłacie 1%).'));
    putUp().click();
    fold('whole').click();
    assert.ok(shown('market-whole'));
    type('market-whole', 5000);
    assert.ok(saidIn('W całości sztuka wychodzi po 10 zł.'));
    putUp().click();
    assert.deepEqual(sends, [
      { kind: 'herb', key: 'yarrow', count: 500, piecePrice: 12, buyNow: null, hours: 24 },
      { kind: 'herb', key: 'yarrow', count: 500, piecePrice: 12, buyNow: 5000, hours: 24 },
    ]);
    // Pieces cheaper than the whole: a word, no refusal.
    type('market-whole', 9000);
    assert.ok(saidIn('Osobno wszystkie sztuki kosztują 6000 zł, czyli mniej niż całość.'));
    type('market-price', 1000000);
    putUp().click();
    assert.match(spaced(page.toastBox.textContent), /^Wszystkie sztuki razem mogą kosztować najwyżej 100 000 000 zł\./);
    assert.equal(sends.length, 2);
  });

  test('the price follows the count and the way until it is typed; one piece alone sells as a whole; none and too many wait', async () => {
    worthOf = () => ({ days: 30, usual: { gold: 12.4, count: 900 }, cheapest: null });
    const sends = await open(HERBS);
    choose('pieces');
    assert.equal(field('market-price').value, '12');
    choose('fixed');
    assert.equal(field('market-price').value, '6200');
    type('market-count', 100);
    assert.equal(field('market-price').value, '1240');
    type('market-count', '');
    assert.equal(putUp().disabled, true);
    type('market-count', 501);
    assert.equal(putUp().disabled, true);
    choose('pieces');
    type('market-count', 1);
    assert.ok(!putUp().disabled && saidIn('Jedna osoba kupuje wszystko od razu.') && !seen(fold('whole')));
    putUp().click();
    assert.deepEqual(sends, [{ kind: 'herb', key: 'yarrow', count: 1, startPrice: 12, buyNow: 12, hours: 24 }]);
  });

  test('the copies of a card in a deck leave it only when all of them go', async () => {
    setCards({ texts: { putDeck: 'Talia {deck} straci tę kartę.', putDecks: 'Talie {decks} stracą tę kartę.' } });
    await open({ kind: 'card', key: 'wolf', name: 'Wilk', count: 3, decks: ['Leśna'] });
    const warned = () => inSheet((node) => node.classList.contains('warn-text')).filter(seen).map((node) => node.textContent);
    assert.deepEqual(warned(), ['Talia Leśna straci tę kartę.']);
    type('market-count', 2);
    assert.deepEqual(warned(), []);
  });

  // Goods back without a buyer: whole, with the way, the prices and the hours
  // of their offer (the author's screenshot, 14.12.2026: „Cannot read properties
  // of null (reading 'read')” under "Wystaw" for twenty potions).
  test('goods back from an offer: how it was sold, its prices and hours, and no count to choose', async () => {
    const potions = await open({ kind: 'potion', key: 'common-healing', name: 'Zwykła mikstura leczenia', count: 20, scrap: 21 }, { again: { startPrice: 4000, buyNow: 6000, hours: 24 } });
    assert.deepEqual([field('market-count'), field('market-price').value, field('market-buy-now').value], [undefined, '4000', '6000']);
    assert.ok(saidIn('20 szt.'));
    putUp().click();
    assert.deepEqual(potions, [{ kind: 'potion', key: 'common-healing', count: 20, startPrice: 4000, buyNow: 6000, hours: 24 }]);
    const item = await open(ITEM, { again: { startPrice: 120, buyNow: null, hours: 6 } });
    assert.deepEqual([field('market-price').value, field('market-buy-now').value], ['120', '']);
    putUp().click();
    assert.deepEqual(item, [{ kind: 'item', itemId: 41, startPrice: 120, buyNow: null, hours: 6 }]);
    const pieces = await open({ ...HERBS, count: 200 }, { again: { startPrice: 2000, buyNow: 2000, piecePrice: 12, hours: 10 } });
    assert.deepEqual([field('market-price').value, field('market-whole').value, shown('market-whole')], ['12', '2000', true]);
    putUp().click();
    assert.deepEqual(pieces, [{ kind: 'herb', key: 'yarrow', count: 200, piecePrice: 12, buyNow: 2000, hours: 10 }]);
    const fixed = await open({ ...HERBS, count: 1 }, { again: { startPrice: 12, buyNow: 12, hours: 24 } });
    assert.ok(shown('market-price') && !shown('market-buy-now'));
    putUp().click();
    assert.deepEqual(fixed, [{ kind: 'herb', key: 'yarrow', count: 1, startPrice: 12, buyNow: 12, hours: 24 }]);
  });
});
