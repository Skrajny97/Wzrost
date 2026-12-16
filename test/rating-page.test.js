// The request to rate the game in the Sklep Play on the page (#396,
// src/client/rating.js), on just enough of a page (helpers/narrator-page.js):
// at an entry with a character of level 20 or more, in the app from the
// Sklep Play, after a moment for the other windows of an entry and only
// with no window open, the window opens once and the server is told; it
// does not come again, nor outside the app, nor below level 20, nor for a
// level reached in play. "Ocena gry" in the Ustawienia only in the app, as
// a link to the game's page in the Sklep Play.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, describe, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const rating = JSON.parse(readFileSync(new URL('../data/community.json', import.meta.url), 'utf8')).rating;
let state;
let offerRating;
let ratingRow;
let PLAY_RATING;
let dialog;
let sent = [];
const T = Date.parse('2026-12-16T12:00:00Z');
const inApp = () => true;
const inBrowser = () => false;

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, community: { rating: { level: rating.level, texts: rating.texts } } };
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    sent.push({ method: options.method ?? 'GET', path: String(path) });
    return new Response(JSON.stringify({ ratingAsk: false }), { status: 200 });
  };
  ({ offerRating, ratingRow, PLAY_RATING } = await import('../src/client/rating.js'));
});

beforeEach(() => {
  sent = [];
  dialog.open = false;
  dialog.replaceChildren();
  page.places.delete('dialog[open]');
});

const title = () => dialog.find((node) => node.classList.contains('sheet-title')).map((node) => node.textContent);
const enter = (id, level) => {
  state.character = { ...state.character, id, level };
};

describe('the request to rate the game on the page', () => {
  test('not outside the app from the Sklep Play, nor below level 20', () => {
    state.user = { ...state.user, ratingAsk: true };
    enter(1, 40);
    offerRating(inBrowser, T);
    offerRating(inBrowser, T + 10000);
    enter(2, 19);
    offerRating(inApp, T + 20000);
    offerRating(inApp, T + 30000);
    // Level 20 reached in play: not at an entry.
    enter(2, 20);
    offerRating(inApp, T + 40000);
    assert.equal(dialog.open, false);
    assert.deepEqual(sent, []);
  });

  test('at an entry with level 20 in the app: once, after a moment, with no other window open', async () => {
    state.user = { ...state.user, ratingAsk: true };
    enter(3, 20);
    offerRating(inApp, T);
    assert.equal(dialog.open, false, 'a moment for the other windows of an entry');
    // Another window open: the request waits.
    page.places.set('dialog[open]', [globalThis.document.createElement('dialog')]);
    offerRating(inApp, T + 3000);
    assert.equal(dialog.open, false);
    page.places.delete('dialog[open]');
    offerRating(inApp, T + 4000);
    assert.equal(dialog.open, true);
    assert.deepEqual(title(), ['Oceń Insight w Sklepie Play']);
    const link = dialog.find((node) => node.tagName === 'A')[0];
    assert.equal(link.getAttribute('href'), PLAY_RATING);
    assert.equal(link.textContent, 'Oceń w Sklepie Play');
    assert.ok(dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Nie teraz').length === 1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(sent, [{ method: 'POST', path: '/api/account/rating' }]);
    assert.equal(state.user.ratingAsk, false);
    // "Nie teraz" closes it, and it does not come again, also at the next entry.
    dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Nie teraz')[0].click();
    assert.equal(dialog.open, false);
    enter(4, 30);
    offerRating(inApp, T + 10000);
    offerRating(inApp, T + 20000);
    assert.equal(dialog.open, false);
    assert.equal(sent.length, 1);
  });

  test('"Ocena gry" in the Ustawienia only in the app, as the link to the Sklep Play', () => {
    assert.equal(ratingRow(inBrowser), null);
    const row = ratingRow(inApp);
    assert.equal(row.find((node) => node.tagName === 'DT')[0].textContent, 'Ocena gry');
    const link = row.find((node) => node.tagName === 'A')[0];
    assert.equal(link.getAttribute('href'), 'market://details?id=com.insightrpg.app');
    assert.equal(link.textContent, 'Oceń w Sklepie Play');
  });
});
