// The players' word on the bigger changes of "Co nowego?" (the author's
// 3169–3172, 22.12.2026; src/server/news.js): the author marks an entry as a
// bigger change, an account votes on it once and sees the numbers only then,
// comments go through the chat's own rules and moderation, the game asks
// about a change once, the day after, and a deleted entry takes its votes
// and comments along.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import enNews from '../data/en/news.json' with { type: 'json' };
import news from '../data/news.json' with { type: 'json' };
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
const BIG = { name: 'Nowa mapa', art: news.arts[0], question: 'Jak Ci się podoba nowa mapa?' };

describe('Oceny i komentarze do zmian', () => {
  const { server, call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef', NEWS_COMMENTS: 'on', TEST_CLOCK: 'on', ENGLISH: 'on', FAKE_TRANSLATOR: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  // An account with a character of `level` that accepted the chat's rules.
  const player = async (login, name, level = 20) => {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    await run('UPDATE characters SET level = ? WHERE name = ?', level, name);
    await run('UPDATE users SET chat_rules_at = 1, created_at = created_at - ? WHERE login = ?', 60 * DAY, login);
    return cookie;
  };
  const get = async (path, cookie) => (await call('GET', path, { cookie })).data;
  const publish = async (body) => (await call('POST', '/api/author/news', { cookie: author, body })).data.entries[0];
  const vote = (cookie, id, way) => call('POST', '/api/news/vote', { cookie, body: { id, vote: way } });
  const say = (cookie, id, text) => call('POST', '/api/news/talk', { cookie, body: { channel: `news:${id}`, text } });
  const talk = async (cookie, id) => (await get(`/api/news/talk?channel=news:${id}`, cookie)).messages;
  // The account's last vote and message as if long ago: no waiting in tests.
  const later = async () => {
    await run('UPDATE news_votes SET voted_at = voted_at - 60000');
    await run('UPDATE chat_messages SET created_at = created_at - 60000');
  };
  let author;
  let one;
  let two;

  beforeEach(async () => {
    author = await player('szef', 'Szefowa', 60);
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    one = await player('pierwszy', 'Radomira');
    two = await player('drugi', 'Mirogniew', 230);
  });

  test('only a bigger change is rated: its name, picture and question are checked, and a small one stays without votes', async () => {
    const wrong = async (big) => (await call('POST', '/api/author/news', { cookie: author, body: { title: 'x', body: 'y', big } })).data.error?.code;
    assert.equal(await wrong({ ...BIG, name: ' ' }), 'invalid_name');
    assert.equal(await wrong({ ...BIG, name: 'x'.repeat(news.limits.name + 1) }), 'invalid_name');
    assert.equal(await wrong({ ...BIG, question: 'x'.repeat(news.limits.question + 1) }), 'invalid_question');
    assert.equal(await wrong({ ...BIG, art: '../../secret' }), 'invalid_art');
    assert.equal((await get('/api/news', one)).entries.length, 0);

    const small = await publish({ title: 'Drobna', body: 'Poprawka.' });
    const big = await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    assert.equal(small.big, null);
    assert.deepEqual([big.big.name, big.big.art, big.big.question, big.big.votes], [BIG.name, BIG.art, BIG.question, [[0, 0], [0, 0], [0, 0]]]);
    const list = await get('/api/news', one);
    assert.deepEqual(list.entries.map(({ name }) => name), [BIG.name, undefined]);
    assert.deepEqual(list.big.map(({ id, name, art, mine, comments }) => ({ id, name, art, mine, comments })), [{ id: big.id, name: BIG.name, art: BIG.art, mine: null, comments: 0 }]);
    assert.equal((await vote(one, small.id, 'up')).data.error.code, 'no_entry');
    assert.equal((await say(one, small.id, 'Ciekawe.')).data.error.code, 'no_entry');
    for (const way of ['UP', 1, null, undefined, 'toString']) assert.equal((await vote(one, big.id, way)).data.error.code, 'invalid_vote', String(way));
  });

  test('the numbers go out only to one who voted: not in the list, the entry, nor any other answer', async () => {
    const { id } = await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    assert.deepEqual((await vote(two, id, 'down')).data, { mine: 'down', up: 0, down: 1 });
    for (const answer of [await get('/api/news', one), await get(`/api/news/entry?id=${id}`, one), await get('/api/news/latest', one), await get(`/api/chat?channel=news:${id}`, one)]) {
      assert.doesNotMatch(JSON.stringify(answer), /"(up|down)":/);
      assert.doesNotMatch(JSON.stringify(answer), /"vote":/);
    }
    assert.deepEqual((await vote(one, id, 'up')).data, { mine: 'up', up: 1, down: 1 });
    const [listed] = (await get('/api/news', one)).big;
    assert.deepEqual([listed.mine, listed.up, listed.down], ['up', 1, 1]);
    const { entry } = await get(`/api/news/entry?id=${id}`, one);
    assert.deepEqual([entry.mine, entry.up, entry.down], ['up', 1, 1]);
    // A vote taken back takes the numbers away again.
    await later();
    assert.deepEqual((await vote(one, id, 'none')).data, { mine: null });
    assert.equal('up' in (await get('/api/news', one)).big[0], false);
  });

  test('one vote an account: changed, taken back, two at once, from another character of the account, and not faster than the pace', async () => {
    const { id } = await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    const both = await Promise.all([vote(one, id, 'up'), vote(one, id, 'up')]);
    assert.deepEqual(both.map((answer) => [answer.status, answer.data.up]), [[200, 1], [200, 1]]);
    // Up and down at once: one row, the later of them refused or taken, never two votes.
    const fight = await Promise.all([vote(two, id, 'up'), vote(two, id, 'down')]);
    assert.deepEqual(fight.map((answer) => answer.status).sort(), [200, 429]);
    assert.equal((await all('SELECT COUNT(*) AS count FROM news_votes WHERE news_id = ?', id))[0].count, 2);
    // The same vote again is no change, a different one at once waits.
    assert.equal((await vote(one, id, 'up')).status, 200);
    assert.equal((await vote(one, id, 'down')).data.error.code, 'too_fast');
    await later();
    assert.equal((await vote(one, id, 'down')).data.mine, 'down');
    // Another character of the same account: the same vote, its level now.
    await later();
    await run("UPDATE characters SET level = 300 WHERE name = 'Radomira'");
    assert.equal((await vote(one, id, 'up')).data.mine, 'up');
    assert.deepEqual(await all("SELECT vote, level FROM news_votes WHERE user_id = (SELECT id FROM users WHERE login = 'pierwszy')"), [{ vote: 1, level: 300 }]);
  });

  test('votes and comments open with the Społeczność; a silenced account still votes, but writes nothing', async () => {
    const { id } = await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    const fresh = await player('nowy', 'Wojmira', 4);
    assert.equal((await vote(fresh, id, 'up')).data.error.code, 'locked');
    assert.equal((await say(fresh, id, 'Cześć!')).data.error.code, 'locked');
    // It reads the changes all the same.
    assert.equal((await get('/api/news', fresh)).big.length, 1);
    await run("UPDATE users SET chat_muted_until = ? WHERE login = 'pierwszy'", Date.now() + DAY);
    assert.equal((await say(one, id, 'Cześć!')).data.error.code, 'muted');
    assert.equal((await vote(one, id, 'up')).status, 200);
  });

  test("a comment goes by the chat's rules: accepted first, no links, rude words starred, its pace, its length, and it tags nobody", async () => {
    const { id } = await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    await run("UPDATE users SET chat_rules_at = NULL WHERE login = 'pierwszy'");
    assert.equal((await say(one, id, 'Ładna mapa.')).data.error.code, 'rules');
    // A page from before asks of them as of the chat's own channels.
    assert.deepEqual([(await get(`/api/chat?channel=news:${id}`, one)).rulesAccepted, (await get(`/api/news/talk?channel=news:${id}`, one)).rulesAccepted], [false, false]);
    await call('POST', '/api/chat/rules', { cookie: one });
    assert.equal((await say(one, id, 'Zobacz https://example.com')).data.error.code, 'link');
    assert.equal((await say(one, id, 'x'.repeat(501))).data.error.code, 'too_long');
    const said = await say(one, id, '@Mirogniew Ładna mapa, kurwa.');
    assert.equal(said.status, 201, JSON.stringify(said.data));
    assert.equal(said.data.message.text, '@Mirogniew Ładna mapa, *****.');
    assert.equal((await say(one, id, 'I jeszcze.')).data.error.code, 'too_fast');
    assert.equal((await all('SELECT COUNT(*) AS count FROM chat_mentions'))[0].count, 0);
    assert.deepEqual((await talk(two, id)).map(({ name, level, text, own }) => ({ name, level, text, own })), [{ name: 'Radomira', level: 20, text: '@Mirogniew Ładna mapa, *****.', own: false }]);
    assert.equal((await get('/api/news', two)).big[0].comments, 1);
    // Its own place: not on any channel of the chat, and it lights none.
    assert.equal((await get('/api/chat?channel=global', two)).messages.length, 0);
    assert.equal((await get('/api/chat/latest', two)).latest, 0);
    // The other language's words, by the chat's translator.
    const id2 = said.data.message.id;
    assert.equal((await call('POST', '/api/chat/translate', { cookie: two, body: { id: id2 } })).status, 200);
  });

  test("the chat's moderation holds for comments: reports hide one, a hidden player's are not shown, one's own comes down, a silence", async () => {
    const { id } = await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    const { message } = (await say(one, id, 'Brzydka mapa.')).data;
    // Hidden by one player: gone for that one only.
    await call('POST', '/api/chat/block', { cookie: two, body: { messageId: message.id } });
    assert.equal((await talk(two, id)).length, 0);
    assert.equal((await talk(author, id)).length, 1);
    // Three reports take it down until the decision, which the moderation makes in the chat's own list.
    const others = [two, await player('trzeci', 'Dobrogost'), await player('czwarty', 'Siemowit')];
    for (const cookie of others) assert.equal((await call('POST', '/api/chat/report', { cookie, body: { messageId: message.id } })).status, 200);
    assert.equal((await talk(author, id)).length, 0);
    assert.equal((await get('/api/news', one)).big[0].comments, 0);
    const { reports } = await get('/api/chat/reports', author);
    assert.deepEqual(reports.map(({ messageId, comment, hidden, reports: count }) => ({ messageId, comment, hidden, count })), [{ messageId: message.id, comment: true, hidden: true, count: 3 }]);
    const seen = async () => (await get(`/api/author/news/comments?id=${id}`, author)).comments.map(({ id: own, hidden, reports: count }) => ({ id: own, hidden, count }));
    assert.deepEqual(await seen(), [{ id: message.id, hidden: true, count: 3 }]);
    assert.equal((await get('/api/author/news', author)).entries[0].big.reported, 1);
    await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: message.id, action: 'keep' } });
    assert.equal((await talk(author, id)).length, 1);
    await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: message.id, action: 'hide' } });
    assert.equal((await talk(author, id)).length, 0);
    assert.deepEqual(await seen(), []);
    // One's own, and nobody else's.
    await later();
    const again = (await say(one, id, 'Zmieniam zdanie.')).data.message;
    assert.equal((await call('POST', '/api/chat/delete', { cookie: two, body: { messageId: again.id } })).data.error.code, 'not_own');
    assert.equal((await call('POST', '/api/chat/delete', { cookie: one, body: { messageId: again.id } })).status, 200);
    assert.equal((await talk(author, id)).length, 0);
    // A silence given for a comment holds in the whole chat.
    await later();
    const last = (await say(one, id, 'Ostatni.')).data.message;
    await call('POST', '/api/chat/moderate', { cookie: author, body: { messageId: last.id, action: 'muteDay' } });
    assert.equal((await call('POST', '/api/chat', { cookie: one, body: { channel: 'global', text: 'Hej' } })).data.error.code, 'muted');
  });

  test('a deleted entry takes its votes and comments along, and leaves those of the others', async () => {
    const gone = await publish({ title: 'Wersja 9.9.8', body: '- Mapa.', big: BIG });
    const stays = await publish({ title: 'Wersja 9.9.9', body: '- Portret.', big: { ...BIG, name: 'Portrety' } });
    for (const { id } of [gone, stays]) {
      await vote(one, id, 'up');
      const { message } = (await say(one, id, 'Dobrze.')).data;
      await call('POST', '/api/chat/report', { cookie: two, body: { messageId: message.id } });
      await later();
    }
    assert.equal((await call('POST', '/api/author/news/delete', { cookie: author, body: { id: gone.id } })).status, 200);
    assert.deepEqual(await all('SELECT DISTINCT news_id FROM news_votes'), [{ news_id: stays.id }]);
    assert.deepEqual(await all('SELECT DISTINCT channel FROM chat_messages'), [{ channel: `news:${stays.id}` }]);
    assert.equal((await all('SELECT COUNT(*) AS count FROM chat_reports'))[0].count, 1);
    assert.equal((await vote(one, gone.id, 'up')).data.error.code, 'no_entry');
    assert.equal((await say(one, gone.id, 'Jeszcze słowo.')).data.error.code, 'no_entry');
    assert.equal((await call('GET', `/api/news/entry?id=${gone.id}`, { cookie: one })).data.error.code, 'no_entry');
  });

  test('an account deleted takes its vote and its comments along', async () => {
    const { id } = await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    await vote(one, id, 'up');
    await say(one, id, 'Dobrze.');
    await vote(two, id, 'up');
    const [{ id: account }] = await all("SELECT id FROM users WHERE login = 'pierwszy'");
    assert.equal((await call('DELETE', '/api/me', { cookie: one, body: { login: 'pierwszy' } })).status, 200);
    assert.equal((await all('SELECT COUNT(*) AS count FROM users WHERE id = ?', account))[0].count, 0);
    assert.equal((await all('SELECT COUNT(*) AS count FROM chat_messages'))[0].count, 0);
    assert.deepEqual((await vote(two, id, 'up')).data, { mine: 'up', up: 1, down: 0 });
    assert.equal((await all('SELECT COUNT(*) AS count FROM news_votes WHERE user_id = ?', account))[0].count, 0);
  });

  test('the author reads the votes by level groups with the comments beside them, answers, marks a published entry; nobody else gets in', async () => {
    const draft = news.drafts.find((one) => one.big?.question);
    let entry = await publish({ draft: draft.id, title: draft.title, body: draft.body });
    assert.deepEqual([entry.big, entry.offer], [null, draft.big]);
    const closed = [
      ['GET', '/api/author/news/comments?id=1'],
      ['POST', '/api/author/news/big', { id: entry.id }],
      ['POST', '/api/author/news/answer', { id: entry.id, text: 'x' }],
      ['POST', '/api/author/news/edit', { id: entry.id, title: 'x', body: 'y', big: BIG }],
    ];
    for (const [method, path, body] of closed) assert.equal((await call(method, path, { cookie: one, body })).status, 404, path);
    assert.equal((await call('POST', '/api/author/news/answer', { cookie: author, body: { id: entry.id, text: 'x' } })).status, 404);
    // One tap: with what the data offers, its text and its place as they were.
    [entry] = (await call('POST', '/api/author/news/big', { cookie: author, body: { id: entry.id } })).data.entries;
    assert.deepEqual([entry.big.name, entry.big.art, entry.big.question, entry.offer, entry.body, entry.editedAt], [draft.big.name, draft.big.art, draft.big.question, undefined, draft.body, undefined]);

    await vote(one, entry.id, 'up');
    await vote(two, entry.id, 'down');
    await vote(author, entry.id, 'up');
    await say(two, entry.id, 'Wolałem po staremu.');
    [entry] = (await get('/api/author/news', author)).entries;
    assert.deepEqual([entry.big.votes, entry.big.comments], [[[1, 0], [1, 0], [0, 1]], 1]);
    const { comments } = await get(`/api/author/news/comments?id=${entry.id}`, author);
    assert.deepEqual(comments.map(({ name, level, vote: way, text }) => ({ name, level, way, text })), [{ name: 'Mirogniew', level: 230, way: 'down', text: 'Wolałem po staremu.' }]);

    // The answer: over the comments for everyone, in both languages, off with an empty one.
    await call('POST', '/api/author/news/answer', { cookie: author, body: { id: entry.id, text: 'Dzięki!\r\nPoprawimy.' } });
    const asked = (await get(`/api/news/entry?id=${entry.id}`, one)).entry;
    assert.equal(asked.answer, 'Dzięki!\nPoprawimy.');
    assert.ok(asked.answeredAt > 0);
    await call('POST', '/api/author/news/answer', { cookie: author, body: { id: entry.id, text: ' ' } });
    assert.equal('answer' in (await get(`/api/news/entry?id=${entry.id}`, one)).entry, false);

    // Small again: nothing to rate, and its votes are back once it is bigger.
    await call('POST', '/api/author/news/big', { cookie: author, body: { id: entry.id, big: null } });
    assert.equal((await get('/api/news', one)).big.length, 0);
    assert.equal((await vote(one, entry.id, 'down')).data.error.code, 'no_entry');
    await call('POST', '/api/author/news/edit', { cookie: author, body: { id: entry.id, title: 'Po zmianie', body: 'Treść.', big: BIG } });
    assert.deepEqual((await get('/api/news', one)).big.map(({ name, title, up, down }) => [name, title, up, down]), [[BIG.name, 'Po zmianie', 2, 1]]);
    // A correction that says nothing of it leaves it bigger.
    await call('POST', '/api/author/news/edit', { cookie: author, body: { id: entry.id, title: 'Znowu', body: 'Treść.' } });
    assert.equal((await get('/api/news', one)).big[0].name, BIG.name);
  });

  test('a player in English reads the name, the question and the answer in English', async () => {
    const draft = news.drafts.find((one) => one.big?.question);
    const english = async (path) => (await server.fetch(path, { headers: { Cookie: one, 'X-Lang': 'en' } })).json();
    const entry = await publish({ draft: draft.id, title: draft.title, body: draft.body, big: draft.big });
    await publish({ title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG });
    await call('POST', '/api/author/news/answer', { cookie: author, body: { id: entry.id, text: 'Dzięki!' } });
    const { big } = await english('/api/news');
    assert.deepEqual(big.map((row) => row.name), [`[pl→en] ${BIG.name}`, enNews.drafts[draft.id].big.name]);
    assert.equal((await english(`/api/news/entry?id=${entry.id}`)).entry.answer, '[pl→en] Dzięki!');
  });

  test('the question: the day after, once a change, one a day, not to a newer account, one who voted, nor long after', async () => {
    const day = async (days, cookie = one) => (await call('GET', '/api/news/latest', { cookie, now: Date.now() + days * DAY })).data.ask;
    const told = (id, days, cookie = one) => call('POST', '/api/news/asked', { cookie, body: { id }, now: Date.now() + days * DAY });
    const first = await publish({ title: 'Wersja 9.9.7', body: '- Mapa.', big: BIG });
    await publish({ title: 'Wersja 9.9.8', body: '- Bez pytania.', big: { ...BIG, name: 'Bez pytania', question: '' } });
    const third = await publish({ title: 'Wersja 9.9.9', body: '- Portret.', big: { name: 'Portrety', art: BIG.art, question: 'A portrety?' } });
    assert.equal(await day(0), null);
    assert.deepEqual(await day(1), { id: first.id, question: BIG.question, talk: true });
    await told(first.id, 1);
    assert.equal(await day(1), null);
    assert.deepEqual(await day(2), { id: third.id, question: 'A portrety?', talk: true });
    // Asking about an older one again does not bring the newer back.
    await told(third.id, 2);
    await told(first.id, 3);
    assert.equal(await day(4), null);
    // Rated already, so nothing to ask.
    await vote(two, first.id, 'up');
    assert.equal((await day(1, two)).id, third.id);
    assert.equal(await day(news.votes.askDays + 2, two), null);
    const { cookie: fresh } = await signUp('nowsza');
    assert.equal(await day(1, fresh), null);
  });
});

