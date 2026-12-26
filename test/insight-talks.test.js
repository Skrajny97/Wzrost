// The talks with the author of „Autorski Wgląd” (the author, 26.12.2026;
// src/server/insight-talks.js): who reads, who writes and who sees nothing of
// them, the chat's own rules, silences, reports, hidden players and moderation
// over the posts, one's own post corrected for a while and taken down with a
// line left, a topic the author closes, the marks of what is new, and what a
// character and an account deleted leave behind.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import chat from '../data/chat.json' with { type: 'json' };
import data from '../data/insight-talks.json' with { type: 'json' };
import { readFeatures } from '../src/server/features.js';
import { insightNews } from '../src/server/insight-news.js';
import { answerTopic, listTopics, readTopic } from '../src/server/insight-talks.js';
import { latestNews } from '../src/server/news.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
const MINUTE = 60000;
const { talks: rules } = data;
const VARS = { AUTHOR_LOGINS: 'szef', INSIGHT: 'on', TUTORIAL_TESTS: '', TEST_CLOCK: 'on', ENGLISH: 'on', FAKE_TRANSLATOR: 'on' };

// The accounts of a test and what they do in the talks.
function people({ call, db, signUp }) {
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  // An account with a character; `until`: how long its subscription works, in
  // days from now, null for one that never had it.
  const player = async (login, name, { level = 20, until = 30, accepted = true } = {}) => {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    await run('UPDATE characters SET level = ? WHERE name = ?', level, name);
    if (accepted) await run('UPDATE users SET chat_rules_at = 1 WHERE login = ?', login);
    if (until !== null) await run('INSERT INTO insight_members (user_id, since, paid_until) SELECT id, ?, ? FROM users WHERE login = ?', Date.now() - 40 * DAY, Date.now() + until * DAY, login);
    return cookie;
  };
  const get = (path, cookie, options = {}) => call('GET', path, { cookie, ...options });
  const post = (path, cookie, body = {}, options = {}) => call('POST', path, { cookie, body, ...options });
  // Every post so far as if long ago: no waiting in tests.
  const later = () => run('UPDATE chat_messages SET created_at = created_at - ?', MINUTE);
  const open = async (cookie, title, text = 'Taki mam pomysł.', section = 'ideas') => {
    const { status, data: answer } = await post('/api/insight/topics', cookie, { section, title, text });
    assert.equal(status, 201, JSON.stringify(answer));
    await later();
    return answer.id;
  };
  const say = async (cookie, topic, text) => {
    const { status, data: answer } = await post('/api/insight/posts', cookie, { topic, text });
    assert.equal(status, 201, JSON.stringify(answer));
    await later();
    return answer.posts.at(-1).id;
  };
  const list = async (cookie, section = 'ideas') => (await get(`/api/insight/talks?section=${section}`, cookie)).data;
  const read = async (cookie, id) => (await get(`/api/insight/topic?id=${id}`, cookie)).data;
  const codeOf = async (answer) => (await answer).data.error?.code ?? null;
  const idOf = async (login) => (await all('SELECT id FROM users WHERE login = ?', login))[0].id;
  return { run, all, player, get, post, later, open, say, list, read, codeOf, idOf };
}

