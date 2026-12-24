// The question of the winter set bought before its last window gave it for
// nothing (3441 A; src/client/winter-calendar.js), on just enough of a page
// (helpers/narrator-page.js): it opens by itself once a visit, after the
// reward for days in a row and the calendar's own window, also when the
// calendar's days are over; closed, it is no answer and comes back at the next
// visit. A tap ticks a piece, the points to come back stand under them, and of
// the two answers one waits at a time. The answer goes after one more
// question, and then it never comes again. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { texts, calendar } = data('winter');
const cosmetics = data('cosmetics');
const [FRAME, BACKGROUND, AURA] = calendar.days[23].cosmetics;

const piece = (id) => {
  const { name, kind } = cosmetics.items.find((item) => item.id === id);
  return { id, price: calendar.sale.prices[id], name, kind };
};
const question = (back = []) => ({ items: [FRAME, BACKGROUND, AURA].filter((id) => !back.includes(id)).map(piece), back: back.map(piece) });
const waiting = { today: 24, taken: false, full: true, days: [{ day: 24, state: 'today', gold: 0, timePoints: 0, systemPoints: 0, packs: 2, potion: null, scroll: null, decoration: null, cosmetics: [] }], sale: null };
const DAYS_IN_A_ROW = 'Nagroda za kolejne dni';

let game;
let dialog;
// What the server says: the days in a row, the calendar with the question, and
// how it takes the answer.
let server;
const kept = {};
before(async () => {
  await page.ready;
  kept.svg = globalThis.SVGElement;
  kept.fetch = globalThis.fetch;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.HTMLElement ??= globalThis.Node;
  page.state.content = {
    ...page.state.content,
    winter: { texts },
    cosmetics: { items: cosmetics.items },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }] },
    evolutionArt: { forms: {}, skills: {} },
  };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  const { querySelector } = globalThis.document;
  globalThis.document.querySelector = (selector) => (selector === 'dialog[open]' ? (dialog.open ? dialog : null) : querySelector(selector));
  globalThis.fetch = async (path, { method, body }) => {
    const answer = (value, status = 200) => new Response(JSON.stringify(value), { status });
    if (method === 'GET' && path === '/api/streak') return answer({ streak: { day: 1, taken: !server.streakWaits, days: [{ day: 1, gold: 5 }] } });
    if (method === 'GET' && path === '/api/winter') return answer({ winter: server.winter, refundQuestion: server.question });
    if (method === 'GET') return answer({});
    page.sent.push({ path, body: JSON.parse(body) });
    const error = server.errors.shift();
    if (error) return answer({ error }, 409);
    return answer({ refund: JSON.parse(body).ids.reduce((sum, id) => sum + piece(id).price, 0) });
  };
  game = { ...(await import('../src/client/daily-streak.js')), ...(await import('../src/client/winter-calendar.js')) };
});
after(() => {
  globalThis.fetch = kept.fetch;
  if (kept.svg === undefined) delete globalThis.SVGElement;
});
beforeEach(() => {
  server = { streakWaits: false, winter: null, question: question(), errors: [] };
  page.sent.length = 0;
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.hidden = true;
  page.toastBox.textContent = '';
});

// The app's second going by, `times` over.
async function seconds(times = 3) {
  for (let second = 0; second < times; second += 1) {
    game.offerStreak();
    game.offerWinter();
    await settled();
  }
}
// The game entered: each visit asks the server anew, as another character's does.
let visits = 0;
async function visit() {
  visits += 1;
  page.state.character = { id: visits, name: `Gracz ${visits}`, classId: 'mage', appearance: 'female', skin: 'light', tutorial: null, cosmetics: { owned: [FRAME, BACKGROUND, AURA], frame: FRAME, background: BACKGROUND, aura: AURA } };
  await seconds();
}
const named = (className) => dialog.find((node) => node.classList.contains(className));
const title = () => (dialog.open ? named('sheet-title')[0].textContent : null);
const said = () => named('sheet-text')[0].textContent;
const buttons = () => dialog.find((node) => node.tagName === 'BUTTON');
const button = (text) => buttons().find((node) => node.textContent === text);
const picks = () => named('winter-ask-pick');
const ticked = () => picks().map((node) => node.getAttribute('aria-pressed') === 'true');
const sum = () => named('winter-ask-sum')[0].textContent;
async function press(text) {
  assert.ok(button(text), `${text}: ${buttons().map((node) => node.textContent)}`);
  assert.ok(!button(text).disabled, text);
  button(text).click();
  await settled();
}

