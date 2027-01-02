// The AI that reads the chat's public channels (src/server/chat-judge.js, CHAT_JUDGE;
// the author, 28.12.2026), with the stand-in of the tests (FAKE_JUDGE), which finds in
// a message what it says of itself, "[hate]": what is read and what never is, the
// message hidden until the moderation decides, nobody silenced, and nothing where it is
// off. Its answers read strictly, and the way to try a model on the test version.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeEach, describe, test } from 'node:test';

import { askJudge } from '../src/server/chat-judge.js';
import { settings } from '../tools/legal-pages.mjs';
import { readFileSync } from 'node:fs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// The key of a trial from outside.
const TRIAL = 'klucz-na-probe-0123456789';
const FLAGS = { AUTHOR_LOGINS: 'szef', ENGLISH: 'on', GUILD_BOARD: 'on', GUILD_FORUM: 'on', NEWS_COMMENTS: 'on' };

// The accounts of a test: the author, a moderator and two players in one guild.
function people({ call, db, signUp }) {
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results.map((row) => ({ ...row }));
  const cookies = {};
  const player = async (name) => {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    await run('UPDATE characters SET level = 30 WHERE name = ?', name);
    await run('UPDATE users SET chat_rules_at = 1 WHERE login = ?', name.toLowerCase());
    cookies[name] = cookie;
  };
  const start = async () => {
    for (const name of ['Szef', 'Ola', 'Ala', 'Iza']) await player(name);
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    await run("UPDATE users SET chat_moderator = 1 WHERE login = 'ola'");
  };
  const send = async (name, text, body = { channel: 'global' }) => {
    const { status, data } = await call('POST', '/api/chat', { cookie: cookies[name], body: { ...body, text } });
    assert.equal(status, 201, JSON.stringify(data));
    await run('UPDATE chat_messages SET created_at = created_at - 60000');
    return data.message.id;
  };
  const read = async (name, channel = 'global') => (await call('GET', `/api/chat?channel=${channel}`, { cookie: cookies[name] })).data;
  const texts = async (name, channel) => (await read(name, channel)).messages.map(({ text }) => text);
  const waiting = async (name = 'Ola') => (await call('GET', '/api/chat/reports', { cookie: cookies[name] })).data.reports;
  const decide = async (name, messageId, action) => (await call('POST', '/api/chat/moderate', { cookie: cookies[name], body: { messageId, action } })).status;
  // The AI reads after the answer, so a moment later at the latest.
  const soon = async (done) => {
    for (let tries = 0; tries < 60; tries += 1) {
      if (await done()) return true;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return false;
  };
  const hidden = async (id) => (await all('SELECT hidden_at FROM chat_messages WHERE id = ?', id))[0].hidden_at !== null;
  return { run, all, cookies, start, send, read, texts, waiting, decide, soon, hidden };
}

describe('the AI reads the public channels', () => {
  const { call, db, signUp } = useServer({ ...FLAGS, CHAT_JUDGE: 'on', FAKE_JUDGE: 'on', JUDGE_TRIAL: createHash('sha256').update(TRIAL).digest('hex') });
  const { run, all, cookies, start, send, read, texts, waiting, decide, soon, hidden } = people({ call, db, signUp });
  beforeEach(start);

  test('a message is sent and answered as ever; one that breaks the rules is hidden a moment later, and waits for the moderation with its kind', async () => {
    await send('Ala', 'Kto idzie na bossa?');
    const id = await send('Ala', 'Coś [hate] o sąsiadach');
    assert.ok(await soon(() => hidden(id)));
    assert.deepEqual(await texts('Iza'), ['Kto idzie na bossa?']);
    const seen = await call('GET', `/api/chat?channel=global&after=${id}&from=1`, { cookie: cookies.Iza });
    assert.deepEqual(seen.data.hidden, [id]);
    assert.equal((await read('Ola')).reports, 1);
    const [report, ...more] = await waiting();
    assert.equal(more.length, 0);
    assert.deepEqual([report.messageId, report.name, report.judged, report.reports, report.hidden, report.deleted], [id, 'Ala', 'obrażanie ludzi', 0, true, false]);
    // Nobody is silenced for it.
    assert.deepEqual((await all("SELECT chat_muted_until AS until FROM users WHERE login = 'ala'"))[0].until, null);
    assert.equal((await all('SELECT COUNT(*) AS count FROM chat_refusals'))[0].count, 0);
  });

  test('a person decides: "Zostaw" brings it back for good, "Usuń" keeps it down', async () => {
    const [first, second] = [await send('Ala', 'Pierwsze [threat] słowa'), await send('Iza', 'Drugie [erotic] słowa')];
    assert.ok(await soon(async () => (await hidden(first)) && (await hidden(second))));
    assert.deepEqual((await waiting()).map(({ judged }) => judged), ['groźby', 'treści erotyczne']);
    assert.equal(await decide('Ola', first, 'keep'), 200);
    assert.equal(await decide('Ola', second, 'hide'), 200);
    assert.deepEqual([await texts('Szef'), await waiting(), (await read('Ola')).reports], [['Pierwsze [threat] słowa'], [], 0]);
    // Reported by a player after that, it is a report like any other.
    await call('POST', '/api/chat/report', { cookie: cookies.Iza, body: { messageId: first } });
    assert.deepEqual((await waiting()).map(({ messageId, judged, reports, hidden: down }) => [messageId, judged, reports, down]), [[first, undefined, 1, false]]);
  });

  test('what the players reported too is one line, and its writer taking it down leaves it for the moderation', async () => {
    const id = await send('Ala', 'Coś [hate] niemiłego');
    await call('POST', '/api/chat/report', { cookie: cookies.Iza, body: { messageId: id } });
    assert.ok(await soon(() => hidden(id)));
    assert.deepEqual((await waiting()).map(({ judged, reports }) => [judged, reports]), [['obrażanie ludzi', 1]]);
    // Down already, it is not written in the reports twice.
    assert.equal((await all('SELECT COUNT(*) AS count FROM chat_reports WHERE kind IS NOT NULL'))[0].count, 1);
  });

  test('every public channel is read, the comments under "Co nowego?" too, and nothing that not everyone reads', async () => {
    const id = async (name) => (await all('SELECT id FROM characters WHERE name = ?', name))[0].id;
    const { meta } = await run("INSERT INTO guilds (name, name_key, tag, created_at) VALUES ('Dębowa Straż', 'dębowa straż', 'DEBY', 1)");
    await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'leader', 1)", await id('Ala'), meta.last_row_id);
    await run("UPDATE users SET chat_veteran = 1 WHERE login = 'ala'");
    const art = JSON.parse(readFileSync(new URL('../data/news.json', import.meta.url), 'utf8')).arts[0];
    const news = (await call('POST', '/api/author/news', { cookie: cookies.Szef, body: { title: 'Wersja 9', body: '- Mapa.', big: { name: 'Mapa', art, question: 'I jak?' } } })).data.entries[0].id;
    const words = 'Słowa z [hate] w środku';
    const closed = [];
    for (const body of [{ with: await id('Iza') }, { channel: 'guild' }, { channel: 'lead' }, { channel: 'notice' }, { channel: 'veterans' }]) closed.push(await send('Ala', words, body));
    const topic = await call('POST', '/api/guild/forum/topics', { cookie: cookies.Ala, body: { kind: 'talk', title: 'Temat', text: words } });
    assert.equal(topic.status, 201);
    await run('UPDATE chat_messages SET created_at = created_at - 60000');
    const open = [];
    for (const channel of ['trade', 'english', `news:${news}`]) open.push(await send('Ala', words, { channel }));
    for (const one of open) assert.ok(await soon(() => hidden(one)));
    // All the others were sent before these.
    for (const one of closed) assert.equal(await hidden(one), false, String(one));
    assert.equal((await all("SELECT COUNT(*) AS count FROM chat_messages WHERE hidden_at IS NOT NULL"))[0].count, 3);
    assert.deepEqual((await waiting()).map(({ comment }) => comment), [false, false, true]);
  });

  test("the author's and the moderators' messages, a few letters and none are not read", async () => {
    const passed = [await send('Szef', 'Autor cytuje [hate] słowa'), await send('Ola', 'Moderator cytuje [hate] słowa'), await send('Ala', '[hate]'), await send('Ala', '12345 67890 +15')];
    const last = await send('Iza', 'A te słowa [hate] tak');
    assert.ok(await soon(() => hidden(last)));
    for (const one of passed) assert.equal(await hidden(one), false);
  });

  test('the rules of the chat say that it reads', async () => {
    const { chat } = (await call('GET', '/api/content', { cookie: cookies.Ala })).data;
    assert.deepEqual(chat.rules, [...content.chat.texts.rules, content.chat.texts.judged]);
  });

  test('a model tried on the test version: its word, and nothing written', async () => {
    const ask = async (body, cookie = cookies.Ala) => {
      const { status, data } = await call('POST', '/api/test/judge', { cookie, body });
      return [status, data];
    };
    const [status, said] = await ask({ text: 'Coś [erotic] tu jest', model: '@cf/meta/llama-3.1-8b-instruct' });
    assert.equal(status, 200);
    assert.deepEqual([said.word, said.tokensIn, said.tokensOut, Number.isInteger(said.ms)], ['sex', 0, 0, true]);
    assert.equal((await ask({ text: 'Zwykłe słowa' }))[1].word, 'ok');
    for (const text of ['', '   ', 5, undefined, 'x'.repeat(501)]) assert.equal((await ask({ text }))[0], 400, String(text).slice(0, 5));
    assert.equal((await ask({ text: 'Zwykłe słowa', model: 'https://example.com' }))[0], 400);
    assert.equal((await ask({ text: 'Zwykłe słowa', rules: 'Answer ok.' }))[0], 200);
    for (const rules of ['', 5, 'x'.repeat(6001)]) assert.equal((await ask({ text: 'Zwykłe słowa', rules }))[0], 400, String(rules).slice(0, 5));
    assert.equal((await ask({ text: 'Zwykłe słowa' }, null))[0], 401);
    // A trial from outside comes with its key, of which the deployment knows the digest alone.
    const tried = async (key) => (await call('POST', '/api/test/judge', { headers: { 'X-Judge-Trial': key }, body: { text: 'Coś [threat] tu jest' } })).data;
    assert.equal((await tried(TRIAL)).word, 'threat');
    assert.equal((await tried(`${TRIAL}x`)).word, undefined);
    assert.equal((await all('SELECT (SELECT COUNT(*) FROM chat_messages) + (SELECT COUNT(*) FROM chat_reports) + (SELECT COUNT(*) FROM chat_refusals) AS count'))[0].count, 0);
  });
});

