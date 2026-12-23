// The pack's card and a resident's table with a complete collection
// (src/client/cards.js, src/client/pack-fx.js; the author, 23.12.2026: „Może
// po zapełnieniu i wbiciu kart na 5 poziom otwiera się możliwość zbierania
// kart właśnie na sprzedaż jako duplikaty?”): one plain line says it, the
// packs are bought and opened as before, and a copy past the top level is
// named so, not as a level gained. DECISIONS.md, „Pełna kolekcja kart i
// karty oddane”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const texts = content.cards.texts;

describe('the packs and the residents\' tables with a complete collection', () => {
  let cards;
  let pack;
  let table;
  // The tabs mounted by a test, taken off after it.
  let tabs = [];
  const card = (id, name, more = {}) => ({ id, name, type: 'strength', typeName: 'Siła', typeIcon: 'axe', level: 5, attack: 3, life: 5, rarity: 'common', rarityName: 'pospolita', color: '#9d9d9d', ...more });
  const view = () => ({
    starter: true,
    deck: null,
    deckSize: 12,
    staked: { today: 0, limit: 10 },
    match: null,
    types: [],
    texts: { win: [], loss: [], draw: [], rules: [], pack: texts.pack },
    effects: { slots: 2, owned: [], deck: [], texts: content.cards.effects.texts },
    pack: {
      full: 900, price: 900, discount: 0, standing: 'Obcy', most: 0.4, count: 3, bought: false, second: { price: 2700, times: 3, bought: false }, found: 1,
      odds: [{ rarity: 'common', name: 'pospolita', color: '#9d9d9d', any: 1, last: 1 }], missing: 0, complete: true, effectsComplete: true, effectChance: 0.25, ...pack,
    },
    residents: [
      { id: 'herbalist', name: 'Jagna', place: 'herbalist', gender: 'f', with: 'z Jagną', of: 'Jagny', deck: 'Zielona talia', style: 'Leczy swoje karty.', icon: 'dice', after: 2, top: false, stake: 120, win: 240, chance: 0.1, beaten: true, left: 0, missing: 0, complete: true, size: 12, cards: [], texts: { win: [], loss: [], draw: [] }, ...table },
    ],
  });
  const json = (body) => new Response(JSON.stringify(body), { status: 200 });
  const opened = [card('wolf', 'Wilk', { extra: true }), card('fox', 'Lis', { extra: true }), card('likho', 'Licho', { level: 2 })];

  before(async () => {
    await page.ready;
    globalThis.window.scrollBy = () => {};
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.fetch = async (path, options = {}) => {
      if (path === '/api/cards' && (options.method ?? 'GET') === 'GET') return json({ cards: view() });
      if (path === '/api/cards/pack/open' || path === '/api/cards/pack') return json({ cards: view(), pack: opened });
      return json({ duel: null });
    };
    // Without the animations the pack's cards lie on the page at once.
    (await import('../src/client/motion.js')).setMotion('off');
    cards = await import('../src/client/cards.js');
  });
  beforeEach(() => {
    pack = {};
    table = {};
    page.state.character = { id: 1, name: 'Ala', gold: 1000, features: ['community'], tutorial: null };
  });

  afterEach(() => {
    for (const tab of tabs) tab.unmount();
    tabs = [];
  });

  async function mounted(options) {
    const holder = globalThis.document.createElement('div');
    globalThis.document.body.append(holder);
    tabs.push(cards.mountCards(holder, options));
    await settled();
    return { lines: () => holder.find((node) => node.tagName === 'P').map((node) => node.textContent), button: (text) => holder.find((node) => node.tagName === 'BUTTON' && node.textContent.startsWith(text))[0] };
  }

  test('one line says the collection is complete; the packs sell and open, and their copies are extra ones', async () => {
    const { lines, button } = await mounted({ page: 'packs' });
    assert.equal(lines().filter((line) => line === texts.pack.complete).length, 1);
    assert.ok(lines().some((line) => line.endsWith(content.cards.effects.texts.packComplete)));
    assert.ok(!lines().some((line) => line.includes('Masz już wszystkie karty.')));
    assert.ok(!button('Kup pakiet za').disabled);
    button('Otwórz pakiet').click();
    for (let wait = 0; wait < 20 && !lines().some((line) => line.includes('Dodatkowe sztuki')); wait += 1) await settled();
    const said = lines().find((line) => line.includes('Dodatkowe sztuki'));
    assert.equal(said, 'Na wyższy poziom wchodzą: Licho. Dodatkowe sztuki: Wilk i Lis.');
  });

  test('before that the pack tells what is missing, and nothing of extra copies', async () => {
    pack = { complete: false, missing: 7, effectsComplete: true, effectChance: 0 };
    const { lines } = await mounted({ page: 'packs' });
    assert.ok(!lines().includes(texts.pack.complete));
    assert.ok(lines().some((line) => line.includes('W kolekcji brakuje Ci jeszcze 7 kart.')));
  });

  test('a resident\'s table: an extra copy with a complete collection, and when they come with its deck done but not the rest', async () => {
    const full = await mounted({ resident: 'herbalist' });
    assert.ok(full.lines().includes('Udało Ci się zebrać wszystkie karty stworów na najwyższym poziomie, więc karta stąd to dodatkowa sztuka, na sprzedaż albo wymianę.'));
    assert.ok(full.lines().some((line) => line.includes('10% szansy na kartę z jej talii')));
    table = { complete: false };
    const done = await mounted({ resident: 'herbalist' });
    assert.ok(done.lines().includes('Wszystkie karty z tej talii udało Ci się już zebrać na najwyższym poziomie. Dodatkowe sztuki trafisz tu, gdy zbierzesz tak wszystkie karty stworów.'));
    assert.ok(!done.lines().some((line) => line.includes('szansy na kartę')));
  });
});
