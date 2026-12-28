// "Przegląd rang" in the author's panel (src/client/screens/author-ranks.js) on just enough of
// a page (helpers/narrator-page.js), and the rank by a name in the chat (ui.js). DECISIONS.md,
// „Weterani”.

import assert from 'node:assert/strict';
import { afterEach, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const RANKS = [
  { login: 'nowy', accountName: null, name: 'Bożydar', level: 180, createdAt: 1, seenAt: 9, moderator: false, veteran: true },
  { login: 'pomoc', accountName: 'Wędrowiec', name: 'Radomira', level: 240, createdAt: 1, seenAt: 5, moderator: true, veteran: true },
];
const FOUND = { login: 'bobr', accountName: null, seenAt: 2, createdAt: 1, chatModerator: false, chatVeteran: false, characters: [{ name: 'Bobrek', level: 12, playing: true }] };
let sent;

const plain = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const named = (node, name) => node.find((one) => one.classList.contains(name));

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (address, { method = 'GET', body } = {}) => {
    sent.push([method, String(address), body && JSON.parse(body)]);
    const answer = String(address).includes('/ranks') ? { ranks: structuredClone(RANKS) } : String(address).includes('/search') ? { accounts: [structuredClone(FOUND)], more: false } : { ok: true };
    return new Response(JSON.stringify(answer), { status: 200 });
  };
});
afterEach(() => (page.state.user = null));

async function open() {
  sent = [];
  page.state.user = { login: 'szef', author: true };
  const { createRanksPart } = await import('../src/client/screens/author-ranks.js');
  const part = createRanksPart(() => {});
  part.toggle().click();
  await settled();
  return part.part();
}

describe('"Przegląd rang"', () => {
  test('one list of everyone with a rank, the moderators first, each with two switches', async () => {
    const shown = await open();
    assert.deepEqual(named(shown, 'author-rank-row').map((row) => plain(row.find((one) => one.tagName === 'STRONG')[0])), ['Radomira', 'Bożydar']);
    assert.deepEqual(named(shown, 'author-rank').map((one) => [plain(one), one.getAttribute('aria-pressed')]), [['Moderator', 'true'], ['Weteran', 'true'], ['Moderator', 'false'], ['Weteran', 'true']]);
    assert.deepEqual(named(shown, 'segmented-option').map(plain), ['Wszyscy (2)', 'Moderatorzy (1)', 'Weterani (2)']);
  });

  test('a tap takes the rank back at once and the row stays, so a slip is mended with one more', async () => {
    const shown = await open();
    named(shown, 'author-rank')[0].click();
    await settled();
    assert.deepEqual(sent.at(-1), ['POST', '/api/author/chat/moderator', { login: 'pomoc', moderator: false }]);
    assert.deepEqual(named(shown, 'segmented-option').map(plain), ['Wszyscy (2)', 'Moderatorzy (0)', 'Weterani (2)']);
    const row = named(shown, 'author-rank-row').find((one) => plain(one).includes('Radomira'));
    named(row, 'author-rank')[0].click();
    await settled();
    assert.deepEqual(sent.at(-1), ['POST', '/api/author/chat/moderator', { login: 'pomoc', moderator: true }]);
  });

  test('words narrow the list, and find anyone else in the whole game to give a rank to', async () => {
    const shown = await open();
    const field = shown.find((one) => one.tagName === 'INPUT')[0];
    field.value = 'bob';
    field.dispatchEvent(new Event('input'));
    assert.equal(named(shown, 'author-rank-row').length, 0);
    shown.find((one) => one.tagName === 'BUTTON' && plain(one).startsWith('Szukaj'))[0].click();
    await settled();
    assert.deepEqual(named(shown, 'author-rank-row').map((row) => plain(row.find((one) => one.tagName === 'STRONG')[0])), ['Bobrek']);
    named(shown, 'author-rank')[1].click();
    await settled();
    assert.deepEqual(sent.at(-1), ['POST', '/api/author/chat/veteran', { login: 'bobr', veteran: true }]);
    assert.deepEqual(named(shown, 'segmented-option').map(plain), ['Wszyscy (3)', 'Moderatorzy (1)', 'Weterani (3)']);
  });
});

test('the rank by a name in the chat: whole, and what a narrow line keeps of it', async () => {
  const { chatRole, rankMark } = await import('../src/client/ui.js');
  const narrow = (node) => plain(node).replace(plain(named(node, 'chat-role-rest')[0] ?? { textContent: '' }), '');
  assert.deepEqual([chatRole({ role: null }), rankMark({ role: null })], [null, null]);
  assert.equal(plain(chatRole({ role: 'admin' })), '(admin)');
  assert.equal(narrow(chatRole({ role: 'moderator' })), '(mod)');
  assert.equal(narrow(chatRole({ role: null, veteran: true })), '(wet.)');
  assert.equal(plain(rankMark({ role: null, veteran: true })), '(weteran)');
  assert.equal(plain(rankMark({ role: 'moderator', veteran: true })), '(moderator)');
});
