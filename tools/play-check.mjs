// Whether the game's service account may read Google Play's orders yet
// (the author's test purchases of 2.12.2026 came back with Google's 401
// "The current user has insufficient permissions to perform the requested
// operation", then were canceled by Google after 5 minutes unconfirmed).
// It logs in as the server does (src/server/google-play.js) and asks:
//   - a purchase with a made-up token (purchases.products.get): 400 or 404
//     means the account may read purchases and the token is simply unknown;
//     401 or 403 means it may not;
//   - the voided purchases of the last day (purchases.voidedpurchases.list,
//     "View financial data"): 200 when it may.
// It prints the account's address and Google's answers, never the key.
// Run by .github/workflows/play-check.yml with the GitHub secret
// GOOGLE_PLAY_SERVICE_ACCOUNT, or by hand with that variable set.
//
//   node tools/play-check.mjs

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
console.log(`account: ${account.client_email}`);
console.log(`app: ${app}, product: ${product}`);

let token;
try {
  token = await accessToken(env);
  console.log('login: OK (Google gave an access token)');
} catch (error) {
  console.log(`login: FAILED (${error.message})`);
  process.exit(1);
}

const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(app)}`;
async function ask(label, path, allowed) {
  const response = await fetch(`${base}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const answer = await response.json().catch(() => null);
  const words = answer?.error?.message ? ` – ${answer.error.message}` : '';
  const ok = allowed.includes(response.status);
  console.log(`${label}: ${response.status}${words} → ${ok ? 'ACCESS OK' : 'NO ACCESS'}`);
  return ok;
}

const purchase = await ask('purchase with a made-up token', `purchases/products/${encodeURIComponent(product)}/tokens/play-check-made-up-token`, [400, 404, 410]);
const voided = await ask('voided purchases of the last day', `purchases/voidedpurchases?maxResults=1&startTime=${Date.now() - 86400000}`, [200]);
console.log(purchase && voided ? 'RESULT: ACCESS OK' : 'RESULT: NO ACCESS');
