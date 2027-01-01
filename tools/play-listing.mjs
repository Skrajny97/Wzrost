// The game's page in Google Play: its texts and pictures, read and changed as
// the game's service account (src/server/google-play.js) with the Android
// Publisher API's edits. The author, 1.01.2027: „Jeśli jesteś w stanie to
// przygotuj i pozamieniaj mi w stronie Sklepu Play wszystkie informacje i
// zdjęcia na nowe”.
//
//   node tools/play-listing.mjs check
//
// says what stands there now and whether the account may change it. Nothing
// changes: an edit is a copy of the page, and this one is given up, never
// committed.
//
// The repository is public, so it prints neither the key nor the account's
// address, nor the author's contact data: only Google's words with addresses
// and long numbers left out.

import payments from '../data/payments.json' with { type: 'json' };
import { accessToken, serviceAccount } from '../src/server/google-play.js';

const env = { GOOGLE_PLAY_SERVICE_ACCOUNT: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT ?? '' };
if (!serviceAccount(env)) {
  console.log('No usable service account in GOOGLE_PLAY_SERVICE_ACCOUNT.');
  process.exit(1);
}
const BASE = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${payments.play.package}/edits`;
const PICTURES = ['icon', 'featureGraphic', 'phoneScreenshots', 'sevenInchScreenshots', 'tenInchScreenshots'];
const plain = (text) =>
  String(text ?? '')
    .replace(/[\w.+-]+@[\w.-]+/g, '<address>')
    .replace(/\d{6,}/g, '<number>')
    .slice(0, 260);

const token = await accessToken(env);
console.log('login: OK');
async function ask(method, path, body) {
  const response = await fetch(`${BASE}${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data, said: plain(data?.error?.message) };
}

const edit = await ask('POST', '', {});
console.log(`an edit opened: ${edit.status} ${edit.said}`);
if (!edit.ok) process.exit(0);
const at = `/${edit.data.id}`;
try {
  const details = await ask('GET', `${at}/details`);
  console.log(`details: ${details.status} ${details.said} default language ${details.data?.defaultLanguage ?? '?'}`);
  const listings = await ask('GET', `${at}/listings`);
  console.log(`listings: ${listings.status} ${listings.said}`);
  for (const one of listings.data?.listings ?? []) {
    const counts = [];
    for (const kind of PICTURES) {
      const images = await ask('GET', `${at}/listings/${one.language}/${kind}`);
      counts.push(`${kind} ${images.ok ? (images.data?.images ?? []).length : images.status}`);
    }
    console.log(`  ${one.language}: title ${one.title?.length ?? 0}, short ${one.shortDescription?.length ?? 0} „${one.shortDescription ?? ''}”, full ${one.fullDescription?.length ?? 0}, video ${one.video ? 'yes' : 'no'}; ${counts.join(', ')}`);
  }
  // The same words written back into the copy: whether the account may write at all.
  const [first] = listings.data?.listings ?? [];
  if (first) {
    const same = await ask('PUT', `${at}/listings/${first.language}`, first);
    console.log(`the same texts written into the copy: ${same.status} ${same.said}`);
    const valid = await ask('POST', `${at}:validate`);
    console.log(`the copy as Google sees it: ${valid.status} ${valid.said}`);
  }
} finally {
  const gone = await ask('DELETE', at);
  console.log(`the copy given up: ${gone.status} ${gone.said}`);
}
