// The pinned message of a guild's chat (1.12.2026; a player: „Brakuje
// opcji aby Lider i Vice gildii miał możliwość podwieszać wiadomości
// bezpośrednio na czacie Gildii”, the author: „funkcja "Przypnij"”;
// src/server/chat.js, pinChat): the leader and the deputies pin one message
// of the guild's channel and unpin it, nobody else and nowhere else; the
// guild's chat brings it to every member; a message taken down takes it
// along, and so does its writer removed and the guild gone.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

describe('the pinned message of a guild\'s chat', () => {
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
  const say = async (login, text, channel = 'guild') => {
    await later();
    const sent = await as(login, 'POST', '/api/chat', { channel, text });
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    return sent.data.message;
  };
  const guildChat = async (login) => (await as(login, 'GET', '/api/chat?channel=guild')).data;
  const pins = async () => (await (await db()).prepare('SELECT COUNT(*) AS count FROM chat_pins').first()).count;

  // Leśni Bracia: Mistrz its leader, Zastępca a deputy, Druh and Trzeci
  // members; Obcy leads a guild of its own.
  beforeEach(async () => {
    for (const [login, name] of [
      ['mistrz', 'Mistrz'],
      ['zastepca', 'Zastępca'],
      ['druh', 'Druh'],
      ['trzeci', 'Trzeci'],
      ['obcy', 'Obcy'],
    ]) {
      await player(login, name);
    }
    await as('mistrz', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const guildId = (await as('mistrz', 'GET', '/api/guild')).data.guild.id;
    for (const [login, name] of [
      ['zastepca', 'Zastępca'],
      ['druh', 'Druh'],
      ['trzeci', 'Trzeci'],
    ]) {
      await as('mistrz', 'POST', '/api/guild/invite', { name });
      await as(login, 'POST', '/api/guild/accept', { guildId });
    }
    await as('mistrz', 'POST', '/api/guild/role', { characterId: await idOf('Zastępca'), role: 'deputy' });
    await as('obcy', 'POST', '/api/guild/found', { name: 'Inni', tag: 'IN' });
  });

  test('the leader and a deputy pin and unpin, a member and another guild cannot, and a pin replaces the one before', async () => {
    const gathering = await say('druh', 'Zbiórka o świcie przy Bestii, kto ma ataki, niech bije od 20:00!');
    // The guild's chat has no pin yet, and says who may pin.
    assert.deepEqual([(await guildChat('druh')).pin, (await guildChat('druh')).canPin], [null, false]);
    assert.equal((await guildChat('mistrz')).canPin, true);
    assert.equal((await guildChat('zastepca')).canPin, true);
    // The leader pins: the guild's chat brings it to every member.
    const pinned = await as('mistrz', 'POST', '/api/chat/pin', { messageId: gathering.id });
    assert.equal(pinned.status, 200, JSON.stringify(pinned.data));
    assert.deepEqual(
      [pinned.data.pin.messageId, pinned.data.pin.name, pinned.data.pin.text, pinned.data.pin.pinnedBy, pinned.data.pin.createdAt],
      [gathering.id, 'Druh', gathering.text, 'Mistrz', gathering.createdAt],
    );
    for (const login of ['druh', 'trzeci', 'zastepca']) assert.deepEqual((await guildChat(login)).pin, pinned.data.pin, login);
    // A member pins nothing and unpins nothing.
    const mine = await say('trzeci', 'Ja też chcę coś przypiąć.');
    const refused = await as('druh', 'POST', '/api/chat/pin', { messageId: mine.id });
    assert.deepEqual([refused.status, refused.data.error.code], [403, 'no_lead']);
    assert.equal((await as('trzeci', 'POST', '/api/chat/unpin', { channel: 'guild' })).data.error.code, 'no_lead');
    // Another guild's leader neither sees the message nor touches the pin:
    // its unpin is of its own guild's channel.
    assert.equal((await as('obcy', 'POST', '/api/chat/pin', { messageId: gathering.id })).data.error.code, 'no_message');
    assert.equal((await as('obcy', 'POST', '/api/chat/unpin', { channel: 'guild' })).status, 200);
    assert.equal((await as('obcy', 'GET', '/api/chat?channel=guild')).data.pin, null);
    assert.equal((await guildChat('druh')).pin.messageId, gathering.id);
    // The deputy pins another: it takes the place of the one before.
    const replaced = await as('zastepca', 'POST', '/api/chat/pin', { messageId: mine.id });
    assert.deepEqual([replaced.data.pin.messageId, replaced.data.pin.pinnedBy], [mine.id, 'Zastępca']);
    assert.equal((await guildChat('mistrz')).pin.messageId, mine.id);
    assert.equal(await pins(), 1);
    // And unpins it; unpinned again, nothing changes.
    assert.deepEqual((await as('zastepca', 'POST', '/api/chat/unpin', { channel: 'guild' })).data, { pin: null });
    assert.equal((await guildChat('druh')).pin, null);
    assert.equal((await as('mistrz', 'POST', '/api/chat/unpin', { channel: 'guild' })).status, 200);
    // The leader pins its own message too.
    const own = await say('mistrz', 'Wieczorem wojna, bądźcie o 20:00.');
    assert.equal((await as('mistrz', 'POST', '/api/chat/pin', { messageId: own.id })).data.pin.name, 'Mistrz');
    assert.equal((await guildChat('trzeci')).pin.messageId, own.id);
    // A deputy made a member again pins no more; unknown messages are none.
    await as('mistrz', 'POST', '/api/guild/role', { characterId: await idOf('Zastępca'), role: 'member' });
    assert.equal((await as('zastepca', 'POST', '/api/chat/pin', { messageId: gathering.id })).data.error.code, 'no_lead');
    assert.equal((await guildChat('zastepca')).canPin, false);
    for (const messageId of [999999, 'x', undefined]) assert.equal((await as('mistrz', 'POST', '/api/chat/pin', { messageId })).data.error.code, 'no_message');
  });

  test('only a message of the guild\'s own channel, not the System\'s, and not of a silenced leader', async () => {
    const global = await say('mistrz', 'Hej wszystkim!', 'global');
    const notice = await say('mistrz', 'Ogłoszenie na tablicy.', 'notice');
    const lead = await say('zastepca', 'Tylko dla dowództwa.', 'lead');
    await later();
    const direct = (await as('druh', 'POST', '/api/chat', { with: await idOf('Mistrz'), text: 'Prywatnie do lidera.' })).data.message;
    for (const message of [global, notice, lead, direct]) {
      const refused = await as('mistrz', 'POST', '/api/chat/pin', { messageId: message.id });
      assert.deepEqual([refused.status, refused.data.error.code], [400, 'pin_channel'], message.text);
    }
    assert.equal((await as('mistrz', 'POST', '/api/chat/unpin', { channel: 'global' })).data.error.code, 'pin_channel');
    assert.equal((await as('mistrz', 'POST', '/api/chat/unpin', {})).data.error.code, 'pin_channel');
    // Only the guild's own channel brings a pin.
    const read = (await as('mistrz', 'GET', '/api/chat?channel=global')).data;
    assert.deepEqual([read.pin, read.canPin], [undefined, undefined]);
    assert.equal((await as('mistrz', 'GET', '/api/chat?channel=lead')).data.pin, undefined);
    // The Kronika's line of a member who joined is the System's, read in the Kronika.
    const [system] = (await as('mistrz', 'GET', '/api/guild/chronicle')).data.lines;
    assert.equal((await as('mistrz', 'POST', '/api/chat/pin', { messageId: system.id })).data.error.code, 'system');
    // A silenced leader pins nothing, as it writes nothing; unpins still.
    const message = await say('druh', 'Do przypięcia.');
    await as('mistrz', 'POST', '/api/chat/pin', { messageId: message.id });
    await (await db()).prepare("UPDATE users SET chat_muted_until = ? WHERE login = 'mistrz'").bind(Date.now() + 3600000).run();
    assert.equal((await as('mistrz', 'POST', '/api/chat/pin', { messageId: message.id })).data.error.code, 'muted');
    assert.equal((await as('mistrz', 'POST', '/api/chat/unpin', { channel: 'guild' })).status, 200);
    assert.equal(await pins(), 0);
  });

  test('the pin outlives the message\'s trimming; a message taken down, its writer removed or hidden and the guild gone take it along', async () => {
    const pin = async (login, message) => assert.equal((await as(login, 'POST', '/api/chat/pin', { messageId: message.id })).status, 200);
    // Trimmed from the channel, the message stays pinned, with its writer's
    // name now.
    const old = await say('druh', 'Stara, ale ważna wiadomość.');
    await pin('mistrz', old);
    await (await db()).prepare('DELETE FROM chat_messages WHERE id = ?').bind(old.id).run();
    await (await db()).prepare("UPDATE characters SET name = 'Druhna', name_key = 'druhna' WHERE name = 'Druh'").run();
    assert.deepEqual([(await guildChat('trzeci')).pin.messageId, (await guildChat('trzeci')).pin.name], [old.id, 'Druhna']);
    // A reader who hides the writer does not see it.
    const own = await say('druh', 'Moja.');
    assert.equal((await as('trzeci', 'POST', '/api/chat/block', { messageId: own.id })).status, 200);
    assert.equal((await guildChat('trzeci')).pin, null);
    assert.equal((await guildChat('zastepca')).pin.messageId, old.id);
    // Taken down by the moderation: off the pin, and not back with "keep".
    const { cookie: admin } = await signUp('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    const bad = await say('trzeci', 'Coś do zdjęcia.');
    await pin('zastepca', bad);
    assert.equal((await call('POST', '/api/chat/moderate', { cookie: admin, body: { messageId: bad.id, action: 'hide' } })).status, 200);
    assert.equal((await guildChat('mistrz')).pin, null);
    await call('POST', '/api/chat/moderate', { cookie: admin, body: { messageId: bad.id, action: 'keep' } });
    assert.equal((await guildChat('mistrz')).pin, null);
    // Taken down by reports: off the pin too; the reports of fewer leave it.
    const reported = await say('trzeci', 'Coś do zgłoszenia.');
    await pin('mistrz', reported);
    for (const login of ['mistrz', 'zastepca']) await as(login, 'POST', '/api/chat/report', { messageId: reported.id });
    assert.equal((await guildChat('druh')).pin.messageId, reported.id);
    await as('druh', 'POST', '/api/chat/report', { messageId: reported.id });
    assert.equal((await guildChat('mistrz')).pin, null);
    assert.equal((await as('mistrz', 'POST', '/api/chat/pin', { messageId: reported.id })).data.error.code, 'no_message');
    // Its writer's character removed: the pin goes with its messages.
    const last = await say('trzeci', 'Ostatnie słowo.');
    await pin('mistrz', last);
    assert.equal((await as('trzeci', 'DELETE', '/api/character')).status, 200);
    assert.equal((await guildChat('mistrz')).pin, null);
    assert.equal(await pins(), 0);
    // The guild gone takes its pin along; one who pinned it and left too.
    await pin('zastepca', await say('mistrz', 'Do zobaczenia.'));
    for (const login of ['druh', 'zastepca']) await as(login, 'POST', '/api/guild/leave');
    assert.equal((await guildChat('mistrz')).pin.pinnedBy, 'Zastępca');
    await as('mistrz', 'POST', '/api/guild/leave');
    assert.equal(await pins(), 0);
  });
});
