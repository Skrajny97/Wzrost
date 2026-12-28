// The Wymiana's screen as the bag (#417, the author, 17.12.2026: „ogólnie
// trzeba wygodniejszą ładniejszą wymianę między postaciami zrobić”), on just
// enough of a page (helpers/narrator-page.js): both offers are tiles as in
// the bag, the gold over them; a tile of the other's offer opens its card,
// with why the character could not wear or use it yet. "Dodaj do oferty"
// puts the offer together on the screen itself, not in a sheet: the gold,
// the bag's pockets, an item picked with a tap, a stack's count on the
// merchants' slider; "Zapisz ofertę" sends it whole, as the server takes it
// (src/server/trades.js, setOffer), and "Anuluj" leaves it as saved. The
// other's change meanwhile does not throw the player out of it.
// DECISIONS.md, „Wymiana jak Plecak (#417)”.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let mountTrade;
let dialog;
// What the page asked the server, and the trade the server has.
let sent = [];
let current;

const AMULET = { id: 41, base: 'amulet', name: 'Lisi Amulet', slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', price: 60, properties: ['Wola +2'], lines: [] };
const STAFF = { id: 52, base: 'staff', name: 'Kostur Burzy', slot: 'weapon', slotName: 'Broń', level: 30, rarity: 'epic', rarityName: 'epicki', color: '#a35bd6', price: 90, properties: [], lines: [], classIds: ['mage'] };
const BOUND = { id: 63, base: 'ring', name: 'Pierścień Rodu', slot: 'ring', slotName: 'Pierścień', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', price: 40, properties: [], lines: [], bound: true };
// The other's item, for a mage only.
const WAND = { id: 90, base: 'wand', name: 'Różdżka Iskier', slot: 'weapon', slotName: 'Broń', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', price: 70, properties: [], lines: [], classIds: ['mage'] };
const COMFREY = { id: 'comfrey', name: 'Żywokost' };

const offer = (parts = {}) => ({ gold: 0, items: [], herbs: [], potions: [], materials: [], parts: [], minerals: [], resources: [], pantry: [], scrolls: [], ...parts });
const trade = (parts = {}) => ({ id: 5, state: 'open', version: 3, proposer: true, other: { id: 8, name: 'Jaromir', online: true }, mine: offer(), theirs: offer(), lockedBy: null, endsAt: Date.now() + 600000, ...parts });

function character({ bag = [AMULET, STAFF, BOUND] } = {}) {
  return {
    id: 7,
    name: 'Bogumiła',
    level: 30,
    classLevel: 30,
    classId: 'warrior',
    features: [],
    tutorial: null,
    activity: null,
    gold: 1000,
    resources: { wood: 15 },
    bag,
    equipment: {},
    stats: [],
    herbs: [{ ...COMFREY, count: 12 }],
    potions: [],
    minerals: [],
    pantry: [],
    scrollGoods: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] },
    camp: { buildings: [] },
    professions: null,
  };
}

// The offer as the server shows it after a save: the items from the bag,
// the herbs with their names.
const saved = (raw) =>
  offer({
    gold: raw.gold,
    items: raw.items.map((id) => state.character.bag.find((item) => item.id === id)),
    herbs: Object.entries(raw.herbs).map(([id, count]) => ({ id, name: COMFREY.name, count })),
  });

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = {
    ...state.content,
    rarities: [],
    slots: [],
    materials: [],
    resources: [{ id: 'wood', name: 'Drewno', genitive: 'drewna' }],
    community: { trade: { maxItems: 10 } },
  };
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    // What a thing gives (src/server/chest.js, getGoodsCard).
    if (String(path).startsWith('/api/goods/card')) return new Response(JSON.stringify({ goods: { kind: 'pantry', key: 'x', count: 1, name: 'x', group: 'dish', description: 'Opis rzeczy.', bonus: '+15% materiałów' } }), { status: 200 });
    if (String(path) === '/api/trade/offer') current = { ...current, version: current.version + 1, mine: saved(body.offer) };
    return new Response(JSON.stringify(String(path).startsWith('/api/trade') ? { trade: current } : {}), { status: 200 });
  };
  ({ mountTrade } = await import('../src/client/screens/trade.js'));
});

