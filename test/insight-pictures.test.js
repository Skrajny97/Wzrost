// The author's own pictures in „Autorski Wgląd” (the author, 31.12.2026: „dodaj także opcję
// dodawania obrazków z telefonu dla mnie do Autorskiego Wglądu w głosowania i w ogóle”;
// src/server/insight-pictures.js): only he sends them, by the choices of a vote, over it and
// under his posts; everyone who reads the talks sees them, and one nothing shows goes.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import data from '../data/insight-talks.json' with { type: 'json' };
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
const { talks, votes: rules } = data;
const dayIn = (days) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(Date.now() + days * DAY));
// The first bytes tell a picture's kind; the rest is told apart by `mark`.
const PNG = (mark = 1) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, mark]);
const NOBODYS = `phone/${'0'.repeat(32)}-96x128`;

describe('Obrazki autora w Autorskim Wglądzie', () => {
  const { server, call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef', INSIGHT: 'on', TUTORIAL_TESTS: '', TEST_CLOCK: 'on', ENGLISH: 'on', FAKE_TRANSLATOR: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  // `until`: how long the subscription works, in days, null for none ever.
  const player = async (login, name, until = 80) => {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    if (until !== null) await run('INSERT INTO insight_members (user_id, since, paid_until) SELECT id, 1, ? FROM users WHERE login = ?', Date.now() + until * DAY, login);
    return cookie;
  };
  const get = async (path, cookie, options = {}) => (await call('GET', path, { cookie, ...options })).data;
  const post = (path, cookie, body = {}, options = {}) => call('POST', path, { cookie, body, ...options });
  const codeOf = async (answer) => (await answer).data.error?.code ?? null;
  const make = async (vote = POND) => {
    const { status, data: answer } = await post('/api/insight/votes', author, vote);
    assert.equal(status, 201, JSON.stringify(answer));
    return answer.id;
  };
  const cast = (cookie, id, choice, options) => post('/api/insight/vote', cookie, { id, choice }, options);
  const see = async (cookie, id, options) => (await get(`/api/insight/vote?id=${id}`, cookie, options)).vote;
  let author;
  let one;
  let two;

  beforeEach(async () => {
    author = await player('szef', 'Szefowa', null);
    await run("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
    one = await player('pierwszy', 'Radomira');
    two = await player('drugi', 'Mirogniew');
  });

  // A picture sent as the page sends it.
  const send = async (cookie, bytes = PNG(), [width, height] = [96, 128]) => {
    const form = new FormData();
    form.set('image', new Blob([bytes]), 'obrazek');
    form.set('width', String(width));
    form.set('height', String(height));
    const encoded = new Response(form);
    const answer = await server.fetch('/api/insight/pictures', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': encoded.headers.get('Content-Type') },
      body: new Uint8Array(await encoded.arrayBuffer()),
    });
    return { status: answer.status, data: await answer.json() };
  };
  const picture = async (mark, size) => {
    const { status, data: answer } = await send(author, PNG(mark), size);
    assert.equal(status, 201, JSON.stringify(answer));
    return answer.picture;
  };
  const idOf = (name) => /^phone\/([0-9a-f]{32})-/.exec(name)[1];
  const shown = (name) => server.fetch(`/api/insight/picture?id=${idOf(name)}`);
  const vote = (over = {}) => ({ title: 'Który strój wejdzie w lutym?', words: '', choices: [{ name: 'Zbroja', text: '', art: [] }, { name: 'Szata', text: '', art: [] }], until: dayIn(9), ...over });

  test('only the author sends a picture, and only a picture, of a megabyte at most', async () => {
    assert.match(await picture(1, [96, 128]), /^phone\/[0-9a-f]{32}-96x128$/);
    assert.equal(await codeOf(send(one)), 'not_found');
    assert.equal(await codeOf(send(author, new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))), 'invalid_image');
    for (const size of [[0, 128], [96, 4001], ['', ''], [9.5, 10]]) assert.equal(await codeOf(send(author, PNG(), size)), 'invalid_image', String(size));
    const large = new Uint8Array(1024 * 1024 + 1);
    large.set(PNG());
    const refused = await send(author, large);
    assert.deepEqual([refused.status, refused.data.error.code], [413, 'image_too_large']);
    assert.equal((await all('SELECT id FROM insight_pictures')).length, 1);
  });

  test('a vote shows them by its choices and over it, besides the pictures of the game', async () => {
    const [scene, ...own] = [await picture(1, [1200, 600]), await picture(2), await picture(3)];
    const art = [...own, rules.pictures[0]];
    const id = await make(vote({ scene, choices: [{ name: 'Zbroja', text: '', art }, { name: 'Szata', text: '', art: [] }] }));
    const seen = await see(one, id);
    assert.deepEqual([seen.scene, seen.choices.map((choice) => choice.art)], [scene, [art, []]]);
    assert.equal((await get('/api/insight/votes', one)).votes[0].scene, scene);
    // Corrected with one of them in place of both.
    const { status } = await post('/api/insight/votes/edit', author, { id, ...vote({ scene, choices: [{ name: 'Zbroja', text: '', art: own.slice(1) }, { name: 'Szata', text: '', art: [] }] }) });
    assert.equal(status, 200);
    assert.deepEqual((await see(one, id)).choices[0].art, own.slice(1));
    // None that was not sent, and no more than the data allow.
    const refused = (over) => codeOf(post('/api/insight/votes', author, vote(over)));
    assert.equal(await refused({ scene: NOBODYS }), 'invalid_art');
    assert.equal(await refused({ choices: [{ name: 'Zbroja', text: '', art: [NOBODYS] }, { name: 'Szata', text: '', art: [] }] }), 'invalid_art');
    const many = Array.from({ length: rules.phonePictures + 1 }, () => own[0]);
    assert.equal(await refused({ choices: [{ name: 'Zbroja', text: '', art: many }, { name: 'Szata', text: '', art: [] }] }), 'invalid_art');
    assert.equal(await refused({ choices: [{ name: 'Zbroja', text: '', art: ['phone/../../etc-1x1'] }, { name: 'Szata', text: '', art: [] }] }), 'invalid_art');
  });

  test('the picture comes as it was sent, by its own address, for a phone to keep', async () => {
    const answer = await shown(await picture(7));
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get('content-type'), 'image/png');
    assert.match(answer.headers.get('cache-control'), /immutable/);
    assert.match(answer.headers.get('content-security-policy'), /sandbox/);
    assert.deepEqual([...new Uint8Array(await answer.arrayBuffer())], [...PNG(7)]);
    assert.equal((await shown(NOBODYS)).status, 400);
    assert.equal((await server.fetch('/api/insight/picture?id=1')).status, 400);
  });

  test('under his posts: a new announcement, an answer, and one corrected; nobody else puts any', async () => {
    const [first, second, third] = [await picture(1), await picture(2), await picture(3)];
    await post('/api/insight/rules', author);
    await post('/api/insight/rules', one);
    const news = await post('/api/insight/topics', author, { section: 'news', title: 'Stroje na luty', text: 'Tak będą wyglądać.', pictures: [second, first] });
    assert.equal(news.status, 201, JSON.stringify(news.data));
    const topic = async (id) => get(`/api/insight/topic?id=${id}`, two);
    const opened = await topic(news.data.id);
    assert.deepEqual(opened.first.pictures, [second, first]);
    const idea = (await post('/api/insight/topics', one, { section: 'ideas', title: 'Nowy strój', text: 'Może zbroja?' })).data;
    const said = await post('/api/insight/posts', author, { topic: idea.id, text: 'Na przykład taka.', pictures: [third], after: 0 });
    assert.equal(said.status, 201, JSON.stringify(said.data));
    assert.deepEqual(said.data.posts.at(-1).pictures, [third]);
    // Without a picture nothing is said of any.
    assert.ok(!('pictures' in (await topic(idea.id)).first));
    const said_ = (await topic(idea.id)).posts[0].id;
    const corrected = await post('/api/insight/posts/edit', author, { post: said_, text: 'Na przykład te dwie.', pictures: [first, third] });
    assert.deepEqual(corrected.data.pictures, [first, third]);
    assert.deepEqual((await topic(idea.id)).posts[0].pictures, [first, third]);
    // Words corrected alone leave the pictures.
    await post('/api/insight/posts/edit', author, { post: said_, text: 'Te dwie.' });
    assert.deepEqual((await topic(idea.id)).posts[0].pictures, [first, third]);
    assert.equal(await codeOf(post('/api/insight/posts', one, { topic: idea.id, text: 'A moja?', pictures: [first], after: 0 })), 'author_only');
    assert.equal(await codeOf(post('/api/insight/posts', author, { topic: idea.id, text: 'Tyle.', pictures: Array.from({ length: talks.pictures + 1 }, () => first), after: 0 })), 'invalid_art');
    assert.equal(await codeOf(post('/api/insight/posts', author, { topic: idea.id, text: 'Taka.', pictures: [NOBODYS], after: 0 })), 'invalid_art');
  });

  test('one that nothing shows goes a day after it came; those in a vote or under a post stay', async () => {
    const [scene, choice, under, loose, fresh] = [await picture(1), await picture(2), await picture(3), await picture(4), await picture(5)];
    await make(vote({ scene, choices: [{ name: 'Zbroja', text: '', art: [choice] }, { name: 'Szata', text: '', art: [] }] }));
    await post('/api/insight/rules', author);
    assert.equal((await post('/api/insight/topics', author, { section: 'news', title: 'Stroje na luty', text: 'Tak będą wyglądać.', pictures: [under] })).status, 201);
    await run('UPDATE insight_pictures SET created_at = created_at - ? WHERE id != ?', DAY + 1, idOf(fresh));
    const last = await picture(6);
    const kept = (await all('SELECT id FROM insight_pictures')).map((row) => row.id).sort();
    assert.deepEqual(kept, [scene, choice, under, fresh, last].map(idOf).sort());
    assert.equal((await shown(loose)).status, 400);
  });
});
