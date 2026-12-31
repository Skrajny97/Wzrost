// „Autorski Wgląd” bought and once bought (src/server/insight-pass.js;
// DECISIONS.md, „Autorski Wgląd”; the screens the author accepted on
// 26.12.2026): its card in the Sklep Systemu (insightDoor) and its page,
// #/sklep/wglad. Before the purchase the page says what it gives and how it is
// paid for, with the three ticks and the button that says it buys and pays;
// once bought, until when it works, the points and the month's thing that
// wait, the ways to the talks and the votes, and quietly at the end the way
// out: the renewals end with one tap, and within the days after a payment the
// purchase can be given back. After its end the page sells it again, with what
// still waits to be claimed over it.
//
// In a browser it is paid on Stripe's page (every 30 days or once), in the app
// from the Sklep Play in Google Play's window, every month; the app never
// names another way (Google Play's rules; play-billing.js), and the iPhone
// app has none of this (tools/ios-client.mjs). Back from paying, the page
// waits for the gateway's word, as the one of the Punkty Systemu does
// (shop-points.js), whose packs and ticks it borrows.

import { squareArt } from '../art.js';
import { characterLook, portraitBox, WHOLE_FIGURE } from '../cosmetics.js';
import { fill, h, icon } from '../dom.js';
import { countOf, dayFormat, formatMoney, formatNumber } from '../format.js';
import { language, t } from '../i18n.js';
import { forgetPayment, rememberPayment, takeLeftPayment } from '../payment-wait.js';
import { buyInPlay, forgetPlayOrder, inPlayApp, keepPlayOrder, playBilling, playOrder, playPrices, settlePlayPurchases, webPurchaseHere } from '../play-billing.js';
import { systemPoints } from '../quests.js';
import { call, state } from '../state.js';
import { closeSheet, confirmAction, openSheet, pageHeading, toast, wayRow, withButton } from '../ui.js';

const SHOP = '#/sklep';
const PAGE = '#/sklep/wglad';
const TALKS = '#/wglad';
const VOTES = '#/wglad/glosowania';
const GOOGLE_PLAY = 'google-play';
// Google's own page of the player's subscriptions.
const playPage = () => `https://play.google.com/store/account/subscriptions?sku=${state.content.insight?.playId ?? ''}&package=com.insightrpg.app`;
const POLL_MS = 4000;
const POLL_FOR_MS = 3 * 60 * 1000;

