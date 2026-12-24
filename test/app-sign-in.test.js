// Signing in inside the iPhone app (src/server/app-sign-in.js, google.js,
// apple.js; stage 3): Google through the phone's browser and a one-time
// code, Apple's own sheet and its signed token, both against stand-ins for
// their servers. The keys are made here for the run, and the ids made up.

import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const APP = { 'X-Insight-App': 'ios/1' };
const CLIENT_ID = 'insight-test.apps.googleusercontent.com';
const BUNDLE = 'com.insightrpg.app';
const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const sha = (text, encoding = 'hex') => createHash('sha256').update(text).digest(encoding);

const apple = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
const service = generateKeyPairSync('ec', { namedCurve: 'P-256' });

// Google's token endpoint and Apple's three, and what they were asked.
const codes = new Map();
const asked = { token: [], revoke: [] };
let revokes = 200;
const http = createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const form = new URLSearchParams(body);
  const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
  if (request.url === '/google') {
    const claims = codes.get(form.get('code'));
    return claims ? send(200, { id_token: `${b64({ alg: 'RS256' })}.${b64(claims)}.x` }) : send(400, { error: 'invalid_grant' });
  }
  if (request.url === '/auth/keys') return send(200, { keys: [{ ...apple.publicKey.export({ format: 'jwk' }), kid: 'apple-1', alg: 'RS256', use: 'sig' }] });
  if (request.url === '/auth/token') {
    asked.token.push(form);
    return form.get('code') === 'refused' ? send(400, { error: 'invalid_grant' }) : send(200, { refresh_token: `refresh-${form.get('code')}` });
  }
  if (request.url === '/auth/revoke') {
    asked.revoke.push(form);
    return send(revokes, {});
  }
  return send(404, {});
});
await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${http.address().port}`;
after(() => http.close());

const VARS = {
  APPLE_SIGN_IN: 'on',
  APPLE_URL: url,
  APPLE_TEAM_ID: 'made-up-team',
  APPLE_SERVICE_KEY_ID: 'made-up-key',
  APPLE_SERVICE_KEY_P8: service.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  GOOGLE_CLIENT_ID: CLIENT_ID,
  GOOGLE_CLIENT_SECRET: 'test-secret',
  GOOGLE_TOKEN_URL: `${url}/google`,
  GOOGLE_HOSTS: '',
  TEST_LOGINS: 'szef',
  AUTHOR_LOGINS: 'szef',
};

const tools = ({ server, db }) => {
  const ask = async (method, path, { cookie, body, headers = APP } = {}) => {
    const response = await server.fetch(path, { method, redirect: 'manual', headers: { ...headers, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    const session = response.headers.getSetCookie().find((line) => line.startsWith('__Host-sid='))?.split(';')[0] ?? null;
    return { status: response.status, response, location: response.headers.get('Location'), session, data: await response.clone().json().catch(() => null) };
  };
  const row = async (login) => (await db()).prepare('SELECT * FROM users WHERE login = ?').bind(login).first();
  return { ask, row, sql: async (text, ...binds) => (await db()).prepare(text).bind(...binds).run(), all: async (text) => (await (await db()).prepare(text).all()).results };
};

describe('Google in the app, through the phone’s browser', () => {
  const setup = useServer(VARS);
  const { ask, row, sql, all } = tools(setup);

  // The browser's part: to Google and back to the app. It has none of the
  // app's cookies, and the app none of its.
  let made = 0;
  async function browser(sub, { verifier = randomBytes(32).toString('base64url'), ref = '', extra = {}, error = null } = {}) {
    const start = await ask('GET', `/api/auth/google/start?mode=app&challenge=${sha(verifier, 'base64url')}${ref ? `&ref=${ref}` : ''}`, { headers: {} });
    const flow = start.response.headers.getSetCookie()[0].split(';')[0];
    const state = new URL(start.location).searchParams.get('state');
    const code = `google-${(made += 1)}`;
    const now = Math.floor(Date.now() / 1000);
    codes.set(code, { iss: 'https://accounts.google.com', aud: CLIENT_ID, sub, email: `${sub}@insight.test`, email_verified: true, exp: now + 3600, ...extra });
    const back = await ask('GET', `/api/auth/google/callback?state=${state}&${error ? `error=${error}` : `code=${code}`}`, { headers: { Cookie: flow } });
    const address = new URL(back.location);
    return { back, verifier, address, code: address.searchParams.get('code'), result: address.searchParams.get('google') };
  }
  const trade = (from, more = {}) => ask('POST', '/api/auth/app/google', { body: { code: from.code, verifier: from.verifier, ...more.body }, cookie: more.cookie });

  test('the browser signs nobody in; the app trades its code and secret for the session, once', async () => {
    const from = await browser('ala');
    assert.equal(`${from.address.protocol}//${from.address.host}`, 'insightrpg://auth');
    assert.equal(from.back.session, null);
    assert.deepEqual(await all('SELECT id FROM users'), [], 'no account before the app shows its secret');
    const [kept] = await all('SELECT * FROM app_sign_ins');
    assert.ok(kept.id !== from.code && kept.id === sha(from.code), 'the code itself is not in the database');
    const signed = await trade(from);
    assert.deepEqual([signed.data, Boolean(signed.session)], [{ result: 'created' }, true]);
    assert.equal((await ask('GET', '/api/me', { cookie: signed.session })).data.user.login, 'ala');
    assert.deepEqual((await trade(from)).data, { result: 'expired' }, 'a code works once');
    assert.deepEqual(await all('SELECT * FROM app_sign_ins'), []);
    assert.deepEqual((await trade(await browser('ala'))).data, { result: 'signed' });
  });

  test('another secret, an old code, or a page of the web’s own get nothing', async () => {
    const stolen = await browser('ola');
    assert.deepEqual((await trade({ ...stolen, verifier: randomBytes(32).toString('base64url') })).data, { result: 'expired' });
    assert.deepEqual((await trade(stolen)).data, { result: 'expired' }, 'and the stolen code is gone');
    const late = await browser('ola');
    await sql('UPDATE app_sign_ins SET expires_at = 1');
    assert.deepEqual((await trade(late)).data, { result: 'expired' });
    const worker = setup.server.getWorker();
    const given = await browser('ola');
    await worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(Date.now()) });
    assert.equal((await all('SELECT * FROM app_sign_ins')).length, 1, 'one still good stays');
    await worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(Date.now() + 61_000) });
    assert.deepEqual(await all('SELECT * FROM app_sign_ins'), [], 'a sign-in given up is forgotten, address and all');
    assert.deepEqual((await trade(given)).data, { result: 'expired' });
    const fresh = await browser('ola');
    assert.equal((await ask('POST', '/api/auth/app/google', { headers: {}, body: { code: fresh.code, verifier: fresh.verifier } })).status, 404);
    assert.deepEqual(await all('SELECT id FROM users'), []);
  });

  test('whatever goes wrong ends in the app, with the page’s own word for it', async () => {
    assert.equal((await browser('ewa', { error: 'access_denied' })).result, 'cancelled');
    assert.equal((await browser('ewa', { extra: { aud: 'someone-else' } })).result, 'failed');
    const lost = await ask('GET', `/api/auth/google/callback?state=${'a'.repeat(43)}.app&code=x`, { headers: {} });
    assert.equal(lost.location, 'insightrpg://auth?google=expired');
    assert.equal((await ask('GET', '/api/auth/google/start?mode=app&challenge=short', { headers: {} })).location, 'insightrpg://auth?google=unavailable');
  });

  test('links Google to the account in use, by the app’s session and not the browser’s', async () => {
    const { cookie } = await setup.signUp('gracz');
    const linked = await trade(await browser('gosia'), { cookie, body: { link: true } });
    assert.deepEqual([linked.data, linked.session], [{ result: 'rewarded' }, null]);
    assert.equal((await row('gracz')).google_sub, 'gosia');
    assert.deepEqual((await trade(await browser('gosia'), { body: { link: true } })).data, { result: 'expired' }, 'without a session there is nothing to link');
    // An address of an account that never linked this Google stays its own.
    await sql("UPDATE users SET email = 'jan@insight.test', email_confirmed_at = 1 WHERE login = 'gracz'");
    assert.deepEqual((await trade(await browser('jan'))).data, { result: 'exists' });
  });

  test('the web’s way is as it was', async () => {
    const start = await ask('GET', '/api/auth/google/start', { headers: {} });
    assert.ok(!new URL(start.location).searchParams.get('state').endsWith('.app'));
    assert.match(start.response.headers.getSetCookie()[0], /^__Host-google=[\w-]{43}\.[\w-]{43}\.login; /);
    const [web, app] = [(await ask('GET', '/api/health', { headers: {} })).data, (await ask('GET', '/api/health')).data];
    assert.deepEqual([web.google, 'apple' in web, app.google, app.apple], [true, false, true, true]);
  });
});

