// The window that asks for a new name (src/client/rename.js, 22.12.2026), on
// just enough of a page (helpers/narrator-page.js): it says which name goes
// and why, cannot be closed, sends the new one to its own address, keeps a
// refusal under the field, and comes back for the next name that waits. The
// names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { texts } = data('names');
let dialog;
let rename;
let sent;
let answer;

before(async () => {
  await page.ready;
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.document.body.append(dialog);
  globalThis.HTMLElement ??= globalThis.Node;
  const { querySelector } = globalThis.document;
  globalThis.document.querySelector = (selector) => (selector === 'dialog[open]' ? (dialog.open ? dialog : null) : querySelector(selector));
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push([options.method, String(path), body]);
    const [status, given] = answer(body);
    return new Response(JSON.stringify(given), { status });
  };
  page.state.content = { ...page.state.content, chat: data('chat'), names: { texts, guild: { name: 24, tag: 4 } } };
  rename = await import('../src/client/rename.js');
});

const waits = (...renames) => (page.state.character = { id: 1, name: 'Postać 1', renames, tutorial: null });
const parts = (match) => dialog.find(match);
const said = () => dialog.textContent;
const inputs = () => parts((node) => node.tagName === 'INPUT');
const send = async () => {
  const [form] = parts((node) => node.tagName === 'FORM');
  form.dispatchEvent({ type: 'submit', preventDefault() {}, currentTarget: form });
  await settled();
  await settled();
};

beforeEach(() => {
  dialog.close();
  sent = [];
});

test('nothing opens while no name waits', () => {
  waits();
  rename.offerRename();
  assert.equal(dialog.open, false);
});

test("the character's name: the reason, no way to close it, a refusal kept under the field, then the next name's window", async () => {
  waits({ kind: 'character', name: 'Dawna Nazwa' }, { kind: 'account', name: 'Dawne Konto' });
  rename.offerRename();
  assert.ok(dialog.open && dialog.dataset.locked === 'true');
  assert.ok(said().includes(texts.character.replace('{name}', 'Dawna Nazwa')), said());
  assert.ok(said().includes('Zmiana jest darmowa.'));
  inputs()[0].value = 'Zła Nazwa';
  answer = () => [400, { error: { code: 'invalid_name', message: 'Nazwa nie może zawierać wulgaryzmów. Wybierz inną.' } }];
  await send();
  const [error] = parts((node) => node.classList.contains('form-error'));
  assert.deepEqual([dialog.open, error.textContent, Boolean(error.hidden)], [true, 'Nazwa nie może zawierać wulgaryzmów. Wybierz inną.', false]);
  inputs()[0].value = 'Nowa Nazwa';
  answer = ({ name }) => [200, { character: { ...page.state.character, name, renames: [{ kind: 'account', name: 'Dawne Konto' }], serverTime: Date.now() } }];
  await send();
  assert.equal(dialog.open, false);
  assert.deepEqual(sent.at(-1), ['POST', '/api/character/name', { name: 'Nowa Nazwa' }]);
  assert.ok(page.toastBox.textContent.includes('Gotowe: Nowa Nazwa.'));
  rename.offerRename();
  assert.ok(dialog.open && said().includes(texts.account.replace('{name}', 'Dawne Konto')), said());
});

test("the guild's name and tag together, or the one of them that waits", async () => {
  waits({ kind: 'guild', name: 'Dawna Gildia' }, { kind: 'tag', name: 'DG' });
  rename.offerRename();
  assert.ok(said().includes(texts.guildAndTag.replace('{name}', 'Dawna Gildia').replace('{tag}', 'DG')), said());
  const [name, tag] = inputs();
  assert.deepEqual([name.getAttribute('maxlength'), tag.getAttribute('maxlength')], ['24', '4']);
  name.value = 'Nowa Gildia';
  tag.value = 'NG';
  answer = (body) => [200, { guild: body, character: { ...page.state.character, renames: [], serverTime: Date.now() } }];
  await send();
  assert.deepEqual(sent.at(-1), ['POST', '/api/guild/name', { name: 'Nowa Gildia', tag: 'NG' }]);
  assert.equal(dialog.open, false);

  waits({ kind: 'tag', name: 'DG' });
  rename.offerRename();
  assert.ok(said().includes(texts.tag.replace('{tag}', 'DG')) && inputs().length === 1, said());
});
