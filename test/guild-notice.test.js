// The guild's newest announcement on the page of its gród (src/server/guild-forum.js,
// newestNoticeAsked; DECISIONS.md, „Najnowsze ogłoszenie na stronie gildii”): what the
// page gets of it with what it asks for anyway, for whom it is new, and what it shows
// once one is closed, taken down or by somebody the reader hides. All names are made up.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { readFeatures } from '../src/server/features.js';
import { getGuildFameChest } from '../src/server/guild-fame-chest.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const VARS = { GUILD_BOARD: 'on', GUILD_FORUM: 'on', TUTORIAL_TESTS: '', ENGLISH: 'on', FAKE_TRANSLATOR: 'on' };
const FORUM = '/api/guild/forum';

describe('najnowsze ogłoszenie gildii', () => {
  const { server, call, db, signUp } = useServer(VARS);
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const post = async (path, cookie, body) => {
    const { status, data } = await call('POST', path, { cookie, body });
    assert.ok(status < 300, `${path}: ${JSON.stringify(data)}`);
    await run('UPDATE chat_messages SET created_at = created_at - 60000');
    return data;
  };
  const player = async (login, name) => {
    const { cookie } = await signUp(login);
    await post('/api/character', cookie, { name, classId: 'mage', appearance: 'female' });
    await run('UPDATE characters SET level = 30 WHERE name = ?', name);
    await run('UPDATE users SET chat_rules_at = 1 WHERE login = ?', login);
    return cookie;
  };
  const pageOf = async (cookie) => (await call('GET', '/api/guild/fame-chest', { cookie })).data.guild;
  const newest = async (cookie) => (await pageOf(cookie)).notice;
  let leader;
  let deputy;
  let member;

  beforeEach(async () => {
    leader = await player('lider', 'Mirogniew');
    deputy = await player('zastepca', 'Radomira');
    member = await player('czlonek', 'Sulimir');
    const { meta } = await run("INSERT INTO guilds (name, name_key, tag, created_at) VALUES ('Leśni Bracia', 'leśni bracia', 'LB', 1)");
    for (const [name, role] of [['Mirogniew', 'leader'], ['Radomira', 'deputy'], ['Sulimir', 'member']]) await run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT id, ?, ?, 1 FROM characters WHERE name = ?', meta.last_row_id, role, name);
  });

  test('new to each member once, whichever device it was read on, and never to who wrote it; it stays there once read', async () => {
    assert.equal(await newest(member), null);
    const { id: topic } = await post(`${FORUM}/topics`, deputy, { kind: 'notice', title: 'Jutro oblężenie', text: 'Wszyscy na Bramę.\n\nDajcie znać, kto może.' });
    const notice = await newest(member);
    assert.deepEqual([notice.title, notice.beginning, notice.text, notice.name, notice.role, notice.look.classId, notice.language], ['Jutro oblężenie', undefined, 'Wszyscy na Bramę.\n\nDajcie znać, kto może.', 'Radomira', 'deputy', 'mage', 'pl']);
    assert.deepEqual([notice.topic, notice.unread], [{ id: topic, answers: 0 }, true]);
    assert.deepEqual([(await newest(deputy)).unread, (await newest(deputy)).own], [undefined, true]);

    // Read, as the chat keeps it, on any device; the leader has not read it yet.
    await post('/api/chat/seen', member, { notice: notice.id });
    assert.deepEqual([(await newest(member)).id, (await newest(member)).unread, (await newest(leader)).unread], [notice.id, undefined, true]);

    // The next one, without a title, is new again, under its first line.
    await post('/api/chat', leader, { channel: 'notice', text: '\n***\nW sobotę [zbiórka](https://example.com/plan) w Bramie.\nWeźcie mikstury.' });
    const next = await newest(member);
    assert.deepEqual([next.title, next.beginning, next.role, next.links, next.unread], [undefined, 'W sobotę zbiórka w Bramie.', 'leader', true, true]);
    assert.ok(next.id > notice.id);
  });

  test('its topic as it stands; taken down, the one before it; none by somebody the reader hides, nor of another guild', async () => {
    const first = (await post('/api/chat', leader, { channel: 'notice', text: 'Pierwsze.' })).message.id;
    await post(`${FORUM}/topics`, deputy, { kind: 'notice', title: 'Drugie', text: 'Treść.' });
    const { topic, id } = await newest(member);
    await post(`${FORUM}/posts`, member, { topic: topic.id, text: 'Będę.' });
    await post(`${FORUM}/topics/close`, leader, { topic: topic.id });
    assert.deepEqual((await newest(member)).topic, { id: topic.id, answers: 1, closed: true });

    await post('/api/chat/block', member, { messageId: id });
    assert.equal((await newest(member)).id, first);
    assert.equal((await newest(leader)).id, id);
    await post(`${FORUM}/topics/delete`, leader, { topic: topic.id });
    assert.equal((await newest(leader)).id, first);
    await post('/api/chat/delete', leader, { messageId: first });
    assert.equal(await newest(leader), null);

    const stranger = await player('obcy', 'Witomira');
    await post('/api/chat', leader, { channel: 'notice', text: 'Tylko dla swoich.' });
    assert.equal(await pageOf(stranger), null);
    const english = await (await server.fetch('/api/guild/fame-chest', { headers: { Cookie: member, 'X-Lang': 'en' } })).json();
    assert.deepEqual([english.guild.notice.beginning, english.guild.notice.language], ['Tylko dla swoich.', 'pl']);
  });

  test('the page asks for nothing more and waits no longer for it', async () => {
    readFeatures(VARS);
    await post('/api/chat', leader, { channel: 'notice', text: 'Ogłoszenie.' });
    await newest(member);
    const { DB, count } = rounds(await db());
    const answer = await getGuildFameChest({ env: { ...VARS, DB }, request: new Request('https://insightrpg.com/api/guild/fame-chest', { headers: { Cookie: member } }), now: Date.now() });
    assert.equal(JSON.parse(await answer.text()).guild.notice.text, 'Ogłoszenie.');
    assert.ok(count() <= 3, `${count()} in a row`);
    assert.equal((await all('SELECT COUNT(*) AS n FROM guild_topics'))[0].n, 1);
  });
});

describe('najnowsze ogłoszenie bez Forum (GUILD_FORUM)', () => {
  const { call, db, signUp } = useServer({ ...VARS, GUILD_FORUM: '' });

  test('the page is as before it', async () => {
    const { cookie } = await signUp('lider');
    await call('POST', '/api/character', { cookie, body: { name: 'Mirogniew', classId: 'mage', appearance: 'male' } });
    const base = await db();
    await base.prepare('UPDATE characters SET level = 30, gold = 50000').run();
    await base.prepare('UPDATE users SET chat_rules_at = 1').run();
    assert.equal((await call('POST', '/api/guild/found', { cookie, body: { name: 'Leśni Bracia', tag: 'LB' } })).status, 200);
    await call('POST', '/api/chat', { cookie, body: { channel: 'notice', text: 'Ogłoszenie.' } });
    assert.equal((await call('GET', '/api/guild/fame-chest', { cookie })).data.guild.notice, null);
  });
});
