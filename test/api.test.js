// End-to-end API tests: the Worker runs in the local Workers runtime with a
// fresh local D1 database per test, built from wrangler.jsonc and migrations/.

import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { MAX_FAILURES } from '../src/server/throttle.js';
import { useServer } from './helpers/server.js';

const { server, call, db, signUp } = useServer();
const DAY_MS = 24 * 60 * 60 * 1000;

// Registration needs an e-mail: a test that names none gets one of its own;
// and the player's "Mam co najmniej 16 lat", unless the test says otherwise.
const register = (body) =>
  call('POST', '/api/auth/register', { body: { adult: true, ...('email' in body ? body : { ...body, email: `${String(body.login).toLowerCase()}@example.com` }) } });
const login = (identifier, password) => call('POST', '/api/auth/login', { body: { identifier, password } });

describe('health', () => {
  test('reports server time and version', async () => {
    const before = Date.now();
    const { status, data, headers } = await call('GET', '/api/health');
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.version, 'dev');
    // Without the Google client secrets the Google buttons stay hidden.
    assert.equal(data.google, false);
    // The game takes new accounts (the test version does not: test-version.test.js).
    assert.equal(data.registration, true);
    assert.ok(data.time >= before - 1000 && data.time <= Date.now() + 1000);
    assert.equal(headers.get('Cache-Control'), 'no-store');
    assert.ok(!('wait' in data) && !('address' in data));
  });

  test('tells the check after a deployment how far the database is and whether it sees the caller\'s address', async () => {
    const ask = async (headers) => (await server.fetch('/api/health', { headers })).json();
    const { wait } = await ask({ 'X-Ask': '3' });
    assert.ok(Number.isInteger(wait) && wait >= 0);
    for (const none of ['0', '-5', 'x', '']) assert.ok(!('wait' in (await ask({ 'X-Ask': none }))), none);
    const seen = (said, own) => ask({ 'X-Address': said, 'CF-Connecting-IP': own }).then(({ address }) => address);
    assert.deepEqual([await seen('203.0.113.7', '203.0.113.7'), await seen('203.0.113.7', '203.0.113.8')], [true, false]);
  });
});

describe('the game content', () => {
  test('a page that names its version and language keeps it until the next version', async () => {
    const kept = async (query) => (await call('GET', `/api/content${query}`)).headers.get('Cache-Control');
    assert.equal(await kept('?v=dev&lang=pl'), 'private, max-age=31536000, immutable');
    // Without them, of another version, or in a language the answer is not in: asked for each time.
    for (const other of ['', '?v=dev', '?lang=pl', '?v=0.8.1&lang=pl', '?v=dev&lang=en']) assert.equal(await kept(other), 'no-store', other);
  });
});

