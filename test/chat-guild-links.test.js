// Links in a guild's chat (#360; the author, 15.12.2026: „Pozwól liderom i
// zastępcom dodawać linki na czacie gildii”; src/server/chat.js, cleanText
// and sendChat): the guild's leader and deputies write links in its
// channels, as the admin does everywhere, and the page shows them as links;
// a member hears who adds links there, and the leader writes none in the
// Globalny.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

describe('links in a guild\'s chat', () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });
  const cookies = {};

  // A player at the guilds' founding level, the chat's rules accepted.
  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, gold = 5000 WHERE name = ?').bind(name).run();
    await call('POST', '/api/chat/rules', { cookie: cookies[login] });
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const idOf = async (name) => (await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
  // The chat's pause between one's messages, past.
  const later = async () => (await db()).prepare('UPDATE chat_messages SET created_at = created_at - 10000').run();
  const send = async (login, text, channel = 'guild') => {
    await later();
    return as(login, 'POST', '/api/chat', { channel, text });
  };
  const read = async (login, channel = 'guild') => (await as(login, 'GET', `/api/chat?channel=${channel}`)).data;

  // Leśni Bracia: Mistrz its leader, Zastępca a deputy, Druh a member.
  beforeEach(async () => {
    for (const [login, name] of [
      ['mistrz', 'Mistrz'],
      ['zastepca', 'Zastępca'],
      ['druh', 'Druh'],
    ]) {
      await player(login, name);
    }
    await as('mistrz', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const guildId = (await as('mistrz', 'GET', '/api/guild')).data.guild.id;
    for (const [login, name] of [
      ['zastepca', 'Zastępca'],
      ['druh', 'Druh'],
    ]) {
      await as('mistrz', 'POST', '/api/guild/invite', { name });
      await as(login, 'POST', '/api/guild/accept', { guildId });
    }
    await as('mistrz', 'POST', '/api/guild/role', { characterId: await idOf('Zastępca'), role: 'deputy' });
  });

  test('the leader and a deputy write links in the guild\'s channels, and every member sees them as links', async () => {
    const leader = await send('mistrz', 'Nasz serwer: [Discord gildii](https://discord.gg/lesni) i https://example.com/plan');
    assert.equal(leader.status, 201, JSON.stringify(leader.data));
    assert.equal(leader.data.message.text, 'Nasz serwer: [Discord gildii](https://discord.gg/lesni) i https://example.com/plan');
    assert.equal(leader.data.message.links, true);
    const deputy = await send('zastepca', 'Plan wojny: [mapa](https://example.com/mapa)');
    assert.equal(deputy.status, 201, JSON.stringify(deputy.data));
    // The member reads both with their links.
    const seen = (await read('druh')).messages.filter((message) => message.links);
    assert.deepEqual(
      seen.map((message) => message.name),
      ['Mistrz', 'Zastępca'],
    );
    // The leaders' channel and the board take links too.
    assert.equal((await send('zastepca', '[Zasady](https://example.com/zasady)', 'lead')).status, 201);
    assert.equal((await send('mistrz', 'Ogłoszenie: [zapisy](https://example.com/zapisy)', 'notice')).status, 201);
    // The board keeps the lines and takes far more than the chat (the
    // author, 22.12.2026); the guild's chat one line, as before.
    const rules = `Zasady:\n\n1. Gramy razem.\n2. ${'Pomagamy sobie. '.repeat(100)}`.trim();
    const posted = await send('mistrz', rules, 'notice');
    assert.equal(posted.status, 201, JSON.stringify(posted.data).slice(0, 200));
    assert.equal(posted.data.message.text, rules);
    assert.equal((await send('mistrz', rules, 'guild')).status, 400);
    // A message without an address shows no links.
    const plain = await send('mistrz', 'Bez linku.');
    assert.equal(plain.data.message.links, undefined);
  });

  test('an announcement is changed by the one who wrote it, while it leads the guild and nobody reported it (24.12.2026)', async () => {
    const posted = (await send('zastepca', 'Zbiurka o ósmej.', 'notice')).data.message;
    const newer = (await send('mistrz', 'Bestia czeka.', 'notice')).data.message;
    const change = (login, text, messageId = posted.id) => as(login, 'POST', '/api/chat/edit', { messageId, text });
    const board = async () => (await read('druh', 'notice')).messages;
    const before = await board();
    assert.equal(before[0].editedAt, undefined);
    const text = 'Zbiórka o ósmej:\n\n[mapa](https://example.com/mapa)';
    const changed = await change('zastepca', `${text}  `);
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    // In its place on the board, with its own time and links.
    const after = await board();
    assert.deepEqual(after.map((one) => one.id), [posted.id, newer.id]);
    assert.deepEqual([after[0].text, after[0].createdAt, after[0].links, after[0].editedAt], [text, before[0].createdAt, true, changed.data.editedAt]);
    assert.deepEqual(after[1], before[1]);
    // Only its writer, only while it leads, only an announcement, by a new one's rules.
    assert.equal((await change('mistrz', 'Moje')).data.error.code, 'not_own');
    assert.equal((await change('druh', 'Moje')).data.error.code, 'no_lead');
    assert.equal((await change('zastepca', ' \n ')).data.error.code, 'empty');
    assert.equal((await change('zastepca', 'a'.repeat(5001))).data.error.code, 'too_long');
    const said = (await send('zastepca', 'Hej')).data.message;
    assert.equal((await change('zastepca', 'Hej!', said.id)).data.error.code, 'no_message');
    assert.equal((await change('zastepca', 'Hej!', 999999)).data.error.code, 'no_message');
    // One reported stays as it was until the moderation decides.
    await as('druh', 'POST', '/api/chat/report', { messageId: posted.id });
    assert.equal((await change('zastepca', 'Nic takiego')).data.error.code, 'reported');
    assert.equal((await board())[0].text, text);
    await (await db()).prepare('UPDATE chat_reports SET closed_at = 1').run();
    assert.equal((await change('zastepca', 'Zbiórka o dziewiątej.')).status, 200);
    await as('mistrz', 'POST', '/api/guild/role', { characterId: await idOf('Zastępca'), role: 'member' });
    assert.equal((await change('zastepca', 'Już nie')).data.error.code, 'no_lead');
  });

  test('a member hears who adds links, and the leader writes none in the Globalny', async () => {
    const member = await send('druh', 'Patrzcie: https://example.com');
    assert.equal(member.status, 400);
    assert.equal(member.data.error.code, 'link');
    assert.equal(member.data.error.message, 'Linki na czacie gildii dodają tylko lider i zastępcy.');
    assert.equal((await send('druh', 'gra.pl/konto')).data.error.code, 'link');
    const global = await send('mistrz', 'Wbijajcie: [Discord](https://discord.gg/lesni)', 'global');
    assert.equal(global.status, 400);
    assert.equal(global.data.error.message, 'Linki w czacie są niedozwolone.');
    // A member no longer a deputy writes no more links.
    await as('mistrz', 'POST', '/api/guild/role', { characterId: await idOf('Zastępca'), role: 'member' });
    assert.equal((await send('zastepca', '[mapa](https://example.com/mapa)')).data.error.code, 'link');
  });

  test('the guild\'s chat tells its leader and deputies that they add links, nobody else and nowhere else', async () => {
    assert.equal((await read('mistrz')).canLink, true);
    assert.equal((await read('zastepca')).canLink, true);
    assert.equal((await read('zastepca', 'lead')).canLink, true);
    assert.equal((await read('druh')).canLink, undefined);
    assert.equal((await read('druh', 'notice')).canLink, undefined);
    assert.equal((await read('mistrz', 'global')).canLink, undefined);
  });

  test('a link counts as its label towards the length, and rude words in labels turn into stars', async () => {
    const address = `https://example.com/${'a'.repeat(300)}`;
    const long = await send('mistrz', `${'x'.repeat(490)} [link](${address})`);
    assert.equal(long.status, 201, JSON.stringify(long.data));
    const over = await send('mistrz', `${'x'.repeat(496)} [link](${address})`);
    assert.equal(over.status, 400);
    assert.equal(over.data.error.code, 'too_long');
    const rude = await send('mistrz', '[kurwa](https://example.com/kurwa)');
    assert.equal(rude.status, 201, JSON.stringify(rude.data));
    assert.equal(rude.data.message.text, '[*****](https://example.com/kurwa)');
    // Long addresses take the request past its usual 4 KB, as the admin's
    // long messages do; a member's long message is only too long.
    const far = await send('mistrz', Array.from({ length: 9 }, (_, i) => `[${i + 1}](https://example.com/${'b'.repeat(470)})`).join(' '));
    assert.equal(far.status, 201, JSON.stringify(far.data).slice(0, 300));
    const wordy = await send('druh', 'x'.repeat(4500));
    assert.equal(wordy.status, 400);
    assert.equal(wordy.data.error.code, 'too_long');
  });
});
