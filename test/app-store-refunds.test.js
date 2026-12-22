// The In-App Purchase key and the notices of refunds (tools/app-store.mjs,
// "refunds"), against a stand-in for Apple's house of trial purchases, which
// judges the token as Apple does and puts into its answers what must never
// reach the public log.

import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';

import { IDENTIFIER, run } from '../tools/app-store.mjs';

const pair = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = (one) => one.privateKey.export({ type: 'pkcs8', format: 'pem' });
const [shop, other] = [pair(), pair()];
const ENV = { ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa', APPLE_IAP_KEY_ID: 'SHOP234567', APPLE_IAP_KEY_P8: pem(shop) };
const MARK = 'ce3af791-365e-4c60-841b-1674b43c1609_1671000000000';
const NAME = 'Imię Nazwisko';

describe('Notices of refunds', () => {
  let apple;
  let server;
  let url;
  const printed = [];
  before(async () => {
    server = createServer((request, response) => {
      const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
      apple.asked.push(`${request.method} ${request.url}`);
      const [head, claims, proof] = request.headers.authorization.replace('Bearer ', '').split('.');
      const read = (part) => JSON.parse(Buffer.from(part, 'base64url'));
      const { iss, aud, bid, iat, exp } = read(claims);
      const good = verify('sha256', Buffer.from(`${head}.${claims}`), { key: shop.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(proof, 'base64url'));
      if (!good || read(head).kid !== 'SHOP234567' || iss !== ENV.ASC_ISSUER_ID || aud !== 'appstoreconnect-v1' || bid !== IDENTIFIER || exp - iat > 3600) return response.writeHead(401).end('Unauthenticated');
      if (request.method === 'POST') return apple.post ? send(...apple.post) : send(200, { testNotificationToken: MARK });
      if (apple.waits > 0) return (apple.waits -= 1), send(404, { errorCode: 4040008, errorMessage: NAME });
      return send(200, { signedPayload: NAME, sendAttempts: [{ attemptDate: 1, sendAttemptResult: apple.went }] });
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${server.address().port}`;
  });
  beforeEach(() => {
    apple = { asked: [], post: null, waits: 2, went: 'SUCCESS' };
  });
  after(() => {
    server.close();
    const all = printed.join('\n');
    for (const value of [NAME, MARK, ...Object.values(ENV).flatMap((one) => one.split('\n').filter((line) => line && !line.startsWith('-----')))]) assert.ok(!all.includes(value), 'something of Apple’s or of the secrets was printed');
  });
  const job = async (env = {}) => {
    const lines = [];
    const good = await run('refunds', { ...ENV, ...env }, { say: (words) => lines.push(words), services: { shop: url }, wait: async () => {} });
    printed.push(...lines);
    return { good, text: lines.join('\n') };
  };

  test('a trial notice the game took: the key and the address work', async () => {
    const { good, text } = await job();
    assert.ok(good);
    assert.match(text, /klucz do zakupów: Apple go przyjmuje\npróbna wiadomość do gry: serwer gry ją odebrał\nWYNIK: klucz do zakupów i adres zwrotów działają\.$/);
    const path = '/inApps/v1/notifications/test';
    assert.deepEqual(apple.asked, [`POST ${path}`, ...Array(3).fill(`GET ${path}/${MARK}`)]);
  });

  test('the key, the address, the switch and the way there are told apart', async () => {
    for (const [change, env, words] of [
      [{}, { APPLE_IAP_KEY_P8: pem(other) }, /Apple go nie przyjmuje \(401\)\nWYNIK: APPLE_IAP_KEY_ID i APPLE_IAP_KEY_P8 nie pasują do siebie/],
      [{ post: [404, { errorCode: 4040007, errorMessage: NAME }] }, {}, /Apple go przyjmuje\nadres zwrotów: Apple go nie zna[^]*WYNIK: klucz do zakupów działa, adres zwrotów trzeba wpisać/],
      [{ post: [404, { errorCode: 4040002, errorMessage: NAME }] }, {}, /Apple odmówiło: 404 4040002\.\nWYNIK: uruchom jeszcze raz później/],
      [{ post: [429, { errorCode: NAME }] }, {}, /Apple odmówiło: 429\.\n/],
      [{ post: [200, { note: NAME }] }, {}, /inaczej niż zwykle \(200\)/],
      [{ went: 'UNSUCCESSFUL_HTTP_RESPONSE_CODE' }, {}, /dopóki zakupy w aplikacji są wyłączone \(PAYMENTS_APP\)\.\nWYNIK: klucz do zakupów działa/],
      [{ went: 'TLS_ISSUE' }, {}, /nie doszła \(TLS_ISSUE\)/],
      [{ went: NAME }, {}, /nie doszła \(inny powód\)/],
      [{ waits: 99 }, {}, /Apple nie mówi jeszcze, jak poszła\nWYNIK: uruchom jeszcze raz później/],
      [{}, { APPLE_IAP_KEY_ID: '' }, /APPLE_IAP_KEY_ID: brak[^]*Apple o nic nie pytano/],
    ]) {
      Object.assign(apple, { post: null, waits: 0, went: 'SUCCESS' }, change);
      const { good, text } = await job(env);
      assert.equal(good, false, text);
      assert.match(text, words);
    }
  });
});
