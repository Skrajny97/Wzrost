// The door to server 1 (src/server/door.js; DECISIONS.md, „Serwer 1: własna
// baza i własny Worker za drzwiami”): what it lets through and to whom, first
// with a stand-in for server 1, then with two Workers and two databases, run
// by the very configurations a release writes (tools/servers.mjs).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { createTestHarness } from 'wrangler';

import game from '../src/server/index.js';
import { settings } from '../tools/legal-pages.mjs';
import { serverConfig, withDoor } from '../tools/servers.mjs';

const ADDRESS = 'https://insightrpg.com';
// The whole answer: its status, every header and every byte.
const whole = async (response) => [response.status, Object.fromEntries(response.headers), await response.text()];

describe('the door', () => {
  // Server 1, which keeps what came to it.
  const came = [];
  const S1 = {
    fetch: async (request) => {
      came.push(request);
      return new Response('od serwera 1', { status: 203, headers: { 'X-Mine': 'tak' } });
    },
  };
  const ask = (env, path, init) => game.fetch(new Request(ADDRESS + path, init), env);
  const closed = async (env, path, init) => {
    // As any address the game does not know.
    assert.deepEqual(await whole(await ask(env, path, init)), await whole(await ask({}, '/api/nowhere', init)), `${JSON.stringify(env)} ${init?.method ?? ''} ${path}`);
    assert.equal(came.length, 0);
  };

  test('where it is closed, or leads nowhere, there is no such address', async () => {
    for (const env of [{}, { SERVERS: '' }, { SERVERS: '', S1 }, { S1 }, { SERVERS: 'on' }, { SERVERS: 'authors' }, { SERVERS: 'ON', S1 }]) {
      await closed(env, '/api/s1/health');
      await closed(env, '/api/s1/health', { headers: { 'Accept-Language': 'en' } });
    }
  });

  test('open, it lets one question through, and nothing else', async () => {
    const env = { SERVERS: 'on', S1 };
    for (const path of ['/api/s1/', '/api/s1/me', '/api/s1/content', '/api/s1/health/', '/api/s1/healthy', '/api/s1/s1/health', '/api/s1/api/health', '/api/s0/health', '/api/s2/health', '/api/s11/health', '/api/%731/health']) await closed(env, path);
    for (const method of ['POST', 'PUT', 'DELETE']) for (const path of ['/api/s1/health', '/api/s1/auth/login']) await closed(env, path, { method });
    const request = new Request(`${ADDRESS}/api/s1/health?a=b`, { headers: { Cookie: 'c=d' } });
    const answer = await game.fetch(request, env);
    // Whole both ways: the very request, and server 1's own answer.
    assert.deepEqual([came.length, came.pop() === request], [1, true]);
    assert.deepEqual([answer.status, answer.headers.get('X-Mine'), await answer.text()], [203, 'tak', 'od serwera 1']);
  });

  test('server 1 gone is an error of the server, not a page that hangs', async (context) => {
    context.mock.method(console, 'error', () => {});
    const gone = { fetch: async () => Promise.reject(new Error('nie ma')) };
    const [status, , body] = await whole(await ask({ SERVERS: 'on', S1: gone }, '/api/s1/health'));
    assert.deepEqual([status, JSON.parse(body).error.code], [500, 'internal']);
  });
});

