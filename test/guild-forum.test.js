// The guild's Forum (DECISIONS.md, „Forum gildii”; src/server/guild-forum.js,
// guild-topics.js): who reads, who writes and who leads it, the chat's own rules,
// silences, reports, hidden players and moderation over its posts, the announcements
// of the guild's page as topics, once and without losing one, what is new to whom,
// two hands at once, and what a member who leaves, a character or an account deleted
// and a guild that ends leave behind. All names are made up.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import chat from '../data/chat.json' with { type: 'json' };
import guilds from '../data/guilds.json' with { type: 'json' };
import { readFeatures } from '../src/server/features.js';
import { answerForum, closeForumTopic, deleteForumPost, editForumPost, listForum, openForumTopic, pinForumTopic, readForumTopic } from '../src/server/guild-forum.js';
import { forumTodo } from '../src/server/guild-topics.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';
import { useTwoServers } from './helpers/two-servers.js';

const DAY = 24 * 3600000;
const MINUTE = 60000;
const { forum: rules } = guilds;
const VARS = { AUTHOR_LOGINS: 'szef', GUILD_BOARD: 'on', GUILD_FORUM: 'on', TUTORIAL_TESTS: '', TEST_CLOCK: 'on', ENGLISH: 'on', FAKE_TRANSLATOR: 'on' };
const FORUM = '/api/guild/forum';

// The guilds of a test and what their members do in the Forum.
function people({ call, db, signUp }) {
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const get = (path, cookie, options = {}) => call('GET', path, { cookie, ...options });
  const post = (path, cookie, body = {}, options = {}) => call('POST', path, { cookie, body, ...options });
  const player = async (login, name, { level = 30, accepted = true } = {}) => {
    const { cookie } = await signUp(login);
    await post('/api/character', cookie, { name, classId: 'mage', appearance: 'female' });
    await run('UPDATE characters SET level = ? WHERE name = ?', level, name);
    if (accepted) await run('UPDATE users SET chat_rules_at = 1 WHERE login = ?', login);
    return cookie;
  };
  const characterId = async (name) => (await all('SELECT id FROM characters WHERE name = ?', name))[0].id;
  // A guild with its people, the first of them its leader: [name, role, joined].
  const guild = async (name, tag, members) => {
    const { meta } = await run('INSERT INTO guilds (name, name_key, tag, created_at) VALUES (?, ?, ?, 1)', name, name.toLowerCase(), tag);
    for (const [who, role, joined = 1] of members) await run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, ?)', await characterId(who), meta.last_row_id, role, joined);
    return meta.last_row_id;
  };
  // Every message so far as if a minute ago: no waiting in tests.
  const later = () => run('UPDATE chat_messages SET created_at = created_at - ?', MINUTE);
  const open = async (cookie, title, text = 'Kto chętny?', kind = 'talk') => {
    const { status, data } = await post(`${FORUM}/topics`, cookie, { kind, title, text });
    assert.equal(status, 201, JSON.stringify(data));
    await later();
    return data.id;
  };
  const say = async (cookie, topic, text) => {
    const { status, data } = await post(`${FORUM}/posts`, cookie, { topic, text });
    assert.equal(status, 201, JSON.stringify(data));
    await later();
    return data.posts.at(-1).id;
  };
  // An announcement written on the guild's page.
  const announce = async (cookie, text) => {
    const { status, data } = await post('/api/chat', cookie, { channel: 'notice', text });
    assert.equal(status, 201, JSON.stringify(data));
    await later();
    return data.message.id;
  };
  const list = async (cookie, query = '') => (await get(`${FORUM}${query}`, cookie)).data;
  const titles = async (cookie, query) => (await list(cookie, query)).topics.map(({ title }) => title);
  const read = async (cookie, id) => (await get(`${FORUM}/topic?id=${id}`, cookie)).data;
  const board = async (cookie) => (await get('/api/chat?channel=notice', cookie)).data.messages;
  const waits = async (cookie) => (await get('/api/guild/todo', cookie)).data.todo.forum;
  const codeOf = async (answer) => (await answer).data.error?.code ?? null;
  return { run, all, get, post, player, characterId, guild, later, open, say, announce, list, titles, read, board, waits, codeOf };
}

