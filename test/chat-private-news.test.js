// What a private message waiting shows (#397, src/client/chat-news.js): the
// conversations where one waits, the newest first, for the envelope on the
// round chat button and the bar over the chat, and a new one coming, for
// the bubble by the button; what waited before the page opened does not pop
// up as it opens, nor what the player has read.

import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const stored = new Map();
// The private conversations the server tells of (GET /api/chat/latest).
let conversations = [];
let chat;
let setCharacter;

const talk = (id, name, latest, text = `Wiadomość ${latest}`) => ({ id, name, classId: 'mage', level: 30, online: true, seenAt: 1, latest, last: latest, text, at: 1, mine: false });

before(async () => {
  await page.ready;
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
  globalThis.fetch = async (path) => {
    if (path === '/api/chat/latest') {
      return new Response(JSON.stringify({ latest: 0, conversations, mentions: { private: {} }, guild: null, seen: { private: {} } }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  };
  ({ setCharacter } = await import('../src/client/state.js'));
  chat = await import('../src/client/chat-news.js');
});

const play = (id) => setCharacter({ id, name: `Postać ${id}`, features: ['community'], tutorial: null });

test('lists the conversations with a message waiting, the newest first, and tells of a new one as it comes', async () => {
  play(1);
  const heard = [];
  const stop = chat.onPrivateMessage((entry) => heard.push([entry.name, entry.text]));
  // What waited as the page opened lights the envelope, but pops up nothing.
  conversations = [talk(7, 'Bogna', 100), talk(8, 'Wiesna', 120)];
  await chat.checkChat({ now: true });
  assert.deepEqual(
    chat.privateNews().map((entry) => entry.name),
    ['Wiesna', 'Bogna'],
  );
  assert.deepEqual(heard, []);
  // Bogna writes again: her bubble, and she comes first.
  conversations = [talk(7, 'Bogna', 130, 'Idziesz z nami?'), talk(8, 'Wiesna', 120)];
  await chat.checkChat({ now: true });
  assert.deepEqual(heard, [['Bogna', 'Idziesz z nami?']]);
  assert.deepEqual(
    chat.privateNews().map((entry) => entry.name),
    ['Bogna', 'Wiesna'],
  );
  // Read, a conversation is out of the list; heard again unchanged, no bubble.
  chat.privateRead(8, 120);
  await chat.checkChat({ now: true });
  assert.deepEqual(
    chat.privateNews().map((entry) => entry.name),
    ['Bogna'],
  );
  assert.equal(heard.length, 1);
  // A new conversation with a message is a new one too.
  conversations = [talk(9, 'Dobrosław', 140, 'Dzięki!'), ...conversations];
  await chat.checkChat({ now: true });
  assert.deepEqual(heard.at(-1), ['Dobrosław', 'Dzięki!']);
  // A message already read as it comes (the conversation open) pops up nothing.
  chat.privateRead(7, 150);
  conversations = [talk(7, 'Bogna', 150), ...conversations.filter((entry) => entry.id !== 7)];
  await chat.checkChat({ now: true });
  assert.equal(heard.length, 2);
  stop();
});

test('another character on the device starts hearing anew: what waits for it does not pop up', async () => {
  const heard = [];
  const stop = chat.onPrivateMessage((entry) => heard.push(entry.name));
  play(2);
  conversations = [talk(5, 'Zlata', 500)];
  await chat.checkChat({ now: true });
  assert.deepEqual(heard, []);
  assert.deepEqual(
    chat.privateNews().map((entry) => entry.name),
    ['Zlata'],
  );
  conversations = [talk(5, 'Zlata', 510)];
  await chat.checkChat({ now: true });
  assert.deepEqual(heard, ['Zlata']);
  stop();
});
