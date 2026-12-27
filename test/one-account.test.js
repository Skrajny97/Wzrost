// One account on every server of the game (DECISIONS.md, „Jedno konto na
// wszystkich serwerach”; src/server/door.js and behind-door.js): it is server
// 0's, signed in and out only there; server 1 keeps a copy of it, made anew
// at each start there. Two Workers and two databases, as a release of the
// test version leaves them. All names are synthetic.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { COPIED, COPIED_ONCE, deleteEverywhere } from '../src/server/door.js';
import { useTwoServers } from './helpers/two-servers.js';

const DAY = 24 * 3600000;
const PASSWORD = 'tajnehaslo1';
const HERO = { classId: 'warrior', appearance: 'male' };

describe('one account on two servers', () => {
  const { server, ask, signUp, bases, turn } = useTwoServers();
  const users = async (database) => (await database.prepare('SELECT * FROM users ORDER BY id').all()).results;
  const rowOf = async (database, id) => database.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  const names = async (database, id) => (await database.prepare('SELECT name FROM characters WHERE user_id = ? ORDER BY id').bind(id).all()).results.map(({ name }) => name);
  const sessions = async (database, id) => database.prepare('SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?').bind(id).first('count');
  // Says how each server takes the cookie: 200 and 404 (no character) let in.
  const lets = async (cookie) => Promise.all(['/api/characters', '/api/s1/characters'].map(async (path) => (await ask('GET', path, { cookie })).status));
  const signIn = async (login, password = PASSWORD) => (await ask('POST', '/api/auth/login', { body: { identifier: login, password } })).cookie;

  test('it comes in with its number and all that is its own, but never the password', async () => {
    const { cookie, id } = await signUp('wedrowiec');
    const [zero, one] = await bases();
    assert.deepEqual(await users(one), []);
    const here = await ask('GET', '/api/me', { cookie });
    const there = await ask('GET', '/api/s1/me', { cookie });
    // The very same account for the page, also that it has a password; only the
    // server it is on is another (servers.js).
    assert.deepEqual([here.data.user.servers.here.id, there.data.user.servers.here.id], ['0', '1']);
    here.data.user.servers.here = there.data.user.servers.here;
    assert.deepEqual([there.status, there.data], [200, here.data]);
    assert.equal(there.data.user.password, true);
    const [row, copy] = [await rowOf(zero, id), await rowOf(one, id)];
    assert.match(row.password_hash, /^pbkdf2/);
    for (const column of [...COPIED_ONCE, ...COPIED]) if (column !== 'password_hash') assert.equal(copy[column], row[column], column);
    assert.equal(copy.password_hash, 'server 0');
    assert.match(copy.referral_code, /^[A-Z2-9]+$/);
    assert.deepEqual([row.servers, copy.servers], ['1', null]);
    assert.doesNotMatch(JSON.stringify(await users(one)), /pbkdf2/);

    // A character of its own on each, numbered apart.
    assert.equal((await ask('POST', '/api/character', { cookie, body: { ...HERO, name: 'Tutejszy' } })).status, 201);
    assert.equal((await ask('POST', '/api/s1/character', { cookie, body: { ...HERO, name: 'Tamtejszy' } })).status, 201);
    assert.deepEqual([await names(zero, id), await names(one, id)], [['Tutejszy'], ['Tamtejszy']]);
    assert.ok((await one.prepare('SELECT MIN(id) AS first FROM characters').first('first')) >= 1000000);
    const played = async (path) => (await ask('GET', path, { cookie })).data.character.name;
    assert.deepEqual([await played('/api/character'), await played('/api/s1/character')], ['Tutejszy', 'Tamtejszy']);
  });

  test('every column of an account is either copied or each server\'s own', async () => {
    const [zero] = await bases();
    // A new one waits here for a word on which it is.
    const own = [
      'id', 'servers', 'server', 'points_there', 'came_at', 'email_rewarded_at', 'system_points_waiting', 'discord_rewarded_at', 'apple_token', 'seen_at', 'chat_rules_at', 'chat_muted_until', 'chat_moderator', 'trade_off',
      'account_name', 'account_name_key', 'account_name_at', 'account_name_hint', 'translate_consent_at', 'translations_day', 'translations_used', 'translations_returned',
      'news_seen', 'news_asked', 'news_asked_at', 'streak_day', 'streak_at', 'streak_done', 'chest_gold', 'chest_space',
    ];
    const columns = (await zero.prepare("SELECT name FROM pragma_table_info('users')").all()).results.map(({ name }) => name);
    assert.deepEqual([...own, ...COPIED, ...COPIED_ONCE].sort(), columns.sort());
  });

  test('the first question may be any: a session server 1 does not know comes in with it', async () => {
    const { cookie, id } = await signUp('spieszny');
    const { status, data } = await ask('GET', '/api/s1/characters', { cookie });
    assert.deepEqual([status, data.characters], [200, []]);
    const [, one] = await bases();
    assert.equal((await rowOf(one, id)).login, 'spieszny');
  });

  test('one that cannot play yet has come in nowhere, and hears on both what it waits for', async () => {
    const { cookie, id } = await signUp('czekajacy', { confirmed: false });
    const [zero, one] = await bases();
    const waits = async () => {
      const there = await ask('GET', '/api/s1/me', { cookie });
      assert.deepEqual([there.status, there.data], [200, (await ask('GET', '/api/me', { cookie })).data]);
      // As a stranger to all the rest: the content is that server's already.
      assert.equal((await ask('GET', '/api/s1/characters', { cookie })).status, 401);
      assert.equal((await ask('POST', '/api/s1/character', { cookie, body: { ...HERO, name: 'Za wczesnie' } })).status, 401);
      assert.equal((await ask('GET', '/api/s1/content', { cookie })).status, 200);
      assert.equal(await rowOf(one, id), null);
      return there.data.user;
    };
    assert.deepEqual(await waits().then((user) => [user.emailConfirmed, user.ageRequired]), [false, false]);
    // The same for the age an account made with Google is asked for.
    await zero.prepare('UPDATE users SET email_confirmed_at = created_at, age_required = 1, age_confirmed_at = NULL WHERE id = ?').bind(id).run();
    assert.deepEqual(await waits().then((user) => [user.emailConfirmed, user.ageRequired]), [true, true]);
    // Answered there too, as the account's own question.
    assert.equal((await ask('POST', '/api/s1/me/age', { cookie, body: { adult: true } })).status, 200);
    assert.equal((await ask('GET', '/api/s1/characters', { cookie })).status, 200);
    assert.ok((await rowOf(one, id)).age_confirmed_at > 0);
  });

  test('what is asked of the account is server 0\'s to answer, and the copy follows', async () => {
    const { cookie, id } = await signUp('zmienny');
    const [zero, one] = await bases();
    await ask('GET', '/api/s1/me', { cookie });
    // Its own on server 1: the chat's name, and whether it skips the narrator.
    assert.equal((await ask('POST', '/api/s1/account/name', { cookie, body: { name: 'Zmiennik' } })).status, 200);
    assert.equal((await ask('POST', '/api/s1/tutorial/settings', { cookie, body: { skip: true } })).status, 200);
    // The account's: the language, the question of a rating, the phones' key.
    assert.deepEqual((await ask('POST', '/api/s1/me/language', { cookie, body: { language: 'en' } })).data, { language: 'en' });
    assert.deepEqual([(await rowOf(zero, id)).language, (await rowOf(one, id)).language], ['en', 'en']);
    assert.equal((await ask('POST', '/api/s1/account/rating', { cookie })).status, 200);
    // „Masz skończone 18 lat?” of the iPhone app, whose very next request reads the answer.
    const headers = { 'X-Insight-App': 'ios/1' };
    assert.equal((await ask('POST', '/api/s1/me/adult', { cookie, headers, body: { adult: true } })).data.user.parlour, 'yes');
    assert.ok((await rowOf(one, id)).adult_confirmed_at > 0);
    assert.deepEqual(await ask('GET', '/api/s1/push/key', { cookie }), await ask('GET', '/api/push/key', { cookie }));
    assert.equal(await one.prepare("SELECT COUNT(*) AS count FROM server_settings WHERE key = 'vapid'").first('count'), 0);
    // And what changed on server 0 alone, at the next start.
    await zero.prepare("UPDATE users SET email = 'nowy@example.com', google_sub = 'google-zmienny', purchases_blocked = 1 WHERE id = ?").bind(id).run();
    assert.equal((await rowOf(one, id)).email, 'zmienny@example.com');
    const { user } = (await ask('GET', '/api/s1/me', { cookie })).data;
    assert.deepEqual([user.language, user.ratingAsk, user.email, user.google, user.accountName, user.skipTutorials], ['en', false, 'nowy@example.com', true, 'Zmiennik', true]);
    assert.equal((await rowOf(one, id)).purchases_blocked, 1);
    const mine = (await ask('GET', '/api/me', { cookie })).data.user;
    assert.deepEqual([mine.accountName, mine.skipTutorials], [null, false]);
  });

  test('a sign-out, a new password and a session ended in any other way end on both at once', async () => {
    const { cookie, id } = await signUp('ostrozny');
    const phone = await signIn('ostrozny');
    const [zero, one] = await bases();
    assert.deepEqual([await lets(cookie), await lets(phone)], [[200, 200], [200, 200]]);

    // A new password ends the others, not the one that set it.
    const changed = { current: PASSWORD, password: 'nowehaslo22' };
    assert.equal((await ask('POST', '/api/s1/auth/password', { cookie, body: changed })).status, 200);
    assert.deepEqual([await lets(cookie), await lets(phone)], [[200, 200], [401, 401]]);
    // Its copy may lie on server 1 till its time comes: nothing leads to it.
    assert.equal(await sessions(one, id), 2);
    assert.equal((await ask('POST', '/api/s1/character', { cookie: phone, body: { ...HERO, name: 'Zlodziej' } })).status, 401);
    assert.deepEqual(await names(one, id), []);

    // Signed out on either, signed out of the game.
    const again = await signIn('ostrozny', 'nowehaslo22');
    assert.deepEqual(await lets(again), [200, 200]);
    assert.equal((await ask('POST', '/api/s1/auth/logout', { cookie: again })).cookie, '__Host-sid=');
    assert.deepEqual([await lets(again), await lets(cookie)], [[401, 401], [200, 200]]);

    // Ended by hand in the database, or by its time, as well.
    await zero.prepare('UPDATE sessions SET expires_at = ? WHERE user_id = ?').bind(Date.now() - 1, id).run();
    assert.deepEqual(await lets(cookie), [401, 401]);
    const last = await signIn('ostrozny', 'nowehaslo22');
    assert.deepEqual(await lets(last), [200, 200]);
    await zero.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
    assert.deepEqual(await lets(last), [401, 401]);
  });

  test('a session past half of its life is extended on both, with one cookie', async () => {
    const { cookie, id } = await signUp('staly');
    const [zero, one] = await bases();
    assert.equal((await ask('GET', '/api/s1/me', { cookie })).cookie, null);
    await zero.prepare('UPDATE sessions SET expires_at = ? WHERE user_id = ?').bind(Date.now() + 10 * DAY, id).run();
    assert.equal((await ask('GET', '/api/s1/me', { cookie })).cookie, cookie);
    for (const database of [zero, one]) assert.ok((await database.prepare('SELECT expires_at FROM sessions WHERE user_id = ?').bind(id).first('expires_at')) > Date.now() + 29 * DAY);
  });

  test('a stranger with no session, or a made up one, gets no further than anywhere', async () => {
    for (const cookie of [undefined, `__Host-sid=${'x'.repeat(43)}`]) {
      assert.equal((await ask('GET', '/api/s1/me', { cookie })).data.error.code, 'unauthorized');
      assert.equal((await ask('GET', '/api/s1/character', { cookie })).data.error.code, 'unauthorized');
      assert.equal((await ask('GET', '/api/s1/content', { cookie })).status, 200);
    }
    // No account is ever made on server 1: signing up through it makes one here.
    const [zero, one] = await bases();
    const before = await one.prepare('SELECT COUNT(*) AS count FROM users').first('count');
    assert.equal((await ask('POST', '/api/s1/auth/register', { body: { login: 'przybysz', email: 'przybysz@example.com', password: PASSWORD, adult: true } })).status, 201);
    assert.equal(await one.prepare('SELECT COUNT(*) AS count FROM users').first('count'), before);
    assert.equal(await zero.prepare("SELECT COUNT(*) AS count FROM users WHERE login = 'przybysz'").first('count'), 1);
  });

  test('"Usuń konto" deletes it on both, or on neither', async () => {
    const { cookie, id } = await signUp('znikajacy');
    const [zero, one] = await bases();
    for (const path of ['/api/character', '/api/s1/character']) {
      await ask('GET', path.replace('character', 'me'), { cookie });
      assert.equal((await ask('POST', path, { cookie, body: { ...HERO, name: 'Znikacz' } })).status, 201);
    }
    assert.equal((await ask('DELETE', '/api/s1/me', { cookie, body: { login: 'ktos' } })).data.error.code, 'login_mismatch');
    // Server 1 cannot now: nothing goes on server 0 either.
    await one.prepare('ALTER TABLE trades RENAME TO trades_away').run();
    const refused = await ask('DELETE', '/api/s1/me', { cookie, body: { login: 'znikajacy' } });
    assert.deepEqual([refused.status, refused.data.error], [503, { code: 'server_away', message: 'Nie udało się teraz usunąć konta. Spróbuj ponownie za chwilę.' }]);
    assert.deepEqual([await names(zero, id), await names(one, id), await lets(cookie)], [['Znikacz'], ['Znikacz'], [200, 200]]);
    await one.prepare('ALTER TABLE trades_away RENAME TO trades').run();
    assert.equal((await ask('DELETE', '/api/me', { cookie, body: { login: 'znikajacy' } })).status, 200);
    for (const database of [zero, one]) assert.deepEqual([await rowOf(database, id), await names(database, id), await sessions(database, id)], [null, [], 0]);
    assert.deepEqual(await lets(cookie), [401, 401]);
  });

  test('a phone that comes in there while the account is being deleted leaves nothing behind', async () => {
    const done = [];
    const DB = { prepare: () => ({ bind: () => ({ first: async () => '1' }) }) };
    const S1 = { fetch: async (address, { body }) => done.push([address, body]) && new Response('{}') };
    const there = ['https://door/api/forget', '{"id":7}'];
    await deleteEverywhere({ SERVERS: 'on', DB, S1 }, 7, async () => done.push('here'));
    assert.deepEqual(done, [there, 'here', there]);
    // Nobody is asked where there is no other server.
    done.length = 0;
    await deleteEverywhere({ SERVERS: '', DB, S1 }, 7, async () => done.push('here'));
    assert.deepEqual(done, ['here']);
  });

  test('a number, a login or an address given again never brings another person\'s things', async () => {
    const [zero, one] = await bases();
    // Deleted while server 1 was away, and not told of it.
    const goneFromZero = async (login, cookie) => {
      await zero.prepare('UPDATE users SET servers = NULL WHERE login = ?').bind(login).run();
      assert.equal((await ask('DELETE', '/api/me', { cookie, body: { login } })).status, 200);
    };
    const first = await signUp('poprzednik');
    await ask('GET', '/api/s1/me', { cookie: first.cookie });
    assert.equal((await ask('POST', '/api/s1/character', { cookie: first.cookie, body: { ...HERO, name: 'Duch' } })).status, 201);
    await goneFromZero('poprzednik', first.cookie);
    assert.deepEqual(await names(one, first.id), ['Duch']);

    // The next account gets the same number, as SQLite gives them.
    const second = await signUp('nastepca');
    assert.equal(second.id, first.id);
    assert.deepEqual((await ask('GET', '/api/s1/characters', { cookie: second.cookie })).data.characters, []);
    assert.deepEqual([(await rowOf(one, second.id)).login, await names(one, second.id)], ['nastepca', []]);
    assert.equal(await one.prepare("SELECT COUNT(*) AS count FROM characters WHERE name = 'Duch'").first('count'), 0);

    // The same login under another number, whatever its letters' size.
    assert.equal((await ask('POST', '/api/s1/character', { cookie: second.cookie, body: { ...HERO, name: 'Widmo' } })).status, 201);
    await goneFromZero('nastepca', second.cookie);
    await signUp('posrednik');
    const third = await signUp('Nastepca');
    assert.notEqual(third.id, second.id);
    assert.equal((await ask('GET', '/api/s1/me', { cookie: third.cookie })).status, 200);
    assert.deepEqual([(await rowOf(one, third.id)).login, await rowOf(one, second.id), await names(one, second.id)], ['Nastepca', null, []]);

    // An address and a Google account that went from one account to another:
    // the older copy lets go of them, and keeps the rest.
    const from = await signUp('oddajacy');
    const to = await signUp('bioracy');
    await zero.prepare("UPDATE users SET google_sub = 'google-wspolny' WHERE id = ?").bind(from.id).run();
    for (const { cookie } of [from, to]) assert.equal((await ask('GET', '/api/s1/me', { cookie })).status, 200);
    await zero.batch([
      zero.prepare("UPDATE users SET email = 'inny@example.com', google_sub = NULL WHERE id = ?").bind(from.id),
      zero.prepare("UPDATE users SET email = 'oddajacy@example.com', google_sub = 'google-wspolny' WHERE id = ?").bind(to.id),
    ]);
    assert.equal((await ask('GET', '/api/s1/me', { cookie: to.cookie })).data.user.email, 'oddajacy@example.com');
    const left = await rowOf(one, from.id);
    assert.deepEqual([left.login, left.email, left.google_sub], ['oddajacy', null, null]);
    assert.equal((await ask('GET', '/api/s1/me', { cookie: from.cookie })).data.user.email, 'inny@example.com');
  });

  test('server 1 away: nobody comes in, and the game itself plays on', async () => {
    const { cookie } = await signUp('spokojny');
    const [, one] = await bases();
    await one.prepare('ALTER TABLE sessions RENAME TO sessions_away').run();
    const there = await ask('GET', '/api/s1/me', { cookie });
    await one.prepare('ALTER TABLE sessions_away RENAME TO sessions').run();
    assert.deepEqual([there.status, there.data.error.code], [500, 'internal']);
    assert.equal((await ask('GET', '/api/me', { cookie })).status, 200);
    assert.deepEqual(await lets(cookie), [200, 200]);
  });

  test('"authors" lets in the author signed in, and to anybody else there is no server 1', async () => {
    const author = await signUp('autor');
    const other = await signUp('ktokolwiek');
    await turn({ SERVERS: 'authors', AUTHOR_LOGINS: 'autor' });
    const [zero, one] = await bases();
    const nowhere = await ask('GET', '/api/nowhere');
    const paths = ['/me', '/health', '/content', '/characters', '/auth/login'];
    // The author's account counts once it is bound to Google (author.js).
    for (const cookie of [undefined, other.cookie, author.cookie]) for (const path of paths) assert.deepEqual(await ask('GET', `/api/s1${path}`, { cookie }), nowhere, path);
    await zero.prepare("UPDATE users SET google_sub = 'google-' || login").run();
    for (const path of paths) assert.deepEqual(await ask('GET', `/api/s1${path}`, { cookie: other.cookie }), nowhere, path);
    assert.equal((await ask('GET', '/api/s1/health', { cookie: author.cookie })).data.version, 'jeden');
    const { user } = (await ask('GET', '/api/s1/me', { cookie: author.cookie })).data;
    // On server 1, too, the Panel autora is the author's.
    assert.deepEqual([user.login, user.author], ['autor', true]);
    assert.equal((await ask('GET', '/api/s1/author', { cookie: author.cookie })).status, 200);
    assert.deepEqual([(await rowOf(one, author.id)).login, await rowOf(one, other.id)], ['autor', null]);

    // Closed again, "Usuń konto" does not wait for a server that is not there.
    await turn({ SERVERS: '' });
    assert.deepEqual(await ask('GET', '/api/s1/me', { cookie: author.cookie }), nowhere);
    assert.equal((await ask('DELETE', '/api/me', { cookie: author.cookie, body: { login: 'autor' } })).status, 200);
  });
});
