// What a guild and a character say of themselves (two players' ideas of
// 26.12.2026; src/server/descriptions.js): who writes them and how long, where
// they show and to whom, and that they are a message of the chat like any other:
// its words, links, rules, silences, hidden players, reports, the moderators'
// list and the translation, and what goes with a character, an account and a
// guild.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { rules, words } = content.chat;
const DAY = 24 * 3600000;

describe('Opis gildii i opis postaci', () => {
  const { server, call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef', GUILD_BOARD: 'on', ENGLISH: 'on', FAKE_TRANSLATOR: 'on' });
  const cookies = {};
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const idOf = async (name) => (await all('SELECT id FROM characters WHERE name = ?', name))[0].id;
  const as = (name, method, path, body) => call(method, path, { cookie: cookies[name], body });
  const good = async (...asked) => {
    const { status, data } = await as(...asked);
    assert.ok(status < 300, `${asked[2]}: ${JSON.stringify(data).slice(0, 300)}`);
    return data;
  };
  const codeOf = async (answer) => (await answer).data.error?.code ?? null;
  const player = async (name, { level = 120, accepted = true } = {}) => {
    const login = name.toLowerCase();
    ({ cookie: cookies[name] } = await signUp(login));
    await as(name, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await run('UPDATE characters SET level = ?, gold = 100000, seen_at = ? WHERE name = ?', level, Date.now(), name);
    if (accepted) await run('UPDATE users SET chat_rules_at = 1 WHERE login = ?', login);
  };
  let guildId;
  // Ada leads the guild, Bona is its deputy, Celina a member; Dana is in none.
  beforeEach(async () => {
    for (const name of ['Ada', 'Bona', 'Celina', 'Dana']) await player(name);
    await good('Ada', 'POST', '/api/guild/found', { name: 'Gontyna', tag: 'GT' });
    [{ id: guildId }] = await all('SELECT id FROM guilds');
    for (const [name, role] of [['Bona', 'deputy'], ['Celina', 'member']]) await run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, 2)', await idOf(name), guildId, role);
  });

  const ofGuild = (name, text) => as(name, 'POST', '/api/guild/description', { text });
  const ofCharacter = (name, text) => as(name, 'POST', '/api/character/description', { text });
  // On the guild's main view, on its card and on a character's.
  const board = async (name) => (await good(name, 'GET', '/api/guild/fame-chest')).guild.description;
  const card = async (name) => (await good(name, 'GET', `/api/guild/card?id=${guildId}`)).guild.description;
  const profile = async (name, whose) => (await good(name, 'GET', `/api/profile/${whose}`)).profile;
  const kept = () => all("SELECT id, channel, text, hidden_at IS NOT NULL AS hidden, deleted_at IS NOT NULL AS deleted FROM chat_messages WHERE channel LIKE '%about:%' ORDER BY id");

  test("the guild's leader and deputies write its description, change it and take it away; its members see it at home, everyone on its card", async () => {
    assert.deepEqual([await board('Celina'), await card('Dana')], [null, null]);
    const text = 'Gramy razem.\n\n1. Jeden atak dziennie.\n2. Pisz, gdy znikasz.';
    const { description, text: said } = await good('Ada', 'POST', '/api/guild/description', { text: `  ${text}\n ` });
    assert.deepEqual([description, said], [{ id: description.id, text, own: true, language: 'pl' }, 'Opis gildii zapisany.']);
    assert.deepEqual(await board('Celina'), { id: description.id, text, language: 'pl' });
    assert.deepEqual([(await card('Dana')).text, (await card('Celina')).text], [text, text]);

    // Bona's words are Bona's message from now on, the only one kept.
    assert.equal((await ofGuild('Bona', 'Nowe zasady.')).status, 200);
    assert.deepEqual([(await board('Bona')).own, (await board('Ada')).own, (await kept()).map((row) => row.text)], [true, undefined, ['Nowe zasady.']]);
    assert.deepEqual([await codeOf(ofGuild('Celina', 'Moje.')), await codeOf(ofGuild('Dana', 'Moje.')), (await call('POST', '/api/guild/description', { body: { text: 'Moje.' } })).status], ['not_allowed', 'no_guild', 401]);
    // No longer a deputy, no longer the description.
    await good('Ada', 'POST', '/api/guild/role', { characterId: await idOf('Bona'), role: 'member' });
    assert.equal(await codeOf(ofGuild('Bona', 'Jeszcze jedne.')), 'not_allowed');

    for (const empty of ['', '  \n ', null, '\u200b']) {
      await ofGuild('Ada', 'Na chwilę.');
      assert.deepEqual((await ofGuild('Ada', empty)).data, { description: null, text: 'Opis gildii usunięty.' });
      assert.deepEqual([await board('Celina'), await kept()], [null, []]);
    }
  });

  test('a character says of itself up to two hundred signs in one paragraph, and only the one in play writes it', async () => {
    assert.deepEqual([(await profile('Dana', 'Dana')).canDescribe, (await profile('Ada', 'Dana')).canDescribe, (await profile('Dana', 'Dana')).description], [true, false, null]);
    const { description } = await good('Dana', 'POST', '/api/character/description', { text: 'Kuję,\n\n  poluję   i gram w karty.' });
    assert.equal(description.text, 'Kuję, poluję i gram w karty.');
    assert.deepEqual([(await profile('Ada', 'Dana')).description, (await profile('Dana', 'Dana')).description.own], [{ id: description.id, text: 'Kuję, poluję i gram w karty.', language: 'pl' }, true]);
    // Another's card has none of it, and an empty one is taken away.
    assert.equal((await profile('Dana', 'Ada')).description, null);
    assert.equal((await ofCharacter('Dana', '')).data.description, null);
    assert.equal((await profile('Ada', 'Dana')).description, null);
    // From the level of the chat on.
    await player('Mila', { level: 1 });
    assert.deepEqual([(await profile('Mila', 'Mila')).canDescribe, await codeOf(ofCharacter('Mila', 'Dzień dobry.'))], [false, 'locked']);
  });

  test("the chat's words, links, lengths, rules and silences hold for both", async () => {
    const most = rules.descriptions;
    assert.equal((await ofGuild('Ada', 'x'.repeat(most.guild))).status, 200);
    const long = await ofGuild('Ada', `${'x'.repeat(most.guild)}y`);
    assert.deepEqual([long.data.error.code, long.data.error.message], ['too_long', `Opis może mieć najwyżej ${most.guild} znaków.`]);
    for (const signs of [most.character + 1, rules.maxLength + 1]) assert.equal((await ofCharacter('Dana', 'x'.repeat(signs))).data.error.message, `Opis może mieć najwyżej ${most.character} znaków.`);
    assert.equal((await ofCharacter('Dana', 'ą'.repeat(most.character))).status, 200);
    assert.match((await ofCharacter('Dana', `Ale ${words[0]}a.`)).data.description.text, /^Ale \*+\.$/);
    assert.match((await ofGuild('Ada', `Ale ${words[0]}a.`)).data.description.text, /^Ale \*+\.$/);

    // The guild's leader and deputies link as on its board; its members open
    // the links, and to anyone else they are words.
    assert.equal((await ofCharacter('Dana', 'Zajrzyj na www.przyklad.pl')).data.error.message, 'W opisie postaci nie może być linków.');
    const address = `https://przyklad.pl/${'a'.repeat(300)}`;
    const linked = `Zasady: [cała lista](${address}) ${'x'.repeat(most.guild - 20)}`;
    assert.equal((await ofGuild('Bona', linked)).status, 200);
    assert.deepEqual([(await board('Celina')).text, (await board('Celina')).links, (await card('Celina')).links], [linked, true, true]);
    assert.deepEqual([(await card('Dana')).text, (await card('Dana')).links], [`Zasady: cała lista ${'x'.repeat(most.guild - 20)}`, undefined]);
    // Nothing but an address: nothing to show outside the guild.
    await ofGuild('Ada', address);
    assert.deepEqual([(await board('Celina')).text, await card('Dana')], [address, null]);

    await player('Ewa', { accepted: false });
    assert.equal(await codeOf(ofCharacter('Ewa', 'Dzień dobry.')), 'rules');
    await ofCharacter('Dana', 'Zanim zamilkłam.');
    await run("UPDATE users SET chat_muted_until = ? WHERE login IN ('dana', 'ada')", Date.now() + DAY);
    assert.deepEqual([await codeOf(ofCharacter('Dana', 'Halo?')), await codeOf(ofGuild('Ada', 'Halo?'))], ['muted', 'muted']);
    // One silenced takes the words down all the same.
    assert.deepEqual([(await ofCharacter('Dana', '')).status, (await ofGuild('Ada', '')).status, await kept()], [200, 200, []]);
  });

  test('reports come to the moderators as whose it is; three take it down until the decision, and a new one in its place hides nothing from them', async () => {
    const { description } = await good('Ada', 'POST', '/api/guild/description', { text: 'Brzydkie zasady.' });
    const { description: hers } = await good('Dana', 'POST', '/api/character/description', { text: 'Brzydki opis.' });
    await player('Szef');
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    const list = async () => (await good('Szef', 'GET', '/api/chat/reports')).reports.map(({ name, text, describes, guildName, hidden, deleted }) => [name, text, describes, guildName, hidden, deleted]);
    const report = (name, messageId) => as(name, 'POST', '/api/chat/report', { messageId });
    const decide = (messageId, action) => good('Szef', 'POST', '/api/chat/moderate', { messageId, action });

    assert.equal(await codeOf(report('Ada', description.id)), 'own');
    for (const name of ['Dana', 'Celina']) assert.equal((await report(name, description.id)).status, 200);
    assert.equal((await report('Celina', hers.id)).status, 200);
    assert.deepEqual(await list(), [['Ada', 'Brzydkie zasady.', 'guild', 'Gontyna', false, false], ['Dana', 'Brzydki opis.', 'character', undefined, false, false]]);
    assert.equal((await board('Celina')).text, 'Brzydkie zasady.');
    assert.equal(rules.hideAfterReports, 3);
    await report('Bona', description.id);
    assert.deepEqual([await board('Ada'), await card('Dana')], [null, null]);
    await decide(description.id, 'keep');
    assert.equal((await board('Celina')).text, 'Brzydkie zasady.');

    // Changed while a report waits: the moderators still read what was reported,
    // and to keep it does not bring it back over the new one.
    await good('Dana', 'POST', '/api/character/description', { text: 'Grzeczny opis.' });
    assert.deepEqual(await list(), [['Dana', 'Brzydki opis.', 'character', undefined, true, true]]);
    await decide(hers.id, 'keep');
    assert.deepEqual([(await profile('Ada', 'Dana')).description.text, await list()], ['Grzeczny opis.', []]);
    // Taken down by the moderation it is gone, and the next change sweeps the
    // ones decided on.
    await decide((await profile('Ada', 'Dana')).description.id, 'hide');
    assert.equal((await profile('Dana', 'Dana')).description, null);
    await good('Dana', 'POST', '/api/character/description', { text: 'Trzeci opis.' });
    assert.deepEqual((await kept()).filter((row) => row.channel.startsWith('about:')).map((row) => row.text), ['Trzeci opis.']);
  });

  test('of a hidden player nothing is read, but a guild’s leader and deputies see their own guild’s words whoever wrote them', async () => {
    await ofGuild('Ada', 'Zasady Ady.');
    const { description } = await good('Ada', 'POST', '/api/character/description', { text: 'Opis Ady.' });
    for (const name of ['Dana', 'Celina', 'Bona']) assert.equal((await as(name, 'POST', '/api/chat/block', { messageId: description.id })).status, 200, name);
    assert.deepEqual([(await profile('Dana', 'Ada')).description, await card('Dana'), await board('Celina')], [null, null, null]);
    assert.equal((await board('Bona')).text, 'Zasady Ady.');
    const [{ id }] = (await good('Dana', 'GET', '/api/chat?channel=global')).blocked;
    await good('Dana', 'POST', '/api/chat/unblock', { id });
    assert.deepEqual([(await profile('Dana', 'Ada')).description.text, (await card('Dana')).text], ['Opis Ady.', 'Zasady Ady.']);
  });

  test('anyone who reads one has it translated, and no tab of the chat shows it', async () => {
    const { description } = await good('Ada', 'POST', '/api/guild/description', { text: 'We play together in the evening and we help one another.' });
    const { description: hers } = await good('Dana', 'POST', '/api/character/description', { text: 'Gram wieczorami.' });
    assert.equal((await card('Dana')).language, 'en');
    assert.equal((await good('Dana', 'POST', '/api/chat/translate', { id: description.id })).text, `[en→pl] ${description.text}`);
    const english = await server.fetch('/api/chat/translate', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookies.Ada, 'X-Lang': 'en' }, body: JSON.stringify({ id: hers.id }) });
    assert.equal((await english.json()).text, '[pl→en] Gram wieczorami.');
    for (const channel of [`guild-about:${guildId}`, `about:${await idOf('Dana')}`, 'about']) {
      assert.equal((await as('Ada', 'GET', `/api/chat?channel=${channel}`)).status, 404, channel);
      assert.equal((await as('Ada', 'POST', '/api/chat', { channel, text: 'Bokiem.' })).status, 404, channel);
    }
    for (const channel of ['global', 'guild', 'notice']) assert.deepEqual((await good('Celina', 'GET', `/api/chat?channel=${channel}`)).messages.filter((message) => !message.system), [], channel);
  });

  test('a description goes with its character, its writer’s account and its guild', async () => {
    await ofGuild('Bona', 'Zasady Bony.');
    await ofCharacter('Bona', 'Opis Bony.');
    await ofCharacter('Dana', 'Opis Dany.');
    assert.equal((await as('Dana', 'DELETE', '/api/me', { login: 'dana' })).status, 200);
    assert.deepEqual((await kept()).map((row) => row.text), ['Zasady Bony.', 'Opis Bony.']);
    // Out of the guild its words there stay, as an announcement does; the character gone, they go.
    await good('Bona', 'POST', '/api/guild/leave', {});
    assert.equal((await board('Celina')).text, 'Zasady Bony.');
    assert.equal((await as('Bona', 'DELETE', '/api/character')).status, 200);
    assert.deepEqual([await board('Celina'), await kept()], [null, []]);

    await ofGuild('Ada', 'Zasady Ady.');
    await ofCharacter('Ada', 'Opis Ady.');
    await good('Celina', 'POST', '/api/guild/leave', {});
    await good('Ada', 'POST', '/api/guild/leave', {});
    assert.deepEqual((await kept()).map((row) => row.text), ['Opis Ady.']);
  });
});
