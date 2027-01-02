// The residents' places of the Osada in small pictures (3792–3795; the author,
// 28.12.2026: „Wszędzie tam gdzie są takie interfejsy zakładkowe i generyczne musimy je
// powoli zmieniać na kafelki”), on just enough of a page (helpers/narrator-page.js): the
// parts of the Karczma, the Chata zielarki, the Garbarnia and the Sala prób as a row of
// pictures (part-row.js), the open one right under it and the goods first in it, and a
// resident's short card with the gift and the cards side by side. DECISIONS.md, „Miejsca w
// Osadzie na kafelkach”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';
import { residentRelation, standingOf } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();
const { settlement } = content;
const TRADE = { today: 3, daily: 10, points: 3, gold: 600, left: 200 };
const NETTLE = { kind: 'herb', id: 'nettle', name: 'Pokrzywa', count: 34, price: 8.8, scrap: 8 };

let state;
let mounted;
let screen;
let given;
let ways;
let beds;

const SERVICES = { innkeeper: 'tavern', herbalist: 'herbalist', tanner: 'tannery' };
const resident = (id) => {
  const own = settlement.residents.find((one) => one.id === id);
  const gift = { kind: 'herb', kinds: ['herb'], given: given.includes(id), relation: 5, goods: [{ kind: 'herb', key: 'nettle', name: 'Pokrzywa', count: 3, step: 0, relation: 5 }] };
  return { id, service: SERVICES[id], cards: true, name: own.name, title: own.title, story: own.story, greeting: own.greetings[0], standing: standingOf(0, content), relation: residentRelation(id, 0, content), gift, present: null };
};
const osada = () => ({
  name: 'Rozstaje',
  places: settlement.places.filter((place) => ['tavern', 'herbalist', 'tannery'].includes(place.id)),
  residents: ['innkeeper', 'herbalist', 'tanner'].map(resident),
  residentRelation: { points: settlement.residentRelation.points, pointsTop: settlement.residentRelation.pointsTop },
  gifts: settlement.gifts.texts,
  board: { slots: [] },
  tavern: { tabs: settlement.tavern.tabs, mug: 240, rumor: null, food: { premium: 0.1, best: false, trade: TRADE } },
  companions: { places: beds, moreBeds: false, hired: [], candidates: [], redraw: null },
  herbalist: { premium: 0.1, best: false, trade: TRADE, goods: [NETTLE], shop: { next: { standing: 'Znajomy', herbs: ['Dziurawiec'] }, goods: [{ kind: 'herb', key: 'comfrey', name: 'Żywokost', price: 299, rarity: 'common' }] } },
  tannery: { premium: 0.1, best: false, trade: TRADE, goods: [], shop: { goods: [], next: null }, stitch: { goods: [{ key: 'material:common', name: 'Materiał pospolity', count: 12, kind: 'material', rarity: 'common', rarityName: 'pospolity', next: 'rare', nextName: 'rzadki', gold: 1195, material: { key: 'material:common', color: '#999' } }] } },
});

const under = (node, name) => node.find((one) => one.classList.contains(name));
const plain = (text) => text.replace(/\s+/g, ' ').trim();
const parts = () => under(screen, 'part-row-tile').map((one) => [plain(one.textContent), one.getAttribute('aria-selected') === 'true']);
const part = (guide) => screen.find((one) => one.getAttribute('data-guide') === guide)[0];

