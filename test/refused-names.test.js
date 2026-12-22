// The names the game does not allow, already in it (src/server/refused-names.js,
// guild-name.js), and those the author orders changed in the Panel Autora
// (author-names.js; the author, 22.12.2026): everyone else sees a neutral
// name at once, the player (a guild's leader) chooses a new one before
// anything else, and after 14 days without the player the System does.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const { names } = content;
const said = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const neutral = (id) => said(names.placeholders.character, { id });

describe('names already in the game', () => {
  const { server, call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef', SETTLEMENT: 'on' });
  const cookies = {};
  const ids = {};
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const top = () => Math.ceil(Date.now() / HOUR) * HOUR;
  const run = (when) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(when) });
  const one = async (text, ...binds) => (await db()).prepare(text).bind(...binds).first();
  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds).run();
  const renames = async (login) => (await as(login, 'GET', '/api/character')).data.character.renames;

  async function player(login, name, { level = 30, appearance = 'female' } = {}) {
    ({ cookie: cookies[login] } = await signUp(login));
    assert.equal((await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance })).status, 201);
    ids[login] = (await one('SELECT id FROM characters WHERE name = ?', name)).id;
    await sql('UPDATE characters SET level = ?, gold = 5000 WHERE id = ?', level, ids[login]);
  }
  // A message of Ola's in the Wymiana that tags Ala by `written`.
  async function tagged(written) {
    await sql("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT 'trade', user_id, id, name, 30, 'warrior', ?, 0 FROM characters WHERE id = ?", `@${written}, masz drewno?`, ids.ola);
    await sql("INSERT INTO chat_mentions (message_id, character_id, written, created_at) SELECT id, ?, ?, 0 FROM chat_messages WHERE channel = 'trade'", ids.ala, written);
  }
  const tag = async () => ({ ...(await one("SELECT m.text, x.written FROM chat_messages m JOIN chat_mentions x ON x.message_id = m.id WHERE m.channel = 'trade'")) });
  // As a name taken before the filter knew it.
  const named = (login, name) => sql('UPDATE characters SET name = ?, name_key = ? WHERE id = ?', name, name.toLowerCase(), ids[login]);

  beforeEach(async () => {
    await player('ala', 'Alina');
    await player('ola', 'Olimpia');
  });

  test('a character: others see a neutral name everywhere at once; nothing else goes on until its player chooses a new one, for free', async () => {
    assert.equal((await as('ala', 'POST', '/api/chat/rules')).status, 200);
    assert.equal((await as('ala', 'POST', '/api/chat', { channel: 'global', text: 'Witam' })).status, 201);
    await named('ala', 'Obsrane Jaja');
    await sql("UPDATE chat_messages SET name = 'Obsrane Jaja'");
    await tagged('obsrane jaja');
    // The first run of a new version looks at every name, whatever the minute.
    await run(top() + 60000);
    const shown = neutral(ids.ala);
    assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ala)).name, shown);
    const chat = (await as('ola', 'GET', '/api/chat?channel=global')).data.messages.map((message) => message.name);
    const ranking = (await as('ola', 'GET', '/api/ranking')).data;
    const profile = await as('ola', 'GET', `/api/profile/${encodeURIComponent(shown)}`);
    assert.deepEqual(chat, [shown]);
    assert.deepEqual(await tag(), { text: `@${shown}, masz drewno?`, written: shown });
    assert.ok(JSON.stringify(ranking).includes(shown) && !JSON.stringify(ranking).includes('Obsrane'));
    assert.equal(profile.data.profile.name, shown);
    assert.equal((await as('ola', 'GET', `/api/profile/${encodeURIComponent('Obsrane Jaja')}`)).status, 404);

    // Its player sees which name it was, and may only change it.
    assert.deepEqual(await renames('ala'), [{ kind: 'character', name: 'Obsrane Jaja' }]);
    for (const [path, body] of [['/api/hunts', { areaId: 'windfalls-edge', minutes: 30 }], ['/api/chat', { channel: 'global', text: 'Hej' }], ['/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' }]]) {
      const refused = await as('ala', 'POST', path, body);
      assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [409, 'rename_first', 'Najpierw wybierz nową nazwę.'], path);
    }
    assert.equal((await as('ola', 'POST', '/api/chat/rules')).status, 200, 'others play on');
    // Another one like it is refused with the reason, and one taken too.
    const again = await as('ala', 'POST', '/api/character/name', { name: 'Zasraniec' });
    assert.deepEqual([again.status, again.data.error.message], [400, 'Nazwa nie może zawierać wulgaryzmów. Wybierz inną.']);
    assert.equal((await as('ala', 'POST', '/api/character/name', { name: 'Olimpia' })).data.error.code, 'name_taken');
    // The one-time free change of the Ustawienia stays unused.
    const chosen = await as('ala', 'POST', '/api/character/name', { name: 'Radomira' });
    assert.deepEqual([chosen.status, chosen.data.character.name, chosen.data.character.renames, chosen.data.character.canRename], [200, 'Radomira', [], true]);
    assert.deepEqual((await as('ola', 'GET', '/api/chat?channel=global')).data.messages.map((message) => message.name), ['Radomira']);
    assert.equal((await as('ala', 'POST', '/api/chat/rules')).status, 200);
    assert.deepEqual({ ...(await one('SELECT kind, name, source, outcome FROM refused_names')) }, { kind: 'character', name: 'Obsrane Jaja', source: 'filter', outcome: 'changed' });
  });

  test("an account's name goes from the chat, and its player chooses another before anything else", async () => {
    await sql("UPDATE users SET account_name = 'Trzecia Rzesza', account_name_key = 'trzecia rzesza', account_name_at = ? WHERE login = 'ala'", Date.now());
    await tagged('Trzecia Rzesza');
    await run(top());
    assert.deepEqual(await tag(), { text: '@Alina, masz drewno?', written: 'Alina' });
    assert.deepEqual(await renames('ala'), [{ kind: 'account', name: 'Trzecia Rzesza' }]);
    assert.equal((await as('ala', 'GET', '/api/me')).data.user.accountName, null);
    assert.equal((await as('ala', 'POST', '/api/chat/rules')).data.error.code, 'rename_first');
    const chosen = await as('ala', 'POST', '/api/account/name', { name: 'Wędrowiec' });
    assert.deepEqual([chosen.status, chosen.data.accountName, chosen.data.character.renames], [200, 'Wędrowiec', []]);
    assert.equal((await as('ala', 'POST', '/api/chat/rules')).status, 200);
  });

  // Ala's guild with Ola in it.
  async function guild(name = 'Leśni Bracia', tag = 'LB') {
    assert.equal((await as('ala', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' })).status, 200);
    const { id } = await one('SELECT id FROM guilds');
    await sql("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'deputy', 1)", ids.ola, id);
    await sql('UPDATE guilds SET name = ?, name_key = ?, tag = ? WHERE id = ?', name, name.toLowerCase(), tag, id);
    return id;
  }

  test("a guild's name and tag: its leader alone changes both, the members see a line, the others a neutral guild", async () => {
    const id = await guild('III Rzesza', 'SS');
    await player('ewa', 'Ewelina');
    await sql("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system, chronicle) SELECT 'guild:' || ?, user_id, id, name, 1, 'warrior', 'x', 0, 1, ? FROM characters WHERE id = ?", id, JSON.stringify({ key: 'warWon', params: { tag: 'SS', guild: 'III Rzesza', won: 1, lost: 0 } }), ids.ola);
    await sql("INSERT INTO guild_sieges (week, phase, attacker_id, attacker_name, attacker_tag, defender_id, defender_name, defender_tag, seed, starts_at, turns, sections, created_at) VALUES ('w', 0, 99, 'Inni', 'INN', ?, 'III Rzesza', 'SS', 's', 0, 1, '{}', 0)", id);
    await run(top());
    const placeholder = { name: said(names.placeholders.guild, { id }), tag: said(names.placeholders.tag, { id }) };
    assert.deepEqual({ ...(await one('SELECT name, tag FROM guilds')) }, placeholder);
    const listed = (await as('ewa', 'GET', '/api/ranking/guilds')).data;
    assert.ok(JSON.stringify(listed).includes(placeholder.name) && !JSON.stringify(listed).includes('Rzesza'));
    assert.deepEqual({ ...(await one('SELECT defender_name AS name, defender_tag AS tag, attacker_tag FROM guild_sieges')) }, { ...placeholder, attacker_tag: 'INN' });
    assert.deepEqual(JSON.parse((await one('SELECT chronicle FROM chat_messages')).chronicle).params, { tag: placeholder.tag, guild: placeholder.name, won: 1, lost: 0 });
    // A member plays on and sees why; only the leader is asked.
    assert.equal((await as('ola', 'GET', '/api/guild')).data.guild.renaming, 'Lider musi zmienić nazwę Gildii.');
    assert.deepEqual(await renames('ola'), []);
    assert.equal((await as('ola', 'POST', '/api/chat/rules')).status, 200);
    assert.equal((await as('ola', 'POST', '/api/guild/name', { name: 'Dębowa Tarcza', tag: 'DT' })).data.error.code, 'not_allowed');
    assert.deepEqual((await renames('ala')).map((name) => name.name).sort(), ['III Rzesza', 'SS']);
    assert.equal((await as('ala', 'POST', '/api/guild/leave')).data.error.code, 'rename_first');
    // The same rules as in founding one.
    assert.equal((await as('ala', 'POST', '/api/guild/name', { name: 'Trzecia Rzesza', tag: 'DT' })).data.error.message, 'Nazwa nie może nawiązywać do zbrodniczych ideologii, organizacji ani ich przywódców. Wybierz inną.');
    assert.equal((await as('ala', 'POST', '/api/guild/name', { name: 'Dębowa Tarcza', tag: '88' })).data.error.code, 'invalid_tag');
    await sql("INSERT INTO guilds (name, name_key, tag, created_at) VALUES ('Zajęta', 'zajęta', 'ZAJ', 0)");
    assert.equal((await as('ala', 'POST', '/api/guild/name', { name: 'ZAJĘTA', tag: 'DT' })).data.error.code, 'name_taken');
    assert.equal((await as('ala', 'POST', '/api/guild/name', { name: 'Dębowa Tarcza', tag: 'zaj' })).data.error.code, 'tag_taken');
    const chosen = await as('ala', 'POST', '/api/guild/name', { name: 'Dębowa Tarcza', tag: 'dt' });
    assert.deepEqual([chosen.status, chosen.data.guild, chosen.data.character.renames], [200, { name: 'Dębowa Tarcza', tag: 'DT' }, []]);
    assert.equal((await as('ola', 'GET', '/api/guild')).data.guild.renaming, null);
    assert.deepEqual({ ...(await one('SELECT defender_name AS name, defender_tag AS tag FROM guild_sieges')) }, { name: 'Dębowa Tarcza', tag: 'DT' });
    assert.equal((await as('ala', 'POST', '/api/guild/name', { name: 'Jeszcze Inna', tag: 'JI' })).data.error.code, 'not_allowed', 'only while the name waits');
  });

  test('a tag alone: the fine name stays, whatever is sent', async () => {
    await guild('Leśni Bracia', 'SS');
    await run(top());
    assert.equal((await as('ola', 'GET', '/api/guild')).data.guild.renaming, 'Lider musi zmienić skrót Gildii.');
    const chosen = await as('ala', 'POST', '/api/guild/name', { name: 'Coś Innego', tag: 'LB' });
    assert.deepEqual(chosen.data.guild, { name: 'Leśni Bracia', tag: 'LB' });
  });

  test('founding a guild refuses such a name and tag', async () => {
    assert.equal((await as('ala', 'POST', '/api/guild/found', { name: 'III Rzesza', tag: 'LB' })).data.error.code, 'invalid_name');
    const tag = await as('ala', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'SS' });
    assert.deepEqual([tag.data.error.code, tag.data.error.message], ['invalid_tag', 'Skrót nie może nawiązywać do zbrodniczych ideologii, organizacji ani ich przywódców. Wybierz inny.']);
  });

  test('the System names only those whose player was away for 14 days, and tells them', async () => {
    const id = await guild('III Rzesza', 'SS');
    await named('ala', 'Obsrane Jaja');
    await named('ola', 'Zasraniec');
    await sql("UPDATE users SET account_name = 'Gówniarz', account_name_key = 'gówniarz' WHERE login = 'ala'");
    const start = top();
    await run(start);
    await run(start + 13 * DAY);
    assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ala)).name, neutral(ids.ala), 'not yet');
    // Ola was in the game meanwhile, below or above the chat's level.
    await sql("UPDATE users SET seen_at = ? WHERE login = 'ola'", start + 10 * DAY);
    await run(start + 14 * DAY + 60000);
    assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ala)).name, neutral(ids.ala), 'only at the top of an hour');
    await run(start + 14 * DAY + HOUR);
    const row = await one('SELECT name, name_notice FROM characters WHERE id = ?', ids.ala);
    assert.ok(content.chat.names.generated.female.includes(row.name), row.name);
    assert.equal(row.name_notice, content.chat.names.renamed.replace('{name}', row.name));
    assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ola)).name, neutral(ids.ola));
    const made = await one('SELECT name, tag FROM guilds WHERE id = ?', id);
    assert.ok(names.guilds.some((own) => own.name === made.name && own.tag === made.tag), JSON.stringify(made));
    // Nothing of Ala's waits any more; her account is without a name.
    const view = (await as('ala', 'GET', '/api/character')).data.character;
    assert.deepEqual([view.name, view.renames, view.nameNotice, view.canRename], [row.name, [], row.name_notice, true]);
    assert.equal((await as('ala', 'GET', '/api/me')).data.user.accountName, null);
    assert.equal((await as('ala', 'POST', '/api/character/name/seen')).data.character.nameNotice, null);
    await run(start + 15 * DAY);
    assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ala)).name, row.name);
  });

  test("a removed character's and account's names leave nothing for whoever gets the id next", async () => {
    await named('ala', 'Obsrane Jaja');
    await run(top());
    assert.equal((await as('ala', 'DELETE', '/api/character')).status, 200);
    assert.equal((await as('ala', 'POST', '/api/character', { name: 'Radomira', classId: 'mage', appearance: 'female' })).status, 201);
    assert.deepEqual(await renames('ala'), []);
    assert.equal((await one('SELECT COUNT(*) AS n FROM refused_names WHERE ended_at IS NULL')).n, 0);
  });

  describe('„Każ zmienić nazwę” in the Panel Autora', () => {
    beforeEach(async () => {
      await player('szef', 'Szefowa');
      await sql("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    });
    const waiting = async () => (await as('szef', 'GET', '/api/author/names')).data.waiting;

    test('only the author orders, lists, searches guilds and withdraws', async () => {
      for (const [method, path, body] of [['GET', '/api/author/names'], ['GET', '/api/author/guilds?q=le'], ['POST', '/api/author/names', { kinds: ['character'], id: ids.ola }], ['POST', '/api/author/names/withdraw', { id: 1 }]]) {
        assert.equal((await as('ala', method, path, body)).status, 404, path);
        assert.equal((await call(method, path, { body })).status, 401, path);
      }
      assert.deepEqual(await waiting(), []);
      // The author's login without Google opens nothing either.
      await sql("UPDATE users SET google_sub = NULL WHERE login = 'szef'");
      assert.equal((await as('szef', 'POST', '/api/author/names', { kinds: ['character'], id: ids.ola })).status, 404);
    });

    test('a character ordered to change its name: as with the filter, and the ordered name cannot be taken again', async () => {
      const found = (await as('szef', 'GET', '/api/author/search?q=olimpia')).data.accounts[0].characters[0];
      const ordered = await as('szef', 'POST', '/api/author/names', { kinds: ['character'], id: found.id });
      assert.equal(ordered.status, 200, JSON.stringify(ordered.data));
      assert.deepEqual(ordered.data.waiting.map(({ kind, name, now, source, reason, login }) => ({ kind, name, now, source, reason, login })), [{ kind: 'character', name: 'Olimpia', now: neutral(ids.ola), source: 'author', reason: null, login: 'ola' }]);
      assert.equal((await as('szef', 'POST', '/api/author/names', { kinds: ['character'], id: found.id })).data.error.code, 'not_ordered', 'it waits already');
      // Found by the name it had, too.
      assert.equal((await as('szef', 'GET', '/api/author/search?q=limpi')).data.accounts[0].characters[0].refused, 'Olimpia');
      assert.deepEqual(await renames('ola'), [{ kind: 'character', name: 'Olimpia' }]);
      assert.equal((await as('ola', 'POST', '/api/chat/rules')).data.error.code, 'rename_first');
      for (const name of ['Olimpia', 'OLIMPIA']) {
        const again = await as('ola', 'POST', '/api/character/name', { name });
        assert.deepEqual([again.status, again.data.error.message], [400, 'Tej nazwy nie możesz już użyć. Wybierz inną.'], name);
      }
      assert.equal((await as('ola', 'POST', '/api/character/name', { name: 'Oliwka' })).status, 200);
      assert.deepEqual(await waiting(), []);
      // Not later either, for the character, its account or a new one.
      assert.equal((await as('ola', 'POST', '/api/character/name', { name: 'Olimpia' })).data.error.code, 'invalid_name');
      assert.equal((await as('ola', 'POST', '/api/account/name', { name: 'Olimpia' })).data.error.code, 'invalid_name');
      // Someone else may.
      assert.equal((await as('ala', 'POST', '/api/character/name', { name: 'Olimpia' })).status, 200);
      const record = await one('SELECT source, ordered_by, outcome FROM refused_names');
      assert.deepEqual({ ...record }, { source: 'author', ordered_by: (await one("SELECT id FROM users WHERE login = 'szef'")).id, outcome: 'changed' });
    });

    test('an order withdrawn gives the name back, until it was changed or taken', async () => {
      await as('szef', 'POST', '/api/author/names', { kinds: ['character'], id: ids.ola });
      const [order] = await waiting();
      const back = await as('szef', 'POST', '/api/author/names/withdraw', { id: order.id });
      assert.deepEqual([back.status, back.data.waiting], [200, []]);
      assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ola)).name, 'Olimpia');
      assert.deepEqual(await renames('ola'), []);
      // Taken by another meanwhile: it waits on.
      await as('szef', 'POST', '/api/author/names', { kinds: ['character'], id: ids.ola });
      assert.equal((await as('ala', 'POST', '/api/character/name', { name: 'Olimpia' })).status, 200);
      const [second] = await waiting();
      assert.equal((await as('szef', 'POST', '/api/author/names/withdraw', { id: second.id })).data.error.code, 'name_taken');
      assert.equal((await as('ola', 'POST', '/api/character/name', { name: 'Oliwka' })).status, 200);
      assert.equal((await as('szef', 'POST', '/api/author/names/withdraw', { id: second.id })).data.error.code, 'gone');
      assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ola)).name, 'Oliwka');
    });

    test('a name the filter caught and the author let be stays for good', async () => {
      await named('ola', 'Zasraniec');
      const start = top();
      await run(start);
      const [caught] = await waiting();
      assert.deepEqual([caught.source, caught.reason, caught.name], ['filter', 'vulgar', 'Zasraniec']);
      assert.equal((await as('szef', 'POST', '/api/author/names/withdraw', { id: caught.id })).status, 200);
      await run(start + HOUR);
      assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ola)).name, 'Zasraniec');
      assert.deepEqual(await waiting(), []);
    });

    test('a new name at once, without waiting for the player: the written one, or one the System draws', async () => {
      const give = (id, name) => as('szef', 'POST', '/api/author/names/give', { id, name });
      await as('szef', 'POST', '/api/author/names', { kinds: ['character'], id: ids.ola });
      const [order] = await waiting();
      assert.equal((await as('ala', 'POST', '/api/author/names/give', { id: order.id })).status, 404, 'only the author');
      for (const [name, code] of [['Olimpia', 'same_name'], ['Obsrane Jaja', 'invalid_name'], ['Alina', 'name_taken'], ['x', 'invalid_name']]) {
        assert.equal((await give(order.id, name)).data.error.code, code, name);
      }
      const written = await give(order.id, 'Oliwka');
      assert.deepEqual([written.status, written.data.name, written.data.waiting], [200, 'Oliwka', []]);
      assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ola)).name, 'Oliwka');
      assert.equal((await one('SELECT outcome FROM refused_names')).outcome, 'given');
      // Its player plays on at once, and reads of it.
      assert.deepEqual(await renames('ola'), []);
      assert.match((await as('ola', 'GET', '/api/character')).data.character.nameNotice, /Oliwka/);
      assert.equal((await give(order.id, 'Oliwia')).data.error.code, 'gone');

      // One drawn for a character; an account stays without a name.
      await as('szef', 'POST', '/api/author/names', { kinds: ['character'], id: ids.ala });
      const drawn = await give((await waiting())[0].id, ' ');
      assert.ok(content.chat.names.generated.female.includes(drawn.data.name), drawn.data.name);
      assert.equal((await one('SELECT name FROM characters WHERE id = ?', ids.ala)).name, drawn.data.name);
      assert.equal((await as('ola', 'POST', '/api/account/name', { name: 'Wędrowiec' })).status, 200);
      const account = (await one('SELECT user_id AS id FROM characters WHERE id = ?', ids.ola)).id;
      const [asked] = (await as('szef', 'POST', '/api/author/names', { kinds: ['account'], id: account })).data.waiting;
      const none = await give(asked.id, '');
      assert.deepEqual([none.status, none.data.name, none.data.waiting], [200, null, []]);
      const [again] = (await as('ola', 'POST', '/api/account/name', { name: 'Wędrowniczka' })).status === 200 ? (await as('szef', 'POST', '/api/author/names', { kinds: ['account'], id: account })).data.waiting : [];
      assert.equal((await give(again.id, 'Podróżniczka')).data.name, 'Podróżniczka');
      assert.equal((await one('SELECT account_name AS name FROM users WHERE id = ?', account)).name, 'Podróżniczka');

      // A guild's name written, its tag drawn.
      const id = await guild();
      await as('szef', 'POST', '/api/author/names', { kinds: ['guild', 'tag'], id });
      for (const order of await waiting()) {
        const answer = await give(order.id, order.kind === 'guild' ? 'Leśna Straż' : '');
        assert.equal(answer.status, 200, JSON.stringify(answer.data));
      }
      const now = await one('SELECT name, tag FROM guilds');
      assert.equal(now.name, 'Leśna Straż');
      assert.ok(names.guilds.some((one) => one.tag === now.tag), now.tag);
    });

    test("a guild's name, tag or both, and an account's name", async () => {
      const id = await guild();
      const [found] = (await as('szef', 'GET', '/api/author/guilds?q=le%C5%9Bni')).data.guilds;
      assert.deepEqual(found, { id, name: 'Leśni Bracia', tag: 'LB', members: 2, leader: 'Alina', waiting: [] });
      assert.equal((await as('szef', 'GET', '/api/author/guilds?q=lb')).data.guilds.length, 1);
      assert.equal((await as('szef', 'POST', '/api/author/names', { kinds: ['guild', 'character'], id })).status, 400);
      assert.equal((await as('szef', 'POST', '/api/author/names', { kinds: ['tag'], id })).data.waiting.length, 1);
      assert.deepEqual(await renames('ala'), [{ kind: 'tag', name: 'LB' }]);
      assert.equal((await as('ala', 'POST', '/api/guild/name', { tag: 'LB' })).data.error.message, 'Tego skrótu nie możesz już użyć. Wybierz inny.');
      assert.deepEqual((await as('ala', 'POST', '/api/guild/name', { tag: 'LEBR' })).data.guild, { name: 'Leśni Bracia', tag: 'LEBR' });
      await as('szef', 'POST', '/api/author/names', { kinds: ['guild', 'tag'], id });
      assert.deepEqual((await as('szef', 'GET', `/api/author/guilds?q=${encodeURIComponent(said(names.placeholders.guild, { id }))}`)).data.guilds[0].waiting.sort(), ['guild', 'tag']);
      for (const order of await waiting()) assert.equal((await as('szef', 'POST', '/api/author/names/withdraw', { id: order.id })).status, 200);
      assert.deepEqual({ ...(await one('SELECT name, tag FROM guilds')) }, { name: 'Leśni Bracia', tag: 'LEBR' });

      assert.equal((await as('ola', 'POST', '/api/account/name', { name: 'Wędrowiec' })).status, 200);
      const account = (await as('szef', 'GET', '/api/author/search?q=ola')).data.accounts.find((row) => row.login === 'ola');
      const [order] = (await as('szef', 'POST', '/api/author/names', { kinds: ['account'], id: account.id })).data.waiting;
      assert.deepEqual([order.kind, order.name, order.now], ['account', 'Wędrowiec', null]);
      assert.equal((await as('ola', 'GET', '/api/me')).data.user.accountName, null);
      assert.equal((await as('szef', 'POST', '/api/author/names/withdraw', { id: order.id })).status, 200);
      assert.equal((await as('ola', 'GET', '/api/me')).data.user.accountName, 'Wędrowiec');
    });
  });
});
