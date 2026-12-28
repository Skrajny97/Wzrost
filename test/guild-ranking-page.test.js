// Three screens on pictures in place of tabs and rows (the author, 28.12.2026: „takie
// interfejsy zakładkowe i generyczne musimy je powoli zmieniać na kafelki”), on just
// enough of a page (helpers/narrator-page.js): the Ranking with its classes to tap (3801),
// the Plac Wymiany's offers as notes on a board (3799) and the Krainy as tiles (3802).
// DECISIONS.md, „Ranking, Plac Wymiany i Namiot Wojenny na obrazkach”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const guilds = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const { texts } = guilds.exchange;
const OPEN = Date.now() + 86400000;
const side = (resource, name, count) => ({ resource, name, count });
const WOOD = (count) => side('wood', 'Drewno', count);
const STONE = (count) => side('stone', 'Kamień', count);
const GOLD = (count) => side('gold', 'Złoto', count);
const person = (id, name) => ({ id, name, classId: 'mage', nameColor: null, look: null });
const offer = (id, poster, give, want, have, extra = {}) => ({ id, poster, own: false, give, want, sameAccount: false, have, missing: Math.max(0, want.count - have), canTake: have >= want.count, ...extra });
const WYMIANA = () => ({
  guild: { id: 1 },
  locked: false,
  open: 1,
  gold: 900,
  resources: { wood: 4000, stone: 250, iron: 10 },
  pantry: { pike: 3 },
  rules: {
    most: 100000,
    offers: 3,
    sameCount: false,
    gold: { id: 'gold', name: 'Złoto', most: 100000 },
    resources: ['wood', 'stone', 'iron'],
    pantry: [
      { id: 'pantry:pike', key: 'pike', name: 'Szczupak', group: 'fish' },
      { id: 'pantry:carp', key: 'carp', name: 'Karp', group: 'fish' },
      { id: 'pantry:wheat', key: 'wheat', name: 'Pszenica', group: 'crop' },
    ],
  },
  texts,
  mine: [
    { id: 1, state: 'open', give: WOOD(500), want: STONE(300), endsAt: OPEN, taker: null },
    { id: 2, state: 'taken', give: STONE(80), want: WOOD(90), endsAt: OPEN, taker: { id: 9, name: 'Bogna' } },
  ],
  offers: [
    offer(11, person(7, 'Radosław'), GOLD(1000), STONE(900), 250),
    offer(12, person(8, 'Jagienka'), STONE(100), WOOD(200), 4000),
    offer(1, person(1, 'Próbna'), WOOD(500), STONE(300), 250, { own: true, canTake: false }),
  ],
});
const LANDS = {
  guild: { id: 1 },
  texts: guilds.lands.texts,
  lands: [
    { id: 'windfalls', name: 'Wiatrołomy', own: 90, gap: 30, state: 'lead', rival: { tag: 'BK' } },
    { id: 'black-bog', name: 'Czarne Bagno', own: 25, gap: 50, state: 'chase', rival: { tag: 'BK' } },
    { id: 'fir-forest', name: 'Jodłowa Puszcza', own: 60, gap: 0, state: 'alone' },
  ],
  banners: [{ id: 'pine-dunes', name: 'Sosnowe Wydmy' }],
};

let asked;
let answers;
let screen;
let mounted;
// The game's one window (index.html's #sheet).
let dialog;