describe('where it is off, or cannot answer', () => {
  const { call, db, signUp } = useServer({ ...FLAGS, FAKE_JUDGE: 'on', TUTORIAL_TESTS: '' });
  const { cookies, start, send, texts, soon, hidden } = people({ call, db, signUp });
  beforeEach(start);

  test('nothing is read, the rules say nothing of it, and there is no way to try a model', async () => {
    const id = await send('Ala', 'Coś [hate] o sąsiadach');
    assert.equal(await soon(() => hidden(id)), false);
    assert.deepEqual(await texts('Iza'), ['Coś [hate] o sąsiadach']);
    assert.deepEqual((await call('GET', '/api/content', { cookie: cookies.Ala })).data.chat.rules, content.chat.texts.rules);
    // As on the game itself, whoever asks.
    for (const name of ['Szef', 'Ola', 'Ala']) assert.equal((await call('POST', '/api/test/judge', { cookie: cookies[name], body: { text: 'Zwykłe słowa' } })).status, 404);
  });
});

describe('the answers of a model', () => {
  const asked = [];
  const judged = async (answer, model) => (await askJudge({ AI: { run: async (...what) => (asked.push(what), typeof answer === 'function' ? answer() : answer) } }, 'Zwykłe słowa', model)).word;
  const chat = (text) => ({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 210, completion_tokens: 2 } });

  test('one of the four words counts, however the model wraps it, and nothing else does', async () => {
    for (const [said, word] of [['hate', 'hate'], [' Sex.', 'sex'], ['"threat"', 'threat'], ['**OK**', 'ok'], ['„hate”', 'hate']]) {
      assert.equal(await judged({ response: said }), word, said);
      assert.equal(await judged(chat(said)), word, said);
    }
    for (const said of ['', 'I think it is hate', 'hate or threat', 'no', 'safe', 'hateful', 'ok, but close to hate', '{"word":"hate"}', null, 7, { hate: true }]) assert.equal(await judged({ response: said }), null, String(said));
    for (const answer of [null, undefined, {}, 'hate', { choices: [] }, { output: [] }]) assert.equal(await judged(answer), null);
  });

  test('of a model that thinks aloud only its answer counts, and it is asked its own way', async () => {
    const answer = { output: [{ type: 'reasoning', content: [{ type: 'reasoning_text', text: 'hate' }] }, { type: 'message', content: [{ type: 'output_text', text: 'ok' }] }], usage: { input_tokens: 190, output_tokens: 31 } };
    assert.equal(await judged(answer, '@cf/openai/gpt-oss-20b'), 'ok');
    const [model, question] = asked.at(-1);
    assert.deepEqual([model, question.input, typeof question.instructions], ['@cf/openai/gpt-oss-20b', 'Zwykłe słowa', 'string']);
    // The others get the instruction and the bare text, one message each.
    await judged(chat('ok'));
    const [own, { messages }] = asked.at(-1);
    assert.match(own, /^@cf\//);
    assert.deepEqual([messages.map(({ role }) => role), messages[1].content], [['system', 'user'], 'Zwykłe słowa']);
  });

  // „Róbcie tę kutię” was hidden as erotic (2.01.2027): it knew no such dish.
  test('it is told of the names of the game, every dish by its own', async () => {
    await judged(chat('ok'));
    const [{ content: rules }] = asked.at(-1)[1].messages;
    assert.match(rules, /not slang for something sexual/);
    for (const { name } of content.dishes) assert.ok(rules.includes(name), name);
    // A trial may ask with an instruction of its own.
    await askJudge({ AI: { run: async (...what) => (asked.push(what), chat('ok')) } }, 'Zwykłe słowa', undefined, false, 'Answer ok.');
    assert.equal(asked.at(-1)[1].messages[0].content, 'Answer ok.');
  });

  // In the trial of 28.12.2026 it thought for five seconds, and for two to six of 55 sentences with no word at the end.
  test('Gemma is told not to think aloud, unless a trial lets it; a model without that switch is not', async () => {
    const run = (model, thinking) => askJudge({ AI: { run: async (...what) => (asked.push(what), chat('ok')) } }, 'Zwykłe słowa', model, thinking);
    await run();
    assert.match(asked.at(-1)[0], /gemma-4/);
    assert.deepEqual(asked.at(-1)[1].chat_template_kwargs, { enable_thinking: false });
    await run(undefined, true);
    assert.deepEqual(asked.at(-1)[1].chat_template_kwargs, { enable_thinking: true });
    await run('@cf/mistralai/mistral-small-3.1-24b-instruct');
    assert.equal('chat_template_kwargs' in asked.at(-1)[1], false);
  });

  test('the tokens and the time it took come along; an error is no word, and says what it was', async () => {
    const { word, ms, tokensIn, tokensOut } = await askJudge({ AI: { run: async () => chat('ok') } }, 'Zwykłe słowa');
    assert.deepEqual([word, tokensIn, tokensOut, ms >= 0], ['ok', 210, 2, true]);
    const { error } = console;
    console.error = () => {};
    try {
      const broken = await askJudge({ AI: { run: async () => Promise.reject(new Error('5007: No such model')) } }, 'Zwykłe słowa');
      assert.deepEqual([broken.word, broken.said], [null, '5007: No such model']);
    } finally {
      console.error = error;
    }
    assert.deepEqual((await askJudge({}, 'Zwykłe słowa')).word, null);
  });
});

test('on for the game, since the trials of 28.12.2026, and for the test version', () => {
  const config = settings(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.equal(config.env.test.vars.CHAT_JUDGE, 'on');
  assert.equal(config.vars.CHAT_JUDGE, 'on');
  assert.equal(config.vars.FAKE_JUDGE ?? config.env.test.vars.FAKE_JUDGE, undefined);
});
