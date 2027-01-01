// The chat's page and the automat (src/client/screens/community.js, on just enough of
// a page: helpers/narrator-page.js): the moderation's window with the accounts it
// silenced and the messages an AI hid, the line of a player whose words it did not
// send, and the rules before the first ones (chat-rules.js). The server's part:
// chat-guard.test.js, chat-judge.test.js.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';

import { contentIn } from '../src/server/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const game = contentIn('pl');
const FOREVER = 8.64e15;
const HOUR = 3600000;
const AT = Date.UTC(2027, 0, 5, 12, 30);

const plain = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const named = (node, name) => node.find((one) => one.classList.contains(name));
const buttons = (node) => node.find((one) => one.tagName === 'BUTTON' && one.classList.contains('button'));
const press = async (node, label) => {
  const found = buttons(node).find((one) => plain(one) === label);
  assert.ok(found, `no „${label}” among: ${buttons(node).map(plain).join(', ')}`);
  found.click();
  await settled();
};

let sent;
let answers;
let mountChat;
let shown;
let strip = null;
let dialog;

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  // What the chat's line asks of a node besides.
  Object.assign(globalThis.Node.prototype, {
    prepend(node) {
      node.remove();
      node.parentNode = this;
      this.childNodes.unshift(node);
    },
    setSelectionRange() {},
  });
  globalThis.window.removeEventListener = () => {};
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  const { chat, community } = game;
  page.state.content = {
    ...page.state.content,
    community,
    unlocks: game.unlocks,
    chat: { channels: chat.channels.slice(0, 2), maxLength: 500, adminMaxLength: 5000, linkMaxLength: 6000, link: chat.texts.link, itemsMax: 3, stacksMax: 5, pollSeconds: { min: 4, max: 10 }, rules: chat.texts.rules, mentions: { suggestions: 5, texts: chat.mentions.texts } },
  };
  page.state.character = { name: 'Radomira', level: 30, bag: [], features: ['community'] };
  globalThis.fetch = async (address, { method = 'GET', body } = {}) => {
    sent.push([method, String(address), body && JSON.parse(body)]);
    const [status, answer] = answers(method, String(address), body && JSON.parse(body));
    return new Response(JSON.stringify(answer), { status });
  };
  ({ mountChat } = await import('../src/client/screens/community.js'));
});
beforeEach(() => {
  sent = [];
  page.toastBox.textContent = '';
});
afterEach(() => {
  shown?.unmount();
  for (const node of [...globalThis.document.body.childNodes]) node.remove();
});

const reading = (more = {}) => ({ channel: 'global', messages: [], hidden: [], conversations: [], blocked: [], rulesAccepted: true, mutedUntil: null, role: null, ...more });
async function open(answer) {
  // The one before asks no more.
  shown?.unmount();
  answers = answer;
  const body = globalThis.document.createElement('div');
  const bar = globalThis.document.createElement('div');
  globalThis.document.body.append(bar, body);
  shown = mountChat(body, { bar });
  strip = bar;
  await settled();
  return body;
}

const SILENCE = {
  id: 7, name: 'Bożydar', role: null, until: AT + HOUR, mutedUntil: AT + HOUR, byHand: false,
  attempts: [{ kind: 'groźby', place: 'Globalny', text: 'Pierwsze słowa', at: AT - HOUR / 2 }, { kind: 'treści erotyczne', place: 'prywatna', text: 'Drugie słowa', at: AT }],
};
const REPORT = { messageId: 5, name: 'Mirogniew', role: null, text: 'Zgłoszone słowa', createdAt: AT, reports: 2, reportedAt: AT, hidden: false, deleted: false, mutedUntil: null };

// The window of a moderator (`role`) with these silences and reports.
async function windowOf(silences, { role = 'moderator', reports = [] } = {}) {
  const lists = { silences: structuredClone(silences), reports: structuredClone(reports) };
  const body = await open((method, path) => {
    if (path.startsWith('/api/chat/reports')) return [200, structuredClone(lists)];
    if (path === '/api/chat/silence') lists.silences.shift();
    return [200, method === 'GET' ? reading({ role, reports: lists.silences.length + lists.reports.length }) : { ok: true }];
  });
  // In the strip with the rooms' tabs, which stays while the messages scroll
  // (the author, 29.12.2026), not over the messages.
  const waiting = named(strip, 'chat-reports');
  assert.equal(named(body, 'chat-reports').length, 0);
  assert.equal(waiting.length, silences.length + reports.length > 0 ? 1 : 0);
  if (waiting.length === 0) return null;
  assert.equal(plain(waiting[0]), `Zgłoszenia czekają: ${silences.length + reports.length}`);
  waiting[0].click();
  await settled();
  assert.ok(dialog.open);
  return () => dialog;
}

describe("the chat's rules", () => {
  test('wait behind a button before the first words, each on the parchment with its name; accepted, the field takes their place', async () => {
    const body = await open((method) => [200, method === 'GET' ? reading({ rulesAccepted: false }) : { rulesAccepted: true }]);
    assert.equal(named(body, 'chat-form').length, 0);
    await press(named(body, 'chat-rules')[0], 'Przeczytaj zasady');
    assert.deepEqual(
      dialog.find((one) => one.tagName === 'LI').map(plain),
      game.chat.texts.rules.map(({ name, text }) => plain({ textContent: `${name}${text}` })),
    );
    dialog.find((one) => one.tagName === 'BUTTON' && plain(one) === 'Akceptuję zasady czatu')[0].click();
    await settled();
    assert.deepEqual(sent.find(([method]) => method === 'POST').slice(0, 2), ['POST', '/api/chat/rules']);
    assert.deepEqual([dialog.open, named(body, 'chat-rules').length, named(body, 'chat-form').length], [false, 0, 1]);
  });
});

