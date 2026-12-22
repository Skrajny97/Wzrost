// The screenshots of the game's card in the App Store, by the App Store
// Connect key: the pictures of tools/app-store-screens/ ("pl-1-walka.png",
// "en-1-walka.png"), eight a language, in the order of their names. They come
// there only once the author accepted them. Run by
// .github/workflows/app-store.yml.
//
//   node tools/app-store-screens.mjs look    which of them stand at Apple;
//                                            changes nothing
//   node tools/app-store-screens.mjs write   sends the missing ones, takes
//                                            away our old ones and puts them
//                                            in order
//
// Nothing goes to the App Store by it, and a second run changes nothing
// twice. Ours are known at Apple by their name ("insight-1-walka.png"):
// pictures put there by hand are never taken away, only told of. The log is
// public: only our own words, never what Apple has.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { LANGUAGES, Stopped, all, at, fields, link, onItsOwn, opened, patch, sendPart, settled, versionOf } from './app-store.mjs';

const FOLDER = fileURLToPath(new URL('./app-store-screens/', import.meta.url));
// The files' languages, as Apple names them.
const LOCALES = { en: 'en-US', pl: 'pl' };
// Apple's name of the biggest iPhones (6,9 and 6,7 inches): 1290 × 2796 px.
// It makes the pictures of the smaller ones from these.
const SIZE = 'APP_IPHONE_67';
const OURS = 'insight-';
const HAS = ['UPLOAD_COMPLETE', 'COMPLETE'];

const stateOf = (row) => row.attributes?.assetDeliveryState?.state;
const ours = (row) => String(row.attributes?.fileName).startsWith(OURS);
// Apple may show no sum of a picture; then its name and size tell.
const isThe = (row, { name, sum, file }) => HAS.includes(stateOf(row)) && (row.attributes.sourceFileChecksum ? row.attributes.sourceFileChecksum === sum : row.attributes.fileName === name && row.attributes.fileSize === file.length);

function pictures(folder) {
  const found = Object.fromEntries(Object.values(LOCALES).map((locale) => [locale, []]));
  for (const each of existsSync(folder) ? readdirSync(folder).sort() : []) {
    const [, language, rest] = /^(en|pl)-(\d.*\.png)$/.exec(each) ?? [];
    if (!language) continue;
    const file = readFileSync(`${folder}/${each}`);
    found[LOCALES[language]].push({ name: OURS + rest, sum: createHash('md5').update(file).digest('hex'), file });
  }
  return found;
}

