// One's own message taken down (1.12.2026; the author: „Potrzebujemy
// możliwości usuwania wiadomości na czacie”; src/server/chat.js,
// deleteChat): every player deletes its own messages, in the channels and in
// a private conversation, and the message goes for everyone as one the
// moderation takes down, off the pin of its guild's channel too; nobody
// deletes another's message or a line of the System; a message reported
// stays in the moderation's reports, marked, and "keep" does not bring it
// back. The admin's longer messages (adminMaxLength, linkMaxLength) and the
// page's counter, which counts a message's signs as the server does
// (src/client/chat-length.js).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { chatLength, lengthState } from '../src/client/chat-length.js';
import { cleanText } from '../src/server/chat.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe("one's own message deleted", () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });
  const cookies = {};

  // A player at the guilds' founding level, the chat's rules accepted; its
  // character has its login for a name.
  async function player(login) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name: login, classId: 'mage', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, gold = 5000 WHERE name = ?').bind(login).run();
    await call('POST', '/api/chat/rules', { cookie: cookies[login] });
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const idOf = async (name) => (await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
  // The chat's pause between one's messages, past.
  const later = async () => (await db()).prepare('UPDATE chat_messages SET created_at = created_at - 10000').run();
  const say = async (login, body) => {
    await later();
    const sent = await as(login, 'POST', '/api/chat', body);
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    return sent.data.message;
  };
  const remove = (login, messageId) => as(login, 'POST', '/api/chat/delete', { messageId });
  const read = async (login, query) => (await as(login, 'GET', `/api/chat?${query}`)).data;
  const texts = (answer) => answer.messages.map((message) => message.text);
  // Ala's guild, Ola in it.
  async function guild() {
    await as('Ala', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const guildId = (await as('Ala', 'GET', '/api/guild')).data.guild.id;
    await as('Ala', 'POST', '/api/guild/invite', { name: 'Ola' });
    await as('Ola', 'POST', '/api/guild/accept', { guildId });
  }

  beforeEach(async () => {
    for (const login of ['Ala', 'Ola', 'Ewa']) await player(login);
  });

  test("a player deletes its own message in the Globalny, in its guild's channel and in a private conversation, and it goes for everyone", async () => {
    // The Globalny: gone for the others, also for a page that showed it.
    const kept = await say('Ala', { channel: 'global', text: 'Ta zostaje' });
    const typo = await say('Ala', { channel: 'global', text: 'Pomyłka w wiadomości' });
    assert.deepEqual(texts(await read('Ola', 'channel=global')), ['Ta zostaje', 'Pomyłka w wiadomości']);
    assert.equal((await as('Ewa', 'GET', '/api/chat/latest')).data.latest, typo.id);
    const deleted = await remove('Ala', typo.id);
    assert.deepEqual([deleted.status, deleted.data], [200, { deleted: typo.id }]);
    for (const login of ['Ala', 'Ola', 'Ewa']) assert.deepEqual(texts(await read(login, 'channel=global')), ['Ta zostaje'], login);
    // The page showing both hears it at its next asking, as of a message
    // the moderation takes down, and the chat's light no longer counts it.
    assert.deepEqual((await read('Ola', `channel=global&after=${typo.id}&from=${kept.id}`)).hidden, [typo.id]);
    assert.equal((await as('Ewa', 'GET', '/api/chat/latest')).data.latest, kept.id);

    // The guild's channel.
    await guild();
    const gathering = await say('Ola', { channel: 'guild', text: 'Zbiórka o 20:00' });
    assert.ok(texts(await read('Ala', 'channel=guild')).includes('Zbiórka o 20:00'));
    assert.equal((await remove('Ola', gathering.id)).status, 200);
    assert.ok(!texts(await read('Ala', 'channel=guild')).includes('Zbiórka o 20:00'));

    // A private conversation: of its one message gone, it leaves the tabs.
    const ala = await idOf('Ala');
    const whisper = await say('Ewa', { with: ala, text: 'Tylko dla Ciebie' });
    assert.deepEqual((await read('Ala', 'channel=global')).conversations.map((entry) => entry.name), ['Ewa']);
    assert.equal((await remove('Ewa', whisper.id)).status, 200);
    assert.deepEqual(texts(await read('Ala', `with=${await idOf('Ewa')}`)), []);
    assert.deepEqual((await read('Ala', 'channel=global')).conversations, []);
    assert.deepEqual((await as('Ala', 'GET', '/api/chat/latest')).data.conversations, []);
    // Gone, it is gone: deleted again, it is no more.
    const again = await remove('Ewa', whisper.id);
    assert.deepEqual([again.status, again.data.error.code], [404, 'no_message']);
  });

  test("one's own is any character's of the account; nobody deletes another's message, one it does not read or a line of the System", async () => {
    const own = await say('Ala', { channel: 'global', text: 'Napisała to Ala' });
    const others = await say('Ola', { channel: 'global', text: 'Napisała to Ola' });
    // Another player's: refused, with words of its own, and it stays.
    const refused = await remove('Ala', others.id);
    assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [403, 'not_own', 'Usunąć możesz tylko własną wiadomość.']);
    // The admin too: the moderation's „Usuń wiadomość” is another way
    // (POST /api/chat/moderate, test/chat.test.js).
    await player('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    assert.equal((await remove('szef', others.id)).data.error.code, 'not_own');
    assert.ok(texts(await read('Ewa', 'channel=global')).includes('Napisała to Ola'));
    // Another character of Ala's account, played now, deletes Ala's message:
    // the chat marks it as its own too.
    assert.equal((await as('Ala', 'POST', '/api/character', { name: 'Druga', classId: 'archer', appearance: 'female' })).status, 201);
    await (await db()).prepare("UPDATE characters SET level = 30 WHERE name = 'Druga'").run();
    assert.equal((await read('Ala', 'channel=global')).messages.find((message) => message.id === own.id).own, true);
    assert.equal((await remove('Ala', own.id)).status, 200);
    assert.deepEqual(texts(await read('Ewa', 'channel=global')), ['Napisała to Ola']);
    assert.equal((await as('Ala', 'POST', '/api/characters/choose', { id: await idOf('Ala') })).status, 200);

    // A line of the System: the Kronika's of Ola joining Ala's guild, under
    // Ola's account, which neither deletes.
    await guild();
    const system = await (await db()).prepare('SELECT id FROM chat_messages WHERE system = 1').first();
    for (const login of ['Ala', 'Ola']) {
      const answer = await remove(login, system.id);
      assert.deepEqual([answer.status, answer.data.error.code, answer.data.error.message], [400, 'system', 'Komunikatu Systemu nie usuniesz.'], login);
    }
    // One the player does not read: the guild's for one outside it, the
    // private one of two others, and one that is not there.
    const inGuild = await say('Ola', { channel: 'guild', text: 'Tylko dla gildii' });
    const whisper = await say('Ola', { with: await idOf('Ala'), text: 'Prywatnie' });
    for (const messageId of [inGuild.id, whisper.id, 999999, 'x']) assert.equal((await remove('Ewa', messageId)).data.error.code, 'no_message', String(messageId));
    assert.ok(texts(await read('Ala', 'channel=guild')).includes('Tylko dla gildii'));
  });

  test("the admin's longest message goes through whole, in Polish letters too, past a request's usual 4 KB", async () => {
    const { maxLength, adminMaxLength } = content.chat.rules;
    await player('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    // Two bytes each: 10 KB.
    const longest = await say('szef', { channel: 'global', text: 'ż'.repeat(adminMaxLength) });
    assert.equal(longest.text, 'ż'.repeat(adminMaxLength));
    assert.equal((await read('Ala', 'channel=global')).messages.at(-1).text.length, adminMaxLength);
    await later();
    assert.equal((await as('szef', 'POST', '/api/chat', { channel: 'global', text: 'ż'.repeat(adminMaxLength + 1) })).data.error.code, 'too_long');
    // A player's longest in signs of three bytes each fits the usual 4 KB.
    assert.equal((await say('Ala', { channel: 'global', text: '„'.repeat(maxLength) })).text.length, maxLength);
  });

  test('its pin goes with it, and reported it stays in the reports, marked, the moderation keeping nothing back', async () => {
    // Ola's message pinned by Ala, her guild's leader: deleted, it leaves
    // the pin, and it cannot be pinned again.
    await guild();
    const pinned = await say('Ola', { channel: 'guild', text: 'Ważne: zbiórka o świcie' });
    assert.equal((await as('Ala', 'POST', '/api/chat/pin', { messageId: pinned.id })).status, 200);
    assert.equal((await read('Ola', 'channel=guild')).pin.messageId, pinned.id);
    assert.equal((await remove('Ola', pinned.id)).status, 200);
    assert.equal((await read('Ala', 'channel=guild')).pin, null);
    assert.equal((await (await db()).prepare('SELECT COUNT(*) AS count FROM chat_pins').first()).count, 0);
    assert.equal((await as('Ala', 'POST', '/api/chat/pin', { messageId: pinned.id })).data.error.code, 'no_message');

    // A silenced player deletes its own messages still.
    const muted = await say('Ewa', { channel: 'global', text: 'Zaraz mnie wyciszą' });
    await (await db()).prepare("UPDATE users SET chat_muted_until = ? WHERE login = 'Ewa'").bind(Date.now() + 3600000).run();
    assert.equal((await remove('Ewa', muted.id)).status, 200);

    // Reported, then deleted: the moderation still has it, marked as
    // deleted by its writer, and "keep" closes its reports without
    // bringing it back.
    const rude = await say('Ola', { channel: 'global', text: 'Coś brzydkiego' });
    await as('Ala', 'POST', '/api/chat/report', { messageId: rude.id });
    assert.equal((await remove('Ola', rude.id)).status, 200);
    await player('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    const { reports } = (await as('szef', 'GET', '/api/chat/reports')).data;
    assert.deepEqual(
      reports.map(({ messageId, text, hidden, deleted, reports: count }) => [messageId, text, hidden, deleted, count]),
      [[rude.id, 'Coś brzydkiego', true, true, 1]],
    );
    assert.equal((await as('szef', 'POST', '/api/chat/moderate', { messageId: rude.id, action: 'keep' })).status, 200);
    assert.deepEqual((await as('szef', 'GET', '/api/chat/reports')).data.reports, []);
    assert.ok(!texts(await read('Ewa', 'channel=global')).includes('Coś brzydkiego'));
    // A message the reports took down still comes back with "keep".
    const reported = await say('Ola', { channel: 'global', text: 'Zgłoszona' });
    for (const login of ['Ala', 'Ewa', 'szef']) await as(login, 'POST', '/api/chat/report', { messageId: reported.id });
    assert.ok(!texts(await read('Ala', 'channel=global')).includes('Zgłoszona'));
    assert.equal((await as('szef', 'GET', '/api/chat/reports')).data.reports[0].deleted, false);
    await as('szef', 'POST', '/api/chat/moderate', { messageId: reported.id, action: 'keep' });
    assert.ok(texts(await read('Ala', 'channel=global')).includes('Zgłoszona'));
  });
});

describe("the admin's longer messages and the page's counter of signs", () => {
  const { maxLength, adminMaxLength, linkMaxLength } = content.chat.rules;
  // The server's verdict on a message: kept, or refused as too long.
  const fits = (raw, admin = false) => {
    try {
      cleanText(raw, { admin });
      return true;
    } catch (error) {
      if (error.code === 'too_long') return false;
      throw error;
    }
  };

  test('the admin writes up to 5000 signs as shown, 6000 with the addresses of its links, a player 500', () => {
    assert.deepEqual([maxLength, adminMaxLength, linkMaxLength], [500, 5000, 6000]);
  });

  test("an announcement on a guild's board: up to 5000 signs, with its lines and spaces; elsewhere one line", () => {
    const { noticeMaxLength } = content.chat.rules;
    assert.equal(noticeMaxLength, 5000);
    const written = '  Zasady gildii:  \r\n\r\n1. Gramy razem.\n   - co dzień Brama\n\n\n\n\n2. Pomagamy\tsobie.\n';
    const kept = 'Zasady gildii:\n\n1. Gramy razem.\n   - co dzień Brama\n\n\n2. Pomagamy sobie.';
    assert.equal(cleanText(written, { notice: true }), kept);
    assert.equal(chatLength(written, true, true), [...kept].length);
    assert.equal(cleanText(written), 'Zasady gildii: 1. Gramy razem. - co dzień Brama 2. Pomagamy sobie.');
    // No wall of empty space; the words that turn into stars and the links
    // as in the chat.
    assert.equal(cleanText(`a${' '.repeat(40)}b\n${'\n'.repeat(40)}c`, { notice: true }), `a${' '.repeat(8)}b\n\n\nc`);
    assert.equal(cleanText('Ty\nku\u200drwa', { notice: true }), 'Ty\n*****');
    assert.throws(() => cleanText('Zapisy:\nhttps://example.com', { notice: true, guild: true }), { code: 'link' });
    const line = 'Zasada, której trzymamy się wszyscy.\n';
    const long = line.repeat(200).slice(0, noticeMaxLength - 1).padEnd(noticeMaxLength, 'x');
    assert.equal(chatLength(long, true, true), noticeMaxLength);
    assert.equal(cleanText(long, { notice: true, links: true }), long);
    assert.throws(() => cleanText(`${long}y`, { notice: true, links: true }), { code: 'too_long' });
  });

  test('the counter counts as the server does: code points, spaces and new lines folded, invisible signs out, links as their labels', () => {
    assert.equal(chatLength('  Cześć\nwszystkim!  '), 'Cześć wszystkim!'.length);
    assert.equal(chatLength('😀😀 ok'), 5);
    assert.equal(chatLength('a​⁠b﻿'), 2);
    assert.equal(chatLength('a \t\n  b'), 3);
    assert.equal(chatLength(''), 0);
    assert.equal(chatLength('   \n '), 0);
    const linked = 'Nowości: [Changelog - 1](https://insightrpg.com/zmiany) i https://insightrpg.com';
    assert.equal(chatLength(linked, true), 'Nowości: Changelog - 1 i https://insightrpg.com'.length);
    assert.equal(chatLength(linked), linked.length);
    // Exactly at the most the server keeps a message, a sign more it
    // refuses it: with emoji, folded spaces and invisible signs, and the
    // admin's with links.
    const player = [
      'ż'.repeat(maxLength - 1) + '😀',
      // Half as many words as signs, each one but the last a letter, a
      // single space between them once the new lines fold.
      `  ${'a\n\n'.repeat(maxLength / 2 - 1)}bc`,
      '​'.repeat(40) + 'x'.repeat(maxLength),
    ];
    for (const raw of player) {
      assert.equal(chatLength(raw), maxLength, raw.slice(0, 20));
      assert.ok(fits(raw), raw.slice(0, 20));
      assert.ok(!fits(`${raw}y`), raw.slice(0, 20));
    }
    const address = `https://insightrpg.com/${'a'.repeat(400)}`;
    const admin = `${'b'.repeat(adminMaxLength - 5)} [link](${address})`;
    assert.equal(chatLength(admin, true), adminMaxLength);
    assert.ok(fits(admin, true));
    assert.ok(!fits(`b${admin}`, true));
    assert.equal(chatLength('b'.repeat(adminMaxLength), true), adminMaxLength);
    assert.ok(fits('b'.repeat(adminMaxLength), true) && !fits('b'.repeat(adminMaxLength + 1), true));
  });

  test('an emoji joined of a few stays one: the zero-width joiner stays between two emoji, elsewhere it goes (8.12.2026)', () => {
    // The author: „Niektóre emotikony w czacie powodują wysyłanie
    // jednocześnie emotikony symbolu męskiej płci”. A man shrugging, a
    // running woman of a skin tone, a family, the rainbow flag, two people
    // of skin tones holding hands, a heart on fire, a woman with red hair.
    const joined = [
      '\u{1F937}\u200d\u2642\ufe0f',
      '\u{1F3C3}\u{1F3FD}\u200d\u2640\ufe0f',
      '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}\u200d\u{1F466}',
      '\u{1F3F3}\ufe0f\u200d\u{1F308}',
      '\u{1F9D1}\u{1F3FD}\u200d\u{1F91D}\u200d\u{1F9D1}\u{1F3FB}',
      '\u2764\ufe0f\u200d\u{1F525}',
      '\u{1F469}\u200d\u{1F9B0}',
    ];
    for (const emoji of joined) {
      const message = `Hej ${emoji} i ${emoji}${emoji}!`;
      assert.equal(cleanText(message), message, emoji);
      assert.equal(chatLength(message), [...message].length, emoji);
    }
    // Between letters, at an emoji's side only, or alone, the joiner goes:
    // it hides no rude word from the filter.
    assert.equal(cleanText('Ty ku\u200drwa'), 'Ty *****');
    assert.equal(cleanText('a\u200d\u{1F600}\u200db \u200d'), 'a\u{1F600}b');
    assert.equal(chatLength('a\u200d\u{1F600}\u200db \u200d'), 3);
    // Still at most maxLength signs, the joiners counted.
    const many = '\u{1F937}\u200d\u2642\ufe0f'.repeat(maxLength / 4);
    assert.equal(chatLength(many), maxLength);
    assert.ok(fits(many) && !fits(`${many}y`));
  });

  test('the counter turns gold from 90% of the most and red at it', () => {
    assert.deepEqual([449, 450, 499, 500, 501].map((used) => lengthState(used, 500)), [null, 'near', 'near', 'full', 'full']);
    assert.deepEqual([4499, 4500, 5000].map((used) => lengthState(used, 5000)), [null, 'near', 'full']);
  });
});
