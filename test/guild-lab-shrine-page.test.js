// The Laboratorium's technologies in pockets (3804) and the Kącina's three gods side by side
// (3803; the author, 28.12.2026: „takie interfejsy zakładkowe i generyczne musimy je powoli
// zmieniać na kafelki”), on just enough of a page (helpers/narrator-page.js).
// DECISIONS.md, „Kącina i Laboratorium w kafelkach”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const guilds = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const texts = { ...guilds.seat.texts, ...guilds.laboratory.texts };
const building = (id, name, level, extra = {}) => ({
  id,
  name,
  accusative: name,
  level,
  maxLevel: 30,
  preferred: false,
  effect: level > 0 ? `+${level}% XP z wypraw` : null,
  nextEffect: `+${level + 1}% XP z wypraw`,
  resource: { id: 'wood', name: 'Drewno', genitive: 'drewna' },
  next: { level: level + 1, cost: { gold: 1000, resource: 100 }, collected: { gold: 1000, resource: 50 }, surplus: { gold: 0, resource: 0 } },
  room: { gold: 5000, resource: 500 },
  have: { gold: 700, resource: 40 },
  ...extra,
});
const LAB = () => ({
  guild: { name: 'Dębowa Straż', tag: 'DS' },
  canMark: true,
  locked: false,
  buildings: [building('guild-banner', 'Taktyka', 4), building('mechanics', 'Mechanika', 0), building('economy', 'Gospodarka', 7, { preferred: true }), building('recruitment', 'Werbunek', 10, { maxLevel: 10, next: null, nextEffect: null })],
  rules: { maxLevel: 30, quick: { gold: [100, 500, 1000], resource: [10, 50, 100] } },
  texts,
});
const god = (id, name, votes, voters = [], mine = false) => ({ id, name, genitive: name, title: `opis: ${name}`, bonus: `+5% ${id}`, domain: `próby ${id}`, votes, voters, mine });
const SHRINE = (mine = null) => ({
  guild: { name: 'Dębowa Straż', tag: 'DS' },
  week: '2026-12-28',
  patron: god('swarog', 'Swaróg', 0),
  shrine: { id: 'shrine', name: 'Kącina' },
  vote: { mine, leading: 'weles', tied: false, gods: [god('perun', 'Perun', 1, ['Bogna'], mine === 'perun'), god('weles', 'Weles', 2, ['Jagienka', 'Radosław']), god('mokosz', 'Mokosz', 0)] },
  texts: guilds.shrine.texts,
});

let asked;
let answers;
let screen;
let mounted;
// The game's one window (index.html's #sheet).
let dialog;

const under = (node, name) => node.find((one) => one.classList.contains(name));
const plain = (text) => text.replace(/\s+/g, ' ').trim();
const buttonNamed = (node, words) => node.find((one) => one.tagName === 'BUTTON' && plain(one.textContent) === words)[0];
const windowNow = () => (dialog.open ? dialog : undefined);
const tap = async (node) => {
  node.click();
  await settled();
};

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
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
    const answer = answers[path] ?? {};
    return new Response(JSON.stringify(typeof answer === 'function' ? answer(body) : answer), { status: 200 });
  };
});
beforeEach(() => {
  asked = [];
  screen = globalThis.document.createElement('main');
  page.state.character = { id: 1, name: 'Próbna', level: 60, classLevel: 60, classId: 'mage', guildTag: 'DS', features: ['guilds'], activity: null, bag: [], equipment: {} };
});
afterEach(() => {
  mounted?.unmount?.();
  mounted = null;
  dialog.close();
});