describe('registration', () => {
  test('creates the account and signs in', async () => {
    const { status, data, cookie } = await register({
      login: 'Karol_97',
      email: 'Karol@Example.com',
      password: 'tajnehaslo1',
    });
    assert.equal(status, 201);
    assert.deepEqual(Object.keys(data.user).sort(), ['accountName', 'accountNameFrom', 'accountNameHint', 'ageRequired', 'author', 'createdAt', 'discord', 'discordRewarded', 'email', 'emailConfirmed', 'emailRequired', 'google', 'login', 'password', 'ratingAsk', 'skipTutorials', 'testMode', 'tutorialTests']);
    // No Discord account linked for the draws yet, nor its Punkty Systemu
    // (discord.js).
    assert.equal(data.user.discord, null);
    assert.equal(data.user.discordRewarded, false);
    // No account name yet, the chat's hint to come (832 A, names.js).
    assert.deepEqual([data.user.accountName, data.user.accountNameFrom, data.user.accountNameHint], [null, 0, true]);
    // To be asked once for a rating in the Sklep Play (#396, rating.js).
    assert.equal(data.user.ratingAsk, true);
    // A password to change in the Ustawienia (838 A, password.js).
    assert.equal(data.user.password, true);
    assert.equal(data.user.author, false);
    // "Pomijaj objaśnienia narratora" starts off (tutorial.js).
    assert.equal(data.user.skipTutorials, false);
    assert.equal(data.user.google, false);
    // It waits for the link sent to its e-mail (the e-mail confirmation tests below).
    assert.equal(data.emailSent, true);
    assert.equal(data.user.emailConfirmed, false);
    assert.equal(data.user.emailRequired, true);
    // In tests every account has test mode (test/helpers/server.js).
    assert.equal(data.user.testMode, true);
    assert.equal(data.user.login, 'Karol_97');
    assert.equal(data.user.email, 'karol@example.com');
    assert.match(cookie, /^__Host-sid=[A-Za-z0-9_-]{43}$/);

    const me = await call('GET', '/api/me', { cookie });
    assert.equal(me.status, 200);
    assert.deepEqual(me.data.user, data.user);
  });

  test('stores only hashes of the password and the session token', async () => {
    const { cookie } = await register({ login: 'karol', password: 'tajnehaslo1' });
    const user = await (await db()).prepare('SELECT password_hash FROM users').first();
    assert.match(user.password_hash, /^pbkdf2-sha256\$/);
    assert.ok(!user.password_hash.includes('tajnehaslo1'));
    const session = await (await db()).prepare('SELECT id FROM sessions').first();
    assert.match(session.id, /^[0-9a-f]{64}$/);
    assert.ok(!cookie.includes(session.id));
  });

  test('needs an e-mail', async () => {
    for (const body of [{ login: 'bez_maila', email: '', password: 'tajnehaslo1' }, { login: 'tez_bez', email: undefined, password: 'tajnehaslo1' }]) {
      const { status, data, cookie } = await call('POST', '/api/auth/register', { body });
      assert.equal(status, 400);
      assert.equal(data.error.code, 'email_required');
      assert.equal(cookie, null);
    }
    const { count } = await (await db()).prepare('SELECT COUNT(*) AS count FROM users').first();
    assert.equal(count, 0);
  });

  test('refuses a login or e-mail that is already used, ignoring case', async () => {
    await register({ login: 'Karol', email: 'karol@example.com', password: 'tajnehaslo1' });
    const sameLogin = await register({ login: 'KAROL', password: 'tajnehaslo1' });
    assert.equal(sameLogin.status, 409);
    assert.equal(sameLogin.data.error.code, 'login_taken');
    const sameEmail = await register({ login: 'inny', email: 'KAROL@example.com', password: 'tajnehaslo1' });
    assert.equal(sameEmail.status, 409);
    assert.equal(sameEmail.data.error.code, 'email_taken');
  });

  test('explains invalid input in Polish', async () => {
    const { status, data, cookie } = await register({ login: 'karol', password: 'krotkie' });
    assert.equal(status, 400);
    assert.equal(data.error.code, 'invalid_password');
    assert.equal(data.error.message, 'Hasło musi mieć od 8 do 128 znaków.');
    assert.equal(cookie, null);
  });
});

