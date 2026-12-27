// The choice of the server (DECISIONS.md, „Wybór serwera i strona dwóch
// serwerów”; src/server/servers.js, door.js): what the page is told of the
// servers, the one the account chose last, the points that wait for a first
// character wherever it is made, and what the author answers in one place for
// the players of both (insight-guests.js). Two Workers and two databases, as a
// release of the test version leaves them. All names are made up.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { useTwoServers } from './helpers/two-servers.js';

const DAY = 24 * 3600000;
const HERO = { classId: 'mage', appearance: 'female' };
const OPEN = { INSIGHT: 'on', INSIGHT_FOR: '', ENGLISH: 'on', FAKE_TRANSLATOR: 'on', TUTORIAL_TESTS: '', AUTHOR_LOGINS: 'szef' };

describe('the choice of the server', () => {
  const { other, ask, signUp, bases, turn } = useTwoServers(OPEN);
  const at = (server) => (server === '0' ? '/api' : `/api/s${server}`);
  const get = async (path, cookie, headers = {}) => (await ask('GET', path, { cookie, headers })).data;
  const codeOf = async (answer) => (await answer).data.error?.code ?? null;
  // A page starts on a server with the account, which so comes in there.
  const make = async (server, cookie, name) => {
    await get(`${at(server)}/me`, cookie);
    const { status, data } = await ask('POST', `${at(server)}/character`, { cookie, body: { ...HERO, name } });
    assert.equal(status, 201, JSON.stringify(data));
    return data.character;
  };
  const run = async (server, sql, ...binds) => (await bases())[server].prepare(sql).bind(...binds).run();
  const one = async (server, sql, ...binds) => (await bases())[server].prepare(sql).bind(...binds).first();

  test('the page is told which server it is on and which the account chose last, in its language', async () => {
    const { cookie } = await signUp('wybiera');
    const servers = async (server, headers) => (await get(`${at(server)}/me`, cookie, headers)).user.servers;
    assert.deepEqual(await servers('0'), { here: { id: '0', name: 'Serwer 0', at: 'Serwerze 0', art: 'village-market' }, last: null });
    assert.deepEqual((await servers('1')).here, { id: '1', name: 'Serwer 1', at: 'Serwerze 1', art: 'vyraj' });
    assert.equal((await servers('1', { 'X-Lang': 'en' })).here.name, 'Server 1');

    // Chosen on either of them, kept once.
    assert.equal((await ask('POST', '/api/me/server', { cookie, body: { server: '1' } })).status, 200);
    assert.deepEqual([(await servers('0')).last, (await servers('1')).last], ['1', '1']);
    assert.equal((await ask('POST', '/api/s1/me/server', { cookie, body: { server: '0' } })).status, 200);
    const again = await ask('POST', '/api/auth/login', { body: { identifier: 'wybiera', password: 'tajnehaslo1' } });
    assert.deepEqual([again.data.user.servers.here.id, again.data.user.servers.last], ['0', '0']);
    for (const server of ['2', '', null, 1]) assert.equal(await codeOf(ask('POST', '/api/me/server', { cookie, body: { server } })), 'no_server');
  });

  test('the servers to choose from, the new one first, each with the character the account has there', async () => {
    const { cookie } = await signUp('oglada');
    const list = async () => get('/api/servers', cookie);
    const fresh = await list();
    assert.deepEqual(fresh.servers.map(({ id, recommended = false, own, away = false }) => [id, recommended, own, away]), [['1', true, null, false], ['0', false, null, false]]);
    assert.match(fresh.servers[0].text, /^Nowy serwer\./);
    assert.equal(fresh.inviter, null);

    await make('0', cookie, 'Radomira');
    await make('1', cookie, 'Dobrawa');
    // The same by the door, for a page on the other server.
    for (const path of ['/api/servers', '/api/s1/servers']) {
      const [there, here] = (await get(path, cookie)).servers;
      assert.deepEqual([there.own.name, here.own.name], ['Dobrawa', 'Radomira'], path);
      assert.deepEqual([here.own.level, here.own.className, here.own.classId, here.own.appearance, Boolean(here.own.skin)], [1, 'Mag', 'mage', 'female', true]);
    }
    const [english] = (await get('/api/servers', cookie, { 'X-Lang': 'en' })).servers;
    assert.deepEqual([english.name, english.own.className], ['Server 1', 'Mage']);
  });

  test("a friend's server is told to one who came by the link, until he has a character anywhere", async () => {
    const friend = await signUp('zaprasza');
    await make('1', friend.cookie, 'Mirogniewa');
    const code = (await one(0, 'SELECT referral_code AS code FROM users WHERE id = ?', friend.id)).code;
    // Looked at before anyone signs in: she plays on server 1 only.
    assert.deepEqual(await get(`/api/referral?code=${code}`), { name: 'Mirogniewa', level: 1, classId: 'mage' });

    const { status, cookie } = await ask('POST', '/api/auth/register', { body: { login: 'zaproszony', email: 'zaproszony@example.com', password: 'tajnehaslo1', adult: true, ref: code } });
    assert.equal(status, 201);
    await run(0, "UPDATE users SET email_confirmed_at = created_at WHERE login = 'zaproszony'");
    const inviter = async () => (await get('/api/servers', cookie)).inviter;
    const { server, name, appearance } = await inviter();
    assert.deepEqual([server, name, appearance], ['1', 'Mirogniewa', 'female']);
    // With one on each, the server she chose last.
    await make('0', friend.cookie, 'Mirka');
    assert.deepEqual([(await inviter()).server, (await inviter()).name], ['0', 'Mirka']);
    await ask('POST', '/api/me/server', { cookie: friend.cookie, body: { server: '1' } });
    assert.equal((await inviter()).server, '1');
    assert.equal((await get(`/api/referral?code=${code}`)).name, 'Mirogniewa');

    await make('0', cookie, 'Nowina');
    assert.equal(await inviter(), null);
  });

  test('the points that waited for a first character go with it, once, on whichever server it is', async () => {
    const wait = (id, points) => run(0, 'UPDATE users SET system_points_waiting = system_points_waiting + ? WHERE id = ?', points, id);
    const left = async (id) => Object.values(await one(0, 'SELECT system_points_waiting, points_there FROM users WHERE id = ?', id));
    const has = async (server, cookie) => (await get(`${at(server)}/character`, cookie)).character.systemPoints;

    // A first character of server 0, for what one starts with.
    const plain = await signUp('zwykly');
    const start = (await make('0', plain.cookie, 'Zwykla')).systemPoints;

    const there = await signUp('tamten');
    await wait(there.id, 30);
    assert.equal((await make('1', there.cookie, 'Tamta')).systemPoints, start + 30);
    assert.deepEqual(await left(there.id), [0, 30]);
    for (let time = 0; time < 2; time += 1) await get('/api/s1/me', there.cookie);
    assert.equal(await has('1', there.cookie), start + 30);
    // What comes later, while none is on server 0, goes there too, and once
    // also when several of the account's pages start at one moment.
    await wait(there.id, 10);
    await Promise.all(Array.from({ length: 8 }, () => get('/api/s1/me', there.cookie)));
    assert.equal(await has('1', there.cookie), start + 40);
    assert.deepEqual(await left(there.id), [0, 40]);
    // And a later character here starts as anybody's.
    assert.equal((await make('0', there.cookie, 'Tutejsza')).systemPoints, start);

    // The first one here: the points are its, and none cross.
    const here = await signUp('tutejszy');
    await wait(here.id, 30);
    await get('/api/s1/me', here.cookie);
    assert.equal((await make('0', here.cookie, 'Pierwsza')).systemPoints, start + 30);
    assert.equal((await make('1', here.cookie, 'Druga')).systemPoints, start);
    assert.deepEqual(await left(here.id), [0, 0]);

    // Told but not kept, as when an answer is lost: told again, given once.
    const lost = await signUp('zgubiony');
    await make('1', lost.cookie, 'Zguba');
    await run(0, 'UPDATE users SET points_there = 25 WHERE id = ?', lost.id);
    for (let time = 0; time < 2; time += 1) await get('/api/s1/me', lost.cookie);
    assert.equal(await has('1', lost.cookie), start + 25);
  });

  describe('what the author answers in one place', () => {
    const cron = async () => (await other()).scheduled({ cron: '* * * * *', scheduledTime: new Date() });
    const member = async (server, id) => run(server, 'INSERT INTO insight_members (user_id, since, paid_until) VALUES (?, ?, ?)', id, Date.now() - DAY, Date.now() + 30 * DAY);
    const post = async (path, cookie, body) => {
      const answer = await ask('POST', path, { cookie, body });
      await run(0, 'UPDATE chat_messages SET created_at = created_at - 60000');
      return answer;
    };
    let author;
    let guest;
    let local;
    let topic;

    test('a player of server 1 writes on server 0 in the name of the character he plays there', async () => {
      author = await signUp('szef');
      local = await signUp('miejscowy');
      await run(0, "UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
      await run(0, 'UPDATE users SET chat_rules_at = 1');
      await make('0', author.cookie, 'Szefowa');
      await make('0', local.cookie, 'Sulimir');
      await member(0, local.id);
      guest = await signUp('gosc');
      await make('0', guest.cookie, 'Niegrana');
      await make('1', guest.cookie, 'Witomira');
      // His subscription is on server 1, and only there he is let in.
      assert.equal(await codeOf(ask('GET', '/api/s1/insight/talks', { cookie: guest.cookie })), 'no_insight');
      await member(1, guest.id);
      assert.equal(await codeOf(ask('GET', '/api/insight/talks', { cookie: guest.cookie })), 'no_insight');
      const { me } = await get('/api/s1/insight/talks', guest.cookie);
      assert.deepEqual([me.writes, me.opens, me.rulesAccepted], [true, true, false]);
      assert.equal(await codeOf(ask('POST', '/api/s1/insight/topics', { cookie: guest.cookie, body: { section: 'ideas', title: 'Mój temat', text: 'Coś.' } })), 'rules');
      await ask('POST', '/api/s1/insight/rules', { cookie: guest.cookie });

      const made = await post('/api/s1/insight/topics', guest.cookie, { section: 'ideas', title: 'Łowienie ryb', text: 'Chcę łowić.' });
      assert.equal(made.status, 201, JSON.stringify(made.data));
      topic = made.data.id;
      assert.equal((await post('/api/insight/posts', local.cookie, { topic, text: 'Ja też.' })).status, 201);
      const { first, posts } = await get(`/api/insight/topic?id=${topic}`, local.cookie);
      assert.deepEqual([first.name, first.look.classId, first.look.appearance, posts[0].name], ['Witomira', 'mage', 'female', 'Sulimir']);
      assert.equal((await get(`/api/s1/insight/topic?id=${topic}`, guest.cookie)).first.own, true);
      // Server 1 keeps no message of it, and nobody new shows among the accounts.
      assert.equal((await one(1, 'SELECT COUNT(*) AS count FROM chat_messages')).count, 0);
      const { counts, accounts } = await get('/api/author', author.cookie);
      assert.equal(counts.accounts, accounts.length);
      assert.ok(!accounts.some(({ login }) => login.includes(' ')));
    });

    test('the vote is one for the account, and what waits for it is known on server 1 too', async () => {
      const votes = async () => (await get('/api/s1/insight/pass', guest.cookie)).pass.news;
      await get('/api/s1/insight/talks', guest.cookie);
      assert.deepEqual(await votes(), { answers: 0, votes: 0, talks: false, toVote: false });
      assert.equal((await post('/api/insight/posts', author.cookie, { topic, text: 'Zrobimy.' })).status, 201);
      assert.deepEqual(await votes(), { answers: 1, votes: 0, talks: true, toVote: false });
      assert.equal((await get('/api/s1/news/latest', guest.cookie)).insight, 'answer');
      await get(`/api/s1/insight/topic?id=${topic}`, guest.cookie);
      assert.equal((await get('/api/s1/news/latest', guest.cookie)).insight, null);

      const vote = { title: 'Co najpierw?', words: 'Wybierz.', choices: [{ name: 'Ryby' }, { name: 'Grzyby' }], until: new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10) };
      const made = await ask('POST', '/api/insight/votes', { cookie: author.cookie, body: vote });
      assert.equal(made.status, 201, JSON.stringify(made.data));
      const { id } = made.data;
      assert.deepEqual([(await votes()).votes, (await votes()).toVote], [1, true]);
      assert.equal((await ask('POST', '/api/s1/insight/vote', { cookie: guest.cookie, body: { id, choice: 1 } })).status, 200);
      assert.equal((await get(`/api/s1/insight/vote?id=${id}`, guest.cookie)).vote.mine, 1);
      assert.equal((await one(0, 'SELECT COUNT(*) AS count FROM insight_ballots WHERE user_id = ?', guest.id)).count, 1);
      // Of one who has no subscription on server 1 nothing is asked.
      assert.equal((await get('/api/s1/news/latest', local.cookie)).insight, null);
    });

    test('the moderation, the translation and the hidden ones are of the talks, whatever server the page is on', async () => {
      const { posts } = await get(`/api/s1/insight/topic?id=${topic}`, guest.cookie);
      const [answer] = posts;
      const english = await ask('POST', '/api/s1/insight/posts/translate', { cookie: guest.cookie, headers: { 'X-Lang': 'en' }, body: { id: answer.id } });
      assert.equal(english.status, 200, JSON.stringify(english.data));
      assert.equal(english.data.id, answer.id);

      assert.equal((await ask('POST', '/api/s1/insight/posts/hide', { cookie: guest.cookie, body: { post: answer.id } })).data.hidden, 'Sulimir');
      assert.equal((await get(`/api/s1/insight/topic?id=${topic}`, guest.cookie)).posts.length, 1);
      await run(1, 'UPDATE characters SET level = 5');
      const { blocked } = await get('/api/s1/news/talk/hidden', guest.cookie);
      assert.deepEqual(blocked.map(({ name }) => name), ['Sulimir']);
      assert.deepEqual((await ask('POST', '/api/s1/news/talk/hidden', { cookie: guest.cookie, body: { id: blocked[0].id } })).data, { blocked: [] });
      assert.equal((await get(`/api/s1/insight/topic?id=${topic}`, guest.cookie)).posts.length, 2);

      // The author's page on server 1: his word is on the post, not on a
      // message of that server's chat with the same number.
      await make('1', author.cookie, 'Szefowa');
      const taken = await ask('POST', '/api/s1/insight/posts/moderate', { cookie: author.cookie, body: { messageId: answer.id, action: 'hide' } });
      assert.equal(taken.status, 200, JSON.stringify(taken.data));
      assert.equal((await get(`/api/insight/topic?id=${topic}`, local.cookie)).posts[0].gone, 'removed');
      assert.equal(await codeOf(ask('POST', '/api/s1/insight/posts/moderate', { cookie: guest.cookie, body: { messageId: answer.id, action: 'hide' } })), 'not_found');
    });

    test('a new name on server 1 comes to its posts, and a character deleted there takes them along', async () => {
      const name = async () => (await get(`/api/insight/topic?id=${topic}`, local.cookie)).first?.name;
      assert.equal((await ask('POST', '/api/s1/character/name', { cookie: guest.cookie, body: { name: 'Wichna' } })).status, 200);
      assert.equal(await name(), 'Witomira');
      await cron();
      assert.equal(await name(), 'Wichna');
      const told = async () => (await one(1, 'SELECT COUNT(*) AS count FROM insight_guests')).count;
      assert.equal(await told(), 1);

      assert.equal((await ask('DELETE', '/api/s1/character', { cookie: guest.cookie })).status, 200);
      await cron();
      assert.equal(await told(), 0);
      // The topic stays for the author's answer, without her words and name.
      assert.deepEqual((await get(`/api/insight/topic?id=${topic}`, local.cookie)).first.gone, 'removed');
      assert.equal((await one(0, 'SELECT COUNT(*) AS count FROM chat_messages WHERE guest IS NOT NULL')).count, 0);
      assert.equal((await one(0, 'SELECT COUNT(*) AS count FROM insight_guests')).count, 0);
      // His own character of server 0 is untouched.
      assert.equal((await get('/api/character', guest.cookie)).character.name, 'Niegrana');
    });

    test('an error reported on server 1 waits in the panel of server 0, and says where', async () => {
      const { cookie, id } = await signUp('zglasza');
      await make('1', cookie, 'Wszebora');
      const sent = await ask('POST', '/api/s1/bug-reports', { cookie, body: { text: 'Coś się nie zgadza na mapie.', screen: '#/walka' } });
      assert.equal(sent.status, 201, JSON.stringify(sent.data));
      assert.deepEqual(await one(0, 'SELECT character_id, character FROM bug_reports WHERE user_id = ?', id), { character_id: null, character: 'Serwer 1 · Wszebora · Mag, poziom 1, klasa 1' });
      assert.equal((await one(1, 'SELECT COUNT(*) AS count FROM bug_reports')).count, 0);
      // One whose e-mail has not come says so from there too.
      const waiting = await signUp('bezmaila', { confirmed: false });
      assert.equal((await ask('POST', '/api/s1/bug-reports', { cookie: waiting.cookie, body: { text: 'Nie przyszedł do mnie e-mail.' } })).status, 201);
      assert.equal(await codeOf(ask('POST', '/api/s1/bug-reports', { body: { text: 'Kto pyta, nie wiadomo.' } })), 'unauthorized');
    });
  });

  test('while the door is closed nothing of it shows, and with "authors" only to the author', async () => {
    const { cookie } = await signUp('zamkniety');
    const answers = async () => [(await get('/api/me', cookie)).user.servers ?? null, await codeOf(ask('GET', '/api/servers', { cookie })), (await ask('POST', '/api/me/server', { cookie, body: { server: '1' } })).status];
    assert.equal((await answers())[1], null);
    await turn({ ...OPEN, SERVERS: 'authors' });
    assert.deepEqual(await answers(), [null, 'not_found', 404]);
    await turn({ ...OPEN, SERVERS: '' });
    assert.deepEqual(await answers(), [null, 'not_found', 404]);
    assert.equal((await ask('GET', '/api/servers')).status, 404);
  });
});