beforeEach(() => {
  sent = [];
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  state.content.community.trade.maxItems = 10;
  state.character = character();
});

// The screen in a container of its own, once the trade has come.
let container;
async function mount() {
  container = globalThis.document.createElement('div');
  const screen = mountTrade(container, { backHash: '#/spolecznosc' });
  await settled();
  return screen;
}

const withClass = (name) => (node) => node.classList.contains(name);
const inScreen = (match) => container.find(match);
const buttonIn = (root, text) => root.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const texts = (root, name) => root.find(withClass(name)).map((node) => node.textContent);
const offers = () => inScreen(withClass('trade-offer'));
const tilesOf = (offerCard) => offerCard.find(withClass('trade-grid'))[0].children.map((li) => li.children[0]);
// The tiles of the pocket shown while the offer is put together.
const picks = () => inScreen(withClass('trade-picks'))[0].children.map((li) => li.children[0]);
const pocket = (label) => inScreen((node) => node.classList.contains('bag-pocket') && node.getAttribute('aria-label') === label)[0];
const summary = () => texts(container, 'sale-bar-sum')[0];
const goldField = () => inScreen((node) => node.getAttribute('id') === 'trade-gold')[0];

describe('the Wymiana as the bag (#417)', () => {
  test("both offers are tiles under their gold; a tile of the other's offer opens its card with why the character could not wear it, and the buttons stand in the bar", async () => {
    current = trade({
      mine: offer({ gold: 120, items: [AMULET], herbs: [{ ...COMFREY, count: 5 }] }),
      theirs: offer({ items: [WAND], potions: [{ id: 'storm-tonic', name: 'Wywar Burzy', count: 2, level: 60, usable: false }] }),
    });
    const screen = await mount();
    const [mine, theirs] = offers();
    assert.deepEqual(offers().map((card) => texts(card, 'card-title')[0]), ['Twoja oferta', 'Oferta: Jaromir']);
    assert.deepEqual(texts(mine, 'trade-gold'), ['120 złota']);
    assert.deepEqual(texts(theirs, 'trade-gold'), []);
    // The item on its rarity, then the herb with its count.
    assert.deepEqual(
      tilesOf(mine).map((tile) => tile.getAttribute('aria-label').split(',')[0]),
      ['Lisi Amulet', 'Żywokost'],
    );
    assert.deepEqual(texts(tilesOf(mine)[1], 'slot-level'), ['5']);
    assert.equal(buttonIn(mine, 'Zmień ofertę') !== undefined, true);
    assert.equal(buttonIn(theirs, 'Zmień ofertę'), undefined);
    // Said once under the other's offer, and on the item's card why.
    assert.deepEqual(texts(theirs, 'trade-note'), ['Nie każdy przedmiot z tej oferty założysz od razu. Stuknij go, żeby zobaczyć dlaczego.']);
    tilesOf(theirs)[0].click();
    assert.equal(dialog.open, true);
    assert.ok(texts(dialog, 'trade-note').includes('Twoja klasa nie może go używać.'));
    buttonIn(dialog, 'Zamknij').click();
    assert.equal(dialog.open, false);
    // A potion it could not drink yet: from when it could.
    tilesOf(theirs)[1].click();
    assert.deepEqual(texts(dialog, 'item-title'), ['Wywar Burzy']);
    assert.deepEqual(texts(dialog, 'trade-note'), ['Tej mikstury użyjesz od 60. poziomu postaci albo gdy poznasz jej przepis w Alchemii.']);
    // The trade's buttons, in the bar at the bottom.
    const [bar] = inScreen(withClass('trade-bar'));
    assert.deepEqual(
      bar.find((node) => node.tagName === 'BUTTON').map((node) => node.textContent),
      ['Odrzuć wymianę', 'Zatwierdź wymianę'],
    );
    screen.unmount();
  });

  test("„Dodaj do oferty” puts the offer together on the screen: an item with a tap, a herb's count on the slider, the gold; „Zapisz ofertę” sends it whole and both offers show again", async () => {
    current = trade({ theirs: offer({ gold: 2500 }) });
    const screen = await mount();
    buttonIn(offers()[0], 'Dodaj do oferty').click();
    assert.deepEqual(offers(), []);
    // The bag's pockets: its items (not the one bound to the account), the
    // camp's resources and the herbs.
    assert.deepEqual(
      inScreen(withClass('bag-pocket')).map((node) => node.getAttribute('aria-label')),
      ['Przedmioty: 2', 'Zasoby obozu: 15', 'Zioła: 12'],
    );
    assert.deepEqual(texts(container, 'bag-pocket-caption'), ['Przedmioty']);
    assert.deepEqual(texts(container, 'bag-note'), ['Wybrane: 0 z 10.', 'Przedmiotów przypisanych do konta nie wymienisz.']);
    assert.deepEqual(
      picks().map((tile) => tile.getAttribute('aria-label').split(',')[0]),
      ['Lisi Amulet', 'Kostur Burzy'],
    );
    picks()[0].click();
    assert.equal(picks()[0].getAttribute('aria-pressed'), 'true');
    assert.equal(picks()[1].getAttribute('aria-pressed'), 'false');
    assert.deepEqual(texts(container, 'bag-note')[0], 'Wybrane: 1 z 10.');
    assert.deepEqual(texts(pocket('Przedmioty: 2'), 'trade-pocket-chosen'), ['1']);
    // A herb: how many, on the merchants' slider.
    pocket('Zioła: 12').click();
    assert.deepEqual(texts(container, 'bag-pocket-caption'), ['Zioła']);
    picks()[0].click();
    assert.equal(dialog.open, true);
    assert.deepEqual(texts(dialog, 'item-meta'), ['Masz: 12 szt.']);
    assert.ok(texts(dialog, 'sheet-text').includes('Ile dasz postaci Jaromir?'));
    // What it gives (thing-card.js), once the server said it.
    await settled();
    assert.match(texts(dialog, 'thing-facts')[0], /Opis rzeczy\./);
    const more = dialog.find((node) => node.getAttribute('aria-label') === 'Więcej')[0];
    for (let step = 0; step < 3; step += 1) more.click();
    assert.deepEqual(texts(dialog, 'fire-trade-amount'), ['4 szt.']);
    buttonIn(dialog, 'Dodaj do oferty').click();
    assert.equal(dialog.open, false);
    assert.deepEqual(texts(picks()[0], 'trade-tile-chosen'), ['×4']);
    assert.equal(picks()[0].getAttribute('aria-pressed'), 'true');
    // The gold, and what the offer holds in the bar.
    goldField().value = '300';
    goldField().dispatchEvent({ type: 'input' });
    assert.equal(summary(), 'Przedmioty: 1 · Inne: 1 · Złoto: 300');
    assert.deepEqual(sent.filter((one) => one.method === 'POST'), []);
    buttonIn(container, 'Zapisz ofertę').click();
    await settled();
    assert.deepEqual(
      sent.filter((one) => one.method === 'POST'),
      [
        {
          method: 'POST',
          path: '/api/trade/offer',
          body: { id: 5, offer: { gold: 300, resources: {}, items: [41], herbs: { comfrey: 4 }, potions: {}, materials: {}, parts: {}, minerals: {}, pantry: {}, scrolls: {} } },
        },
      ],
    );
    // The offers again, as the server saved them.
    const [mine] = offers();
    assert.deepEqual(texts(mine, 'trade-gold'), ['300 złota']);
    assert.equal(tilesOf(mine).length, 2);
    assert.ok(buttonIn(mine, 'Zmień ofertę'));
    screen.unmount();
  });

  test("„Zmień ofertę” starts from the offer as saved, „Zabierz z oferty” takes a stack out, and „Anuluj” leaves the offer as it was", async () => {
    current = trade({ mine: offer({ gold: 50, items: [AMULET], herbs: [{ ...COMFREY, count: 5 }] }) });
    const screen = await mount();
    buttonIn(offers()[0], 'Zmień ofertę').click();
    assert.equal(goldField().getAttribute('value'), '50');
    assert.equal(texts(container, 'bag-note')[0], 'Wybrane: 1 z 10.');
    assert.equal(picks()[0].getAttribute('aria-pressed'), 'true');
    assert.equal(summary(), 'Przedmioty: 1 · Inne: 1 · Złoto: 50');
    pocket('Zioła: 12').click();
    assert.deepEqual(texts(picks()[0], 'trade-tile-chosen'), ['×5']);
    picks()[0].click();
    assert.deepEqual(texts(dialog, 'fire-trade-amount'), ['5 szt.']);
    assert.ok(buttonIn(dialog, 'Zmień'));
    buttonIn(dialog, 'Zabierz z oferty').click();
    assert.equal(dialog.open, false);
    assert.deepEqual(texts(picks()[0], 'trade-tile-chosen'), []);
    assert.equal(summary(), 'Przedmioty: 1 · Inne: 0 · Złoto: 50');
    buttonIn(container, 'Anuluj').click();
    assert.deepEqual(sent.filter((one) => one.method === 'POST'), []);
    assert.deepEqual(texts(offers()[0], 'slot-level'), ['5']);
    screen.unmount();
  });

  test("„Zmień ofertę” starts only from what the character can still give: a herb used up and an item bound since leave the offer, a count comes down to what is left (the code review, #370)", async () => {
    // Saved with 20 of the Żywokost (12 left now), 3 of a herb used up since
    // and the ring put on and taken off since, now bound to the account.
    current = trade({ mine: offer({ items: [AMULET, BOUND], herbs: [{ ...COMFREY, count: 20 }, { id: 'mint', name: 'Mięta', count: 3 }] }) });
    const screen = await mount();
    buttonIn(offers()[0], 'Zmień ofertę').click();
    assert.equal(texts(container, 'bag-note')[0], 'Wybrane: 1 z 10.');
    assert.equal(summary(), 'Przedmioty: 1 · Inne: 1 · Złoto: 0');
    pocket('Zioła: 12').click();
    assert.deepEqual(texts(picks()[0], 'trade-tile-chosen'), ['×12']);
    // The field as the page holds it (this page's stand-in keeps no value of
    // its own).
    goldField().value = '0';
    buttonIn(container, 'Zapisz ofertę').click();
    await settled();
    assert.deepEqual(
      sent.filter((one) => one.method === 'POST').map((one) => one.body.offer),
      [{ gold: 0, resources: {}, items: [41], herbs: { comfrey: 12 }, potions: {}, materials: {}, parts: {}, minerals: {}, pantry: {}, scrolls: {} }],
    );
    screen.unmount();
  });

  test("past the most items of a trade the tap says so; the other's change meanwhile leaves the player in the offer, and shows once it is left", async () => {
    state.content.community.trade.maxItems = 1;
    current = trade();
    const screen = await mount();
    buttonIn(offers()[0], 'Dodaj do oferty').click();
    picks()[0].click();
    picks()[1].click();
    assert.equal(page.toastBox.textContent, 'W jednej wymianie najwyżej 1 przedmiotów.');
    assert.deepEqual(
      picks().map((tile) => tile.getAttribute('aria-pressed')),
      ['true', 'false'],
    );
    // The other saves an offer: the next ask brings it, and the offer being
    // put together stays.
    current = { ...current, version: current.version + 1, theirs: offer({ gold: 700 }) };
    await new Promise((resolve) => setTimeout(resolve, 2100));
    assert.deepEqual(offers(), []);
    assert.equal(picks()[0].getAttribute('aria-pressed'), 'true');
    buttonIn(container, 'Anuluj').click();
    assert.deepEqual(texts(offers()[1], 'trade-gold'), ['700 złota']);
    screen.unmount();
  });
});
