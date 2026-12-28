// The rank "weteran" and its channel (src/server/chat.js; the author, 28.12.2026: „Stwórz też
// rangę jak moderator "weteran" i daj ją wszystkim graczom, którzy dalej są aktywni i grają
// najpóźniej od 19 listopada”, „dla Weteranów specjalną zakładkę czatu”), the list of ranks for
// the author's panel, and whom the migration gave it. DECISIONS.md, „Weterani”.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const DAY = 86400000;

describe('the rank "weteran"', () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });
  let author;
  let ola;
  let ala;

  // An account with a character at a level with the chat, its rules accepted.
  async function player(login) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name: login, classId: 'mage', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 20 WHERE name = ?').bind(login).run();
    await call('POST', '/api/chat/rules', { cookie });
    return cookie;
  }
  beforeEach(async () => {
    author = await player('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    ola = await player('Ola');
    ala = await player('Ala');
  });
  const rank = (login, veteran, cookie = author) => call('POST', '/api/author/chat/veteran', { cookie, body: { login, veteran } });
  const write = (cookie, text, channel = 'veterans') => call('POST', '/api/chat', { cookie, body: { channel, text } });
  const read = async (cookie, channel = 'veterans') => call('GET', `/api/chat?channel=${channel}`, { cookie });
  const latest = async (cookie) => (await call('GET', '/api/chat/latest', { cookie })).data;

  test('only the author gives it; it stands by the name and gives no power of the moderation', async () => {
    assert.equal((await rank('Ola', true, ola)).status, 404);
    assert.equal((await rank('Ola', 'tak')).status, 400);
    assert.equal((await rank('Ola', true)).status, 200);
    assert.equal((await write(ola, 'Pamiętam początki.', 'global')).status, 201);
    assert.equal((await write(ala, 'A ja nie.', 'global')).status, 201);
    const seen = (await read(ala, 'global')).data;
    assert.deepEqual(seen.messages.map(({ name, role, veteran }) => [name, role, veteran]), [['Ola', null, true], ['Ala', null, undefined]]);
    // No moderation: neither the reports nor a decision, nor the tab Administracja.
    const mine = (await read(ola, 'global')).data;
    assert.deepEqual([mine.role, mine.reports], [null, undefined]);
    assert.equal((await call('GET', '/api/chat/reports', { cookie: ola })).status, 404);
    assert.equal((await call('POST', '/api/chat/moderate', { cookie: ola, body: { messageId: seen.messages[1].id, action: 'hide' } })).status, 404);
    assert.equal((await read(ola, 'staff')).status, 403);
    // On the character's card and among those who play now too.
    const card = (await call('GET', '/api/profile/Ola', { cookie: ala })).data;
    assert.deepEqual([(card.profile ?? card).role, (card.profile ?? card).veteran], [null, true]);
    assert.deepEqual((await call('GET', '/api/online/players', { cookie: ala })).data.players.filter((one) => one.veteran).map(({ name }) => name), ['Ola']);
    // A moderator shows as one, whatever else it is; taken back, it is a veteran again.
    const moderates = (moderator) => call('POST', '/api/author/chat/moderator', { cookie: author, body: { login: 'Ola', moderator } });
    await moderates(true);
    assert.deepEqual((await read(ala, 'global')).data.messages.map(({ role, veteran }) => [role, veteran])[0], ['moderator', undefined]);
    await moderates(false);
    assert.deepEqual((await read(ala, 'global')).data.messages.map(({ role, veteran }) => [role, veteran])[0], [null, true]);
    await rank('Ola', false);
    assert.deepEqual((await read(ala, 'global')).data.messages.map(({ role, veteran }) => [role, veteran])[0], [null, undefined]);
  });

  test('the tab Weterani: the veterans, the moderators and the admin read and write it, nobody else', async () => {
    await rank('Ola', true);
    assert.equal((await write(ola, 'Cześć, @Ala i weterani.')).status, 201);
    assert.equal((await write(author, 'Witajcie.')).status, 201);
    const seen = await read(ola);
    assert.deepEqual([seen.data.channel, seen.data.messages.map(({ name, role, veteran }) => [name, role, veteran])], ['veterans', [['Ola', null, true], ['szef', 'admin', undefined]]]);
    for (const answer of [await read(ala), await write(ala, 'A ja?')]) assert.deepEqual([answer.status, answer.data.error.code], [403, 'no_veterans']);
    // Its light reaches those let in only, and the tag above nobody.
    assert.ok((await latest(ola)).veterans.latest > 0);
    assert.equal((await latest(ala)).veterans, null);
    assert.equal((await latest(ola)).staff, null);
    assert.equal((await (await db()).prepare('SELECT COUNT(*) AS n FROM chat_mentions').first()).n, 0);
    const mark = (await latest(ola)).veterans.latest;
    assert.equal((await call('POST', '/api/chat/seen', { cookie: ola, body: { veterans: mark } })).status, 200);
    assert.equal((await latest(ola)).seen.veterans, mark);
    // A moderator who is no veteran is let in, and out again with the role.
    const moderates = (moderator) => call('POST', '/api/author/chat/moderator', { cookie: author, body: { login: 'Ala', moderator } });
    await moderates(true);
    assert.equal((await read(ala)).status, 200);
    await moderates(false);
    assert.equal((await read(ala)).status, 403);
    await rank('Ola', false);
    assert.equal((await read(ola)).status, 403);
  });

  test('"Przegląd rang": everyone with a rank, the last in the game first, for the author alone', async () => {
    await rank('Ola', true);
    await call('POST', '/api/author/chat/moderator', { cookie: author, body: { login: 'Ala', moderator: true } });
    const base = await db();
    const now = Date.now();
    await base.prepare("UPDATE users SET seen_at = ? WHERE login = 'Ola'").bind(now - DAY).run();
    await base.prepare("UPDATE users SET seen_at = ? WHERE login = 'Ala'").bind(now + DAY).run();
    assert.equal((await call('GET', '/api/author/chat/ranks', { cookie: ola })).status, 404);
    const { ranks } = (await call('GET', '/api/author/chat/ranks', { cookie: author })).data;
    assert.deepEqual(ranks.map(({ login, name, level, moderator, veteran }) => [login, name, level, moderator, veteran]), [['Ala', 'Ala', 20, true, false], ['Ola', 'Ola', 20, false, true]]);
    // The search of any player tells the rank too.
    const found = (await call('GET', '/api/author/search?q=ola', { cookie: author })).data.accounts;
    assert.deepEqual(found.map((one) => [one.chatModerator, one.chatVeteran]), [[false, true]]);
  });

  test('the migration gives it to accounts made by the end of 19 November 2026 in Poland and in the game within a week', async () => {
    const base = await db();
    const now = Date.now();
    const last = Date.parse('2026-11-19T23:00:00Z') - 1;
    const sets = [['szef', last, now], ['Ola', last, now - 8 * DAY], ['Ala', last + 1, now]];
    await player('Iga');
    await base.prepare('UPDATE users SET created_at = ?, seen_at = ? WHERE login = ?').bind(last, now - 6 * DAY, 'Iga').run();
    for (const [login, made, seen] of sets) await base.prepare('UPDATE users SET created_at = ?, seen_at = ? WHERE login = ?').bind(made, seen, login).run();
    const sql = await readFile(new URL('../migrations/0360_veterans.sql', import.meta.url), 'utf8');
    await base.prepare(sql.slice(sql.indexOf('UPDATE users')).trim().replace(/;$/, '')).run();
    const { results } = await base.prepare('SELECT login FROM users WHERE chat_veteran = 1 ORDER BY login').all();
    assert.deepEqual(results.map(({ login }) => login), ['Iga', 'szef']);
  });
});