async function send(ask, set, { name, sum, file }, wait) {
  const kept = await ask('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName: name, fileSize: file.length }, relationships: { appScreenshotSet: link('appScreenshotSets', set) } } });
  const parts = kept.attributes?.uploadOperations ?? [];
  if (parts.reduce((total, part) => total + part.length, 0) !== file.length) throw new Stopped('Apple chce innej wielkości zrzutu, niż mamy.');
  for (const part of parts) await sendPart(part, file, wait);
  await patch(ask, 'appScreenshots', kept.id, { uploaded: true, sourceFileChecksum: sum });
}

// One language; true when all of ours stand there, in order.
async function language(ask, row, wanted, line, { say, wait, change }) {
  const sets = (await all(ask, at('appStoreVersionLocalizations', row.id, `/appScreenshotSets?${fields('appScreenshotSets', ['screenshotDisplayType'], { limit: '50' })}`))).rows;
  let set = sets.find((one) => one.attributes?.screenshotDisplayType === SIZE)?.id;
  const read = async () => (set ? (await all(ask, at('appScreenshotSets', set, `/appScreenshots?${fields('appScreenshots', ['fileName', 'fileSize', 'sourceFileChecksum', 'assetDeliveryState'], { limit: '50' })}`))).rows : []);
  // The place of each of ours in Apple's list, -1 where it is not there.
  const places = (rows) => wanted.map((one) => rows.findIndex((each) => isThe(each, one)));
  const inOrder = (found) => found.every((place, i) => place === i);

  let rows = await read();
  const before = places(rows);
  const missing = wanted.filter((one, i) => before[i] < 0);
  const old = rows.filter((one, i) => ours(one) && !before.includes(i));
  const others = rows.filter((one) => !ours(one)).length;
  if (others) say(`${line}: u Apple są też inne, dodane ręcznie: ${others}. Nie ruszam ich, można je usunąć w App Store Connect.`);
  if (!missing.length && !old.length && inOrder(before)) {
    say(`${line}: gotowe, ${wanted.length} z ${wanted.length}`);
    return others === 0;
  }
  if (!change) {
    say(`${line}: ${wanted.length - missing.length} z ${wanted.length}. Do wysłania: ${missing.length}, do usunięcia: ${old.length}${missing.length || old.length ? '' : ', kolejność do poprawienia'}`);
    return false;
  }
  if (!set) set = (await ask('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: SIZE }, relationships: { appStoreVersionLocalization: link('appStoreVersionLocalizations', row.id) } } })).id;
  // The old ones first: Apple takes ten at most.
  for (const one of old) await ask('DELETE', at('appScreenshots', one.id));
  for (const one of missing) await send(ask, set, one, wait);

  rows = await settled(read, (now) => places(now).every((place) => place >= 0) && now.every((one) => !ours(one) || ['COMPLETE', 'FAILED'].includes(stateOf(one))), wait);
  const failed = rows.filter((one) => ours(one) && stateOf(one) === 'FAILED');
  const codes = [...new Set(failed.flatMap((one) => (one.attributes.assetDeliveryState.errors ?? []).map(({ code }) => (/^[A-Z][A-Z0-9_.]+$/.test(code) ? code : '?'))))];
  if (failed.length) say(`${line}: Apple nie przyjęło: ${failed.length}. Kody: ${codes.join(', ') || 'brak'}.`);
  const after = places(rows);
  const there = after.filter((place) => place >= 0);
  if (there.length && !inOrder(after)) {
    const rest = rows.map((one, i) => i).filter((i) => !there.includes(i));
    await ask('PATCH', at('appScreenshotSets', set, '/relationships/appScreenshots'), { data: [...there, ...rest].map((place) => ({ type: 'appScreenshots', id: rows[place].id })) });
  }
  const good = there.length === wanted.length;
  const slow = there.filter((place) => stateOf(rows[place]) !== 'COMPLETE').length;
  say(`${line}: ${good ? 'wysłane' : 'wysłane nie wszystkie'}, ${there.length} z ${wanted.length}${slow ? `. Apple przegląda jeszcze: ${slow}` : ''}`);
  return good && others === 0;
}

export const run = (task, env, { folder = FOLDER, ...options }) =>
  opened(task, env, options, async ({ ask, app, part, say, wait, change }) => {
    const wanted = pictures(folder);
    const what = 'zrzuty ekranu';
    if (Object.values(wanted).some((one) => one.length === 0)) {
      say('zrzuty: nie ma ich jeszcze w tools/app-store-screens. Dojdą, gdy autor je przyjmie.');
      return { good: false, what };
    }
    const rows = await part(async () => (await all(ask, at('appStoreVersions', (await versionOf(ask, app)).id, `/appStoreVersionLocalizations?${fields('appStoreVersionLocalizations', ['locale'], { limit: '200' })}`))).rows);
    let good = Boolean(rows);
    for (const [locale, each] of rows ? Object.entries(wanted) : []) {
      const line = `zrzuty ${LANGUAGES[locale]}`;
      const row = rows.find((one) => one.attributes?.locale === locale);
      if (!row) say(`${line}: Apple nie ma jeszcze tego języka. Najpierw zadanie texts.`);
      good = Boolean(row && (await part(() => language(ask, row, each, line, { say, wait, change })))) && good;
    }
    return { good, what };
  });

await onItsOwn(import.meta.url, run);
