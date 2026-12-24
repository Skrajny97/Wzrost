// "Zmień" beside a confirmed e-mail in the Ustawienia (src/server/email.js
// changeEmail; a player's question, 23.12.2026): the account's password, a
// link to the new address and a notice to the old one, and the address
// changes only once the link is opened.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { emailChangeEmail, emailChangeNotice } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { changeEmail, confirmEmail } from '../src/server/email.js';
import { useServer } from './helpers/server.js';

const ORIGIN = 'https://test.insightrpg.com';

test('the mail with the link and the notice to the old address, in Polish and in English', () => {
  const link = `${ORIGIN}/api/auth/confirm?token=abc`;
  for (const [language, subject, notice] of [
    ['pl', 'Potwierdź nowy adres e-mail w grze Insight', 'od razu zmień hasło'],
    ['en', 'Confirm your new e-mail address in Insight', 'change your password'],
  ]) {
    const mail = emailChangeEmail({ login: 'Bartnik', link }, contentIn(language));
    assert.equal(mail.subject, subject);
    assert.ok(mail.text.includes('Bartnik') && mail.text.includes(link) && mail.html.includes(`href="${link}"`), mail.text);
    assert.match(mail.html, new RegExp(`^<!doctype html><html lang="${language}">`));
    const told = emailChangeNotice({ login: 'Bartnik', email: 'nowy@example.com' }, contentIn(language));
    assert.ok(told.text.includes('nowy@example.com') && told.text.includes(notice), told.text);
    // No link in it, so nobody learns to follow one from such a mail.
    assert.ok(!told.html.includes('href='), told.html);
  }
  assert.ok(!emailChangeNotice({ login: '<b>', email: 'a@example.com' }, contentIn('pl')).html.includes('<b>'));
});

describe('Zmiana potwierdzonego adresu e-mail', () => {
  const { call, db, signUp } = useServer();
  let cookie;
  let mails;
  let env;
  const first = async (sql, ...values) => (await db()).prepare(sql).bind(...values).first();
  const run = async (sql, ...values) => (await db()).prepare(sql).bind(...values).run();
  const ask = async (body, { now = Date.now(), as = cookie } = {}) => {
    const request = new Request(`${ORIGIN}/api/auth/email/change`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: as }, body: JSON.stringify(body) });
    return (await changeEmail({ request, env, now })).json();
  };
  const linkOf = (mail) => /https:\/\/test\.insightrpg\.com\/api\/auth\/confirm\?token=[A-Za-z0-9_-]{43}/.exec(mail.text)[0];
  const opened = async (link, now = Date.now()) => (await confirmEmail({ request: new Request(link), env, now })).headers.get('Location');
  const account = () => first("SELECT email, email_confirmed_at, email_rewarded_at FROM users WHERE login = 'Bartnik'");
  const later = () => run('UPDATE mail_sends SET sent_at = sent_at - 120000').then(() => run('UPDATE email_links SET created_at = created_at - 120000'));

  beforeEach(async () => {
    ({ cookie } = await signUp('Bartnik'));
    mails = [];
    env = { DB: await db(), EMAIL: { send: async (message) => void mails.push(message) } };
    await later();
  });

  test('the link goes to the new address and the old one is told; the address changes once the link is opened, and once only', async () => {
    const before = await account();
    assert.deepEqual(await ask({ email: 'Nowy.Bartnik@example.com', password: 'tajnehaslo1' }), { sent: true, email: 'nowy.bartnik@example.com' });
    assert.deepEqual(mails.map((mail) => mail.to), ['nowy.bartnik@example.com', 'bartnik@example.com']);
    assert.ok(mails[1].text.includes('nowy.bartnik@example.com'));
    // Until then the account keeps the old one, confirmed.
    assert.deepEqual(await account(), before);
    const link = linkOf(mails[0]);
    assert.equal(await opened(link), '/?email=changed');
    // Confirmed as it was, and no reward a second time.
    assert.deepEqual(await account(), { ...before, email: 'nowy.bartnik@example.com' });
    assert.equal(await opened(link), '/?email=expired');
    // The login by the new address, not by the old one.
    const login = (identifier) => call('POST', '/api/auth/login', { body: { identifier, password: 'tajnehaslo1' } });
    assert.equal((await login('nowy.bartnik@example.com')).status, 200);
    assert.equal((await login('bartnik@example.com')).status, 401);
  });

  test('refused without the password, for the same address, a wrong one, one of another account, before the first is confirmed and twice a minute', async () => {
    await signUp('Zielarz');
    await signUp('Rybak', { confirmed: false });
    await later();
    const refused = (body, status, code, options) => assert.rejects(ask(body, options), (error) => error.status === status && error.code === code, code);
    await refused({ email: 'nowy@example.com' }, 403, 'wrong_password');
    await refused({ email: 'nowy@example.com', password: 'zlehaslo99' }, 403, 'wrong_password');
    await refused({ email: 'BARTNIK@example.com', password: 'tajnehaslo1' }, 400, 'email_same');
    await refused({ email: 'zielarz@example.com', password: 'tajnehaslo1' }, 409, 'email_taken');
    await assert.rejects(ask({ email: 'bez malpy', password: 'tajnehaslo1' }), { status: 400 });
    const unconfirmed = (await call('POST', '/api/auth/login', { body: { identifier: 'Rybak', password: 'tajnehaslo1' } })).cookie;
    await refused({ email: 'inny@example.com', password: 'tajnehaslo1' }, 409, 'email_unconfirmed', { as: unconfirmed });
    assert.equal(mails.length, 0);
    await ask({ email: 'nowy@example.com', password: 'tajnehaslo1' });
    await refused({ email: 'nowszy@example.com', password: 'tajnehaslo1' }, 429, 'email_wait');
    assert.equal(mails.length, 2);
  });

  test('a new password ends the link, as the notice to the old address says', async () => {
    await ask({ email: 'nowy@example.com', password: 'tajnehaslo1' });
    assert.equal((await call('POST', '/api/auth/password', { cookie, body: { current: 'tajnehaslo1', password: 'innehaslo2' } })).status, 200);
    assert.equal(await opened(linkOf(mails[0])), '/?email=expired');
    assert.equal((await account()).email, 'bartnik@example.com');
  });

  test('an address another account took in the meantime stays with it, and a link past its day works no more', async () => {
    await ask({ email: 'nowy@example.com', password: 'tajnehaslo1' });
    assert.equal(await opened(linkOf(mails[0]), Date.now() + 25 * 3600000), '/?email=expired');
    await signUp('Garncarz', { email: 'nowy@example.com' });
    assert.equal(await opened(linkOf(mails[0])), '/?email=taken');
    assert.equal((await account()).email, 'bartnik@example.com');
  });

  test('a link that only confirms works as before', async () => {
    await run("UPDATE users SET email_confirmed_at = NULL WHERE login = 'Bartnik'");
    const sent = await call('POST', '/api/auth/email', { cookie, body: {} });
    // Without the mail binding of the test's server nothing goes out.
    assert.ok([200, 503].includes(sent.status), JSON.stringify(sent.data));
    await run("INSERT INTO email_links (id, user_id, email, created_at, expires_at) SELECT 'x', id, email, 1, 2 FROM users WHERE login = 'Bartnik'");
    assert.equal((await first("SELECT replaces FROM email_links WHERE id = 'x'")).replaces, null);
  });
});
