// Whether the game's service account may read Google Play's orders yet,
// and if not, how far it gets (the author's test purchases since 1.12.2026
// come back with Google's 401 "The current user has insufficient
// permissions to perform the requested operation"; the author asked for a
// deep check on 9.12.2026). It logs in as the server does
// (src/server/google-play.js) and asks Google, only reading:
//   - the app's products (inappproducts.list, oneTimeProducts.list): any
//     answer but 401 or 403 means the account sees the app at all ("View
//     app information");
//   - a purchase and an order with made-up ids (purchases.products.get,
//     purchases.productsv2, orders.get): Google's "not found" or "invalid"
//     means the account may read orders and the id is simply unknown;
//   - the voided purchases of the last day (purchases.voidedpurchases.list,
//     "View financial data"): 200 when it may;
//   - the voided purchases of an app that does not exist, to show what
//     Google answers for an app the account cannot see;
//   - the subscription of „Autorski Wgląd” (monetization.subscriptions.get),
//     as the author set it up in Play Console, and what of it the game needs
//     otherwise (data/insight.json, src/server/google-play.js): one base plan,
//     as the app buys the first it finds, active, renewed every month, at the
//     game's price, and sold in the EU as a service, not as digital content,
//     whose buyer would lose the 14 days.
// The repository is public, so it prints neither the key nor the account's
// address: only the address's fingerprint (the first 12 hex digits of its
// SHA-256) to compare with the address in Play Console, and Google's words
// with addresses and long numbers left out.
// Run by .github/workflows/play-check.yml with the GitHub secret
// GOOGLE_PLAY_SERVICE_ACCOUNT, or by hand with that variable set.
//
//   node tools/play-check.mjs

import { createHash } from 'node:crypto';
import insight from '../data/insight.json' with { type: 'json' };
import payments from '../data/payments.json' with { type: 'json' };
import { accessToken, serviceAccount } from '../src/server/google-play.js';

const env = { GOOGLE_PLAY_SERVICE_ACCOUNT: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT ?? '' };
const account = serviceAccount(env);
if (!account) {
  console.log('No usable service account in GOOGLE_PLAY_SERVICE_ACCOUNT.');
  process.exit(1);
}
const app = payments.play.package;
const product = payments.packs[0]?.playId;
const fingerprint = createHash('sha256').update(account.client_email.trim().toLowerCase()).digest('hex').slice(0, 12);
console.log(`account: a service account ${account.client_email.endsWith('.iam.gserviceaccount.com') ? 'of Google Cloud' : 'with an unusual address'}, fingerprint ${fingerprint}`);
console.log(`app: ${app}, product: ${product}`);

// Google's words without addresses and long numbers (project numbers).
const plain = (text) =>
  String(text ?? '')
    .replace(/[\w.+-]+@[\w.-]+/g, '<address>')
    .replace(/\d{6,}/g, '<number>')
    .slice(0, 220);

let token;
try {
  token = await accessToken(env);
  console.log('login: OK (Google gave an access token)');
} catch (error) {
  console.log(`login: FAILED (${plain(error.message)})`);
  process.exit(1);
}

try {
  const info = await fetch(`https://oauth2.googleapis.com/tokeninfo?${new URLSearchParams({ access_token: token })}`);
  const about = await info.json().catch(() => null);
  console.log(`token scope: ${info.ok ? plain(about?.scope) : `not read (${info.status})`}`);
} catch (error) {
  console.log(`token scope: not read (${plain(error.message)})`);
}