const under = (node, name) => node.find((one) => one.classList.contains(name));
const plain = (text) => text.replace(/\s+/g, ' ').trim();
const windowNow = () => (dialog.open ? dialog : undefined);
const buttonNamed = (node, words) => node.find((one) => one.tagName === 'BUTTON' && plain(one.textContent) === words)[0];
const tap = async (node) => {
  node.click();
  await settled();
};

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.history = { state: null, replaceState() {}, pushState() {} };
  dialog = globalThis.document.createElement('dialog');
  globalThis.document.body.append(dialog);
  page.places.set('#sheet', [dialog]);
  page.places.set('#sheet[open]', {
    get 0() {
      return windowNow();
    },
  });
  globalThis.fetch = async (path, options) => {
    const body = options?.body ? JSON.parse(options.body) : null;
    asked.push({ path, body });
    const answer = Object.entries(answers).find(([start]) => path.startsWith(start))?.[1] ?? {};
    return new Response(JSON.stringify(typeof answer === 'function' ? answer(path, body) : answer), { status: 200 });
  };
});
beforeEach(() => {
  asked = [];
  answers = {};
  const { state } = page;
  state.content = {
    ...state.content,
    resources: [
      { id: 'wood', name: 'Drewno' },
      { id: 'stone', name: 'Kamień' },
      { id: 'iron', name: 'Żelazo' },
    ],
    classes: ['warrior', 'archer', 'mage', 'cleric', 'shadow'].map((id, at) => ({ id, name: ['Wojownik', 'Łucznik', 'Mag', 'Kleryk', 'Cień'][at] })),
    rankingTowers: [],
    guildFame: { ...state.content.guildFame, tabs: { characters: 'Postacie', towers: 'Wieże', guilds: 'Gildie' } },
  };
  state.character = { id: 1, name: 'Próbna', level: 60, classLevel: 60, classId: 'mage', guildTag: 'DS', features: ['guilds'], activity: null, bag: [], equipment: {} };
  screen = globalThis.document.createElement('main');
});
afterEach(() => {
  mounted?.unmount?.();
  mounted = null;
  dialog.close();
});