// The words that belong together on one line: a word of one letter with the
// next one, and both words of a name.
// Without a lookbehind: Safari before 16.4 cannot read one, and the whole game
// would not start there (0.8.91 and 0.8.92, 27.12.2026; test/old-safari.test.js).
// Twice, as of two such words side by side the first takes the space between.
const short = (text) => text.replace(/(^|[\s„(])(\p{L}|od) (?=\S)/giu, '$1$2\u00a0');
const tied = (text) => short(short(text)).replace(/(Autorsk\p{L}+) (Wgląd)/gu, '$1\u00a0$2').replace(/(Apple|Google) (Pay|Play)/g, '$1\u00a0$2');
const day = (ms) => dayFormat.format(new Date(ms)).replaceAll(' ', '\u00a0');
const daysOf = (count) => countOf(count, 'dzień', 'dni', 'dni').replaceAll(' ', '\u00a0');
const price = (text) => h('strong', { class: 'insight-price', text });

// The author's desk, a book with a quill by candlelight, behind the words.
const desk = () => h('span', { class: 'insight-desk', 'aria-hidden': 'true', vars: { '--desk': `url("${squareArt('market-mine')}")` } });
// An icon in its small frame, in gold, or in the System's colour for its points.
const mark = (name) => h('span', { class: `insight-mark${name === 'core' ? ' insight-mark--system' : ''}`, 'aria-hidden': 'true' }, icon(name, { size: 22 }));
// The desk with a few words over it, at the top of a card.
const hero = (...words) => h('div', { class: 'insight-hero' }, desk(), h('div', { class: 'insight-hero-words' }, words));
// The page's first card: the desk with a few words over it, then its rows.
const about = (words, rows) => h('section', { class: 'card ornate insight-gold insight-about' }, hero(words), h('ul', { class: 'insight-rows' }, rows));

// Google's price of it in the app, else the game's own.
let googlePrice = null;
async function readGooglePrice() {
  const { playId } = state.content.insight;
  const found = (await playPrices([playId])).get(playId);
  const value = Number(found?.value);
  googlePrice = found && Number.isFinite(value) ? formatMoney(Math.round(value * 100), found.currency) : null;
}
const priceText = (view) => googlePrice ?? formatMoney(view.price, view.currency);

// It has just been bought and works. After the account's first purchase the
// author's own welcome opens over the page, once, in his words (27.12.2026:
// „wiadomość powitalną do tych co kupią Autorski Wgląd”); after a later one
// only a short line. `pass`: the page as the server tells it, asked for where
// the purchase was finished outside of it.
/** @param {any} [pass] */
export async function passCame(pass) {
  toast(tied(t('Autorski Wgląd już działa.')));
  const view = pass ?? (await call('GET', '/api/insight/pass').catch(() => null))?.pass;
  if (view?.firstBuy) openWelcome(view.pointsPerDay);
}

const AUTHOR = 'Skrajny';
function openWelcome(points) {
  // A dash never starts a line.
  const line = (text) => h('p', { text: tied(text).replaceAll(' –', '\u00a0–') });
  const gains = [
    ['core', t('{points} Punktów Systemu na każdy dzień', { points }), t('Nie musisz się spieszyć, nieodebrane poczekają.')],
    ['gift', t('Co miesiąc wyjątkowy przedmiot, którego nie ma w Sklepie'), t('Zostaje z Tobą na zawsze.')],
    ['quill', t('Rozmowy z autorem'), t('Piszesz tam prosto do mnie, a pomysły stamtąd czytam w pierwszej kolejności.')],
    ['ballot', t('Głosowania'), t('Zanim powstanie nowy moduł, wybierasz, jaki ma być.')],
  ];
  openSheet(
    // It opens by itself, so it is read from its title, without a frame on the cross.
    h('h2', { class: 'sheet-title insight-hello', tabindex: '-1', autofocus: true, text: t('Cześć!') }),
    h(
      'div',
      { class: 'insight insight-welcome' },
      line(t('Dziękuję za zakup Autorskiego Wglądu. To duże wsparcie i bardzo je doceniam, bo dzięki niemu Insight może dalej rosnąć.')),
      line(t('Od dziś masz:')),
      h('ul', { class: 'insight-rows' }, gains.map(([name, title, text]) => h('li', { class: 'insight-row' }, mark(name), h('div', { class: 'insight-row-text' }, h('strong', { text: tied(title) }), h('p', { class: 'muted', text: tied(text) }))))),
      line(t('Na początek, jeśli masz już jakieś ciekawe pomysły – zachęcam do podrzucenia ich w Rozmowach.')),
      line(t('Do zobaczenia w grze!')),
      h('p', { class: 'insight-signature', text: AUTHOR }),
      h('a', { class: 'button button--world', href: TALKS, text: t('Przejdź do Rozmów'), onClick: closeSheet }),
    ),
  );
}

// --- Its card in the Sklep Systemu -------------------------------------------

// How the account stands, as the server last told it, with the character it was
// told for: until when it works (null: it does not) and whether points wait;
// null itself where the account has no such page yet.
const told = { of: null, door: undefined };
const keep = (door) => Object.assign(told, { of: state.character?.id ?? null, door });
const doorOf = (view) => ({ until: view.state === 'active' ? view.until : null, points: view.points.total > 0 });

// The card under the points and over the tabs, in place at once with what every
// player sees, and with how this account stands once the server says it.
// Kept for the author's accounts at first (`waits`), it comes only then.
export function insightDoor() {
  const offer = state.content.insight;
  if (!offer) return null;
  const box = h('section', { class: 'card ornate insight-gold insight-door', 'aria-labelledby': 'insight-door' });
  const draw = () => {
    const known = told.of === state.character?.id ? told.door : undefined;
    box.hidden = known === null || (known === undefined && Boolean(offer.waits));
    const paid = googlePrice || inPlayApp() ? t('{price} / miesiąc', { price: priceText(offer) }) : t('{price} / {days} dni', { price: priceText(offer), days: offer.days });
    fill(
      box,
      hero(h('h2', { class: 'card-title', id: 'insight-door', text: t('Autorski Wgląd') }), h('p', { text: tied(t('Rozmowy z autorem gry, głosowania przed nowymi modułami i {points} Punktów Systemu każdego dnia.', { points: offer.pointsPerDay })) })),
      h(
        'div',
        { class: 'insight-door-foot' },
        price(known?.until ? t('Działa do {date}', { date: day(known.until) }) : paid),
        h('a', { class: 'button button--system button--small', href: PAGE }, t('Zobacz'), known?.points && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('Punkty czekają na odbiór') })),
      ),
    );
  };
  draw();
  Promise.all([call('GET', '/api/insight/door'), readGooglePrice()]).then(
    ([{ door }]) => {
      keep(door);
      draw();
    },
    (error) => {
      if (error.status === 404) keep(null);
      draw();
    },
  );
  return box;
}

// --- Its page ----------------------------------------------------------------

