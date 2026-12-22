// The screenshots of the game's card in the App Store
// (tools/app-store-screens.mjs), against a stand-in for Apple that puts into
// its answers what must never reach the public log.

import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';

import { run } from '../tools/app-store-screens.mjs';
import { IDENTIFIER } from '../tools/app-store.mjs';

const ENV = { ASC_KEY_ID: 'MAIN234567', ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa', ASC_KEY_P8: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const NAME = 'Imię Nazwisko';
const NAMES = ['1-walka', '2-postac', '3-mapa'];
const md5 = (file) => createHash('md5').update(file).digest('hex');

describe('The screenshots of the game’s card', () => {
  let apple;
  let server;
  let url;
  let folder;
  let files;
  const printed = [];
  // A picture as it stands at Apple.
  const shot = (more) => ({ id: `SHOT${(apple.count += 1)}`, fileName: 'x.png', fileSize: 1, sourceFileChecksum: null, state: 'COMPLETE', ...more });
  const view = (one) => ({ type: 'appScreenshots', id: one.id, attributes: { fileName: one.fileName, fileSize: one.fileSize, sourceFileChecksum: apple.quiet ? null : one.sourceFileChecksum, note: NAME, assetDeliveryState: { state: one.state, errors: one.state === 'FAILED' ? [{ code: 'IMAGE_INCORRECT_DIMENSIONS', description: NAME }, { code: NAME }] : [] } } });
  const reply = (method, pathname, body) => {
    const [, , kind, id, rest, last] = pathname.split('/').map(decodeURIComponent);
    const data = body?.data;
    if (method !== 'GET') apple.sent.push(`${method} ${kind}${rest ? `/${rest}` : ''}`);
    const set = () => apple.sets.find((one) => one.id === id);
    const holder = () => apple.sets.find((one) => one.shots.some((each) => each.id === id));
    switch (`${method} ${kind}${rest ? `/${rest}` : ''}`) {
      case 'GET apps':
        return { data: [{ type: 'apps', id: 'APP1', attributes: { bundleId: IDENTIFIER } }] };
      case 'GET apps/appStoreVersions':
        return { data: [{ type: 'appStoreVersions', id: 'VERSION1', attributes: { appVersionState: apple.state } }] };
      case 'GET appStoreVersions/appStoreVersionLocalizations':
        return { data: apple.locales.map((locale) => ({ type: 'appStoreVersionLocalizations', id: `TEXT-${locale}`, attributes: { locale, note: NAME } })) };
      case 'GET appStoreVersionLocalizations/appScreenshotSets':
        return { data: apple.sets.filter((one) => one.text === id).map((one) => ({ type: 'appScreenshotSets', id: one.id, attributes: { screenshotDisplayType: one.type } })) };
      case 'POST appScreenshotSets': {
        const text = data.relationships.appStoreVersionLocalization.data.id;
        const made = { id: `SET-${text}`, text, type: data.attributes.screenshotDisplayType, shots: [] };
        assert.ok(!apple.sets.some((one) => one.text === text && one.type === made.type), 'a set made twice');
        apple.sets.push(made);
        return { data: { type: 'appScreenshotSets', id: made.id, attributes: {} } };
      }
      case 'GET appScreenshotSets/appScreenshots':
        // Looked through one look after it was sent.
        for (const one of set().shots) if (one.state === 'UPLOAD_COMPLETE' && (one.looks = (one.looks ?? 0) + 1) > 1) one.state = apple.fails?.test(one.fileName) ? 'FAILED' : 'COMPLETE';
        return { data: set().shots.map(view) };
      case 'POST appScreenshots': {
        const to = apple.sets.find((one) => one.id === data.relationships.appScreenshotSet.data.id);
        if (to.shots.length >= 10) return null;
        const one = shot({ ...data.attributes, state: 'AWAITING_UPLOAD', got: Buffer.alloc(data.attributes.fileSize) });
        to.shots.push(one);
        const half = Math.ceil(one.fileSize / 2);
        const uploadOperations = [[0, half], [half, one.fileSize - half]].map(([offset, length]) => ({ method: 'PUT', url: `${url}/upload/${one.id}/${offset}`, offset, length: apple.short ? length - 1 : length, requestHeaders: [{ name: 'X-Part', value: '1' }] }));
        return { data: { type: 'appScreenshots', id: one.id, attributes: { uploadOperations } } };
      }
      case 'PATCH appScreenshots': {
        const one = holder().shots.find((each) => each.id === id);
        assert.equal(data.attributes.uploaded, true);
        assert.equal(md5(one.got), data.attributes.sourceFileChecksum, 'the picture came whole');
        Object.assign(one, { state: 'UPLOAD_COMPLETE', sourceFileChecksum: data.attributes.sourceFileChecksum });
        return { data: view(one) };
      }
      case 'DELETE appScreenshots':
        holder().shots = holder().shots.filter((each) => each.id !== id);
        return {};
      case 'PATCH appScreenshotSets/relationships': {
        assert.equal(last, 'appScreenshots');
        assert.deepEqual(data.map((one) => one.id).sort(), set().shots.map((one) => one.id).sort());
        set().shots = data.map((one) => set().shots.find((each) => each.id === one.id));
        return {};
      }
      default:
        return null;
    }
  };
  before(async () => {
    server = createServer(async (request, response) => {
      const parts = [];
      for await (const part of request) parts.push(part);
      const body = Buffer.concat(parts);
      const { pathname } = new URL(request.url, 'http://apple');
      if (pathname.startsWith('/upload/')) {
        const [, , id, offset] = pathname.split('/');
        assert.equal(request.headers['x-part'], '1');
        assert.equal(request.headers.authorization, undefined, 'the pass is not for the place of the pictures');
        body.copy(apple.sets.flatMap((one) => one.shots).find((one) => one.id === id).got, Number(offset));
        return response.writeHead(200).end();
      }
      apple.asked.push(`${request.method} ${pathname}`);
      const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
      const answer = reply(request.method, pathname, body.length ? JSON.parse(body) : undefined);
      if (!answer) return send(409, { errors: [{ code: 'ENTITY_ERROR', title: NAME }] });
      return Object.keys(answer).length ? send(200, answer) : response.writeHead(204).end();
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${server.address().port}`;
  });
  beforeEach(() => {
    apple = { sent: [], asked: [], sets: [], count: 0, locales: ['en-US', 'pl'], state: 'PREPARE_FOR_SUBMISSION', fails: null, quiet: false, short: false };
    folder = mkdtempSync(join(tmpdir(), 'screens-'));
    files = {};
    for (const language of ['pl', 'en']) for (const name of NAMES) writeFileSync(join(folder, `${language}-${name}.png`), (files[`${language}-${name}`] = randomBytes(1001)));
    writeFileSync(join(folder, 'README.md'), 'not a picture');
  });
  const clean = () => rmSync(folder, { recursive: true });
  after(() => {
    server.close();
    for (const value of [NAME, 'VERSION1', 'APP1', 'SHOT', 'TEXT-', ...Object.values(ENV).flatMap((one) => one.split('\n').filter((line) => line && !line.startsWith('-----')))]) assert.ok(!printed.join('\n').includes(value), 'something of Apple’s or of the secrets was printed');
  });
  const job = async (task) => {
    const lines = [];
    const good = await run(task, ENV, { say: (line) => lines.push(line), apple: url, wait: async () => {}, folder });
    printed.push(...lines);
    assert.ok(!apple.asked.some((one) => /submission|release/i.test(one)), 'something was sent to the App Store');
    return { good, text: lines.slice(3).join('\n') };
  };
  const standing = (locale) => apple.sets.find((one) => one.text === `TEXT-${locale}`).shots.map((one) => one.fileName);

  test('„look” tells what is missing; „write” sends it whole and in order, and a second time nothing', async (t) => {
    t.after(clean);
    assert.equal((await job('look')).text, ['zrzuty po angielsku: 0 z 3. Do wysłania: 3, do usunięcia: 0', 'zrzuty po polsku: 0 z 3. Do wysłania: 3, do usunięcia: 0', 'WYNIK: sprawdzone, nic nie zostało zmienione.'].join('\n'));
    assert.deepEqual([apple.sent, apple.sets], [[], []]);
    const first = await job('write');
    assert.ok(first.good, first.text);
    assert.equal(first.text, ['zrzuty po angielsku: wysłane, 3 z 3', 'zrzuty po polsku: wysłane, 3 z 3', 'WYNIK: zrzuty ekranu: gotowe. Do App Store nic nie poszło.'].join('\n'));
    for (const [locale, language] of [['en-US', 'en'], ['pl', 'pl']]) {
      const { type, shots } = apple.sets.find((one) => one.text === `TEXT-${locale}`);
      assert.equal(type, 'APP_IPHONE_67');
      assert.deepEqual(shots.map((one) => [one.fileName, md5(one.got)]), NAMES.map((name) => [`insight-${name}.png`, md5(files[`${language}-${name}`])]));
    }
    // Also where Apple shows no sums of them.
    for (const quiet of [false, true]) {
      Object.assign(apple, { sent: [], quiet });
      assert.ok((await job('write')).good);
      assert.deepEqual(apple.sent, []);
    }
    assert.match((await job('look')).text, /zrzuty po polsku: gotowe, 3 z 3\nWYNIK: sprawdzone, nic nie zostało zmienione\. Wszystko gotowe\.$/);
  });

  test('a changed picture takes the place of the old one, in its order, and one put there by hand stays', async (t) => {
    t.after(clean);
    await job('write');
    const set = apple.sets.find((one) => one.text === 'TEXT-pl');
    set.shots.unshift(shot({ fileName: 'reczny.png' }));
    writeFileSync(join(folder, 'pl-2-postac.png'), randomBytes(500));
    rmSync(join(folder, 'pl-3-mapa.png'));
    writeFileSync(join(folder, 'pl-0-tytul.png'), randomBytes(500));
    apple.sent = [];
    // Without Apple's sums the size tells of the change.
    for (const quiet of [true, false]) {
      apple.quiet = quiet;
      assert.match((await job('look')).text, /zrzuty po polsku: u Apple są też inne, dodane ręcznie: 1\. Nie ruszam ich[^\n]*\nzrzuty po polsku: 1 z 3\. Do wysłania: 2, do usunięcia: 2/);
    }
    assert.deepEqual(apple.sent, []);
    const { good, text } = await job('write');
    assert.equal(good, false);
    assert.match(text, /zrzuty po angielsku: gotowe, 3 z 3\n[^]*zrzuty po polsku: wysłane, 3 z 3/);
    assert.deepEqual(standing('pl'), ['insight-0-tytul.png', 'insight-1-walka.png', 'insight-2-postac.png', 'reczny.png']);
    assert.deepEqual(apple.sent.sort(), ['DELETE appScreenshots', 'DELETE appScreenshots', 'PATCH appScreenshotSets/relationships', 'PATCH appScreenshots', 'PATCH appScreenshots', 'POST appScreenshots', 'POST appScreenshots']);
    // Only out of order.
    set.shots = apple.sets.find((one) => one.text === 'TEXT-pl').shots.reverse();
    assert.match((await job('look')).text, /zrzuty po polsku: 3 z 3\. Do wysłania: 0, do usunięcia: 0, kolejność do poprawienia/);
    apple.sent = [];
    await job('write');
    assert.deepEqual(apple.sent, ['PATCH appScreenshotSets/relationships']);
    assert.deepEqual(standing('pl').slice(0, 3), ['insight-0-tytul.png', 'insight-1-walka.png', 'insight-2-postac.png']);
  });

  test('one refused is told by Apple’s code and sent anew the next time, as is one half-sent', async (t) => {
    t.after(clean);
    apple.fails = /2-postac/;
    const first = await job('write');
    assert.equal(first.good, false);
    assert.match(first.text, /zrzuty po polsku: Apple nie przyjęło: 1\. Kody: IMAGE_INCORRECT_DIMENSIONS, \?\.\nzrzuty po polsku: wysłane nie wszystkie, 2 z 3\nWYNIK: nie wszystko gotowe/);
    apple.fails = null;
    apple.sets[0].shots[0].state = 'AWAITING_UPLOAD';
    assert.ok((await job('write')).good);
    for (const locale of ['en-US', 'pl']) assert.deepEqual(standing(locale), NAMES.map((name) => `insight-${name}.png`));
    // Apple asks for other bytes than there are: nothing is said to be sent.
    writeFileSync(join(folder, 'en-1-walka.png'), randomBytes(700));
    apple.short = true;
    const short = await job('write');
    assert.equal(short.good, false);
    assert.match(short.text, /Przerwane: Apple chce innej wielkości zrzutu, niż mamy\.\nzrzuty po polsku: gotowe/);
  });

  test('without the pictures, the texts or a version to change nothing is done', async (t) => {
    t.after(clean);
    apple.locales = ['en-US'];
    const { good, text } = await job('write');
    assert.equal(good, false);
    assert.match(text, /zrzuty po angielsku: wysłane, 3 z 3\nzrzuty po polsku: Apple nie ma jeszcze tego języka\. Najpierw zadanie texts\./);
    apple.state = 'IN_REVIEW';
    assert.match((await job('write')).text, /Przerwane: Apple nie ma wersji gry, w której można coś zmienić\.\nWYNIK: nie wszystko gotowe/);
    for (const name of NAMES) rmSync(join(folder, `pl-${name}.png`));
    apple.sent = [];
    for (const task of ['look', 'write']) assert.match((await job(task)).text, /^zrzuty: nie ma ich jeszcze w tools\/app-store-screens\. Dojdą, gdy autor je przyjmie\.\n/);
    assert.deepEqual(apple.sent, []);
  });

  test('our own pictures are what Apple takes: eight a language, the same ones, 1290 × 2796 px, without see-through', () => {
    const own = new URL('../tools/app-store-screens/', import.meta.url);
    // They come once the author accepted them.
    const names = existsSync(own) ? readdirSync(own).filter((name) => name.endsWith('.png')) : [];
    const of = (language) => names.filter((name) => name.startsWith(`${language}-`)).map((name) => name.slice(3)).sort();
    assert.deepEqual(of('pl'), of('en'));
    assert.ok([0, 16].includes(names.length));
    for (const name of names) {
      const file = readFileSync(new URL(name, own));
      // PNG's own header: the size, eight bits, and 2 for plain colours.
      assert.deepEqual([file.toString('latin1', 1, 4), file.readUInt32BE(16), file.readUInt32BE(20), file[24], file[25]], ['PNG', 1290, 2796, 8, 2], name);
      assert.ok(file.length < 10_000_000);
    }
  });
});