describe('Forum gildii', () => {
  const { server, call, db, signUp } = useServer(VARS);
  const { run, all, get, post, player, characterId, guild, later, open, say, announce, list, titles, read, board, waits, codeOf } = people({ call, db, signUp });
  let guildId;
  let leader;
  let deputy;
  let member;
  let friend;

  beforeEach(async () => {
    leader = await player('lider', 'Mirogniew');
    deputy = await player('zastepca', 'Radomira');
    member = await player('czlonek', 'Sulimir');
    friend = await player('druga', 'Dobrawa');
    guildId = await guild('Leśni Bracia', 'LB', [['Mirogniew', 'leader'], ['Radomira', 'deputy'], ['Sulimir', 'member'], ['Dobrawa', 'member']]);
  });

  test('only the members of a guild see its Forum, and each guild has its own', async () => {
    const id = await open(member, 'Kto idzie dziś na bossa?', 'Ruszam o dwudziestej.');
    const stranger = await player('obcy', 'Witomira');
    const other = await player('inny', 'Wszebor');
    await guild('Wilcza Sfora', 'WS', [['Wszebor', 'leader']]);
    for (const path of [FORUM, `${FORUM}/topic?id=${id}`]) {
      const answer = await get(path, stranger);
      assert.deepEqual([answer.status, answer.data.error.code], [403, 'no_guild'], path);
      assert.doesNotMatch(JSON.stringify(answer.data), /bossa|Sulimir/);
      assert.equal((await get(path)).status, 401, path);
    }
    assert.deepEqual(await titles(other), []);
    assert.equal(await codeOf(get(`${FORUM}/topic?id=${id}`, other)), 'no_topic');
    const { first } = await read(member, id);
    // Nor may the leader of another guild do anything with it, nor anyone outside.
    for (const [path, body] of [['posts', { topic: id, text: 'Ja też.' }], ['posts/edit', { post: first.id, text: 'Inaczej.', title: 'Inny' }], ['posts/delete', { post: first.id }], ['topics/delete', { topic: id }], ['topics/pin', { topic: id }], ['topics/close', { topic: id }]]) {
      assert.match(await codeOf(post(`${FORUM}/${path}`, other, body)), /^no_(topic|post)$/, path);
      assert.equal(await codeOf(post(`${FORUM}/${path}`, stranger, body)), 'no_guild', path);
    }
    for (const path of ['/api/chat/report', '/api/chat/block']) for (const cookie of [other, stranger]) assert.equal(await codeOf(post(path, cookie, { messageId: first.id })), 'no_message', path);
    for (const cookie of [other, stranger]) assert.equal(await codeOf(post('/api/chat/translate', cookie, { id: first.id })), 'no_message');
    // The chat's own channels lead to no post of it.
    assert.equal((await get(`/api/chat?channel=forum:${id}`, member)).status, 404);
    assert.equal((await post('/api/chat', member, { channel: `forum:${id}`, text: 'Bokiem.' })).status, 404);
    assert.equal(await codeOf(post('/api/chat/delete', member, { messageId: first.id })), 'no_message');
    assert.equal((await read(member, id)).first.text, 'Ruszam o dwudziestej.');
  });

  test('a topic as the list and its page have it: who began it with its bust, its rank, how many answered and when', async () => {
    const id = await open(deputy, 'Kowadło od poziomu 30', 'Zbierz najpierw materiały.\n\nPotem idź do kowala.', 'guide');
    await say(member, id, 'Dzięki, przydało się.');
    const { topics, next, me } = await list(friend);
    assert.equal(next, null);
    assert.deepEqual(me, { leads: false, links: false, moderates: null, rulesAccepted: true, mutedUntil: null, title: rules.title, post: rules.post });
    assert.deepEqual([topics[0].id, topics[0].kind, topics[0].title, topics[0].name, topics[0].look.classId, topics[0].answers, topics[0].fresh], [id, 'guide', 'Kowadło od poziomu 30', 'Radomira', 'mage', 1, true]);
    const { topic, first, posts, earlier, seen, me: reader } = await read(leader, id);
    assert.deepEqual(topic, { id, kind: 'guide', title: 'Kowadło od poziomu 30', titled: true });
    assert.deepEqual([first.name, first.role, first.text, first.own, first.language], ['Radomira', 'deputy', 'Zbierz najpierw materiały.\n\nPotem idź do kowala.', undefined, 'pl']);
    assert.deepEqual(posts.map(({ name, role, text }) => [name, role, text]), [['Sulimir', undefined, 'Dzięki, przydało się.']]);
    assert.deepEqual([earlier, seen, reader.leads, reader.links], [null, null, true, true]);
    assert.equal((await read(member, id)).posts[0].own, true);

    // One in the other language is translated by the chat's own way.
    const foreign = await open(member, 'Tonight’s boss', 'Who will go with me to the boss tonight?');
    const { first: opening } = await read(friend, foreign);
    assert.equal(opening.language, 'en');
    assert.equal((await post('/api/chat/translate', friend, { id: opening.id })).data.text, `[en→pl] ${opening.text}`);
    // Corrected, the old words' translation goes.
    await post(`${FORUM}/posts/edit`, member, { post: opening.id, title: 'Tonight’s boss', text: 'Who will come with me to the boss today?' });
    assert.equal((await post('/api/chat/translate', friend, { id: opening.id })).data.text, '[en→pl] Who will come with me to the boss today?');
  });

  test('what may be written: its kind, title, length, words and links, by the chat’s own rules', async () => {
    const make = (cookie, body) => codeOf(post(`${FORUM}/topics`, cookie, { kind: 'talk', title: 'Mój temat', text: 'Coś.', ...body }));
    assert.equal(await make(member, { kind: 'news' }), 'invalid_kind');
    assert.equal(await make(member, { kind: 'notice' }), 'no_lead');
    for (const title of ['ab', 'x'.repeat(rules.title.max + 1), null, ' a ']) assert.equal(await make(member, { title }), 'invalid_title', String(title));
    assert.equal(await make(leader, { title: 'Zobacz https://insightrpg.com' }), 'link');
    assert.equal(await make(member, { text: ' \n ' }), 'empty');
    assert.equal(await make(member, { text: 'x'.repeat(rules.post + 1) }), 'too_long');
    const refused = await post(`${FORUM}/topics`, member, { kind: 'guide', title: 'Mój temat', text: 'Zobacz www.przyklad.pl' });
    assert.deepEqual([refused.status, refused.data.error.message], [400, 'Linki na Forum dodają tylko lider i zastępcy.']);
    assert.equal((await list(member)).topics.length, 0);

    const id = await open(member, '  Mój   temat ', `  Pierwsza linia, ${chat.words[0]}a.  \n\nDruga linia.\n`);
    const { topic, first } = await read(member, id);
    assert.equal(topic.title, 'Mój temat');
    assert.match(first.text, /^Pierwsza linia, \*+\.\n\nDruga linia\.$/);
    await say(friend, id, 'x'.repeat(rules.post));
    // The leader and the deputies add links, shown as links.
    for (const cookie of [leader, deputy]) await say(cookie, id, 'Plan: [mapa](https://example.com/mapa).');
    const { posts } = await read(member, id);
    assert.deepEqual(posts.map(({ links }) => links === true), [false, true, true]);

    // The chat's rules come first, and a silence of the chat holds here; one
    // silenced still reads and takes down its own.
    const fresh = await player('nowy', 'Jaromir', { accepted: false });
    await run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, 1)', await characterId('Jaromir'), guildId, 'member');
    assert.equal((await list(fresh)).me.rulesAccepted, false);
    assert.equal(await make(fresh, {}), 'rules');
    assert.deepEqual((await post('/api/chat/rules', fresh)).data, { rulesAccepted: true });
    const said = await say(fresh, id, 'Cześć.');
    await run("UPDATE users SET chat_muted_until = ? WHERE login = 'nowy'", Date.now() + DAY);
    assert.ok((await read(fresh, id)).me.mutedUntil > Date.now());
    for (const answer of [post(`${FORUM}/topics`, fresh, { kind: 'talk', title: 'Mój temat', text: 'Coś.' }), post(`${FORUM}/posts`, fresh, { topic: id, text: 'Halo?' }), post(`${FORUM}/posts/edit`, fresh, { post: said, text: 'Inaczej.' })]) assert.equal(await codeOf(answer), 'muted');
    assert.equal((await post(`${FORUM}/posts/delete`, fresh, { post: said })).status, 200);
  });

  test('how often: a post every few seconds, a few topics a day, the announcements not counted', async () => {
    const at = (seconds) => ({ now: Date.now() + seconds * 1000 });
    const make = (cookie, title, options, kind = 'talk') => post(`${FORUM}/topics`, cookie, { kind, title, text: 'Coś.' }, options);
    const { data } = await make(member, 'Pierwszy temat');
    assert.equal(await codeOf(make(member, 'Od razu drugi')), 'too_fast');
    assert.equal(await codeOf(post(`${FORUM}/posts`, member, { topic: data.id, text: 'I odpowiedź.' })), 'too_fast');
    assert.equal((await post(`${FORUM}/posts`, member, { topic: data.id, text: 'Po chwili.' }, at(rules.everySeconds + 1))).status, 201);
    // The chat itself does not hold it back: that is another place.
    await later();
    assert.equal((await post('/api/chat', member, { channel: 'guild', text: 'Cześć.' })).status, 201);
    assert.equal((await post(`${FORUM}/posts`, member, { topic: data.id, text: 'Też cześć.' })).status, 201);
    await later();

    for (let made = 1; made < rules.topicsPerDay; made += 1) await open(member, `Temat ${made + 1}`);
    const over = await make(member, 'O jeden za dużo');
    assert.deepEqual([over.status, over.data.error.code], [429, 'topics_limit']);
    assert.match(over.data.error.message, new RegExp(`najwyżej ${rules.topicsPerDay} tematów`));
    assert.equal((await make(member, 'Nazajutrz', { now: Date.now() + DAY + MINUTE })).status, 201);
    await later();
    // A leader who announces much still begins as many of the others.
    for (let made = 0; made <= rules.topicsPerDay; made += 1) await open(leader, `Ogłoszenie ${made + 1}`, 'Do wiadomości.', 'notice');
    assert.equal((await make(leader, 'Rozmowa lidera')).status, 201);
  });

  test('the list goes by the newest answer, page by page and kind by kind, the pinned topics on top of the first page', async () => {
    const ids = [];
    // More topics than a page has, begun by an old account so that no limit counts.
    const [{ id: user }] = await all("SELECT id FROM users WHERE login = 'czlonek'");
    const character = await characterId('Sulimir');
    for (let index = 0; index < rules.topicsShown + 5; index += 1) {
      const { meta } = await run("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) VALUES ('forum:0', ?, ?, 'Sulimir', 30, 'mage', 'Treść.', ?)", user, character, index + 2);
      const topic = await run('INSERT INTO guild_topics (guild_id, kind, title, user_id, created_at, first_id, last_id, last_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', guildId, index % 5 === 0 ? 'guide' : 'talk', `Temat ${index}`, user, index + 2, meta.last_row_id, meta.last_row_id, index + 2);
      await run('UPDATE chat_messages SET channel = ? WHERE id = ?', `forum:${topic.meta.last_row_id}`, meta.last_row_id);
      ids.push(topic.meta.last_row_id);
    }
    const all_ = ids.map((id, index) => `Temat ${index}`).reverse();
    const one = await list(friend);
    assert.deepEqual(one.topics.map(({ title }) => title), all_.slice(0, rules.topicsShown));
    const two = await list(friend, `?before=${one.next}`);
    assert.deepEqual([two.topics.map(({ title }) => title), two.next], [all_.slice(rules.topicsShown), null]);
    assert.deepEqual(await titles(friend, '?kind=guide'), all_.filter((title) => Number(title.slice(6)) % 5 === 0));
    assert.deepEqual(await titles(friend, '?kind=notice'), []);
    assert.equal(await codeOf(get(`${FORUM}?kind=ideas`, friend)), 'no_kind');

    // An answer takes its topic to the top; a pinned one stands over it, on the
    // first page alone, and among its own kind.
    await say(friend, ids[0], 'Odświeżam.');
    assert.equal((await titles(friend))[0], 'Temat 0');
    for (const id of [ids[1], ids[5]]) assert.deepEqual((await post(`${FORUM}/topics/pin`, deputy, { topic: id })).data, { pinned: true });
    const pinned = await list(friend);
    assert.deepEqual(pinned.topics.slice(0, 3).map(({ title, pinned: up }) => [title, up === true]), [['Temat 5', true], ['Temat 1', true], ['Temat 0', false]]);
    const rest = (await list(friend, `?before=${pinned.next}`)).topics.map(({ title }) => title);
    assert.equal(new Set([...pinned.topics.map(({ title }) => title), ...rest]).size, all_.length);
    assert.equal(pinned.topics.length + rest.length, all_.length);
    assert.equal((await titles(friend, '?kind=guide'))[0], 'Temat 5');
    assert.deepEqual((await post(`${FORUM}/topics/pin`, leader, { topic: ids[5], pinned: false })).data, { pinned: false });
    assert.deepEqual((await titles(friend)).slice(0, 2), ['Temat 1', 'Temat 0']);
  });

  test('a long topic comes in parts, the newest answers first to come', async () => {
    const id = await open(member, 'Długa rozmowa');
    const [{ id: user }] = await all("SELECT id FROM users WHERE login = 'druga'");
    const character = await characterId('Dobrawa');
    const count = rules.postsShown + 4;
    for (let index = 0; index < count; index += 1) await run("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) VALUES (?, ?, ?, 'Dobrawa', 30, 'mage', ?, ?)", `forum:${id}`, user, character, `Odpowiedź ${index}`, index + 2);
    const one = await read(member, id);
    assert.deepEqual([one.posts.length, one.posts[0].text, one.posts.at(-1).text, one.earlier], [rules.postsShown, 'Odpowiedź 4', `Odpowiedź ${count - 1}`, one.posts[0].id]);
    const before = (await get(`${FORUM}/topic?id=${id}&before=${one.earlier}`, member)).data;
    assert.deepEqual([before.posts.map(({ text }) => text), before.earlier], [['Odpowiedź 0', 'Odpowiedź 1', 'Odpowiedź 2', 'Odpowiedź 3'], null]);
    // A page all of one the reader hides still leads to what is before it.
    await post('/api/chat/block', leader, { messageId: one.posts[0].id });
    const hidden = await read(leader, id);
    assert.deepEqual([hidden.posts, hidden.earlier], [[], one.earlier]);
    await run('DELETE FROM chat_blocks');
    // An answer comes back with what the others wrote since the page was read.
    const known = one.posts.at(-1).id;
    await say(friend, id, 'W międzyczasie.');
    const { data } = await post(`${FORUM}/posts`, member, { topic: id, text: 'Moja.', after: known });
    assert.deepEqual([data.posts.map(({ text, own }) => [text, own === true]), data.earlier], [[['W międzyczasie.', false], ['Moja.', true]], null]);
    // More than a page of them: the newest, with the way to those before.
    const more = (await post(`${FORUM}/posts`, leader, { topic: id, text: 'Po długim czasie.', after: one.first.id })).data;
    assert.deepEqual([more.posts.length, more.posts.at(-1).text, more.earlier], [rules.postsShown, 'Po długim czasie.', more.posts[0].id]);
  });

  test('one’s own post is corrected at any time, never another’s, and its title with it', async () => {
    const id = await open(member, 'Jak łowić ryby', 'Wersja pierwsza.', 'guide');
    const answer = await say(friend, id, 'Dzięki.');
    const { first } = await read(member, id);
    const edit = (cookie, body, options) => post(`${FORUM}/posts/edit`, cookie, body, options);
    // A guide grows for months.
    const changed = await edit(member, { post: first.id, title: 'Jak łowić ryby i raki', text: 'Wersja druga.' }, { now: Date.now() + 20 * DAY });
    assert.deepEqual([changed.status, changed.data.title, changed.data.text, changed.data.edited], [200, 'Jak łowić ryby i raki', 'Wersja druga.', true]);
    const after = await read(friend, id);
    assert.deepEqual([after.topic.title, after.first.text, after.first.edited, after.first.name], ['Jak łowić ryby i raki', 'Wersja druga.', true, 'Sulimir']);
    assert.equal((await edit(friend, { post: answer, text: 'Wielkie dzięki.' })).status, 200);
    for (const cookie of [leader, member]) assert.equal(await codeOf(edit(cookie, { post: answer, text: 'Cudze słowa.' })), 'not_own');
    assert.equal(await codeOf(edit(member, { post: first.id, title: 'x', text: 'Wersja trzecia.' })), 'invalid_title');
    assert.equal(await codeOf(edit(member, { post: first.id, title: 'Jak łowić ryby', text: 'www.przyklad.pl' })), 'link');
    assert.equal(await codeOf(edit(member, { post: 999999, text: 'Nic.' })), 'no_post');
    // It lights nothing anew and stays where it was on the list.
    assert.deepEqual((await list(friend)).topics.map(({ fresh, answers }) => [fresh, answers]), [[undefined, 1]]);
    // Not one that waits for the moderation: it reads the words reported.
    await post('/api/chat/report', friend, { messageId: first.id });
    assert.equal(await codeOf(edit(member, { post: first.id, title: 'Jak łowić', text: 'Nic złego.' })), 'reported');
  });

  test('one takes down one’s own posts, the leader and the deputies anyone’s; a line stays, or the whole topic goes', async () => {
    const id = await open(member, 'Kto chce runy?', 'Mam trzy.');
    const [one, two, three] = [await say(friend, id, 'Ja!'), await say(member, id, 'Trzymaj.'), await say(friend, id, 'Dzięki.')];
    const remove = (cookie, body, what = 'posts') => post(`${FORUM}/${what}/delete`, cookie, body);
    assert.equal(await codeOf(remove(member, { post: one })), 'not_own');
    assert.equal(await codeOf(remove(member, { topic: id }, 'topics')), 'no_lead');
    assert.deepEqual((await remove(friend, { post: three })).data, { id: three, topicGone: false });
    assert.equal(await codeOf(remove(friend, { post: three })), 'no_post');
    let topic = await read(member, id);
    assert.deepEqual(topic.posts.map(({ id: at, gone, text, name }) => [at, gone, text, name]), [[one, undefined, 'Ja!', 'Dobrawa'], [two, undefined, 'Trzymaj.', 'Sulimir'], [three, 'removed', undefined, undefined]]);
    // The list counts what can be read, and goes by it.
    assert.deepEqual((await list(member)).topics.map(({ answers }) => answers), [2]);
    assert.deepEqual((await all('SELECT last_id FROM guild_topics'))[0].last_id, two);
    assert.equal((await remove(deputy, { post: one })).status, 200);
    assert.deepEqual((await list(member)).topics[0].answers, 1);

    // One's opening post under answers: the topic stays with its title.
    const { first } = await read(member, id);
    assert.deepEqual((await remove(member, { post: first.id })).data, { id: first.id, topicGone: false });
    topic = await read(friend, id);
    assert.deepEqual([topic.topic.title, topic.first.gone, topic.first.text], ['Kto chce runy?', 'removed', undefined]);
    assert.equal((await list(friend)).topics[0].name, 'Sulimir');
    // With the last answer gone too there is nothing left of it.
    assert.deepEqual((await remove(member, { post: two })).data.topicGone, true);
    assert.deepEqual(await titles(friend), []);
    assert.equal(await codeOf(get(`${FORUM}/topic?id=${id}`, friend)), 'no_topic');

    // Without answers it goes whole.
    const alone = await open(friend, 'Sama sobie', 'Cześć.');
    assert.deepEqual((await remove(friend, { post: (await read(friend, alone)).first.id })).data.topicGone, true);
    // The leader's hand on someone's opening post, and on a topic, takes all of it.
    for (const [cookie, what] of [[leader, 'posts'], [deputy, 'topics']]) {
      const theirs = await open(member, 'Kłótnia', 'Słowo.');
      await say(friend, theirs, 'Za słowo.');
      const opening = (await read(member, theirs)).first.id;
      assert.equal((await remove(cookie, what === 'posts' ? { post: opening } : { topic: theirs }, what)).data.topicGone, true);
      assert.equal(await codeOf(get(`${FORUM}/topic?id=${theirs}`, member)), 'no_topic');
      assert.equal(await codeOf(post(`${FORUM}/posts`, member, { topic: theirs, text: 'Halo?' })), 'no_topic');
      assert.equal(await codeOf(remove(cookie, { topic: theirs }, 'topics')), 'no_topic');
    }
    assert.deepEqual(await titles(friend), []);
  });

  test('a closed topic takes no answer from anyone until it is opened again, and only so many are pinned', async () => {
    const id = await open(member, 'Plan na sobotę');
    const close = (cookie, closed) => post(`${FORUM}/topics/close`, cookie, { topic: id, closed });
    assert.equal(await codeOf(close(member, true)), 'no_lead');
    assert.deepEqual((await close(deputy, true)).data, { closed: true });
    assert.equal((await list(member)).topics[0].closed, true);
    assert.equal((await read(member, id)).topic.closed, true);
    for (const cookie of [member, leader]) {
      const answer = await post(`${FORUM}/posts`, cookie, { topic: id, text: 'Jeszcze słowo.' });
      assert.deepEqual([answer.status, answer.data.error.code], [409, 'closed']);
    }
    // Its own words may still be corrected.
    assert.equal((await post(`${FORUM}/posts/edit`, member, { post: (await read(member, id)).first.id, title: 'Plan na sobotę', text: 'Zbiórka o ósmej.' })).status, 200);
    assert.deepEqual((await close(leader, false)).data, { closed: false });
    await say(friend, id, 'Będę.');

    const pin = (cookie, topic, pinned = true) => post(`${FORUM}/topics/pin`, cookie, { topic, pinned });
    assert.equal(await codeOf(pin(member, id)), 'no_lead');
    const ids = [id];
    while (ids.length <= rules.pinnedMost) ids.push(await open(ids.length % 2 ? friend : leader, `Temat ${ids.length}`));
    for (const one of ids.slice(0, rules.pinnedMost)) assert.equal((await pin(leader, one)).status, 200);
    // Pinned again it stays as it is.
    assert.equal((await pin(deputy, ids[0])).status, 200);
    const over = await pin(leader, ids.at(-1));
    assert.deepEqual([over.status, over.data.error.code], [409, 'pins_limit']);
    // One taken down gives its place up.
    await post(`${FORUM}/topics/delete`, leader, { topic: ids[0] });
    assert.equal((await pin(leader, ids.at(-1))).status, 200);
    assert.equal(await codeOf(pin(leader, ids[0])), 'no_topic');
    assert.equal(await codeOf(post(`${FORUM}/topics/close`, leader, { topic: 999 })), 'no_topic');
  });

  test('an announcement of the guild’s page is a topic, answered in the Forum; one written there with a title stands on the page too', async () => {
    const text = '\n---\nW sobotę [zbiórka](https://example.com/plan) o dwudziestej w Bramie.\n\nWeźcie mikstury.';
    const message = await announce(leader, text);
    const { topics } = await list(member);
    assert.deepEqual(topics.map(({ kind, title, name, answers }) => [kind, title, name, answers]), [['notice', 'W sobotę zbiórka o dwudziestej w Bramie.', 'Mirogniew', 0]]);
    const [{ id }] = topics;
    assert.deepEqual((await board(member)).map((one) => [one.id, one.topic]), [[message, { id, answers: 0 }]]);
    const { topic, first } = await read(member, id);
    assert.deepEqual([topic, first.id, first.role, first.links], [{ id, kind: 'notice', title: 'W sobotę zbiórka o dwudziestej w Bramie.' }, message, 'leader', true]);

    await say(member, id, 'Będę.');
    // The page shows how many answered, and that one is new to those who have not read it.
    assert.deepEqual((await board(friend))[0].topic, { id, answers: 1, fresh: true });
    await read(friend, id);
    assert.deepEqual((await board(friend))[0].topic, { id, answers: 1 });
    assert.deepEqual((await board(member))[0].topic, { id, answers: 1 });
    await post(`${FORUM}/topics/close`, leader, { topic: id });
    assert.deepEqual((await board(member))[0].topic, { id, answers: 1, closed: true });

    // Changed on the page, it reads the same in the Forum, its title with it.
    assert.equal((await post('/api/chat/edit', leader, { messageId: message, text: 'W niedzielę zbiórka.' })).status, 200);
    assert.equal((await list(member)).topics[0].title, 'W niedzielę zbiórka.');
    // And changed in the Forum, on the page: without a title, as it was written.
    const edited = await post(`${FORUM}/posts/edit`, leader, { post: message, text: 'W poniedziałek zbiórka.', title: 'Tytuł nie na miejscu' });
    assert.deepEqual([edited.status, edited.data.title], [200, 'W poniedziałek zbiórka.']);
    assert.deepEqual((await board(member)).map(({ text: said, editedAt, topic: one }) => [said, editedAt > 0, one.title]), [['W poniedziałek zbiórka.', true, undefined]]);

    // With a title of its own, from the Forum.
    const titled = await open(deputy, 'Zbiórka na mikstury', 'Do piątku każdy po pięć.', 'notice');
    const [, second] = await board(member);
    assert.deepEqual([second.text, second.name, second.topic], ['Do piątku każdy po pięć.', 'Radomira', { id: titled, title: 'Zbiórka na mikstury', answers: 0 }]);
    assert.equal((await read(member, titled)).topic.titled, true);
    // It is the newest announcement, for the light of the tab.
    assert.equal((await get('/api/chat/latest', member)).data.guild.notice, second.id);

    // Taken down on either side, it goes from both, its answers with it.
    assert.equal((await post('/api/chat/delete', leader, { messageId: message })).status, 200);
    assert.deepEqual(await titles(member), ['Zbiórka na mikstury']);
    assert.equal(await codeOf(get(`${FORUM}/topic?id=${id}`, member)), 'no_topic');
    assert.equal((await post(`${FORUM}/topics/delete`, leader, { topic: titled })).status, 200);
    assert.deepEqual([await board(member), await titles(member)], [[], []]);

    // A long first line is cut after a word, and one without words has the plain name.
    const words = 'Bardzo długie ogłoszenie, które nie ma końca i zajmuje więcej miejsca, niż zmieści się w tytule tematu na telefonie.';
    await announce(leader, words);
    await announce(leader, '🎉🎉🎉');
    const [plain, long] = await titles(member);
    assert.equal(plain, 'Ogłoszenie');
    assert.ok([...long].length <= rules.title.max && long.endsWith('…'));
    assert.ok(words.startsWith(long.slice(0, -1)) && /[\s,.]/.test(words[long.length - 1]), long);
    const english = await (await server.fetch(FORUM, { headers: { Cookie: member, 'X-Lang': 'en' } })).json();
    assert.equal(english.topics[0].title, 'Announcement');
  });

  test('the announcements the guilds have today become topics, once and without losing one, and so do those of the version before', async () => {
    const character = await characterId('Mirogniew');
    const [{ id: user }] = await all("SELECT id FROM users WHERE login = 'lider'");
    // As a version without the Forum writes them.
    const old = async (text, { channel = `notice:${guildId}`, hidden = null } = {}) =>
      (await run("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, hidden_at, deleted_at) VALUES (?, ?, ?, 'Mirogniew', 30, 'mage', ?, ?, ?, ?)", channel, user, character, text, Date.now() - 5 * DAY, hidden, hidden)).meta.last_row_id;
    const first = await old('Pierwsze ogłoszenie.');
    const second = await old('Drugie ogłoszenie.');
    await old('Usunięte ogłoszenie.', { hidden: 5 });
    await old('Zwykła wiadomość.', { channel: `guild:${guildId}` });
    await old('Obce ogłoszenie.', { channel: 'notice:777' });

    // The migration's own step, on a base that has them.
    const sql = readFileSync(new URL('../migrations/0355_guild_forum.sql', import.meta.url), 'utf8');
    const step = sql.slice(sql.indexOf('INSERT INTO guild_topics'));
    assert.match(step, /^INSERT INTO guild_topics[\s\S]+;\s*$/);
    await run(step);
    const rows = await all('SELECT guild_id, kind, title, first_id, last_id, answers, created_at = last_at AS same FROM guild_topics ORDER BY first_id');
    assert.deepEqual(rows.slice(0, 2), [first, second].map((id) => ({ guild_id: guildId, kind: 'notice', title: null, first_id: id, last_id: id, answers: 0, same: 1 })));
    assert.deepEqual(rows.map(({ guild_id: whose }) => whose), [guildId, guildId, guildId, 777]);
    assert.deepEqual(await titles(member), ['Drugie ogłoszenie.', 'Pierwsze ogłoszenie.']);

    // Those written while the new version was being put up, found by the Forum, by
    // the guild's page and by the next announcement, each once.
    await old('Trzecie ogłoszenie.');
    assert.equal((await titles(member))[0], 'Trzecie ogłoszenie.');
    await old('Czwarte ogłoszenie.');
    const shown = await board(member);
    assert.deepEqual([shown.length, shown.every((one) => one.topic.id > 0)], [4, true]);
    await old('Piąte ogłoszenie.');
    await announce(leader, 'Szóste ogłoszenie.');
    assert.equal(new Set((await board(member)).map((one) => one.topic.id)).size, 6);
    const [{ count, different }] = await all('SELECT COUNT(*) AS count, COUNT(DISTINCT first_id) AS different FROM guild_topics WHERE guild_id = ?', guildId);
    assert.deepEqual([count, different], [7, 7]);

    // None of them is ever thrown away for being old, as the messages of a channel are.
    await run(
      `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at)
       WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) SELECT ?, ?, ?, 'Mirogniew', 30, 'mage', 'Ogłoszenie ' || i, i FROM n`,
      chat.rules.keep + 5, `notice:${guildId}`, user, character,
    );
    await announce(leader, 'Najnowsze.');
    const [{ kept }] = await all('SELECT COUNT(*) AS kept FROM chat_messages WHERE channel = ?', `notice:${guildId}`);
    assert.equal(kept, count + chat.rules.keep + 6);
    // The page has the newest, the Forum all of them.
    assert.equal((await board(member)).length, chat.rules.page);
    assert.equal((await all('SELECT COUNT(*) AS count FROM guild_topics WHERE guild_id = ?', guildId))[0].count, kept);
  });

  test('what is new to whom: the tab lights for the others’ words until the list is looked at, a topic until it is read', async () => {
    assert.equal(await waits(friend), false);
    const id = await open(member, 'Kto idzie dziś na bossa?');
    assert.deepEqual([await waits(friend), await waits(member)], [true, false]);
    assert.deepEqual([(await list(friend)).topics[0].fresh, (await list(member)).topics[0].fresh], [true, undefined]);
    // Looked at, the tab is out; the topic itself waits.
    assert.equal(await waits(friend), false);
    assert.equal((await list(friend)).topics[0].fresh, true);
    assert.equal((await read(friend, id)).seen, null);
    assert.equal((await list(friend)).topics[0].fresh, undefined);

    // An answer lights it for the others, and the page of the topic begins the new
    // ones after the last one read.
    const answer = await say(friend, id, 'Ja idę.');
    assert.deepEqual([await waits(friend), await waits(member)], [false, true]);
    const opened = await read(member, id);
    assert.ok(opened.seen < answer && opened.posts.at(-1).id === answer);
    // Read from a link, the list never looked at: nothing waits any more.
    assert.equal(await waits(member), false);
    // A look at one kind of topics is no look at all of them.
    await say(friend, id, 'Kto jeszcze?');
    await list(member, '?kind=guide');
    assert.equal(await waits(member), true);
    // Taken down, it lights nothing.
    const gone = (await read(leader, id)).posts.at(-1).id;
    await post(`${FORUM}/posts/delete`, friend, { post: gone });
    assert.equal(await waits(member), false);

    // One who joins finds nothing new in what was there before.
    const old = await open(member, 'Stara rozmowa');
    await say(friend, old, 'Stara odpowiedź.');
    const newcomer = await player('nowy', 'Jaromir');
    await post('/api/guild/invite', leader, { name: 'Jaromir' });
    assert.equal((await post('/api/guild/accept', newcomer, { guildId })).status, 200);
    assert.equal(await waits(newcomer), false);
    assert.ok((await list(newcomer)).topics.length === 2 && (await list(newcomer)).topics.every(({ fresh }) => fresh === undefined));
    await run('UPDATE guild_members SET joined_at = joined_at - ?', 2 * MINUTE);
    await post(`${FORUM}/posts`, friend, { topic: old, text: 'Nowa odpowiedź.' });
    assert.equal(await waits(newcomer), true);
    // A nowicjusz writes as any member.
    assert.equal((await post(`${FORUM}/posts`, newcomer, { topic: old, text: 'Cześć wszystkim.' })).status, 201);
  });

  test('an announcement lights the tab of the announcements, and only its answers the Forum’s; read on the page, it is read here', async () => {
    const message = await announce(leader, 'Zbiórka w sobotę.');
    assert.equal(await waits(member), false);
    assert.equal((await list(member)).topics[0].fresh, true);
    await post('/api/chat/seen', member, { notice: message });
    const [{ id, fresh }] = (await list(member)).topics;
    assert.equal(fresh, undefined);
    await say(friend, id, 'Będę.');
    assert.deepEqual([await waits(member), await waits(leader), await waits(friend)], [true, true, false]);
    assert.equal((await list(member)).topics[0].fresh, true);
  });

  test('a post is reported to the chat’s moderation; enough reports take it down until the decision, an opening one with its topic', async () => {
    const id = await open(member, 'Kto idzie dziś na bossa?', 'Zbiórka o ósmej.');
    const bad = await say(friend, id, 'Brzydka odpowiedź.');
    const last = await say(member, id, 'Spokojnie.');
    assert.equal(await codeOf(post('/api/chat/report', friend, { messageId: bad })), 'own');
    const reporters = [member, leader, deputy];
    assert.equal(reporters.length, chat.rules.hideAfterReports);
    for (const cookie of reporters) assert.equal((await post('/api/chat/report', cookie, { messageId: bad })).status, 200);
    let { posts } = await read(member, id);
    assert.deepEqual(posts.map(({ id: at, gone }) => [at, gone]), [[bad, 'waits'], [last, undefined]]);
    assert.equal((await list(member)).topics[0].answers, 1);

    const boss = await player('szef', 'Szefowa');
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    const reports = async () => (await get('/api/chat/reports', boss)).data.reports;
    const decide = (messageId, action) => post('/api/chat/moderate', boss, { messageId, action });
    assert.deepEqual((await reports()).map(({ messageId, text, forum, topic, opening, hidden }) => [messageId, text, forum, topic, opening, hidden]), [[bad, 'Brzydka odpowiedź.', true, 'Kto idzie dziś na bossa?', false, true]]);
    await decide(bad, 'keep');
    assert.deepEqual([(await read(member, id)).posts[0].text, (await list(member)).topics[0].answers], ['Brzydka odpowiedź.', 2]);
    await decide(bad, 'hide');
    ({ posts } = await read(member, id));
    assert.deepEqual([posts[0].gone, (await list(member)).topics[0].answers], ['removed', 1]);

    // The opening post, with its title.
    const { first } = await read(member, id);
    for (const cookie of [friend, leader, deputy]) await post('/api/chat/report', cookie, { messageId: first.id });
    assert.deepEqual([await titles(member), await codeOf(get(`${FORUM}/topic?id=${id}`, member)), await codeOf(post(`${FORUM}/posts`, friend, { topic: id, text: 'Halo?' }))], [[], 'no_topic', 'no_topic']);
    assert.equal((await reports())[0].opening, true);
    await decide(first.id, 'keep');
    assert.deepEqual([await titles(member), (await list(member)).topics[0].answers], [['Kto idzie dziś na bossa?'], 1]);
    await decide(first.id, 'hide');
    assert.deepEqual(await titles(member), []);
    await decide(first.id, 'keep');
    assert.equal((await titles(member)).length, 1);

    // What the leader took down does not come back by a decision on its report.
    const witness = await player('swiadek', 'Witomira');
    await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 1)", await characterId('Witomira'), guildId);
    await post('/api/chat/report', witness, { messageId: first.id });
    await post(`${FORUM}/topics/delete`, leader, { topic: id });
    assert.deepEqual((await reports()).map(({ deleted }) => deleted), [true]);
    await decide(first.id, 'keep');
    assert.deepEqual(await titles(member), []);

    // An announcement, with the title it was given or none.
    const message = await announce(leader, 'Zbiórka w sobotę.');
    const titled = await open(leader, 'Zbiórka na mikstury', 'Do piątku.', 'notice');
    await post('/api/chat/report', friend, { messageId: message });
    await post('/api/chat/report', friend, { messageId: (await read(friend, titled)).first.id });
    assert.deepEqual((await reports()).map(({ forum, topic, opening }) => [forum, topic, opening]), [[true, undefined, true], [true, 'Zbiórka na mikstury', true]]);
    await decide(message, 'hide');
    assert.deepEqual([(await board(member)).length, await titles(member)], [1, ['Zbiórka na mikstury']]);

    // A moderator in the guild decides from the topic itself, but on no post of the
    // moderation.
    const other = await open(member, 'Druga rozmowa');
    const rude = await say(friend, other, 'Brzydka odpowiedź.');
    await run("UPDATE users SET chat_moderator = 1 WHERE login IN ('czlonek', 'zastepca')");
    const theirs = await say(deputy, other, 'Wpis moderatorki.');
    const { me, posts: seen } = await read(member, other);
    assert.deepEqual([me.moderates, seen.map(({ staff }) => staff === true)], ['moderator', [false, true]]);
    assert.ok((await read(friend, other)).posts.every(({ staff }) => staff === undefined));
    assert.equal((await post('/api/chat/moderate', member, { messageId: theirs, action: 'hide' })).status, 403);
    assert.equal((await post('/api/chat/moderate', member, { messageId: rude, action: 'muteDay' })).status, 200);
    assert.equal(await codeOf(post(`${FORUM}/posts`, friend, { topic: other, text: 'Halo?' })), 'muted');
  });

  test('the posts of a hidden player are not shown and light nothing, here as in the chat', async () => {
    const id = await open(member, 'Moja rozmowa');
    const theirs = await say(friend, id, 'Cudza odpowiedź.');
    const other = await open(friend, 'Cudza rozmowa', 'Cudze słowa.');
    await list(member);
    const { data } = await post('/api/chat/block', member, { messageId: theirs });
    assert.deepEqual(data.blocked.map(({ name }) => name), ['Dobrawa']);
    assert.deepEqual([await titles(member), (await read(member, id)).posts], [['Moja rozmowa'], []]);
    const hidden = await read(member, other);
    assert.deepEqual([hidden.first.gone, hidden.first.text, hidden.first.name], ['hidden', undefined, undefined]);
    await say(friend, id, 'Jeszcze jedna.');
    assert.deepEqual([await waits(member), (await list(member)).topics[0].fresh], [false, undefined]);
    // The others see all of it.
    assert.equal((await list(leader)).topics.length, 2);
    await post('/api/chat/unblock', member, { id: data.blocked[0].id });
    assert.equal((await titles(member)).length, 2);
  });

  test('one who leaves or is removed reads nothing more at once, and what it wrote stays with its name', async () => {
    const id = await open(member, 'Poradnik o runach', 'Zbieraj runy.', 'guide');
    await say(friend, id, 'Dzięki.');
    await read(member, id);
    const answered = await say(member, id, 'Proszę.');
    assert.equal((await post('/api/guild/kick', leader, { characterId: await characterId('Sulimir') })).status, 200);
    for (const answer of [get(FORUM, member), get(`${FORUM}/topic?id=${id}`, member), post(`${FORUM}/posts`, member, { topic: id, text: 'Halo?' }), post(`${FORUM}/posts/edit`, member, { post: answered, text: 'Zmiana.' }), post(`${FORUM}/posts/delete`, member, { post: answered })]) assert.equal(await codeOf(answer), 'no_guild');
    const { first, posts } = await read(friend, id);
    assert.deepEqual([first.name, first.text, posts.map(({ name }) => name)], ['Sulimir', 'Zbieraj runy.', ['Dobrawa', 'Sulimir']]);
    assert.deepEqual(await all('SELECT * FROM guild_topic_reads WHERE character_id = ?', await characterId('Sulimir')), []);
    // A leader who gave the guild up says no more in the leader's name.
    const message = await announce(leader, 'Oddaję prowadzenie.');
    await post('/api/guild/lead', leader, { characterId: await characterId('Radomira') });
    await run("UPDATE guild_members SET role = 'member' WHERE character_id = ?", await characterId('Mirogniew'));
    assert.equal(await codeOf(post(`${FORUM}/posts/edit`, leader, { post: message, text: 'Zmieniam.' })), 'no_lead');
    assert.equal(await codeOf(post(`${FORUM}/topics/close`, leader, { topic: id })), 'no_lead');
  });

  test('a guild that ends takes its whole Forum along, and no other guild’s', async () => {
    const keeper = await player('inny', 'Wszebor');
    await guild('Wilcza Sfora', 'WS', [['Wszebor', 'leader']]);
    await open(keeper, 'Nasz temat');
    await announce(keeper, 'Nasze ogłoszenie.');
    const id = await open(member, 'Kto idzie dziś na bossa?');
    const answer = await say(friend, id, 'Ja.');
    await announce(leader, 'Zbiórka w sobotę.');
    await post('/api/chat/report', member, { messageId: answer });
    await list(leader);
    await read(leader, id);
    for (const cookie of [member, friend, deputy]) assert.equal((await post('/api/guild/leave', cookie)).status, 200);
    assert.equal((await list(leader)).topics.length, 2);
    assert.equal((await post('/api/guild/leave', leader)).status, 200);
    assert.deepEqual(await all('SELECT id FROM guilds WHERE id = ?', guildId), []);
    assert.deepEqual((await all('SELECT DISTINCT guild_id FROM guild_topics')).length, 1);
    assert.deepEqual((await all("SELECT text FROM chat_messages WHERE channel LIKE 'forum:%' OR channel LIKE 'notice:%' ORDER BY id")).map(({ text }) => text), ['Kto chętny?', 'Nasze ogłoszenie.']);
    for (const table of ['chat_reports', 'guild_topic_reads']) assert.equal((await all(`SELECT COUNT(*) AS count FROM ${table}`))[0].count, table === 'chat_reports' ? 0 : 1, table);
    assert.equal((await list(keeper)).topics.length, 2);
  });

  test('a character or an account deleted takes its posts along; a topic with someone else’s answer stays as nobody’s', async () => {
    const id = await open(member, 'Łowienie ryb', 'Staw stoi w Obozie.');
    await say(member, id, 'Sam sobie odpowiem.');
    await say(friend, id, 'Karp i szczupak.');
    const last = await say(member, id, 'Dzięki.');
    const alone = await open(member, 'Sam jeden');
    const other = await open(friend, 'Cudza rozmowa');
    await say(member, other, 'Zajrzałem.');
    assert.equal((await call('DELETE', '/api/character', { cookie: member })).status, 200);
    const seen = await list(friend);
    assert.deepEqual(seen.topics.map(({ title, name, look, answers }) => [title, name, look === undefined, answers]), [['Cudza rozmowa', 'Dobrawa', false, 0], ['Łowienie ryb', undefined, true, 1]]);
    const topic = await read(friend, id);
    assert.deepEqual([topic.first.gone, topic.posts.map(({ text }) => text)], ['removed', ['Karp i szczupak.']]);
    assert.doesNotMatch(JSON.stringify([seen, topic]), /Sulimir/);
    assert.equal(await codeOf(get(`${FORUM}/topic?id=${alone}`, friend)), 'no_topic');
    assert.ok((await all('SELECT last_id FROM guild_topics WHERE id = ?', id))[0].last_id < last);
    assert.deepEqual(await all('SELECT id FROM guild_topics WHERE id = ?', alone), []);

    const [{ id: user }] = await all("SELECT id FROM users WHERE login = 'druga'");
    assert.equal((await call('DELETE', '/api/me', { cookie: friend, body: { login: 'druga' } })).status, 200);
    assert.deepEqual(await titles(leader), []);
    for (const table of ['guild_topics', 'chat_messages']) assert.equal((await all(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id = ?`, user))[0].count, 0, table);
    assert.equal((await all('SELECT COUNT(*) AS count FROM guild_topics'))[0].count, 0);
  });

  test('two hands at once: one post of two, no topic over the day’s limit, no pin over the most, and nothing after the guild changed', async () => {
    const id = await open(member, 'Kto idzie dziś na bossa?');
    const answers = await Promise.all(['Raz.', 'Dwa.', 'Trzy.'].map((text) => post(`${FORUM}/posts`, friend, { topic: id, text })));
    assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 429, 429]);
    const [row] = await all('SELECT answers, last_id FROM guild_topics WHERE id = ?', id);
    assert.deepEqual([row.answers, row.last_id], [1, (await read(member, id)).posts[0].id]);
    await later();
    const begun = await Promise.all([1, 2, 3].map((number) => post(`${FORUM}/topics`, friend, { kind: 'talk', title: `Temat ${number}`, text: 'Coś.' })));
    assert.deepEqual(begun.map(({ status }) => status).sort(), [201, 429, 429]);
    assert.equal((await all('SELECT COUNT(*) AS count FROM guild_topics WHERE first_id IS NULL OR last_id = 0'))[0].count, 0);

    // What changes between the request's look at the guild and its write: a database
    // that does `between` before the second round.
    readFeatures(VARS);
    const d = await db();
    const acting = async (way, cookie, body, between) => {
      let round = 0;
      const next = async () => {
        round += 1;
        if (round === 2) await between();
      };
      const wrapped = (raw) => ({ raw, bind: (...values) => wrapped(raw.bind(...values)), first: async (column) => (await next(), column === undefined ? raw.first() : raw.first(column)), all: async () => (await next(), raw.all()), run: async () => (await next(), raw.run()) });
      const DB = { prepare: (sql) => wrapped(d.prepare(sql)), batch: async (statements) => (await next(), d.batch(statements.map((statement) => statement.raw))) };
      const request = new Request(`https://insightrpg.com${FORUM}`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return way({ env: { ...VARS, DB }, request, now: Date.now() + MINUTE }).then(
        () => 'done',
        (error) => error.code,
      );
    };
    const [character, lead] = [await characterId('Dobrawa'), await characterId('Radomira')];
    const removed = () => run('DELETE FROM guild_members WHERE character_id = ?', character);
    const back = () => run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 1)", character, guildId);
    const mine = (await read(friend, id)).posts[0].id;
    for (const [way, body] of [[openForumTopic, { kind: 'talk', title: 'Spóźniony temat', text: 'Coś.' }], [answerForum, { topic: id, text: 'Spóźniona.' }], [editForumPost, { post: mine, text: 'Spóźniona zmiana.' }]]) {
      assert.match(await acting(way, friend, body, removed), /^(guild_changed|no_post)$/, way.name);
      await back();
    }
    const demoted = () => run("UPDATE guild_members SET role = 'member' WHERE character_id = ?", lead);
    const promoted = () => run("UPDATE guild_members SET role = 'deputy' WHERE character_id = ?", lead);
    for (const [way, body] of [[openForumTopic, { kind: 'notice', title: 'Spóźnione ogłoszenie', text: 'Coś.' }], [pinForumTopic, { topic: id }], [closeForumTopic, { topic: id }], [deleteForumPost, { post: mine }]]) {
      assert.equal(await acting(way, deputy, body, demoted), 'guild_changed', way.name);
      await promoted();
    }
    // Closed, or taken down, just before the answer.
    assert.equal(await acting(answerForum, friend, { topic: id, text: 'Za późno.' }, () => run('UPDATE guild_topics SET closed_at = 5 WHERE id = ?', id)), 'closed');
    await run('UPDATE guild_topics SET closed_at = NULL WHERE id = ?', id);
    assert.equal(await acting(answerForum, friend, { topic: id, text: 'Za późno.' }, () => run('UPDATE guild_topics SET hidden_at = 5 WHERE id = ?', id)), 'no_topic');
    await run('UPDATE guild_topics SET hidden_at = NULL WHERE id = ?', id);
    // The last place among the pinned, taken a moment before.
    for (let number = 0; number < rules.pinnedMost - 1; number += 1) await run("INSERT INTO guild_topics (guild_id, kind, title, created_at, answers, last_id, last_at, pinned_at) VALUES (?, 'talk', 'Przypięty', 1, 1, 1, 1, 1)", guildId);
    const taken = () => run("INSERT INTO guild_topics (guild_id, kind, title, created_at, answers, last_id, last_at, pinned_at) VALUES (?, 'talk', 'Przypięty', 1, 1, 1, 1, 1)", guildId);
    assert.equal(await acting(pinForumTopic, leader, { topic: id }, taken), 'pins_limit');
    // None of the late ones left a mark.
    const { topic, first, posts } = await read(member, id);
    assert.deepEqual([topic.pinned, topic.closed, first.text, posts.map(({ text, edited }) => [text.length > 0, edited])], [undefined, undefined, 'Kto chętny?', [[true, undefined]]]);
    assert.ok((await titles(member)).every((title) => !title.startsWith('Spóźnion')));
  });

  test('a page of the list, a topic, an answer and the dot read few rows in few rounds, however long the Forum and the chat are', async () => {
    const d = await db();
    const [{ id: user }] = await all("SELECT id FROM users WHERE login = 'czlonek'");
    const character = await characterId('Sulimir');
    // Three hundred topics with ten posts each, and as many messages of the chat.
    await run(
      `INSERT INTO chat_messages (id, channel, user_id, character_id, name, level, class_id, text, created_at)
       WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 6000)
       SELECT i, CASE WHEN i <= 3000 THEN 'global' ELSE 'forum:' || (i % 300 + 1) END, ?1, ?2, 'Sulimir', 30, 'mage', 'Wpis.', i + 10 FROM n`,
      user, character,
    );
    await run(
      `INSERT INTO guild_topics (id, guild_id, kind, title, user_id, created_at, first_id, answers, last_id, last_at)
       SELECT CAST(substr(channel, 7) AS INTEGER), ?1, 'talk', 'Rozmowa', ?2, 1, MIN(id), COUNT(*) - 1, MAX(id), MAX(created_at) FROM chat_messages WHERE channel LIKE 'forum:%' GROUP BY channel`,
      guildId, user,
    );
    readFeatures(VARS);
    // What the game's own code here asks of the database: the rows read, and how many
    // times in a row it waited.
    const spent = {};
    const measured = async (what, act) => {
      let rows = 0;
      const added = (result) => ((rows += result.meta.rows_read), result);
      const counting = (raw) => ({ raw, bind: (...values) => counting(raw.bind(...values)), all: async () => added(await raw.all()), run: async () => added(await raw.run()), first: async () => added(await raw.all()).results[0] ?? null });
      const { DB, count } = rounds({ prepare: (sql) => counting(d.prepare(sql)), batch: async (statements) => (await d.batch(statements.map((statement) => statement.raw))).map(added) });
      const answer = await act(DB);
      spent[what] = { rows, waits: count() };
      return answer;
    };
    const ask = (what, way, path, body) =>
      measured(what, async (DB) => {
        const request = new Request(`https://insightrpg.com${path}`, { method: body ? 'POST' : 'GET', headers: { Cookie: friend, 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
        return JSON.parse(await (await way({ env: { ...VARS, DB }, request, now: Date.now() })).text());
      });
    const [{ id: reader }] = await all("SELECT id FROM users WHERE login = 'druga'");
    const dot = async (what) => measured(what, async (DB) => forumTodo(DB, await characterId('Dobrawa'), reader));
    assert.equal(await dot('dot lit'), true);
    const listed = await ask('list', listForum, FORUM);
    assert.deepEqual([listed.topics.length, listed.topics[0].fresh, listed.topics[0].answers], [rules.topicsShown, true, 9]);
    const [{ id }] = listed.topics;
    assert.equal((await ask('topic', readForumTopic, `${FORUM}/topic?id=${id}`)).posts.length, 9);
    assert.equal((await ask('answer', answerForum, `${FORUM}/posts`, { topic: id, text: 'Odpowiedź.', after: 0 })).posts.length, 10);
    assert.equal(await dot('dot out'), false);
    const most = { list: [180, 3], topic: [80, 2], answer: [100, 2], 'dot lit': [10, 1], 'dot out': [10, 1] };
    for (const [what, [rows, waited]] of Object.entries(most)) assert.ok(spent[what].rows <= rows && spent[what].waits <= waited, `${what}: ${spent[what].rows} rows, ${spent[what].waits} in a row`);
  });
});

describe('Forum gildii wyłączone (GUILD_FORUM)', () => {
  const { call, db, signUp } = useServer({ ...VARS, GUILD_FORUM: '' });
  const { get, post, player, guild, announce, board, codeOf, all } = people({ call, db, signUp });

  test('nothing answers and nothing of it shows; the announcements are as before', async () => {
    const leader = await player('lider', 'Mirogniew');
    await guild('Leśni Bracia', 'LB', [['Mirogniew', 'leader']]);
    for (const path of ['', '/topic?id=1']) assert.deepEqual([(await get(`${FORUM}${path}`, leader)).status, await codeOf(get(`${FORUM}${path}`, leader))], [404, 'not_found'], path);
    for (const path of ['topics', 'topics/pin', 'topics/close', 'topics/delete', 'posts', 'posts/edit', 'posts/delete']) assert.equal((await post(`${FORUM}/${path}`, leader, {})).status, 404, path);
    await announce(leader, 'Zbiórka w sobotę.');
    assert.deepEqual((await board(leader)).map(({ text, topic }) => [text, topic]), [['Zbiórka w sobotę.', undefined]]);
    assert.equal((await all('SELECT COUNT(*) AS count FROM guild_topics'))[0].count, 0);
    assert.equal('forum' in (await get('/api/guild/todo', leader)).data.todo, false);
    const hall = (await get('/api/content')).data.guildBoard.places.find(({ id }) => id === 'hall');
    assert.deepEqual([hall.parts, hall.line, 'lineForum' in hall], [['hall', 'members', 'guild', 'chronicle', 'stall'], 'Członkowie, ogłoszenia, ranking, Kronika i Kram', false]);
  });
});

describe('Forum gildii na serwerze 1', () => {
  const { ask, signUp, bases } = useTwoServers({ ...VARS, TEST_CLOCK: '' });

  test('each server has the Forums of its own guilds', async () => {
    const hall = async (base) => (await ask('GET', `${base}/content`)).data.guildBoard.places.find(({ id }) => id === 'hall');
    for (const base of ['/api', '/api/s1']) assert.deepEqual([(await hall(base)).parts, (await hall(base)).line], [['hall', 'members', 'guild', 'forum', 'chronicle', 'stall'], 'Członkowie, ogłoszenia, Forum, Kronika i Kram'], base);
    const { cookie } = await signUp('gracz');
    const both = await bases();
    for (const [server, base] of [[0, '/api'], [1, '/api/s1']]) {
      await ask('GET', `${base}/me`, { cookie });
      const made = await ask('POST', `${base}/character`, { cookie, body: { name: server === 0 ? 'Mirogniew' : 'Radomira', classId: 'mage', appearance: 'female' } });
      assert.equal(made.status, 201, JSON.stringify(made.data));
      await both[server].prepare('UPDATE characters SET level = 30').run();
      await both[server].prepare('UPDATE users SET chat_rules_at = 1').run();
      await both[server].prepare("INSERT INTO guilds (id, name, name_key, tag, created_at) VALUES (5, 'Leśni Bracia', 'leśni bracia', 'LB', 1)").run();
      await both[server].prepare("INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT id, 5, 'leader', 1 FROM characters").run();
    }
    const opened = await ask('POST', '/api/s1/guild/forum/topics', { cookie, body: { kind: 'notice', title: 'Tylko tutaj', text: 'Na serwerze 1.' } });
    assert.equal(opened.status, 201, JSON.stringify(opened.data));
    assert.deepEqual((await ask('GET', '/api/s1/guild/forum', { cookie })).data.topics.map(({ title, name }) => [title, name]), [['Tylko tutaj', 'Radomira']]);
    assert.deepEqual((await ask('GET', '/api/guild/forum', { cookie })).data.topics, []);
    assert.deepEqual((await ask('GET', '/api/s1/chat?channel=notice', { cookie })).data.messages.map(({ topic }) => topic.title), ['Tylko tutaj']);
    for (const [server, count] of [[0, 0], [1, 1]]) assert.equal((await both[server].prepare('SELECT COUNT(*) AS count FROM guild_topics').first()).count, count);
  });
});
