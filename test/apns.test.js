// The iPhone app's notifications (src/server/apns.js), against a stand-in
// for Apple: what the phones get, whose they are, and what becomes of one
// Apple no longer knows. The key is made here, the ids are made up.

import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const APP = { 'X-Insight-App': 'ios/1' };
const HOUR = 3600000;
// The password of every account here (helpers/server.js, signUp).
const PASSWORD = 'tajnehaslo1';
const service = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const phone = (letter) => letter.repeat(64);

const received = [];
let answers = {};
const http = createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const token = request.url.split('/').at(-1);
  received.push({ path: request.url, token, headers: request.headers, body: JSON.parse(body) });
  const [status, reason] = answers[token] ?? [200];
  response.writeHead(status, { 'Content-Type': 'application/json' }).end(reason ? JSON.stringify({ reason }) : '');
});
await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
after(() => http.close());

const VARS = {
  APNS: 'on',
  ENGLISH: 'on',
  APNS_URL: `http://127.0.0.1:${http.address().port}`,
  APPLE_TEAM_ID: 'made-up-team',
  APPLE_SERVICE_KEY_ID: 'made-up-key',
  APPLE_SERVICE_KEY_P8: service.privateKey.export({ type: 'pkcs8', format: 'pem' }),
};

const tools = ({ server, db }) => {
  const ask = async (method, path, { cookie, body, headers = APP } = {}) => {
    const response = await server.fetch(path, { method, headers: { ...headers, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  return { ask, sql: async (text, ...binds) => (await db()).prepare(text).bind(...binds).run(), all: async (text) => (await (await db()).prepare(text).all()).results };
};

describe('notifications of the iPhone app', () => {
  const setup = useServer(VARS);
  const { ask, sql, all } = tools(setup);
  const { call, signUp } = setup;
  beforeEach(() => {
    received.length = 0;
    answers = {};
  });

  const player = async (name) => {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'male' } });
    return cookie;
  };
  // An exploration of the character that ends at `at`.
  const trip = (name, at) =>
    sql("INSERT OR REPLACE INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start) SELECT id, 'hunt', 'fallen-pines', 60, ?, ?, 'x', 100 FROM characters WHERE name = ?", at - HOUR, at, name);
  const run = async (at) => setup.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });

  test('an exploration that ended reaches the player’s phone, signed with the game’s key, in the account’s words, with the place it opens', async () => {
    const cookie = await player('Gracz');
    assert.equal((await ask('POST', '/api/push/apns', { cookie, body: { token: phone('a'), sandbox: false } })).status, 200);
    const now = Date.now();
    await run(now);
    await trip('Gracz', now + 30000);
    await run(now + 60000);
    assert.equal(received.length, 1, JSON.stringify(await all('SELECT * FROM activities')));
    const [{ path, headers, body }] = received;
    assert.equal(path, `/3/device/${phone('a')}`);
    assert.deepEqual([headers['apns-topic'], headers['apns-push-type'], headers['apns-priority']], ['com.insightrpg.app', 'alert', '10']);
    assert.ok(headers['apns-collapse-id']);
    assert.ok(body.aps.alert.title && body.aps.alert.body && body.url.startsWith('#/'));
    const [head, claims, signature] = headers.authorization.replace('bearer ', '').split('.');
    assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', kid: 'made-up-key' });
    assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).iss, 'made-up-team');
    assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: service.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
    // Apple wants one signature for many messages, not a new one each time.
    await trip('Gracz', now + 90000);
    await run(now + 120000);
    assert.equal(received.length, 2);
    assert.equal(received[1].headers.authorization, headers.authorization);
  });

  test('a phone belongs to the account last signed in on it; one Apple no longer knows is forgotten, one it cannot reach now is not', async () => {
    const [first, second] = [await player('Pierwszy'), await player('Drugi')];
    await ask('POST', '/api/push/apns', { cookie: first, body: { token: phone('b') } });
    await ask('POST', '/api/push/apns', { cookie: second, body: { token: phone('b') } });
    assert.equal((await all('SELECT * FROM apns_devices')).length, 1);
    for (const letter of ['c', 'd', 'e']) await ask('POST', '/api/push/apns', { cookie: second, body: { token: phone(letter) } });
    answers = { [phone('b')]: [410, 'Unregistered'], [phone('c')]: [400, 'BadDeviceToken'], [phone('d')]: [503, 'ServiceUnavailable'] };
    const now = Date.now();
    await run(now);
    await trip('Pierwszy', now + 30000);
    await trip('Drugi', now + 30000);
    await run(now + 60000);
    assert.deepEqual(received.map((one) => one.token).sort(), ['b', 'c', 'd', 'e'].map(phone), 'nothing for the first account, whose phone it was');
    assert.deepEqual((await all('SELECT token FROM apns_devices ORDER BY token')).map((one) => one.token), [phone('d'), phone('e')]);
  });

  test('switched off, only by its own account; gone with a new password; at most ten phones', async () => {
    const [mine, other] = [await player('Moj'), await player('Cudzy')];
    const count = async () => (await all('SELECT * FROM apns_devices')).length;
    await ask('POST', '/api/push/apns', { cookie: mine, body: { token: phone('a') } });
    await ask('POST', '/api/push/apns/remove', { cookie: other, body: { token: phone('a') } });
    assert.equal(await count(), 1);
    await ask('POST', '/api/push/apns/remove', { cookie: mine, body: { token: phone('a') } });
    assert.equal(await count(), 0);
    for (let index = 0; index < 12; index += 1) await ask('POST', '/api/push/apns', { cookie: mine, body: { token: `${index.toString(16)}`.repeat(64) } });
    assert.equal(await count(), 10);
    for (const token of ['', 'zz', 'a/../../x', `${phone('a')}?x=1`, 7]) assert.equal((await ask('POST', '/api/push/apns', { cookie: mine, body: { token } })).data.error.code, 'invalid_device');
    assert.equal((await call('POST', '/api/auth/password', { cookie: mine, body: { current: PASSWORD, password: 'nowehaslo123' } })).status, 200);
    assert.equal(await count(), 0, 'whoever had the account before gets nothing more');
    await ask('POST', '/api/push/apns', { cookie: other, body: { token: phone('f') } });
    await call('DELETE', '/api/me', { cookie: other, body: { login: 'cudzy' } });
    assert.equal(await count(), 0, 'nor a phone of an account deleted');
  });

  // 3272 A: what a player wrote never goes to Apple, only that they did. In a
  // browser the same notice has the words, encrypted (chat-mentions.test.js).
  test('a message of the chat comes without its words: private or in the guild, in both languages; a tag on an open channel sends none', async () => {
    const [mira, olek] = [await player('Mira'), await player('Olek')];
    await sql("UPDATE characters SET level = 30, gold = 5000, appearance = 'female' WHERE name = 'Mira'");
    await sql("UPDATE characters SET level = 30 WHERE name = 'Olek'");
    for (const cookie of [mira, olek]) await call('POST', '/api/chat/rules', { cookie });
    await ask('POST', '/api/push/apns', { cookie: olek, body: { token: phone('a') } });
    const founded = await call('POST', '/api/guild/found', { cookie: mira, body: { name: 'Leśni Bracia', tag: 'LB' } });
    await call('POST', '/api/guild/invite', { cookie: mira, body: { name: 'Olek' } });
    assert.equal((await call('POST', '/api/guild/accept', { cookie: olek, body: { guildId: founded.data.guild.id } })).status, 200);
    const [{ id: olekId }] = await all("SELECT id FROM characters WHERE name = 'Olek'");
    const SAID = 'tajemnica';
    let clock = Date.now();
    await run(clock);
    const heard = async (body) => {
      received.length = 0;
      await sql('UPDATE chat_messages SET created_at = created_at - 3600000');
      await sql('UPDATE chat_mentions SET created_at = created_at - 3600000');
      assert.equal((await call('POST', '/api/chat', { cookie: mira, body })).status, 201);
      clock += 60000;
      await sql('UPDATE chat_messages SET created_at = ? WHERE id = (SELECT MAX(id) FROM chat_messages)', clock - 1000);
      await sql('UPDATE chat_mentions SET created_at = ? WHERE message_id = (SELECT MAX(id) FROM chat_messages)', clock - 1000);
      await run(clock);
      if (received.length === 0) return null;
      assert.ok(!JSON.stringify(received).includes(SAID), 'the words of the message went to Apple');
      return Object.values(received[0].body.aps.alert);
    };
    assert.deepEqual(await heard({ with: olekId, text: `Hej, ${SAID}` }), ['Czat: prywatna rozmowa', 'Mira napisała do Ciebie.']);
    assert.deepEqual(await heard({ channel: 'guild', text: `@Olek ${SAID}` }), ['Czat: Gildia', 'Mira oznaczyła Cię na czacie.']);
    assert.deepEqual(await heard({ channel: 'guild', text: `@wszyscy ${SAID}` }), ['Czat: Gildia', 'Mira oznaczyła całą gildię na czacie.']);
    assert.equal(await heard({ channel: 'global', text: `@Olek ${SAID}` }), null);
    await sql("UPDATE users SET language = 'en' WHERE login = 'olek'");
    assert.deepEqual(await heard({ with: olekId, text: SAID }), ['Chat: private conversation', 'Mira wrote to you.']);
  });

  test('only from the app', async () => {
    const cookie = await player('Web');
    assert.equal((await ask('POST', '/api/push/apns', { cookie, headers: {}, body: { token: phone('a') } })).status, 404);
    assert.deepEqual([(await ask('GET', '/api/health')).data.push, 'push' in (await ask('GET', '/api/health', { headers: {} })).data], [true, false]);
  });
});

// A new kind of notice asks whom to write to by PHONES, or it never reaches
// an iPhone (the guild applications of 0.8.58 did not).
test('only the browsers’ own files know of their phones by themselves', () => {
  const folder = new URL('../src/server/', import.meta.url);
  const files = readdirSync(folder).filter((name) => name.endsWith('.js') && /push_subscriptions/.test(readFileSync(new URL(name, folder), 'utf8')));
  assert.deepEqual(files.sort(), ['apns.js', 'password.js', 'push.js']);
});

describe('without APNS', () => {
  const setup = useServer({ ...VARS, APNS: undefined });
  const { ask } = tools(setup);
  test('the app is not offered them', async () => {
    const { cookie } = await setup.signUp('gracz');
    assert.equal((await ask('GET', '/api/health')).data.push, false);
    assert.equal((await ask('POST', '/api/push/apns', { cookie, body: { token: phone('a') } })).status, 404);
  });
});
