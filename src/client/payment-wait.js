// The payment the player went to make on the gateway's page, kept in this tab
// for his way back to the page of the game that sells (screens/shop-points.js
// and others): the order, when he went, and the page that waits for it.

import { t } from './i18n.js';
import { call } from './state.js';
import { toast } from './ui.js';

const WAITING_KEY = 'insight-payment';
const AN_HOUR = 60 * 60 * 1000;

export function rememberPayment(orderId, page) {
  try {
    sessionStorage.setItem(WAITING_KEY, JSON.stringify({ orderId, page, at: Date.now() }));
  } catch {}
}
export function forgetPayment() {
  try {
    sessionStorage.removeItem(WAITING_KEY);
  } catch {}
}
const kept = () => {
  try {
    return JSON.parse(sessionStorage.getItem(WAITING_KEY) ?? 'null');
  } catch {
    return null;
  }
};

// The page of a player who comes back from paying in this tab, within the
// hour, or null: the game then opens it once (app.js), wherever on the game's
// address the gateway sends the player.
export function takePaymentReturn() {
  const back = kept();
  forgetPayment();
  return back && Date.now() - back.at < AN_HOUR ? (back.page ?? '#/sklep/punkty') : null;
}

// Back from Stripe's page without paying (the server's way back marks it
// "platnosc=przerwana", payments.js): the mark taken off the address, and the
// order the player went to pay closed at once, so it holds no limit.
export async function takeLeftPayment() {
  const where = globalThis.location;
  const params = new URLSearchParams(where?.search ?? '');
  if (params.get('platnosc') !== 'przerwana') return;
  params.delete('platnosc');
  const query = params.toString();
  globalThis.history?.replaceState(null, '', `${where.pathname}${query ? `?${query}` : ''}${where.hash}`);
  const orderId = kept()?.orderId;
  forgetPayment();
  if (!orderId) return;
  await call('POST', '/api/payments/cancel', { orderId }).catch(() => {});
  toast(t('Płatność przerwana. Zamówienie anulowane.'));
}
