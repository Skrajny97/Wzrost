// The help's bubble over the game (#364; the author, 15.12.2026: „gdy
// pojawia się opcja pomocy członkom to niech wyskakuje na ekranie bąbelek z
// ikonką pomocy, którego można kliknąć, on znika i jest informacja o pomocy
// członkom gildii”; src/client/guild-help.js, guildHelpBubble), on just
// enough of a page (helpers/narrator-page.js): it shows while the guild's
// todo, which the page asks for anyway, says there is someone to help, with
// how many, in the words of data/guilds.json; a tap asks the server once to
// help with all, the bubble goes and the toast says what the help did;
// nothing shows outside a guild, before the Społeczność or by the help's
// card in the Sala Narad. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { texts } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8')).help;
const ANSWER = 'Pomoc dla członków gildii wysłana 4 razy. Zgarniasz 4 punkty Sławy.';
// What the server says: whether the character is in a guild (GET
// /api/chat/latest) and how many builds and works wait for its help (GET
// /api/guild/todo); the help with all of them helps with every one.
let inGuild = true;
let waiting = 4;
let refused = null;
let sent = [];
let state;
let boxes;
let chat;
let help;
let kept;

before(async () => {
  await page.ready;
  ({ state } = page);
  kept = { fetch: globalThis.fetch, content: state.content };
  state.content = { ...state.content, guildHelp: { waiting: texts.bubble, all: texts.bubbleAll } };
  globalThis.fetch = async (path, options = {}) => {
    sent.push({ method: options.method ?? 'GET', path });
    let answer = {};
    if (path === '/api/chat/latest') answer = { latest: 0, conversations: [], mentions: { private: {} }, guild: inGuild ? { name: 'Gildia Próbna', tag: 'GP', latest: 0 } : null };
    if (path === '/api/guild/todo') answer = { todo: { trials: false, beast: false, expedition: false, requests: false, chest: false, guild: waiting > 0, seat: false }, help: waiting };
    if (path === '/api/guild/help/all') {
      if (refused) return new Response(JSON.stringify({ error: { code: 'noGuild', message: refused } }), { status: 403 });
      answer = { helped: waiting, open: 0, text: ANSWER };
      waiting = 0;
    }
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  boxes = await import('../src/client/state.js');
  chat = await import('../src/client/chat-news.js');
  help = await import('../src/client/guild-help.js');
});
after(() => {
  globalThis.fetch = kept.fetch;
  state.content = kept.content;
});

const play = (features) => boxes.setCharacter({ id: 1, name: 'Postać Próbna', features, tutorial: null });
const count = (bubble) => bubble.find((node) => node.classList.contains('guild-help-bubble-count'))[0].textContent;
const flush = async () => {
  for (let round = 0; round < 10; round += 1) await new Promise((resolve) => setImmediate(resolve));
};

test('the bubble shows how many wait for help, helps with all at one tap, goes and says what the help did', async () => {
  play(['community']);
  const bubble = help.guildHelpBubble();
  // Before the guild's todo has come: nothing.
  assert.equal(bubble.hidden, true);

  await chat.checkChat({ now: true });
  await settled();
  assert.equal(chat.guildHelpWaiting(), 4);
  assert.equal(bubble.hidden, false);
  assert.equal(count(bubble), '4');
  assert.equal(bubble.getAttribute('aria-label'), 'Gildia czeka na pomoc: 4. Pomóż wszystkim');

  // One tap: one request for the help, the bubble gone at once (the dot of
  // the Gildia with it), the answer in the toast, the todo asked anew.
  sent = [];
  bubble.click();
  await flush();
  assert.deepEqual(
    sent.map((one) => `${one.method} ${one.path}`),
    ['POST /api/guild/help/all', 'GET /api/guild/todo'],
  );
  assert.equal(bubble.hidden, true);
  assert.equal(chat.guildHelpWaiting(), 0);
  assert.equal(page.toastBox.textContent, ANSWER);

  // New builds to help: it pops up again, with the new count.
  waiting = 2;
  await chat.checkGuildTodo({ now: true });
  assert.equal(bubble.hidden, false);
  assert.equal(count(bubble), '2');
  bubble.stop();
});

test('a help refused says why and asks the guild what waits anew', async () => {
  waiting = 3;
  inGuild = true;
  play(['community']);
  const bubble = help.guildHelpBubble();
  // On the page, as in the game: a button off it stays disabled (withButton).
  globalThis.document.body.append(bubble);
  await chat.checkChat({ now: true });
  await chat.checkGuildTodo({ now: true });
  assert.equal(bubble.hidden, false);
  refused = 'Nie należysz do gildii.';
  sent = [];
  try {
    bubble.click();
    await flush();
  } finally {
    refused = null;
  }
  assert.deepEqual(
    sent.map((one) => `${one.method} ${one.path}`),
    ['POST /api/guild/help/all', 'GET /api/guild/todo'],
  );
  assert.equal(page.toastBox.textContent, 'Nie należysz do gildii.');
  // The todo still says three wait: the bubble stays, ready for a tap again.
  assert.equal(bubble.hidden, false);
  assert.equal(bubble.disabled, false);
  bubble.stop();
});

test('while the help goes, a second tap sends no second one', async () => {
  waiting = 4;
  inGuild = true;
  play(['community']);
  const bubble = help.guildHelpBubble();
  await chat.checkChat({ now: true });
  await chat.checkGuildTodo({ now: true });
  assert.equal(bubble.hidden, false);
  const plain = globalThis.fetch;
  let release;
  const held = new Promise((resolve) => (release = resolve));
  globalThis.fetch = async (path, options) => {
    if (path === '/api/guild/help/all') await held;
    return plain(path, options);
  };
  sent = [];
  try {
    bubble.click();
    await flush();
    bubble.click();
    await flush();
    release();
    await flush();
  } finally {
    globalThis.fetch = plain;
  }
  assert.equal(sent.filter((one) => one.path === '/api/guild/help/all').length, 1);
  assert.equal(bubble.hidden, true);
  bubble.stop();
});

test('nothing shows outside a guild, before the Społeczność or by the help card in the Sala Narad', async () => {
  waiting = 3;
  play(['community']);
  inGuild = false;
  const outside = help.guildHelpBubble();
  await chat.checkChat({ now: true });
  await settled();
  assert.equal(chat.guildHelpWaiting(), 0);
  assert.equal(outside.hidden, true);
  outside.stop();

  // In a guild again, but a character without the Społeczność yet.
  inGuild = true;
  await chat.checkChat({ now: true });
  await chat.checkGuildTodo({ now: true });
  assert.equal(chat.guildHelpWaiting(), 3);
  play([]);
  const early = help.guildHelpBubble();
  assert.equal(chat.guildHelpWaiting(), 0);
  assert.equal(early.hidden, true);
  early.stop();

  // On the Sala Narad's part with the help's card, which helps there.
  play(['community']);
  await chat.checkChat({ now: true });
  await chat.checkGuildTodo({ now: true });
  globalThis.location.hash = '#/gildia/guild';
  const hall = help.guildHelpBubble();
  assert.equal(chat.guildHelpWaiting(), 3);
  assert.equal(hall.hidden, true);
  // Elsewhere in the Gildia it shows, at its next news.
  globalThis.location.hash = '#/gildia/stall';
  waiting = 5;
  await chat.checkGuildTodo({ now: true });
  assert.equal(hall.hidden, false);
  assert.equal(count(hall), '5');
  hall.stop();
});
