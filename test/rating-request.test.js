// The request to rate the game in the Sklep Play (#396; the author,
// 16.12.2026): an account is asked once, at an entry into the game in the
// app from the Sklep Play with a character of level 20 or more, and the
// server keeps when (src/server/accounts.js ratingAsked, sessions.js
// userView). No reward: Google Play's rules forbid rewards for ratings.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

describe('the request to rate the game in the Sklep Play', () => {
  // The server's clock from the tests (X-Test-Now), for the time kept.
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on' });
  const me = async (cookie) => (await call('GET', '/api/me', { cookie })).data.user;
  const askedAt = async () => (await (await db()).prepare('SELECT rating_asked_at FROM users WHERE login = ?').bind('oceniajacy').first()).rating_asked_at;

  test('an account is asked once, and the first time is kept', async () => {
    const { cookie } = await signUp('oceniajacy');
    assert.equal((await me(cookie)).ratingAsk, true);
    const now = Date.parse('2026-12-16T12:00:00Z');
    const first = await call('POST', '/api/account/rating', { cookie, now });
    assert.equal(first.status, 200);
    assert.deepEqual(first.data, { ratingAsk: false });
    assert.equal((await me(cookie)).ratingAsk, false);
    assert.equal(await askedAt(), now);
    // Again, later: still asked, at the first time.
    assert.deepEqual((await call('POST', '/api/account/rating', { cookie, now: now + 3600000 })).data, { ratingAsk: false });
    assert.equal(await askedAt(), now);
  });

  test('only for a signed-in account', async () => {
    assert.equal((await call('POST', '/api/account/rating')).status, 401);
  });

  test('the page gets its level and its words', async () => {
    const { data } = await call('GET', '/api/content');
    assert.equal(data.community.rating.level, 20);
    assert.deepEqual(Object.keys(data.community.rating.texts).sort(), ['hint', 'later', 'rate', 'row', 'text', 'title']);
    assert.equal(data.community.rating.texts.title, 'Oceń Insight w Sklepie Play');
  });
});
