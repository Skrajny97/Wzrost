// The chat of the Społeczność tab, from character level 5: messages of the
// Globalny channel after the rules are accepted, written no faster than the
// rules allow, without links and with rude words masked; reports, hidden
// players, and the moderation: the author's account (the admin) and the
// moderators it names.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { unlockMessages } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('Czat', () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });
  const players = {};

  // An account with a character at the chat's level, the chat's rules
  // accepted unless `rules` is false.
  async function player(login, { rules = true, level = 5 } = {}) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name: login, classId: 'mage', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ? WHERE name = ?').bind(level, login).run();
    if (rules) await call('POST', '/api/chat/rules', { cookie });
    return cookie;
  }
  // The author's account, bound to Google as the author's must be.
  async function admin() {
    const cookie = await player('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    return cookie;
  }

  beforeEach(async () => {
    players.ala = await player('Ala');
    players.ola = await player('Ola');
  });

  const send = (cookie, text) => call('POST', '/api/chat', { cookie, body: { channel: 'global', text } });
  const read = async (cookie, query = '') => (await call('GET', `/api/chat?channel=global${query}`, { cookie })).data;
  // Moves every message `seconds` into the past, past the wait between messages.
  const age = async (seconds = 10) => (await db()).prepare('UPDATE chat_messages SET created_at = created_at - ?').bind(seconds * 1000).run();

  test('a message reaches every player, under the character\'s name, level and class', async () => {
    const sent = await send(players.ala, '  Cześć\nwszystkim!  ');
    assert.equal(sent.status, 201);
    assert.deepEqual(
      [sent.data.message.text, sent.data.message.name, sent.data.message.level, sent.data.message.classId, sent.data.message.own, sent.data.message.role],
      ['Cześć wszystkim!', 'Ala', 5, 'mage', true, null],
    );
    const seen = await read(players.ola);
    assert.deepEqual(seen.messages.map(({ name, text, own }) => [name, text, own]), [['Ala', 'Cześć wszystkim!', false]]);
    assert.equal(seen.rulesAccepted, true);
    assert.equal(seen.mutedUntil, null);
    assert.equal(seen.reports, undefined);
    assert.equal(seen.role, null);
    // Only what came after the last message the page has.
    await age();
    const next = await send(players.ola, 'Hej!');
    assert.deepEqual((await read(players.ala, `&after=${sent.data.message.id}`)).messages.map(({ id }) => id), [next.data.message.id]);
    assert.equal((await call('GET', '/api/chat?channel=nowhere', { cookie: players.ala })).status, 404);
    // The level is the character's current one, also under older messages.
    await (await db()).prepare("UPDATE characters SET level = 12 WHERE name = 'Ala'").run();
    assert.deepEqual((await read(players.ola)).messages.filter(({ name }) => name === 'Ala').map(({ level }) => level), [12]);
  });

  test('opens at character level 5, which the report announces; Szybkie Polowanie (2) and the Portale (3) come before it (1630 A)', async () => {
    const young = await player('Ewa', { rules: false, level: 4 });
    for (const [method, path] of [['GET', '/api/chat?channel=global'], ['POST', '/api/chat'], ['POST', '/api/chat/rules'], ['POST', '/api/chat/report']]) {
      const answer = await call(method, path, { cookie: young, body: method === 'POST' ? { text: 'Hej', messageId: 1 } : undefined });
      assert.deepEqual([answer.status, answer.data.error.code], [403, 'locked'], path);
    }
    const level = content.unlocksById.community.level;
    assert.equal(level, 5);
    assert.deepEqual(unlockMessages(level, content), [content.unlocksById.community.message]);
    assert.deepEqual(unlockMessages(2, content), [content.unlocksById.stats.message, content.unlocksById['quick-hunts'].message]);
    assert.deepEqual(unlockMessages(3, content), [content.unlocksById.portals.message]);
  });

  test('writes after the rules are accepted, not too fast, without links, with rude words masked', async () => {
    const newcomer = await player('Ewa', { rules: false });
    assert.equal((await read(newcomer)).rulesAccepted, false);
    assert.equal((await send(newcomer, 'Hej')).data.error.code, 'rules');
    assert.equal((await call('POST', '/api/chat/rules', { cookie: newcomer })).status, 200);
    assert.equal((await send(newcomer, 'Hej')).status, 201);
    assert.equal((await send(newcomer, 'Hej znowu')).data.error.code, 'too_fast');
    await age();
    assert.equal((await send(newcomer, '   ')).data.error.code, 'empty');
    assert.equal((await send(newcomer, 'a'.repeat(content.chat.rules.maxLength + 1))).data.error.code, 'too_long');
    for (const link of ['https://example.com', 'wejdź na www.strona', 'mój serwer: discord.gg/abc', 'zobacz gra.pl']) {
      assert.equal((await send(newcomer, link)).data.error.code, 'link', link);
    }
    const masked = await send(newcomer, 'Ty KURWA, co za pierdoły');
    assert.equal(masked.data.message.text, 'Ty *****, co za ********');
    // A rude part inside an allowed one (wordsAllowed) stays: "pushujący"
    // holds "huj" (19.11.2026), while the word on its own is starred.
    await age();
    const pushed = await send(newcomer, 'Guzik pushujący, Rushujemy, a ten huj nie');
    assert.equal(pushed.data.message.text, 'Guzik pushujący, Rushujemy, a ten *** nie');
    // A message without a character is not written.
    const { cookie } = await signUp('Bez');
    await call('POST', '/api/chat/rules', { cookie });
    assert.equal((await send(cookie, 'Hej')).data.error.code, 'no_character');
  });

  test('only the admin writes links, bare or with a label, the label counting towards the length and the address kept whole', async () => {
    const author = await admin();
    // A player still writes none, not even in the admin's form.
    assert.equal((await send(players.ala, '[Changelog - 1](https://insightrpg.com/zmiany)')).data.error.code, 'link');
    const text = 'Nowości w grze: [Changelog - 1](https://claude.ai/artifact/9jPtkYkTJ67d3akFB8imGX) i https://insightrpg.com';
    const sent = await send(author, text);
    assert.equal(sent.status, 201, JSON.stringify(sent.data).slice(0, 200));
    assert.deepEqual([sent.data.message.text, sent.data.message.role], [text, 'admin']);
    assert.equal((await read(players.ala)).messages.at(-1).text, text);
    // The label counts as what the chat shows, the whole message within
    // linkMaxLength signs.
    await age();
    // The admin writes up to adminMaxLength signs, a player maxLength.
    const { maxLength, adminMaxLength, linkMaxLength } = content.chat.rules;
    const longAddress = `https://insightrpg.com/${'a'.repeat(400)}`;
    assert.equal((await send(author, `${'b'.repeat(adminMaxLength - 5)} [link](${longAddress})`)).status, 201);
    await age();
    assert.equal((await send(author, `${'b'.repeat(adminMaxLength - 3)} [link](${longAddress})`)).data.error.code, 'too_long');
    const address = `https://insightrpg.com/${'a'.repeat(Math.ceil(linkMaxLength / 2))}`;
    assert.equal((await send(author, `[link](${address}) [link](${address})`)).data.error.code, 'too_long');
    assert.ok(linkMaxLength > adminMaxLength && adminMaxLength > maxLength);
    // 5000 for the admin since 1.12.2026 (the author: „admin powinien mieć
    // nieograniczoną albo bardzo dużą liczbę znaków”), 6000 with addresses.
    assert.deepEqual([maxLength, adminMaxLength, linkMaxLength], [500, 5000, 6000]);
    // Rude words go to stars around the links and in the labels, the
    // addresses keep their letters.
    const masked = await send(author, 'KURWA [KURWA](https://insightrpg.com/kurwa)');
    assert.equal(masked.data.message.text, '***** [*****](https://insightrpg.com/kurwa)');
  });

  test('a player hides another one\'s messages and shows them again', async () => {
    const { message } = (await send(players.ola, 'Spam')).data;
    assert.equal((await call('POST', '/api/chat/block', { cookie: players.ola, body: { messageId: message.id } })).data.error.code, 'own');
    const blocked = await call('POST', '/api/chat/block', { cookie: players.ala, body: { messageId: message.id } });
    assert.deepEqual(blocked.data.blocked.map(({ name }) => name), ['Ola']);
    assert.equal((await read(players.ala)).messages.length, 0);
    assert.equal((await read(players.ola)).messages.length, 1);
    const shown = await call('POST', '/api/chat/unblock', { cookie: players.ala, body: { id: blocked.data.blocked[0].id } });
    assert.deepEqual(shown.data.blocked, []);
    assert.equal((await read(players.ala)).messages.length, 1);
  });

  test('reports reach the author, and a message reported by enough players goes down', async () => {
    const { message } = (await send(players.ola, 'Coś brzydkiego')).data;
    const reporters = [players.ala, await player('Ewa'), await player('Iza')];
    assert.equal((await call('POST', '/api/chat/report', { cookie: players.ola, body: { messageId: message.id } })).data.error.code, 'own');
    for (const cookie of reporters.slice(0, -1)) await call('POST', '/api/chat/report', { cookie, body: { messageId: message.id } });
    // The same player again counts once.
    await call('POST', '/api/chat/report', { cookie: players.ala, body: { messageId: message.id } });
    assert.equal((await read(players.ala)).messages.length, 1);
    const last = await call('POST', '/api/chat/report', { cookie: reporters.at(-1), body: { messageId: message.id } });
    assert.equal(last.data.text, 'Zgłoszono. Moderacja sprawdzi tę wiadomość.');
    const seen = await read(players.ala, `&after=${message.id}&from=${message.id}`);
    assert.deepEqual([seen.messages.length, seen.hidden], [0, [message.id]]);
    assert.equal((await read(players.ala)).messages.length, 0);
  });

  test('the admin takes a message down or keeps it, and silences an account', async () => {
    const author = await admin();
    const { message } = (await send(players.ola, 'Coś brzydkiego')).data;
    await call('POST', '/api/chat/report', { cookie: players.ala, body: { messageId: message.id } });
    assert.deepEqual([(await read(author)).role, (await read(author)).reports], ['admin', 1]);
    assert.equal((await call('POST', '/api/chat/moderate', { cookie: players.ala, body: { messageId: message.id, action: 'hide' } })).status, 404);
    assert.equal((await call('GET', '/api/chat/reports', { cookie: players.ala })).status, 404);

    let { reports } = (await call('GET', '/api/chat/reports', { cookie: author })).data;
    assert.deepEqual(reports.map(({ messageId, name, login, text, reports: count, hidden }) => [messageId, name, login, text, count, hidden]), [[message.id, 'Ola', 'Ola', 'Coś brzydkiego', 1, false]]);
    assert.equal((await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: message.id, action: 'keep' } })).status, 200);
    ({ reports } = (await call('GET', '/api/chat/reports', { cookie: author })).data);
    assert.deepEqual(reports, []);
    assert.equal((await read(players.ala)).messages.length, 1);
    // A report kept by the moderation does not come back from the same player.
    await call('POST', '/api/chat/report', { cookie: players.ala, body: { messageId: message.id } });
    assert.equal((await read(author)).reports, 0);

    await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: message.id, action: 'hide' } });
    assert.equal((await read(players.ala)).messages.length, 0);
    await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: message.id, action: 'muteDay' } });
    const muted = await send(players.ola, 'Już nic nie piszę');
    assert.deepEqual([muted.status, muted.data.error.code], [403, 'muted']);
    assert.match(muted.data.error.message, /wyciszony do/);
    assert.ok((await read(players.ola)).mutedUntil > Date.now());
    await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: message.id, action: 'muteForever' } });
    assert.match((await send(players.ola, 'Hej')).data.error.message, /na stałe/);
    const panel = (await call('GET', '/api/author', { cookie: author })).data;
    assert.ok(panel.accounts.find((account) => account.login === 'Ola').chatMutedUntil > Date.now());
    assert.equal(panel.chatReports, undefined);
    assert.equal((await call('POST', '/api/author/chat/unmute', { cookie: author, body: { login: 'Ola' } })).status, 200);
    await age();
    assert.equal((await send(players.ola, 'Dziękuję')).status, 201);
    assert.equal((await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: message.id, action: 'ban' } })).data.error.code, 'invalid_action');
  });

  test('the chat marks the admin and the moderators, and a moderator moderates the players only', async () => {
    const author = await admin();
    assert.equal((await call('POST', '/api/author/chat/moderator', { cookie: players.ola, body: { login: 'Ola', moderator: true } })).status, 404);
    assert.equal((await call('POST', '/api/author/chat/moderator', { cookie: author, body: { login: 'Ola', moderator: true } })).status, 200);
    assert.equal((await call('GET', '/api/author', { cookie: author })).data.accounts.find((account) => account.login === 'Ola').chatModerator, true);
    const fromAdmin = (await send(author, 'Witajcie w Insight!')).data.message;
    const fromModerator = (await send(players.ola, 'Pilnuję porządku.')).data.message;
    const fromPlayer = (await send(players.ala, 'Coś brzydkiego')).data.message;
    assert.deepEqual((await read(players.ala)).messages.map(({ name, role }) => [name, role]), [['szef', 'admin'], ['Ola', 'moderator'], ['Ala', null]]);
    assert.equal((await read(players.ola)).role, 'moderator');

    await call('POST', '/api/chat/report', { cookie: author, body: { messageId: fromPlayer.id } });
    const { reports } = (await call('GET', '/api/chat/reports', { cookie: players.ola })).data;
    assert.deepEqual(reports.map(({ name, login, role }) => [name, login, role]), [['Ala', undefined, null]]);
    assert.equal((await call('POST', '/api/chat/moderate', { cookie: players.ola, body: { messageId: fromPlayer.id, action: 'hide' } })).status, 200);
    for (const messageId of [fromAdmin.id, fromModerator.id]) {
      const refused = await call('POST', '/api/chat/moderate', { cookie: players.ola, body: { messageId, action: 'muteDay' } });
      assert.deepEqual([refused.status, refused.data.error.code], [403, 'protected']);
    }
    assert.equal((await call('POST', '/api/author/chat/unmute', { cookie: players.ola, body: { login: 'Ala' } })).status, 404);

    await call('POST', '/api/author/chat/moderator', { cookie: author, body: { login: 'Ola', moderator: false } });
    assert.equal((await read(players.ala)).messages.find(({ name }) => name === 'Ola').role, null);
    assert.equal((await call('GET', '/api/chat/reports', { cookie: players.ola })).status, 404);
  });

  test('a tap on a name shows that character: its levels, what it wears and its skills', async () => {
    const database = await db();
    const ala = await database.prepare("SELECT id FROM characters WHERE name = 'Ala'").first();
    const skill = content.skills.find((entry) => entry.classId === 'mage' && entry.classLevel === 10);
    await database.prepare('UPDATE characters SET class_level = 10, skills = ? WHERE id = ?').bind(JSON.stringify({ [skill.id]: 3 }), ala.id).run();
    await database
      .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)')
      // A hood, which a Mag wears: worn gear of another class's kind is made
      // into the class's own at the next look (991 A, regearItem).
      .bind(ala.id, 'head', JSON.stringify({ base: 'hood', slot: 'head', level: 1, rarity: 'common', affixes: [], armor: 6, upgrade: 2 }))
      .run();
    const { profile } = (await call('GET', `/api/profile/${encodeURIComponent('ala')}`, { cookie: players.ola })).data;
    assert.deepEqual([profile.name, profile.className, profile.level, profile.classLevel, profile.role], ['Ala', 'Mag', 5, 10, null]);
    assert.equal(profile.equipment.length, content.slots.length);
    const head = profile.equipment.find((entry) => entry.slot === 'head').item;
    assert.deepEqual([head.base, head.upgrade, head.rarity], ['hood', 2, 'common']);
    assert.ok(head.properties.length > 0);
    assert.equal(head.price, undefined);
    assert.equal(profile.equipment.find((entry) => entry.slot === 'weapon').item, null);
    assert.deepEqual(profile.skills.map(({ id, level, path }) => [id, level, path]), [[skill.id, 3, 'main']]);
    // Each skill with what its card on the Umiejętności tab tells, in Ala's
    // own numbers, for a tap on it (a player, 29.11.2026).
    const own = (await call('GET', '/api/character', { cookie: players.ala })).data.character.skills.pools.flatMap((pool) => pool.options).find((option) => option.id === skill.id);
    const [shown] = profile.skills;
    assert.ok(own.description && own.effect && own.next && own.cost);
    assert.deepEqual([shown.style, shown.description, shown.effect, shown.next, shown.cost], [own.style, own.description, own.effect, own.next, own.cost]);
    assert.equal(profile.gold, undefined);
    assert.equal((await call('GET', '/api/profile/Nikt', { cookie: players.ola })).data.error.code, 'no_character');
  });

  test('the Społeczność tab hears of the newest message someone else wrote', async () => {
    const latest = async (cookie) => (await call('GET', '/api/chat/latest', { cookie })).data.latest;
    assert.equal(await latest(players.ala), 0);
    const { message } = (await send(players.ola, 'Hej!')).data;
    assert.deepEqual([await latest(players.ala), await latest(players.ola)], [message.id, 0]);
    await call('POST', '/api/chat/block', { cookie: players.ala, body: { messageId: message.id } });
    assert.equal(await latest(players.ala), 0);
  });

  test('a message read on one device no longer waits as new on another', async () => {
    const seen = async () => (await call('GET', '/api/chat/latest', { cookie: players.ala })).data.seen;
    const mark = (body) => call('POST', '/api/chat/seen', { cookie: players.ala, body });
    const { message } = (await send(players.ola, 'Hej!')).data;
    assert.deepEqual(await seen(), { global: 0, trade: 0, guild: 0, notice: 0, lead: 0, party: 0, staff: 0, private: {} });
    assert.equal((await mark({ global: message.id })).status, 200);
    assert.deepEqual(await seen(), { global: message.id, trade: 0, guild: 0, notice: 0, lead: 0, party: 0, staff: 0, private: {} });
    // A mark only goes forward, and only for the character's own reading.
    await mark({ global: 1 });
    assert.equal((await seen()).global, message.id);
    assert.equal((await call('GET', '/api/chat/latest', { cookie: players.ola })).data.seen.global, 0);
    const id = async (name) => (await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
    const [ala, ola] = [await id('Ala'), await id('Ola')];
    const whisper = async (text) => {
      await age();
      return (await call('POST', '/api/chat', { cookie: players.ola, body: { with: ala, text } })).data.message.id;
    };
    const [first, second] = [await whisper('Raz'), await whisper('Dwa')];
    await mark({ with: ola, id: second });
    await mark({ with: ola, id: first });
    assert.deepEqual((await seen()).private, { [ola]: second });
    // Only a message of the conversation marks it (the code review).
    await mark({ with: ola + 1000, id: second });
    await mark({ with: ola, id: message.id + 1000 });
    assert.deepEqual((await seen()).private, { [ola]: second });
  });

  test("the moderation's channel Administracja: the admin and the moderators read and write it, nobody else, and it tags no one", async () => {
    const author = await admin();
    assert.equal((await call('POST', '/api/author/chat/moderator', { cookie: author, body: { login: 'Ola', moderator: true } })).status, 200);
    const staff = (cookie, text) => call('POST', '/api/chat', { cookie, body: { channel: 'staff', text } });
    const readStaff = (cookie) => call('GET', '/api/chat?channel=staff', { cookie });
    const sent = await staff(author, 'Witajcie w kanale moderacji, @Ala nie usłyszy.');
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    await age();
    assert.equal((await staff(players.ola, 'Dzięki!')).status, 201);
    const seen = await readStaff(players.ola);
    assert.equal(seen.status, 200);
    assert.deepEqual([seen.data.channel, seen.data.messages.map(({ name, role }) => [name, role])], ['staff', [['szef', 'admin'], ['Ola', 'moderator']]]);
    // A player neither reads nor writes there, nor sees it in the global one.
    for (const answer of [await readStaff(players.ala), await staff(players.ala, 'A ja?')]) assert.deepEqual([answer.status, answer.data.error.code], [403, 'no_staff']);
    assert.ok(!(await read(players.ala)).messages.some(({ text }) => text.startsWith('Witajcie')));
    // Its news reaches the moderation only; the tag above went nowhere.
    const latest = async (cookie) => (await call('GET', '/api/chat/latest', { cookie })).data;
    assert.ok((await latest(author)).staff.latest > 0);
    assert.equal((await latest(players.ala)).staff, null);
    assert.equal((await (await db()).prepare('SELECT COUNT(*) AS n FROM chat_mentions').first()).n, 0);
    // Its mark is kept like the other channels'.
    const mark = (await latest(author)).staff.latest;
    assert.equal((await call('POST', '/api/chat/seen', { cookie: author, body: { staff: mark } })).status, 200);
    assert.equal((await latest(author)).seen.staff, mark);
    // A moderator no more is out of it.
    await call('POST', '/api/author/chat/moderator', { cookie: author, body: { login: 'Ola', moderator: false } });
    assert.equal((await readStaff(players.ola)).status, 403);
  });

  test('the channel keeps its last messages and the reported ones, and they go with the character', async () => {
    const database = await db();
    const { message } = (await send(players.ola, 'Zgłoszona')).data;
    await call('POST', '/api/chat/report', { cookie: players.ala, body: { messageId: message.id } });
    const { keep } = content.chat.rules;
    const user = await database.prepare("SELECT u.id AS user_id, c.id AS character_id FROM users u JOIN characters c ON c.user_id = u.id WHERE u.login = 'Ala'").first();
    const rows = Array.from({ length: keep + 5 }, (_, i) =>
      database
        .prepare("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) VALUES ('global', ?, ?, 'Ala', 1, 'mage', ?, 0)")
        .bind(user.user_id, user.character_id, `Wiadomość ${i}`),
    );
    await database.batch(rows);
    await send(players.ala, 'Ostatnia');
    const count = async (where = '1') => (await database.prepare(`SELECT COUNT(*) AS n FROM chat_messages WHERE ${where}`).first()).n;
    assert.equal(await count(), keep + 1);
    assert.equal(await count(`id = ${message.id}`), 1);
    assert.equal((await read(players.ola)).messages.length, content.chat.rules.page);

    assert.equal((await call('DELETE', '/api/character', { cookie: players.ola })).status, 200);
    assert.equal(await count(`id = ${message.id}`), 0);
    assert.equal((await database.prepare('SELECT COUNT(*) AS n FROM chat_reports').first()).n, 0);
  });
  test('a private message is only for its two characters, with a tab for each conversation', async () => {
    const database = await db();
    const id = async (name) => (await database.prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
    const [ala, ola] = [await id('Ala'), await id('Ola')];
    const ewa = await player('Ewa');
    const whisper = (cookie, to, text) => call('POST', '/api/chat', { cookie, body: { with: to, text } });
    const sent = await whisper(players.ala, ola, 'Tylko dla Ciebie');
    assert.equal(sent.status, 201);
    assert.equal(sent.data.message.own, true);
    // Ola reads it in the conversation with Ala, and has a tab for it.
    const seen = (await call('GET', `/api/chat?with=${ala}`, { cookie: players.ola })).data;
    // Over the conversation, whether Ala's player plays now (#397): Ala
    // just wrote.
    assert.deepEqual({ ...seen.with, level: typeof seen.with.level, seenAt: typeof seen.with.seenAt }, { id: ala, name: 'Ala', level: 'number', classId: 'mage', online: true, seenAt: 'number' });
    assert.deepEqual(seen.messages.map(({ name, text, own }) => [name, text, own]), [['Ala', 'Tylko dla Ciebie', false]]);
    // The tab, also with the conversation's last message for the list of
    // conversations and the bubble of a new one (#397).
    const [tab] = seen.conversations;
    assert.equal(seen.conversations.length, 1);
    assert.deepEqual(
      { ...tab, level: typeof tab.level, seenAt: typeof tab.seenAt, at: typeof tab.at },
      { id: ala, name: 'Ala', level: 'number', classId: 'mage', online: true, seenAt: 'number', latest: sent.data.message.id, last: sent.data.message.id, text: 'Tylko dla Ciebie', at: 'number', mine: false },
    );
    // Ala's own tab says she wrote the last message.
    const own = (await call('GET', `/api/chat?with=${ola}`, { cookie: players.ala })).data.conversations;
    assert.deepEqual(own.map(({ id: other, latest, mine, text }) => [other, latest, mine, text]), [[ola, 0, true, 'Tylko dla Ciebie']]);
    const light = (await call('GET', '/api/chat/latest', { cookie: players.ola })).data;
    assert.deepEqual([light.latest, light.conversations.map(({ id: other, latest }) => [other, latest])], [0, [[ala, sent.data.message.id]]]);
    // Nobody else sees it, in the Globalny or with either of them.
    assert.deepEqual((await read(ewa)).messages, []);
    assert.deepEqual((await call('GET', `/api/chat?with=${ola}`, { cookie: ewa })).data.messages, []);
    assert.deepEqual((await call('GET', `/api/chat?with=${ala}`, { cookie: ewa })).data.conversations, []);
    assert.equal((await call('POST', '/api/chat/report', { cookie: ewa, body: { messageId: sent.data.message.id } })).status, 404);
    // Reported by Ola, the moderation sees it, marked private.
    await call('POST', '/api/chat/report', { cookie: players.ola, body: { messageId: sent.data.message.id } });
    const reports = (await call('GET', '/api/chat/reports', { cookie: await admin() })).data.reports;
    assert.deepEqual(reports.map(({ text, private: secret }) => [text, secret]), [['Tylko dla Ciebie', true]]);
    // Not to oneself, nor to a character without the Społeczność.
    assert.equal((await whisper(players.ola, ola, 'Ja')).data.error.code, 'self');
    await player('Iza', { level: 4 });
    assert.equal((await whisper(players.ola, await id('Iza'), 'Hej')).data.error.code, 'locked');
    // Once Ola hides Ala, neither writes to the other, and the tab goes.
    await call('POST', '/api/chat/block', { cookie: players.ola, body: { messageId: sent.data.message.id } });
    await age();
    assert.equal((await whisper(players.ala, ola, 'Halo?')).data.error.code, 'refused');
    assert.equal((await whisper(players.ola, ala, 'Halo?')).data.error.code, 'hiding');
    assert.deepEqual((await call('GET', '/api/chat/latest', { cookie: players.ola })).data.conversations, []);
    // A character gone takes the conversation along, both ways.
    await call('POST', '/api/chat/unblock', { cookie: players.ola, body: { id: (await read(players.ola)).blocked[0].id } });
    await whisper(players.ola, ala, 'Wracam');
    await call('DELETE', '/api/character', { cookie: players.ala });
    assert.equal((await database.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE channel = 'private'").first()).n, 0);
  });

  test('a closed private conversation leaves the tabs until a newer message comes', async () => {
    const database = await db();
    const id = async (name) => (await database.prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
    const [ala, ola] = [await id('Ala'), await id('Ola')];
    const whisper = (cookie, to, text) => call('POST', '/api/chat', { cookie, body: { with: to, text } });
    const tabs = async (cookie) => (await call('GET', '/api/chat?channel=global', { cookie })).data.conversations.map((entry) => entry.id);
    await whisper(players.ala, ola, 'Hej');
    assert.deepEqual(await tabs(players.ola), [ala]);
    assert.equal((await call('POST', '/api/chat/close', { cookie: players.ola, body: { with: ala } })).status, 200);
    assert.deepEqual(await tabs(players.ola), []);
    assert.deepEqual((await call('GET', '/api/chat/latest', { cookie: players.ola })).data.conversations, []);
    // Only for the one who closed it, and the messages stay.
    assert.deepEqual(await tabs(players.ala), [ola]);
    assert.equal((await call('GET', `/api/chat?with=${ala}`, { cookie: players.ola })).data.messages.length, 1);
    await age();
    await whisper(players.ala, ola, 'Jesteś?');
    assert.deepEqual(await tabs(players.ola), [ala]);
    assert.equal((await call('POST', '/api/chat/close', { cookie: players.ola, body: { with: 999999 } })).status, 404);
  });

  test('a message in the Wymiana shows items from the bag, as they were when it was sent', async () => {
    const database = await db();
    const ala = (await database.prepare("SELECT id FROM characters WHERE name = 'Ala'").first()).id;
    const amulet = { base: 'amulet', slot: 'amulet', level: 4, rarity: 'rare', affixes: [], implicit: { stat: 'will', value: 2 } };
    const inBag = async (item) => (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(ala, JSON.stringify(item)).run()).meta.last_row_id;
    const [one, two] = [await inBag(amulet), await inBag({ ...amulet, level: 5 })];
    const offer = (body) => call('POST', '/api/chat', { cookie: players.ala, body: { channel: 'trade', text: 'Sprzedam amulety', ...body } });
    const sent = await offer({ items: [one, two] });
    assert.equal(sent.status, 201);
    assert.deepEqual(sent.data.message.items.map(({ base, level, rarity }) => [base, level, rarity]), [['amulet', 4, 'rare'], ['amulet', 5, 'rare']]);
    const seen = (await call('GET', '/api/chat?channel=trade', { cookie: players.ola })).data.messages;
    assert.deepEqual(seen.map(({ text, items }) => [text, items.length]), [['Sprzedam amulety', 2]]);
    assert.ok(seen[0].items[0].name && seen[0].items[0].properties.length > 0);
    // The Globalny has no items, and the channels keep apart.
    assert.deepEqual((await read(players.ola)).messages, []);
    await age();
    assert.equal((await call('POST', '/api/chat', { cookie: players.ala, body: { channel: 'global', text: 'Hej', items: [one] } })).data.error.code, 'no_items_here');
    // Only items of the writer's bag, at most three, none twice.
    const worn = (await database.prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'amulet', ?, 0)").bind(ala, JSON.stringify(amulet)).run()).meta.last_row_id;
    assert.equal((await offer({ items: [worn] })).data.error.code, 'not_in_bag');
    assert.equal((await offer({ items: [one, one] })).data.error.code, 'bad_items');
    const more = [await inBag(amulet), await inBag(amulet)];
    assert.equal((await offer({ items: [one, two, ...more] })).data.error.code, 'too_many_items');
    // Sold or traded later, the offer still shows the item as it was.
    await database.prepare('DELETE FROM items WHERE id = ?').bind(one).run();
    assert.equal((await call('GET', '/api/chat?channel=trade', { cookie: players.ola })).data.messages[0].items.length, 2);
  });

  test('a message in the Wymiana shows the writer\'s materials, minerals, herbs, potions and camp resources, no more than it has', async () => {
    const database = await db();
    await database
      .prepare("UPDATE characters SET materials = ?, minerals = ?, herbs = ?, potions = ?, resources = ? WHERE name = 'Ala'")
      .bind(JSON.stringify({ 'material:rare': 12 }), JSON.stringify({ quartz: 3 }), JSON.stringify({ comfrey: 40 }), JSON.stringify({ 'lesser-healing': 2 }), JSON.stringify({ wood: 500 }))
      .run();
    const offer = (stacks, channel = 'trade') => call('POST', '/api/chat', { cookie: players.ala, body: { channel, text: 'Sprzedam', stacks } });
    const goods = [
      { kind: 'material', id: 'material:rare', count: 10 },
      { kind: 'mineral', id: 'quartz', count: 3 },
      { kind: 'herb', id: 'comfrey', count: 40 },
      { kind: 'potion', id: 'lesser-healing', count: 1 },
      { kind: 'resource', id: 'wood', count: 500 },
    ];
    const sent = await offer(goods);
    assert.equal(sent.status, 201);
    assert.equal(sent.data.message.stacks.length, 5);
    const [seen] = (await call('GET', '/api/chat?channel=trade', { cookie: players.ola })).data.messages;
    assert.deepEqual(
      seen.stacks.map(({ kind, id, count }) => ({ kind, id, count })),
      goods,
    );
    // Each with its name in the reader's language, a material and a mineral
    // with their rarity, and what each is.
    const [material, quartz, comfrey] = seen.stacks;
    assert.match(material.name, /^Materiał rzadki$/);
    assert.equal(material.materialId, 'material');
    assert.ok(material.color && material.rarityName && material.description);
    assert.equal(quartz.rarity, 'common');
    assert.equal(comfrey.name, 'Żywokost');
    assert.equal(comfrey.rarity, undefined);
    // Only in the Wymiana, only what the writer has, at most five kinds,
    // none twice.
    await age();
    assert.equal((await offer([goods[0]], 'global')).data.error.code, 'no_items_here');
    assert.equal((await offer([{ ...goods[0], count: 13 }])).data.error.code, 'not_enough');
    assert.equal((await offer([{ kind: 'herb', id: 'nothing', count: 1 }])).data.error.code, 'bad_stacks');
    assert.equal((await offer([{ kind: 'gold', id: 'gold', count: 1 }])).data.error.code, 'bad_stacks');
    assert.equal((await offer([{ ...goods[2], count: 0 }])).data.error.code, 'bad_stacks');
    assert.equal((await offer([goods[2], goods[2]])).data.error.code, 'bad_stacks');
    assert.equal((await offer([...goods, { kind: 'mineral', id: 'iron-ore', count: 1 }])).data.error.code, 'too_many_stacks');
    // Spent later, the offer still shows the pieces it named.
    await database.prepare("UPDATE characters SET herbs = '{}' WHERE name = 'Ala'").run();
    assert.equal((await call('GET', '/api/chat?channel=trade', { cookie: players.ola })).data.messages[0].stacks.length, 5);
    // A page from before #295 names a creature's own material: the universal
    // material of its rarity, counted once with it.
    const old = { kind: 'material', id: 'wolf-pelt:rare', count: 12 };
    assert.equal((await offer([old, goods[0]])).data.error.code, 'bad_stacks');
    await age();
    const sold = await offer([old]);
    assert.equal(sold.status, 201);
    assert.deepEqual(sold.data.message.stacks.map(({ id, count }) => [id, count]), [['material:rare', 12]]);
  });
});