describe('e-mail confirmation', () => {
  // A link of our own: the mail's link is random, and D1 keeps only its hash.
  async function linkFor(login, { email, createdAt = Date.now() } = {}) {
    const token = randomBytes(32).toString('base64url');
    const user = await (await db()).prepare('SELECT id, email FROM users WHERE login = ?').bind(login).first();
    await (await db())
      .prepare('INSERT INTO email_links (id, user_id, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
      .bind(createHash('sha256').update(token).digest('hex'), user.id, email ?? user.email, createdAt, createdAt + DAY_MS)
      .run();
    return token;
  }
  const open = async (token) => (await server.fetch(`/api/auth/confirm?token=${token}`, { redirect: 'manual' })).headers.get('Location');
  const pointsWaiting = async (login) =>
    (await db()).prepare('SELECT system_points_waiting AS points FROM users WHERE login = ?').bind(login).first('points');
  const newCharacter = (cookie) => call('POST', '/api/character', { cookie, body: { name: 'Mira', classId: 'warrior', appearance: 'female' } });

  test('a new account waits for the link: the account works, the game does not', async () => {
    const { data, cookie } = await register({ login: 'Karol', email: 'karol@example.com', password: 'tajnehaslo1' });
    assert.equal(data.emailSent, true);
    const links = (await (await db()).prepare('SELECT email, created_at, expires_at FROM email_links').all()).results;
    assert.equal(links.length, 1);
    assert.equal(links[0].email, 'karol@example.com');
    assert.equal(links[0].expires_at - links[0].created_at, DAY_MS);
    for (const answer of [await newCharacter(cookie), await call('GET', '/api/character', { cookie })]) {
      assert.equal(answer.status, 403);
      assert.equal(answer.data.error.code, 'email_unconfirmed');
    }
    assert.equal((await call('GET', '/api/me', { cookie })).status, 200);
    assert.equal((await login('karol@example.com', 'tajnehaslo1')).data.user.emailConfirmed, false);
  });

  test('the link confirms the e-mail once, and its Punkty Systemu come with the first character', async () => {
    const { cookie } = await register({ login: 'Karol', email: 'karol@example.com', password: 'tajnehaslo1' });
    const token = await linkFor('Karol');
    assert.equal(await open(token), '/?email=confirmed');
    assert.equal((await call('GET', '/api/me', { cookie })).data.user.emailConfirmed, true);
    assert.equal(await pointsWaiting('Karol'), 10);
    // Every link of the account goes, so the same one confirms nothing again.
    assert.equal(await open(token), '/?email=expired');
    const { count } = await (await db()).prepare('SELECT COUNT(*) AS count FROM email_links').first();
    assert.equal(count, 0);

    const created = await newCharacter(cookie);
    assert.equal(created.status, 201);
    assert.equal(created.data.character.systemPoints, 10);
    assert.equal(await pointsWaiting('Karol'), 0);
    // "Zacznij od nowa" does not bring them back: they came once.
    await call('DELETE', '/api/character', { cookie });
    assert.equal((await newCharacter(cookie)).data.character.systemPoints, 0);
  });

  test('an older account plays on, and confirming gives its character the points once', async () => {
    const { cookie } = await register({ login: 'Karol', email: 'karol@example.com', password: 'tajnehaslo1' });
    // Made before e-mails were confirmed (migration 0028).
    await (await db()).prepare("UPDATE users SET email_required = 0 WHERE login = 'Karol'").run();
    assert.equal((await newCharacter(cookie)).status, 201);
    assert.equal(await open(await linkFor('Karol')), '/?email=confirmed');
    const character = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(character.systemPoints, 10);
    assert.equal(await open(await linkFor('Karol')), '/?email=already');
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.systemPoints, 10);
  });

  test('a link that expired, was made up or names an address changed since confirms nothing', async () => {
    await register({ login: 'Karol', email: 'karol@example.com', password: 'tajnehaslo1' });
    assert.equal(await open(await linkFor('Karol', { createdAt: Date.now() - 2 * DAY_MS })), '/?email=expired');
    assert.equal(await open('x'.repeat(43)), '/?email=expired');
    assert.equal(await open('nie-token'), '/?email=expired');
    assert.equal(await open(await linkFor('Karol', { email: 'dawny@example.com' })), '/?email=expired');
    const user = await (await db()).prepare("SELECT email_confirmed_at, system_points_waiting FROM users WHERE login = 'Karol'").first();
    assert.deepEqual(user, { email_confirmed_at: null, system_points_waiting: 0 });
  });

  test('another link: to a new address, not twice a minute, at most five a day', async () => {
    const { cookie } = await register({ login: 'Karol', email: 'karol@example.com', password: 'tajnehaslo1' });
    await register({ login: 'Ola', email: 'ola@example.com', password: 'tajnehaslo1' });
    const again = (body = {}) => call('POST', '/api/auth/email', { cookie, body });

    const soon = await again();
    assert.equal(soon.status, 429);
    assert.equal(soon.data.error.code, 'email_wait');
    assert.ok(Number(soon.headers.get('Retry-After')) > 0);

    await (await db()).prepare('UPDATE email_links SET created_at = created_at - 120000').run();
    await (await db()).prepare('UPDATE mail_sends SET sent_at = sent_at - 120000').run();
    // A new address only with the account's password (the security review
    // of 12.11.2026; test/account-security.test.js).
    assert.equal((await again({ email: 'Nowy@Example.com' })).data.error.code, 'password_required');
    const moved = await again({ email: 'Nowy@Example.com', password: 'tajnehaslo1' });
    assert.equal(moved.status, 200);
    assert.deepEqual(moved.data, { sent: true, email: 'nowy@example.com' });
    assert.equal((await call('GET', '/api/me', { cookie })).data.user.email, 'nowy@example.com');

    const taken = await again({ email: 'ola@example.com', password: 'tajnehaslo1' });
    assert.equal(taken.status, 409);
    assert.equal(taken.data.error.code, 'email_taken');
    assert.equal((await again({ email: 'to nie mail' })).data.error.code, 'invalid_email');

    for (let i = 0; i < 4; i++) await linkFor('Karol', { createdAt: Date.now() - (i + 2) * 120000 });
    await (await db()).prepare('UPDATE email_links SET created_at = created_at - 120000').run();
    await (await db()).prepare('UPDATE mail_sends SET sent_at = sent_at - 120000').run();
    const limit = await again();
    assert.equal(limit.status, 429);
    assert.equal(limit.data.error.code, 'email_limit');

    await (await db()).prepare("UPDATE users SET email_confirmed_at = 1 WHERE login = 'Karol'").run();
    assert.equal((await again()).data.error.code, 'email_confirmed');
  });

  test('migration 0028 removes password accounts with neither an e-mail nor a character', async () => {
    const database = await db();
    const add = (login, email, google = null) =>
      database.prepare("INSERT INTO users (login, email, password_hash, created_at, google_sub) VALUES (?, ?, 'x', 0, ?)").bind(login, email, google).run();
    await add('pusty', null);
    await add('z_postacia', null);
    await add('z_mailem', 'mail@example.com');
    await add('google', null, 'sub-1');
    await database
      .prepare("INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, position, hp, hp_at, created_at) SELECT id, 'player', 'Ala', 'ala', 'warrior', 'female', 'front', 10, 0, 0 FROM users WHERE login = 'z_postacia'")
      .run();
    await database.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) SELECT 'sesja', id, 0, 1 FROM users WHERE login = 'pusty'").run();
    const migration = readFileSync(new URL('../migrations/0028_email_confirmation.sql', import.meta.url), 'utf8');
    for (const statement of migration.split(';').map((part) => part.replace(/^\s*--.*$/gm, '').trim()).filter((part) => part.startsWith('DELETE'))) {
      await database.prepare(statement).run();
    }
    const logins = (await database.prepare('SELECT login FROM users ORDER BY login').all()).results.map((row) => row.login);
    assert.deepEqual(logins, ['google', 'z_mailem', 'z_postacia']);
    assert.equal(await database.prepare('SELECT COUNT(*) AS count FROM sessions').first('count'), 0);
  });
});