const root = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
// One question: its HTTP status, Google's reason and words, and whether it
// counts as access: `allowed` the statuses that do; with `json`, only
// Google's own JSON answer counts (a wrong address gives a bare 404 too).
async function ask(label, url, allowed, json = false) {
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const answer = await response.json().catch(() => null);
    const reason = answer?.error?.errors?.[0]?.reason ?? answer?.error?.status ?? '';
    const words = answer?.error?.message ? ` – ${plain(answer.error.message)}` : '';
    const ok = allowed.includes(response.status) && (!json || Boolean(answer));
    console.log(`${label}: ${response.status}${reason ? ` ${reason}` : ''}${words} → ${ok ? 'ACCESS OK' : 'NO ACCESS'}`);
    return { status: response.status, ok, answer };
  } catch (error) {
    console.log(`${label}: no answer (${plain(error.message)}) → NO ACCESS`);
    return { status: 0, ok: false };
  }
}

const base = `${root}/${encodeURIComponent(app)}`;
const day = `startTime=${Date.now() - 86400000}`;
const seesProducts = await ask('app information: in-app products', `${base}/inappproducts?maxResults=1`, [200, 400], true);
const seesOneTime = await ask('app information: one-time products', `${base}/oneTimeProducts?pageSize=1`, [200, 400], true);
const purchase = await ask('orders: a purchase with a made-up token', `${base}/purchases/products/${encodeURIComponent(product)}/tokens/play-check-made-up-token`, [400, 404, 410], true);
const purchaseV2 = await ask('orders: the same purchase, second version', `${base}/purchases/productsv2/tokens/play-check-made-up-token`, [400, 404, 410], true);
const order = await ask('orders: an order with a made-up id', `${base}/orders/GPA.0000-0000-0000-00000`, [400, 404], true);
const voided = await ask('financial data: voided purchases of the last day', `${base}/purchases/voidedpurchases?maxResults=1&${day}`, [200]);
const stranger = await ask('for comparison, an app that does not exist', `${root}/${encodeURIComponent(`${app}.nonexistent.check`)}/purchases/voidedpurchases?maxResults=1&${day}`, []);

const { ok: known, answer: pass } = await ask(`the subscription ${insight.playId}`, `${base}/subscriptions/${encodeURIComponent(insight.playId)}`, [200]);
if (known) {
  const plans = pass.basePlans ?? [];
  const wrong = [];
  const needs = (what, is, wanted) => {
    console.log(`  ${what}: ${is ?? 'not set'}`);
    if (!wanted) wrong.push(what);
  };
  needs('base plans', plans.length, plans.length === 1);
  for (const plan of plans) {
    const type = plan.autoRenewingBasePlanType;
    const price = plan.regionalConfigs?.find((region) => region.regionCode === 'PL')?.price;
    const grosze = price && Number(price.units ?? 0) * 100 + Math.round(Number(price.nanos ?? 0) / 1e7);
    needs('state', plan.state, plan.state === 'ACTIVE');
    needs('renewed every', type?.billingPeriodDuration ?? 'no renewal', type?.billingPeriodDuration === 'P1M');
    needs('days of grace', type?.gracePeriodDuration, true);
    needs('price in Poland', price && `${grosze} grosze ${price.currencyCode}`, grosze === insight.price && price.currencyCode === insight.currency);
  }
  const right = pass.taxAndComplianceSettings?.eeaWithdrawalRightType;
  needs('sold in the EU as', right, /SERVICE/.test(right ?? ''));
  console.log(wrong.length > 0 ? `READING: the subscription is not as the game needs it: ${wrong.join(', ')}.` : 'READING: the subscription is as the game needs it.');
}

const sees = seesProducts.ok || seesOneTime.ok;
const reads = purchase.ok && voided.ok;
if (reads) console.log('READING: the account reads the orders; the payments can work.');
else if (sees) console.log('READING: the account sees the app but not its orders: its financial permissions are missing or not active yet.');
else console.log("READING: the account does not see the app at all, as if it were not an active user of the developer account that owns the app, or had no access to this app.");
if (!voided.ok && stranger.status === voided.status) console.log('READING: Google answers the same for an app that does not exist.');
console.log(purchase.ok && voided.ok && purchaseV2.ok && order.ok ? 'RESULT: ACCESS OK' : reads ? 'RESULT: ACCESS OK (orders), some newer calls refused' : 'RESULT: NO ACCESS');
