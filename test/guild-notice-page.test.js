// The guild's newest announcement on the page of its gród (src/client/guild-notice.js), on
// just enough of one (helpers/narrator-page.js): the window one not read yet opens in by
// itself, once and never over anything else that has the screen, and the card that stays.
// Which one it is and for whom it is new is the server's (test/guild-notice.test.js).

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, mock, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const LOOK = { classId: 'mage', appearance: 'female', skin: 'light', evolution: null };
const notice = (more = {}) => ({ id: 50, name: 'Radomira', nameColor: null, look: LOOK, role: 'deputy', title: 'Jutro oblężenie', text: 'Wszyscy na Bramę.', at: Date.now(), topic: { id: 7, answers: 0 }, unread: true, ...more });
const SCREEN = 'dialog[open], .guide';
let offerNotice;
let noticeCard;
let dialog;
let sent;
let there;
let ids = 50;

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.Node.prototype.prepend ??= function (node) {
    this.childNodes.unshift(node);
    node.parentNode = this;
  };
  dialog = globalThis.document.createElement('dialog');
  globalThis.document.body.append(dialog);
  page.places.set('#sheet', [dialog]);
  globalThis.fetch = async (path, options = {}) => {
    sent.push([options.method, String(path), options.body ? JSON.parse(options.body) : undefined]);
    return new Response('{}', { status: 200 });
  };
  const { setCharacter } = await import('../src/client/state.js');
  setCharacter({ id: 1, name: 'Dobrawa', level: 30, features: ['community'], guildTag: 'LB', tutorial: null });
  ({ noticeCard, offerNotice } = await import('../src/client/guild-notice.js'));
});
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  sent = [];
  there = true;
  // The newest announcement has a higher number each time.
  ids += 10;
  page.state.character = { ...page.state.character, tutorial: null };
  page.places.delete(SCREEN);
  dialog.open = false;
  dialog.replaceChildren();
});
afterEach(() => mock.timers.reset());

const plain = (text) => text.replaceAll('\u00a0', ' ');
const offer = (more) => offerNotice(notice({ id: ids, ...more }), () => there);
const close = () => {
  dialog.close();
  dialog.dispatchEvent({ type: 'close' });
};
const seen = () => sent.filter(([, path]) => path === '/api/chat/seen').map(([, , body]) => body);

test('one not read opens by itself: its title, who wrote it and when, its words, the way to its topic; closed, it is read and comes no more', () => {
  offer();
  assert.equal(dialog.open, false);
  mock.timers.tick(600);
  assert.equal(dialog.open, true);
  assert.match(plain(dialog.textContent), /^Nowe ogłoszenieJutro oblężenieRadomiraZastępcadziś, \d+:\d\dWszyscy na Bramę\.ZamknijOdpowiedz na Forum$/);
  const [way] = dialog.find((node) => node.tagName === 'A');
  assert.equal(way.getAttribute('href'), '#/gildia/forum/7');
  // Open, it is not read yet: a page that goes now shows it again.
  assert.deepEqual(seen(), []);
  dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Zamknij')[0].click();
  dialog.dispatchEvent({ type: 'close' });
  assert.deepEqual([dialog.open, seen()], [false, [{ notice: ids }]]);
  // The server may tell of it as new once more before it has heard.
  offer();
  mock.timers.tick(5000);
  assert.equal(dialog.open, false);
});

test('without a title of its own it is „Nowe ogłoszenie”, and the way says how many answered or that nobody can any more', () => {
  offer({ title: undefined, beginning: 'Wszyscy na Bramę.', role: undefined, topic: { id: 9, answers: 5 } });
  mock.timers.tick(600);
  assert.match(plain(dialog.textContent), /^Nowe ogłoszenieRadomiradziś, \d+:\d\dWszyscy na Bramę\.Zamknij5 odpowiedzi na Forum$/);
  close();
  ids += 1;
  offer({ topic: { id: 9, answers: 0, closed: true } });
  mock.timers.tick(600);
  assert.match(dialog.textContent, /Zobacz na Forum$/);
  close();
});

test('never over another window, a line of the narrator, a word being typed or a page left: it waits for them, or does not come', () => {
  // A window that opened by itself first, as the reward of the day.
  page.places.set(SCREEN, [dialog]);
  offer();
  mock.timers.tick(20000);
  assert.equal(dialog.childNodes.length, 0);
  page.places.delete(SCREEN);
  // The narrator has something to say: the introduction is not over.
  page.state.character = { ...page.state.character, tutorial: [] };
  mock.timers.tick(20000);
  assert.equal(dialog.open, false);
  page.state.character = { ...page.state.character, tutorial: null };
  // A message of the page, for as long as it shows.
  page.toastBox.hidden = false;
  mock.timers.tick(4000);
  assert.equal(dialog.open, false);
  page.toastBox.hidden = true;
  // Its reader types on the chat beside the page.
  globalThis.document.activeElement = globalThis.document.createElement('textarea');
  mock.timers.tick(4000);
  assert.equal(dialog.open, false);
  delete globalThis.document.activeElement;
  mock.timers.tick(500);
  assert.equal(dialog.open, true);
  close();

  ids += 1;
  sent = [];
  offer();
  there = false;
  mock.timers.tick(20000);
  assert.deepEqual([dialog.open, seen()], [false, []]);
  // One already read, or one's own, and a guild without any.
  there = true;
  offer({ unread: undefined });
  offerNotice(null, () => there);
  mock.timers.tick(20000);
  assert.equal(dialog.open, false);
});

test('the card: its title or its first line, who and when, and it leads to the topic', () => {
  const card = noticeCard(notice({ at: Date.now() - 40 * 86400000 }));
  assert.deepEqual([card.tagName, card.getAttribute('href'), card.getAttribute('aria-label')], ['A', '#/gildia/forum/7', 'Najnowsze ogłoszenie: Jutro oblężenie']);
  assert.match(plain(card.textContent), /^Jutro oblężenieRadomira\d+ \p{L}+/u);
  assert.match(plain(noticeCard(notice({ title: undefined, beginning: 'Wszyscy na Bramę.', name: undefined })).textContent), /^Wszyscy na Bramę\.postać usuniętadziś/);
});
