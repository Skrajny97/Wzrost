// The votes of „Autorski Wgląd” (the author, 26.12.2026: „branie udziału w
// głosowaniach przed wdrożeniem danych modułów”; src/server/insight-votes.js):
// the author makes, corrects, ends and takes away a vote; an account whose
// subscription works votes once and changes its vote until the end; how the
// others voted goes out only after one's own vote or after the end.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import data from '../data/insight-talks.json' with { type: 'json' };
import { warsawDayEnd } from '../src/server/gift-codes.js';
import { sharesOf } from '../src/server/insight-votes.js';
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
const { votes: rules } = data;
// A day as the author's form sends it, `days` from now.
const dayIn = (days) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(Date.now() + days * DAY));
const POND = {
  title: 'Co złowimy w Stawie Midasa?',
  words: 'Staw stoi w Obozie.\n\nCzas coś w nim złowić.',
  scene: rules.scenes[1],
  choices: [
    { name: 'Ryby do Gotowania', text: 'Nowe potrawy z ryb.', art: [rules.pictures[0]] },
    { name: 'Skrzynki z dna', text: '', art: [] },
    { name: 'Jedno i drugie', text: 'Raz na dwa dni.', art: rules.pictures.slice(0, 2) },
  ],
  until: dayIn(9),
};

