// What is one for both servers of the game and what is told apart (DECISIONS.md,
// „Jedno „Co nowego?” na oba serwery”, „Imiona z serwera 0 na serwerze 1” and
// „Liczby obu serwerów w Panelu autora”): "Co nowego?" with its votes and
// comments, the FAQ, the names of server 0 kept for their owners on server 1,
// and the author's numbers. Two Workers and
// two databases, as a release of the test version leaves them. All names are
// made up.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import news from '../data/news.json' with { type: 'json' };
import servers from '../data/servers.json' with { type: 'json' };
import enServers from '../data/en/servers.json' with { type: 'json' };
import { readFeatures } from '../src/server/features.js';
import { refuseHeld } from '../src/server/held-names.js';
import { useTwoServers } from './helpers/two-servers.js';

const DAY = 24 * 3600000;
const HERO = { classId: 'mage', appearance: 'female' };
const BIG = { name: 'Nowa mapa', art: news.arts[0], question: 'Jak Ci się podoba nowa mapa?' };

describe('what both servers have together', () => {
  const { other, ask, signUp, bases, turn } = useTwoServers({ ENGLISH: 'on', FAKE_TRANSLATOR: 'on', NEWS_COMMENTS: 'on', TUTORIAL_TESTS: '', AUTHOR_LOGINS: 'szef' });
  const at = (server) => (server === '0' ? '/api' : `/api/s${server}`);
  const get = async (path, cookie, headers = {}) => (await ask('GET', path, { cookie, headers })).data;
  const codeOf = async (answer) => (await answer).data.error?.code ?? null;
  const run = async (server, sql, ...binds) => (await bases())[server].prepare(sql).bind(...binds).run();
  const one = async (server, sql, ...binds) => (await bases())[server].prepare(sql).bind(...binds).first();
  const cron = async () => (await other()).scheduled({ cron: '* * * * *', scheduledTime: new Date() });
  // A character on a server, as a page that starts there makes one, of `level`.
  const make = async (server, cookie, name, level = 20) => {
    await get(`${at(server)}/me`, cookie);
    const { status, data } = await ask('POST', `${at(server)}/character`, { cookie, body: { ...HERO, name } });
    assert.equal(status, 201, JSON.stringify(data));
    await run(server, 'UPDATE characters SET level = ? WHERE id = ?', level, data.character.id);
    return data.character.id;
  };
  // An account older than what is published below.
  const account = async (login) => {
    const made = await signUp(login);
    await run(0, 'UPDATE users SET created_at = created_at - ? WHERE id = ?', 2 * DAY, made.id);
    return made;
  };
  let author;
  let local;
  let guest;

  before(async () => {
    author = await account('szef');
    await run(0, "UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    await make('0', author.cookie, 'Szefowa', 60);
    local = await account('miejscowy');
    await make('0', local.cookie, 'Sulimir', 230);
    guest = await account('gosc');
    await make('1', guest.cookie, 'Witomira', 12);
    await run(0, 'UPDATE users SET chat_rules_at = 1 WHERE id IN (?, ?)', author.id, local.id);
  });

  describe('„Co nowego?”', () => {
    let id;
    const big = async (server, cookie) => (await get(`${at(server)}/news`, cookie)).big.find((entry) => entry.id === id);
    const vote = (server, cookie, way) => ask('POST', `${at(server)}/news/vote`, { cookie, body: { id, vote: way } });
    const say = async (server, cookie, text) => {
      await run(0, 'UPDATE chat_messages SET created_at = created_at - 60000');
      return ask('POST', `${at(server)}/news/talk`, { cookie, body: { channel: `news:${id}`, text } });
    };
    const talk = (server, cookie) => get(`${at(server)}/news/talk?channel=news:${id}`, cookie);
    const act = (server, what, cookie, body) => ask('POST', `${at(server)}/news/talk/${what}`, { cookie, body });

    test('the author publishes once, on whichever server he is, and both read it, seen on either', async () => {
      const made = await ask('POST', '/api/s1/author/news', { cookie: author.cookie, body: { title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG } });
      assert.equal(made.status, 201, JSON.stringify(made.data));
      [{ id }] = made.data.entries;
      assert.equal((await one(1, 'SELECT COUNT(*) AS count FROM news')).count, 0);
      assert.equal((await get('/api/author/news', author.cookie)).entries[0].id, id);
      assert.equal((await ask('GET', '/api/s1/author/news', { cookie: guest.cookie })).status, 404);
      for (const [server, cookie] of [['0', local.cookie], ['1', guest.cookie]]) {
        assert.equal((await get(`${at(server)}/news`, cookie)).entries[0].title, 'Wersja 9.9.9', server);
        assert.equal((await get(`${at(server)}/news/entry?id=${id}`, cookie)).entry.name, 'Nowa mapa', server);
        assert.deepEqual([(await get(`${at(server)}/news/latest`, cookie)).newest.id, (await get(`${at(server)}/news/latest`, cookie)).seen], [id, 0], server);
      }
      assert.equal((await ask('POST', '/api/s1/news/seen', { cookie: guest.cookie, body: { id } })).status, 200);
      assert.deepEqual([(await get('/api/news/latest', guest.cookie)).seen, (await get('/api/s1/news/latest', guest.cookie)).seen], [id, id]);
      // The question of the day after, asked once wherever he plays.
      await run(0, 'UPDATE news SET published_at = published_at - ?', DAY);
      assert.equal((await get('/api/s1/news/latest', guest.cookie)).ask.id, id);
      assert.equal((await ask('POST', '/api/s1/news/asked', { cookie: guest.cookie, body: { id } })).status, 200);
      assert.equal((await get('/api/news/latest', guest.cookie)).ask, null);
    });

    test('an account has one vote, with the level of the character on the server where it votes', async () => {
      assert.deepEqual((await vote('1', guest.cookie, 'up')).data, { mine: 'up', up: 1, down: 0 });
      assert.deepEqual((await vote('0', local.cookie, 'down')).data, { mine: 'down', up: 1, down: 1 });
      assert.deepEqual(await one(0, 'SELECT vote, level FROM news_votes WHERE user_id = ?', guest.id), { vote: 1, level: 12 });
      // The same account on server 0, once it has a character there.
      assert.equal(await codeOf(vote('0', guest.cookie, 'down')), 'no_character');
      await make('0', guest.cookie, 'Niegrana', 7);
      await run(0, 'UPDATE news_votes SET voted_at = voted_at - 60000');
      assert.deepEqual((await vote('0', guest.cookie, 'down')).data, { mine: 'down', up: 0, down: 2 });
      assert.deepEqual([(await big('1', guest.cookie)).mine, (await one(0, 'SELECT COUNT(*) AS count FROM news_votes')).count], ['down', 2]);
      // The Społeczność opens by the level there.
      await run(1, "UPDATE characters SET level = 4 WHERE name = 'Witomira'");
      assert.equal(await codeOf(vote('1', guest.cookie, 'up')), 'locked');
      await run(1, "UPDATE characters SET level = 12 WHERE name = 'Witomira'");
    });

    test('the comments are one talk of both, each saying where its writer plays when it is elsewhere', async () => {
      assert.equal(await codeOf(say('1', guest.cookie, 'Ładna mapa.')), 'rules');
      // The rules accepted in the chat of his own server are enough.
      assert.equal((await ask('POST', '/api/s1/chat/rules', { cookie: guest.cookie })).status, 200);
      const said = await say('1', guest.cookie, 'Ładna mapa.');
      assert.equal(said.status, 201, JSON.stringify(said.data));
      const { id: witomira } = await one(1, "SELECT id FROM characters WHERE name = 'Witomira'");
      assert.deepEqual([said.data.message.own, said.data.message.characterId, said.data.message.server], [true, witomira, undefined]);
      assert.equal((await say('0', local.cookie, 'Dla mnie za mała.')).status, 201);

      const seenBy = async (server, cookie) => (await talk(server, cookie)).messages.map(({ name, level, server: from, characterId, own }) => [name, level, from ?? null, characterId !== undefined, own]);
      assert.deepEqual(await seenBy('0', local.cookie), [['Witomira', 12, '1', false, false], ['Sulimir', 230, null, true, true]]);
      assert.deepEqual(await seenBy('1', guest.cookie), [['Witomira', 12, null, true, true], ['Sulimir', 230, '0', false, false]]);
      assert.deepEqual([(await big('0', local.cookie)).comments, (await big('1', guest.cookie)).comments], [2, 2]);
      const { comments } = await get(`/api/s1/author/news/comments?id=${id}`, author.cookie);
      assert.deepEqual(comments.map(({ name, level, server: from, vote: way }) => [name, level, from ?? null, way]), [['Sulimir', 230, null, 'down'], ['Witomira', 12, '1', 'down']]);
      // Nothing of it is in the chat of either.
      for (const [server, cookie] of [['0', local.cookie], ['1', guest.cookie]]) assert.deepEqual((await get(`${at(server)}/chat?channel=global`, cookie)).messages, [], server);
      assert.equal((await one(1, 'SELECT COUNT(*) AS count FROM chat_messages')).count, 0);
    });

    test('from another server nothing but the comments is there to read, write or touch', async () => {
      await run(0, 'UPDATE chat_messages SET created_at = created_at - 60000');
      const { message } = (await ask('POST', '/api/chat', { cookie: local.cookie, body: { channel: 'global', text: 'Tylko u nas.' } })).data;
      for (const channel of ['global', 'guild', 'staff', 'private']) assert.equal(await codeOf(ask('GET', `/api/s1/news/talk?channel=${channel}`, { cookie: guest.cookie })), 'no_channel', channel);
      const { id: sulimir } = await one(0, "SELECT id FROM characters WHERE name = 'Sulimir'");
      assert.equal(await codeOf(ask('GET', `/api/s1/news/talk?with=${sulimir}`, { cookie: guest.cookie })), 'no_channel');
      for (const body of [{ text: 'Hej' }, { channel: 'global', text: 'Hej' }, { with: sulimir, text: 'Hej' }, { with: sulimir, channel: `news:${id}`, text: 'Hej' }]) {
        assert.equal(await codeOf(ask('POST', '/api/s1/news/talk', { cookie: guest.cookie, body })), 'no_channel', JSON.stringify(body));
      }
      for (const what of ['report', 'block', 'delete']) assert.equal(await codeOf(act('1', what, guest.cookie, { messageId: message.id })), 'no_message', what);
      assert.equal(await codeOf(act('1', 'translate', guest.cookie, { id: message.id })), 'no_channel');
      assert.equal(await codeOf(act('1', 'moderate', guest.cookie, { messageId: message.id, action: 'hide' })), 'not_found');
    });

    test('reports, hidden players, translations and the author’s hand work from either', async () => {
      const [mine, theirs] = (await talk('0', local.cookie)).messages;
      const english = await ask('POST', '/api/s1/news/talk/translate', { cookie: guest.cookie, headers: { 'X-Lang': 'en' }, body: { id: theirs.id } });
      assert.equal(english.status, 200, JSON.stringify(english.data));
      assert.equal((await act('1', 'report', guest.cookie, { messageId: theirs.id })).status, 200);
      assert.equal((await get('/api/author/news', author.cookie)).entries[0].big.reported, 1);
      // Hidden by one player, on both servers, and shown again from the settings of server 1.
      assert.deepEqual((await act('1', 'block', guest.cookie, { messageId: theirs.id })).data.blocked.map(({ name }) => name), ['Sulimir']);
      assert.deepEqual([(await talk('1', guest.cookie)).messages.length, (await talk('0', guest.cookie)).messages.length, (await talk('0', local.cookie)).messages.length], [1, 1, 2]);
      assert.deepEqual((await get('/api/s1/chat?channel=global', guest.cookie)).blocked, []);
      const { blocked } = await get('/api/s1/news/talk/hidden', guest.cookie);
      assert.deepEqual((await act('1', 'hidden', guest.cookie, { id: blocked[0].id })).data, { blocked: [] });
      assert.equal((await talk('1', guest.cookie)).messages.length, 2);

      // A silence of either server holds; of server 0's, both ways.
      await run(1, 'UPDATE users SET chat_muted_until = ? WHERE id = ?', Date.now() + DAY, guest.id);
      assert.equal(await codeOf(say('1', guest.cookie, 'Jeszcze coś.')), 'muted');
      assert.ok((await talk('1', guest.cookie)).mutedUntil > Date.now());
      await run(1, 'UPDATE users SET chat_muted_until = NULL WHERE id = ?', guest.id);
      assert.equal((await act('1', 'moderate', author.cookie, { messageId: mine.id, action: 'muteDay' })).status, 200);
      assert.equal(await codeOf(say('1', guest.cookie, 'Jeszcze coś.')), 'muted');
      await run(0, 'UPDATE users SET chat_muted_until = NULL WHERE id = ?', guest.id);

      // One's own comes down from the other server too: the account is the same.
      const again = (await say('1', guest.cookie, 'Zmieniam zdanie.')).data.message;
      assert.equal(await codeOf(act('0', 'delete', local.cookie, { messageId: again.id })), 'not_own');
      assert.equal((await act('0', 'delete', guest.cookie, { messageId: again.id })).status, 200);
      assert.equal((await act('1', 'moderate', author.cookie, { messageId: theirs.id, action: 'hide' })).status, 200);
      assert.deepEqual((await talk('0', local.cookie)).messages.map(({ name }) => name), ['Witomira']);
    });

    test('a new name on server 1 comes to the comments, and a character deleted there takes them along', async () => {
      assert.equal((await ask('POST', '/api/s1/character/name', { cookie: guest.cookie, body: { name: 'Wichna' } })).status, 200);
      await cron();
      assert.deepEqual((await talk('0', local.cookie)).messages.map(({ name }) => name), ['Wichna']);
      assert.equal((await ask('DELETE', '/api/s1/character', { cookie: guest.cookie })).status, 200);
      await cron();
      assert.deepEqual((await talk('0', local.cookie)).messages, []);
    });
  });

  test('the FAQ is one, whichever server the player is on, and says how the two differ', async () => {
    const asked = async (server, words, headers) => (await get(`${at(server)}/faq`, local.cookie, headers)).entries.find(({ question }) => question === words);
    const [here, there] = [await asked('0', 'Czym różnią się serwery?'), await asked('1', 'Czym różnią się serwery?')];
    assert.equal(here.answer, there.answer);
    assert.ok(!/[{}]/.test(here.answer), here.answer);
    assert.deepEqual(here.screen, { label: 'Otwórz Ustawienia', hash: null });
    assert.ok(!/[{}]/.test((await asked('1', 'How do the servers differ?', { 'X-Lang': 'en' })).answer));

    // The author corrects a question on server 1, and it is so on both.
    const panel = await get('/api/s1/author/faq', author.cookie);
    const skin = panel.entries.find((entry) => entry.question === 'Jak zmienić kolor skóry albo płeć postaci?');
    const kept = await ask('POST', '/api/s1/author/faq/edit', { cookie: author.cookie, body: skin });
    assert.equal(kept.data.entries.find(({ id }) => id === skin.id).starter, true);
    assert.equal((await ask('POST', '/api/s1/author/faq/edit', { cookie: author.cookie, body: { ...skin, answer: 'W Ustawieniach.' } })).status, 200);
    for (const server of ['0', '1']) assert.equal((await asked(server, skin.question)).answer, 'W Ustawieniach.', server);
    assert.equal((await one(1, 'SELECT COUNT(*) AS count FROM faq')).count, 0);
    assert.equal(await codeOf(ask('GET', '/api/s1/author/faq', { cookie: local.cookie })), 'not_found');
  });

  describe('the names of server 0 on server 1', () => {
    const taken = (cookie, name) => ask('POST', '/api/s1/character', { cookie, body: { ...HERO, name } });
    let stranger;

    before(async () => {
      stranger = await account('obcy');
      await get('/api/s1/me', stranger.cookie);
      await run(0, "UPDATE users SET account_name = 'Żmudzin', account_name_key = 'żmudzin' WHERE id = ?", local.id);
    });

    test('in the first month only their owners take them, and anybody else hears why and until when', async () => {
      const until = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long' }).format(Date.now() + servers.names.heldDays * DAY);
      const { status, data } = await taken(stranger.cookie, 'Sulimir');
      assert.deepEqual([status, data.error.code, data.error.message], [409, 'name_held', `Na Serwerze 0 ktoś już się tak nazywa. Do ${until} tylko ta osoba może wziąć tę nazwę także tutaj, więc wybierz inną.`]);
      const english = await ask('POST', '/api/s1/character', { cookie: stranger.cookie, headers: { 'X-Lang': 'en' }, body: { ...HERO, name: 'sulimir' } });
      assert.match(english.data.error.message, new RegExp(`^${enServers.names.held.split('{date}')[0]}\\d+ \\w+ only`));
      // A name that only looks like it, and the name of an account.
      for (const name of ['SuIimir', 'Żmudzin']) assert.equal(await codeOf(taken(stranger.cookie, name)), 'name_held', name);

      // Its owner takes it there; a free one anybody.
      await make('1', local.cookie, 'Sulimir', 3);
      assert.equal((await taken(stranger.cookie, 'Wolimir')).status, 201);
      // The change of a name and the account's name for the chat ask as well.
      assert.equal(await codeOf(ask('POST', '/api/s1/character/name', { cookie: stranger.cookie, body: { name: 'Szefowa' } })), 'name_held');
      assert.equal(await codeOf(ask('POST', '/api/s1/account/name', { cookie: stranger.cookie, body: { name: 'Szefowa' } })), 'name_held');
      assert.equal((await ask('POST', '/api/s1/account/name', { cookie: local.cookie, body: { name: 'Żmudzin' } })).status, 200);
      // Those of server 1 hold nothing on server 0.
      assert.equal((await ask('POST', '/api/character', { cookie: guest.cookie, body: { ...HERO, name: 'Wolimir' } })).status, 201);
    });

    test('a new player does not wait for a server 0 that does not answer: the name is his', async () => {
      readFeatures({ THIS_SERVER: '1' });
      const asked = [];
      const silent = { fetch: async (address) => (asked.push(address), Promise.reject(new Error('away'))) };
      const { error } = console;
      console.error = () => {};
      try {
        assert.equal(await refuseHeld({ env: { S0: silent } }, 1, 'Sulimir'), undefined);
        assert.equal(await refuseHeld({ env: {} }, 1, 'Sulimir'), undefined);
      } finally {
        console.error = error;
        readFeatures({});
      }
      assert.deepEqual(asked, ['https://door/api/name']);
    });

    test('after it they are free', async () => {
      await run(0, "UPDATE server_settings SET value = value - ? WHERE key = 'servers_opened'", servers.names.heldDays * DAY);
      assert.equal((await ask('POST', '/api/s1/character/name', { cookie: stranger.cookie, body: { name: 'Szefowa' } })).status, 200);
    });
  });

  describe('the author’s panel', () => {
    const panel = (server) => get(`${at(server)}/author`, author.cookie);

    test('it tells the numbers of both servers apart, the same on either', async () => {
      await get('/api/s1/me', author.cookie);
      const nobody = await signUp('bezpostaci');
      const chose = await signUp('wybral');
      await ask('POST', '/api/me/server', { cookie: chose.cookie, body: { server: '1' } });
      await get('/api/s1/me', chose.cookie);
      const { servers: both, counts, accounts } = await panel('0');
      assert.deepEqual(both.map(({ id }) => id), ['0', '1']);
      const [zero, first] = both;
      const inBase = async (server, sql) => (await one(server, `SELECT COUNT(*) AS count FROM ${sql}`)).count;
      assert.deepEqual([zero.counts.accounts, zero.counts.characters], [await inBase(0, 'users WHERE created_at > 0'), await inBase(0, "characters WHERE role != 'parked'")]);
      assert.deepEqual([first.counts.accounts, first.counts.characters], [await inBase(1, 'users'), await inBase(1, 'characters')]);
      assert.equal(counts.accounts, zero.counts.accounts);
      assert.ok(zero.counts.online >= 1);

      // Of the accounts of the last week: who made one, who chose a server, and
      // who began where. An old account that came to server 1 now began there now.
      const [week] = zero.funnel;
      assert.deepEqual([week.days, week.made, week.chose, week.accounts, week.characters], [7, zero.counts.accounts, zero.counts.accounts - 1, 3, 3]);
      assert.deepEqual([first.funnel[0].accounts, first.funnel[0].characters, first.funnel[0].made], [first.counts.accounts, first.counts.characters, undefined]);
      assert.equal(first.funnel[0].dayOld, 0);
      await run(1, 'UPDATE users SET came_at = came_at - ?1, seen_at = came_at', 2 * DAY);
      assert.equal((await panel('0')).servers[1].funnel[0].dayOld, first.counts.accounts);

      // By the account the character it plays there.
      const of = (login) => accounts.find((found) => found.login === login);
      assert.deepEqual([of('obcy').character, of('obcy').there.name, of('obcy').there.className], [null, 'Szefowa', 'Mag']);
      assert.deepEqual([of('miejscowy').character.name, of('miejscowy').there.name, of('bezpostaci').there], ['Sulimir', 'Sulimir', undefined]);

      const there = await panel('1');
      assert.deepEqual(there.servers.map(({ id, counts: { accounts: count } }) => [id, count]), both.map(({ id, counts: { accounts: count } }) => [id, count]));
      assert.deepEqual([there.emails, there.accounts.length], [[], first.counts.accounts]);
      assert.equal(await codeOf(ask('GET', '/api/s1/author', { cookie: nobody.cookie })), 'not_found');
    });

    test('the reports of errors wait on both, and are marked done from either', async () => {
      assert.equal((await ask('POST', '/api/s1/bug-reports', { cookie: local.cookie, body: { text: 'Coś się nie zgadza na mapie.' } })).status, 201);
      const { counts, bugs } = await panel('1');
      assert.deepEqual([counts.bugs, bugs.length, bugs[0].character], [1, 1, 'Serwer 1 · Sulimir · Mag, poziom 3, klasa 1']);
      assert.equal((await get('/api/s1/me', author.cookie)).user.bugReports, 1);
      assert.equal((await get('/api/s1/me', local.cookie)).user.bugReports, undefined);
      assert.deepEqual((await ask('POST', '/api/s1/author/bugs/resolve', { cookie: author.cookie, body: { id: bugs[0].id } })).data, { ok: true, open: 0 });
      assert.equal((await panel('0')).counts.bugs, 0);
    });
  });

  test('a moderator is named once, on either server, and is one on both', async () => {
    const named = async (server) => (await one(server, "SELECT chat_moderator FROM users WHERE login = 'obcy'")).chat_moderator;
    const name = (server, moderator) => ask('POST', `${at(server)}/author/chat/moderator`, { cookie: author.cookie, body: { login: 'obcy', moderator } });
    assert.equal((await name('1', true)).status, 200);
    assert.deepEqual([await named(0), await named(1)], [1, 1]);
    assert.equal((await name('0', false)).status, 200);
    assert.deepEqual([await named(0), await named(1)], [0, 0]);
    // One who has not been there yet brings it along.
    const fresh = await signUp('pomocnik');
    await run(0, "UPDATE users SET chat_moderator = 1 WHERE login = 'pomocnik'");
    await get('/api/s1/me', fresh.cookie);
    assert.equal((await one(1, "SELECT chat_moderator FROM users WHERE login = 'pomocnik'")).chat_moderator, 1);
  });

  test('a veteran the same: named once, one on both servers', async () => {
    const named = async (server) => (await one(server, "SELECT chat_veteran FROM users WHERE login = 'obcy'")).chat_veteran;
    const name = (server, veteran) => ask('POST', `${at(server)}/author/chat/veteran`, { cookie: author.cookie, body: { login: 'obcy', veteran } });
    assert.equal((await name('1', true)).status, 200);
    assert.deepEqual([await named(0), await named(1)], [1, 1]);
    // The list of ranks is server 0's, whichever one it is asked on.
    const { ranks } = await get('/api/s1/author/chat/ranks', author.cookie);
    assert.deepEqual(ranks.filter(({ veteran }) => veteran).map(({ login }) => login), ['obcy']);
    assert.equal((await name('0', false)).status, 200);
    assert.deepEqual([await named(0), await named(1)], [0, 0]);
  });

  test('the Salon Gier of the iPhone app is turned off once for both servers', async () => {
    const open = async (server) => (await get(`${at(server)}/author/ios-parlour`, author.cookie)).open;
    assert.deepEqual([await open('0'), await open('1')], [true, true]);
    assert.equal((await ask('POST', '/api/s1/author/ios-parlour', { cookie: author.cookie, body: { open: false } })).status, 200);
    assert.deepEqual([await open('0'), await open('1')], [false, false]);
    assert.equal((await one(1, "SELECT COUNT(*) AS count FROM server_settings WHERE key = 'ios_parlour'")).count, 0);
    // The first request of the app that server 1 answers hears of it.
    const said = await ask('POST', '/api/s1/settlement/casino/spin', { cookie: local.cookie, headers: { 'X-Insight-App': 'ios/1' }, body: {} });
    assert.equal(said.status, 404, JSON.stringify(said.data));
    await run(0, "UPDATE server_settings SET value = 'on' WHERE key = 'ios_parlour'");
  });

  describe('while only the author gets to server 1', () => {
    before(() => turn({ SERVERS: 'authors' }));
    after(() => turn({ SERVERS: 'on' }));

    test('the names are held without an end, nobody hears of two servers in the FAQ, and the panel tells them apart', async () => {
      await run(0, "UPDATE server_settings SET value = '1' WHERE key = 'servers_opened'");
      await get('/api/s1/me', author.cookie);
      assert.equal(await codeOf(ask('POST', '/api/s1/character', { cookie: author.cookie, body: { ...HERO, name: 'Niegrana' } })), 'name_held');
      assert.ok(!(await get('/api/faq', local.cookie)).entries.some(({ question }) => question === 'Czym różnią się serwery?'));
      assert.equal((await get('/api/author', author.cookie)).servers.length, 2);
    });
  });

  test('while the door is closed the panel, the news and the FAQ are as if there were one server', async () => {
    await turn({ SERVERS: '' });
    const { servers: both, counts, funnel } = await get('/api/author', author.cookie);
    assert.deepEqual([both, funnel[2].accounts], [undefined, counts.accounts]);
    assert.equal(funnel[2].made, undefined);
    assert.ok(!(await get('/api/faq', local.cookie)).entries.some(({ question }) => question === 'Czym różnią się serwery?'));
    assert.equal((await ask('GET', '/api/s1/news', { cookie: guest.cookie })).status, 404);
  });
});