describe('the Plac Wymiany', () => {
  const board = () => under(screen, 'notice-board')[0].children;
  const mount = async () => {
    const { mountGuildExchange } = await import('../src/client/guild-exchange.js');
    mounted = mountGuildExchange(screen);
    await settled();
  };
  beforeEach(() => {
    answers = {
      '/api/guild/exchange/take': () => ({ ...WYMIANA(), offers: [], text: 'Wymiana gotowa.' }),
      '/api/guild/exchange/withdraw': () => ({ ...WYMIANA(), mine: [], text: 'Oferta wycofana.' }),
      '/api/guild/exchange': (_path, body) => ({ ...WYMIANA(), ...(body && { text: 'Oferta wystawiona.' }) }),
    };
  });

  test('the place of a new offer first, the own open ones in gold, then the others’, those there is enough for before the rest', async () => {
    await mount();
    assert.deepEqual(
      board().map((one) => one.dataset?.order ?? one.getAttribute('data-order') ?? 'post'),
      ['post', 'own-1', 'offer-12', 'offer-11'],
    );
    const [post, own, enough, short] = board();
    assert.ok(buttonNamed(post, texts.post));
    assert.ok(own.classList.contains('exchange-note--own'));
    assert.match(plain(own.textContent), /^Twoja oferta ?Dajesz ?500 ?Chcesz ?300/);
    assert.match(plain(enough.textContent), /Jagienka ?Daje ?100 ?Chce ?200 ?Masz: 4000/);
    assert.equal(under(enough, 'order-count')[0].classList.contains('is-whole'), true);
    // The one that cannot be paid for has its button off and still opens.
    assert.equal(buttonNamed(short, texts.take).getAttribute('disabled') !== null, true);
    await tap(under(short, 'order-open')[0]);
    assert.match(plain(windowNow().textContent), /Oddajesz Kamień × 900, a dostajesz Złoto × 1000\..*Masz: 250\. Brakuje: 650\./);
  });

  test('„Wymień” shows the whole deal in a window first, and only there it takes the offer', async () => {
    await mount();
    await tap(buttonNamed(board()[2], texts.take));
    assert.equal(asked.some(({ path }) => path.endsWith('/take')), false);
    assert.match(plain(windowNow().textContent), /Jagienka.*Oddajesz Drewno × 200, a dostajesz Kamień × 100\./);
    await tap(buttonNamed(windowNow(), texts.take));
    assert.deepEqual(asked.at(-1), { path: '/api/guild/exchange/take', body: { offerId: 12 } });
    assert.match(plain(screen.textContent), /Nikt z gildii nie wystawia teraz ofert\./);
  });

  test('below the level neither a new offer nor „Wymień” opens anything or asks the server', async () => {
    answers['/api/guild/exchange'] = { ...WYMIANA(), locked: true };
    await mount();
    await tap(buttonNamed(board()[0], texts.post));
    assert.equal(windowNow(), undefined);
    await tap(buttonNamed(board()[2], texts.take));
    await tap(buttonNamed(windowNow(), texts.take));
    assert.deepEqual(asked.map(({ path }) => path), ['/api/guild/exchange']);
  });

  test('a new offer: two sides over the pockets, the good of the other side changes places, and the counts keep to what may be given', async () => {
    await mount();
    await tap(buttonNamed(board()[0], texts.post));
    const sheet = windowNow();
    const sides = () => under(sheet, 'exchange-new-side').map((one) => plain(one.textContent));
    const goods = () => under(sheet, 'exchange-good').map((one) => plain(one.textContent));
    const pocket = (name) => under(sheet, 'bag-pocket').find((one) => plain(one.textContent) === name);
    // What there is most of is given first.
    assert.deepEqual(sides(), ['DajeszDrewnoMasz: 4000', 'ChceszKamieńMasz: 250']);
    assert.deepEqual(goods(), ['Drewno', 'Kamień', 'Żelazo', 'Złoto']);
    // To give: only what is held.
    await tap(pocket('Ryby'));
    assert.deepEqual(goods(), ['Szczupak']);
    await tap(pocket('Plony'));
    assert.match(plain(sheet.textContent), /W Spiżarni nie masz nic na wymianę\./);
    // To want: any of them.
    await tap(under(sheet, 'exchange-new-side')[1]);
    await tap(pocket('Ryby'));
    assert.deepEqual(goods(), ['Szczupak', 'Karp']);
    await tap(under(sheet, 'exchange-good')[1]);
    assert.deepEqual(sides()[1], 'ChceszKarpMasz: 0');
    // The good given already, wanted now: the two change places.
    await tap(pocket('Zasoby'));
    await tap(under(sheet, 'exchange-good')[0]);
    assert.deepEqual(sides(), ['DajeszKarpMasz: 0', 'ChceszDrewnoMasz: 4000']);
    await tap(under(sheet, 'exchange-new-side')[0]);
    await tap(pocket('Zasoby'));
    await tap(under(sheet, 'exchange-good')[3]);
    const [give, want] = sheet.find((one) => one.tagName === 'INPUT');
    give.value = '0';
    want.value = '20';
    await tap(buttonNamed(sheet, texts.send));
    assert.equal(asked.length, 1, 'a count that cannot be is not sent');
    give.value = '600';
    await tap(buttonNamed(sheet, texts.send));
    assert.deepEqual(asked.at(-1), { path: '/api/guild/exchange', body: { give: { resource: 'gold', count: 600 }, want: { resource: 'wood', count: 20 } } });
  });

  test('an own offer is withdrawn only once the question is answered, and the closed ones wait under the board', async () => {
    await mount();
    buttonNamed(board()[1], texts.withdraw).click();
    await settled();
    assert.match(plain(windowNow().textContent), /Wycofać ofertę\?.*Drewno × 500/);
    assert.equal(asked.length, 1);
    await tap(windowNow().find((one) => one.tagName === 'BUTTON' && plain(one.textContent) === texts.withdraw).at(-1));
    assert.deepEqual(asked.at(-1), { path: '/api/guild/exchange/withdraw', body: { offerId: 1 } });
  });

  test('the closed offers open from the row under the board, each with how it ended', async () => {
    await mount();
    await tap(under(screen, 'notice-way').find((one) => plain(one.textContent).startsWith(texts.closed)));
    assert.match(plain(windowNow().textContent), /Zakończone oferty.*80.*90.*Wymieniono z postacią Bogna\./);
  });

  test('with three offers up there is no fourth, and outside a guild only the words', async () => {
    answers['/api/guild/exchange'] = { ...WYMIANA(), open: 3 };
    await mount();
    assert.equal(buttonNamed(board()[0], texts.post), undefined);
    assert.ok(plain(board()[0].textContent).includes(plain(texts.full)));
    answers['/api/guild/exchange'] = { guild: null, texts };
    screen = globalThis.document.createElement('main');
    await mount();
    assert.equal(plain(screen.textContent), texts.noGuild);
  });
});

