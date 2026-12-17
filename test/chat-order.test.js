// The order of the chat's tabs (src/client/chat-order.js, newsFirst): a tab
// with news waiting shows in front of all, the one with the newest message
// first, and goes back to its place once read; the Globalny keeps its place
// (#433; the author, 17.12.2026: „wyświetla się zawsze zakładka z najnowszą
// wiadomością (pomijając czat ogólny), czyli jeśli ktoś coś napisał na
// Gildii to wyświetla się przed wszystkim i po odczytaniu wraca na swoje
// miejsce”).

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newsFirst } from '../src/client/chat-order.js';

const tabs = (news = {}) => [
  { id: 'global', news: Boolean(news.global), newest: news.global ?? 10, keepsPlace: true },
  { id: 'trade', news: Boolean(news.trade), newest: news.trade ?? 0 },
  { id: 'guild', news: Boolean(news.guild), newest: news.guild ?? 20 },
  { id: 'party', news: Boolean(news.party), newest: news.party ?? 30 },
  { id: 'talk-7', news: Boolean(news.talk), newest: news.talk ?? 5 },
];
const order = (shown) => shown.map((tab) => `${tab.id}${tab.ahead ? '*' : ''}`);

test('with nothing new the tabs keep their own order', () => {
  assert.deepEqual(order(newsFirst(tabs())), ['global', 'trade', 'guild', 'party', 'talk-7']);
});

test('a tab with news goes in front of all, the newest message first, and back once read', () => {
  assert.deepEqual(order(newsFirst(tabs({ guild: 120 }))), ['guild*', 'global', 'trade', 'party', 'talk-7']);
  assert.deepEqual(order(newsFirst(tabs({ guild: 120, talk: 140 }))), ['talk-7*', 'guild*', 'global', 'trade', 'party']);
  assert.deepEqual(order(newsFirst(tabs({ guild: 160, talk: 140, party: 150 }))), ['guild*', 'party*', 'talk-7*', 'global', 'trade']);
  // Read, the guild's tab is back between the Wymiana and the party's.
  assert.deepEqual(order(newsFirst(tabs({ talk: 140 }))), ['talk-7*', 'global', 'trade', 'guild', 'party']);
});

test('the Globalny keeps its place with news waiting there', () => {
  assert.deepEqual(order(newsFirst(tabs({ global: 200, guild: 120 }))), ['guild*', 'global', 'trade', 'party', 'talk-7']);
});