before(async () => {
  await page.ready;
  ({ state } = page);
  const { companions, herbalist, tannery } = settlement;
  state.content = {
    ...state.content,
    resources: [],
    rarities: [{ id: 'common', name: 'pospolity', color: '#999' }, { id: 'rare', name: 'rzadki', color: '#0a0' }],
    animations: { dayParts: [] },
    how: { companions: companions.how, herbalist: herbalist.how, tannery: tannery.how, stitch: tannery.stitch.how },
  };
  globalThis.window.removeEventListener = () => {};
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.history = { state: null, replaceState: (_state, _title, address) => ways.push(address) };
  globalThis.fetch = async (path, options = {}) => {
    page.sent.push({ method: options.method ?? 'GET', path: String(path), body: options.body ? JSON.parse(options.body) : null });
    return new Response(JSON.stringify({ settlement: osada(), sold: { gold: 88, points: 1, count: 10 } }), { status: 200 });
  };
});
beforeEach(() => {
  page.sent.length = 0;
  page.toastBox.textContent = '';
  given = [];
  ways = [];
  beds = 3;
  state.character = { id: 1, name: 'Próbna', level: 60, classLevel: 40, gold: 100000, features: [], activity: null, bag: [], equipment: {}, pantry: [{ id: 'carrot', name: 'Marchew', count: 23, price: 8, group: 'crop' }] };
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

async function open(place, tab) {
  mounted?.unmount();
  const { mountSettlement } = await import('../src/client/screens/settlement.js');
  screen = globalThis.document.createElement('main');
  mounted = mountSettlement(screen, { params: { place, ...(tab && { tab }) } });
  await settled();
}

describe('the parts of the Osada’s places in small pictures', () => {
  test('the Karczma: the mug open at first, a tap opens another right under the row, and the address opens it too', async () => {
    await open('tavern');
    assert.deepEqual(parts(), [['Kufel', true], ['Towarzysze', false], ['Jedzenie', false]]);
    assert.ok(part('tavern-mug'));
    part('tavern-tab-food').click();
    assert.deepEqual(parts().map(([, on]) => on), [false, false, true]);
    assert.ok(part('tavern-sell') && !part('tavern-mug'));
    part('tavern-tab-mug').click();
    assert.deepEqual(ways, ['#/osada/tavern/food', '#/osada/tavern']);
    await open('tavern', 'companions');
    assert.deepEqual(parts().map(([, on]) => on), [false, true, false]);
    assert.ok(part('tavern-companions'));
  });

  test('the goods come first in a part, how it goes and the words about the trade under them', async () => {
    for (const [place, tab, pick, how] of [
      ['tavern', 'food', null, 'W Karczmie Zbylut płaci o 10% więcej, niż gdy sprzedajesz mu z plecaka, a z lepszą relacją zapłaci jeszcze więcej.'],
      ['herbalist', null, null, 'Jak to działa?'],
      ['herbalist', null, 'herbalist-tab-sell', 'Jagna płaci o 10% więcej niż złomiarz, a z lepszą relacją jeszcze więcej.'],
      ['tannery', null, 'tannery-tab-stitch', 'Jak to działa?'],
    ]) {
      await open(place, tab);
      if (pick) part(pick).click();
      const said = plain(screen.textContent);
      const tiles = under(screen, 'shop-tiles');
      assert.equal(tiles.length, 1, `${place} ${tab ?? pick}`);
      const words = plain(tiles[0].textContent);
      assert.ok(said.indexOf(words) < said.indexOf(how) && said.indexOf(how) < said.indexOf('Handel poprawia relację'), `${place} ${tab ?? pick}`);
    }
  });

  test('the rules of each part are behind its „Jak to działa?”', async () => {
    for (const [place, tab, pick, { how }] of [
      ['tavern', 'companions', null, settlement.companions],
      ['herbalist', null, null, settlement.herbalist],
      ['tannery', null, null, settlement.tannery],
      ['tannery', null, 'tannery-tab-stitch', settlement.tannery.stitch],
    ]) {
      await open(place, tab);
      if (pick) part(pick).click();
      assert.deepEqual(rulesOf(page, screen), how.map(({ name, text }) => `${name}${text}`), `${place} ${tab ?? pick}`);
    }
  });

  // The narrator lights it as he says that every companion needs a bed (settlement-tavern-quarters).
  test('the beds are in sight on the Towarzysze: that there is none yet, then how many', async () => {
    beds = 0;
    await open('tavern', 'companions');
    assert.equal(plain(part('tavern-quarters').textContent), 'Towarzysz potrzebuje posłania: zbuduj Kwatery w obozie.');
    beds = 2;
    await open('tavern', 'companions');
    assert.equal(plain(part('tavern-quarters').textContent), 'Posłania: 0 z 2.');
  });

  test('selling to Jagna: a tap on a tile opens it under them, and as many pieces as chosen go to the server', async () => {
    await open('herbalist');
    part('herbalist-tab-sell').click();
    screen.find((one) => one.getAttribute('data-shop-pick') === 'herb:nettle')[0].click();
    const panel = screen.find((one) => one.getAttribute('data-shop-panel') === 'herbalist-sell')[0];
    const range = panel.find((one) => one.getAttribute('type') === 'range')[0];
    assert.equal(range.getAttribute('max'), '34');
    range.value = '10';
    range.dispatchEvent({ type: 'input' });
    const go = panel.find((one) => one.getAttribute('data-shop-go') !== null)[0];
    assert.equal(go.textContent, 'Sprzedaj za 88 zł');
    go.click();
    await settled();
    assert.deepEqual(page.sent.filter((one) => one.method === 'POST').map(({ path, body }) => [path, body]), [['/api/settlement/herbalist', { kind: 'herb', id: 'nettle', count: 10 }]]);
    assert.equal(page.toastBox.textContent, 'Jagna płaci 88 zł. Relacja z nią +1.');
  });

  const row = () => under(screen, 'settlement-gift-row')[0].children.map((one) => [plain(one.textContent), one.getAttribute('disabled') !== null]);
  test('a resident’s short card: the gift and the cards in one row, and what they like waits in the gift’s window', async () => {
    await open('tavern');
    assert.deepEqual(row(), [['Podaruj', false], ['Zagraj w karty', false]]);
    assert.equal(under(screen, 'settlement-gift')[0].children.length, 1);
  });

  test('once today’s gift is given, the reason stands under the row', async () => {
    given = ['herbalist'];
    await open('herbalist');
    assert.deepEqual(row(), [['Podaruj', true], ['Zagraj w karty', false]]);
    assert.equal(plain(under(screen, 'settlement-gift')[0].children.at(-1).textContent), settlement.gifts.texts.given);
  });

  test('a part with a scene of its own among the places shows the piece of it that it names (the Sala prób)', async () => {
    const { partRow } = await import('../src/client/part-row.js');
    const row = partRow([{ id: 'labyrinth', name: 'Labirynt', wide: '/art/places/labyrinth.png', at: '50% 50%' }, { id: 'trials', name: 'Próby', art: 'board-orders' }], { open: 'trials', label: 'Sala prób', onPick() {} });
    const [scene, square] = under(row, 'part-row-art');
    assert.deepEqual([scene.getAttribute('src'), scene.style.objectPosition], ['/art/places/labyrinth.png', '50% 50%']);
    assert.deepEqual([square.getAttribute('src'), square.style.objectPosition], ['/art/squares/board-orders.png', undefined]);
  });
});
