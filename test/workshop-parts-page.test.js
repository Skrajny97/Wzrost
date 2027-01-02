// The Rzemiosło and the Jubilerstwo with their parts as small pictures in a row
// (src/client/screens/professions.js, part-row.js, folding-row.js; 3788 B, DECISIONS.md,
// „Rzemiosło i Jubilerstwo w kafelkach”), on just enough of a page
// (helpers/narrator-page.js), with a character as the real server tells it: the parts and
// what each of them shows, an Awatar's work in one row that unfolds its card, the
// character's in full, what waits to be collected over all of it, a pattern asked for by
// its address, and the other Profesje as they were.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const page = narratorPage();

// What the server tells, once: a Wojownik of the 146th level with both professions, an
// Awatar and goods of its own.
let content;
let told;
describe('the server', () => {
  const { call, db, signUp } = useServer({});

  test('tells of the patterns, the scrolls, the exchange, the przemiana and the Przechowalnia', async () => {
    const { cookie } = await signUp('kowal');
    await call('POST', '/api/character', { cookie, body: { name: 'Kowal', classId: 'warrior', appearance: 'male' } });
    const levels = JSON.stringify({ crafting: { level: 71, xp: 100 }, jewelcrafting: { level: 64, xp: 100 }, mining: { level: 60, xp: 0 } });
    await (await db())
      .prepare('UPDATE characters SET level = 146, class_level = 102, professions = ?, parts = ?, resources = ?, minerals = ?, scrolls = 6, steady_scrolls = 14, avatar_at = 1, tutorial = NULL')
      .bind(levels, JSON.stringify({ scraps: 500, straps: 90, fittings: 40, shards: 8 }), JSON.stringify({ wood: 900, stone: 900, 'iron-ore': 900 }), JSON.stringify({ quartz: 64, emerald: 3, 'silver-ore': 200 }))
      .run();
    ({ character: told } = (await call('GET', '/api/character', { cookie })).data);
    content = (await call('GET', '/api/content', { cookie })).data;
    const { workshop, jewelcrafting, storage } = told.professions;
    assert.deepEqual([workshop.scroll.owned, workshop.steadyScroll.owned, workshop.exchange.rate, Boolean(jewelcrafting.transmute), storage.items], [6, 14, 10, true, []]);
  });
});

