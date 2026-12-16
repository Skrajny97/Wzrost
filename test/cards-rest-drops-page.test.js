// „Rozegraj pozostałe partie” at a card table (src/client/cards.js,
// playRest, #338) and the window of the cards it won (#379, the author,
// 16.12.2026: „Przy stoczeniu pozostałych walk kartami z mieszkańcami
// Osady/ze Szczęsnym niech pokazuje się okienko z informacją jeśli dropnęło
// jakąś kartę nam”): with a card won, a window of the cards first, each
// with the match it came from, and „Dalej” (or the window closed) to the
// summary; without one, the summary at once.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();

describe('„Rozegraj pozostałe partie” and the cards it won', () => {
  let cards;
  let dialog;
  // The ends of the matches the server plays, in their order.
  let ends;
  let today;
  const creature = (id, name) => ({ id, name, type: 'beast', level: 1, attack: 3, life: 5, rarity: 'common', color: '#9d9d9d' });
  const effect = { id: 'fury', name: 'Furia', effect: true, level: 1, short: '+40% ciosu', text: 'Twoja karta bije mocniej.', rarity: 'rare', color: '#3a7bd5' };
  // Jagna's table, as GET /api/cards brings it, with a whole deck and
  // `today` staked matches played.
  const view = () => ({
    starter: true,
    deck: ['wolf'],
    deckSize: 12,
    staked: { today, limit: 5 },
    match: null,
    types: [],
    texts: { win: [], loss: [], draw: [], rules: [] },
    effects: { texts: { firstWin: 'Za pierwszą wygraną dostajesz też kartę efektu: {card}.' } },
    residents: [
      {
        id: 'herbalist',
        name: 'Jagna',
        place: 'herbalist',
        gender: 'f',
        with: 'z Jagną',
        of: 'Jagny',
        deck: 'Zielona talia',
        style: 'Leczy swoje karty.',
        icon: 'dice',
        after: 2,
        top: false,
        stake: 120,
        win: 240,
        chance: 0.1,
        beaten: false,
        left: 3,
        missing: 2,
        size: 12,
        cards: [],
        texts: { win: [], loss: [], draw: [] },
      },
    ],
  });
  const end = (result, more = {}) => ({ result, gold: result === 'won' ? 240 : result === 'drawn' ? 120 : 0, stake: 120, daily: 0, rounds: 5, resident: 'herbalist', ...more });
  const json = (body) => new Response(JSON.stringify(body), { status: 200 });

  before(async () => {
    await page.ready;
    // The game's one sheet (index.html's #sheet), found as the page finds it.
    dialog = globalThis.document.createElement('dialog');
    page.places.set('#sheet', [dialog]);
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.fetch = async (path, options = {}) => {
      const method = options.method ?? 'GET';
      if (path === '/api/cards' && method === 'GET') return json({ cards: view() });
      if (path === '/api/cards/match') return json({ cards: { ...view(), match: { resident: 'herbalist', round: 1 } } });
      if (path === '/api/cards/quick') {
        today += 1;
        return json({ cards: view(), end: ends.shift() });
      }
      if (path.startsWith('/api/cards/duel')) return json({ duel: null });
      return json({});
    };
    cards = await import('../src/client/cards.js');
  });
  beforeEach(() => {
    today = 2;
    dialog.open = false;
    dialog.replaceChildren();
    page.state.character = { id: 1, name: 'Ala', gold: 1000, features: ['community'], tutorial: null };
  });

  // The table's „Rozegraj pozostałe partie” tapped, and the window it
  // opens once the matches are played.
  async function playRest() {
    const holder = globalThis.document.createElement('div');
    globalThis.document.body.append(holder);
    const table = cards.mountCards(holder, { resident: 'herbalist' });
    await settled();
    const [rest] = holder.find((node) => node.tagName === 'BUTTON' && node.textContent.startsWith('Rozegraj pozostałe partie'));
    assert.equal(rest.textContent, 'Rozegraj pozostałe partie (3)');
    rest.click();
    for (let wait = 0; wait < 50 && !dialog.open; wait += 1) await settled();
    assert.ok(dialog.open, 'a window opens');
    return table;
  }
  const title = () => dialog.find((node) => node.tagName === 'H2')[0]?.textContent;
  const texts = (node) => node.find((one) => one.tagName === 'P').map((one) => one.textContent);
  const button = (text) => dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];

  test('a card won: its window first, with the match and who gives it, then „Dalej” to the summary', async () => {
    ends = [end('lost'), end('won', { first: true, card: creature('wolf', 'Wilk') }), end('won')];
    const table = await playRest();
    assert.equal(title(), 'Nowa karta!');
    const drops = dialog.find((node) => node.classList.contains('cards-reward'));
    assert.equal(drops.length, 1);
    assert.deepEqual(texts(drops[0]), ['Partia 2 z 3', 'Za pierwszą wygraną o stawkę Jagna daje Ci kartę:']);
    assert.equal(drops[0].find((node) => node.classList.contains('tcard'))[0].getAttribute('aria-label'), 'Wilk, , poziom 1: Atak 3, Życie 5');
    // „Dalej”: the summary of the three matches, its card line kept.
    button('Dalej').click();
    assert.equal(title(), 'Partie o stawkę');
    const rows = dialog.find((node) => node.classList.contains('bulk-row'));
    assert.equal(rows.length, 3);
    assert.ok(texts(rows[1]).includes('Nowa karta: Wilk.'));
    assert.ok(dialog.open);
    table.unmount();
  });

  test('several cards, an effect card among them: all in one window; closed any other way, the summary still comes', async () => {
    ends = [
      end('won', { card: creature('boar', 'Dzik') }),
      end('drawn'),
      end('won', { first: true, card: creature('wolf', 'Wilk'), effectCard: effect }),
    ];
    const table = await playRest();
    assert.equal(title(), 'Nowe karty!');
    const drops = dialog.find((node) => node.classList.contains('cards-reward'));
    assert.deepEqual(
      drops.map((drop) => texts(drop)),
      [
        ['Partia 1 z 3', 'Jagna daje Ci też kartę ze swojej talii:'],
        ['Partia 3 z 3', 'Za pierwszą wygraną o stawkę Jagna daje Ci kartę:'],
        ['Partia 3 z 3', 'Za pierwszą wygraną dostajesz też kartę efektu: Furia.'],
      ],
    );
    assert.ok(drops[2].find((node) => node.classList.contains('tcard--effect')).length === 1);
    // Closed by its cross or beside it: the summary opens all the same,
    // and once only.
    dialog.close();
    dialog.dispatchEvent({ type: 'close' });
    assert.equal(title(), 'Partie o stawkę');
    assert.ok(dialog.open);
    assert.equal(dialog.find((node) => node.classList.contains('bulk-row')).length, 3);
    dialog.close();
    dialog.dispatchEvent({ type: 'close' });
    assert.equal(dialog.open, false);
    table.unmount();
  });

  test('no card won: the summary at once, as before', async () => {
    ends = [end('lost'), end('won'), end('drawn', { cardGold: 50 })];
    const table = await playRest();
    assert.equal(title(), 'Partie o stawkę');
    assert.equal(dialog.find((node) => node.classList.contains('cards-reward')).length, 0);
    table.unmount();
  });
});
