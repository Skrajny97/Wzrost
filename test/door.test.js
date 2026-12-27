// The door to server 1 (src/server/door.js; DECISIONS.md, „Serwer 1: własna
// baza i własny Worker za drzwiami”): what it lets through and to whom, first
// with a stand-in for server 1, then with two Workers and two databases. The
// account that goes through it is in test/one-account.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import game from '../src/server/index.js';
import { useTwoServers } from './helpers/two-servers.js';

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
    for (const env of [{}, { SERVERS: '' }, { SERVERS: '', S1 }, { S1 }, { SERVERS: 'on' }, { SERVERS: 'authors' }, { SERVERS: 'ON', S1 }, { SERVERS: 'authors', S1 }]) {
      for (const path of ['/api/s1/health', '/api/s1/me', '/api/s1/content', '/api/s1/auth/login']) {
        await closed(env, path);
        await closed(env, path, { method: 'POST', headers: { 'Accept-Language': 'en' } });
      }
    }
    // Open, too, to no server but the one there is.
    for (const path of ['/api/s1', '/api/s0/health', '/api/s2/health', '/api/s11/health', '/api/%731/health']) await closed({ SERVERS: 'on', S1 }, path);
  });

  test('open, the request goes on as it came, and the answer comes back as it was', async () => {
    const request = new Request(`${ADDRESS}/api/s1/content?a=b`, { headers: { 'X-Lang': 'en' } });
    const answer = await game.fetch(request, { SERVERS: 'on', S1 });
    assert.deepEqual([came.length, came.pop() === request], [1, true]);
    assert.deepEqual([answer.status, answer.headers.get('X-Mine'), await answer.text()], [203, 'tak', 'od serwera 1']);
  });

  test('server 1 gone is an error of the server, not a page that hangs', async (context) => {
    context.mock.method(console, 'error', () => {});
    const gone = { fetch: async () => Promise.reject(new Error('nie ma')) };
    const [status, , body] = await whole(await ask({ SERVERS: 'on', S1: gone }, '/api/s1/health'));
    assert.deepEqual([status, JSON.parse(body).error.code], [500, 'internal']);
  });

  test('what the door says to server 1 by itself, nobody else can say to anyone', async () => {
    const account = { account: { id: 1, login: 'obcy', created_at: 1 }, session: { id: 'x', expiresAt: 1e15 } };
    for (const path of ['/api/account', '/api/forget', '/api/payment-news', '/api/taken', '/api/token', '/api/purchase', '/api/stop']) {
      const init = { method: 'POST', body: JSON.stringify(account) };
      const nowhere = await whole(await ask({}, '/api/nowhere', init));
      // By the game's own address, and through the door, where the address is
      // only server 1's own, which has none such.
      assert.deepEqual(await whole(await ask({}, path, init)), nowhere);
      assert.deepEqual(await whole(await game.fetch(new Request(ADDRESS + path.replace('/api', '/api/s1'), init), { THIS_SERVER: '1' })), nowhere);
    }
  });
});

describe('two servers', () => {
  const { server, other, ask } = useTwoServers();
  const health = async (path, headers) => (await ask('GET', path, { headers })).data;

  test('each answers for itself', async () => {
    const mine = await health('/api/health');
    const its = await health('/api/s1/health', { 'X-Ask': '3' });
    assert.deepEqual([mine.version, mine.registration], ['zero', true]);
    assert.deepEqual([its.ok, its.version, its.registration, Number.isInteger(its.wait), its.together], [true, 'jeden', false, true, true]);
    assert.equal('together' in mine, false);
    // The whole of the game is there for whoever asks, but its accounts.
    assert.equal((await ask('GET', '/api/s1/content')).status, 200);
    assert.deepEqual((await ask('GET', '/api/s1/character')).data.error.code, 'unauthorized');
    assert.equal((await ask('GET', '/api/s1/nowhere')).status, 404);
  });

  test('the address and the country of whoever asks come along', async () => {
    const said = async (address, country, more) => (await server.fetch('/api/s1/health', { headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-Address': address, 'X-Country': country, ...more }, cf: { country: 'PL' } })).json();
    // Also where the door leaves a cookie behind, as its session has ended.
    for (const more of [{}, { Cookie: `__Host-sid=${'a'.repeat(43)}` }]) {
      const right = await said('203.0.113.7', 'PL', more);
      assert.deepEqual([right.version, right.address, right.country], ['jeden', true, true]);
      assert.doesNotMatch(JSON.stringify(right), /203\.0|PL/);
      const wrong = await said('203.0.113.8', 'DE', more);
      assert.deepEqual([wrong.address, wrong.country], [false, false]);
    }
  });

  test('server 1 on its empty database goes through its minute without an error', async () => {
    server.clearLogs();
    // At midnight on a Monday most of the jobs have something to do.
    for (const at of ['2027-01-03T23:00:00Z', '2027-01-04T12:34:00Z']) await other().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
    assert.deepEqual(server.getLogs().filter(({ level }) => level === 'error').map(({ message }) => message), []);
  });
});
