// An account's phones hear of both servers (DECISIONS.md, „Telefony słyszą oba
// serwery”; src/server/push.js): they are server 0's, whose cron asks server 1
// every minute what came due there and sends it with its own, under the
// server's name. Two Workers and two databases, as a release leaves them, a
// browser's push service and Apple played by one local server. All names are
// made up.

import assert from 'node:assert/strict';
import { createECDH, generateKeyPairSync, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { useTwoServers } from './helpers/two-servers.js';

const MINUTE = 60000;
const received = [];
const services = createServer(async (request, response) => {
  const parts = [];
  for await (const part of request) parts.push(part);
  received.push({ path: request.url, headers: request.headers, body: Buffer.concat(parts) });
  response.writeHead(request.url.startsWith('/3/device/') ? 200 : 201).end();
});
await new Promise((resolve) => services.listen(0, '127.0.0.1', resolve));
after(() => services.close());
const address = `http://127.0.0.1:${services.address().port}`;

const APP = { 'X-Insight-App': 'ios/1' };

describe('the phones of an account hear of both servers', () => {
  const { zero, other, ask, signUp, bases } = useTwoServers({
    ENGLISH: 'on',
    PUSH_TEST_HOSTS: '127.0.0.1',
    APNS: 'on',
    APNS_URL: address,
    APPLE_TEAM_ID: 'ZESPOL',
    APPLE_SERVICE_KEY_ID: 'KLUCZ',
    APPLE_SERVICE_KEY_P8: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
  });
  const cron = (worker, at) => worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  // Each test in an hour of its own, as the cron never goes back in time.
  let now = Date.now();
  beforeEach(() => {
    received.length = 0;
    now += 60 * MINUTE;
  });

  // An account with a character on each server ("on", the ways to them) and, as
  // asked, an iPhone and a browser, both told to the last one's address, as a
  // page on it does.
  async function player(login, { phones = true, on = ['', '/s1'] } = {}) {
    const { cookie, id } = await signUp(login);
    await ask('GET', `/api${on.at(-1)}/me`, { cookie });
    for (const at of on) assert.equal((await ask('POST', `/api${at}/character`, { cookie, body: { name: `${login[0].toUpperCase()}${login.slice(1)}`, classId: 'mage', appearance: 'female' } })).status, 201);
    if (phones) {
      const token = randomBytes(32).toString('hex');
      assert.equal((await ask('POST', `/api${on.at(-1)}/push/apns`, { cookie, headers: APP, body: { token, sandbox: false } })).status, 200);
      const keys = { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: randomBytes(16).toString('base64url') };
      assert.equal((await ask('POST', `/api${on.at(-1)}/push/subscribe`, { cookie, body: { endpoint: `${address}/push/${login}`, keys } })).status, 200);
    }
    return { cookie, id };
  }
  // A build of the camp that ends at `at`, on the server `on`.
  async function builds(on, { id }, at) {
    const database = (await bases())[on];
    const character = await database.prepare('SELECT id FROM characters WHERE user_id = ?').bind(id).first('id');
    await database.prepare("INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'campfire', 1, ?, ?)").bind(character, at - 5 * MINUTE, at).run();
  }
  // What came to iPhones: the title, the place it opens and what it replaces.
  const told = () =>
    received
      .filter(({ path }) => path.startsWith('/3/device/'))
      .map(({ headers, body }) => ({ ...JSON.parse(body), tag: headers['apns-collapse-id'] }))
      .map(({ aps, url, tag }) => [aps.alert.title, url, tag])
      .sort(([one], [two]) => (one < two ? -1 : 1));
  const topics = () => received.filter(({ path }) => path.startsWith('/push/')).map(({ headers }) => headers.topic).sort();

  test("server 1's news comes under its name, beside the game's own, once", async () => {
    const who = await player('sluchajaca');
    const [first, second] = await bases();
    const phones = 'SELECT (SELECT COUNT(*) FROM push_subscriptions) + (SELECT COUNT(*) FROM apns_devices) AS count';
    assert.deepEqual([await first.prepare(phones).first('count'), await second.prepare(phones).first('count')], [2, 0], 'the phones are kept in one place');
    for (const on of [0, 1]) await builds(on, who, now);
    // Server 1's own cron sends nothing and takes nothing away.
    await cron(other(), now + 20000);
    assert.equal(received.length, 0);
    await cron(zero(), now + 20000);
    assert.deepEqual(told(), [['Koniec budowy', '#/s0/oboz', 'build'], ['Koniec budowy · Serwer 1', '#/s1/oboz', 's1-build']]);
    assert.deepEqual(topics(), ['build', 's1-build']);
    for (const minute of [1, 2]) await cron(zero(), now + 20000 + minute * MINUTE);
    assert.equal(received.length, 4);
  });

  // A page from before the servers, as an iPhone app not yet brought up to date
  // has, knows no address with a server (27.12.2026).
  test('for an account that has never been to server 1 they lead where they always have', async () => {
    const who = await player('domowa', { on: [''] });
    await builds(0, who, now);
    await cron(zero(), now + 20000);
    assert.deepEqual(told(), [['Koniec budowy', '#/oboz', 'build']]);
    assert.deepEqual(topics(), ['build']);
  });

  test("in the account's language, and to nobody without a phone", async () => {
    const [who, quiet] = [await player('listener'), await player('cicha', { phones: false })];
    assert.equal((await ask('POST', '/api/me/language', { cookie: who.cookie, body: { language: 'en' } })).status, 200);
    await ask('GET', '/api/s1/me', { cookie: who.cookie });
    for (const one of [who, quiet]) await builds(1, one, now);
    await cron(zero(), now + 20000);
    assert.deepEqual(told(), [['Build complete · Server 1', '#/s1/oboz', 's1-build']]);
  });

  test("server 1 not answering keeps nobody's news on server 0, and its own comes a minute later", async () => {
    const who = await player('spozniona');
    for (const on of [0, 1]) await builds(on, who, now);
    const [, second] = await bases();
    await second.prepare('ALTER TABLE server_settings RENAME TO server_settings_away').run();
    await cron(zero(), now + 20000);
    assert.deepEqual(told().map(([title]) => title), ['Koniec budowy']);
    await second.prepare('ALTER TABLE server_settings_away RENAME TO server_settings').run();
    received.length = 0;
    await cron(zero(), now + 20000 + MINUTE);
    assert.deepEqual(told().map(([title]) => title), ['Koniec budowy · Serwer 1']);
  });

  test('a new password forgets the phones for both servers at once', async () => {
    const who = await player('ostrozna');
    assert.equal((await ask('POST', '/api/auth/password', { cookie: who.cookie, body: { current: 'tajnehaslo1', password: 'nowehaslo22' } })).status, 200);
    for (const on of [0, 1]) await builds(on, who, now);
    await cron(zero(), now + 20000);
    assert.equal(received.length, 0);
  });
});
