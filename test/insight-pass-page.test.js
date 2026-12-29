// The page of „Autorski Wgląd” and its card in the Sklep Systemu (screens/
// insight-pass.js): what a browser shows before the purchase, that nothing is
// bought before a way is chosen and the three ticks are given, and that the
// button says it buys and pays; the way to Stripe's page and back from it,
// paid or not; the page once bought: the points, one tap to stop the renewals
// and to turn them back on, a late payment, the withdrawal with its sum; what
// waits after the end; the player back from another window; and where the
// account has no such page. The app from the Sklep Play is in
// insight-pass-app-page.test.js. On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const JANUARY = Date.UTC(2027, 0, 25, 17);
const OFFER = {
  price: 4999,
  currency: 'PLN',
  days: 30,
  pointsPerDay: 80,
  withdrawalDays: 14,
  state: 'new',
  until: null,
  worksUntil: null,
  renewal: null,
  points: { today: 0, earlier: 0, total: 0, tomorrow: false },
  things: [],
  monthThing: null,
  withdrawal: null,
  waiting: null,
  refund: null,
  pay: { web: { provider: 'stripe', ways: ['monthly', 'once'] }, app: { provider: 'google-play', ways: ['monthly'] } },
  blocks: { monthly: null, once: null },
  resumesAt: Date.UTC(2027, 2, 31, 22),
  news: { answers: 0, votes: 0, talks: false, toVote: false },
};
const RENEWAL = { provider: 'stripe', status: 'active', price: 4999, nextAt: JANUARY, stop: null, payUrl: null, resumable: false };
const BOUGHT = { ...OFFER, state: 'active', until: JANUARY, worksUntil: JANUARY + 7 * 86400000, renewal: RENEWAL, points: { today: 80, earlier: 2, total: 240, tomorrow: true } };

// What the server answers; `pass` null: "not found". An answer of its own may
// be waited for.
const server = { pass: OFFER, order: { orderId: 'o-1', url: 'https://checkout.stripe.com/c/pay/cs_test_1', sku: null }, answers: {} };
const sent = [];
const assigned = [];
const replaced = [];
const stored = new Map();
// The page's own ear for the player's coming back to it.
const heard = new Map();
let kept;
before(async () => {
  await page.ready;
  Object.assign(globalThis.document, { visibilityState: 'visible', addEventListener: (type, listener) => heard.set(type, listener), removeEventListener: (type, listener) => heard.get(type) === listener && heard.delete(type) });
  kept = { fetch: globalThis.fetch, location: globalThis.location, history: globalThis.history, sessionStorage: globalThis.sessionStorage, SVGElement: globalThis.SVGElement, HTMLElement: globalThis.HTMLElement };
  // The window the game asks its questions in.
  page.places.set('#sheet', [globalThis.document.createElement('dialog')]);
  globalThis.SVGElement = class {};
  globalThis.HTMLElement = class {};
  globalThis.sessionStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
  globalThis.history = { replaceState: (...args) => replaced.push(args[2]) };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const answer = (value, status = 200) => new Response(JSON.stringify(value), { status });
    if (server.answers[path]) return answer(...(await server.answers[path](body)));
    if (String(path) === '/api/insight/order') return answer(server.order, 201);
    if (String(path) === '/api/insight/door' && server.pass) return answer({ door: { until: server.pass.state === 'active' ? server.pass.until : null, points: server.pass.points.total > 0 } });
    if (String(path).startsWith('/api/insight/')) return server.pass ? answer({ pass: server.pass }) : answer({ error: { code: 'not_found', message: 'Nie znaleziono.' } }, 404);
    return answer({});
  };
});
after(() => {
  for (const [name, value] of Object.entries(kept)) {
    if (value === undefined) delete globalThis[name];
    else globalThis[name] = value;
  }
  delete globalThis.document?.referrer;
});
beforeEach(() => {
  Object.assign(server, { pass: OFFER, order: { orderId: 'o-1', url: 'https://checkout.stripe.com/c/pay/cs_test_1', sku: null }, answers: {} });
  for (const list of [sent, assigned, replaced]) list.length = 0;
  stored.clear();
  page.toastBox.replaceChildren();
  globalThis.location = { hash: '#/sklep/wglad', pathname: '/', search: '', assign: (url) => assigned.push(url) };
  globalThis.document.referrer = '';
});