describe('two servers', () => {
  const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  // The test version's, as a release of it leaves them; without Workers AI,
  // which has no local stand-in.
  const { env, ...top } = settings(withDoor(text, 'test'));
  const own = { ...top, ...env.test };
  delete own.ai;
  const one = serverConfig(settings(text), 'test');
  const VARS = { APP_VERSION: 'zero', REGISTRATION: '', TEST_LOGINS: '' };
  const server = createTestHarness({
    workers: [{ config: { ...own, vars: { ...own.vars, ...VARS } } }, { config: { ...one, vars: { ...one.vars, APP_VERSION: 'jeden' } } }],
  });
  const other = () => server.getWorker(one.name);
  const base = async (worker) => (await worker.getEnv()).DB;
  before(async () => {
    await server.listen();
    for (const worker of [server.getWorker(), other()]) await worker.applyD1Migrations('DB');
  });
  after(() => server.close());

  const health = async (path, init) => (await server.fetch(path, init)).json();
  const post = (worker, path, body, cookie) => worker.fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) }, body: JSON.stringify(body) });

  test('each answers for itself', async () => {
    const mine = await health('/api/health');
    const its = await health('/api/s1/health', { headers: { 'X-Ask': '3' } });
    assert.deepEqual([mine.version, mine.registration], ['zero', true]);
    assert.deepEqual([its.ok, its.version, its.registration, Number.isInteger(its.wait)], [true, 'jeden', false, true]);
  });

  test('the address and the country of whoever asks come along', async () => {
    const said = (address, country) => health('/api/s1/health', { headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-Address': address, 'X-Country': country }, cf: { country: 'PL' } });
    const right = await said('203.0.113.7', 'PL');
    assert.deepEqual([right.address, right.country], [true, true]);
    assert.doesNotMatch(JSON.stringify(right), /203\.0|PL/);
    const wrong = await said('203.0.113.8', 'DE');
    assert.deepEqual([wrong.address, wrong.country], [false, false]);
  });

  test('server 1 on its empty database goes through its minute without an error', async () => {
    server.clearLogs();
    // At midnight on a Monday most of the jobs have something to do.
    for (const at of ['2027-01-03T23:00:00Z', '2027-01-04T12:34:00Z']) await other().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
    assert.deepEqual(server.getLogs().filter(({ level }) => level === 'error').map(({ message }) => message), []);
  });

  test('an account of both has a character on each, server 1\'s numbered from a million', async () => {
    const made = await post(server.getWorker(), '/api/auth/register', { login: 'gracz', email: 'gracz@example.com', password: 'tajnehaslo1', adult: true });
    const cookie = made.headers.get('Set-Cookie').split(';')[0];
    const [mine, its] = [await base(server.getWorker()), await base(other())];
    await mine.prepare('UPDATE users SET email_confirmed_at = created_at').run();
    // No account is made on server 1: its row and its session are copied there
    // (step 3 of the plan does it as the player comes in).
    assert.equal((await post(other(), '/api/s1/auth/register', { login: 'obcy', email: 'obcy@example.com', password: 'tajnehaslo1', adult: true })).status, 403);
    for (const table of ['users', 'sessions']) {
      for (const row of (await mine.prepare(`SELECT * FROM ${table}`).all()).results) {
        await its.prepare(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`).bind(...Object.values(row)).run();
      }
    }
    for (const [worker, path] of [[server.getWorker(), '/api/character'], [other(), '/api/s1/character']]) {
      for (const name of ['Pierwszy', 'Drugi']) assert.equal((await post(worker, path, { name, classId: 'warrior', appearance: 'male' }, cookie)).status, 201, path);
    }
    const numbers = async (database) => (await database.prepare('SELECT id FROM characters ORDER BY id').all()).results.map(({ id }) => id);
    assert.deepEqual([await numbers(mine), await numbers(its)], [[1, 2], [1000000, 1000001]]);
  });

  test('"authors" opens it to the author signed in, and to nobody else', async () => {
    await server.update((options) => ({ workers: [{ config: { ...own, vars: { ...own.vars, ...VARS, SERVERS: 'authors', AUTHOR_LOGINS: 'autor' } } }, options.workers[1]] }));
    const cookies = {};
    for (const login of ['autor', 'inny']) {
      const made = await post(server.getWorker(), '/api/auth/register', { login, email: `${login}@example.com`, password: 'tajnehaslo1', adult: true });
      cookies[login] = made.headers.get('Set-Cookie').split(';')[0];
    }
    const asked = async (Cookie) => whole(await server.fetch('/api/s1/health', { headers: Cookie ? { Cookie } : {} }));
    const nowhere = await whole(await server.fetch('/api/nowhere'));
    assert.deepEqual(await asked(), nowhere);
    assert.deepEqual(await asked(cookies.inny), nowhere);
    // The author's account counts once it is bound to Google (author.js).
    assert.deepEqual(await asked(cookies.autor), nowhere);
    await (await base(server.getWorker())).prepare("UPDATE users SET google_sub = login").run();
    assert.deepEqual(await asked(cookies.inny), nowhere);
    const [status, , body] = await asked(cookies.autor);
    assert.deepEqual([status, JSON.parse(body).version], [200, 'jeden']);
  });
});