describe('the Krainy', () => {
  test('a tile for each land with the guild’s share as a bar, gold where it leads, and the banners under them', async () => {
    answers = { '/api/guild/lands': LANDS };
    const { guildLandsCard } = await import('../src/client/guild-lands.js');
    screen.append(guildLandsCard());
    await settled();
    const tiles = under(screen, 'land-tile');
    assert.deepEqual(
      tiles.map((one) => [plain(under(one, 'land-tile-name')[0].textContent), one.classList.contains('land-tile--lead'), under(one, 'land-tile-bar')[0]?.children[0].style.width]),
      [
        ['Wiatrołomy', true, '60%'],
        ['Czarne Bagno', false, '25%'],
        ['Jodłowa Puszcza', true, '100%'],
        ['Sosnowe Wydmy', false, undefined],
      ],
    );
    assert.match(plain(tiles[0].textContent), /1 h 30 min.*Prowadzisz o 30 min przed \[BK\]/);
    assert.match(plain(tiles[1].textContent), /Gonisz \[BK\]: brakuje 50 min/);
    assert.ok(tiles[3].classList.contains('land-tile--banner'));
  });

  test('a week nobody explored yet and no banner have their words', async () => {
    answers = { '/api/guild/lands': { ...LANDS, lands: [], banners: [] } };
    const { guildLandsCard } = await import('../src/client/guild-lands.js');
    screen.append(guildLandsCard());
    await settled();
    assert.equal(under(screen, 'land-tile').length, 0);
    for (const words of [guilds.lands.texts.empty, guilds.lands.texts.noBanners]) assert.ok(plain(screen.textContent).includes(plain(words)), words);
  });
});

describe('the Ranking', () => {
  const row = (id, name, classId) => ({ id, name, classId, level: 60, classLevel: 60, guild: null });
  const rows = [row(1, 'Próbna', 'mage'), row(2, 'Radosław', 'warrior')];

  test('its four parts in pictures, and a class picked by a tap on its picture, asked of the server and lit', async () => {
    answers = { '/api/ranking': { by: 'level', total: 2, offset: 0, size: 50, rows, entries: rows, own: null, professions: [] } };
    const { mountRanking } = await import('../src/client/screens/ranking.js');
    page.state.content = { ...page.state.content, house: {} };
    mounted = mountRanking(screen);
    await settled();
    assert.deepEqual(under(screen, 'part-row-tile').map((one) => plain(one.textContent)).slice(0, 3), ['Postacie', 'Wieże', 'Gildie']);
    const lit = () => under(screen, 'ranking-class').filter((one) => one.getAttribute('aria-pressed') === 'true').map((one) => plain(one.textContent));
    assert.deepEqual(under(screen, 'ranking-class').map((one) => plain(one.textContent)), ['Wszystkie', 'Wojownik', 'Łucznik', 'Mag', 'Kleryk', 'Cień']);
    assert.deepEqual(lit(), ['Wszystkie']);
    await tap(under(screen, 'ranking-class')[3]);
    assert.match(asked.at(-1).path, /^\/api\/ranking\?by=level&class=mage&offset=0$/);
    assert.deepEqual(lit(), ['Mag']);
    // The one lit already asks for nothing.
    const before = asked.length;
    await tap(under(screen, 'ranking-class')[3]);
    assert.equal(asked.length, before);
  });
});