describe('Sign in with Apple', () => {
  const setup = useServer(VARS);
  const { ask, row, sql, all } = tools(setup);
  beforeEach(() => {
    asked.token.length = 0;
    asked.revoke.length = 0;
    revokes = 200;
  });

  function sheet(sub, { claims = {}, head = {}, key = apple.privateKey, nonce = randomBytes(32).toString('hex'), code = `code-${sub}` } = {}) {
    const now = Math.floor(Date.now() / 1000);
    const text = `${b64({ alg: 'RS256', kid: 'apple-1', ...head })}.${b64({ iss: 'https://appleid.apple.com', aud: BUNDLE, sub, exp: now + 600, iat: now, nonce: sha(nonce), email: `${sub}@insight.test`, email_verified: 'true', ...claims })}`;
    return { token: `${text}.${sign('sha256', Buffer.from(text), key).toString('base64url')}`, nonce, code };
  }
  const enter = (body, more = {}) => ask('POST', '/api/auth/apple', { body, ...more });

  test('the first time makes an account whose address is confirmed, the next signs it in, and it is asked for 18 before it plays', async () => {
    const first = await enter(sheet('ala'));
    assert.deepEqual([first.data, Boolean(first.session)], [{ result: 'created' }, true]);
    const { user } = (await ask('GET', '/api/me', { cookie: first.session })).data;
    assert.deepEqual([user.login, user.apple, user.google, user.emailConfirmed, user.password, user.ageRequired], ['ala', true, false, true, false, true]);
    assert.deepEqual((await enter(sheet('ala'))).data, { result: 'signed' });
    assert.equal((await all('SELECT id FROM users')).length, 1);
    assert.equal((await row('ala')).apple_token, 'refresh-code-ala');
    // Apple was asked with a secret signed by the service key for this app.
    const [head, claims, signature] = asked.token[0].get('client_secret').split('.');
    assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', kid: 'made-up-key' });
    assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).sub, BUNDLE);
    assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: service.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  });

  test('a token Apple did not sign, for another app, run out, with another nonce or used before signs nobody in', async () => {
    const past = Math.floor(Date.now() / 1000) - 10;
    const good = sheet('zla');
    const [head, , signature] = good.token.split('.');
    const bad = {
      'another key': sheet('zla', { key: stranger.privateKey }),
      'an unknown key': sheet('zla', { head: { kid: 'apple-9' } }),
      'no signature at all': { ...good, token: `${b64({ alg: 'none', kid: 'apple-1' })}.${good.token.split('.')[1]}.` },
      'a symmetric one': sheet('zla', { head: { alg: 'HS256' } }),
      'claims changed after signing': { ...good, token: `${head}.${b64({ iss: 'https://appleid.apple.com', aud: BUNDLE, sub: 'ktos', exp: past + 1000, nonce: sha(good.nonce) })}.${signature}` },
      'another app': sheet('zla', { claims: { aud: 'com.example.other' } }),
      'another issuer': sheet('zla', { claims: { iss: 'https://insight.test' } }),
      'run out': sheet('zla', { claims: { exp: past } }),
      'another nonce': { ...sheet('zla'), nonce: randomBytes(32).toString('hex') },
      'no nonce': { ...sheet('zla'), nonce: undefined },
      nothing: {},
    };
    for (const [why, body] of Object.entries(bad)) {
      const answer = await enter(body);
      assert.deepEqual([answer.data, answer.session], [{ result: 'failed' }, null], why);
    }
    assert.deepEqual(await all('SELECT id FROM users'), []);
    const once = sheet('ala');
    assert.deepEqual((await enter(once)).data, { result: 'created' });
    assert.deepEqual((await enter(once)).data, { result: 'expired' });
  });

  test('an account with that address is not taken over; a hidden address makes a login of its own', async () => {
    await setup.signUp('gracz');
    await sql("UPDATE users SET email = 'ola@insight.test', email_confirmed_at = 1 WHERE login = 'gracz'");
    assert.deepEqual((await enter(sheet('ola'))).data, { result: 'exists' });
    const hidden = await enter(sheet('ukryty', { claims: { email: 'x7k2p@privaterelay.appleid.com' } }));
    assert.match((await ask('GET', '/api/me', { cookie: hidden.session })).data.user.login, /^gracz\d{4}$/);
    // An address Apple does not confirm is not kept.
    const unsure = await enter(sheet('niepewny', { claims: { email_verified: false } }));
    assert.equal((await ask('GET', '/api/me', { cookie: unsure.session })).data.user.email, null);
  });

  test('links to the account in use, never two to one, and confirms only the address Apple named', async () => {
    const { cookie } = await setup.signUp('gracz');
    await sql("UPDATE users SET email = 'inny@insight.test', email_confirmed_at = NULL, email_required = 0 WHERE login = 'gracz'");
    assert.deepEqual((await enter({ ...sheet('ewa'), link: true }, { cookie })).data, { result: 'rewarded' });
    const linked = await row('gracz');
    assert.deepEqual([linked.apple_sub, linked.email_confirmed_at], ['ewa', null], 'an address someone typed is not Apple’s word');
    assert.deepEqual((await enter({ ...sheet('ktos'), link: true }, { cookie })).data, { result: 'other' });
    const { cookie: second } = await setup.signUp('drugi');
    assert.deepEqual((await enter({ ...sheet('ewa'), link: true }, { cookie: second })).data, { result: 'taken' });
    assert.deepEqual((await enter({ ...sheet('nowa'), link: true })).data, { result: 'expired' });
  });

  test('the author’s account opens only with Google, so Apple neither links to it nor opens it', async () => {
    const { cookie } = await setup.signUp('szef');
    await sql("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    assert.deepEqual((await enter({ ...sheet('szef'), link: true }, { cookie })).data, { result: 'googleOnly' });
    await sql("UPDATE users SET apple_sub = 'szef' WHERE login = 'szef'");
    const answer = await enter(sheet('szef'));
    assert.deepEqual([answer.data, answer.session], [{ result: 'googleOnly' }, null]);
  });

  test('a deleted account goes at once, and its link at Apple is ended after it, tried again when Apple does not answer', async () => {
    const { session } = await enter(sheet('ala'));
    revokes = 503;
    const gone = await ask('POST', '/api/me/age', { cookie: session, body: { adult: false } });
    assert.deepEqual(gone.data, { deleted: true });
    assert.equal(await row('ala'), null);
    const worker = setup.server.getWorker();
    const now = Date.now();
    await worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(now) });
    assert.deepEqual(asked.revoke.map((form) => form.get('token')), ['refresh-code-ala']);
    const [waiting] = await all('SELECT * FROM apple_revocations');
    assert.deepEqual([waiting.tries, waiting.next_at > now], [1, true]);
    revokes = 200;
    await worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(now + 120000) });
    assert.deepEqual([asked.revoke.length, await all('SELECT * FROM apple_revocations')], [2, []]);
  });

  test('Apple refusing its code keeps nobody out', async () => {
    const answer = await enter(sheet('ala', { code: 'refused' }));
    assert.deepEqual([answer.data, (await row('ala')).apple_token], [{ result: 'created' }, null]);
  });
});

describe('without APPLE_SIGN_IN', () => {
  const setup = useServer({ ...VARS, APPLE_SIGN_IN: 'off' });
  const { ask } = tools(setup);
  test('the app has neither, and a browser has Google as ever', async () => {
    assert.equal((await ask('POST', '/api/auth/apple', { body: {} })).status, 404);
    assert.equal((await ask('POST', '/api/auth/app/google', { body: {} })).status, 404);
    assert.equal((await ask('GET', `/api/auth/google/start?mode=app&challenge=${'a'.repeat(43)}`, { headers: {} })).location, 'insightrpg://auth?google=unavailable');
    const health = (await ask('GET', '/api/health')).data;
    assert.deepEqual([health.google, health.apple], [false, false]);
    assert.equal((await ask('GET', '/api/health', { headers: {} })).data.google, true);
  });
});