describe('login and logout', () => {
  beforeEach(() => register({ login: 'Karol', email: 'karol@example.com', password: 'tajnehaslo1' }));

  test('accepts the login or the e-mail, in any letter case', async () => {
    for (const identifier of ['Karol', 'karol', 'KAROL@example.com']) {
      const { status, data, cookie } = await login(identifier, 'tajnehaslo1');
      assert.equal(status, 200, identifier);
      assert.equal(data.user.login, 'Karol');
      assert.ok(cookie);
    }
  });

  test('gives the same answer for a wrong password and an unknown account', async () => {
    const wrongPassword = await login('Karol', 'zlehaslo00');
    const unknownAccount = await login('nikt', 'tajnehaslo1');
    assert.equal(wrongPassword.status, 401);
    assert.deepEqual(wrongPassword.data, unknownAccount.data);
    assert.equal(wrongPassword.data.error.code, 'invalid_credentials');
  });

  test('logout ends the session', async () => {
    const { cookie } = await login('Karol', 'tajnehaslo1');
    const out = await call('POST', '/api/auth/logout', { cookie });
    assert.equal(out.status, 200);
    assert.equal(out.headers.get('Set-Cookie').includes('Max-Age=0'), true);
    assert.equal((await call('GET', '/api/me', { cookie })).status, 401);
  });

  test('blocks guessing after too many failures, also for the right password', async () => {
    for (let i = 0; i < MAX_FAILURES; i++) assert.equal((await login('karol', `zle${i}haslo`)).status, 401);
    const blocked = await login('Karol', 'tajnehaslo1');
    assert.equal(blocked.status, 429);
    assert.equal(blocked.data.error.code, 'too_many_attempts');
    assert.match(blocked.data.error.message, /Spróbuj ponownie za 15 min\.$/);
    assert.ok(Number(blocked.headers.get('Retry-After')) > 0);
  });

  test('failure counters from finished windows are removed', async () => {
    await login('stary', 'zlehaslo00');
    await (await db()).prepare('UPDATE login_failures SET window_started_at = ?').bind(Date.now() - DAY_MS).run();
    await login('Karol', 'zlehaslo00');
    const { results } = await (await db()).prepare('SELECT identifier FROM login_failures').all();
    assert.deepEqual(results, [{ identifier: 'karol' }]);
  });

  test('a successful login resets the failure counter', async () => {
    for (let i = 0; i < MAX_FAILURES - 1; i++) await login('Karol', 'zlehaslo00');
    assert.equal((await login('Karol', 'tajnehaslo1')).status, 200);
    for (let i = 0; i < MAX_FAILURES - 1; i++) await login('Karol', 'zlehaslo00');
    assert.equal((await login('Karol', 'tajnehaslo1')).status, 200);
  });
});