describe('the Laboratorium', () => {
  const PATH = '/api/guild/laboratory';
  const pockets = () => under(screen, 'seat-pocket');
  const open = () => plain(under(screen, 'guild-seat-building')[0].textContent);
  const mount = async () => {
    const { mountGuildSeat } = await import('../src/client/guild-seat.js');
    mounted = mountGuildSeat(screen, { path: PATH, shrine: false, picture: () => null });
    await settled();
  };
  beforeEach(() => {
    answers = { [PATH]: LAB(), [`${PATH}/donate`]: () => ({ ...LAB(), text: 'Wpłata.' }), [`${PATH}/prefer`]: () => LAB() };
  });

  test('all the technologies at a glance: level, name, how much of the next one is there, and the one the leader marked open first', async () => {
    await mount();
    assert.deepEqual(
      pockets().map((one) => [plain(under(one, 'seat-pocket-level')[0].textContent), plain(under(one, 'seat-pocket-name')[0].textContent), under(one, 'seat-pocket-bar')[0].children[0].style.width]),
      [
        ['4/30', 'Taktyka', '75%'],
        ['0/30', 'Mechanika', '75%'],
        ['7/30', 'Gospodarka', '75%'],
        ['10/10', 'Werbunek', '100%'],
      ],
    );
    assert.deepEqual(pockets().map((one) => one.classList.contains('seat-pocket--preferred')), [false, false, true, false]);
    assert.match(pockets()[2].getAttribute('aria-label'), /^Gospodarka\. Preferowana\. Poziom 7 z 30\. \+7% XP z wypraw$/);
    assert.match(open(), /^Gospodarka ?Poziom 7 z 30 ?Preferowana ?Teraz: \+7% XP z wypraw ?Na 8\. poziomie: \+8% XP z wypraw/);
  });

  test('a tap opens another under the pockets, it stays open after a donation, and that asks first', async () => {
    await mount();
    await tap(pockets()[0]);
    assert.match(open(), /^Taktyka ?Poziom 4 z 30/);
    assert.equal(under(screen, 'guild-seat-building').length, 1);
    const [gold, wood] = screen.find((one) => one.tagName === 'INPUT');
    gold.value = '500';
    wood.value = '';
    await tap(under(screen, 'guild-seat-send')[0]);
    assert.equal(asked.length, 1, 'nothing goes before the answer');
    await tap(buttonNamed(windowNow(), texts.donate));
    assert.deepEqual(asked.at(-1), { path: `${PATH}/donate`, body: { buildingId: 'guild-banner', gold: 500, resource: 0 } });
    assert.match(open(), /^Taktyka/);
    await tap(under(screen, 'guild-seat-mark')[0]);
    assert.deepEqual(asked.at(-1), { path: `${PATH}/prefer`, body: { buildingId: 'guild-banner', preferred: true } });
  });

  test('on its top level there is nothing to give, and the bonuses of all of them are in one window', async () => {
    await mount();
    await tap(pockets()[3]);
    assert.ok(open().includes(plain(texts.top)));
    assert.equal(under(screen, 'guild-seat-send').length, 0);
    const ways = under(screen, 'notice-way');
    assert.deepEqual(ways.map((one) => plain(one.textContent)), [texts.bonusesTitle, texts.whoGave, 'Jak to działa?']);
    await tap(ways[0]);
    assert.deepEqual(windowNow().find((one) => one.tagName === 'LI').map((one) => plain(one.textContent)), ['Taktyka+4% XP z wypraw', 'Gospodarka+7% XP z wypraw', 'Werbunek+10% XP z wypraw']);
    dialog.close();
    await tap(ways[1]);
    assert.equal(globalThis.location.hash, '#/gildia/guild');
  });

  test('without a bonus yet there is no such window, and outside a guild only the words', async () => {
    answers[PATH] = { ...LAB(), buildings: LAB().buildings.slice(1, 2) };
    await mount();
    assert.deepEqual(under(screen, 'notice-way').map((one) => plain(one.textContent)), [texts.whoGave, 'Jak to działa?']);
    mounted.unmount();
    answers[PATH] = { guild: null, texts };
    await mount();
    assert.equal(pockets().length, 0);
    assert.ok(plain(screen.textContent).includes(plain(texts.noGuild)));
  });
});

describe('the Kącina', () => {
  const PATH = '/api/guild/shrine';
  const gods = () => under(screen, 'shrine-god');
  const looked = () => plain(under(screen, 'shrine-open')[0].textContent);
  const mount = async () => {
    const { guildShrineCard } = await import('../src/client/guild-shrine.js');
    screen.append(guildShrineCard());
    await settled();
  };

  test('the patron with its bonus, then the three gods with their votes, the one that leads looked at first', async () => {
    answers = { [PATH]: SHRINE() };
    await mount();
    assert.match(plain(under(screen, 'shrine-patron')[0].textContent), /^Opiekun tego tygodnia ?do niedzieli ?Swaróg ?opis: Swaróg ?Premia: \+5% swarog ?Próby: próby swarog$/);
    assert.deepEqual(gods().map((one) => plain(one.textContent)), ['Perun1 głos', 'Weles2 głosy', 'Mokosz0 głosów']);
    assert.deepEqual(gods().map((one) => one.classList.contains('shrine-god--leading')), [false, true, false]);
    assert.match(looked(), /^Weles ?opis: Weles ?Premia: \+5% weles ?Próby: próby weles ?Głosowali: Jagienka, Radosław\. ?Głosuj$/);
    assert.match(plain(screen.textContent), /Teraz prowadzi: Weles\./);
  });

  test('a tap tells of another god, and a vote for it asks first and stays marked', async () => {
    answers = { [PATH]: SHRINE(), [`${PATH}/vote`]: () => ({ ...SHRINE('perun'), text: 'Głos oddany.' }) };
    await mount();
    await tap(gods()[0]);
    assert.match(looked(), /^Perun ?opis: Perun.*Głosowali: Bogna\. ?Głosuj$/);
    await tap(under(screen, 'shrine-cast')[0]);
    assert.equal(asked.some(({ path }) => path.endsWith('/vote')), false);
    await tap(buttonNamed(windowNow(), guilds.shrine.texts.cast));
    assert.deepEqual(asked.find(({ path }) => path.endsWith('/vote')), { path: `${PATH}/vote`, body: { god: 'perun', week: '2026-12-28' } });
    assert.equal(under(gods()[0], 'shrine-mine').length, 1);
    assert.match(gods()[0].getAttribute('aria-label'), /Twój głos$/);
    // One vote a week: no more buttons.
    assert.equal(under(screen, 'shrine-cast').length, 0);
    assert.match(plain(screen.textContent), /Twój głos: Perun\./);
  });

  test('a week without a patron and a guildless character have their words', async () => {
    answers = { [PATH]: { ...SHRINE(), patron: null, vote: { ...SHRINE().vote, leading: null } } };
    await mount();
    assert.ok(plain(screen.textContent).includes(plain(guilds.shrine.texts.patronNone)));
    assert.match(looked(), /^Perun/);
    assert.ok(plain(screen.textContent).includes(plain(guilds.shrine.texts.noVotes)));
    screen = globalThis.document.createElement('main');
    answers = { [PATH]: { guild: null, texts: guilds.shrine.texts } };
    await mount();
    assert.equal(gods().length, 0);
    assert.ok(plain(screen.textContent).includes(plain(guilds.shrine.texts.noGuild)));
  });
});
