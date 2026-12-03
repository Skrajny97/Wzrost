// The Propozycje Systemu in the Znajomi (screens/friends.js, 1455): the
// card right under „Zaproś postać”, with the System's line and the
// characters the server drew, each with „Zaproś”. One invited stays in its
// place with „Zaproszono” while the rest of the screen comes anew;
// „Inne propozycje” asks for a new set; with the list full, one line
// instead and nothing asked; with nobody found, the line that says so. On
// just enough of a page (helpers/narrator-page.js). The names are
// synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const words = JSON.parse(readFileSync(new URL('../data/community.json', import.meta.url), 'utf8')).friends.suggestions.texts;

const suggestion = (characterId, name, level) => ({ id: null, characterId, name, guildTag: null, nameColor: null, classId: 'mage', level, classLevel: 3, lastSeen: Date.now() - 3600000, online: false });
const friend = (characterId, name) => ({ id: characterId + 100, characterId, name, guildTag: null, nameColor: null, classId: 'warrior', level: 20, classLevel: 5, status: 'offline', lastSeen: null, sentToday: false, waiting: 0 });
const FIRST = [suggestion(11, 'Bolemir', 145), suggestion(12, 'Radomiła', 23), suggestion(13, 'Czcibor', 318)];
const SECOND = [suggestion(14, 'Lutomira', 7), suggestion(15, 'Gniewosz', 203)];

let state;
let kept;
// What the server answers: the Znajomi, and one set of suggestions a call.
let view;
let sets;
let sent;

before(async () => {
  await page.ready;
  ({ state } = page);
  kept = { fetch: globalThis.fetch, content: state.content };
  state.content = { ...state.content, community: { gift: { name: 'Upominek', claimsPerDay: 30, timePoints: 1 }, suggestions: { texts: words } } };
  globalThis.fetch = async (path, options = {}) => {
    const url = String(path);
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: url, body });
    const answer = (data) => new Response(JSON.stringify(data), { status: 200 });
    if (url === '/api/friends') return answer(view);
    if (url === '/api/referrals') return answer({ referral: null });
    if (url === '/api/friends/suggestions') return answer({ suggestions: sets.shift() ?? [] });
    if (url === '/api/friends/invite') {
      const invited = [...FIRST, ...SECOND].find((one) => one.name === body.name);
      view = { ...view, outgoing: [...view.outgoing, { ...invited, id: 900 }] };
      return answer({ ...view, text: `Zaproszenie wysłane. ${body.name} przyjmie je w Znajomych.` });
    }
    return new Response(JSON.stringify({ error: { code: 'not_found', message: 'Nie znaleziono.' } }), { status: 404 });
  };
});
after(() => {
  globalThis.fetch = kept.fetch;
  state.content = kept.content;
});