describe('deleting the account', () => {
  test('takes the account with its character, sessions and everything else, after the login is typed', async () => {
    const { cookie } = await signUp('Znikam');
    await call('POST', '/api/character', { cookie, body: { name: 'Ulotna', classId: 'mage', appearance: 'female' } });
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    await login('znikam', 'zle-haslo');
    const other = await register({ login: 'Zostaje', password: 'tajnehaslo1' });

    const wrong = await call('DELETE', '/api/me', { cookie, body: { login: 'ktos' } });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.error.code, 'login_mismatch');
    const deleted = await call('DELETE', '/api/me', { cookie, body: { login: ' ZNIKAM ' } });
    assert.equal(deleted.status, 200);
    assert.match(deleted.headers.get('Set-Cookie'), /Max-Age=0/);
    assert.equal((await call('GET', '/api/me', { cookie })).status, 401);

    const database = await db();
    const left = await database
      .prepare(
        `SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM characters) AS characters,
                (SELECT COUNT(*) FROM activities) AS activities, (SELECT COUNT(*) FROM buildings) AS buildings,
                (SELECT COUNT(*) FROM sessions) AS sessions, (SELECT COUNT(*) FROM login_failures) AS failures,
                (SELECT COUNT(*) FROM email_links) AS links`,
      )
      .first();
    assert.deepEqual(left, { users: 1, characters: 0, activities: 0, buildings: 0, sessions: 1, failures: 0, links: 1 });
    // The other player is untouched, and the login is free again.
    assert.equal((await call('GET', '/api/me', { cookie: other.cookie })).status, 200);
    assert.equal((await register({ login: 'znikam', password: 'tajnehaslo1' })).status, 201);
  });
});