describe('Rozmowy z autorem', () => {
  const { server, call, db, signUp } = useServer(VARS);
  const { run, all, player, get, post, later, open, say, list, read, codeOf, idOf } = people({ call, db, signUp });
  let author;
  let one;
  let two;

  // A page in English asks in English.
  const english = async (path, cookie) => (await server.fetch(path, { headers: { Cookie: cookie, 'X-Lang': 'en' } })).json();

  beforeEach(async () => {
    author = await player('szef', 'Szefowa', { until: null });
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    one = await player('pierwszy', 'Radomira');
    two = await player('drugi', 'Mirogniew', { level: 230 });
  });

  test('who has the subscription reads and writes, who had it reads, the author and the moderators do both, and nobody else sees any of it', async () => {
    const id = await open(one, 'Łowienie ryb');
    const lapsed = await player('dawny', 'Dobrawa', { until: -1 });
    const stranger = await player('obcy', 'Sulimir', { until: null });
    const moderator = await player('moder', 'Witomira', { until: null });
    await run("UPDATE users SET chat_moderator = 1 WHERE login = 'moder'");

    for (const path of ['/api/insight/talks', `/api/insight/topic?id=${id}`, '/api/insight/votes']) {
      const { status, data: answer } = await get(path, stranger);
      assert.deepEqual([status, answer.error.code], [403, 'no_insight'], path);
      assert.doesNotMatch(JSON.stringify(answer), /Łowienie|Radomira/);
      assert.equal((await get(path)).status, 401, path);
    }
    assert.equal(await codeOf(post('/api/insight/topics', stranger, { section: 'ideas', title: 'Mój temat', text: 'Coś.' })), 'no_insight');
    assert.equal(await codeOf(post('/api/insight/posts', stranger, { topic: id, text: 'Coś.' })), 'no_insight');

    const seen = await list(lapsed);
    assert.deepEqual(seen.topics.map(({ title, name }) => [title, name]), [['Łowienie ryb', 'Radomira']]);
    assert.deepEqual([seen.me.writes, seen.me.opens], [false, false]);
    assert.deepEqual([(await read(lapsed, id)).me.answers, (await read(one, id)).me.answers], [false, true]);
    assert.equal(await codeOf(post('/api/insight/topics', lapsed, { section: 'ideas', title: 'Mój temat', text: 'Coś.' })), 'insight_over');
    assert.equal(await codeOf(post('/api/insight/posts', lapsed, { topic: id, text: 'Coś.' })), 'insight_over');

    for (const cookie of [author, moderator]) assert.equal((await post('/api/insight/posts', cookie, { topic: id, text: 'Czytam to.' })).status, 201);
    const { posts } = await read(one, id);
    assert.deepEqual(posts.map(({ author: his, name, role, look }) => [his, name, role, look?.classId]), [[true, undefined, undefined, undefined], [undefined, 'Witomira', 'moderator', 'mage']]);
    assert.deepEqual([(await list(author)).me.moderates, (await list(moderator)).me.moderates, (await list(one)).me.moderates], ['admin', 'moderator', null]);
  });

  test("a post goes by the chat's rules: accepted first, no links but the author's, rude words starred, its lines kept, its length and its pace", async () => {
    const fresh = await player('nowy', 'Wszebor', { level: 1, accepted: false });
    assert.equal((await list(fresh)).me.rulesAccepted, false);
    assert.equal(await codeOf(post('/api/insight/topics', fresh, { section: 'ideas', title: 'Mój temat', text: 'Coś.' })), 'rules');
    assert.deepEqual((await post('/api/insight/rules', fresh)).data, { rulesAccepted: true });
    // One yes for both; the chat itself still waits for its own level.
    assert.equal((await list(fresh)).me.rulesAccepted, true);
    const id = await open(fresh, '  Mój   temat ', `  Pierwsza linia, ${chat.words[0]}a.  \n\nDruga linia.\n`);

    const { topic, first } = await read(one, id);
    assert.equal(topic.title, 'Mój temat');
    assert.match(first.text, /^Pierwsza linia, \*+\.\n\nDruga linia\.$/);
    const refused = (cookie, text) => codeOf(post('/api/insight/posts', cookie, { topic: id, text }));
    assert.equal(await refused(one, '  \n '), 'empty');
    assert.equal(await refused(one, 'Zobacz www.przyklad.pl'), 'link');
    assert.equal(await refused(one, 'x'.repeat(rules.post + 1)), 'too_long');
    assert.equal(await refused(author, 'x'.repeat(rules.authorPost + 1)), 'too_long');
    for (const title of ['ab', 'x'.repeat(rules.title.max + 1), null]) assert.equal(await codeOf(post('/api/insight/topics', one, { section: 'ideas', title, text: 'Coś.' })), 'invalid_title', String(title));
    assert.equal(await codeOf(post('/api/insight/topics', one, { section: 'ideas', title: 'Zobacz www.przyklad.pl', text: 'Coś.' })), 'link');

    // One after another, but not the author.
    assert.equal((await post('/api/insight/posts', one, { topic: id, text: 'x'.repeat(rules.post) })).status, 201);
    assert.equal(await refused(one, 'Od razu drugi.'), 'too_fast');
    assert.equal((await post('/api/insight/posts', one, { topic: id, text: 'Po chwili.' }, { now: Date.now() + rules.everySeconds * 1000 + 1000 })).status, 201);
    for (const text of ['Zajrzyj na https://insightrpg.com', 'x'.repeat(rules.post + 1)]) assert.equal((await post('/api/insight/posts', author, { topic: id, text })).status, 201);
    const said = (await read(one, id)).posts.filter((message) => message.author);
    assert.deepEqual(said.map(({ links, text }) => [links === true, text.length > rules.post]), [[true, false], [false, true]]);
  });

  test('nothing of the talks and the votes in the iPhone app, not for one who has the subscription either', async () => {
    const id = await open(one, 'Łowienie ryb');
    const ios = async (path, body) => {
      const headers = { Cookie: one, 'X-Insight-App': 'ios/1', ...(body && { 'Content-Type': 'application/json' }) };
      return (await server.fetch(path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) })).status;
    };
    const asked = [ios('/api/insight/talks'), ios(`/api/insight/topic?id=${id}`), ios('/api/insight/votes'), ios('/api/insight/posts', { topic: id, text: 'Tak.' })];
    assert.deepEqual(await Promise.all(asked), [404, 404, 404, 404]);
    assert.equal((await list(one)).topics.length, 1);
  });

  test('a few topics a day from an account, any number from the author, and only he writes the announcements', async () => {
    for (let count = 0; count < rules.topicsPerDay; count += 1) await open(one, `Pomysł ${count + 1}`);
    assert.equal(await codeOf(post('/api/insight/topics', one, { section: 'ideas', title: 'Jeszcze jeden', text: 'Coś.' })), 'topics_limit');
    // The answers are not held to it, and a day later neither is a topic.
    await open(two, 'Czyjś pomysł');
    assert.equal((await post('/api/insight/topics', one, { section: 'ideas', title: 'Jeszcze jeden', text: 'Coś.' }, { now: Date.now() + DAY + MINUTE })).status, 201);
    for (let count = 0; count <= rules.topicsPerDay; count += 1) assert.equal((await post('/api/insight/topics', author, { section: 'news', title: `Zapowiedź ${count}`, text: 'Coś.' })).status, 201);

    const { topics, me } = await list(one, 'news');
    assert.equal(topics.length, rules.topicsPerDay + 1);
    assert.deepEqual([topics[0].author, topics[0].name, topics[0].look, topics[0].answered, me.opens], [true, undefined, undefined, undefined, false]);
    assert.equal((await list(author, 'news')).me.opens, true);
    assert.equal(await codeOf(post('/api/insight/topics', one, { section: 'news', title: 'Moja zapowiedź', text: 'Coś.' })), 'author_only');
    assert.equal(await codeOf(post('/api/insight/posts', one, { topic: topics[0].id, text: 'Świetnie!' })), 'author_only');
    assert.equal((await post('/api/insight/posts', author, { topic: topics[0].id, text: 'Dopisek.' })).status, 201);
    assert.equal(await codeOf(get('/api/insight/talks?section=inne', one)), 'no_section');
    assert.equal(await codeOf(post('/api/insight/topics', one, { section: 'votes', title: 'Mój temat', text: 'Coś.' })), 'no_section');
  });

  test('the list goes by the newest answer, page after page, each topic once', async () => {
    const at = Date.now() - DAY;
    const total = rules.topicsShown + 3;
    const writer = await idOf('pierwszy');
    const [{ id: characterId }] = await all('SELECT id FROM characters WHERE user_id = ?', writer);
    for (let id = 1; id <= total; id += 1) {
      await run("INSERT INTO insight_topics (id, section, title, user_id, created_at, first_id, last_id, last_at) VALUES (?, 'ideas', ?, ?, ?, ?, ?, ?)", id, `Pomysł ${id}`, writer, at + id, 1000 + id, 1000 + id, at + id);
      await run("INSERT INTO chat_messages (id, channel, user_id, character_id, name, level, class_id, text, created_at) VALUES (?, ?, ?, ?, 'Radomira', 20, 'mage', 'Treść.', ?)", 1000 + id, `insight:${id}`, writer, characterId, at + id);
    }
    await say(two, 2, 'Odkopuję.');
    const first = await list(two);
    assert.deepEqual(first.topics.slice(0, 3).map(({ id, answers }) => [id, answers]), [[2, 1], [total, 0], [total - 1, 0]]);
    assert.equal(first.topics.length, rules.topicsShown);
    const { topics, next } = (await get(`/api/insight/talks?section=ideas&before=${first.next}`, two)).data;
    assert.equal(next, null);
    assert.deepEqual([...first.topics, ...topics].map(({ id }) => id).sort((a, b) => a - b), Array.from({ length: total }, (_, index) => index + 1));

    // The posts of a long topic: the newest first, and the earlier ones on demand.
    for (let index = 0; index < rules.postsShown + 2; index += 1) await say(author, 2, `Odpowiedź ${index}`);
    const topic = await read(two, 2);
    assert.deepEqual([topic.posts.length, topic.earlier, topic.posts.at(-1).text], [rules.postsShown, true, `Odpowiedź ${rules.postsShown + 1}`]);
    const { posts, earlier } = (await get(`/api/insight/topic?id=2&before=${topic.posts[0].id}`, two)).data;
    assert.deepEqual([posts.map(({ text }) => text), earlier], [['Odkopuję.', 'Odpowiedź 0', 'Odpowiedź 1'], false]);
  });

  test("an answer comes back with the others' new ones, and the author's lights the topic for the one who opened it", async () => {
    const id = await open(one, 'Łowienie ryb');
    const newest = (await read(one, id)).first.id;
    await list(two);
    assert.deepEqual((await list(one)).topics.map(({ answered, fresh }) => [answered, fresh]), [[undefined, undefined]]);
    assert.equal((await get('/api/news/latest', one)).data.insight, null);

    await say(two, id, 'Karp i szczupak.');
    await say(author, id, 'Podoba mi się.');
    const { posts } = (await post('/api/insight/posts', one, { topic: id, text: 'Dzięki!', after: newest })).data;
    assert.deepEqual(posts.map(({ text, own, author: his }) => [text, own === true, his === true]), [['Karp i szczupak.', false, false], ['Podoba mi się.', false, true], ['Dzięki!', true, false]]);
    // Written in means read: nothing waits for the one who answered.
    assert.deepEqual((await list(one)).topics.map(({ answers, answered, fresh }) => [answers, answered, fresh]), [[3, true, undefined]]);
    await later();

    await say(author, id, 'Zrobię to w styczniu.');
    assert.equal((await get('/api/news/latest', one)).data.insight, 'answer');
    assert.equal((await list(one)).topics[0].fresh, true);
    const opened = await read(one, id);
    assert.equal(opened.posts.findIndex((message) => message.id > opened.seen), 3);
    assert.equal((await get('/api/news/latest', one)).data.insight, null);
    assert.equal((await list(one)).topics[0].fresh, undefined);
    // Who only answered there has no such dot, and the topic waits on its list.
    assert.notEqual((await get('/api/news/latest', two)).data.insight, 'answer');
    assert.equal((await list(two)).topics[0].fresh, true);
  });

  test('the squares of the subscription count the new answers of the others and the open votes, up to a limit', async () => {
    const now = Date.now();
    const id = await idOf('pierwszy');
    const news = async () => insightNews(await db(), id, now);
    assert.deepEqual(await news(), { answers: 0, votes: 0, talks: false, toVote: false });

    const topic = await open(two, 'Łowienie ryb');
    await say(two, topic, 'Zanim ktoś zajrzał.');
    await list(one);
    assert.deepEqual(await news(), { answers: 0, votes: 0, talks: false, toVote: false });
    // New: two of the others' answers, not the topic itself nor one's own words.
    await open(two, 'Drugi pomysł');
    await say(two, topic, 'Karp.');
    await say(one, topic, 'Szczupak.');
    await say(author, topic, 'Obie.');
    // One's own answer means the topic was read up to there.
    assert.deepEqual(await news(), { answers: 1, votes: 0, talks: true, toVote: false });
    await read(one, topic);
    assert.deepEqual(await news(), { answers: 0, votes: 0, talks: true, toVote: false });
    await list(one);
    assert.deepEqual(await news(), { answers: 0, votes: 0, talks: false, toVote: false });

    for (const [name, ends] of [['Trwa', now + DAY], ['Trwa też', now + DAY], ['Skończone', now - DAY]]) {
      await run("INSERT INTO insight_votes (title, words, scene, choices, created_at, ends_at) VALUES (?, '', 'art/places/arena', '[]', ?, ?)", name, now - 2 * DAY, ends);
    }
    assert.deepEqual(await news(), { answers: 0, votes: 2, talks: false, toVote: true });
    await run('INSERT INTO insight_ballots (vote_id, user_id, choice, voted_at) SELECT id, ?, 0, ? FROM insight_votes', id, now);
    assert.deepEqual(await news(), { answers: 0, votes: 2, talks: false, toVote: false });
    // A post the account does not see is not counted.
    const last = await say(two, topic, 'Jeszcze jedno.');
    assert.equal((await news()).answers, 1);
    await run('UPDATE chat_messages SET hidden_at = ? WHERE id = ?', now, last);
    assert.equal((await news()).answers, 0);

    const writer = await idOf('drugi');
    const [{ id: characterId }] = await all('SELECT id FROM characters WHERE user_id = ?', writer);
    for (let count = 0; count < 4; count += 1) {
      await run(
        `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at)
         WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 30) SELECT ?, ?, ?, 'Mirogniew', 20, 'mage', 'Wpis.', ? FROM n`,
        `insight:${topic}`, writer, characterId, now,
      );
    }
    await run('UPDATE insight_topics SET last_id = (SELECT MAX(id) FROM chat_messages) WHERE id = ?', topic);
    assert.equal((await news()).answers, rules.newsMost);
  });

  test("a dot for a new vote and a new announcement goes to those whose subscription works, and one for new posts to the author", async () => {
    const lapsed = await player('dawny', 'Dobrawa', { until: -1 });
    const waits = async (cookie) => (await get('/api/news/latest', cookie)).data.insight;
    for (const cookie of [one, lapsed, author]) await list(cookie);
    await open(author, 'Co robię w styczniu', 'Zaczynam od Stawu Midasa.', 'news');
    assert.deepEqual([await waits(one), await waits(lapsed), await waits(author)], ['news', null, null]);
    assert.deepEqual((await list(one)).waits, { ideas: false, news: true, votes: false });
    assert.deepEqual((await list(one, 'news')).topics.map(({ fresh }) => fresh), [true]);
    assert.equal(await waits(one), null);
    await open(two, 'Czyjś pomysł');
    assert.deepEqual([await waits(one), await waits(author)], [null, 'ideas']);
    await list(author);
    assert.equal(await waits(author), null);
  });

  test("one's own post is corrected for a while, an opening one with its title, the author's always, and never one under a report", async () => {
    const id = await open(one, 'Łowienie ryb', 'Staw stoi w obozie.');
    const { first } = await read(one, id);
    assert.deepEqual([first.own, first.editable, first.edited], [true, true, undefined]);
    assert.equal((await read(two, id)).first.own, undefined);
    const edit = (cookie, body, options) => post('/api/insight/posts/edit', cookie, body, options);

    assert.equal(await codeOf(edit(one, { post: first.id, text: 'Lepiej.' })), 'invalid_title');
    assert.equal(await codeOf(edit(one, { post: first.id, title: 'Ryby', text: 'www.przyklad.pl' })), 'link');
    assert.deepEqual((await edit(one, { post: first.id, title: 'Ryby w Stawie Midasa', text: 'Staw stoi w Obozie.' })).data, { id: first.id, text: 'Staw stoi w Obozie.', title: 'Ryby w Stawie Midasa', edited: true });
    const after = await read(two, id);
    assert.deepEqual([after.topic.title, after.first.text, after.first.edited], ['Ryby w Stawie Midasa', 'Staw stoi w Obozie.', true]);
    assert.equal(await codeOf(edit(two, { post: first.id, title: 'Cudze', text: 'Cudze.' })), 'not_own');

    const answer = await say(one, id, 'I karp.');
    assert.equal((await edit(one, { post: answer, text: 'I złoty karp.' })).status, 200);
    const late = { now: Date.now() + rules.editMinutes * MINUTE };
    assert.equal(await codeOf(edit(one, { post: answer, text: 'Za późno.' }, late)), 'too_late');
    assert.equal((await get(`/api/insight/topic?id=${id}`, one, late)).data.posts[0].editable, undefined);
    const his = await say(author, id, 'Podoba mi sie.');
    assert.equal((await edit(author, { post: his, text: 'Podoba mi się.' }, { now: Date.now() + 2 * DAY })).status, 200);

    // The moderation reads the words that were reported.
    await post('/api/insight/posts/report', two, { post: answer });
    assert.equal(await codeOf(edit(one, { post: answer, text: 'Niewinne słowa.' })), 'reported');
    assert.equal((await read(two, id)).posts[0].text, 'I złoty karp.');
  });

  test("one's own post taken down leaves a line without a name or a word of it; an opening one without answers takes its topic along", async () => {
    const id = await open(one, 'Łowienie ryb', 'Staw stoi w Obozie.');
    const { first } = await read(one, id);
    const answer = await say(two, id, 'Karp i szczupak.');
    assert.equal(await codeOf(post('/api/insight/posts/delete', one, { post: answer })), 'not_own');
    assert.deepEqual((await post('/api/insight/posts/delete', two, { post: answer })).data, { post: { id: answer, gone: 'removed' }, topicGone: false });
    assert.deepEqual((await read(one, id)).posts, [{ id: answer, gone: 'removed' }]);
    assert.equal(await codeOf(post('/api/insight/posts/delete', two, { post: answer })), 'no_post');
    assert.equal(await codeOf(post('/api/insight/posts/edit', two, { post: answer, text: 'Wracam.' })), 'no_post');

    // With answers under it the topic stays, with its title; also a silenced or
    // a former subscriber takes his own down.
    await run("UPDATE insight_members SET paid_until = 1 WHERE user_id = (SELECT id FROM users WHERE login = 'pierwszy')");
    assert.equal((await post('/api/insight/posts/delete', one, { post: first.id })).data.topicGone, false);
    const left = await read(two, id);
    assert.deepEqual([left.topic.title, left.first], ['Łowienie ryb', { id: first.id, gone: 'removed' }]);

    const alone = await open(two, 'Sam jeden');
    const { first: only } = await read(two, alone);
    assert.equal((await post('/api/insight/posts/delete', two, { post: only.id })).data.topicGone, true);
    assert.equal(await codeOf(get(`/api/insight/topic?id=${alone}`, two)), 'no_topic');
    assert.deepEqual((await list(two)).topics.map(({ id: left_ }) => left_), [id]);

    // The author's answer taken back is no answer of his.
    const his = await say(author, id, 'Zrobię to.');
    assert.equal((await list(two)).topics[0].answered, true);
    await post('/api/insight/posts/delete', author, { post: his });
    assert.equal((await list(two)).topics[0].answered, undefined);
  });

  test('the author closes a topic to everyone else, and opens it again', async () => {
    const id = await open(one, 'Łowienie ryb');
    assert.equal(await codeOf(post('/api/insight/topics/close', one, { topic: id, closed: true })), 'not_found');
    assert.deepEqual((await post('/api/insight/topics/close', author, { topic: id, closed: true })).data, { closed: true });
    assert.equal(await codeOf(post('/api/insight/posts', one, { topic: id, text: 'Jeszcze coś.' })), 'closed');
    assert.equal((await list(two)).topics[0].closed, true);
    assert.deepEqual([(await read(one, id)).me.answers, (await read(author, id)).me.answers], [false, true]);
    await say(author, id, 'Zrobione, zamykam.');
    assert.equal((await post('/api/insight/topics/close', author, { topic: id, closed: false })).data.closed, false);
    await say(one, id, 'Dziękuję!');
    assert.equal(await codeOf(post('/api/insight/topics/close', author, { topic: 999, closed: true })), 'no_topic');
  });

  test("reports come to the chat's own list, enough of them take a post down until the decision, and an opening one its whole topic", async () => {
    const id = await open(one, 'Łowienie ryb', 'Staw stoi w Obozie.');
    const { first } = await read(one, id);
    const answer = await say(two, id, 'Brzydka odpowiedź.');
    const moderator = await player('moder', 'Witomira', { until: null });
    await run("UPDATE users SET chat_moderator = 1 WHERE login = 'moder'");
    const reports = async () => (await get('/api/chat/reports', moderator)).data.reports.map(({ text, topic, opening, hidden, name }) => [text, topic, opening, hidden, name]);
    const decide = (messageId, action) => post('/api/chat/moderate', moderator, { messageId, action });
    const crowd = [one];
    for (const [login, name] of [['trzeci', 'Dobrawa'], ['czwarty', 'Sulimir'], ['piaty', 'Bogna']].slice(0, chat.rules.hideAfterReports)) crowd.push(await player(login, name));

    assert.equal(await codeOf(post('/api/insight/posts/report', two, { post: answer })), 'own');
    assert.match((await post('/api/insight/posts/report', one, { post: answer })).data.text, /^Zgłoszono/);
    // Twice from one account is once.
    await post('/api/insight/posts/report', one, { post: answer });
    assert.deepEqual(await reports(), [['Brzydka odpowiedź.', 'Łowienie ryb', false, false, 'Mirogniew']]);
    for (const cookie of crowd.slice(1, chat.rules.hideAfterReports)) await post('/api/insight/posts/report', cookie, { post: answer });
    assert.deepEqual((await read(two, id)).posts, [{ id: answer, gone: 'waits' }]);
    assert.equal((await reports())[0][3], true);
    await decide(answer, 'keep');
    assert.deepEqual([(await read(two, id)).posts[0].text, await reports()], ['Brzydka odpowiedź.', []]);
    await decide(answer, 'hide');
    assert.deepEqual((await read(two, id)).posts, [{ id: answer, gone: 'removed' }]);

    // The opening post: its title goes with it, as it is its writer's too.
    for (const cookie of [two, ...crowd.slice(1)].slice(0, chat.rules.hideAfterReports)) await post('/api/insight/posts/report', cookie, { post: first.id });
    assert.deepEqual([(await list(two)).topics, await codeOf(get(`/api/insight/topic?id=${id}`, two)), await codeOf(post('/api/insight/posts', two, { topic: id, text: 'Halo?' }))], [[], 'no_topic', 'no_topic']);
    assert.deepEqual(await reports(), [['Staw stoi w Obozie.', 'Łowienie ryb', true, true, 'Radomira']]);
    await decide(first.id, 'keep');
    assert.equal((await list(two)).topics.length, 1);
    await decide(first.id, 'hide');
    assert.equal((await list(two)).topics.length, 0);

    // The author is neither reported nor hidden here.
    const news = await open(author, 'Co robię w styczniu', 'Zaczynam od Stawu.', 'news');
    const { first: his } = await read(one, news);
    for (const what of ['report', 'hide']) assert.equal(await codeOf(post(`/api/insight/posts/${what}`, one, { post: his.id })), 'author');
  });

  test('a silence of the chat holds here, given from here too; one silenced still reads', async () => {
    const id = await open(one, 'Łowienie ryb');
    const answer = await say(two, id, 'Brzydka odpowiedź.');
    assert.equal((await post('/api/chat/moderate', author, { messageId: answer, action: 'muteDay' })).status, 200);
    const quiet = await read(two, id);
    assert.ok(quiet.me.mutedUntil > Date.now() + DAY - MINUTE);
    for (const answered of [post('/api/insight/posts', two, { topic: id, text: 'Halo?' }), post('/api/insight/topics', two, { section: 'ideas', title: 'Nowy temat', text: 'Coś.' }), post('/api/insight/posts/edit', two, { post: answer, text: 'Grzeczna.' }), post('/api/chat', two, { channel: 'global', text: 'Halo?' })]) {
      assert.equal(await codeOf(answered), 'muted');
    }
    assert.equal((await post('/api/insight/posts/delete', two, { post: answer })).status, 200);
    // A moderator decides on no post of another one's, nor of the author.
    const [first, second] = [await player('moder', 'Witomira', { until: null }), await player('druga', 'Dobrawa', { until: null })];
    await run("UPDATE users SET chat_moderator = 1 WHERE login IN ('moder', 'druga')");
    const theirs = await say(second, id, 'Wpis moderatorki.');
    const his = await say(author, id, 'Wpis autora.');
    for (const messageId of [theirs, his]) assert.equal((await post('/api/chat/moderate', first, { messageId, action: 'hide' })).status, 403);
  });

  test("a hidden player is hidden in the chat and here alike, and shows again from the chat's settings; the author never hides", async () => {
    const id = await open(two, 'Cudzy temat', 'Cudze słowa.');
    const mine = await open(one, 'Mój temat');
    const theirs = await say(two, mine, 'Cudza odpowiedź.');
    await say(author, id, 'Słowa autora.');
    await list(one);
    assert.deepEqual((await post('/api/insight/posts/hide', one, { post: theirs })).data, { hidden: 'Mirogniew' });
    assert.deepEqual((await list(one)).topics.map(({ title }) => title), ['Mój temat']);
    assert.deepEqual((await read(one, mine)).posts, []);
    const hidden = await read(one, id);
    assert.deepEqual([hidden.first.gone, hidden.first.text, hidden.posts.map(({ text }) => text)], ['hidden', undefined, ['Słowa autora.']]);
    // Nothing of a hidden player lights anything.
    await say(two, mine, 'Jeszcze jedna.');
    assert.deepEqual([(await list(one)).topics[0].fresh, (await list(one)).waits.ideas, (await get('/api/news/latest', one)).data.insight], [undefined, false, null]);
    assert.equal((await insightNews(await db(), await idOf('pierwszy'), Date.now())).answers, 0);
    assert.deepEqual((await list(two)).topics.length, 2);

    const { blocked } = (await get('/api/chat?channel=global', one)).data;
    assert.deepEqual(blocked.map(({ name }) => name), ['Mirogniew']);
    await post('/api/chat/unblock', one, { id: blocked[0].id });
    assert.deepEqual((await list(one)).topics.map(({ title }) => title).sort(), ['Cudzy temat', 'Mój temat']);

    // One who hid the author in the chat still reads him here.
    await run("INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) SELECT (SELECT id FROM users WHERE login = 'pierwszy'), id, 'Szefowa', 1 FROM users WHERE login = 'szef'");
    assert.deepEqual((await read(one, id)).posts.map(({ text }) => text), ['Słowa autora.']);
  });

  test("the chat's own ways lead to no post here, but the translation for those who read the talks", async () => {
    const id = await open(one, 'Fishing in the pond', 'The pond stands in the camp and we would like to fish in it.');
    const { first } = await read(two, id);
    const stranger = await player('obcy', 'Sulimir', { until: null });
    assert.equal((await get(`/api/chat?channel=insight:${id}`, two)).status, 404);
    assert.equal((await post('/api/chat', two, { channel: `insight:${id}`, text: 'Bokiem.' })).status, 404);
    for (const [path, body] of [['/api/chat/report', {}], ['/api/chat/block', {}], ['/api/chat/delete', {}]]) assert.equal(await codeOf(post(path, two, { messageId: first.id, ...body })), 'no_message', path);
    assert.equal(first.language, 'en');
    const translate = (cookie) => post('/api/chat/translate', cookie, { id: first.id });
    assert.equal((await translate(two)).data.text, `[en→pl] ${first.text}`);
    assert.equal(await codeOf(translate(stranger)), 'no_message');
  });

  test('an announcement is in English for one who plays in it, and stays so once corrected; a player’s own words are as written', async () => {
    const id = await open(author, 'Co robię w styczniu', 'Zaczynam od Stawu.\n\nPotem Skrzynia Konta.', 'news');
    const idea = await open(one, 'Łowienie ryb', 'Staw stoi w Obozie.');
    const listed = await english('/api/insight/talks?section=news', two);
    assert.deepEqual(listed.topics.map(({ title }) => title), ['[pl→en] Co robię w styczniu']);
    const { topic, first } = await english(`/api/insight/topic?id=${id}`, two);
    assert.deepEqual([topic.title, first.text, first.language], ['[pl→en] Co robię w styczniu', '[pl→en] Zaczynam od Stawu.\n\n[pl→en] Potem Skrzynia Konta.', 'en']);
    assert.equal((await read(two, id)).first.text, 'Zaczynam od Stawu.\n\nPotem Skrzynia Konta.');
    await post('/api/insight/posts/edit', author, { post: first.id, title: 'Co robię zimą', text: 'Zaczynam od Skrzyni.' });
    const after = await english(`/api/insight/topic?id=${id}`, two);
    assert.deepEqual([after.topic.title, after.first.text], ['[pl→en] Co robię zimą', '[pl→en] Zaczynam od Skrzyni.']);
    const theirs = await english(`/api/insight/topic?id=${idea}`, two);
    assert.deepEqual([theirs.topic.title, theirs.first.text, theirs.first.language], ['Łowienie ryb', 'Staw stoi w Obozie.', 'pl']);
  });

  test('a character deleted takes its posts along, and its topic with answers stays as nobody’s', async () => {
    const id = await open(one, 'Łowienie ryb', 'Staw stoi w Obozie.');
    await say(one, id, 'Sama sobie odpowiem.');
    await say(two, id, 'Karp i szczupak.');
    const alone = await open(one, 'Sam jeden');
    assert.equal((await call('DELETE', '/api/character', { cookie: one })).status, 200);

    const seen = await list(two);
    assert.deepEqual(seen.topics.map(({ id: left, title, name, look, author: his, answers }) => [left, title, name, look, his, answers]), [[id, 'Łowienie ryb', undefined, undefined, undefined, 1]]);
    const topic = await read(two, id);
    assert.deepEqual([topic.first.gone, topic.posts.map(({ text }) => text)], ['removed', ['Karp i szczupak.']]);
    assert.doesNotMatch(JSON.stringify([seen, topic]), /Radomira/);
    assert.equal(await codeOf(get(`/api/insight/topic?id=${alone}`, two)), 'no_topic');
    assert.deepEqual(await all("SELECT id FROM chat_messages WHERE name = 'Radomira'"), []);
  });

  test('an account deleted takes its posts, its marks and its ballots along', async () => {
    const id = await open(two, 'Łowienie ryb');
    await say(one, id, 'Karp i szczupak.');
    const answered = await open(one, 'Mój temat');
    await say(author, answered, 'Dobry pomysł.');
    await open(one, 'Sam jeden');
    await list(one);
    await read(one, id);
    await run("INSERT INTO insight_votes (title, words, scene, choices, created_at, ends_at) VALUES ('Ryby', '', 'art/places/arena', '[]', 1, ?)", Date.now() + DAY);
    await run("INSERT INTO insight_ballots (vote_id, user_id, choice, voted_at) SELECT 1, id, 0, 1 FROM users WHERE login IN ('pierwszy', 'drugi')");
    const user = await idOf('pierwszy');
    assert.equal((await call('DELETE', '/api/me', { cookie: one, body: { login: 'pierwszy' } })).status, 200);

    assert.deepEqual((await list(two)).topics.map(({ title, name, answers, answered: his }) => [title, name, answers, his]), [['Mój temat', undefined, 1, true], ['Łowienie ryb', 'Mirogniew', 0, undefined]]);
    assert.deepEqual((await read(two, id)).posts, []);
    for (const table of ['insight_reads', 'insight_looks', 'insight_ballots', 'insight_topics', 'chat_messages', 'insight_members']) assert.deepEqual((await all(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id = ?`, user))[0].count, 0, table);
    assert.equal((await all('SELECT COUNT(*) AS count FROM insight_ballots'))[0].count, 1);
  });

  test('a page of the list and a topic read few rows, however long the chat and the talks are', async () => {
    const d = await db();
    const writer = await idOf('drugi');
    const [{ id: characterId }] = await all('SELECT id FROM characters WHERE user_id = ?', writer);
    // Three hundred topics with ten posts each, and as many messages of the chat.
    await run(
      `INSERT INTO chat_messages (id, channel, user_id, character_id, name, level, class_id, text, created_at)
       WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 6000)
       SELECT i, CASE WHEN i <= 3000 THEN 'global' ELSE 'insight:' || (i % 300 + 1) END, ?1, ?2, 'Mirogniew', 20, 'mage', 'Wpis.', i FROM n`,
      writer, characterId,
    );
    await run(
      `INSERT INTO insight_topics (id, section, title, user_id, created_at, first_id, answers, last_id, last_at)
       SELECT CAST(substr(channel, 9) AS INTEGER), 'ideas', 'Pomysł', ?, 1, MIN(id), COUNT(*) - 1, MAX(id), MAX(created_at) FROM chat_messages WHERE channel LIKE 'insight:%' GROUP BY channel`,
      writer,
    );
    await list(one);
    await run('UPDATE insight_looks SET ideas = 0, since = 0');
    readFeatures(VARS);
    // A request by the game's own code here, with the rows its questions read
    // and how many times in a row it waited for the database.
    const spent = {};
    const ask = async (what, way, path, body, cookie = one) => {
      let rows = 0;
      const { DB, count } = rounds({
        prepare: (sql) => counting(d.prepare(sql)),
        batch: async (list) => (await d.batch(list.map((statement) => statement.raw))).map(added),
      });
      const added = (result) => ((rows += result.meta.rows_read), result);
      const counting = (raw) => ({ raw, bind: (...values) => counting(raw.bind(...values)), all: async () => added(await raw.all()), run: async () => added(await raw.run()), first: async () => added(await raw.all()).results[0] ?? null });
      const request = new Request(`https://insightrpg.com${path}`, { method: body ? 'POST' : 'GET', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
      const answer = await way({ env: { ...VARS, DB }, request, now: Date.now() });
      spent[what] = { rows, waits: count() };
      return JSON.parse(await answer.text());
    };
    const listed = await ask('list', listTopics, '/api/insight/talks?section=ideas');
    assert.deepEqual([listed.topics.length, listed.topics[0].fresh, listed.topics[0].answers], [rules.topicsShown, true, 9]);
    const [{ id }] = listed.topics;
    assert.equal((await ask('topic', readTopic, `/api/insight/topic?id=${id}`)).posts.length, 9);
    assert.equal((await ask('answer', answerTopic, '/api/insight/posts', { topic: id, text: 'Odpowiedź.', after: 0 })).posts.length, 11);
    const stranger = await player('obcy', 'Sulimir', { until: null });
    assert.equal((await ask('dot of a stranger', latestNews, '/api/news/latest', null, stranger)).insight, null);
    const most = { list: 220, topic: 100, answer: 110, 'dot of a stranger': 12 };
    for (const [what, { rows, waits }] of Object.entries(spent)) assert.ok(rows <= most[what] && waits <= 5, `${what}: ${rows} rows, ${waits} in a row`);
  });
});

describe('Rozmowy z autorem wyłączone (INSIGHT)', () => {
  const { call, db, signUp } = useServer({ ...VARS, INSIGHT: '' });
  const { run, player, get, post, codeOf } = people({ call, db, signUp });

  test('nothing answers, not even to the author, and nothing is told with the news', async () => {
    const author = await player('szef', 'Szefowa');
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    for (const path of ['/api/insight/talks', '/api/insight/topic?id=1', '/api/insight/votes', '/api/insight/vote?id=1']) assert.deepEqual([(await get(path, author)).status, await codeOf(get(path, author))], [404, 'not_found'], path);
    for (const path of ['topics', 'topics/close', 'posts', 'posts/edit', 'posts/delete', 'posts/report', 'posts/hide', 'rules', 'vote', 'votes', 'votes/edit', 'votes/end', 'votes/delete']) assert.equal((await post(`/api/insight/${path}`, author, {})).status, 404, path);
    assert.equal('insight' in (await get('/api/news/latest', author)).data, false);
  });
});