// The Znajomi mounted on a fresh page, with the friends `friends` and the
// invitations `outgoing` sent, out of `max`.
async function mount({ friends = [friend(1, 'Wiedana'), friend(2, 'Domarad')], outgoing = [], max = 50 } = {}) {
  globalThis.document.body.replaceChildren();
  view = { friends, incoming: [], outgoing, gifts: { waiting: 0, claimedToday: 0, claimsPerDay: 30 }, max };
  sent = [];
  state.character = { name: 'Świetlana', level: 40, classLevel: 10, features: ['community'] };
  const { mountFriends } = await import('../src/client/screens/friends.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const shown = mountFriends(screen);
  await settled();
  await settled();
  return { screen, shown };
}

// The cards in their order, and the card of the Propozycje Systemu: its
// lines, its rows (each a name and its button's words, with whether the
// button waits for nothing) and its other buttons.
function read(screen) {
  const order = screen.find((node) => node.tagName === 'SECTION').map((node) => node.getAttribute('aria-labelledby'));
  const card = screen.find((node) => node.tagName === 'SECTION' && node.getAttribute('aria-labelledby') === 'friends-suggestions-title')[0];
  const lines = card.find((node) => node.tagName === 'P').map((node) => node.textContent);
  const rows = card
    .find((node) => node.tagName === 'LI')
    .map((row) => {
      const action = row.find((node) => node.tagName === 'BUTTON' && !node.classList.contains('chat-name'))[0];
      return [row.find((node) => node.classList.contains('chat-name'))[0].textContent, action.textContent, action.getAttribute('disabled') !== null];
    });
  const more = card.find((node) => node.classList.contains('friends-suggestions-more'));
  return { order, title: card.find((node) => node.tagName === 'H2')[0].textContent, lines, rows, more };
}
const asked = () => sent.filter((one) => one.path === '/api/friends/suggestions').length;

describe('Propozycje Systemu in the Znajomi', () => {
  test('the card under „Zaproś postać”: the System\'s line and the characters drawn, each with „Zaproś”', async () => {
    sets = [FIRST];
    const { screen, shown } = await mount();
    const card = read(screen);
    assert.deepEqual(card.order.slice(0, 4), ['friends-gifts-title', 'friends-title', 'friends-invite-title', 'friends-suggestions-title']);
    assert.equal(card.title, 'Propozycje Systemu');
    assert.deepEqual(card.lines, [words.intro]);
    assert.deepEqual(card.rows, [
      ['Bolemir', 'Zaproś', false],
      ['Radomiła', 'Zaproś', false],
      ['Czcibor', 'Zaproś', false],
    ]);
    assert.equal(card.more.length, 1);
    assert.equal(card.more[0].textContent, words.more);
    assert.equal(asked(), 1);
    shown.unmount();
  });

  test('„Zaproś” invites by the name; the row stays with „Zaproszono”, the invitation shows among those sent, and the set stays', async () => {
    sets = [FIRST];
    const { screen, shown } = await mount();
    const button = screen
      .find((node) => node.tagName === 'LI' && node.textContent.includes('Radomiła'))[0]
      .find((node) => node.tagName === 'BUTTON' && node.textContent === 'Zaproś')[0];
    button.click();
    await settled();
    const invite = sent.find((one) => one.path === '/api/friends/invite');
    assert.deepEqual([invite.method, invite.body], ['POST', { name: 'Radomiła' }]);
    const card = read(screen);
    assert.deepEqual(card.rows, [
      ['Bolemir', 'Zaproś', false],
      ['Radomiła', 'Zaproszono', true],
      ['Czcibor', 'Zaproś', false],
    ]);
    assert.equal(asked(), 1);
    assert.equal(page.toastBox.textContent, 'Zaproszenie wysłane. Radomiła przyjmie je w Znajomych.');
    const outgoing = screen.find((node) => node.tagName === 'SECTION' && node.getAttribute('aria-labelledby') === 'friends-outgoing-title')[0];
    assert.ok(outgoing.textContent.includes('Radomiła'), outgoing.textContent);
    shown.unmount();
  });

  test('„Inne propozycje” draws a new set', async () => {
    sets = [FIRST, SECOND];
    const { screen, shown } = await mount();
    read(screen).more[0].click();
    await settled();
    assert.equal(asked(), 2);
    assert.deepEqual(read(screen).rows, [
      ['Lutomira', 'Zaproś', false],
      ['Gniewosz', 'Zaproś', false],
    ]);
    shown.unmount();
  });

  test('with the friends and the invitations sent filling the list, one line instead, and the server is not asked', async () => {
    sets = [FIRST];
    const { screen, shown } = await mount({ outgoing: [{ ...friend(3, 'Mściwoja'), id: 901 }], max: 3 });
    const card = read(screen);
    assert.deepEqual(card.lines, ['Masz już 3 znajomych i zaproszeń. Usuń kogoś, żeby zaprosić nową postać.']);
    assert.deepEqual([card.rows, card.more.length], [[], 0]);
    assert.equal(asked(), 0);
    shown.unmount();
  });

  test('with nobody found, the line that says so, without „Inne propozycje”', async () => {
    sets = [[]];
    const { screen, shown } = await mount();
    const card = read(screen);
    assert.deepEqual(card.lines, [words.none]);
    assert.deepEqual([card.rows, card.more.length], [[], 0]);
    shown.unmount();
  });
});
