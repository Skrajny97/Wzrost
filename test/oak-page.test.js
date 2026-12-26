// The oak of the Bractwa in the Osada on the page (src/client/oak.js;
// DECISIONS.md, „Dąb Bractw w Osadzie”), on just enough of a page
// (helpers/narrator-page.js): the thirty privileges on the tree and in the list
// under it, by the part of the game they work in, what each says, one taken for
// an acorn, the acorns in words, what brings the next one nearest, the tree
// asleep below its level, and how much of an acorn a thing is wherever it is
// done.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const ALL = e.oakPrivileges(content);
const boughs = [...new Set(ALL.map((one) => one.brotherhood))].map((id) => ({ id, leaves: ALL.filter((one) => one.brotherhood === id).map(({ id: leaf, name, text, today, with: after, where }) => ({ id: leaf, name, text, today, with: after, where })) }));
const { groups } = content.settlement.oak;
const osada = (oak = {}) => ({
  oak: { leaves: [], left: 2, share: 45, bonus: 0, lacks: {}, soon: [], ...oak },
  places: [{ id: 'board', resident: 'headman' }, { id: 'market', resident: 'merchant' }, { id: 'forge', resident: 'smith' }],
});

describe('the oak on the page', () => {
  let oak;
  let dialog;
  let kept;
  let sent;
  let answer;
  let data;
  let went;
  let reloaded;
  before(async () => {
    await page.ready;
    const { state } = page;
    kept = { content: state.content, globals: ['fetch', 'localStorage', 'ResizeObserver', 'HTMLElement'].map((name) => [name, globalThis[name]]) };
    globalThis.localStorage = { getItem: (key) => (key === 'insight.motion' ? 'off' : null), setItem() {}, removeItem() {} };
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.HTMLElement ??= globalThis.Node;
    state.content = { ...state.content, oak: { boughs, groups } };
    dialog = globalThis.document.createElement('dialog');
    // The page scrolls to the row unfolded.
    Object.getPrototypeOf(dialog).scrollIntoView ??= () => {};
    page.places.set('#sheet', [dialog]);
    globalThis.fetch = async (path, options = {}) => {
      sent.push({ path: String(path), body: options.body ? JSON.parse(options.body) : null });
      const { status = 200, data: said = {} } = answer() ?? {};
      return new Response(JSON.stringify(said), { status });
    };
    oak = await import('../src/client/oak.js');
  });
  after(() => {
    page.state.content = kept.content;
    for (const [name, value] of kept.globals) globalThis[name] = value;
  });
  beforeEach(() => {
    sent = [];
    went = [];
    reloaded = 0;
    answer = () => null;
    dialog.open = false;
    dialog.replaceChildren();
  });

  const open = (now) => {
    data = now;
    oak.openOak({ data: () => data, apply: (said) => (data = said.settlement), reload: async () => (reloaded += 1), orderArt: () => globalThis.document.createElement('img'), go: (place) => went.push(place) });
  };
  // What a selector finds below `root`, one simple selector under another.
  const all = (selector, root = dialog) => selector.split(' ').reduce((found, one) => found.flatMap((node) => node.querySelectorAll(one)), [root]);
  const one = (selector, root = dialog) => all(selector, root)[0] ?? null;
  const words = (selector, root = dialog) => one(selector, root)?.textContent ?? null;
  const medal = (id) => one(`[data-leaf="${id}"]`);
  // The rows of the list by the privileges' names, and the one unfolded.
  const rows = () => all('.oak-row').map((row) => words('b', row));
  const row = (name) => all('.oak-row').find((one) => words('b', one) === name);
  const opened = () => all('.oak-row').filter((one) => one.classList.contains('is-open')).map((one) => words('b', one));
  const tab = (name) => all('.oak-tab').find((one) => words('b', one) === name);
  const tap = async (element) => {
    element.click();
    await settled();
  };

  test('thirty privileges, those taken ticked and the rest calling while there is an acorn', () => {
    open(osada({ leaves: ['relist', 'big-game'] }));
    assert.equal(all('.oak-tree .oak-medal').length, 30);
    assert.deepEqual([medal('relist').classList.contains('is-taken'), one('.oak-tick', medal('relist')) !== null, medal('more-beds').classList.contains('is-ready')], [true, true, true]);
    assert.deepEqual([words('.oak-heart b'), words('.oak-heart small')], ['2 żołędzie', 'następny: 45%']);
  });

  // The author, 26.12.2026: „nieintuicyjne te bonusy z dębu w większości widzę,
  // dziadowsko się je ogarnia”.
  test('the privileges in a list by the part of the game, each with what it changes', async () => {
    open(osada({ leaves: ['relist', 'big-game', 'own-posters'] }));
    assert.deepEqual(all('.oak-tab').map((one) => one.textContent), ['Moje3', 'Walka1/10', 'Osada2/10', 'Profesje0/5', 'Obóz0/5']);
    // An acorn to spend: at first a part of the game with something left to choose.
    assert.equal(tab('Walka').getAttribute('aria-selected'), 'true');
    assert.deepEqual([rows().length, opened()], [10, []]);
    assert.equal(words('.oak-row-change', row('Szóste polowanie')), 'Po 5 Szybkich i Błyskawicznych Polowań → Po 6');
    await tap(tab('Obóz'));
    assert.deepEqual(rows(), groups.at(-1).leaves.map((id) => ALL.find((leaf) => leaf.id === id).name));
    // Those taken: what is to be set first.
    await tap(tab('Moje'));
    assert.deepEqual(rows(), ['Okolica do wyboru', 'Gruba zwierzyna', 'Aż się sprzeda']);
    // No acorn to spend: at first what one has; without any, what there is to choose.
    open(osada({ leaves: ['relist'], left: 0 }));
    assert.equal(tab('Moje').getAttribute('aria-selected'), 'true');
    open(osada({ left: 0 }));
    assert.deepEqual([tab('Moje'), tab('Walka').getAttribute('aria-selected')], [undefined, 'true']);
  });

  test('every privilege is in one part of the game, and says what changes and where', () => {
    assert.deepEqual(groups.flatMap(({ leaves }) => leaves).sort(), ALL.map(({ id }) => id).sort());
    for (const leaf of ALL) for (const key of ['name', 'text', 'today', 'with', 'where']) assert.ok(leaf[key], `${leaf.id}: ${key}`);
  });

  test('a row unfolds and lights its medal on the tree, a medal unfolds its row', async () => {
    open(osada());
    await tap(one('.oak-row-open', row('Szóste polowanie')));
    assert.deepEqual([opened(), medal('sixth-hunt').classList.contains('is-on')], [['Szóste polowanie'], true]);
    assert.deepEqual(all('.oak-row-more p', row('Szóste polowanie')).map((line) => line.textContent), ['Masz po 6 Szybkich i Błyskawicznych Polowań.', 'Gdzie: Walka']);
    await tap(medal('more-beds'));
    assert.deepEqual([tab('Profesje').getAttribute('aria-selected'), opened(), medal('more-beds').classList.contains('is-on'), medal('sixth-hunt').classList.contains('is-on')], ['true', ['Nowa grządka'], true, false]);
    await tap(one('.oak-row-open', row('Nowa grządka')));
    assert.deepEqual([opened(), medal('more-beds').classList.contains('is-on')], [[], false]);
  });

  test('a tap says what a privilege does, and the gold button takes it', async () => {
    open(osada());
    await tap(medal('second-trail'));
    assert.deepEqual([opened(), words('.oak-row-more p')], [['Drugi trop'], 'Strażnica tropi dla Ciebie dwa stwory naraz.']);
    assert.ok(medal('second-trail').classList.contains('is-on') && !medal('fourth-order').classList.contains('is-on'));
    answer = () => ({ data: { settlement: osada({ leaves: ['second-trail'], left: 1 }) } });
    await tap(one('.oak-golden'));
    assert.deepEqual(sent, [{ path: '/api/settlement/oak', body: { leaf: 'second-trail' } }]);
    assert.ok(medal('second-trail').classList.contains('is-taken'));
    assert.deepEqual([words('.oak-heart b'), row('Drugi trop').classList.contains('is-taken'), one('.oak-golden')], ['1 żołądź', true, null]);
  });

  // A player, 26.12.2026, had Zlecenia po Twojemu and saw nothing to choose.
  test('one taken that leaves a choice leads to it', async () => {
    const hash = globalThis.location.hash;
    // The choices as they stand on their pages.
    const seen = [];
    const choices = ['chosen-order', 'own-posters', 'quick-scrap'];
    for (const id of choices) page.places.set(`[data-choice="${id}"]`, [Object.assign(globalThis.document.createElement('section'), { scrollIntoView: () => seen.push(id) })]);
    open(osada({ leaves: [...choices, 'relist'], lacks: {} }));
    const name = (id) => ALL.find((leaf) => leaf.id === id).name;
    const set = (id) => one('.oak-row-set', row(name(id)));
    await tap(tab('Moje'));
    assert.equal(set('relist'), null, 'set where one sells');
    for (const [id, place] of [['chosen-order', 'board'], ['own-posters', 'board/wanted']]) {
      assert.equal(set(id).textContent, 'Ustaw');
      await tap(set(id));
      assert.equal(went.at(-1), place);
    }
    await tap(set('quick-scrap'));
    assert.equal(globalThis.location.hash, '#/oboz/craft-table');
    assert.deepEqual(seen, choices);
    // The setting is on the table's Przedmioty, not on the tab it opens with.
    const { craftTableSection } = await import('../src/client/craft-table.js');
    const { character } = page.state;
    page.state.character = { bag: [], crafting: { pace: 1, limit: 10, queue: [], materials: [], parts: [], auto: null } };
    const [table] = craftTableSection([], null).flat().filter((part) => part?.querySelector?.('.craft-tabs'));
    assert.deepEqual([...table.querySelectorAll('.segmented-option')].filter((tab) => tab.getAttribute('aria-pressed') === 'true').map((tab) => tab.textContent), ['Przedmioty']);
    page.state.character = character;
    globalThis.location.hash = hash;
    for (const id of choices) page.places.delete(`[data-choice="${id}"]`);
    open(osada());
    await tap(medal('chosen-order'));
    assert.equal(one('.oak-row-set'), null, 'nothing to set before it is taken');
  });

  test('one that could not be taken: the Osada is asked for anew', async () => {
    open(osada());
    answer = () => ({ status: 409, data: { error: { code: 'no_acorn', message: 'Nie masz teraz wolnego żołędzia.' } } });
    await tap(medal('fourth-order'));
    await tap(one('.oak-golden'));
    assert.equal(reloaded, 1);
    assert.ok(!medal('fourth-order').classList.contains('is-taken'));
  });

  test('without an acorn the next one ripens; with every privilege nothing does', async () => {
    open(osada({ left: 0, share: 30, lacks: { 'second-trail': 'Strażnica' } }));
    assert.deepEqual([words('.oak-heart b'), words('.oak-heart small')], ['30%', 'dojrzewa']);
    assert.ok(medal('relist').classList.contains('is-far'));
    await tap(medal('second-trail'));
    assert.deepEqual([words('.oak-row-lacks'), words('.oak-row-wait'), one('.oak-golden')], ['Zadziała, gdy w Obozie stanie Strażnica.', 'Potrzebny żołądź', null]);
    open(osada({ leaves: ALL.map(({ id }) => id), left: 0, share: null }));
    assert.deepEqual([words('.oak-heart b'), one('.oak-heart small'), rows().length, one('.oak-soon')], ['Komplet', null, 30, null]);
  });

  test('what brings the next acorn nearest leads there', async () => {
    const three = '35 × Smażony karp z cebulą, 74 × Babka lancetowata, 30 × Sandacz';
    open(osada({ soon: [{ kind: 'weekly', ready: false, name: three, good: { kind: 'dish', key: 'fried-carp' }, acorn: 25 }, { kind: 'order', ready: true, name: '21 × Kwarc', good: { kind: 'mineral', key: 'quartz' }, acorn: 5 }, { kind: 'wanted', ready: false, name: 'Siwy Sęp', monsterId: 'vulture', acorn: 10 }] }));
    const tiles = all('.oak-soon-tile');
    // On the tile only the picture and the percent; all the goods are in its words for a reader.
    assert.deepEqual(tiles.map((tile) => tile.textContent), ['+25%', '+5%', '+10%']);
    assert.deepEqual(tiles.map((tile) => tile.getAttribute('aria-label')), [`Zlecenie tygodnia: ${three}. 25% żołędzia`, 'Zlecenie: 21 × Kwarc. 5% żołędzia', 'List gończy: Siwy Sęp. 10% żołędzia']);
    for (const tile of tiles) await tap(tile);
    assert.deepEqual(went, ['board', 'board', 'board/wanted']);
  });

  test('a gift among them, by the face of whoever it is for, leads to their place', async () => {
    const gift = (resident, name) => ({ kind: 'gift', ready: true, name, resident, acorn: 1.5 });
    for (const [resident, name, place] of [['smith', 'Żelisław', 'forge'], ['merchant', 'Gościwit', 'market/merchants'], ['headman', 'Bogumił', 'board']]) {
      open(osada({ soon: [gift(resident, name)] }));
      const [tile] = all('.oak-soon-tile');
      assert.deepEqual([tile.textContent, tile.getAttribute('aria-label'), all('.resident-bust', tile).length], ['+1,5%', `Podarunek: ${name}. 1,5% żołędzia`, 1]);
      await tap(tile);
      assert.equal(went.at(-1), place);
    }
  });

  test('the acorns for the standings of before, till the first is spent', async () => {
    const said = (now) => (open(osada(now)), words('.oak-bonus'));
    assert.deepEqual([said({ left: 6, bonus: 4 }), said({ left: 3, bonus: 3 }), said({ left: 2, bonus: 0 })], ['W tym 4 za dawną akceptację u Bractw.', 'To za Twoją dawną akceptację u Bractw.', null]);
  });

  test('below its level the tree sleeps: nothing to tap, the level, what will come, and the acorns that wait', async () => {
    open({ oak: { opensAt: 100, bonus: 3 } });
    assert.ok(one('.oak-tree').classList.contains('is-asleep'));
    assert.deepEqual([all('.oak-tree .oak-medal').length, all('.oak-tree button').length, words('.oak-heart b')], [30, 0, 'Od 100. poziomu']);
    assert.deepEqual([words('.oak-asleep'), words('.oak-asleep-bonus')], ['Dąb obudzi się na 100. poziomie. Od tej pory będą na nim dojrzewać żołędzie, a za każdy wybierzesz przywilej.', 'Za dawną akceptację u Bractw czekają tu na Ciebie 3 żołędzie.']);
    assert.deepEqual(['.oak-row', '.oak-golden', '.oak-soon'].map((selector) => one(selector)), [null, null, null]);
    open({ oak: { opensAt: 100, bonus: 1 } });
    assert.equal(words('.oak-asleep-bonus'), 'Za dawną akceptację u Bractw czeka tu na Ciebie 1 żołądź.');
    open({ oak: { opensAt: 100, bonus: 0 } });
    assert.equal(one('.oak-asleep-bonus'), null);
    // No line of it beside the board, and no dot.
    assert.deepEqual([oak.oakLine(data, () => {}), oak.oakWaits(data)], [null, false]);
  });

  test('its address opens the window over the board: from elsewhere, and on the open board once the page has closed its sheets', async () => {
    const { mountSettlement } = await import('../src/client/screens/settlement.js');
    const before = { history: globalThis.history, remove: globalThis.window.removeEventListener, character: page.state.character };
    const address = [];
    globalThis.history = { state: null, replaceState: (_, __, hash) => address.push(hash) };
    globalThis.window.removeEventListener = () => {};
    page.state.character = { ...page.state.character, id: 1, level: 60, classLevel: 60, gold: 100 };
    page.state.content.animations = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8'));
    answer = () => ({ data: { settlement: { ...osada(), name: 'Rozstaje', description: 'Osada za puszczą.', places: [{ id: 'oak', name: 'Dąb Bractw', x: 50, y: 17, feature: 'oak' }], residents: [], board: { slots: [], weekly: null } } } });
    const shown = () => [dialog.open, all('.oak-tree').length];
    const board = async (params) => {
      dialog.close();
      dialog.replaceChildren();
      const mounted = mountSettlement(globalThis.document.createElement('main'), { params });
      await settled();
      return mounted;
    };
    const fromElsewhere = await board({ place: 'oak' });
    assert.deepEqual([shown(), address], [[true, 1], ['#/osada']]);
    fromElsewhere.unmount();
    const open = await board({});
    assert.deepEqual(shown(), [false, 0]);
    // As route() in app.js: the screen follows the address, then whatever sheet was open closes.
    assert.equal(open.follow({ place: 'oak' }), true);
    dialog.close();
    await settled();
    assert.deepEqual([shown(), address], [[true, 1], ['#/osada', '#/osada']]);
    open.unmount();
    globalThis.history = before.history;
    globalThis.window.removeEventListener = before.remove;
    page.state.character = before.character;
  });

  test('the line beside the board, the dot, and the share of an acorn where something ripens it', () => {
    const line = (now) => oak.oakLine(now, () => {});
    assert.deepEqual([line(osada()), line(osada({ left: 0 })), line(osada({ left: 0, share: null }))].map((shown) => words('small', shown)), ['2 żołędzie do wydania', 'Dojrzewa żołądź', 'Masz wszystkie przywileje']);
    assert.equal(words('.oak-line-share', line(osada())), '45%');
    // In one row over the notes of the Tablica (3549).
    const short = (now) => oak.oakLine(now, () => {}, { short: true });
    assert.deepEqual([osada(), osada({ left: 0 }), osada({ left: 0, share: null })].map((now) => words('.oak-line-share', short(now))), ['2 żołędzie · 45%', '45%', 'Masz wszystkie przywileje']);
    assert.deepEqual([osada(), osada({ left: 0, share: null })].map((now) => all('.oak-bar', short(now)).length), [1, 0]);
    assert.deepEqual([osada(), osada({ left: 0 }), {}].map(oak.oakWaits), [true, false, false]);
    assert.equal(oak.acornChip(2.5).textContent, '+2,5%');
    assert.deepEqual([oak.acornChip(undefined), oak.tradeAcorn({ today: 1, daily: 10 })].map(Boolean), [false, false]);
    assert.equal(oak.tradeAcorn({ today: 5, daily: 10, acorn: { today: 2.5, daily: 5 } }).textContent, 'Dziś z tego handlu: 2,5% żołędzia z 5%.');
  });
});
