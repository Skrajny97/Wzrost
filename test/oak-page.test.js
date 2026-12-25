// The oak of the Bractwa in the Osada on the page (src/client/oak.js;
// DECISIONS.md, „Dąb Bractw w Osadzie”), on just enough of a page
// (helpers/narrator-page.js): the thirty privileges and what a tap on each
// says, one taken for an acorn, the acorns in words, what brings the next one
// nearest, the Bractwa's standings with their rewards, and how much of an
// acorn reputation is wherever it is given.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const ALL = e.oakPrivileges(content);
const boughs = [...new Set(ALL.map((one) => one.brotherhood))].map((id) => ({ id, leaves: ALL.filter((one) => one.brotherhood === id).map(({ id: leaf, name, text }) => ({ id: leaf, name, text })) }));
const standing = (points) => {
  const { standings } = content.settlement;
  const index = standings.findLastIndex((one) => points >= one.points);
  return { ...standings[index], index, next: standings[index + 1] ?? null, toNext: standings[index + 1] ? standings[index + 1].points - points : null };
};
const osada = (oak = {}, reputation = { hunters: 1490, herbalists: 320, smiths: 900, merchants: 70 }) => ({
  oak: { leaves: [], left: 2, share: 45, lacks: {}, soon: [], ...oak },
  brotherhoods: content.settlement.brotherhoods.map((one) => ({ ...one, points: reputation[one.id], standing: standing(reputation[one.id]), perks: { now: [`${one.short}: teraz`], next: [`${one.short}: potem`] }, reward: null })),
  brotherhoodsPanel: content.settlement.brotherhoodsPanel,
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
    state.content = { ...state.content, oak: { boughs } };
    dialog = globalThis.document.createElement('dialog');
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
  const tap = async (element) => {
    element.click();
    await settled();
  };

  test('thirty privileges, those taken ticked and the rest calling while there is an acorn', () => {
    open(osada({ leaves: ['relist', 'big-game'] }));
    assert.equal(all('.oak-tree .oak-medal').length, 30);
    assert.deepEqual([medal('relist').classList.contains('is-taken'), one('.oak-tick', medal('relist')) !== null, medal('more-beds').classList.contains('is-ready')], [true, true, true]);
    assert.deepEqual([words('.oak-heart b'), words('.oak-heart small')], ['2 żołędzie', 'następny: 45%']);
    // The one shown at first is not taken, and does something already.
    assert.equal(words('.oak-card h3'), 'Czwarte zlecenie');
    open(osada({ leaves: ['fourth-order'], lacks: { 'second-trail': 'Strażnica' } }));
    assert.equal(words('.oak-card h3'), 'Ślad elity');
  });

  test('a tap says what a privilege does, and the gold button takes it', async () => {
    open(osada());
    await tap(medal('second-trail'));
    assert.deepEqual([words('.oak-card h3'), words('.oak-card-words p')], ['Drugi trop', 'Strażnica tropi dla Ciebie dwa stwory naraz.']);
    assert.ok(medal('second-trail').classList.contains('is-on') && !medal('fourth-order').classList.contains('is-on'));
    answer = () => ({ data: { settlement: osada({ leaves: ['second-trail'], left: 1 }) } });
    await tap(one('.oak-golden'));
    assert.deepEqual(sent, [{ path: '/api/settlement/oak', body: { leaf: 'second-trail' } }]);
    assert.ok(medal('second-trail').classList.contains('is-taken'));
    assert.deepEqual([words('.oak-heart b'), words('.oak-note'), one('.oak-golden')], ['1 żołądź', 'Masz go', null]);
  });

  test('one that could not be taken: the Osada is asked for anew', async () => {
    open(osada());
    answer = () => ({ status: 409, data: { error: { code: 'no_acorn', message: 'Nie masz teraz wolnego żołędzia.' } } });
    await tap(one('.oak-golden'));
    assert.equal(reloaded, 1);
    assert.ok(!medal('fourth-order').classList.contains('is-taken'));
  });

  test('without an acorn the next one ripens; with every privilege nothing does', async () => {
    open(osada({ left: 0, share: 30, lacks: { 'second-trail': 'Strażnica' } }));
    assert.deepEqual([words('.oak-heart b'), words('.oak-heart small'), words('.oak-note'), one('.oak-golden')], ['30%', 'dojrzewa', 'Potrzebny żołądź', null]);
    assert.ok(medal('relist').classList.contains('is-far'));
    await tap(medal('second-trail'));
    assert.equal(words('.oak-card-lacks'), 'Zadziała, gdy w Obozie stanie Strażnica.');
    open(osada({ leaves: ALL.map(({ id }) => id), left: 0, share: null }));
    assert.deepEqual([words('.oak-heart b'), one('.oak-heart small'), words('.oak-note'), one('.oak-soon')], ['Komplet', null, 'Masz go', null]);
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

  test('the four standings, each unfolded by a tap, and the reward of a new one', async () => {
    const now = osada();
    now.brotherhoods.find((one) => one.id === 'smiths').reward = { standings: ['Stały klient', 'Zaufany'], goods: [{ kind: 'gold', name: 'Złoto', count: 1000 }] };
    open(now);
    const heads = all('.oak-standing-head');
    assert.deepEqual(heads.map((head) => words('strong', head)), ['Łowcy: Przyjaciel', 'Zielarze: Stały klient', 'Kowale: Zaufany', 'Kupcy: Znajomy']);
    assert.deepEqual(heads.map((head) => words('small', head).replace(/\s/g, ' ')), ['najwyższy stopień', '320 z 700', '900 z 1400', '70 z 250']);
    const [, herbalists] = all('.oak-standing');
    assert.equal(one('.oak-standing-gives', herbalists).hidden, true);
    await tap(heads[1]);
    assert.deepEqual([one('.oak-standing-gives', herbalists).hidden, heads[1].getAttribute('aria-expanded')], [false, 'true']);
    assert.ok(herbalists.textContent.includes('Zielarze: teraz') && herbalists.textContent.includes('Na stopniu Zaufany:'));
    assert.ok(words('.oak-reward p').includes('Stały klient i Zaufany'));
    answer = () => ({ data: { settlement: osada(), reward: { goods: [{ name: 'Złoto', count: 1000 }] } } });
    await tap(one('.oak-reward button'));
    assert.deepEqual(sent, [{ path: '/api/settlement/brotherhoods/reward', body: { brotherhood: 'smiths' } }]);
    assert.equal(one('.oak-reward'), null);
    // What was unfolded stays so.
    assert.equal(one('.oak-standing-gives', all('.oak-standing')[1]).hidden, false);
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

  test('the line beside the board, the dot, and the share of an acorn where reputation is given', () => {
    const line = (now) => oak.oakLine(now, () => {});
    assert.deepEqual([line(osada()), line(osada({ left: 0 })), line(osada({ left: 0, share: null }))].map((shown) => words('small', shown)), ['2 żołędzie do wydania', 'Dojrzewa żołądź', 'Masz wszystkie przywileje']);
    assert.equal(words('.oak-line-share', line(osada())), '45%');
    const rewarded = osada({ left: 0 });
    rewarded.brotherhoods[0].reward = { standings: [], goods: [] };
    assert.deepEqual([osada(), osada({ left: 0 }), rewarded, { brotherhoods: [] }].map(oak.oakWaits), [true, false, true, false]);
    assert.equal(oak.acornChip(2.5).textContent, '+2,5%');
    assert.deepEqual([oak.acornChip(null), oak.tradeAcorn({ today: 1, daily: 10 })].map(Boolean), [false, false]);
    assert.equal(oak.tradeAcorn({ today: 5, daily: 10, acorn: { today: 2.5, daily: 5 } }).textContent, 'Dziś z tego handlu: 2,5% żołędzia z 5%.');
  });
});
