// The automat that keeps the chat's rules (src/server/chat-guard.js; the author,
// 28.12.2026): text the lists refuse is written nowhere, its writer hears why and
// what comes next, the third such attempt within an hour silences the account for an
// hour and the next one within a day for a day, whatever comes at the same moment.
// The moderation's window with its silences, the author and the moderators, whom it
// never silences, and what does not stay. What the lists refuse:
// chat-guard-words.test.js.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { readFeatures } from '../src/server/features.js';
import { sendChat } from '../src/server/chat.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const FOREVER = 8.64e15;
// An hour of tomorrow, so the sessions, made now, still hold.
const START = Math.floor(Date.now() / HOUR) * HOUR + DAY;
const words = content.chat.texts.guard;
const VARS = { AUTHOR_LOGINS: 'szef', TUTORIAL_TESTS: '', TEST_CLOCK: 'on', ENGLISH: 'on', GUILD_BOARD: 'on', GUILD_FORUM: 'on', NEWS_COMMENTS: 'on' };

describe('the automat on the chat', () => {
  const { server, call, db, signUp } = useServer(VARS);
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results.map((row) => ({ ...row }));
  const cookies = {};
  async function player(name) {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    await run('UPDATE characters SET level = 30 WHERE name = ?', name);
    await run('UPDATE users SET chat_rules_at = 1 WHERE login = ?', name.toLowerCase());
    cookies[name] = cookie;
  }
  beforeEach(async () => {
    for (const name of ['Szef', 'Ola', 'Ala']) await player(name);
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    await run("UPDATE users SET chat_moderator = 1 WHERE login = 'ola'");
  });
  const send = async (name, text, now = START, body = { channel: 'global' }) => {
    const { status, data } = await call('POST', '/api/chat', { cookie: cookies[name], body: { ...body, text }, now });
    return { status, code: data.error?.code ?? null, words: data.error?.message ?? null, message: data.message };
  };
  const read = async (name, now = START, channel = 'global') => (await call('GET', `/api/chat?channel=${channel}`, { cookie: cookies[name], now })).data;
  const kept = () => all('SELECT channel, kind, text, created_at, silenced_until FROM chat_refusals ORDER BY id');
  const mutedUntil = async (name) => (await all('SELECT chat_muted_until AS until FROM users WHERE login = ?', name.toLowerCase()))[0].until;
  const reports = async (name, now = START) => (await call('GET', '/api/chat/reports', { cookie: cookies[name], now })).data;
  const decide = async (name, id, action, now = START) => {
    const { status, data } = await call('POST', '/api/chat/silence', { cookie: cookies[name], body: { id, action }, now });
    return [status, data.error?.code ?? null];
  };
  // Three attempts, and with them the hour's silence, until START + 2 min + 1 h.
  const silenced = async (name) => {
    for (const [index, text] of ['Zabij się', 'Pokaż cycki', 'Heil Hitler'].entries()) await send(name, text, START + index * MINUTE);
  };

  test('refused text is written nowhere, and its writer hears why and what comes next', async () => {
    const first = await send('Ala', '  Zabij   się, noobie ');
    assert.deepEqual([first.status, first.code, first.words], [400, 'refused', `${words.threat} ${words.first}`]);
    const second = await send('Ala', 'Pokaż cycki', START + MINUTE);
    assert.deepEqual([second.status, second.code, second.words], [400, 'refused', `${words.sex} ${words.second}`]);
    assert.equal((await read('Ola')).messages.length, 0);
    assert.equal(await mutedUntil('Ala'), null);
    // An ordinary word goes out at once: no wait for the ones refused.
    assert.equal((await send('Ala', 'Zabiję Cię na Arenie!', START + MINUTE + 1)).status, 201);
    assert.deepEqual((await kept()).map(({ channel, kind, text, created_at: at, silenced_until: until }) => [channel, kind, text, at, until]), [
      ['global', 'threat', 'Zabij się, noobie', START, null],
      ['global', 'sex', 'Pokaż cycki', START + MINUTE, null],
    ]);
    // In English, in the language of the page.
    const answer = await server.fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookies.Szef, 'X-Lang': 'en', 'X-Test-Now': String(START) }, body: JSON.stringify({ channel: 'global', text: 'hello' }) });
    assert.equal(answer.status, 201);
    const english = await server.fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookies.Ola, 'X-Lang': 'en', 'X-Test-Now': String(START) }, body: JSON.stringify({ channel: 'english', text: 'kill yourself' }) });
    assert.equal((await english.json()).error.message, 'You cannot write that here: these words threaten someone or urge them to hurt themselves.');
  });

  test('the third attempt within an hour silences for an hour, the next one within a day of it for a day, and then it counts anew', async () => {
    await silenced('Ala');
    const until = START + 2 * MINUTE + HOUR;
    assert.equal(await mutedUntil('Ala'), until);
    assert.equal((await kept()).at(-1).silenced_until, until);
    const muted = await send('Ala', 'Już nic nie piszę', START + 3 * MINUTE);
    assert.deepEqual([muted.status, muted.code], [403, 'muted']);
    // Nor does a refused word count while the silence lasts.
    assert.equal((await send('Ala', 'Zabij się na zawsze', START + 4 * MINUTE)).code, 'muted');
    assert.equal((await kept()).length, 3);
    // Over: an ordinary word goes out, and the next refused one silences for a day.
    assert.equal((await send('Ala', 'Dobry wieczór', until + 1)).status, 201);
    const again = until + 23 * HOUR;
    const long = await send('Ala', 'wyślij nudesy', again);
    assert.deepEqual([long.status, long.code], [403, 'silenced']);
    assert.ok(long.words.startsWith(`${words.sex} ${words.again.split('{until}')[0]}`), long.words);
    assert.equal(await mutedUntil('Ala'), again + DAY);
    // So does one within a day of the end of that; later than that the count begins anew.
    const third = await send('Ala', 'Zabij się', again + 2 * DAY - 1);
    assert.equal(third.code, 'silenced');
    const quiet = again + 2 * DAY - 1 + DAY;
    assert.equal(await mutedUntil('Ala'), quiet);
    assert.deepEqual([(await send('Ala', 'Zabij się', quiet + DAY)).words, await mutedUntil('Ala')], [`${words.threat} ${words.first}`, quiet]);
  });

  test('the words of the silence say until when, and the page hears of it', async () => {
    await send('Ala', 'Zabij się');
    await send('Ala', 'Pokaż cycki');
    const { status, code, words: said } = await send('Ala', 'Heil Hitler');
    assert.deepEqual([status, code], [403, 'silenced']);
    const until = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(START + HOUR));
    assert.equal(said, `${words.hate} ${words.silenced.replace('{until}', until)}`);
    assert.equal((await read('Ala')).mutedUntil, START + HOUR);
  });

  test('attempts further apart than an hour silence nobody', async () => {
    for (const [index, text] of ['Zabij się', 'Pokaż cycki', 'Heil Hitler', 'wyślij nudesy', 'Skocz z mostu'].entries()) {
      const { code, words: said } = await send('Ala', text, START + index * 31 * MINUTE);
      assert.deepEqual([code, said.endsWith(index === 0 ? words.first : words.second)], ['refused', true], text);
    }
    assert.equal(await mutedUntil('Ala'), null);
  });

  test('the same words again within the hour are no new attempt, and after it they are', async () => {
    for (let tap = 0; tap < 5; tap += 1) assert.equal((await send('Ala', 'Zabij się', START + tap * 1000)).words, `${words.threat} ${words.first}`);
    assert.deepEqual([(await kept()).length, await mutedUntil('Ala')], [1, null]);
    await send('Ala', 'Zabij się', START + HOUR);
    assert.equal((await kept()).length, 2);
  });

  test('at the same moment: each attempt counts once, none after the silence, and one text tapped many times is one', async () => {
    const texts = ['Zabij się', 'Pokaż cycki', 'Heil Hitler', 'wyślij nudesy', 'Skocz z mostu', 'zrób mi loda'];
    const answers = await Promise.all(texts.map((text) => send('Ala', text)));
    assert.deepEqual(answers.map(({ code }) => code).sort(), ['muted', 'muted', 'muted', 'refused', 'refused', 'silenced']);
    assert.equal((await kept()).length, 3);
    // An hour, not the day of an attempt after a silence.
    assert.equal(await mutedUntil('Ala'), START + HOUR);
    await player('Iza');
    const taps = await Promise.all(Array.from({ length: 6 }, () => send('Iza', 'Zabij się')));
    assert.deepEqual([...new Set(taps.map(({ words: said }) => said))], [`${words.threat} ${words.first}`]);
    assert.equal(await mutedUntil('Iza'), null);
  });

  test('a silence set by a person stays as it is, also one set at the same moment', async () => {
    await send('Ala', 'Zabij się');
    await send('Ala', 'Pokaż cycki', START + MINUTE);
    readFeatures(VARS);
    const database = await db();
    const context = {
      request: posted('/api/chat', cookies.Ala, { channel: 'global', text: 'Heil Hitler' }),
      env: { ...VARS, DB: meanwhile(database, /INSERT INTO chat_refusals/, () => run("UPDATE users SET chat_muted_until = ? WHERE login = 'ala'", FOREVER)) },
      now: START + 2 * MINUTE,
    };
    await assert.rejects(sendChat(context), (error) => error.code === 'muted' && /na stałe/.test(error.message));
    assert.ok(context.env.DB.done);
    assert.deepEqual([(await kept()).length, await mutedUntil('Ala')], [2, FOREVER]);
  });

  test("the author's words are never refused; a moderator's are, but neither counted nor silenced", async () => {
    assert.equal((await send('Szef', 'Za „zabij się” automat wycisza.')).status, 201);
    for (const [index, text] of ['Zabij się', 'Pokaż cycki', 'Heil Hitler', 'wyślij nudesy'].entries()) {
      const answer = await send('Ola', text, START + index);
      assert.deepEqual([answer.status, answer.code], [400, 'refused'], text);
      assert.doesNotMatch(answer.words, /prób/);
    }
    assert.deepEqual([(await kept()).length, await mutedUntil('Ola')], [0, null]);
    // The veterans have no such rank: the automat treats them as any player.
    await run("UPDATE users SET chat_veteran = 1 WHERE login = 'ala'");
    assert.equal((await send('Ala', 'Zabij się', START, { channel: 'veterans' })).words, `${words.threat} ${words.first}`);
    assert.equal((await kept()).at(-1).channel, 'veterans');
  });

  test('it holds wherever a player writes for others, and says to the moderation where', async () => {
    const id = async (name) => (await all('SELECT id FROM characters WHERE name = ?', name))[0].id;
    const { meta } = await run("INSERT INTO guilds (name, name_key, tag, created_at, applications, applications_from) VALUES ('Dębowa Straż', 'dębowa straż', 'DEBY', 1, 1, 1)");
    const guild = meta.last_row_id;
    await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'leader', 1)", await id('Ala'), guild);
    await player('Iza');
    const news = (await call('POST', '/api/author/news', { cookie: cookies.Szef, body: { title: 'Wersja 9', body: '- Mapa.', big: { name: 'Mapa', art: JSON.parse(readFileSync(new URL('../data/news.json', import.meta.url), 'utf8')).arts[0], question: 'I jak?' } } })).data.entries[0].id;
    const topic = (await call('POST', '/api/guild/forum/topics', { cookie: cookies.Ala, body: { kind: 'talk', title: 'Zwykły temat', text: 'Kto chętny?' }, now: START - DAY })).data.id;
    const bad = 'Idź się powieś';
    const places = [
      ['Ala', '/api/chat', { with: await id('Iza'), text: bad }, 'private'],
      ['Ala', '/api/chat', { channel: 'trade', text: bad }, 'trade'],
      ['Ala', '/api/chat', { channel: 'guild', text: bad }, `guild:${guild}`],
      ['Ala', '/api/chat', { channel: 'lead', text: bad }, `lead:${guild}`],
      ['Ala', '/api/chat', { channel: 'notice', text: bad }, `notice:${guild}`],
      ['Ala', '/api/news/talk', { channel: `news:${news}`, text: bad }, `news:${news}`],
      ['Ala', '/api/guild/forum/topics', { kind: 'talk', title: bad, text: 'Zwykłe słowa' }, 'forum:new'],
      ['Ala', '/api/guild/forum/topics', { kind: 'notice', title: 'Zwykły tytuł', text: bad }, `notice:${guild}`],
      ['Ala', '/api/guild/forum/posts', { topic, text: bad }, `forum:${topic}`],
      ['Ala', '/api/guild/description', { text: bad }, `guild-about:${guild}`],
      ['Ala', '/api/character/description', { text: bad }, `about:${await id('Ala')}`],
      ['Iza', '/api/guild/apply', { guildId: guild, word: bad }, `apply:${guild}`],
    ];
    for (const [name, path, body, channel] of places) {
      await run('DELETE FROM chat_refusals');
      const { status, data } = await call('POST', path, { cookie: cookies[name], body, now: START });
      assert.deepEqual([status, data.error?.code, data.error?.message], [400, 'refused', `${words.threat} ${words.first}`], `${path} ${channel}`);
      assert.deepEqual((await kept()).map((row) => [row.channel, row.text]), [[channel, bad]]);
    }
    assert.equal((await all('SELECT COUNT(*) AS count FROM chat_messages WHERE text LIKE ?', '%powieś%'))[0].count, 0);
    // Addresses are no words: a leader's link stays whatever its letters are.
    assert.equal((await send('Ala', 'Plan: [mapa](https://insightrpg.com/zabij-sie)', START, { channel: 'guild' })).status, 201);
    assert.equal((await send('Ala', '[zabij się](https://insightrpg.com/mapa)', START + MINUTE, { channel: 'guild' })).code, 'refused');
  });

  test('no other door: only the chat itself cleans words, and who writes a message of a player asks for them here', () => {
    const files = readdirSync(new URL('../src/server/', import.meta.url)).filter((name) => name.endsWith('.js'));
    const source = (name) => readFileSync(new URL(`../src/server/${name}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.deepEqual(files.filter((name) => /\bcleanText\b/.test(source(name))).sort(), ['chat-guard.js', 'chat.js']);
    // The System's own lines aside: the draws and the Kronika.
    const writers = files.filter((name) => /INSERT INTO chat_messages \([^)]*\btext\b[^)]*\)/.test(source(name)));
    const system = ['casino.js', 'discord.js', 'guild-chronicle.js', 'guilds.js'];
    assert.deepEqual(writers.filter((name) => !/\bplayersText\(/.test(source(name))).filter((name) => !system.includes(name)), []);
    assert.ok(writers.length >= 6, writers.join());
  });

  test("the moderation's window: who, for what, until when and every attempt, once for each account, counted until someone has looked", async () => {
    await silenced('Ala');
    const now = START + 5 * MINUTE;
    const until = START + 2 * MINUTE + HOUR;
    assert.deepEqual([(await read('Ola', now)).reports, (await read('Szef', now)).reports, (await read('Ala', now)).reports], [1, 1, undefined]);
    const { reports: messages, silences } = await reports('Ola', now);
    assert.deepEqual(messages, []);
    assert.equal(silences.length, 1);
    const [one] = silences;
    assert.deepEqual([one.name, one.login, one.role, one.until, one.mutedUntil, one.byHand], ['Ala', undefined, null, until, until, false]);
    assert.deepEqual(one.attempts, [
      { kind: 'groźby', place: 'Globalny', text: 'Zabij się', at: START },
      { kind: 'treści erotyczne', place: 'Globalny', text: 'Pokaż cycki', at: START + MINUTE },
      { kind: 'obrażanie ludzi', place: 'Globalny', text: 'Heil Hitler', at: START + 2 * MINUTE },
    ]);
    assert.equal((await reports('Szef', now)).silences[0].login, 'ala');
    assert.equal((await call('GET', '/api/chat/reports', { cookie: cookies.Ala, now })).status, 404);
    assert.deepEqual(await decide('Ala', one.id, 'lift', now), [404, 'not_found']);
    assert.deepEqual(await decide('Ola', one.id, 'forgive', now), [400, 'invalid_action']);
    assert.deepEqual(await decide('Ola', one.id + 1000, 'right', now), [404, 'no_silence']);
    // Right: off the list, and the silence stays.
    assert.deepEqual(await decide('Ola', one.id, 'right', now), [200, null]);
    assert.deepEqual([(await read('Szef', now)).reports, (await reports('Szef', now)).silences, await mutedUntil('Ala')], [0, [], until]);
    assert.deepEqual(await decide('Szef', one.id, 'lift', now), [404, 'no_silence']);
    // The day's silence after it is one more to look at, with the attempts before it.
    await send('Ala', 'wyślij nudesy', until + MINUTE);
    const next = (await reports('Ola', until + 2 * MINUTE)).silences;
    assert.deepEqual([next.length, next[0].until, next[0].attempts.length], [1, until + MINUTE + DAY, 4]);
  });

  test('a silence taken back as wrong ends at once, and what came before it counts no more', async () => {
    await silenced('Ala');
    const now = START + 5 * MINUTE;
    const [{ id }] = (await reports('Ola', now)).silences;
    assert.deepEqual(await decide('Ola', id, 'lift', now), [200, null]);
    assert.deepEqual([await mutedUntil('Ala'), (await reports('Ola', now)).silences], [null, []]);
    assert.equal((await send('Ala', 'Dziękuję', now)).status, 201);
    assert.equal((await send('Ala', 'Pokaż cycki', now + 1)).words, `${words.sex} ${words.first}`);
    assert.equal(await mutedUntil('Ala'), null);
    // The author's „Przywróć czat” in his panel does the same.
    await silenced('Ala');
    await send('Ala', 'wyślij nudesy', now + 2);
    assert.ok((await mutedUntil('Ala')) > now);
    assert.equal((await call('POST', '/api/author/chat/unmute', { cookie: cookies.Szef, body: { login: 'ala' }, now: now + 3 })).status, 200);
    assert.deepEqual([await mutedUntil('Ala'), (await reports('Szef', now + 3)).silences], [null, []]);
    assert.equal((await send('Ala', 'Skocz z mostu', now + 4)).words, `${words.threat} ${words.first}`);
  });

  test('for good, from the window; and a moderator takes back no silence of a person, which the author does', async () => {
    await silenced('Ala');
    const now = START + 5 * MINUTE;
    const [{ id }] = (await reports('Ola', now)).silences;
    // Someone has silenced it for a day meanwhile, from a message of its.
    await run("UPDATE users SET chat_muted_until = ? WHERE login = 'ala'", now + DAY);
    assert.deepEqual([(await reports('Ola', now)).silences[0].byHand, (await reports('Ola', now)).silences[0].mutedUntil], [true, now + DAY]);
    assert.deepEqual(await decide('Ola', id, 'lift', now), [409, 'by_hand']);
    assert.equal(await mutedUntil('Ala'), now + DAY);
    assert.deepEqual(await decide('Ola', id, 'muteForever', now), [200, null]);
    assert.deepEqual([await mutedUntil('Ala'), (await reports('Ola', now)).silences], [FOREVER, []]);

    await player('Iza');
    await silenced('Iza');
    const [other] = (await reports('Szef', now)).silences;
    await run("UPDATE users SET chat_muted_until = ? WHERE login = 'iza'", FOREVER);
    assert.deepEqual(await decide('Szef', other.id, 'lift', now), [200, null]);
    assert.equal(await mutedUntil('Iza'), null);
    // Of a moderator named since, only the author decides.
    await player('Ewa');
    await silenced('Ewa');
    await run("UPDATE users SET chat_moderator = 1 WHERE login = 'ewa'");
    const [last] = (await reports('Ola', now)).silences;
    assert.deepEqual([last.role, await decide('Ola', last.id, 'right', now), await decide('Szef', last.id, 'right', now)], ['moderator', [403, 'protected'], [200, null]]);
  });

  test('the texts go after seven days, and with the account', async () => {
    const at = START + DAY;
    await send('Ala', 'Zabij się', at);
    await player('Iza');
    await send('Iza', 'Pokaż cycki', at + HOUR);
    const cron = (now) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(now) });
    await cron(at + 7 * DAY - HOUR);
    assert.equal((await kept()).length, 2);
    await cron(at + 7 * DAY);
    assert.deepEqual((await kept()).map(({ text }) => text), ['Pokaż cycki']);
    await call('DELETE', '/api/character', { cookie: cookies.Iza });
    assert.equal((await kept()).length, 1);
    assert.equal((await call('DELETE', '/api/me', { cookie: cookies.Iza, body: { login: 'iza' } })).status, 200);
    assert.equal((await kept()).length, 0);
  });
});