test('the shares are whole percents that make a hundred together', () => {
  assert.deepEqual(sharesOf([21, 13, 7]), [51, 32, 17]);
  assert.deepEqual(sharesOf([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(sharesOf([0, 0]), [0, 0]);
  assert.deepEqual(sharesOf([5, 0]), [100, 0]);
  for (const counts of [[1, 2, 4, 8, 16], [3, 3, 1], [999, 1], [1, 6]]) assert.equal(sharesOf(counts).reduce((sum, share) => sum + share, 0), 100, String(counts));
});

describe('Głosowania w Autorskim Wglądzie', () => {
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

  test('only the author makes a vote, as the data allow it, and it goes on through its last day in Poland', async () => {
    const moderator = await player('moder', 'Witomira', null);
    await run("UPDATE users SET chat_moderator = 1 WHERE login = 'moder'");
    for (const cookie of [one, moderator]) for (const path of ['votes', 'votes/edit', 'votes/end', 'votes/delete']) assert.equal(await codeOf(post(`/api/insight/${path}`, cookie, { id: 1, ...POND })), 'not_found', path);

    const wrong = (change) => codeOf(post('/api/insight/votes', author, { ...POND, ...change }));
    const choice = (change) => ({ choices: [{ ...POND.choices[0], ...change }, POND.choices[1]] });
    assert.equal(await wrong({ title: 'ab' }), 'invalid_title');
    assert.equal(await wrong({ title: 'x'.repeat(rules.title.max + 1) }), 'invalid_title');
    assert.equal(await wrong({ words: 'x'.repeat(rules.words + 1) }), 'invalid_words');
    assert.equal(await wrong({ scene: 'art/../../secret' }), 'invalid_scene');
    assert.equal(await wrong({ choices: POND.choices.slice(0, rules.choices.min - 1) }), 'invalid_choices');
    assert.equal(await wrong({ choices: Array.from({ length: rules.choices.max + 1 }, () => POND.choices[0]) }), 'invalid_choices');
    assert.equal(await wrong({ choices: 'abc' }), 'invalid_choices');
    assert.equal(await wrong(choice({ name: ' ' })), 'invalid_name');
    assert.equal(await wrong(choice({ name: 'x'.repeat(rules.name + 1) })), 'invalid_name');
    assert.equal(await wrong(choice({ text: 'x'.repeat(rules.sentence + 1) })), 'invalid_text');
    assert.equal(await wrong(choice({ art: ['art/../../secret'] })), 'invalid_art');
    assert.equal(await wrong(choice({ art: rules.pictures.slice(0, rules.picturesPerChoice + 1) })), 'invalid_art');
    for (const until of [dayIn(-1), dayIn(rules.days + 2), '2027-13-45', 'jutro', null]) assert.equal(await wrong({ until }), 'invalid_until', String(until));
    assert.deepEqual(await all('SELECT id FROM insight_votes'), []);

    const id = await make();
    const vote = await see(one, id);
    assert.deepEqual([vote.title, vote.words, vote.scene, vote.open, vote.mine, vote.endsAt], [POND.title, POND.words, POND.scene, true, null, warsawDayEnd(POND.until)]);
    assert.deepEqual(vote.choices, POND.choices);
    // The first picture where none was picked, and the last day may be today.
    assert.equal((await see(one, await make({ ...POND, scene: undefined, until: dayIn(0) }))).scene, rules.scenes[0]);
  });

  test('an account votes once and changes its vote; how the others voted it hears only then', async () => {
    const id = await make();
    assert.equal((await cast(two, id, 0)).status, 200);
    const before = await get(`/api/insight/vote?id=${id}`, one);
    assert.doesNotMatch(JSON.stringify([before, await get('/api/insight/votes', one)]), /"(share|votes)":\d|"edit"|"make"/);
    for (const choice of [-1, 3, 1.5, '0', null, undefined]) assert.equal(await codeOf(cast(one, id, choice)), 'invalid_choice', String(choice));
    assert.equal((await see(one, id)).mine, null);

    const { vote } = (await cast(one, id, 2)).data;
    assert.deepEqual([vote.mine, vote.votes, vote.choices.map(({ share }) => share)], [2, 2, [50, 0, 50]]);
    const changed = (await cast(one, id, 0)).data.vote;
    assert.deepEqual([changed.mine, changed.votes, changed.choices.map(({ share }) => share)], [0, 2, [100, 0, 0]]);
    assert.deepEqual((await see(one, id)).choices.map(({ share }) => share), [100, 0, 0]);
    await Promise.all([cast(one, id, 1), cast(one, id, 1)]);
    assert.equal((await all('SELECT COUNT(*) AS count FROM insight_ballots'))[0].count, 2);
    assert.deepEqual((await get('/api/insight/votes', one)).votes.map(({ id: listed, title, open, mine }) => [listed, title, open, mine]), [[id, POND.title, true, 1]]);
    assert.equal(await codeOf(cast(one, 999, 0)), 'no_vote');
    assert.equal(await codeOf(call('GET', '/api/insight/vote?id=999', { cookie: one })), 'no_vote');
  });

  test('once it is over nobody votes and everyone who reads the talks sees how it went', async () => {
    const id = await make();
    await cast(two, id, 1);
    const later = { now: warsawDayEnd(POND.until) };
    assert.equal(await codeOf(cast(one, id, 0, { now: later.now - 1000 })), null);
    assert.equal(await codeOf(cast(one, id, 1, later)), 'ended');
    const lapsed = await player('dawny', 'Dobrawa', 1);
    assert.equal((await see(lapsed, id)).votes, undefined);
    const over = await see(lapsed, id, later);
    assert.deepEqual([over.open, over.mine, over.votes, over.choices.map(({ share }) => share)], [false, null, 2, [50, 50, 0]]);
  });

  test('one whose subscription is over reads and does not vote, his vote stays; one silenced in the chat votes, a stranger sees nothing', async () => {
    const id = await make();
    await cast(one, id, 0);
    await run("UPDATE insight_members SET paid_until = 1 WHERE user_id = (SELECT id FROM users WHERE login = 'pierwszy')");
    assert.equal(await codeOf(cast(one, id, 1)), 'insight_over');
    assert.deepEqual([(await see(one, id)).mine, (await see(one, id)).votes], [0, 1]);
    await run("UPDATE users SET chat_muted_until = ? WHERE login = 'drugi'", Date.now() + DAY);
    assert.equal((await cast(two, id, 0)).data.vote.votes, 2);
    const stranger = await player('obcy', 'Sulimir', null);
    assert.equal(await codeOf(cast(stranger, id, 1)), 'no_insight');
    assert.equal(await codeOf(call('GET', `/api/insight/vote?id=${id}`, { cookie: stranger })), 'no_insight');
  });

  test('the author sees the votes at once, corrects one, ends it, opens it again and takes it away; a voted one keeps its number of choices', async () => {
    const id = await make();
    const edit = (change) => post('/api/insight/votes/edit', author, { id, ...POND, ...change });
    // Before the first vote also the choices come and go.
    assert.equal((await edit({ choices: POND.choices.slice(0, 2) })).data.vote.choices.length, 2);
    assert.equal((await edit({})).data.vote.edit.voted, false);
    await cast(one, id, 2);
    const { vote, make: allowed } = await get(`/api/insight/vote?id=${id}`, author);
    assert.deepEqual([vote.mine, vote.votes, vote.choices[2].share, vote.edit.voted, vote.edit.title, allowed.scenes.length], [null, 1, 100, true, POND.title, rules.scenes.length]);
    assert.equal(await codeOf(edit({ choices: POND.choices.slice(0, 2) })), 'voted');
    const corrected = (await edit({ title: 'Co wyłowimy?', until: dayIn(20) })).data.vote;
    assert.deepEqual([corrected.title, corrected.endsAt, corrected.votes], ['Co wyłowimy?', warsawDayEnd(dayIn(20)), 1]);

    const ended = (await post('/api/insight/votes/end', author, { id })).data.vote;
    assert.equal(ended.open, false);
    assert.equal(await codeOf(post('/api/insight/votes/end', author, { id })), 'ended');
    assert.equal(await codeOf(cast(two, id, 0)), 'ended');
    assert.equal((await see(two, id)).votes, 1);
    assert.equal((await edit({})).data.vote.open, true);
    assert.equal((await cast(two, id, 0)).status, 200);

    assert.deepEqual((await post('/api/insight/votes/delete', author, { id })).data, { deleted: id });
    assert.deepEqual([await all('SELECT * FROM insight_votes'), await all('SELECT * FROM insight_ballots')], [[], []]);
    for (const path of ['votes/edit', 'votes/end', 'votes/delete']) assert.equal(await codeOf(post(`/api/insight/${path}`, author, { id, ...POND })), 'no_vote', path);
  });

  test('the open ones come first, and a new one lights the dot of those who may vote until they look at the list', async () => {
    const lapsed = await player('dawny', 'Dobrawa', -1);
    const dot = async (cookie) => (await get('/api/news/latest', cookie)).insight;
    for (const cookie of [one, lapsed]) await get('/api/insight/talks', cookie);
    const old = await make({ ...POND, title: 'Stare głosowanie' });
    await post('/api/insight/votes/end', author, { id: old });
    assert.equal(await dot(one), null);
    const first = await make({ ...POND, title: 'Pierwsze' });
    const second = await make({ ...POND, title: 'Drugie' });
    assert.deepEqual([await dot(one), await dot(lapsed)], ['vote', null]);
    const { waits } = await get('/api/insight/talks', one);
    assert.deepEqual([waits.votes, (await get('/api/insight/votes', one)).votes.map(({ id }) => id)], [true, [second, first, old]]);
    assert.deepEqual([await dot(one), (await get('/api/insight/talks', one)).waits.votes], [null, false]);
  });

  test('a player in English reads what the author wrote in English', async () => {
    const id = await make();
    const { vote } = await (await server.fetch(`/api/insight/vote?id=${id}`, { headers: { Cookie: one, 'X-Lang': 'en' } })).json();
    assert.deepEqual([vote.title, vote.words], [`[pl→en] ${POND.title}`, '[pl→en] Staw stoi w Obozie.\n\n[pl→en] Czas coś w nim złowić.']);
    assert.deepEqual(vote.choices[1], { name: '[pl→en] Skrzynki z dna', text: '', art: [] });
    assert.equal((await see(one, id)).title, POND.title);
  });
});
