// "Kup Punkty Systemu" in the iPhone app (#/sklep/punkty; stage 3): the
// packs with Apple's own prices, the two ticks of every purchase, Apple's
// sheet, and the account's purchases made here, each with the way to ask
// Apple for the money back, as Apple is the seller. A page of its own beside
// shop-points.js, so that nothing of the other ways of paying can show.

import { settleApplePurchases } from '../apple-billing.js';
import { fill, h, icon } from '../dom.js';
import { formatMoney, formatNumber, purchaseLine } from '../format.js';
import { t } from '../i18n.js';
import { SYSTEM_POINTS_ICON } from '../icons.js';
import { storeBuy, storeOffers, storeRefund } from '../native-app.js';
import { systemPoints } from '../quests.js';
import { call, state } from '../state.js';
import { pageHeading, toast, withButton } from '../ui.js';

const STATUS = {
  pending: { text: 'Czeka na zapłatę', kind: '' },
  paid: { text: 'Zapłacony', kind: 'chip--success' },
  refunded: { text: 'Zwrócony', kind: '' },
  failed: { text: 'Nieudany', kind: '' },
  expired: { text: 'Nieopłacony', kind: '' },
};

export function mountShopPointsApp(container) {
  let shop = null;
  let prices = new Map();
  let failure = null;
  let chosen = null;
  let terms = false;
  let adult = false;

  async function load() {
    try {
      const [answer, offers] = await Promise.all([call('GET', '/api/payments'), storeOffers()]);
      shop = answer;
      prices = new Map(offers.map((offer) => [offer.id, offer.price]));
      failure = null;
    } catch (error) {
      failure = error;
    }
    if (container.isConnected) render();
  }

  // What Apple has and the server did not credit yet; also after a purchase.
  async function finish() {
    const { points, failed, limited, elsewhere } = await settleApplePurchases();
    if (points > 0) toast(t('Dodano {points}.', { points: systemPoints(points) }));
    // [Serwery]
    else if (elsewhere) toast(t('Punkty z tego zakupu dostała Twoja postać na drugim serwerze.'));
    // [/Serwery]
    else if (limited) toast(t('To konto wykorzystało już swoje darmowe zakupy próbne.'));
    else if (failed) toast(t('Zakup jest w App Store, ale gra jeszcze go nie potwierdziła. Punkty dojdą same, gdy znów otworzysz grę.'));
  }

  const words = (text) => h('p', { class: 'card points-note', text });

  function render() {
    fill(
      container,
      pageHeading(t('Kup Punkty Systemu')),
      h('p', { class: 'shop-points' }, icon(SYSTEM_POINTS_ICON, { size: 20 }), h('span', { text: t('Punkty Systemu:') }), h('strong', { text: formatNumber(state.character.systemPoints) })),
      failure ? words(failure.message) : shop ? body() : h('p', { class: 'muted', text: t('Wczytywanie…') }),
      h('a', { class: 'button button--world', href: '#/sklep', text: t('Wróć do Sklepu Systemu') }),
    );
  }

  function body() {
    const buying = shop.blocked
      ? words(t('Zakupy na tym koncie są wstrzymane. Napisz do nas, a wyjaśnimy sprawę.'))
      : prices.size === 0
        ? words(t('App Store teraz nie odpowiada. Spróbuj ponownie za chwilę.'))
        : [packs(), consents(), buyButton(), rules()];
    return [buying, history()];
  }

  // Only the packs Apple sells here, at Apple's price for this player.
  function packs() {
    return h(
      'div',
      { class: 'points-packs', role: 'radiogroup', 'aria-label': t('Wybierz pakiet') },
      shop.packs
        .filter((pack) => prices.has(pack.playId))
        .map((pack) =>
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              class: 'points-pack',
              'aria-checked': chosen === pack.id,
              disabled: !pack.available,
              onClick: () => {
                chosen = pack.id;
                render();
              },
            },
            icon(SYSTEM_POINTS_ICON, { size: 28 }),
            h('span', { class: 'points-pack-amount', text: formatNumber(pack.points) }),
            h('span', { class: 'points-pack-unit', text: t('Punktów Systemu') }),
            h('span', { class: 'points-pack-price', text: prices.get(pack.playId) }),
          ),
        ),
    );
  }

  function check(id, checked, label, onChange) {
    const box = h('input', { type: 'checkbox', id, class: 'points-check-box', checked, onChange: () => onChange(box.checked) });
    return h('label', { class: 'points-check', for: id }, box, label);
  }

  function consents() {
    return h(
      'div',
      { class: 'points-consents' },
      check('points-terms', terms, h('span', {}, t('Akceptuję'), ' ', h('a', { href: '/zakupy-iphone', 'data-href-en': '/purchases-iphone', target: '_blank', rel: 'noopener', text: t('Regulamin zakupu Punktów Systemu') }), '.'), (value) => {
        terms = value;
        render();
      }),
      shop.adultOnly &&
        check('points-adult', adult, h('span', { text: t('Mam ukończone 18 lat.') }), (value) => {
          adult = value;
          render();
        }),
    );
  }

  function buyButton() {
    const pack = shop.packs.find((each) => each.id === chosen);
    return h('button', {
      type: 'button',
      class: 'button button--system points-buy',
      disabled: !(pack && pack.available && terms && (adult || !shop.adultOnly)),
      text: pack ? t('Kupuję i płacę {price}', { price: prices.get(pack.playId) }) : t('Wybierz pakiet'),
      onClick: (event) => withButton(event.currentTarget, () => buy(pack)),
    });
  }

  // The order first, then Apple's sheet with the order's mark, then the
  // server's look at the purchase. A sheet closed closes the order, so it
  // holds no limit; one that waits for a parent stays.
  async function buy(pack) {
    const { orderId, sku, mark } = await call('POST', '/api/payments/order', { packId: pack.id, terms: true, adult: true });
    const { transaction, result } = await storeBuy(sku, mark);
    if (transaction) await finish();
    else if (result === 'pending') toast(t('Zakup czeka na zgodę. Punkty dojdą same, gdy App Store go potwierdzi.'));
    else {
      await call('POST', '/api/payments/cancel', { orderId }).catch(() => {});
      if (result !== 'cancelled') toast(t('App Store teraz nie odpowiada. Spróbuj ponownie za chwilę.'));
    }
    await load();
  }

  function rules() {
    return h(
      'ul',
      { class: 'points-rules muted' },
      h('li', { text: t('Sprzedaje i pobiera zapłatę Apple, z Twojego Konta Apple.') }),
      h('li', { text: t('Punkty trafiają do tej postaci zaraz po potwierdzeniu płatności.') }),
      h('li', { text: t('O zwrot pieniędzy poprosisz Apple przyciskiem przy zakupie. Po zwrocie gra zabiera kupione punkty.') }),
      shop.monthlyLimit !== null && h('li', { text: t('Limit zakupów: {limit} na {days} dni. Zostało: {left}.', { limit: formatMoney(shop.monthlyLimit, shop.currency), days: shop.limitDays, left: formatMoney(Math.max(0, shop.monthlyLimit - shop.spent), shop.currency) }) }),
    );
  }

  function history() {
    if (shop.purchases.length === 0) return null;
    return h(
      'section',
      { class: 'points-history' },
      h('h2', { class: 'section-title', text: t('Twoje zakupy') }),
      h(
        'ul',
        { class: 'points-history-list' },
        shop.purchases.map((purchase) => {
          const status = STATUS[purchase.status] ?? { text: purchase.status, kind: '' };
          return h(
            'li',
            { class: 'card points-history-row' },
            h('div', { class: 'points-history-text' }, h('strong', { text: systemPoints(purchase.points) }), h('span', { class: 'muted', text: purchaseLine(purchase) })),
            h('span', { class: `chip ${status.kind}`.trim(), text: t(status.text) }),
            purchase.status === 'paid' &&
              purchase.transaction &&
              h('button', { type: 'button', class: 'button button--world button--small', text: t('Poproś o zwrot'), onClick: (event) => withButton(event.currentTarget, () => refund(purchase)) }),
          );
        }),
      ),
    );
  }

  async function refund(purchase) {
    const asked = await storeRefund(purchase.transaction);
    if (asked === 'asked') toast(t('Prośba o zwrot wysłana. Apple odpowie na nią mailem.'));
    else if (asked !== 'cancelled') toast(t('App Store teraz nie odpowiada. Spróbuj ponownie za chwilę.'));
  }

  render();
  load().then(() => finish()).then(load);
  return {
    update: () => {
      if (container.isConnected) render();
    },
  };
}