// A node's words, with the spaces that hold them together as plain ones.
const words = (node) => node.textContent.replace(/\s/g, ' ');
const posts = () => sent.filter((one) => one.method === 'POST');
const ACCEPTED = {
  ways: ['Co 30 dni49,99 złOdnawia się samo, a zrezygnujesz, kiedy zechcesz.Karta, Apple Pay, Google Pay', 'Tylko 30 dni49,99 złBez odnawiania, potem możesz kupić znowu.BLIK, karta'],
  ticks: ['Akceptuję Regulamin Autorskiego Wglądu.', 'Mam ukończone 18 lat.', 'Chcę, żeby Autorski Wgląd zaczął działać od razu.'],
  note: 'Masz 14 dni na odstąpienie od umowy. Zapłacisz wtedy tylko za dni, w których Autorski Wgląd już działał.',
};

let fresh = 0;
async function open({ items = [] } = {}) {
  globalThis.document.body.replaceChildren();
  page.state.content = { ...page.state.content, insight: { price: 4999, currency: 'PLN', days: 30, pointsPerDay: 80, playId: 'autorski_wglad' }, cosmetics: { items } };
  page.state.character = { id: (fresh += 1), name: 'Kupująca', classId: 'mage', appearance: 'female', level: 30, classLevel: 30, systemPoints: 0, features: [], cosmetics: { owned: [] } };
  const { mountInsightPass } = await import('../src/client/screens/insight-pass.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const mounted = mountInsightPass(screen);
  await settled();
  const all = (name) => screen.find((node) => node.classList.contains(name));
  const button = (text) => screen.find((node) => ['BUTTON', 'A'].includes(node.tagName) && words(node) === text)[0];
  const tick = (id) => {
    const box = screen.find((node) => node.getAttribute('id') === `insight-${id}`)[0];
    box.checked = true;
    box.dispatchEvent({ type: 'change' });
  };
  return { screen, all, button, tick, buy: () => all('points-buy')[0], text: () => words(screen), leave: () => mounted.unmount() };
}
const off = (node) => node.getAttribute('disabled') !== null;
const tap = async (node) => {
  node.click();
  await settled();
};

test("in a browser: the accepted words, and nothing to buy without a way and the three ticks; then Stripe's page, the law's words on the button", async () => {
  const { all, tick, buy, text, leave } = await open();
  assert.deepEqual(all('insight-way').map(words), ACCEPTED.ways);
  assert.deepEqual(all('points-check').map(words), ACCEPTED.ticks);
  assert.ok(text().includes(ACCEPTED.note));
  // No thing of the month, no word of one.
  assert.ok(text().includes('80 Punktów Systemu dziennieRazem 2400 w 30 dni.') && !text().includes('Co miesiąc coś wyjątkowego'));
  assert.equal(words(buy()), 'Kupuję i płacę 49,99 zł');
  const steps = [() => all('insight-way')[0].click(), () => tick('terms'), () => tick('adult'), () => tick('now')];
  for (const step of steps) {
    assert.equal(off(buy()), true);
    step();
  }
  assert.equal(off(buy()), false);
  await tap(buy());
  assert.deepEqual(posts(), [{ method: 'POST', path: '/api/insight/order', body: { way: 'monthly', terms: true, adult: true, now: true, via: 'web' } }]);
  assert.deepEqual(assigned, ['https://checkout.stripe.com/c/pay/cs_test_1']);
  assert.deepEqual([JSON.parse(stored.get('insight-payment')).orderId, JSON.parse(stored.get('insight-payment')).page], ['o-1', '#/sklep/wglad']);
  leave();
});

test('back from Stripe without paying the order closes; at the bare address of the game the page of the order opens', async () => {
  globalThis.location = { ...globalThis.location, search: '?platnosc=przerwana' };
  stored.set('insight-payment', JSON.stringify({ orderId: 'o-7', page: '#/sklep/wglad', at: Date.now() }));
  const { leave } = await open();
  assert.deepEqual(posts(), [{ method: 'POST', path: '/api/payments/cancel', body: { orderId: 'o-7' } }]);
  assert.deepEqual(replaced, ['/#/sklep/wglad']);
  leave();
  const { takePaymentReturn } = await import('../src/client/payment-wait.js');
  assert.equal(takePaymentReturn(), null);
  stored.set('insight-payment', JSON.stringify({ orderId: 'o-8', page: '#/sklep/wglad', at: Date.now() }));
  assert.equal(takePaymentReturn(), '#/sklep/wglad');
  stored.set('insight-payment', JSON.stringify({ orderId: 'o-9', page: '#/sklep/wglad', at: Date.now() - 2 * 3600000 }));
  assert.equal(takePaymentReturn(), null, 'an hour is over');
});

test('an order that waits says so and can be given up; a full quarter sells nothing, or only once', async () => {
  server.pass = { ...OFFER, waiting: { orderId: 'o-1', provider: 'stripe', createdAt: Date.now() } };
  const waiting = await open();
  assert.match(waiting.text(), /Czekamy na potwierdzenie płatnościAutorski Wgląd włączy się tu sam, zwykle w kilka sekund po zapłacie\./);
  await tap(waiting.button('Anuluj zamówienie'));
  assert.deepEqual(posts().map(({ path }) => path), ['/api/payments/cancel']);
  waiting.leave();
  const paused = { code: 'sales_paused', message: 'Autorski Wgląd będzie można kupić od 1.04.2027.' };
  server.pass = { ...OFFER, blocks: { monthly: paused, once: paused } };
  const full = await open();
  assert.ok(full.text().includes(paused.message));
  assert.deepEqual([full.all('insight-way').length, full.all('points-buy').length], [0, 0]);
  full.leave();
  server.pass = { ...OFFER, blocks: { monthly: { code: 'renewals_full', message: 'Odnawianie jest teraz niedostępne.' }, once: null } };
  const once = await open();
  assert.deepEqual(once.all('insight-way').map(off), [true, false]);
  assert.ok(once.text().includes('Odnawianie jest teraz niedostępne.'));
  once.leave();
});

test('once bought: the points in one tap, and the renewals stopped and turned back on in one tap each', async () => {
  server.pass = BOUGHT;
  const { button, text, screen, leave } = await open();
  assert.match(text(), /Działa\.Następna płatność: 25 stycznia, 49,99 zł\.Punkty Systemu na dziś: 80\.Czekają też punkty z 2 dni, razem 240\.Odbierz 240/);
  assert.match(text(), /Zrezygnuj z odnawianiaPo rezygnacji wszystko działa do 25 stycznia, a punkty i skórki zostają\./);
  assert.ok(!text().includes('Odstąp od umowy'), 'the days are over');
  // The tiles say what is new only when something is.
  assert.equal(screen.find((node) => node.classList.contains('community-dot')).length, 0);
  server.answers['/api/insight/claim'] = () => [{ claimed: 240, pass: { ...BOUGHT, points: { today: 0, earlier: 0, total: 0, tomorrow: true }, news: { answers: 3, votes: 1, talks: true, toVote: true } } }];
  await tap(button('Odbierz 240'));
  assert.match(words(page.toastBox), /Dodano 240 Punktów Systemu\./);
  assert.match(text(), /Punkty Systemu na dziś odebrane\.Jutro przyjdzie kolejne 80\..*Rozmowy z autorem3 nowe odpowiedziGłosowania1 otwarte/);
  assert.equal(screen.find((node) => node.classList.contains('community-dot')).length, 2);
  server.answers['/api/insight/stop'] = () => [{ pass: { ...BOUGHT, renewal: { ...RENEWAL, status: 'ending', stop: 'player', resumable: true } } }];
  sent.length = 0;
  await tap(button('Zrezygnuj z odnawiania'));
  assert.deepEqual(posts().map(({ path }) => path), ['/api/insight/stop'], 'one tap, with no question');
  assert.match(text(), /Działa\.Do 25 stycznia\. Nic więcej nie zapłacisz\./);
  assert.equal(button('Zrezygnuj z odnawiania'), undefined);
  server.answers['/api/insight/resume'] = () => [{ pass: BOUGHT }];
  await tap(button('Wznów odnawianie'));
  assert.ok(button('Zrezygnuj z odnawiania'));
  leave();
});

test('after the first purchase the author\'s own welcome opens, signed by him, with a way to the talks; after a later one only a short line', async () => {
  const [sheet] = page.places.get('#sheet');
  const waiting = { ...OFFER, waiting: { orderId: 'o-1', provider: 'stripe', createdAt: Date.now() } };
  const came = async (pass) => {
    sheet.replaceChildren();
    page.toastBox.replaceChildren();
    server.pass = waiting;
    const { leave } = await open();
    server.pass = pass;
    heard.get('visibilitychange')();
    await settled();
    leave();
    assert.match(words(page.toastBox), /Autorski Wgląd już działa\./);
    return words(sheet);
  };
  const welcome = await came({ ...BOUGHT, firstBuy: true });
  assert.match(welcome, /^Cześć!Dziękuję za zakup Autorskiego Wglądu\. .*Od dziś masz:80 Punktów Systemu na każdy dzień.*Rozmowy z autorem.*Głosowania/);
  assert.match(welcome, /Na początek, jeśli masz już jakieś ciekawe pomysły – zachęcam do podrzucenia ich w Rozmowach\.Do zobaczenia w grze!SkrajnyPrzejdź do Rozmów$/);
  assert.equal(sheet.find((node) => node.tagName === 'A')[0].getAttribute('href'), '#/wglad');
  assert.equal(await came(BOUGHT), '');
});

test('back from another window the page asks anew: a payment that came meanwhile, never an older answer over a newer one, and no word where the server is silent', async () => {
  server.pass = { ...OFFER, waiting: { orderId: 'o-1', provider: 'stripe', createdAt: Date.now() } };
  const { button, text, leave } = await open();
  const back = async () => {
    heard.get('visibilitychange')();
    await settled();
  };
  server.pass = BOUGHT;
  await back();
  assert.match(text(), /Działa\./);
  assert.match(words(page.toastBox), /Autorski Wgląd już działa\./);
  // Asked again, and answered only after a tap that changed the page.
  let answerNow;
  server.answers['/api/insight/pass'] = () => new Promise((done) => (answerNow = done));
  await back();
  server.answers['/api/insight/claim'] = () => [{ claimed: 240, pass: { ...BOUGHT, points: { today: 0, earlier: 0, total: 0, tomorrow: true } } }];
  await tap(button('Odbierz 240'));
  answerNow([{ pass: BOUGHT }]);
  await settled();
  assert.match(text(), /Punkty Systemu na dziś odebrane\./);
  page.toastBox.replaceChildren();
  server.answers['/api/insight/pass'] = () => [{ error: { code: 'internal', message: 'Coś poszło nie tak.' } }, 500];
  await back();
  assert.match(text(), /Punkty Systemu na dziś odebrane\./);
  assert.equal(words(page.toastBox), '');
  leave();
  assert.equal(heard.has('visibilitychange'), false);
});

test('a payment that did not pass, a full quarter, one paid once: in its own words', async () => {
  const said = async (view) => {
    server.pass = { ...BOUGHT, ...view };
    const { text, button, leave } = await open();
    const answer = { text: text(), pay: button('Zapłać teraz'), stop: button('Zrezygnuj z odnawiania') };
    leave();
    return answer;
  };
  const late = await said({ worksUntil: JANUARY + 7 * 86400000, renewal: { ...RENEWAL, status: 'late', payUrl: 'https://invoice.stripe.com/i/1' }, points: { today: 0, earlier: 0, total: 0, tomorrow: false } });
  assert.match(late.text, /Do 1 lutego\. Ostatnia płatność nie przeszła, więc spróbujemy jeszcze raz\..*Kolejne Punkty Systemu przyjdą po zapłacie\./);
  assert.equal(late.pay.getAttribute('href'), 'https://invoice.stripe.com/i/1');
  assert.match(late.text, /Po rezygnacji Autorski Wgląd skończy się od razu/);
  // Past the days of grace it does not work, and waits a while to be paid.
  const waits = await said({ state: 'ended', renewal: { ...RENEWAL, status: 'late', payUrl: 'https://invoice.stripe.com/i/1' }, points: { today: 0, earlier: 0, total: 0, tomorrow: false } });
  assert.match(waits.text, /Autorski Wgląd czeka na zapłatę, bo ostatnia płatność nie przeszła\. Gdy zapłacisz, wróci sam\.Zapłać terazZrezygnuj z odnawiania$/);
  const full = await said({ renewal: { ...RENEWAL, status: 'ended', stop: 'quarter' } });
  assert.match(full.text, /Do 25 stycznia\. Nie odnowi się i nic nie zapłacisz: .* Znowu kupisz od 1 kwietnia\./);
  assert.equal(full.stop, undefined);
  const once = await said({ renewal: null });
  assert.match(once.text, /Do 25 stycznia\. Potem możesz kupić znowu\./);
  assert.equal(once.stop, undefined);
});

test('the withdrawal says the days and the sum before it is done, and sends the days it showed', async () => {
  server.pass = { ...BOUGHT, withdrawal: { used: 4, back: 4333, provider: 'stripe', ends: Date.UTC(2027, 0, 9, 23) } };
  const { button, text, leave } = await open();
  assert.match(text(), /Odstąp od umowyMożesz to zrobić do 9 stycznia\./);
  await tap(button('Odstąp od umowy'));
  const [sheet] = page.places.get('#sheet');
  assert.match(words(sheet), /Odstąpić od umowy\?Autorski Wgląd skończy się od razu\. Zapłacisz za 4 dni, a 43,33 zł wróci na kartę albo konto, z którego płacisz, zwykle w kilka dni\. Punkty z tych dni zostają\./);
  assert.deepEqual(posts(), []);
  server.answers['/api/insight/withdraw'] = () => [{ pass: { ...OFFER, state: 'ended', until: Date.now(), points: { today: 0, earlier: 3, total: 240, tomorrow: false }, refund: { back: 4333, provider: 'stripe', done: false } } }];
  await tap(sheet.find((node) => node.tagName === 'BUTTON' && words(node) === 'Odstępuję od umowy')[0]);
  assert.deepEqual(posts(), [{ method: 'POST', path: '/api/insight/withdraw', body: { used: 4 } }]);
  assert.match(text(), /Autorski Wgląd skończył się .*Rozmowy z autorem możesz dalej czytać\..*43,33 zł wraca do Ciebie.*Punkty Systemu do odebrania: 240\.Czekają punkty z 3 dni\.Odbierz 240.*Jak chcesz płacić\?/);
  leave();
});

test("the month's thing, only where there is one: before buying, and once bought on the character, to wear", async () => {
  const items = [{ id: 'patron', kind: 'frame', name: 'Ramka wspierającego', description: 'Złota, z piórem.', art: 'cosmetics/frame-rift', effect: { kind: 'shine', points: [] }, window: [0, 0, 10, 10] }];
  const until = Date.UTC(2027, 0, 31, 23);
  server.pass = { ...OFFER, monthThing: { item: 'patron', until } };
  let before = await open({ items });
  assert.match(before.text(), /Co miesiąc coś wyjątkowegoPrzedmiot, którego nie ma w Sklepie\. Zostaje z Tobą na zawsze\. Do 31 stycznia ramka wspierającego, a od 1 lutego kolejny\.Ramka wspierającegoZłota, z piórem\./);
  assert.equal(before.all('insight-skin').length, 1, 'on the character, before it is paid for');
  before.leave();
  server.pass = { ...OFFER, monthThing: { item: 'patron', until: null } };
  before = await open({ items });
  assert.match(before.text(), /na zawsze\. Teraz ramka wspierającego\./);
  before.leave();
  const now = { ...BOUGHT, monthThing: { item: 'patron', until } };
  server.pass = { ...now, things: [{ item: 'patron', owned: false, worn: false }] };
  const { text, button, leave } = await open({ items });
  assert.match(text(), /Ramka wspierającegoOd 1 lutego kolejny przedmiot\.Załóż/);
  server.answers['/api/insight/wear'] = () => [{ pass: { ...now, things: [{ item: 'patron', owned: true, worn: true }] } }];
  await tap(button('Załóż'));
  assert.deepEqual(posts(), [{ method: 'POST', path: '/api/insight/wear', body: { id: 'patron' } }]);
  assert.match(text(), /Ramka wspierającegoOd 1 lutego kolejny przedmiot\.W użyciu/);
  leave();
});

test('its card in the Sklep Systemu: the price for everyone, how it stands for who has it, and none where the account has no such page', async () => {
  await open();
  const { insightDoor } = await import('../src/client/screens/insight-pass.js');
  const door = async (pass, waits) => {
    server.pass = pass;
    page.state.character = { ...page.state.character, id: (fresh += 1) };
    page.state.content.insight.waits = waits;
    const card = insightDoor();
    const first = card.hidden;
    await settled();
    return { card, first, text: words(card) };
  };
  const seen = await door(OFFER);
  assert.deepEqual([seen.first, seen.card.hidden], [false, false]);
  assert.match(seen.text, /^Autorski WglądRozmowy z autorem gry, głosowania przed nowymi modułami i 80 Punktów Systemu każdego dnia\.49,99 zł \/ 30 dniZobacz$/);
  const has = await door(BOUGHT);
  assert.match(has.text, /Działa do 25 stycznia/);
  assert.equal(has.card.find((node) => node.classList.contains('community-dot'))[0].getAttribute('aria-label'), 'Punkty czekają na odbiór');
  // Kept for the author's accounts at first: nothing until the server says so.
  const waits = await door(null, true);
  assert.deepEqual([waits.first, waits.card.hidden], [true, true]);
  const author = await door(OFFER, true);
  assert.deepEqual([author.first, author.card.hidden], [true, false]);
  page.state.content.insight = null;
  assert.equal(insightDoor(), null);
});