describe('Oceny bez komentarzy (NEWS_COMMENTS wyłączone)', () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });

  test('a bigger change is rated, and nothing tells of comments nor takes one', async () => {
    const { cookie } = await signUp('szef');
    await call('POST', '/api/character', { cookie, body: { name: 'Szefowa', classId: 'mage', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 20').run();
    await (await db()).prepare("UPDATE users SET google_sub = 'szef', chat_rules_at = 1").run();
    const { data } = await call('POST', '/api/author/news', { cookie, body: { title: 'Wersja 9.9.9', body: '- Mapa.', big: BIG } });
    const [{ id }] = data.entries;
    assert.equal(data.talk, false);
    assert.equal((await call('POST', '/api/news/vote', { cookie, body: { id, vote: 'up' } })).data.up, 1);
    const [listed] = (await call('GET', '/api/news', { cookie })).data.big;
    assert.equal('comments' in listed, false);
    assert.equal((await call('GET', `/api/news/entry?id=${id}`, { cookie })).data.entry.talk, false);
    assert.equal((await call('POST', '/api/chat', { cookie, body: { channel: `news:${id}`, text: 'Hej' } })).data.error.code, 'no_entry');
    assert.equal((await call('GET', `/api/chat?channel=news:${id}`, { cookie })).data.error.code, 'no_entry');
  });
});
