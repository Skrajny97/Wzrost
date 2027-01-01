// The Profesje's board of squares (src/client/screens/professions.js,
// square-doors.js; DECISIONS.md, „Profesje jako plansza kwadratów (#375)”),
// on just enough of a page (helpers/narrator-page.js): the eight professions
// in the order of their rows, each with its level or the work under way
// there and the gold dot while a report waits, one opened later under its
// lock; the Awatar's square last while one of the two is still to buy, gone
// once both are; the System's rules at the bottom behind "Jak to działa?",
// and on the page itself once the narrator asks to read them; and the
// Awatar's page with the next one's offer, or back to the tab once both are
// bought.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { narratorPage } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();
const ROWS = [
  ['herbalism', 'mining'],
  ['alchemy', 'jewelcrafting'],
  ['crafting', 'farming'],
  ['cooking', 'fishing'],
];
const NAMES = { herbalism: 'Zielarstwo', mining: 'Górnictwo', alchemy: 'Alchemia', jewelcrafting: 'Jubilerstwo', crafting: 'Rzemiosło', farming: 'Rolnictwo', cooking: 'Gotowanie', fishing: 'Rybołówstwo' };
const HOUR = 3600000;

describe("the Profesje's board of squares", () => {
  let state;
  let screen;
  let format;
  let kept;
  let replaced;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { character: state.character, content: state.content, user: state.user, location: globalThis.location };
    state.user = { testMode: false };
    state.content = { ...state.content, how: { professions: content.professionsHow } };
    globalThis.location = { hash: '#/profesje', replace: (hash) => (replaced = hash) };
    screen = await import('../src/client/screens/professions.js');
    format = await import('../src/client/format.js');
  });
  after(() => {
    state.character = kept.character;
    state.content = kept.content;
    state.user = kept.user;
    globalThis.location = kept.location;
  });

  // The Profesje as the server sends them: levels 1–8 in the rows' order,
  // `locked` opened at level 40, the Awatary bought as asked.
  const professions = ({ owned = false, second = false, locked = [], avatarWork = null } = {}) => ({
    rows: ROWS,
    list: ROWS.flat().map((id, index) => ({ id, name: NAMES[id], level: index + 1, ...(locked.includes(id) ? { locked: true, unlockLevel: 40 } : {}) })),
    avatar: {
      owned,
      name: 'Awatar Systemu',
      price: 10000,
      description: 'Pracuje w profesjach obok postaci.',
      activity: avatarWork,
      second: { owned: second, name: 'Drugi Awatar Systemu', price: 200000, description: 'Pracuje obok postaci i pierwszego Awatara.', activity: null },
    },
  });
  // The screen for a character of `character`, in the page's body.
  function show(character, params = {}) {
    state.character = { id: 1, name: 'Druh', level: 50, gold: 12000, activity: null, ...character };
    replaced = null;
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    screen.mountProfessions(container, { params, navigate() {} });
    return container;
  }
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const squares = (root) =>
    byClass(root, 'combat-door').map((door) => ({
      name: byClass(door, 'combat-door-name')[0].textContent,
      note: byClass(door, 'combat-door-level')[0]?.textContent ?? null,
      href: door.getAttribute('href'),
      locked: door.classList.contains('combat-door--locked'),
      dot: byClass(door, 'community-dot').length > 0,
    }));
  const gold = (amount) => `${format.formatNumber(amount)} złota`;

  test('eight squares in the rows’ order with their levels, then the Awatar’s with its price', () => {
    const root = show({ professions: professions() });
    const shown = squares(root);
    assert.deepEqual(
      shown.map(({ name, note, href }) => [name, note, href]),
      [
        ['Zielarstwo', 'poz. 1', '#/profesje/zielarstwo'],
        ['Górnictwo', 'poz. 2', '#/profesje/gornictwo'],
        ['Alchemia', 'poz. 3', '#/profesje/alchemia'],
        ['Jubilerstwo', 'poz. 4', '#/profesje/jubilerstwo'],
        ['Rzemiosło', 'poz. 5', '#/profesje/rzemieslnictwo'],
        ['Rolnictwo', 'poz. 6', '#/profesje/rolnictwo'],
        ['Gotowanie', 'poz. 7', '#/profesje/gotowanie'],
        ['Rybołówstwo', 'poz. 8', '#/profesje/rybolowstwo'],
        ['Awatar Systemu', gold(10000), '#/profesje/awatar'],
      ],
    );
    assert.ok(shown.every((square) => !square.dot && !square.locked));
    // Nine squares: four in a row on a computer, the ninth under them.
    assert.ok(byClass(root, 'combat-doors')[0].classList.contains('combat-doors--eight'));
    // The narrator's place over the squares.
    assert.equal(root.find((node) => node.getAttribute('data-guide') === 'professions-list').length, 1);
  });

  test('the second Awatar’s square once the first is bought, and none once both are', () => {
    assert.deepEqual(squares(show({ professions: professions({ owned: true }) })).at(-1), {
      name: 'Drugi Awatar Systemu',
      note: gold(200000),
      href: '#/profesje/awatar',
      locked: false,
      dot: false,
    });
    const both = show({ professions: professions({ owned: true, second: true }) });
    assert.equal(squares(both).length, 8);
    assert.equal(squares(both).at(-1).name, 'Rybołówstwo');
    // The cards of the Awatary bought are gone from the tab.
    assert.equal(byClass(both, 'avatar-card').length, 0);
  });

  test('the work under way under its profession’s name, the gold dot while a report waits', () => {
    const now = Date.now();
    const root = show({
      activity: { kind: 'herbs', startedAt: now - HOUR, endsAt: now - 5000 },
      professions: professions({ owned: true, avatarWork: { kind: 'minerals', startedAt: now, endsAt: now + HOUR } }),
    });
    const [herbalism, mining, alchemy] = squares(root);
    assert.deepEqual([herbalism.note, herbalism.dot], ['Raport gotowy', true]);
    assert.deepEqual([mining.note, mining.dot], ['Pracuje Awatar', false]);
    assert.deepEqual([alchemy.note, alchemy.dot], ['poz. 3', false]);
  });

  test('a profession opened later is grey under its lock, without a link, with its level', () => {
    const fishing = squares(show({ professions: professions({ locked: ['fishing'] }) })).find((square) => square.name === 'Rybołówstwo');
    assert.deepEqual(fishing, { name: 'Rybołówstwo', note: 'od poz. 40', href: null, locked: true, dot: false });
  });

  // The narrator asks to read them („Najpierw przeczytaj, co mówi o nich System.”), and no tap
  // gets through to the button while he speaks (664).
  test('the System’s rules at the very bottom, behind „Jak to działa?”, and on the page itself for the narrator', () => {
    const root = show({ professions: professions() });
    const last = root.childNodes.at(-1);
    assert.equal(last.getAttribute('data-guide'), 'professions-intro');
    assert.equal(last.textContent, 'Jak to działa?');
    const rules = content.professionsHow;
    assert.deepEqual(rulesOf(page, last), rules.map(({ name, text }) => `${name}${text}`));
    for (const listener of last.listeners.unfold) listener({ currentTarget: last });
    assert.equal(byClass(last, 'how-button').length, 0);
    assert.deepEqual(
      byClass(last, 'system-text').map((line) => line.textContent),
      rules.map(({ name, text }) => `${name}. ${text}`),
    );
  });

  test('the Awatar’s page offers the next one to buy, and leads back to the tab once both are bought', () => {
    const root = show({ professions: professions({ owned: true }) }, { profession: 'awatar' });
    assert.equal(byClass(root, 'page-title')[0].textContent, 'Drugi Awatar Systemu');
    const card = byClass(root, 'avatar-card')[0];
    assert.equal(byClass(card, 'avatar-price')[0].textContent.trim(), `${format.formatNumber(200000)} złota, jednorazowo i na zawsze`);
    assert.ok(card.textContent.includes(`Brakuje jeszcze ${format.formatNumber(188000)} złota.`));
    const buy = card.find((node) => node.tagName === 'BUTTON')[0];
    assert.equal(buy.textContent, 'Kup drugiego Awatara');
    assert.notEqual(buy.getAttribute('disabled'), null);
    assert.equal(replaced, null);
    show({ professions: professions({ owned: true, second: true }) }, { profession: 'awatar' });
    assert.equal(replaced, '#/profesje');
  });
});