describe("the moderation's window", () => {
  test('an account the automat silenced stands under the reports with each text, its place, its kind and until when', async () => {
    const sheet = await windowOf([SILENCE], { reports: [REPORT] });
    const lines = named(sheet(), 'chat-report');
    assert.equal(lines.length, 2);
    assert.equal(plain(named(sheet(), 'chat-sheet-label')[0]), 'Wyciszone przez automat');
    const [, line] = lines;
    assert.equal(plain(named(line, 'chat-report-head')[0]), 'Bożydar');
    assert.deepEqual(named(line, 'chat-report-text').map(plain), ['Pierwsze słowa', 'Drugie słowa']);
    const metas = named(line, 'chat-report-meta').map(plain);
    assert.match(metas[0], /· Globalny · groźby$/);
    assert.match(metas[1], /· prywatna · treści erotyczne$/);
    assert.match(metas[2], /^czat wyciszony do /);
    assert.deepEqual(buttons(line).map(plain), ['Słusznie', 'Cofnij wyciszenie', 'Wycisz na stałe']);
    assert.deepEqual(buttons(lines[0]).map(plain), ['Usuń', 'Zostaw', 'Wycisz na dobę', 'Wycisz na stałe']);
  });

  test('each decision goes to the server, says what it did, and the list comes anew', async () => {
    for (const [label, action, said] of [['Słusznie', 'right', 'Zdjęte z listy.'], ['Cofnij wyciszenie', 'lift', 'Wyciszenie cofnięte. Te próby już się nie liczą.'], ['Wycisz na stałe', 'muteForever', 'Czat wyciszony na stałe.']]) {
      const sheet = await windowOf([SILENCE]);
      await press(sheet(), label);
      assert.deepEqual(sent.find(([, path]) => path === '/api/chat/silence'), ['POST', '/api/chat/silence', { id: 7, action }]);
      assert.equal(plain(page.toastBox), said);
      assert.equal(plain(named(sheet(), 'sheet-text')[0]), 'Nie ma zgłoszeń do sprawdzenia.');
      assert.equal(named(sheet(), 'chat-sheet-label').length, 0);
      sent = [];
    }
  });

  test('a silence a person has set since is taken back by the author alone, one over says when it ended, and a role gives a moderator no say', async () => {
    const byHand = { ...SILENCE, byHand: true, mutedUntil: FOREVER };
    const [forModerator] = named((await windowOf([byHand]))(), 'chat-report');
    assert.match(plain(named(forModerator, 'chat-report-meta').at(-1)), /^czat wyciszony na stałe · ręcznie$/);
    assert.deepEqual(buttons(forModerator).map(plain), ['Słusznie']);
    const [forAdmin] = named((await windowOf([{ ...byHand, login: 'bozydar' }], { role: 'admin' }))(), 'chat-report');
    assert.deepEqual([buttons(forAdmin).map(plain), plain(named(forAdmin, 'chat-report-login')[0])], [['Słusznie', 'Cofnij wyciszenie'], 'bozydar']);
    const [over] = named((await windowOf([{ ...SILENCE, mutedUntil: null }]))(), 'chat-report');
    assert.match(plain(named(over, 'chat-report-meta').at(-1)), /^wyciszenie skończyło się /);
    const [moderators] = named((await windowOf([{ ...SILENCE, role: 'moderator' }]))(), 'chat-report');
    assert.equal(buttons(moderators).length, 0);
  });

  test('nothing waits: no window to open', async () => {
    assert.equal(await windowOf([]), null);
  });
});

describe('the line of a player', () => {
  const words = 'Słowa, których automat nie wyśle';
  const write = async (body, code, message) => {
    let muted = null;
    answers = (method, path) => {
      if (method === 'POST' && path === '/api/chat') {
        if (code === 'silenced') muted = Date.now() + HOUR;
        return [code === 'silenced' ? 403 : 400, { error: { code, message } }];
      }
      return [200, reading({ mutedUntil: muted })];
    };
    const line = body.find((one) => one.tagName === 'TEXTAREA')[0];
    line.value = words;
    body.find((one) => one.tagName === 'FORM')[0].dispatchEvent({ type: 'submit', preventDefault() {} });
    await settled();
    return line;
  };

  test('refused words stay in it, and the reason shows', async () => {
    const body = await open(() => [200, reading()]);
    const line = await write(body, 'refused', 'Tego tu nie napiszesz.');
    assert.equal(line.value, words);
    assert.equal(plain(page.toastBox), 'Tego tu nie napiszesz.');
    assert.equal(body.find((one) => one.tagName === 'FORM').length, 1);
  });

  test('silenced for them, the page says until when at once, and keeps the words', async () => {
    const body = await open(() => [200, reading()]);
    const line = await write(body, 'silenced', 'To trzecia taka próba.');
    assert.equal(plain(page.toastBox), 'To trzecia taka próba.');
    assert.match(plain(named(body, 'chat-muted')[0]), /^Czat jest dla Ciebie wyciszony do /);
    assert.equal(body.find((one) => one.tagName === 'FORM').length, 0);
    assert.equal(line.value, words);
  });
});
