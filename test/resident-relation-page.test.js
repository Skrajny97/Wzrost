// The relation with a resident on their card, on just enough of a page
// (helpers/narrator-page.js): the bar, its window with the resident's story,
// everything the standing gives and everything the next one adds
// (src/client/resident-relation.js; the author, 25.12.2026: „wszystkie relacje
// będą opierały się na relacjach z mieszkańcami”), the reward for a new
// standing with „Odbierz” and the dots that lead to it, and that nothing a
// player reads speaks any more of a reputation with the Bractwa.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, before, beforeEach, describe, test } from 'node:test';
import { residentRelation, standingOf } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { drawnPage } from './helpers/drawn-page.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { settlement } = content;
const REWARD = { standings: ['Stały klient', 'Zaufany'], goods: [{ kind: 'systemPoints', name: 'Punkty Systemu', count: 5 }, { kind: 'herb', key: 'nettle', name: 'Pokrzywa', count: 20 }] };

let points;
let waits;
let dialog;
let state;
let mounted;
let screen;

// The Osada as the server tells it (settlementView), with only what these
// parts of the page read.
const resident = (id) => {
  const own = settlement.residents.find((one) => one.id === id);
  return { id, name: own.name, title: own.title, story: own.story, greeting: own.greetings[0], standing: standingOf(points[id], content), relation: residentRelation(id, points[id], content), cards: false };
};
const guild = (id) => {
  const own = settlement.brotherhoods.find((one) => one.id === id);
  const has = points[own.resident];
  const standing = standingOf(has, content);
  return { ...own, points: has, standing, reward: waits[id] ?? null, nextReward: standing.next ? [{ kind: 'gold', name: 'Złoto', count: 400 }] : null };
};
const osada = () => ({
  name: 'Rozstaje',
  places: settlement.places.filter((place) => ['board', 'herbalist', 'forge', 'market', 'hermitage'].includes(place.id)),
  residents: ['headman', 'herbalist', 'smith', 'merchant', 'hermit'].map(resident),
  brotherhoods: ['herbalists', 'smiths', 'merchants'].map(guild),
  residentRelation: { points: settlement.residentRelation.points, pointsTop: settlement.residentRelation.pointsTop },
  brotherhoodsPanel: settlement.brotherhoodsPanel,
  board: { slots: [] },
});

