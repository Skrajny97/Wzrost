// Apple's side of the payments for Punkty Systemu (stage 3): bought in the
// iPhone app only, through Apple, which is the seller there (payments.js
// keeps the ledger, and the limits count these purchases too). The app buys
// a pack for an order of the ledger, whose number goes with the purchase
// (`orderMark`), and gives the server Apple's number of the purchase. What
// the phone says of it is never believed: the server asks Apple about that
// number (App Store Server API), and only Apple's word credits the order.
// So the answer comes straight from Apple, and its signed parts are read
// without checking the signatures again.
//
// The secrets: APPLE_IAP_KEY_ID and APPLE_IAP_KEY_P8 (the In-App Purchase
// key) and ASC_ISSUER_ID (the account's number in App Store Connect). Without
// them the gateway is not ready, as off. APP_STORE_API replaces Apple's two
// addresses for the tests only.

import data from '../../data/payments.json' with { type: 'json' };
import { appleJwt, bundleId } from './apple.js';
import { fromBase64Url } from './encoding.js';

const PRODUCTION = 'https://api.storekit.apple.com';
const SANDBOX = 'https://api.storekit-sandbox.apple.com';
const WAIT_MS = 15000;
export const APP_STORE = 'app-store';

export class AppStoreError extends Error {}

export const appStoreReady = (env = {}) => Boolean(env.APPLE_IAP_KEY_ID && env.APPLE_IAP_KEY_P8 && env.ASC_ISSUER_ID);

// The order's number (24 of 0–9 and a–f) as the UUID Apple keeps with the
// purchase, and back; null for a UUID the game did not make.
export const orderMark = (orderId) => `${orderId}00000000`.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
export function orderOfMark(mark) {
  const plain = String(mark ?? '').replaceAll('-', '').toLowerCase();
  return /^[0-9a-f]{24}0{8}$/.test(plain) ? plain.slice(0, 24) : null;
}

// The claims of one of Apple's signed parts, unchecked: only for parts that
// came from Apple itself, or as a hint to ask Apple about.
export function partOf(signed) {
  try {
    return JSON.parse(new TextDecoder().decode(fromBase64Url(String(signed).split('.')[1])));
  } catch {
    return null;
  }
}

async function ask(env, base, path, now) {
  const seconds = Math.floor(now / 1000);
  const token = await appleJwt(env.APPLE_IAP_KEY_P8, { kid: env.APPLE_IAP_KEY_ID, typ: 'JWT' }, { iss: env.ASC_ISSUER_ID, iat: seconds, exp: seconds + 600, aud: 'appstoreconnect-v1', bid: bundleId(env) });
  const response = await fetch(`${env.APP_STORE_API ? `${env.APP_STORE_API}${base === SANDBOX ? '/sandbox' : ''}` : base}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(WAIT_MS) });
  const answer = await response.json().catch(() => null);
  // 4040010: no such purchase there.
  if (response.status === 404 && answer?.errorCode === 4040010) return null;
  if (!response.ok) throw new AppStoreError(`${response.status} ${answer?.errorCode ?? ''} ${answer?.errorMessage ?? ''}`.trim());
  return answer;
}

// A purchase by Apple's number of it, as Apple has it now, or null when Apple
// has none such for this app. TestFlight and Apple's review buy for free in
// the sandbox, which has numbers of its own, so it is asked when the store is
// silent (Apple's own advice). Throws when Apple does not answer.
export async function applePurchase(env, number, now) {
  if (!/^\d{1,25}$/.test(String(number ?? ''))) return null;
  const path = `/inApps/v1/transactions/${number}`;
  const answer = (await ask(env, PRODUCTION, path, now)) ?? (await ask(env, SANDBOX, path, now));
  const purchase = answer && partOf(answer.signedTransactionInfo);
  if (!purchase) return null;
  const pack = data.packs.find((one) => one.playId === purchase.productId) ?? null;
  if (String(purchase.transactionId) !== String(number) || purchase.bundleId !== bundleId(env) || purchase.type !== 'Consumable' || !pack) return null;
  return {
    number: String(purchase.transactionId),
    pack,
    orderId: orderOfMark(purchase.appAccountToken),
    sandbox: purchase.environment !== 'Production',
    revoked: Number.isFinite(purchase.revocationDate),
    charged: Number.isFinite(purchase.price) ? purchase.price : null,
    currency: typeof purchase.currency === 'string' ? purchase.currency.slice(0, 3) : null,
    storefront: typeof purchase.storefront === 'string' ? purchase.storefront.slice(0, 3) : null,
  };
}

// The gateway for payments.js: an order is only written and marked, as the
// player pays in Apple's sheet. Money back is Apple's to give, never the
// game's.
export const appStoreGateway = {
  ready: appStoreReady,
  create: async ({ orderId, packId }) => ({ ref: null, url: null, sku: data.packs.find((pack) => pack.id === packId)?.playId ?? null, mark: orderMark(orderId) }),
  refund: async () => ({ ok: false, done: false }),
};