export function mountInsightPass(container) {
  let pass = null;
  let off = false;
  // How it can be paid for here: 'play' (Google Play's window, in the app),
  // 'web' (Stripe's page, in a browser), 'page' (the main gateway's own page)
  // or null.
  let here = null;
  let way = null;
  const ticks = { terms: false, adult: false, now: false };
  // An order whose Google Play window did not open on the first tap, as on the
  // page of the Punkty Systemu (shop-points.js): a second tap opens it at once.
  let retry = null;
  let poll = null;
  let pollUntil = 0;
  // Which question to the server was the last: the page is asked about anew
  // whenever the player comes back to it, also from Google Play's window, and
  // an older answer that comes later is not shown over a newer one.
  let asked = 0;

  const page = h('div', { class: 'insight' });
  fill(container, page);

  const show = (answer) => {
    asked += 1;
    ({ pass } = answer);
    keep(doorOf(pass));
    render();
  };
  // An action of the page: its answer is the page anew.
  const act = (path, body, done = null) => async (event) =>
    withButton(event.currentTarget, async () => {
      const answer = await call('POST', `/api/insight/${path}`, body);
      show(answer);
      const words = done?.(answer);
      if (words) toast(words);
    });

  // `quiet`: nobody tapped anything, so a server that does not answer is not
  // told of; the page stays as it was.
  async function load({ quiet = false } = {}) {
    asked += 1;
    const turn = asked;
    try {
      const answer = await call('GET', '/api/insight/pass');
      const { web, app } = answer.pass.pay;
      const play = app?.provider === GOOGLE_PLAY && (await playBilling()) !== null;
      if (play && googlePrice === null) await readGooglePrice();
      const through = play ? 'play' : web && (await webPurchaseHere()) ? 'web' : app && app.provider !== GOOGLE_PLAY ? 'page' : null;
      if (turn !== asked) return;
      const waited = Boolean(pass?.waiting);
      here = through;
      off = false;
      pass = answer.pass;
      keep(doorOf(pass));
      if (waited && pass.state === 'active') {
        forgetPayment();
        passCame(pass);
      }
    } catch (error) {
      if (turn !== asked) return;
      if (/** @type {any} */ (error).status === 404) off = true;
      else if (!quiet) toast(/** @type {any} */ (error).message);
    }
    if (container.isConnected) render();
    watch();
  }

  // An order waiting for its payment asked about until it is paid, closed, or
  // the time is up; Google Play's own is settled by the app itself.
  function watch() {
    clearTimeout(poll);
    if (!pass?.waiting || pass.waiting.provider === GOOGLE_PLAY || !container.isConnected) return;
    if (!pollUntil) pollUntil = Date.now() + POLL_FOR_MS;
    if (Date.now() < pollUntil) poll = setTimeout(() => load({ quiet: true }), POLL_MS);
  }

  function render() {
    const works = pass?.state === 'active';
    fill(
      page,
      pageHeading(t('Autorski Wgląd'), null, { back: SHOP }),
      off && h('p', { class: 'muted', text: tied(t('Autorski Wgląd nie jest jeszcze dostępny.')) }),
      !off && !pass && h('p', { class: 'muted', text: t('Wczytywanie…') }),
      pass && !works && leftOver(),
      pass && h('div', { class: 'insight-columns' }, works ? [bought(), ways()] : pass.renewal ? heldCard() : [offer(), buying()]),
      pass && state.user?.tutorialTests && testStates(),
    );
  }

  // --- Before the purchase ---

  // What it gives. The month's thing only once there is one.
  function offer() {
    const { monthThing } = pass;
    const gains = [
      { icon: 'quill', title: t('Rozmowy z autorem'), text: t('Piszesz wprost do autora gry. Pomysły stąd czyta w pierwszej kolejności.') },
      { icon: 'ballot', title: t('Głosowania'), text: t('Zanim powstanie nowy moduł, wybierasz z innymi wspierającymi, jaki ma być.') },
      {
        icon: 'core',
        title: t('{points} Punktów Systemu dziennie', { points: pass.pointsPerDay }),
        text: t('Razem {total} w {days} dni. Gdy jakiegoś dnia nie zagrasz, punkty poczekają na odbiór.', { total: formatNumber(pass.pointsPerDay * pass.days), days: pass.days }),
      },
      monthThing && {
        icon: 'gift',
        title: t('Co miesiąc coś wyjątkowego'),
        text: monthThing.until
          ? t('Przedmiot, którego nie ma w Sklepie. Zostaje z Tobą na zawsze. Do {date} {thing}, a od {from} kolejny.', { date: day(monthThing.until - 1), thing: thingName(monthThing.item), from: day(monthThing.until) })
          : t('Przedmiot, którego nie ma w Sklepie. Zostaje z Tobą na zawsze. Teraz {thing}.', { thing: thingName(monthThing.item) }),
      },
    ];
    return about(
      h('p', { class: 'insight-lead', text: tied(t('Wspierasz Insight i masz wpływ na to, co w nim powstaje. Działa na całym koncie, u każdej Twojej postaci.')) }),
      [...gains.filter(Boolean).map((gain) => h('li', { class: 'insight-row' }, mark(gain.icon), h('div', { class: 'insight-row-text' }, h('strong', { text: tied(gain.title) }), h('p', { class: 'muted', text: tied(gain.text) })))), thingShown(monthThing)].filter(Boolean),
    );
  }

  // The thing of now on the character's own portrait, with its words: what one gets,
  // seen before it is paid for.
  function thingShown(monthThing) {
    const item = monthThing && itemOf(monthThing.item);
    if (!item || !state.character) return null;
    return h('li', { class: 'insight-row insight-row--skin' }, thingArt(item), h('div', { class: 'insight-row-text' }, h('strong', { text: tied(item.name) }), item.description && h('p', { class: 'muted', text: tied(item.description) })));
  }

  const check = (id, label) => {
    const box = h('input', {
      type: 'checkbox',
      id: `insight-${id}`,
      class: 'points-check-box',
      checked: ticks[id],
      onChange: () => {
        ticks[id] = box.checked;
        render();
      },
    });
    return h('label', { class: 'points-check', for: box.id }, box, label);
  };

  // The ways of paying: where nothing can be bought (the test version), those
  // of the browser are shown all the same; in the app only its own.
  function waysHere() {
    const inApp = here === 'play' || (here === null && inPlayApp());
    if (inApp) return [{ id: 'monthly', name: t('Co miesiąc'), text: t('Odnawia się samo, a zrezygnujesz, kiedy zechcesz.'), means: 'Google Play' }];
    const all = [
      { id: 'monthly', name: t('Co {days} dni', { days: pass.days }), text: t('Odnawia się samo, a zrezygnujesz, kiedy zechcesz.'), means: t('Karta, Apple Pay, Google Pay') },
      { id: 'once', name: t('Tylko {days} dni', { days: pass.days }), text: t('Bez odnawiania, potem możesz kupić znowu.'), means: t('BLIK, karta') },
    ];
    const given = here === 'web' ? pass.pay.web.ways : here === 'page' ? pass.pay.app.ways : all.map(({ id }) => id);
    return all.filter(({ id }) => given.includes(id));
  }

  // How to pay, the ticks and the button that says it buys and pays; in their
  // place why it is not sold, where neither way is.
  function buying() {
    const offered = waysHere();
    const blocks = offered.map(({ id }) => pass.blocks[id]);
    const waiting = pass.waiting && waitingCard();
    // Google Play has the purchase already and waits for the money itself.
    if (pass.waiting?.provider === GOOGLE_PLAY) return h('div', { class: 'insight-buy' }, waiting);
    if (blocks.every(Boolean)) {
      // In the app the renewed one is the only one.
      const { code, message } = blocks.at(-1);
      return h('div', { class: 'insight-buy' }, waiting, h('p', { class: 'card points-note', text: tied(code === 'renewals_full' ? t('Autorskiego Wglądu nie można teraz kupić. Zajrzyj tu za jakiś czas.') : message) }));
    }
    const open = offered.filter(({ id }) => !pass.blocks[id]);
    if (open.length === 1 && offered.length === 1) way = open[0].id;
    if (way && !open.some(({ id }) => id === way)) way = null;
    const ready = here && way && Object.values(ticks).every(Boolean);
    const wayCard = (each) =>
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: 'points-pack insight-way',
          'aria-checked': way === each.id,
          disabled: Boolean(pass.blocks[each.id]),
          onClick: () => {
            way = each.id;
            render();
          },
        },
        h('span', { class: 'insight-way-name', text: each.name }),
        h('span', { class: 'insight-way-price', text: priceText(pass) }),
        h('span', { class: 'insight-way-text', text: tied(each.text) }),
        h('span', { class: 'insight-way-means', text: tied(pass.blocks[each.id] ? pass.blocks[each.id].message : each.means) }),
      );
    return h(
      'div',
      { class: 'insight-buy' },
      waiting,
      h('h2', { class: 'section-title', id: 'insight-ways', text: t('Jak chcesz płacić?') }),
      h('div', { class: 'points-packs', role: 'radiogroup', 'aria-labelledby': 'insight-ways' }, offered.map(wayCard)),
      h(
        'div',
        { class: 'points-consents' },
        check('terms', h('span', {}, t('Akceptuję'), ' ', h('a', { href: '/autorski-wglad', 'data-href-en': '/authors-insight', target: '_blank', rel: 'noopener', text: tied(t('Regulamin Autorskiego Wglądu')) }), '.')),
        check('adult', h('span', { text: t('Mam ukończone 18 lat.') })),
        check('now', h('span', { text: tied(t('Chcę, żeby Autorski Wgląd zaczął działać od razu.')) })),
      ),
      retry
        ? h('button', { type: 'button', class: 'button button--system points-buy', text: t('Otwórz Google Play ({price})', { price: priceText(pass) }), onClick: (event) => withButton(event.currentTarget, () => payInPlay(retry, true)) })
        : h('button', { type: 'button', class: 'button button--system points-buy', disabled: !ready, text: tied(t('Kupuję i płacę {price}', { price: priceText(pass) })), onClick: (event) => withButton(event.currentTarget, buy) }),
      !here && h('p', { class: 'card points-note', text: tied(inPlayApp() ? t('Autorski Wgląd kupisz przez Google Play, ale Google Play na tym telefonie teraz nie odpowiada. Zaktualizuj Sklep Play oraz Chrome i uruchom grę ponownie.') : t('Tutaj nie można teraz kupić Autorskiego Wglądu.')) }),
      h('p', { class: 'muted thread-note', text: tied(t('Masz {days} dni na odstąpienie od umowy. Zapłacisz wtedy tylko za dni, w których Autorski Wgląd już działał.', { days: pass.withdrawalDays })) }),
    );
  }

  async function buy() {
    const { orderId, url, sku } = await call('POST', '/api/insight/order', { way, terms: true, adult: true, now: true, ...(here === 'web' && { via: 'web' }) });
    if (here === 'play') {
      keepPlayOrder({ orderId, sku });
      await payInPlay({ orderId, sku }, false);
      return;
    }
    rememberPayment(orderId, PAGE);
    if (url) {
      location.assign(url);
      return;
    }
    pollUntil = 0;
    await load();
  }

  // The window's refusal in words, after the game's sentence, so a player's
  // screenshot says why.
  const why = (error) => [/** @type {any} */ (error)?.name, String(/** @type {any} */ (error)?.message ?? '').slice(0, 160)].filter(Boolean).join(': ');

  // Google Play's window for an order written: its purchase's token to the
  // server, which takes it at Google's word; closed by the player, the order
  // closes; not opened, it is kept once for a second tap.
  async function payInPlay(order, again) {
    let response;
    try {
      response = await buyInPlay(order.sku);
    } catch (error) {
      const closed = /** @type {any} */ (error)?.name === 'AbortError';
      if (!closed && !again) {
        retry = order;
        toast(`${t('Okno zakupu Google Play się nie otworzyło. Stuknij „Otwórz Google Play”.')} (${why(error)})`);
        render();
        return;
      }
      retry = null;
      forgetPlayOrder();
      await call('POST', '/api/payments/cancel', { orderId: order.orderId }).catch(() => {});
      if (!closed) toast(`${t('Okno zakupu Google Play się nie otworzyło. Spróbuj jeszcze raz.')} (${why(error)})`);
      await load();
      return;
    }
    retry = null;
    try {
      const done = await call('POST', '/api/insight/play', { orderId: order.orderId, token: response.details?.purchaseToken });
      await response.complete('success').catch(() => {});
      forgetPlayOrder();
      show(done);
      if (done.state === 'paid') passCame(done.pass);
      else toast(tied(t('Płatność czeka na potwierdzenie Google Play. Autorski Wgląd włączy się sam.')));
    } catch (error) {
      // Paid in Google Play, not taken yet: kept, and given to the server
      // again as the game starts and when this page opens.
      await response.complete('fail').catch(() => {});
      toast(tied(`${t('Zakup jest w Google Play, ale gra jeszcze go nie potwierdziła. Autorski Wgląd włączy się, gdy otworzysz tę stronę ponownie.')} (${/** @type {any} */ (error).message})`));
      await load();
    }
  }

  function waitingCard() {
    const { orderId, provider } = pass.waiting;
    const google = provider === GOOGLE_PLAY;
    return h(
      'div',
      { class: 'card points-waiting', role: 'status' },
      h('p', { class: 'points-waiting-title', text: t('Czekamy na potwierdzenie płatności') }),
      h('p', { class: 'muted', text: tied(google ? t('Autorski Wgląd włączy się tu sam, gdy Google Play potwierdzi zapłatę.') : t('Autorski Wgląd włączy się tu sam, zwykle w kilka sekund po zapłacie.')) }),
      !google &&
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          text: t('Anuluj zamówienie'),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              await call('POST', '/api/payments/cancel', { orderId });
              forgetPayment();
              await load();
            }),
        }),
    );
  }

  // --- After its end: what still waits, and a refund on its way ---

  function leftOver() {
    const { refund, points, until } = pass;
    const ended = pass.state === 'ended' && !pass.renewal;
    const rows = [points.total > 0 && pointsRow(), ...thingRows()].filter(Boolean);
    if (!ended && !refund && rows.length === 0) return null;
    return h(
      'section',
      { class: 'card insight-gold insight-left' },
      ended && [h('p', {}, h('strong', { text: tied(t('Autorski Wgląd skończył się {date}.', { date: day(until) })) }), ' ', tied(t('Rozmowy z autorem możesz dalej czytać.'))), wayRow(TALKS, t('Czytaj rozmowy'))],
      refund &&
        h('p', {
          class: 'muted',
          text: tied(refund.done ? t('Oddaliśmy Ci {amount}.', { amount: formatMoney(refund.back, pass.currency) }) : t('{amount} wraca do Ciebie tą samą drogą, którą przyszła zapłata, zwykle w kilka dni.', { amount: formatMoney(refund.back, pass.currency) })),
        }),
      rows.length > 0 && h('ul', { class: 'insight-rows' }, rows),
    );
  }

  // Its payment did not pass and it does not work any more; it comes back by
  // itself once one does.
  const heldCard = () =>
    h(
      'section',
      { class: 'card insight-gold insight-left' },
      h('p', { text: tied(pass.renewal.provider === GOOGLE_PLAY ? t('Autorski Wgląd czeka na zapłatę, bo ostatnia płatność nie przeszła. Popraw metodę płatności w Google Play, a wróci sam.') : t('Autorski Wgląd czeka na zapłatę, bo ostatnia płatność nie przeszła. Gdy zapłacisz, wróci sam.')) }),
      payLate(),
      stopButton(),
    );

  // The way to pay a late one: Google Play's page, or Stripe's, that one only
  // in a browser.
  function payLate() {
    const { provider, payUrl } = pass.renewal;
    if (provider === GOOGLE_PLAY) return h('a', { class: 'button button--system button--small', href: playPage(), target: '_blank', rel: 'noopener', text: t('Popraw w Google Play') });
    return payUrl && here === 'web' && h('a', { class: 'button button--system button--small', href: payUrl, rel: 'noopener', text: t('Zapłać teraz') });
  }

  // --- Once bought ---

  // After „Działa.”: the next payment, or until when and why no payment comes.
  function untilWords() {
    const { renewal, until, worksUntil, resumesAt } = pass;
    if (renewal && !renewal.stop && renewal.status === 'active') return t('Następna płatność: {date}, {price}.', { date: day(renewal.nextAt), price: renewal.provider === GOOGLE_PLAY ? priceText(pass) : formatMoney(renewal.price, pass.currency) });
    if (renewal && !renewal.stop && renewal.status === 'late') return t('Do {date}. Ostatnia płatność nie przeszła, więc spróbujemy jeszcze raz.', { date: day(worksUntil) });
    if (renewal?.stop === 'quarter') return t('Do {date}. Nie odnowi się i nic nie zapłacisz: gra sprzedała już tyle, ile może w tym kwartale. Znowu kupisz od {next}.', { date: day(until), next: day(resumesAt) });
    if (renewal) return t('Do {date}. Nic więcej nie zapłacisz.', { date: day(until) });
    return t('Do {date}. Potem możesz kupić znowu.', { date: day(until) });
  }

  // The first card: that it works and until when, then the points and the
  // month's thing with their buttons.
  function bought() {
    const { renewal } = pass;
    const late = renewal && !renewal.stop && renewal.status === 'late';
    return about(
      [
        h('p', { class: 'insight-lead insight-works' }, icon('check', { size: 22 }), h('strong', { text: t('Działa.') })),
        h('p', { class: 'insight-next', text: tied(untilWords()) }),
        late && payLate(),
      ],
      [pointsRow(), ...thingRows()],
    );
  }

  function pointsRow() {
    const { today, earlier, total, tomorrow } = pass.points;
    const { renewal } = pass;
    const words = () => {
      if (today > 0) return [t('Punkty Systemu na dziś: {points}.', { points: today }), earlier > 0 && t('Czekają też punkty z {days}, razem {points}.', { days: daysOf(earlier), points: formatNumber(total) })];
      if (total > 0) return [t('Punkty Systemu do odebrania: {points}.', { points: formatNumber(total) }), t('Czekają punkty z {days}.', { days: daysOf(earlier) })];
      if (renewal?.status === 'late') return [t('Kolejne Punkty Systemu przyjdą po zapłacie.'), null];
      if (tomorrow) return [t('Punkty Systemu na dziś odebrane.'), t('Jutro przyjdzie kolejne {points}.', { points: pass.pointsPerDay })];
      return [t('Punkty Systemu na dziś odebrane.'), renewal?.status === 'active' && !renewal.stop && t('Kolejne przyjdą z następną płatnością.')];
    };
    const [title, text] = words();
    return h(
      'li',
      { class: 'insight-row insight-row--act' },
      mark('core'),
      h('div', { class: 'insight-row-text' }, h('strong', { text: tied(title) }), text && h('p', { class: 'muted', text: tied(text) })),
      total > 0 && h('button', { type: 'button', class: 'button button--system button--small', text: t('Odbierz {points}', { points: formatNumber(total) }), onClick: act('claim', {}, ({ claimed }) => t('Dodano {points}.', { points: systemPoints(claimed) })) }),
    );
  }

  // A thing on the character's own portrait, as in the Sklep Systemu; an outfit of
  // another class is not put on it.
  const otherClass = (item, character) => Boolean(item?.kind === 'outfit' && item.classId && item.classId !== character.classId);
  function thingArt(item) {
    const { character } = state;
    const { frame, background, aura, pet } = character.cosmetics;
    const look = characterLook(character);
    return portraitBox(item?.kind === 'outfit' && !otherClass(item, character) ? { ...look, outfit: item.id } : look, { frame, background, aura, pet, ...(item && ['frame', 'background', 'aura', 'pet'].includes(item.kind) && { [item.kind]: item.id }) }, 'insight-skin', WHOLE_FIGURE);
  }

  // The months' things: the one there is now, with the day the next comes, and those
  // of before that this character has not taken, each on its own portrait as in the
  // Sklep Systemu.
  function thingRows() {
    const { character } = state;
    return pass.things.map(({ item: id, worn }) => {
      const item = itemOf(id);
      const other = otherClass(item, character);
      return h(
        'li',
        { class: 'insight-row insight-row--skin' },
        thingArt(item),
        h(
          'div',
          { class: 'insight-row-text' },
          h('strong', { text: tied(item?.name ?? '') }),
          id === pass.monthThing?.item && pass.monthThing.until && h('p', { class: 'muted', text: tied(t('Od {date} kolejny przedmiot.', { date: day(pass.monthThing.until) })) }),
          other
            ? h('p', { class: 'muted', text: t('To rzecz dla innej klasy. Założy ją inna Twoja postać.') })
            : worn
              ? h('span', { class: 'chip chip--success', text: t('W użyciu') })
              : h('button', { type: 'button', class: 'button button--system button--small', text: t('Załóż'), onClick: act('wear', { id }, () => t('Założono: {name}.', { name: item?.name ?? '' })) }),
        ),
      );
    });
  }

  // The ways to the talks and the votes, with what is new there, and quietly
  // under them the way out.
  function ways() {
    const { answers, votes, talks, toVote } = pass.news;
    // The dot stays by the name's last word.
    const named = (name, fresh) => {
      const words = name.split(' ');
      const last = words.pop();
      return [words.map((word) => `${word} `), h('span', { class: 'insight-last' }, last, fresh && h('span', { class: 'community-dot', 'aria-hidden': 'true' }))];
    };
    const square = ({ id, name, note, fresh, hash, art }) =>
      h(
        'a',
        { class: 'combat-door', href: hash },
        h('span', { class: 'combat-door-scene' }, h('img', { class: `combat-door-art insight-door-art--${id}`, src: art, alt: '', decoding: 'async', draggable: 'false' })),
        h('span', { class: 'combat-door-name' }, named(tied(name), fresh)),
        note && h('span', { class: 'combat-door-level combat-door-note', text: note }),
      );
    const tiles = [
      { id: 'talks', name: t('Rozmowy z autorem'), hash: TALKS, art: squareArt('hermit-scroll'), fresh: talks, note: answers > 0 ? countOf(answers, 'nowa odpowiedź', 'nowe odpowiedzi', 'nowych odpowiedzi') : null },
      { id: 'votes', name: t('Głosowania'), hash: VOTES, art: '/art/places/wanted-board.png', fresh: toVote, note: votes > 0 ? countOf(votes, 'otwarte', 'otwarte', 'otwartych') : null },
    ];
    return h('div', { class: 'insight-ways' }, h('nav', { class: 'combat-doors', 'aria-label': t('Autorski Wgląd') }, h('div', { class: 'combat-doors-row' }, tiles.map(square))), wayOut());
  }

  const quiet = (text, onClick) => h('button', { type: 'button', class: 'quiet-button', text: tied(text), onClick });
  const note = (text) => h('p', { class: 'muted thread-note', text: tied(text) });
  const stopButton = () => quiet(t('Zrezygnuj z odnawiania'), act('stop', {}, () => t('Odnawianie wyłączone. Nic więcej nie zapłacisz.')));

  function wayOut() {
    const { renewal, until, withdrawal } = pass;
    const renews = renewal && !renewal.stop && renewal.status !== 'ending' && renewal.status !== 'ended';
    const late = renews && renewal.status === 'late';
    // Ended by the player, here or in Google Play, and not for good: Google
    // Play turns it back on itself, till the paid days end.
    const again = renewal?.status === 'ending' && (renewal.stop === 'player' || !renewal.stop);
    const inPlay = again && renewal.provider === GOOGLE_PLAY;
    // In the app nothing is paid but through Google Play.
    const inGame = renewal?.resumable && !inPlayApp();
    return h(
      'div',
      { class: 'insight-resign' },
      renews && [stopButton(), note(late ? t('Po rezygnacji Autorski Wgląd skończy się od razu, bo opłacone dni minęły. Punkty i skórki zostają.') : t('Po rezygnacji wszystko działa do {date}, a punkty i skórki zostają.', { date: day(until) }))],
      inGame && quiet(t('Wznów odnawianie'), act('resume', {}, () => t('Odnawianie włączone.'))),
      inPlay && h('a', { class: 'quiet-button', href: playPage(), target: '_blank', rel: 'noopener', text: t('Wznów w Google Play') }),
      (inGame || inPlay) && note(t('Bez odnawiania wszystko działa do {date}, a punkty i skórki zostają.', { date: day(until) })),
      withdrawal && [quiet(t('Odstąp od umowy'), withdraw), note(t('Możesz to zrobić do {date}. Zapłacisz tylko za dni, w których Autorski Wgląd już działał.', { date: day(withdrawal.ends - 1) }))],
    );
  }

  // Given back within the days: the money for the days left, through the
  // gateway it was paid through (its words name no other way of paying).
  async function withdraw(event) {
    const button = event.currentTarget;
    const { used, back, provider } = pass.withdrawal;
    const values = { used: daysOf(used), amount: formatMoney(back, pass.currency) };
    const sure = await confirmAction({
      title: t('Odstąpić od umowy?'),
      text: [
        t('Autorski Wgląd skończy się od razu.'),
        provider === GOOGLE_PLAY
          ? t('Zapłacisz za {used}, a pieniądze za resztę, około {amount}, odda Google Play, zwykle w kilka dni.', values)
          : t('Zapłacisz za {used}, a {amount} wróci na kartę albo konto, z którego płacisz, zwykle w kilka dni.', values),
        pass.things.length > 0 ? t('Punkty z tych dni zostają, a rzecz miesiąca zniknie.') : t('Punkty z tych dni zostają.'),
      ]
        .map(tied)
        .join(' '),
      confirmLabel: t('Odstępuję od umowy'),
    });
    if (!sure) return;
    await withButton(button, async () => {
      try {
        show(await call('POST', '/api/insight/withdraw', { used }));
        toast(t('Umowa rozwiązana. Pieniądze wrócą w kilka dni.'));
      } catch (error) {
        // Another day has begun since: the page with the new sum.
        await load();
        throw error;
      }
    });
  }

  // On the test version, where nothing is bought: the page as it is before the
  // purchase, once bought and after the end.
  const testStates = () =>
    h(
      'div',
      { class: 'insight-test' },
      h('p', { class: 'muted', text: t('Wersja testowa: pokaż tę stronę') }),
      [
        ['new', t('przed zakupem')],
        ['active', t('po zakupie')],
        ['ended', t('po końcu')],
      ].map(([to, name]) => h('button', { type: 'button', class: 'button button--world button--small', text: name, onClick: (event) => withButton(event.currentTarget, async () => show(await call('POST', '/api/test/insight', { state: to }))) })),
    );

  // A purchase Google Play has that the server did not take yet (the app closed
  // in the middle of one), given to it as the page opens.
  async function finishPlay() {
    if (here !== 'play' || (pass?.state === 'active' && !playOrder())) return;
    const { pass: came } = await settlePlayPurchases();
    if (!came) return;
    // The page tells of one it waited for itself.
    const waited = Boolean(pass?.waiting);
    await load();
    if (!waited) passCame(pass);
  }

  // Back from Google Play's page or the bank's, where he may have changed it;
  // also where the page could not be read as it opened.
  let opening = true;
  const onVisible = () => {
    if (document.visibilityState !== 'visible' || opening || !container.isConnected) return;
    pollUntil = 0;
    load({ quiet: true });
  };
  document.addEventListener('visibilitychange', onVisible);

  render();
  takeLeftPayment()
    .finally(load)
    .then(() => {
      opening = false;
      return finishPlay();
    });
  return {
    update: () => {
      if (container.isConnected) render();
    },
    unmount: () => {
      clearTimeout(poll);
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}

// --- Names -------------------------------------------------------------------

const itemOf = (id) => state.content.cosmetics.items.find((item) => item.id === id) ?? null;
// A thing's name inside a sentence: with a small letter in Polish.
const thingName = (id) => {
  const name = itemOf(id)?.name ?? '';
  return language() === 'pl' ? name.charAt(0).toLocaleLowerCase('pl') + name.slice(1) : name;
};
