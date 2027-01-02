// "Nazwa konta" in the Ustawienia (src/client/account-name.js) on just enough of a page
// (helpers/narrator-page.js): „Usuń” beside „Zmień” (a player on the Discord, 2.01.2027: „Nie da się
// jej zmienić na pustą jeżeli bym zmienił zdanie”) asks first, says what the chat shows from then and
// when the next name is free, and the window of an account without a name tells its own day and price.
// The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const chat = JSON.parse(readFileSync(new URL('../data/chat.json', import.meta.url), 'utf8'));
const words = chat.accounts;
const DAY = 24 * 3600000;
let dialog;
let accountNameRow;
let sent;
let answer;

before(async () => {
  await page.ready;
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.document.body.append(dialog);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    sent.push([options.method, String(path)]);
    const [status, given] = answer();
    return new Response(JSON.stringify(given), { status });
  };
  page.state.content = { ...page.state.content, chat };
  page.state.character = { id: 1, name: 'Postać 1', tutorial: null, systemPoints: 250 };
  ({ accountNameRow } = await import('../src/client/account-name.js'));
});
beforeEach(() => {
  dialog.close();
  sent = [];
});

const named = (accountName, accountNameFrom) => (page.state.user = { login: 'próbny', accountName, accountNameFrom, accountNameHint: false });
const buttons = (within) => within.find((node) => node.tagName === 'BUTTON' && !node.classList.contains('sheet-close')).map((node) => node.textContent);
const tap = async (within, text) => {
  within.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0].click();
  await settled();
  await settled();
};

test('„Usuń” stands beside „Zmień” only with a name, and takes it off once the player agrees', async () => {
  named(null, 0);
  assert.deepEqual([accountNameRow().textContent, buttons(accountNameRow())], ['Nazwa kontabrakUstaw', ['Ustaw']]);
  const from = Date.now() + 20 * DAY;
  named('Wędrowiec', from);
  const row = accountNameRow();
  assert.deepEqual(buttons(row), ['Usuń', 'Zmień']);
  await tap(row, 'Usuń');
  assert.ok(dialog.open);
  for (const said of [words.removeTitle, 'Nazwę „Wędrowiec” będzie mógł wtedy wziąć inny gracz.', 'Nową nazwę ustawisz za darmo od ', 'a wcześniej za 100 Punktów Systemu.']) {
    assert.ok(dialog.textContent.includes(said), dialog.textContent);
  }
  await tap(dialog, 'Anuluj');
  assert.deepEqual([sent, page.state.user.accountName], [[], 'Wędrowiec']);
  answer = () => [200, { accountName: null, accountNameFrom: from, accountNameHint: false }];
  await tap(row, 'Usuń');
  await tap(dialog, words.removeButton);
  assert.deepEqual(sent, [['DELETE', '/api/account/name']]);
  assert.equal(page.state.user.accountName, null);
  assert.ok(page.toastBox.textContent.includes(words.removed));
  // Without a name, before its day: what setting one costs now.
  await tap(accountNameRow(), 'Ustaw');
  for (const said of ['Nową nazwę ustawisz za darmo od ', 'Teraz kosztuje to 100 Punktów Systemu.', 'Ustaw za 100 PS']) assert.ok(dialog.textContent.includes(said), dialog.textContent);
});

test('past its days the next name is free, and a refusal is said', async () => {
  named('Wędrowiec', Date.now() - DAY);
  answer = () => [409, { error: { code: 'account_changed', message: 'Konto zmieniło się w międzyczasie.' } }];
  await tap(accountNameRow(), 'Usuń');
  assert.ok(dialog.textContent.includes(words.removeAgain), dialog.textContent);
  await tap(dialog, words.removeButton);
  assert.equal(page.state.user.accountName, 'Wędrowiec');
  assert.ok(page.toastBox.textContent.includes('Konto zmieniło się w międzyczasie.'));
});
