// The check of the third key and the team's number (tools/app-store.mjs,
// "service"), against stand-ins for Apple's three houses. Each looks at the
// key before anything else, as Apple's does, and puts into its answers what
// must never reach the public log.

import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { createServer as createServer2 } from 'node:http2';
import { after, beforeEach, describe, test } from 'node:test';

import { IDENTIFIER, run } from '../tools/app-store.mjs';

const pair = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = (one) => one.privateKey.export({ type: 'pkcs8', format: 'pem' });
const [main, shop, third, other] = [pair(), pair(), pair(), pair()];
const TEAM = 'TEAM9SEED9';
const ENV = {
  ASC_KEY_ID: 'MAIN234567',
  ASC_ISSUER_ID: '57246542-96fe-1a63-e053-0824d0110aaa',
  ASC_KEY_P8: pem(main),
  APPLE_IAP_KEY_ID: 'SHOP234567',
  APPLE_IAP_KEY_P8: pem(shop),
  APPLE_SERVICE_KEY_ID: 'THIRD23456',
  APPLE_SERVICE_KEY_P8: pem(third),
  APPLE_TEAM_ID: TEAM,
};
const NAME = 'Imię Nazwisko';

let apple;
const parts = (jwt) => {
  const [head, claims, proof] = jwt.split('.');
  return { head: JSON.parse(Buffer.from(head, 'base64url')), claims: JSON.parse(Buffer.from(claims, 'base64url')), by: (key) => verify('sha256', Buffer.from(`${head}.${claims}`), { key: key.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(proof, 'base64url')) };
};
const known = (jwt) => {
  const { head, claims, by } = parts(jwt);
  return head.alg === 'ES256' && head.kid === 'THIRD23456' && claims.iss === TEAM && by(third) && claims.iat * 1000 <= Date.now();
};

const store = createServer((request, response) => {
  apple.asked.push('store');
  const { head, by } = parts(request.headers.authorization.replace('Bearer ', ''));
  if (head.kid !== 'MAIN234567' || !by(main)) return response.writeHead(401).end(JSON.stringify({ errors: [{ code: 'NOT_AUTHORIZED', detail: NAME }] }));
  return response.end(JSON.stringify({ data: [{ id: 'ROWID12345', attributes: { identifier: IDENTIFIER, seedId: apple.team, name: NAME } }] }));
});
const house = (name) =>
  createServer2((request, response) => {
    apple.asked.push(name);
    assert.deepEqual([request.method, request.url, request.headers['apns-topic']], ['POST', `/3/device/${'0'.repeat(64)}`, IDENTIFIER]);
    const [status, reason] = !known(request.headers.authorization.replace('bearer ', '')) ? [403, 'InvalidProviderToken'] : (apple[name] ?? [400, 'BadDeviceToken']);
    response.writeHead(status).end(JSON.stringify({ reason, note: NAME }));
  });
const [live, trial] = [house('live'), house('trial')];
const signIn = createServer(async (request, response) => {
  apple.asked.push('signIn');
  let body = '';
  for await (const part of request) body += part;
  const form = new URLSearchParams(body);
  assert.deepEqual([request.url, form.get('client_id')], ['/auth/token', IDENTIFIER]);
  const { claims } = parts(form.get('client_secret'));
  const good = known(form.get('client_secret')) && claims.aud === 'https://appleid.apple.com' && claims.sub === IDENTIFIER && claims.exp > claims.iat;
  // As Apple's for an app it knows: a token of its own shape is judged after
  // the key, one of another shape and any sign-in code before it, so those
  // would call every key good.
  const shaped = form.get('grant_type') === 'refresh_token' && /^r[0-9a-f]{32}\.0\.[a-z]{4}\.[\w-]{22}$/.test(form.get('refresh_token')) && !apple.blind;
  const [status, error] = !shaped ? [400, 'invalid_grant'] : !good ? [400, 'invalid_client'] : (apple.signIn ?? [400, 'invalid_grant']);
  response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error, error_description: NAME }));
});
const address = async (server) => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${server.address().port}`;
};
const urls = { store: await address(store), live: await address(live), trial: await address(trial), signIn: await address(signIn) };

describe('The third key', () => {
  const printed = [];
  beforeEach(() => {
    apple = { asked: [], team: TEAM };
  });
  after(() => {
    for (const server of [store, live, trial, signIn]) server.close();
    const all = printed.join('\n');
    for (const value of [NAME, 'ROWID12345', ...Object.values(ENV).flatMap((one) => one.split('\n').filter((line) => line && !line.startsWith('-----')))]) assert.ok(!all.includes(value), 'something of Apple’s or of the secrets was printed');
  });
  const job = async (env = {}, services = urls) => {
    const lines = [];
    const good = await run('service', { ...ENV, ...env }, { say: (words) => lines.push(words), apple: urls.store, services });
    printed.push(...lines);
    return { good, lines, text: lines.join('\n') };
  };

  test('all in order: the number compared and not shown, both houses of notices asked, and the sign-in with a stranger’s key too', async () => {
    const { good, lines } = await job();
    assert.deepEqual(lines, [
      'APPLE_SERVICE_KEY_ID: wygląda dobrze',
      'APPLE_SERVICE_KEY_P8: klucz czytelny',
      'APPLE_TEAM_ID: wygląda dobrze',
      'numer konta: zgadza się z kontem u Apple',
      'powiadomienia w App Store i TestFlight: Apple przyjmuje klucz',
      'powiadomienia w wersji z Xcode: Apple przyjmuje klucz',
      'logowanie Apple: Apple przyjmuje klucz',
      'WYNIK: trzeci klucz działa.',
    ]);
    assert.ok(good);
    assert.deepEqual(apple.asked.sort(), ['live', 'signIn', 'signIn', 'store', 'trial']);
  });

  test('what is pasted wrong is named before the service is asked', async () => {
    for (const [env, words] of [
      [{ APPLE_TEAM_ID: '' }, /APPLE_TEAM_ID: brak/],
      [{ APPLE_TEAM_ID: 'Insight RPG' }, /APPLE_TEAM_ID: to nie wygląda na Team ID/],
      [{ APPLE_TEAM_ID: ENV.APPLE_SERVICE_KEY_ID }, /APPLE_TEAM_ID: jest tu to samo co w APPLE_SERVICE_KEY_ID/],
      [{ APPLE_SERVICE_KEY_P8: ENV.ASC_KEY_P8 }, /APPLE_SERVICE_KEY_P8: jest tu plik pierwszego klucza/],
      [{ APPLE_SERVICE_KEY_P8: ENV.APPLE_IAP_KEY_P8 }, /APPLE_SERVICE_KEY_P8: jest tu plik klucza do zakupów/],
      [{ APPLE_SERVICE_KEY_ID: 'SHOP234567' }, /APPLE_SERVICE_KEY_ID: jest tu numer klucza do zakupów/],
      [{ APPLE_SERVICE_KEY_P8: ENV.APPLE_SERVICE_KEY_P8.slice(0, 120) }, /tylko część pliku/],
    ]) {
      const { good, text } = await job(env);
      assert.equal(good, false);
      assert.match(text, words);
      assert.match(text, /Apple o nic nie pytano/);
    }
    assert.deepEqual(apple.asked, []);
  });

  test('another account’s number stops there; a first key that does not work only leaves it uncompared', async () => {
    const wrong = await job({ APPLE_TEAM_ID: 'OTHER23456' });
    assert.equal(wrong.good, false);
    assert.match(wrong.text, /numer konta: inny niż konta u Apple\nWYNIK: popraw APPLE_TEAM_ID/);
    assert.deepEqual(apple.asked, ['store']);
    const alone = await job({ ASC_KEY_P8: pem(other) });
    assert.ok(alone.good);
    assert.match(alone.text, /401 NOT_AUTHORIZED[^]*nie dało się porównać[^]*trzeci klucz działa/);
  });

  test('what the key lacks is told apart: the pair, the notices, the environment, the sign-in', async () => {
    const said = async (answers, env) => {
      Object.assign(apple, { live: null, trial: null, signIn: null }, answers);
      const { good, text } = await job(env);
      return [good, text];
    };
    for (const [answers, env, good, words] of [
      [{}, { APPLE_SERVICE_KEY_P8: pem(other) }, false, /403 InvalidProviderToken[^]*400 invalid_client[^]*nie pasują do siebie/],
      [{ live: [403, 'InvalidProviderToken'], trial: [403, 'InvalidProviderToken'] }, {}, false, /W kluczu nie ma powiadomień/],
      [{ live: [403, 'BadEnvironmentKeyIdInToken'] }, {}, false, /tylko dla środowiska Sandbox/],
      [{ trial: [403, 'BadEnvironmentKeyIdInToken'] }, {}, true, /działa\. Wersja z Xcode/],
      [{ signIn: [400, 'invalid_client'] }, {}, false, /W kluczu nie ma logowania Apple/],
      [{ live: [403, NAME] }, {}, false, /\(403 inny powód\)/],
      [{ live: [503, 'ServiceUnavailable'] }, {}, false, /uruchom jeszcze raz później/],
    ]) {
      const [was, text] = await said(answers, env);
      assert.equal(was, good, text);
      assert.match(text, words);
    }
    // Should Apple stop telling keys apart, nothing is called good.
    const [blind, words] = await said({ blind: true });
    assert.equal(blind, false);
    assert.match(words, /nie dało się sprawdzić[^]*powiadomienia działają, a logowanie trzeba sprawdzić inaczej/);
    apple.blind = false;
    const down = await job({}, { ...urls, live: 'http://127.0.0.1:9' });
    assert.equal(down.good, false);
    assert.match(down.text, /TestFlight: Apple nie odpowiada[^]*później/);
  });
});