// The game is for people aged 16 or over (725 A, 0.2.3): the form's "Mam co
// najmniej 16 lat", and once for a new account made with Google.
describe('age 16 or over', () => {
  test('a new account needs "Mam co najmniej 16 lat", and keeps when it was ticked', async () => {
    const refused = await register({ login: 'mlody', password: 'tajnehaslo1', adult: false });
    assert.equal(refused.status, 400);
    assert.equal(refused.data.error.code, 'age_required');
    assert.equal(refused.cookie, null);
    assert.equal(await (await db()).prepare('SELECT COUNT(*) AS count FROM users').first('count'), 0);
    const made = await register({ login: 'dorosly', password: 'tajnehaslo1' });
    assert.equal(made.status, 201);
    assert.equal(made.data.user.ageRequired, false);
    const row = await (await db()).prepare('SELECT age_confirmed_at, age_required FROM users WHERE login = ?').bind('dorosly').first();
    assert.ok(row.age_confirmed_at > 0);
    assert.equal(row.age_required, 0);
  });

  // An account as signing in with Google makes it: age_required until it answers.
  async function googleAccount(login) {
    const { cookie } = await signUp(login);
    await (await db()).prepare('UPDATE users SET age_required = 1, age_confirmed_at = NULL WHERE login = ?').bind(login).run();
    return cookie;
  }

  test('a new Google account answers once before it plays; "Mam co najmniej 16 lat" lets it in', async () => {
    const cookie = await googleAccount('Googlowy');
    assert.equal((await call('GET', '/api/me', { cookie })).data.user.ageRequired, true);
    const blocked = await call('POST', '/api/character', { cookie, body: { name: 'Czekam', classId: 'mage', appearance: 'female' } });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.error.code, 'age_unconfirmed');
    assert.equal((await call('POST', '/api/me/age', { cookie, body: { adult: 'tak' } })).data.error.code, 'invalid_answer');
    const answered = await call('POST', '/api/me/age', { cookie, body: { adult: true } });
    assert.equal(answered.status, 200);
    assert.equal(answered.data.user.ageRequired, false);
    assert.equal((await call('GET', '/api/me', { cookie })).data.user.ageRequired, false);
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Wchodze', classId: 'mage', appearance: 'female' } })).status, 201);
  });

  test('"Nie mam 16 lat" deletes the new account at once', async () => {
    const cookie = await googleAccount('Zamlody');
    const answered = await call('POST', '/api/me/age', { cookie, body: { adult: false } });
    assert.equal(answered.status, 200);
    assert.equal(answered.data.deleted, true);
    assert.match(answered.headers.get('Set-Cookie'), /Max-Age=0/);
    assert.equal((await call('GET', '/api/me', { cookie })).status, 401);
    assert.equal(await (await db()).prepare('SELECT COUNT(*) AS count FROM users').first('count'), 0);
  });

  test('accounts made before 0.2.3 are not asked', async () => {
    const { cookie } = await signUp('Weteran');
    await (await db()).prepare('UPDATE users SET age_confirmed_at = NULL, age_required = 0 WHERE login = ?').bind('Weteran').run();
    assert.equal((await call('GET', '/api/me', { cookie })).data.user.ageRequired, false);
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Stary', classId: 'mage', appearance: 'female' } })).status, 201);
  });
});