describe('the workshops in parts', () => {
  let state;
  let mount;
  let kept;
  let sent;
  before(async () => {
    await page.ready;
    ({ state } = page);
    const names = ['location', 'fetch', 'localStorage', 'ResizeObserver', 'HTMLElement'];
    kept = { character: state.character, content: state.content, user: state.user, globals: names.map((name) => [name, globalThis[name]]) };
    globalThis.localStorage = { map: new Map(), getItem: (key) => globalThis.localStorage.map.get(key) ?? null, setItem: (key, value) => globalThis.localStorage.map.set(key, String(value)), removeItem: (key) => globalThis.localStorage.map.delete(key) };
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.window.scrollTo = () => {};
    globalThis.Node.prototype.replaceWith ??= function replaceWith(node) {
      this.before(node);
      this.remove();
    };
    globalThis.fetch = async (path, options = {}) => {
      sent.push([String(path), options.body ? JSON.parse(options.body) : null]);
      return new Response(JSON.stringify({ character: state.character, stock: {} }), { status: 200 });
    };
    const { mountProfessions } = await import('../src/client/screens/professions.js');
    mount = (profession, more = {}) => {
      const root = new globalThis.Node('main');
      globalThis.document.body.replaceChildren(root);
      const went = [];
      globalThis.location = { hash: `#/profesje/${profession}`, replace: (hash) => went.push(hash) };
      const shown = mountProfessions(root, { params: { profession, ...more }, navigate: (hash) => went.push(hash) });
      return { root, went, ...shown };
    };
  });
  after(() => {
    Object.assign(state, { character: kept.character, content: kept.content, user: kept.user });
    for (const [name, value] of kept.globals) globalThis[name] = value;
  });
  beforeEach(() => {
    sent = [];
    state.user = { testMode: false };
    state.content = { ...kept.content, ...content };
    state.character = structuredClone(told);
    globalThis.localStorage.map.clear();
    globalThis.localStorage.setItem('insight.motion', 'off');
  });

  const under = (node, name) => node.find((one) => one.classList.contains(name));
  const texts = (node, name) => under(node, name).map((one) => one.textContent);
  const tiles = (root) => root.find((one) => one.getAttribute('role') === 'tab');
  const open = (root) => tiles(root).filter((tile) => tile.getAttribute('aria-selected') === 'true').map((tile) => tile.getAttribute('data-part'));
  const pick = async (root, id) => {
    tiles(root).find((tile) => tile.getAttribute('data-part') === id).click();
    await settled();
  };
  const cards = (root) => root.find((one) => one.getAttribute('role') === 'tabpanel')[0].find((one) => ['H2'].includes(one.tagName)).map((one) => one.textContent);
  const order = (over, more = {}) => ({ kind: 'items', profession: 'crafting', placeName: 'Warsztat', base: { id: 'estoc', name: 'Koncerz' }, rarityName: 'epicki', count: 4, minutes: 480, startedAt: Date.now() + over - 8 * HOUR, endsAt: Date.now() + over, ...more });
  const avatarAt = (activity) => {
    state.character.professions.avatar = { ...state.character.professions.avatar, owned: true, activity };
  };

  test('the Rzemiosło: the patterns first, the scrolls, the exchange and the Przechowalnia with how many items wait there', async () => {
    state.character.professions.storage.items = [];
    const empty = mount('rzemieslnictwo').root;
    assert.deepEqual(tiles(empty).map((tile) => [tile.getAttribute('data-part'), tile.getAttribute('aria-label')]), [['workshop', 'Warsztat'], ['scrolls', 'Zwoje'], ['exchange', 'Wymiana części'], ['storage', 'Przechowalnia']]);
    assert.deepEqual([open(empty), cards(empty)], [['workshop'], ['Wzory']]);
    assert.deepEqual([texts(empty, 'page-title'), texts(empty, 'page-subtitle')], [['Rzemiosło'], ['Systemowy Warsztat']]);
    await pick(empty, 'scrolls');
    assert.deepEqual([open(empty), cards(empty)], [['scrolls'], ['Zwój ochronny', 'Zwój utrwalenia']]);
    await pick(empty, 'exchange');
    assert.deepEqual([open(empty), cards(empty)], [['exchange'], ['Wymiana części']]);
    await pick(empty, 'storage');
    assert.deepEqual([open(empty), cards(empty)], [['storage'], ['Przechowalnia']]);

    const item = { id: 5, base: 'estoc', name: 'Koncerz', rarity: 'epic', rarityName: 'epicki', color: '#a070ff', slot: 'weapon', slotName: 'broń', level: 146, upgrade: 0, properties: [], price: 10 };
    state.character.professions.storage.items = [item, { ...item, id: 6 }];
    const { root } = mount('rzemieslnictwo');
    assert.deepEqual(texts(root, 'part-row-count'), ['2']);
    assert.equal(tiles(root)[3].getAttribute('aria-label'), 'Przechowalnia (2)');
    // Every visit begins with the patterns, whatever was open before.
    assert.deepEqual(open(root), ['workshop']);
  });

  test('the Jubilerstwo: the jewellery, the setting, the przemiana and the same Przechowalnia, each with how it goes under it; the narrator’s mark on the setting', async () => {
    const { root } = mount('jubilerstwo');
    assert.deepEqual(tiles(root).map((tile) => [tile.getAttribute('data-part'), tile.getAttribute('data-guide')]), ['craft', 'set', 'transmute', 'storage'].map((id) => [id, `jewel-tab-${id}`]));
    const last = () => root.find((one) => one.getAttribute('role') === 'tabpanel')[0].children.at(-1);
    const { jewelcrafting: craft, setting, transmute } = state.content.how;
    for (const [id, title, rules] of [['craft', 'Wzory', craft], ['set', 'Oprawianie', setting], ['transmute', 'Przemiana kamieni', transmute]]) {
      if (id !== 'craft') await pick(root, id);
      assert.deepEqual([open(root), cards(root)], [[id], [title]]);
      assert.equal(last().textContent, 'Jak to działa?');
      assert.deepEqual(rulesOf(page, root), rules.map(({ name, text }) => `${name}${text}`), id);
    }
    state.character.professions.jewelcrafting.transmute = null;
    assert.deepEqual(tiles(mount('jubilerstwo').root).map((tile) => tile.getAttribute('data-part')), ['craft', 'set', 'storage']);
  });

  test('the open part stays while the page draws itself anew, and so does a row the player unfolded', async () => {
    avatarAt(order(3 * HOUR));
    const { root, update } = mount('rzemieslnictwo');
    await pick(root, 'exchange');
    const [level] = under(root, 'profession-level');
    assert.equal(level.open ?? false, false);
    level.open = true;
    for (const listener of level.listeners.toggle) listener({ currentTarget: level });
    assert.ok(level.textContent.includes('Do następnego poziomu:') && level.textContent.includes(state.character.professions.workshop.place.description));
    update();
    assert.deepEqual(open(root), ['exchange']);
    const [again] = under(root, 'profession-level');
    assert.notEqual(again, level);
    assert.ok(again.getAttribute('open') !== null && again.textContent.includes('Do następnego poziomu:'));
    again.open = false;
    for (const listener of again.listeners.toggle) listener({ currentTarget: again });
    update();
    assert.equal(under(root, 'profession-level')[0].getAttribute('open'), null);
  });

  test('an Awatar’s work under way is one row, whose card is made once it is unfolded; the character’s own stands in full', () => {
    avatarAt(order(3 * HOUR));
    state.character.activity = order(HOUR, { count: 1, base: { id: 'estoc', name: 'Koncerz' }, rarityName: 'rzadki' });
    const { root } = mount('rzemieslnictwo');
    const [row, ...others] = under(root, 'work-row');
    assert.equal(others.length, 0);
    assert.deepEqual(row.find((one) => one.classList.contains('work-row-text'))[0].children.map((one) => one.textContent), [state.character.professions.avatar.name, '4 × Koncerz (epicki)']);
    assert.match(texts(row, 'work-row-left')[0], /^\d:\d\d:\d\d$/);
    // The character's card alone counts down in full; the row's is made for the asking.
    assert.deepEqual([under(root, 'countdown').length, under(row, 'countdown').length], [1, 0]);
    row.open = true;
    for (const listener of row.listeners.toggle) listener({ currentTarget: row });
    assert.equal(under(row, 'countdown').length, 1);
    assert.ok(row.find((one) => one.tagName === 'BUTTON').some((one) => one.textContent === 'Przerwij wyrób'));
    row.open = false;
    for (const listener of row.listeners.toggle) listener({ currentTarget: row });
    // A scroll has its own picture and name.
    avatarAt(order(HOUR, { scroll: true, base: { id: 'steady-scroll', name: 'Zwój utrwalenia' }, rarityName: '', count: 3 }));
    const scroll = under(mount('rzemieslnictwo').root, 'work-row')[0];
    assert.ok(scroll.textContent.includes('3 × Zwój utrwalenia'));
    assert.equal(under(scroll, 'work-row-art')[0].children.length, 1);
  });

  test('a work that ended waits over the parts in full, with its button', () => {
    avatarAt(order(-5000));
    const { root } = mount('rzemieslnictwo');
    assert.equal(under(root, 'work-row').length, 0);
    const all = root.find(() => true);
    const button = all.findIndex((one) => one.tagName === 'BUTTON' && one.textContent === 'Odbierz raport');
    assert.ok(button > 0 && button < all.findIndex((one) => one.classList.contains('part-row')));
  });

  test('the choice of the item comes first, then what one has and who works', () => {
    for (const profession of ['rzemieslnictwo', 'jubilerstwo']) {
      const { root } = mount(profession);
      const all = root.find(() => true);
      const at = (name) => all.findIndex((one) => one.classList.contains(name));
      assert.ok(at('craft-steps') < at('stock-strip') && at('stock-strip') < at('worker-picker'), profession);
    }
  });

  test('a pattern asked for by its address opens the patterns with it, on the screen’s own address', () => {
    const first = mount('rzemieslnictwo', { pattern: 'kettle-hat' });
    assert.deepEqual(first.went, ['#/profesje/rzemieslnictwo']);
    const { root } = mount('rzemieslnictwo');
    assert.deepEqual(open(root), ['workshop']);
    assert.deepEqual(root.find((one) => one.getAttribute('data-pattern') !== null && one.getAttribute('aria-pressed') === 'true').map((one) => one.getAttribute('data-pattern')), ['kettle-hat']);
  });

  test('the other Profesje keep the Awatar’s whole card, their place and their level', () => {
    avatarAt({ kind: 'minerals', profession: 'mining', placeName: 'Kopalnia', minutes: 60, startedAt: Date.now() - HOUR / 2, endsAt: Date.now() + HOUR / 2 });
    const { root } = mount('gornictwo');
    assert.deepEqual([under(root, 'work-row').length, under(root, 'part-row').length, under(root, 'countdown').length, under(root, 'place-card').length, under(root, 'profession-card').length], [0, 0, 1, 1, 1]);
  });
});