const under = (node, name) => node.find((one) => one.classList.contains(name));
const said = (node, name) => under(node, name).map((one) => one.textContent);
const plain = (text) => text.replace(/\s+/g, ' ').trim();
const posts = () => page.sent.filter((one) => one.method === 'POST');

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, resources: [], rarities: [], animations: { dayParts: [] } };
  globalThis.window.removeEventListener = () => {};
  globalThis.HTMLElement ??= globalThis.Node;
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    page.sent.push({ method: options.method ?? 'GET', path: String(path), body });
    // The Targowisko's first page with nothing on sale (market-screens-page.test.js has the rest).
    if (String(path).startsWith('/api/market/')) return new Response(JSON.stringify({ screen: { at: 'home', numbers: { limit: 5, open: 0 }, trade: {}, waiting: { gold: 0, sold: 0, returned: 0, won: 0, bought: 0 }, offers: 0, better: 0, bids: { bids: 0, outbid: 0 }, merchants: {} } }), { status: 200 });
    if (options.method !== 'POST') return new Response(JSON.stringify({ settlement: osada() }), { status: 200 });
    const reward = { brotherhood: 'Bractwo Zielarzy', ...waits[body.brotherhood] };
    delete waits[body.brotherhood];
    return new Response(JSON.stringify({ reward, settlement: osada() }), { status: 200 });
  };
});
beforeEach(() => {
  page.sent.length = 0;
  page.toastBox.textContent = '';
  dialog.replaceChildren();
  dialog.open = false;
  points = { headman: 0, herbalist: 760, smith: 1520, merchant: 60, hermit: 300 };
  waits = {};
  delete state.content.brotherhoodsGlade;
  state.character = { id: 1, name: 'Próbna', level: 60, classLevel: 40, gold: 1000, features: [], activity: null, bag: [], equipment: {} };
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

async function open(place) {
  mounted?.unmount();
  const { mountSettlement } = await import('../src/client/screens/settlement.js');
  screen = globalThis.document.createElement('main');
  mounted = mountSettlement(screen, { params: place ? { place } : {} });
  await settled();
}
const block = () => under(screen, 'resident-relation')[0];
// The window's parts: a heading with its lines.
const parts = () => under(dialog, 'relation-parts')[0].children.map((part) => [plain(part.children[0].textContent), under(part, 'relation-gives')[0].children.map((line) => line.textContent)]);

describe('the relation on the card and in its window', () => {
  test('the card has the standing and the points; a tap has the resident’s story, what they give now and all to come', async () => {
    await open('herbalist');
    assert.deepEqual([said(screen, 'resident-relation-standing'), said(screen, 'resident-relation-points')], [['Relacja: Zaufany'], ['760 / 1400']]);
    assert.deepEqual(said(screen, 'resident-relation-next'), []);
    assert.equal(under(block(), 'meter-fill')[0].style.width, `${(760 / 1400) * 100}%`);
    // A screen reader still hears the two best things to come.
    assert.equal(block().getAttribute('aria-label'), 'Relacja: Zaufany. 760 / 1400. Przyjaciel: 3 jej mikstury w prezencie i mikstury na czas działają o 2 walki dłużej');
    block().click();
    assert.ok(dialog.open);
    assert.deepEqual([plain(dialog.find((node) => node.tagName === 'H2')[0].textContent), said(dialog, 'relation-guild')], ['Jagna, zielarka', ['Bractwo Zielarzy']]);
    assert.ok(dialog.textContent.includes(settlement.residents.find((one) => one.id === 'herbalist').story));
    // The bust opens the same window.
    dialog.replaceChildren();
    under(screen, 'settlement-resident-bust')[0].click();
    assert.equal(plain(dialog.find((node) => node.tagName === 'H2')[0].textContent), 'Jagna, zielarka');
    const { now, then, grows } = residentRelation('herbalist', 760, content);
    const large = (text) => text[0].toUpperCase() + text.slice(1);
    assert.deepEqual(parts(), [['Masz teraz', now.map(large)], ['Na stopniu Przyjaciel od 1400 pkt', then.perks.map(large)]]);
    assert.ok(now.length > 5 && parts()[0][1].includes('Zielarstwo zbiera 15% więcej ziół'));
    // The reward the next standing brings, and what the relation grows with.
    assert.deepEqual(under(dialog, 'relation-reward').map((one) => plain(one.textContent)), ['Nagroda za ten stopień:400']);
    assert.ok(dialog.textContent.endsWith(grows));
  });

  test('at the top there is only what one has; with a stranger only what comes; one who speaks for no Bractwo names none', async () => {
    await open('forge');
    assert.deepEqual([said(screen, 'resident-relation-points'), said(screen, 'resident-relation-next')], [['1520 pkt'], []]);
    assert.equal(under(block(), 'meter-fill')[0].style.width, '100%');
    block().click();
    assert.deepEqual(parts().map(([heading]) => heading), ['Masz teraz']);
    assert.equal(under(dialog, 'relation-reward').length, 0);
    points.hermit = 0;
    await open('hermitage');
    block().click();
    assert.deepEqual([parts(), said(dialog, 'relation-guild'), under(dialog, 'relation-reward').length], [[['Na stopniu Przyjaciel od 1400 pkt', ['Podarek raz w tygodniu']]], [], 0]);
  });
});

describe('the reward for a new standing', () => {
  // On today's board, and on the drawn one (OSADA_BOARD), whose dots only hide.
  const dots = () => under(screen, 'settlement-place').filter((place) => under(place, 'settlement-place-dot').length > 0).map((place) => place.getAttribute('data-guide'));
  const drawnDots = async () => {
    const canvas = drawnPage();
    state.content.osadaBoard = true;
    await open();
    delete state.content.osadaBoard;
    canvas.takeBack();
    assert.equal(under(screen, 'settlement-place').length, 0);
    return under(screen, 'board-place').filter((place) => under(place, 'board-place-dot')[0].getAttribute('hidden') === null).map((place) => place.getAttribute('data-guide'));
  };

  test('waits on the card of the resident who speaks for the Bractwo, with a dot on the place, till „Odbierz” takes it', async () => {
    await open();
    assert.deepEqual(dots(), []);
    waits = { herbalists: REWARD };
    await open();
    assert.deepEqual([dots(), await drawnDots()], [['osada-herbalist'], ['osada-herbalist']]);
    await open('forge');
    assert.equal(under(screen, 'settlement-gift-present').length, 0);
    await open('herbalist');
    const [box] = under(screen, 'settlement-gift-present');
    assert.equal(plain(box.textContent), 'Nagroda za stopnie Stały klient i Zaufany:520Odbierz');
    assert.deepEqual(under(box, 'standing-gifts-goods')[0].children.map((one) => one.getAttribute('aria-label')), ['Punkty Systemu: 5', 'Pokrzywa: 20']);
    box.find((node) => node.tagName === 'BUTTON')[0].click();
    await settled();
    assert.deepEqual(posts().map(({ path, body }) => [path, body]), [['/api/settlement/brotherhoods/reward', { brotherhood: 'herbalists' }]]);
    assert.match(page.toastBox.textContent, /Odebrano: Punkty Systemu ×5, Pokrzywa ×20\./);
    assert.equal(under(screen, 'settlement-gift-present').length, 0);
  });

  test("Gościwit's waits on his card at the Targowisko, on its first page as the others' in their places", async () => {
    waits = { merchants: REWARD };
    await open();
    assert.deepEqual([dots(), await drawnDots()], [['osada-market'], ['osada-market']]);
    await open('market');
    const [card] = under(screen, 'settlement-resident');
    assert.ok(card && under(card, 'settlement-gift-present').length === 1 && under(card, 'resident-relation').length === 1, plain(screen.textContent));
    const { relationBlock, rewardWaits, standingReward } = await import('../src/client/resident-relation.js');
    assert.deepEqual(['merchant', 'herbalist', 'hermit', undefined].map((id) => rewardWaits(id, osada())), [true, false, false, false]);
    assert.ok(relationBlock(resident('merchant'), osada()).textContent.includes('Stały klient: na Targowisku naraz 7 ofert'));
    assert.equal(standingReward(resident('hermit'), osada(), () => {}), null);
  });

  test('with the Bractwa module on they wait on the Teren Bractw instead, and the window names no Bractwo', async () => {
    state.content.brotherhoodsGlade = { name: 'Teren Bractw' };
    state.character.features = ['settlement'];
    state.content.unlocks = [];
    waits = { herbalists: REWARD };
    const { rewardWaits, standingReward } = await import('../src/client/resident-relation.js');
    const { worldOn } = await import('../src/client/screens/brotherhoods.js');
    assert.equal(worldOn(), true);
    assert.equal(rewardWaits('herbalist', osada()), false);
    assert.equal(standingReward(resident('herbalist'), osada(), () => {}), null);
  });
});

// The author, 25.12.2026: every relation is one with a resident, and the
// Bractwa's reputation is no longer earned nor shown.
describe('the words a player reads', () => {
  const OLD = /reputacj|akceptac|poważani|respekt/i;
  const ENGLISH = /\breputation|\bstanding with the (Brotherhood|Merchants)/i;

  test("the page's code speaks of no reputation outside the Bractwa module", () => {
    const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? files(`${dir}/${one.name}`) : one.name.endsWith('.js') ? [`${dir}/${one.name}`] : []));
    const found = files('src/client')
      .filter((file) => !/\/(huts[^/]*|screens\/brotherhoods|oak)\.js$/.test(file))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .replace(/^ *\/\/ \[Bractwa\]\n[\s\S]*?^ *\/\/ \[(?:\/Bractwa|Bractwa: else)\]$/gm, '')
          .replace(/^ *\/\/.*$/gm, '')
          .split('\n')
          .filter((line) => /\bt\('/.test(line) && [...line.matchAll(/'([^']*)'/g)].some(([, text]) => OLD.test(text)))
          .map((line) => `${file}: ${line.trim().slice(0, 160)}`),
      );
    assert.deepEqual(found, []);
  });

  test("the data's words neither, in both languages, but for the module's own, the news of before and the narrator's recorded lines", () => {
    // Where the words of the glade and of the past stay, and the recorded lines
    // that are still true, as the residents speak for their Bractwa.
    const KEPT = [
      /^news\./,
      /^brotherhood-/,
      /^settlement\.(brotherhoodsModule|brotherhoodsPanel)\b/,
      /^events\.list\.(herbalists|smiths|hunters|merchants)-/,
      /^tutorial\.lines\.(settlement-(brotherhoods|herbalist-relation|market-company|forge-relation|tannery-relation)|brotherhoods-)/,
      /^achievements\..*old-guard/,
    ];
    const texts = (value, path) =>
      typeof value === 'string' ? [[path, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, one]) => (key === '$comment' ? [] : texts(one, `${path}.${Array.isArray(value) && one?.id ? one.id : key}`))) : [];
    for (const [dir, words] of [['data', OLD], ['data/en', ENGLISH]]) {
      const found = readdirSync(dir)
        .filter((file) => file.endsWith('.json') && !['strings.json', 'scope.json', 'sources.json', 'glossary.json'].includes(file))
        .flatMap((file) => texts(JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')), file.slice(0, -5)))
        .filter(([path, text]) => words.test(text) && !KEPT.some((kept) => kept.test(path)));
      assert.deepEqual(found, [], dir);
    }
  });
});
