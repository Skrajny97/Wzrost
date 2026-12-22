// The job that registers the game with Apple (tools/app-store.mjs), against a
// stand-in for Apple that checks the token as Apple does and puts into every
// answer what must never reach the public log.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { generateKeyPairSync, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { IDENTIFIER, readKey, run } from '../tools/app-store.mjs';

const SCRIPT = fileURLToPath(new URL('../tools/app-store.mjs', import.meta.url));
const pair = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = (one) => one.privateKey.export({ type: 'pkcs8', format: 'pem' });
const [main, shop] = [pair(), pair()];
const ENV = {
  ASC_KEY_ID: 'MAIN234567',
  ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa',
  ASC_KEY_P8: pem(main),
  APPLE_IAP_KEY_ID: 'SHOP234567',
  APPLE_IAP_KEY_P8: pem(shop),
};
// Made up, and in every answer of the stand-in.
const SECRET = { seedId: 'TEAM9SEED9', id: 'ROWID12345', name: 'Imię Nazwisko', email: 'ktos@insight.test' };

describe('The job at Apple', () => {
  let apple;
  let server;
  let url;
  const printed = [];

  before(async () => {
    server = createServer(async (request, response) => {
      let body = '';
      for await (const part of request) body += part;
      const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(typeof data === 'string' ? data : JSON.stringify(data));
      const refuse = (status, code) => send(status, { errors: [{ id: SECRET.id, status: String(status), code, title: SECRET.name, detail: `${SECRET.email} ${SECRET.seedId}` }] });
      const [head, claims, proof] = (request.headers.authorization ?? '').replace('Bearer ', '').split('.');
      const { kid, alg } = JSON.parse(Buffer.from(head, 'base64url'));
      const { iss, aud, iat, exp } = JSON.parse(Buffer.from(claims, 'base64url'));
      const signed = verify('sha256', Buffer.from(`${head}.${claims}`), { key: apple.key, dsaEncoding: 'ieee-p1363' }, Buffer.from(proof, 'base64url'));
      const { pathname, searchParams } = new URL(request.url, 'http://apple');
      if (!signed || kid !== apple.kid || alg !== 'ES256' || iss !== ENV.ASC_ISSUER_ID || aud !== 'appstoreconnect-v1' || exp - iat > 1200 || iat * 1000 > Date.now()) {
        apple.asked.push('401');
        return refuse(401, 'NOT_AUTHORIZED');
      }
      apple.asked.push(`${request.method} ${pathname}`);
      if (apple.special?.(request, response, refuse)) return undefined;
      const data = body && JSON.parse(body).data;
      const listed = (row) => ({ type: 'bundleIds', id: row.id, attributes: { ...SECRET, identifier: row.identifier } });
      if (request.method === 'GET' && pathname === '/v1/bundleIds') {
        assert.equal(searchParams.get('filter[identifier]'), IDENTIFIER);
        return send(200, { data: apple.rows.filter((row) => row.identifier.startsWith(IDENTIFIER)).map(listed) });
      }
      if (request.method === 'POST' && pathname === '/v1/bundleIds') {
        apple.sent.push(data);
        if (apple.taken) return refuse(409, 'ENTITY_ERROR.ATTRIBUTE.INVALID');
        const row = { id: SECRET.id, identifier: data.attributes.identifier, on: { IN_APP_PURCHASE: null } };
        apple.rows.push(row);
        return send(201, { data: listed(row) });
      }
      const row = apple.rows.find((one) => pathname === `/v1/bundleIds/${one.id}/bundleIdCapabilities`);
      if (request.method === 'GET' && row) {
        return send(200, { data: Object.entries(row.on).map(([capabilityType, settings]) => ({ type: 'bundleIdCapabilities', id: `${SECRET.id}_${capabilityType}`, attributes: { capabilityType, settings } })) });
      }
      if (request.method === 'POST' && pathname === '/v1/bundleIdCapabilities') {
        apple.sent.push(data);
        const { capabilityType, settings } = data.attributes;
        apple.rows.find((one) => one.id === data.relationships.bundleId.data.id).on[capabilityType] = settings;
        return send(201, { data: { type: 'bundleIdCapabilities', id: SECRET.id, attributes: { capabilityType, settings } } });
      }
      return refuse(404, 'PATH_ERROR');
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${server.address().port}`;
  });
  beforeEach(() => {
    apple = { key: main.publicKey, kid: ENV.ASC_KEY_ID, rows: [], asked: [], sent: [], taken: false, special: null };
  });
  after(() => {
    server.close();
    // Whatever happened above, the public log has none of it.
    const all = printed.join('\n');
    const inside = [...Object.values(SECRET), ...Object.values(ENV).flatMap((value) => value.split('\n').filter((line) => line && !line.startsWith('-----')))];
    for (const value of inside) assert.ok(!all.includes(value), 'a value of the answers or of the secrets was printed');
  });

  const job = async (task, env = {}) => {
    const lines = [];
    const good = await run(task, { ...ENV, ...env }, { say: (words) => lines.push(words), apple: url, wait: async () => {} });
    printed.push(...lines);
    return { good, lines, text: lines.join('\n') };
  };
  const PRIMARY = [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT' }] }];

  test('„check” only looks: nothing there, then what is there', async () => {
    const empty = await job('check');
    assert.deepEqual([empty.good, apple.asked], [true, ['GET /v1/bundleIds']]);
    assert.deepEqual(empty.lines, [
      'ASC_KEY_ID: wygląda dobrze',
      'ASC_ISSUER_ID: wygląda dobrze',
      'ASC_KEY_P8: klucz czytelny',
      'APPLE_IAP_KEY_ID: wygląda dobrze',
      'APPLE_IAP_KEY_P8: klucz czytelny',
      'klucz działa',
      'klucz do zakupów: osobny i czytelny. U Apple sprawdzi się go dopiero po założeniu aplikacji.',
      'identyfikator: nie ma',
      'WYNIK: sprawdzone, nic nie zostało zmienione.',
    ]);
    // A longer identifier, which Apple's filter finds too, is not the game's.
    apple.rows.push({ id: 'OTHER', identifier: `${IDENTIFIER}.other`, on: {} });
    assert.match((await job('check')).text, /identyfikator: nie ma/);
    apple.rows.push({ id: SECRET.id, identifier: IDENTIFIER, on: { IN_APP_PURCHASE: null, APPLE_ID_AUTH: [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT', enabled: false }] }] } });
    const { text } = await job('check');
    assert.match(text, /identyfikator: jest\npowiadomienia: wyłączone\nzakupy: włączone\nlogowanie Apple: włączone, ale nie jako główna aplikacja/);
    assert.deepEqual(apple.sent, []);
  });

  test('„identifier” registers the game and what it needs, and the second time sends nothing', async () => {
    const first = await job('identifier');
    assert.ok(first.good);
    assert.match(first.text, /identyfikator: zapisany\npowiadomienia: włączone\nzakupy: włączone\nlogowanie Apple: włączone, jako główna aplikacja\nWYNIK: identyfikator gotowy\.$/);
    const bundleId = { data: { type: 'bundleIds', id: SECRET.id } };
    assert.deepEqual(apple.sent, [
      { type: 'bundleIds', attributes: { identifier: 'com.insightrpg.app', name: 'Insight', platform: 'IOS' } },
      { type: 'bundleIdCapabilities', attributes: { capabilityType: 'PUSH_NOTIFICATIONS', settings: [] }, relationships: { bundleId } },
      { type: 'bundleIdCapabilities', attributes: { capabilityType: 'APPLE_ID_AUTH', settings: PRIMARY }, relationships: { bundleId } },
    ]);
    apple.asked = [];
    const second = await job('identifier');
    assert.ok(second.good);
    assert.match(second.text, /identyfikator: jest\n/);
    assert.ok(apple.asked.every((one) => one.startsWith('GET')));
    assert.equal(apple.sent.length, 3);
  });

  test('what is half done is finished, and Apple’s list may come a moment later', async () => {
    apple.rows.push({ id: SECRET.id, identifier: IDENTIFIER, on: { PUSH_NOTIFICATIONS: [] } });
    let lists = 0;
    apple.special = (request, response) => {
      if (request.method !== 'GET' || !request.url.includes('Capabilities') || (lists += 1) !== 2) return false;
      response.writeHead(200).end('{"data":[]}');
      return true;
    };
    const { good } = await job('identifier');
    assert.ok(good);
    assert.deepEqual(
      apple.sent.map((one) => one.attributes.capabilityType),
      ['IN_APP_PURCHASE', 'APPLE_ID_AUTH'],
    );
    assert.equal(lists, 3);
  });

  test('a refusal shows its status and code, and what to do about it', async () => {
    apple.taken = true;
    assert.match((await job('identifier')).text, /409 ENTITY_ERROR\.ATTRIBUTE\.INVALID\.\nidentyfikator: nie da się go zapisać/);
    apple.taken = false;
    const refusing = async (status, code, method = 'GET') => {
      apple.special = (request, response, refuse) => request.method === method && (refuse(status, code), true);
      const { good, text } = await job('identifier');
      assert.equal(good, false);
      return text;
    };
    assert.match(await refusing(403, 'FORBIDDEN_ERROR'), /403 FORBIDDEN_ERROR\. Klucz ma za małe uprawnienia/);
    assert.match(await refusing(403, 'FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED'), /Czeka umowa do przyjęcia/);
    assert.match(await refusing(500, 'UNEXPECTED_ERROR'), /To po stronie Apple/);
    // Something in place of a code is not printed.
    assert.match(await refusing(400, SECRET.name), /Apple odmówiło: 400\.\n/);
    assert.match(await refusing(400, SECRET.seedId), /Apple odmówiło: 400\.\n/);
    assert.match(await refusing(400, `${SECRET.seedId}_ERROR`), /Apple odmówiło: 400\.\n/);
    apple.rows = [];
    assert.match(await refusing(403, 'FORBIDDEN_ERROR', 'POST'), /klucz działa[^]*Można uruchomić jeszcze raz/);
    apple.special = (request, response) => (response.writeHead(200).end(`<p>${SECRET.name}</p>`), true);
    assert.match((await job('check')).text, /inaczej niż zwykle \(200\)/);
    apple.special = (request, response) => (response.writeHead(302, { Location: `${url}/${SECRET.id}` }).end(), true);
    apple.asked = [];
    assert.match((await job('check')).text, /Apple nie odpowiada/);
    assert.equal(apple.asked.length, 1, 'the token follows no redirect');
  });

  test('swapped keys are named, and a repeated one, and nothing is registered', async () => {
    const { ASC_KEY_ID, ASC_KEY_P8, APPLE_IAP_KEY_ID, APPLE_IAP_KEY_P8 } = ENV;
    const files = { ASC_KEY_P8: APPLE_IAP_KEY_P8, APPLE_IAP_KEY_P8: ASC_KEY_P8 };
    const numbers = { ASC_KEY_ID: APPLE_IAP_KEY_ID, APPLE_IAP_KEY_ID: ASC_KEY_ID };
    for (const [env, words] of [
      [files, /Pliki \.p8 są zamienione/],
      [numbers, /Numery kluczy są zamienione/],
      [{ ...files, ...numbers }, /Oba klucze są zamienione/],
      [{ ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110bbb' }, /ASC_KEY_ID i ASC_ISSUER_ID/],
      [{ ASC_KEY_P8: APPLE_IAP_KEY_P8 }, /ASC_KEY_ID i ASC_ISSUER_ID[^]*ASC_KEY_P8 jest z innego klucza/],
    ]) {
      const { good, text } = await job('identifier', env);
      assert.equal(good, false);
      assert.match(text, words);
    }
    assert.deepEqual(apple.sent, []);
    const same = await job('check', { APPLE_IAP_KEY_P8: ASC_KEY_P8, APPLE_IAP_KEY_ID: ASC_KEY_ID });
    assert.equal(same.good, false);
    assert.match(same.text, /klucz działa\nAPPLE_IAP_KEY_ID: jest tu numer pierwszego klucza[^]*APPLE_IAP_KEY_P8: jest tu plik pierwszego klucza[^]*Do poprawienia klucz do zakupów/);
  });

  test('a secret badly pasted is named before anything is asked', async () => {
    const said = async (env) => {
      const { lines, good } = await job('identifier', env);
      assert.equal(good, false);
      assert.deepEqual(apple.asked, []);
      return lines.find((line) => line.startsWith(`${Object.keys(env)[0]}:`));
    };
    assert.equal(await said({ ASC_KEY_ID: '' }), 'ASC_KEY_ID: brak. Wklej jeszcze raz.');
    assert.equal(await said({ ASC_KEY_ID: ENV.ASC_ISSUER_ID }), 'ASC_KEY_ID: jest tu Issuer ID. Wklej jeszcze raz.');
    assert.equal(await said({ ASC_KEY_ID: 'AuthKey_MAIN234567.p8' }), 'ASC_KEY_ID: jest tu nazwa pliku. Wklej jeszcze raz.');
    assert.equal(await said({ ASC_ISSUER_ID: ENV.ASC_KEY_P8 }), 'ASC_ISSUER_ID: jest tu zawartość pliku .p8. Wklej jeszcze raz.');
    assert.equal(await said({ ASC_ISSUER_ID: 'abc' }), 'ASC_ISSUER_ID: to nie wygląda na Issuer ID. Wklej jeszcze raz.');
    assert.equal(await said({ ASC_KEY_P8: ENV.ASC_KEY_ID }), 'ASC_KEY_P8: jest tu Key ID. Wklej jeszcze raz.');
    assert.equal(await said({ ASC_KEY_P8: ENV.ASC_KEY_P8.slice(0, 120) }), 'ASC_KEY_P8: skopiowała się tylko część pliku. Wklej jeszcze raz.');
  });

  test('the second key is judged as the game’s server reads it, and does not stop the identifier', async () => {
    const { good, text } = await job('identifier', { APPLE_IAP_KEY_P8: ENV.APPLE_IAP_KEY_P8.replaceAll('\n', '\\n') });
    assert.equal(good, false);
    assert.match(text, /APPLE_IAP_KEY_P8: klucz czytelny dopiero po naprawie[^]*identyfikator: zapisany[^]*WYNIK: identyfikator gotowy\. Do poprawienia klucz do zakupów/);
  });

  test('the script itself: its words, its exit code, and nothing of an error', async () => {
    const start = (task, env) =>
      new Promise((done) => {
        execFile(process.execPath, [SCRIPT, task], { env: { ...process.env, ...ENV, APP_STORE_URL: url, ...env } }, (error, out, err) => {
          printed.push(out, err);
          done({ code: error?.code ?? 0, out, err });
        });
      });
    const good = await start('identifier');
    assert.deepEqual([good.code, good.err], [0, '']);
    assert.match(good.out, /identyfikator: zapisany[^]*WYNIK: identyfikator gotowy\./);
    assert.equal((await start('delete')).code, 1);
    assert.equal((await start('check', { ASC_KEY_P8: '' })).code, 1);
    apple.special = (request, response) => (response.writeHead(200).end(JSON.stringify({ data: { [SECRET.seedId]: SECRET.name } })), true);
    const broken = await start('check');
    assert.deepEqual([broken.code, broken.err], [1, '']);
    assert.match(broken.out, /Błąd w naszym narzędziu \(TypeError\)/);
  });
});

test('a .p8 file as a phone may paste it', () => {
  const file = pem(main);
  const body = file.split('\n').slice(1, -2).join('\n');
  const reads = (text) => {
    const { key, problem, bare, server } = readKey(text);
    return key ? [key.equals(main.privateKey), bare, server] : problem;
  };
  assert.deepEqual(reads(file), [true, null, true]);
  assert.deepEqual(reads(`  ${file.replaceAll('\n', '\r\n')}\n\n`), [true, null, true]);
  assert.deepEqual(reads(body), [true, 'bez linijek BEGIN i END', true]);
  assert.deepEqual(reads(file.split('\n').slice(1).join('\n')), [true, 'bez linijek BEGIN i END', true]);
  assert.deepEqual(reads(file.replaceAll('\n', ' ')), [true, 'w jednej linii', true]);
  assert.deepEqual(reads(file.replaceAll('\n', '')), [true, 'w jednej linii', true]);
  // Mended here, but not by the game's server.
  assert.deepEqual(reads(file.replaceAll('\n', '\\n')), [true, 'w jednej linii', false]);
  assert.deepEqual(reads(`"${file.trim()}"`), [true, null, false]);
  assert.deepEqual(reads(file.replaceAll('-----', '—')), [true, null, false]);
  assert.equal(reads(''), 'brak');
  assert.equal(reads('nie to'), 'to nie jest zawartość pliku .p8');
  assert.equal(reads(file.slice(0, 150)), 'skopiowała się tylko część pliku');
  assert.equal(reads(file + file), 'jest tu coś więcej niż jeden plik');
  assert.equal(reads(generateKeyPairSync('ec', { namedCurve: 'P-384' }).privateKey.export({ type: 'pkcs8', format: 'pem' })), 'to klucz innego rodzaju niż od Apple');
  // One letter of the secret half changed.
  const at = body.indexOf('\n') - 10;
  assert.equal(reads(body.slice(0, at) + (body[at] === 'A' ? 'B' : 'A') + body.slice(at + 1)), 'plik jest uszkodzony');
});