describe('sessions', () => {
  let cookie;
  beforeEach(async () => {
    ({ cookie } = await register({ login: 'Karol', password: 'tajnehaslo1' }));
  });

  test('an expired session is rejected and removed', async () => {
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.now() - 1).run();
    assert.equal((await call('GET', '/api/me', { cookie })).status, 401);
    const { count } = await (await db()).prepare('SELECT COUNT(*) AS count FROM sessions').first();
    assert.equal(count, 0);
  });

  test('logging in clears expired sessions of all players', async () => {
    await register({ login: 'Druga', password: 'tajnehaslo2' });
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.now() - 1).run();
    assert.equal((await login('Druga', 'tajnehaslo2')).status, 200);
    const { count } = await (await db()).prepare('SELECT COUNT(*) AS count FROM sessions').first();
    assert.equal(count, 1);
  });

  test('a session close to expiry is extended to 30 days', async () => {
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.now() + DAY_MS).run();
    const me = await call('GET', '/api/me', { cookie });
    assert.equal(me.status, 200);
    assert.match(me.headers.get('Set-Cookie'), /Max-Age=259\d{4}/);
    const { expires_at } = await (await db()).prepare('SELECT expires_at FROM sessions').first();
    assert.ok(expires_at > Date.now() + 29 * DAY_MS);
  });

  test('a fresh session is not rewritten on every request', async () => {
    const me = await call('GET', '/api/me', { cookie });
    assert.equal(me.status, 200);
    assert.equal(me.headers.get('Set-Cookie'), null);
  });

  test('a made-up token is rejected', async () => {
    const forged = `__Host-sid=${'A'.repeat(43)}`;
    assert.equal((await call('GET', '/api/me', { cookie: forged })).status, 401);
    assert.equal((await call('GET', '/api/me')).status, 401);
  });
});

describe('request checks', () => {
  test('refuses POST requests from another origin', async () => {
    const { status, data } = await call('POST', '/api/auth/login', {
      body: { identifier: 'karol', password: 'tajnehaslo1' },
      origin: 'https://evil.example',
    });
    assert.equal(status, 403);
    assert.equal(data.error.code, 'forbidden_origin');
  });

  test('refuses bodies that are not JSON objects', async () => {
    const form = await server.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'identifier=karol&password=x',
    });
    assert.equal(form.status, 415);
    for (const body of ['{oops', '[]', 'null']) {
      const response = await server.fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      assert.equal(response.status, 400, body);
    }
    const large = await call('POST', '/api/auth/login', { body: { identifier: 'x'.repeat(5000), password: 'y' } });
    assert.equal(large.status, 413);
  });

  test('answers unknown API paths and wrong methods with JSON errors', async () => {
    assert.equal((await call('GET', '/api/nothing')).data.error.code, 'not_found');
    const wrongMethod = await call('GET', '/api/auth/login');
    assert.equal(wrongMethod.status, 405);
    assert.equal(wrongMethod.headers.get('Allow'), 'POST');
  });
});

describe('Google sign-in without its secrets', () => {
  test('an account with test mode keeps its password', async () => {
    await register({ login: 'szef', password: 'tajnehaslo1' });
    await (await db()).prepare("UPDATE users SET google_sub = 'sub-1' WHERE login = 'szef'").run();
    assert.equal((await login('szef', 'tajnehaslo1')).status, 200);
  });

  test('sends the player back to the start screen', async () => {
    for (const path of ['/api/auth/google/start', '/api/auth/google/callback?code=x&state=y']) {
      const response = await server.fetch(path, { redirect: 'manual' });
      assert.equal(response.status, 302, path);
      assert.equal(response.headers.get('Location'), '/?google=unavailable', path);
    }
  });
});

