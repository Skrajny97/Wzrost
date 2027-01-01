// The game's page in Google Play: its texts (android/store/texts.json) and
// pictures (android/store/pictures/), read and put there as the game's service
// account (src/server/google-play.js) with the Android Publisher API's edits.
// The author, 1.01.2027: „Jeśli jesteś w stanie to przygotuj i pozamieniaj mi
// w stronie Sklepu Play wszystkie informacje i zdjęcia na nowe”. What goes
// there he has accepted first.
//
//   node tools/play-listing.mjs check
//       what stands there now and whether the account may change it
//   node tools/play-listing.mjs rehearse
//       puts the texts and the pictures into a copy of the page, asks Google
//       whether the copy is right and gives it up: nothing changes
//   node tools/play-listing.mjs write
//       the same and then the copy takes the page's place, once Google has
//       looked at it (hours, at times days)
//
// An edit is a copy of the page: until it is committed nobody sees it. What a
// folder has no pictures of (the icon) stays as it was.
//
// pictures/<pl|en>/<kind>-<name>.(jpg|png), in the order of their names:
// phone, tab7, tab10, promo (the wide one over the page) and icon.
//
// The repository is public, so it prints neither the key nor the account's
// address, nor the author's contact data: only Google's words with addresses
// and long numbers left out.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import payments from '../data/payments.json' with { type: 'json' };
import { accessToken, serviceAccount } from '../src/server/google-play.js';

const what = process.argv[2] ?? 'check';
const env = { GOOGLE_PLAY_SERVICE_ACCOUNT: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT ?? '' };
const FOLDER = fileURLToPath(new URL('../android/store/', import.meta.url));
const LANGUAGES = { 'pl-PL': 'pl', 'en-US': 'en' };
const KINDS = { icon: 'icon', promo: 'featureGraphic', phone: 'phoneScreenshots', tab7: 'sevenInchScreenshots', tab10: 'tenInchScreenshots' };
// Google's limits (the texts' and how many pictures of a kind there may be).
const MOST = { title: 30, shortDescription: 80, fullDescription: 4000, icon: 1, promo: 1, phone: 8, tab7: 8, tab10: 8 };

const { $comment, ...texts } = JSON.parse(readFileSync(`${FOLDER}texts.json`, 'utf8'));
const listings = Object.fromEntries(Object.entries(texts).map(([language, one]) => [language, { ...one, fullDescription: one.fullDescription.join('\n') }]));
const pictures = (language) => {
  const folder = `${FOLDER}pictures/${LANGUAGES[language]}/`;
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => /\.(jpg|png)$/.test(name)) : [];
  return Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, files.filter((name) => name.startsWith(`${kind}-`)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((name) => `${folder}${name}`)]));
};
const wrong = [];
for (const [language, one] of Object.entries(listings)) {
  for (const key of ['title', 'shortDescription', 'fullDescription']) if (!one[key] || one[key].length > MOST[key]) wrong.push(`${language} ${key}: ${one[key]?.length} characters, at most ${MOST[key]}`);
  for (const [kind, files] of Object.entries(pictures(language))) if (files.length > MOST[kind]) wrong.push(`${language} ${kind}: ${files.length} pictures, at most ${MOST[kind]}`);
}
if (wrong.length) {
  console.log(wrong.join('\n'));
  process.exit(1);
}
if (!serviceAccount(env)) {
  console.log('The texts and the pictures fit. No usable service account in GOOGLE_PLAY_SERVICE_ACCOUNT, so Google was not asked.');
  process.exit(what === 'check' ? 0 : 1);
}

const APP = `androidpublisher/v3/applications/${payments.play.package}/edits`;
const plain = (text) =>
  String(text ?? '')
    .replace(/[\w.+-]+@[\w.-]+/g, '<address>')
    .replace(/\d{6,}/g, '<number>')
    .slice(0, 300);
const token = await accessToken(env);
async function ask(method, path, body, type = 'application/json') {
  const upload = Buffer.isBuffer(body);
  const response = await fetch(`https://androidpublisher.googleapis.com/${upload ? 'upload/' : ''}${APP}${path}${upload ? '?uploadType=media' : ''}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': type }) },
    ...(body && { body: upload ? body : JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data, said: plain(data?.error?.message) };
}
// Asks and stops at a refusal.
async function must(name, ...request) {
  const answer = await ask(...request);
  if (!answer.ok) throw new Error(`${name}: ${answer.status} ${answer.said}`);
  return answer.data;
}

async function stands(at) {
  const { listings: there = [] } = await must('listings', 'GET', `${at}/listings`);
  for (const one of there) {
    const counts = [];
    for (const [kind, type] of Object.entries(KINDS)) {
      const { images = [] } = await must(type, 'GET', `${at}/listings/${one.language}/${type}`);
      counts.push(`${kind} ${images.length}`);
    }
    console.log(`  ${one.language}: „${one.title}”, „${one.shortDescription}”, description ${one.fullDescription?.length ?? 0}; ${counts.join(', ')}`);
  }
}

const { id } = await must('a copy of the page', 'POST', '', {});
const at = `/${id}`;
let kept = false;
try {
  console.log('what stands there:');
  await stands(at);
  if (what === 'check') {
    const [language, one] = Object.entries(listings)[0];
    await must('a text written into the copy', 'PUT', `${at}/listings/${language}`, { language, ...one });
    console.log('the account may change it');
  } else {
    for (const [language, one] of Object.entries(listings)) {
      await must(`${language}: the texts`, 'PUT', `${at}/listings/${language}`, { language, ...one });
      for (const [kind, files] of Object.entries(pictures(language))) {
        if (!files.length) continue;
        const place = `${at}/listings/${language}/${KINDS[kind]}`;
        await must(`${language}: the old ${kind}`, 'DELETE', place);
        for (const file of files) {
          const bytes = readFileSync(file);
          const { image } = await must(`${language}: ${file.split('/').at(-1)}`, 'POST', place, bytes, file.endsWith('.png') ? 'image/png' : 'image/jpeg');
          if (image?.sha256 && image.sha256 !== createHash('sha256').update(bytes).digest('hex')) console.log(`  ${file.split('/').at(-1)} came to Google changed`);
        }
        console.log(`  ${language}: ${kind} ${files.length}`);
      }
    }
    await must('Google’s check of the copy', 'POST', `${at}:validate`);
    console.log('the copy is right; in it:');
    await stands(at);
    if (what === 'write') {
      await must('the copy in the page’s place', 'POST', `${at}:commit`);
      kept = true;
      console.log('sent: it takes the page’s place once Google has looked at it');
    }
  }
} catch (failure) {
  console.log(`NOT DONE: ${failure.message}`);
  process.exitCode = 1;
} finally {
  if (!kept) {
    const { status } = await ask('DELETE', at);
    console.log(`the copy given up (${status}): the page stays as it was`);
  }
}