test('it opens after the days in a row and the calendar, and Mikołaj’s gift waits for it; closed, it comes back at the next visit', async () => {
  server.streakWaits = true;
  server.winter = waiting;
  await visit();
  assert.equal(title(), DAYS_IN_A_ROW);
  dialog.close();
  await seconds();
  assert.equal(title(), texts.title);
  assert.equal(game.winterSettled(), false);
  dialog.close();
  assert.equal(game.winterSettled(), false);
  await seconds();
  assert.equal(title(), texts.refundTitle);
  assert.equal(said(), texts.refundLead);
  dialog.close();
  await seconds();
  assert.equal(title(), null);
  assert.equal(game.winterSettled(), true);
  assert.deepEqual(page.sent, []);
  // The next visit, after the calendar's days.
  server.streakWaits = false;
  server.winter = null;
  await visit();
  assert.equal(title(), texts.refundTitle);
});

test('nobody without the question sees it, and nothing waits for it', async () => {
  server.question = null;
  await visit();
  assert.deepEqual([title(), game.winterSettled()], [null, true]);
  // A server from before it.
  server.question = undefined;
  await visit();
  assert.deepEqual([title(), game.winterSettled()], [null, true]);
});

test('each piece alone on the portrait, a tap ticks it; the points under them and one answer at a time; thought over, the ticks stay', async () => {
  await visit();
  assert.deepEqual(
    picks().map((node) => node.textContent),
    ['Szron300', 'Szczodre Gody150', 'Śnieżyca500'],
  );
  // The character wears them all, and each tile shows its own piece alone.
  assert.deepEqual(
    picks().map((node) => ['portrait-frame', 'portrait-background', 'aura-motes'].map((name) => node.find((one) => one.classList.contains(name)).length)),
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
  );
  const answers = () => [button(texts.refundTake).disabled, button(texts.refundNone).disabled];
  assert.deepEqual([ticked(), sum(), answers()], [[false, false, false], 'Zwrot: 0 Punktów Systemu', [true, false]]);
  picks()[0].click();
  picks()[2].click();
  assert.deepEqual([ticked(), sum(), answers()], [[true, false, true], 'Zwrot: 800 Punktów Systemu', [false, true]]);
  picks()[2].click();
  assert.deepEqual([ticked(), sum()], [[true, false, false], 'Zwrot: 300 Punktów Systemu']);
  await press(texts.refundTake);
  assert.deepEqual([title(), said()], [texts.refundSure, 'Kupione wcześniej: Szron. Oddamy Ci 300 Punktów Systemu. Tej odpowiedzi nie da się potem zmienić.']);
  await press('Anuluj');
  assert.deepEqual([title(), ticked(), sum()], [texts.refundTitle, [true, false, false], 'Zwrot: 300 Punktów Systemu']);
  assert.deepEqual(page.sent, []);
  await press(texts.refundTake);
  await press(texts.refundTake);
  assert.deepEqual(page.sent, [{ path: '/api/winter/refund', body: { ids: [FRAME] } }]);
  assert.deepEqual([title(), page.toastBox.textContent], [null, 'Oddajemy Ci 300 Punktów Systemu.']);
  // Answered: nothing more this visit.
  page.toastBox.hidden = true;
  await seconds();
  assert.deepEqual([title(), game.winterSettled()], [null, true]);
});

test('the pieces whose points are back stand beside, without a tick; „nic więcej” is an answer too', async () => {
  server.question = question([AURA]);
  await visit();
  assert.deepEqual(
    named('winter-ask-piece').map((node) => [node.tagName, node.textContent]),
    [
      ['BUTTON', 'Szron300'],
      ['BUTTON', 'Szczodre Gody150'],
      ['DIV', `Śnieżyca${texts.refundBack}`],
    ],
  );
  assert.equal(button(texts.refundNone), undefined);
  await press(texts.refundNoMore);
  assert.deepEqual([title(), said()], [`${texts.refundNoMore}?`, texts.refundNoneText]);
  await press(texts.refundConfirm);
  assert.deepEqual(page.sent, [{ path: '/api/winter/refund', body: { ids: [] } }]);
  assert.deepEqual([title(), page.toastBox.textContent], [null, texts.refundThanks]);
});

test('refused, as the character changed meanwhile, it stands again with the ticks; answered on another device, it is gone', async () => {
  await visit();
  picks()[1].click();
  server.errors = [
    { code: 'character_changed', message: 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.' },
    { code: 'refund_closed', message: texts.refundClosed },
  ];
  await press(texts.refundTake);
  await press(texts.refundTake);
  assert.deepEqual([title(), ticked(), page.toastBox.textContent], [texts.refundTitle, [false, true, false], 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.']);
  await press(texts.refundTake);
  await press(texts.refundTake);
  assert.deepEqual([title(), page.toastBox.textContent, page.sent.length], [null, texts.refundClosed, 2]);
  page.toastBox.hidden = true;
  await seconds();
  assert.equal(title(), null);
});
