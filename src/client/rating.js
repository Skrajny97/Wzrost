// The request to rate the game in the Sklep Play (#396; the author,
// 16.12.2026: „Niech prośba wyświetli się raz przy wejściu do gry i później
// nie wyświetla się sama, tylko może być aktywowana z pozycji Ustawień. Do
// tego niech przenosi od razu na sklep Play do oceny.”). Google Play's rules
// forbid rewards for ratings ("Don't offer rewards or incentives for ratings
// or reviews"), so it brings nothing (the author: „Jeśli zasady Google Play
// zabraniają nagród to wyświetl tylko jednorazowo prośbę o ocenę każdemu
// graczowi po wbiciu 20 lvlu.”), and it is only in the app from the Sklep
// Play („Oczywiście każdemu graczowi, który korzysta z aplikacji ze Sklepu
// Play”). Nor does it ask first whether the game is liked, as Google asks of
// a request for a rating: the window asks only for the rating, and "Nie
// teraz" closes it. Its level and words: data/community.json, rating.

import { h } from './dom.js';
import { inPlayApp } from './play-billing.js';
import { call, state } from './state.js';
import { closeSheet, openSheet } from './ui.js';

// The game's page in the Sklep Play itself (the package of
// data/payments.json, play.package): market:// opens it in the Sklep Play
// app, not in a card of the browser.
export const PLAY_RATING = 'market://details?id=com.insightrpg.app';

// A moment for the other windows of an entry (the reward for days in a
// row, Mikołaj's gift, the Discord link, app.js), which come first: some
// ask the server before they open.
const SETTLE_MS = 3000;

const rating = () => state.content?.community?.rating ?? null;

// The link to the Sklep Play, as a button.
function rateLink(texts, className, then = null) {
  return h('a', { class: className, href: PLAY_RATING, onClick: () => then?.(), text: texts.rate });
}

// The window: the request, "Nie teraz" and the link to the Sklep Play, with
// the line on the Ustawienia under it.
export function openRating() {
  const texts = rating()?.texts;
  if (!texts) return;
  openSheet(
    h('h2', { class: 'sheet-title', text: texts.title }),
    h('p', { class: 'sheet-text', text: texts.text }),
    h('p', { class: 'muted small', text: texts.hint }),
    h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', onClick: closeSheet, text: texts.later }), rateLink(texts, 'button button--system', closeSheet)),
  );
}

// The character the game was last entered with and when, and whether the
// window waits for it: it comes at an entry (the page opened, another
// character chosen), never at a level reached in play.
let entered = null;
let dueAt = null;

// Asked every second while the game is on the screen (app.js), after the
// other windows of an entry: at an entry with a character of the rating's
// level or more, in the app from the Sklep Play, while the account was not
// asked yet, the window opens once no other window is open. The server is
// told at once, so the window never comes again by itself, whatever the
// answer. `inApp` and `now`: for the tests.
export function offerRating(inApp = inPlayApp, now = Date.now()) {
  const character = state.character;
  const wanted = rating();
  if (!character || !wanted) return;
  if (character.id !== entered) {
    entered = character.id;
    dueAt = state.user?.ratingAsk === true && character.level >= wanted.level && inApp() ? now + SETTLE_MS : null;
  }
  if (dueAt === null || now < dueAt || state.user?.ratingAsk !== true || document.querySelector('dialog[open]')) return;
  dueAt = null;
  state.user = { ...state.user, ratingAsk: false };
  call('POST', '/api/account/rating').catch(() => {});
  openRating();
}

// "Ocena gry" in the Ustawienia, only in the app from the Sklep Play: the
// game's page there at once.
export function ratingRow(inApp = inPlayApp) {
  const texts = rating()?.texts;
  if (!texts || !inApp()) return null;
  return h('div', { class: 'status-row status-row--rating' }, h('dt', { text: texts.row }), h('dd', {}, rateLink(texts, 'button button--world button--small')));
}