describe('static files', () => {
  test('serves the game page with security headers', async () => {
    const response = await server.fetch('/');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Content-Type'), /text\/html/);
    assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
    assert.match(await response.text(), /<html lang="pl">/);
  });

  // The documents for players and Google Play (0.2.3), in both languages,
  // with the game's contact address and links to each other.
  test('serves the privacy policy, the terms, the account deletion page and help', async () => {
    const pages = { prywatnosc: 'privacy', regulamin: 'terms', 'usun-konto': 'delete-account', zakupy: 'purchases', pomoc: 'support' };
    for (const [polish, english] of Object.entries(pages)) {
      for (const [path, lang, other] of [[polish, 'pl', english], [english, 'en', polish]]) {
        const response = await server.fetch(`/${path}`);
        assert.equal(response.status, 200, path);
        assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
        const html = await response.text();
        assert.match(html, new RegExp(`<html lang="${lang}">`), path);
        assert.ok(html.includes('kontakt@insightrpg.com'), path);
        assert.ok(html.includes(`href="/${other}"`), `${path} links to /${other}`);
      }
    }
    assert.match(await (await server.fetch('/prywatnosc')).text(), /Administratorem danych osobowych jest Karol Wilk/);
    assert.match(await (await server.fetch('/regulamin')).text(), /co najmniej 16 lat/);
    // Paid System Points may come (the author, 7.11.2026): the terms leave room for them.
    assert.match(await (await server.fetch('/regulamin')).text(), /płatne dodatki, na przykład zakup Punktów Systemu/);
    assert.match(await (await server.fetch('/terms')).text(), /paid extras, for example buying System Points/);
    // The Terms of Purchase, apart from the Terms (1.12.2026): bind only a buyer.
    assert.match(await (await server.fetch('/zakupy')).text(), /Na zakupy możesz wydać najwyżej 400 zł w ciągu 30 dni\./);
    assert.match(await (await server.fetch('/purchases')).text(), /at most PLN 400 on purchases within 30 days/);
    // Final prices, with VAT only in Google Play's (1616, 9.12.2026).
    assert.match(await (await server.fetch('/zakupy')).text(), /To ceny końcowe, nic do nich nie dochodzi\. W Google Play cena zawiera podatek VAT, który rozlicza Google\. W przeglądarce Twórca nie dolicza VAT/);
    assert.match(await (await server.fetch('/purchases')).text(), /These are final prices; nothing is added to them\. In Google Play the price includes VAT, which Google accounts for\. In the browser the Creator charges no VAT/);
  });

  test('does not expose the headers file', async () => {
    assert.equal((await server.fetch('/_headers')).status, 404);
  });
});

describe('migration 0042', () => {
  test("a Shadow's Kołczan and Sajdak become a Mizerykordia and a Kordzik, an archer's stay", async () => {
    const database = await db();
    for (const [login, classId] of [['cien', 'shadow'], ['lucznik', 'archer']]) {
      const { cookie } = await signUp(login);
      await call('POST', '/api/character', { cookie, body: { name: login, classId, appearance: 'female' } });
    }
    const quiver = JSON.stringify({ base: 'quiver', slot: 'offhand', level: 3, rarity: 'rare', affixes: [{ id: 'mist', kind: 'suffix', stat: 'dexterity', value: 2 }], implicit: { stat: 'dexterity', value: 7 } });
    const bowCase = JSON.stringify({ base: 'bow-case', slot: 'offhand', level: 12, rarity: 'common', affixes: [], implicit: { stat: 'dexterity', value: 20 }, bonus: 8 });
    for (const name of ['cien', 'lucznik']) {
      const { id } = await database.prepare('SELECT id FROM characters WHERE name = ?').bind(name).first();
      await database.prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'offhand', ?, 0), (?, NULL, ?, 0)").bind(id, quiver, id, bowCase).run();
    }
    const migration = readFileSync(new URL('../migrations/0042_shadow_offhand.sql', import.meta.url), 'utf8');
    for (const statement of migration.split(';').map((part) => part.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean)) {
      await database.prepare(statement).run();
    }
    const items = async (name) =>
      (await database.prepare('SELECT i.slot, i.data FROM items i JOIN characters c ON c.id = i.character_id WHERE c.name = ? ORDER BY i.id').bind(name).all()).results.map(
        (row) => ({ worn: row.slot, ...JSON.parse(row.data) }),
      );
    const shadow = await items('cien');
    assert.deepEqual(shadow.map(({ worn, base }) => [worn, base]), [['offhand', 'misericorde'], [null, 'dirk']]);
    // Only the base changes: the numbers and affixes stay.
    const unchanged = ({ worn, ...item }, base) => ({ ...item, base });
    assert.deepEqual(unchanged(shadow[0], 'quiver'), JSON.parse(quiver));
    assert.deepEqual(unchanged(shadow[1], 'bow-case'), JSON.parse(bowCase));
    assert.deepEqual((await items('lucznik')).map(({ base }) => base), ['quiver', 'bow-case']);
  });
});
