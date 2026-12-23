// The iPhone app's switches in wrangler.jsonc, on in the game from 0.8.62 for
// the author's own trial: what they are, that a player in a browser or in the
// app from the Sklep Play sees nothing of them, and the check after the
// deployment that they came up (tools/smoke-phone.mjs).

import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';
import { after, describe, test } from 'node:test';

import { varsOf } from '../tools/legal-pages.mjs';
import { phoneProblems } from '../tools/smoke-phone.mjs';
import { useServer } from './helpers/server.js';

const SWITCHES = { APPLE_SIGN_IN: 'on', APNS: 'on', PAYMENTS_APP: 'app-store', PAYMENTS_APP_FOR: 'authors' };
const pem = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const KEYS = { APPLE_TEAM_ID: 'made-up', APPLE_SERVICE_KEY_ID: 'made-up', APPLE_SERVICE_KEY_P8: pem, ASC_ISSUER_ID: 'made-up', APPLE_IAP_KEY_ID: 'made-up', APPLE_IAP_KEY_P8: pem, GOOGLE_CLIENT_ID: 'made-up', GOOGLE_CLIENT_SECRET: 'made-up', AUTHOR_LOGINS: 'szef' };
const PHONES = { 'a browser': {}, 'the app from the Sklep Play': { Referer: 'android-app://com.insightrpg.app/' } };
const APP = { 'X-Insight-App': 'ios/1' };

test('on in the game, the purchase for the author only while the changed terms are not announced; off on the test version', () => {
  const of = (vars) => Object.fromEntries(Object.keys(SWITCHES).map((name) => [name, vars[name] ?? '']));
  assert.deepEqual(of(varsOf()), SWITCHES);
  assert.equal(varsOf().IPHONE_TEXTS, '');
  assert.deepEqual(of(varsOf('test')), { APPLE_SIGN_IN: '', APNS: '', PAYMENTS_APP: '', PAYMENTS_APP_FOR: '' });
});

// The same new player on two servers, one with the switches on.
const seen = {};
for (const [state, vars] of Object.entries({ off: {}, on: SWITCHES })) {
  describe(`with the switches ${state}`, () => {
    const setup = useServer({ ...KEYS, PAYMENTS: '', PAYMENTS_WEB: 'stripe', STRIPE_SECRET_KEY: ['sk', 'live', 'madeup'].join('_'), STRIPE_WEBHOOK_SECRET: ['whsec', 'madeup'].join('_'), SETTLEMENT: 'on', TEST_CLOCK: 'on', ...vars });
    test('a player’s own answers', async () => {
      const now = Date.now();
      const { cookie } = await setup.signUp('gracz');
      await setup.call('POST', '/api/character', { cookie, body: { name: 'Gracz', classId: 'mage', appearance: 'female' } });
      const ask = async (path, headers) => {
        const response = await setup.server.fetch(path, { headers: { Cookie: cookie, 'X-Test-Now': String(now), ...headers }, redirect: 'manual' });
        return [response.status, await response.text()];
      };
      seen[state] = {};
      for (const [who, headers] of Object.entries({ ...PHONES, 'the iPhone app': APP })) for (const path of ['/api/health', '/api/me', '/api/payments', '/api/content', '/api/news/latest']) seen[state][`${who}: ${path}`] = await ask(path, headers);
      // In the iPhone app the shop is the author's alone.
      assert.equal(seen[state]['the iPhone app: /api/payments'][0], 404);
    });
  });
}

test('they change nothing in a browser and in the app from the Sklep Play, only in the iPhone app', () => {
  const plain = ([status, text]) => [status, text.replace(/\d{13}/g, 'then')];
  const differ = Object.keys(seen.off).filter((name) => JSON.stringify(plain(seen.off[name])) !== JSON.stringify(plain(seen.on[name])));
  assert.deepEqual(differ, ['the iPhone app: /api/health']);
  assert.deepEqual([seen.off, seen.on].map((one) => one['a browser: /api/payments'][0]), [200, 200]);
  const { google, apple, push } = JSON.parse(seen.on['the iPhone app: /api/health'][1]);
  assert.deepEqual([google, apple, push], [true, true, true]);
});

describe('the check after the deployment', () => {
  // The game as it came up.
  let game;
  const http = createServer((request, response) => {
    const app = request.headers['x-insight-app'] === 'ios/1';
    const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    if (request.url === '/api/health') return send(200, { ok: true, ...((app || game.leaks) && { apple: game.apple, push: game.push }) });
    if (request.url === '/api/payments') return send(app && game.shop ? 401 : 404, {});
    return send(/^\/(zakupy|purchases)-iphone$/.test(request.url) && game.pages ? 200 : 404, {});
  });
  const listening = new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
  after(() => http.close());
  const problems = async (vars, now) => {
    await listening;
    game = { apple: true, push: true, shop: true, pages: true, leaks: false, ...now };
    return phoneProblems(`http://127.0.0.1:${http.address().port}`, vars);
  };
  const OFF = { APPLE_SIGN_IN: '', APNS: '', PAYMENTS_APP: '' };

  test('says nothing while all is as the switches say, on or off', async () => {
    assert.deepEqual(await problems(SWITCHES), []);
    assert.deepEqual(await problems(OFF, { apple: false, push: false, shop: false, pages: false }), []);
  });

  test('names each that did not come up, as without its key, one that is on by mistake, and words of it in a browser', async () => {
    assert.deepEqual(await problems(SWITCHES, { apple: false }), ['logowanie Apple w aplikacji: jest false, ma być true']);
    assert.deepEqual(await problems(SWITCHES, { push: false }), ['powiadomienia iPhone’a: jest false, ma być true']);
    assert.deepEqual(await problems(SWITCHES, { shop: false }), ['zakupy w aplikacji: jest 404, ma być 401']);
    assert.deepEqual(await problems(SWITCHES, { pages: false }), ['strona /zakupy-iphone: jest 404, ma być 200', 'strona /purchases-iphone: jest 404, ma być 200']);
    assert.equal((await problems(OFF)).length, 3);
    assert.equal((await problems(SWITCHES, { leaks: true })).length, 2);
  });
});
