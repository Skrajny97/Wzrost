// The Sala Narad of the guild's gród in squares (src/client/guild-hall.js, src/server/
// guild-hall.js; DECISIONS.md, „Sala Narad w kafelkach”; the author, 28.12.2026: „musimy
// je powoli zmieniać na kafelki itp. ładniejsze, przystępniejsze GUI jak w Tablicy zleceń w
// Osadzie”). Its first page says of each part what the part itself would, in one answer
// that marks nothing as read, and has the dots of the tabs of before; each part opens as it
// was, a view deeper, with the way back. The names are synthetic.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import guilds from '../data/guilds.json' with { type: 'json' };
import english from '../data/en/guilds.json' with { type: 'json' };
import { narratorPage, settled } from './helpers/narrator-page.js';
import { useServer } from './helpers/server.js';

const { board: BOARD, tabs: TABS, rules } = guilds;
const WORDS = BOARD.hall.texts;
const PLACE = BOARD.places.find(({ id }) => id === 'hall');
const PARTS = ['members', 'guild', 'forum', 'chronicle', 'stall'];

test('the Sala Narad begins with its own page, and has a word for each of its parts in both languages', () => {
  assert.deepEqual(PLACE.parts, ['hall', ...PARTS]);
  assert.deepEqual(Object.keys(english.board.hall.texts), Object.keys(WORDS));
});

describe('the server', () => {
  const { call, db, server, signUp } = useServer({ GUILD_BOARD: 'on', GUILD_FORUM: 'on', ENGLISH: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const cookies = {};
  const as = (who, method, path, body) => call(method, path, { cookie: cookies[who], body });
  const hall = async (who) => (await as(who, 'GET', '/api/guild/hall')).data;
  const dots = async (who) => (await as(who, 'GET', '/api/guild/todo')).data.todo;
  beforeEach(async () => {
    for (const [login, name] of [['lider', 'Lider'], ['druh', 'Druh'], ['obcy', 'Obcy']]) {
      ({ cookie: cookies[login] } = await signUp(login));
      await as(login, 'POST', '/api/character', { name, classId: 'mage', appearance: 'female' });
    }
    await run('UPDATE characters SET level = 60, class_level = 25, gold = 100000, seen_at = ?', Date.now());
    await run('UPDATE users SET chat_rules_at = 1');
    await as('lider', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const guildId = (await as('lider', 'GET', '/api/guild')).data.guild.id;
    await as('lider', 'POST', '/api/guild/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/guild/accept', { guildId });
  });

  test('tells how many members there are, how many may be, and how many are in the game, as their list does; the applications to those who decide alone', async () => {
    assert.deepEqual([(await as('obcy', 'GET', '/api/guild/hall')).status, (await as('obcy', 'GET', '/api/guild/hall')).data.error.code], [409, 'no_guild']);
    await run("UPDATE users SET seen_at = CASE login WHEN 'lider' THEN ? ELSE 1 END", Date.now());
    const { members } = await hall('lider');
    const { guild } = (await as('lider', 'GET', '/api/guild')).data;
    assert.deepEqual(members, { count: guild.members.length, size: guild.size, online: guild.members.filter((one) => one.online).length, waiting: 0 });
    assert.deepEqual([members.count, members.online], [2, 1]);

    const { status, data } = await as('obcy', 'POST', '/api/guild/apply', { guildId: guild.id, word: 'Chętnie pomogę.' });
    assert.equal(status, 200, JSON.stringify(data).slice(0, 200));
    assert.deepEqual([(await hall('lider')).members.waiting, (await hall('druh')).members.waiting], [1, 0]);
    assert.deepEqual([(await dots('lider')).members, (await dots('druh')).members], [true, false]);
  });

  test('tells the Forum’s topics and those with something new, the newest announcement and the newest line of the Kronika, and a look puts no dot out', async () => {
    await run('DELETE FROM chat_messages');
    const empty = await hall('druh');
    assert.deepEqual([empty.notice, empty.forum, empty.chronicle], [null, { topics: 0, fresh: 0 }, null]);

    const topic = (kind, title) => as('lider', 'POST', '/api/guild/forum/topics', { kind, title, text: 'Treść wpisu.' });
    const spaced = () => run('UPDATE chat_messages SET created_at = created_at - 60000');
    assert.equal((await topic('talk', 'Kto za Bramę?')).status, 201);
    await spaced();
    assert.equal((await topic('notice', 'Jutro oblężenie')).status, 201);
    const guildId = (await as('lider', 'GET', '/api/guild')).data.guild.id;
    const line = (key, params) => run("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system, chronicle) SELECT ?, user_id, id, name, 1, class_id, '-', 1, 1, ? FROM characters WHERE name = 'Lider'", `guild:${guildId}`, JSON.stringify({ key, params }));
    await line('joined', { name: 'Druh' });
    await line('warden', { name: 'Lider' });
    const seen = await hall('druh');
    assert.deepEqual([seen.notice.title, seen.notice.unread, seen.notice.topic.answers], ['Jutro oblężenie', true, 0]);
    // The announcement itself lights the other part, not the Forum's.
    assert.deepEqual([seen.forum, seen.chronicle.text], [{ topics: 2, fresh: 1 }, 'Lider zostaje Strażnikiem Sztandaru.']);
    assert.equal((await dots('druh')).forum, true);
    assert.deepEqual((await hall('druh')).forum, { topics: 2, fresh: 1 });
    // One who wrote them has nothing new; and once the Forum was looked at, neither has the other.
    assert.deepEqual((await hall('lider')).forum, { topics: 2, fresh: 0 });
    await as('druh', 'GET', '/api/guild/forum');
    assert.deepEqual([(await hall('druh')).forum, (await dots('druh')).forum], [{ topics: 2, fresh: 0 }, false]);
    // In the page's language.
    const { chronicle } = await (await server.fetch('/api/guild/hall', { headers: { Cookie: cookies.druh, 'X-Lang': 'en' } })).json();
    assert.equal(chronicle.text, english.chronicle.texts.warden.replace('{name}', 'Lider'));
  });

  test('tells the Znaki Gildii as the Kram does', async () => {
    await run("INSERT INTO guild_marks (character_id, earned, spent, version) SELECT id, 120, 45, 1 FROM characters WHERE name = 'Druh'");
    assert.deepEqual([(await hall('druh')).marks, (await as('druh', 'GET', '/api/guild/stall')).data.stall.marks.left], [75, 75]);
  });
});

describe('the server without the Forum', () => {
  const { call, signUp } = useServer({ GUILD_BOARD: 'on' });
  test('has no square for it and tells nothing of it', async () => {
    const { cookie } = await signUp('lider');
    const { board } = { board: (await call('GET', '/api/content', { cookie })).data.guildBoard };
    assert.deepEqual([board.places.find(({ id }) => id === 'hall').parts, board.hall], [['hall', ...PARTS.filter((id) => id !== 'forum')], WORDS]);
  });
});

describe('the Sala Narad on the page', () => {
  const page = narratorPage();
  const HALL = { members: { count: 24, size: 30, online: 7, waiting: 0 }, notice: { id: 9, title: 'Jutro oblężenie', name: 'Lider', at: 1, topic: { id: 7, answers: 0 } }, forum: { topics: 5, fresh: 2 }, chronicle: { id: 1, at: 1, text: 'Nowy członek gildii: Druh.' }, marks: 1401 };
  const place = { ...PLACE, line: PLACE.lineForum };
  let answer;
  let todo;
  let help;
  let state;
  let kept;
  let screen;
  let mounted;
  let opened;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, history: globalThis.history };
    globalThis.history = { state: null, pushState: (value, _, hash) => ((globalThis.history.state = value), (globalThis.location.hash = hash)), replaceState() {}, go: (by) => opened.push(['back', by]) };
    globalThis.location.replace = (hash) => opened.push(['to', hash]);
    globalThis.HashChangeEvent ??= class {};
    globalThis.window.dispatchEvent = () => true;
    state.content = { ...state.content, guildTabs: TABS, guildBoard: { ...BOARD, hall: WORDS } };
    globalThis.fetch = async (path) => {
      const answers = { '/api/guild/hall': answer, '/api/guild/todo': { todo, help, asked: 0 }, '/api/chat/latest': { latest: 0, conversations: [], mentions: { private: {} }, guild: { name: 'Gildia', tag: 'GP', latest: 0, notice: 9 }, seen: { notice: 9 } } };
      const found = answers[String(path)];
      return new Response(JSON.stringify(found ?? { error: { code: 'none', message: 'Nie ma.' } }), { status: found ? 200 : 500 });
    };
  });
  after(() => {
    mounted?.unmount();
    globalThis.fetch = kept.fetch;
    globalThis.history = kept.history;
    state.content = kept.content;
  });
  let id = 100;
  beforeEach(() => {
    opened = [];
    answer = HALL;
    todo = { trials: true, forum: true };
    help = 0;
    globalThis.history.state = null;
  });
  // Each look as another character: what one was told is not another's.
  async function open(part, mounts = {}, same = false) {
    mounted?.unmount();
    const chat = await import('../src/client/chat-news.js');
    const { setCharacter } = await import('../src/client/state.js');
    if (!same) setCharacter({ id: (id += 1), name: 'Druh', features: ['community'], tutorial: null, guildTag: 'GP' });
    await chat.checkChat({ now: true });
    const { mountGuildHall } = await import('../src/client/guild-hall.js');
    screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mounted = mountGuildHall(screen, place, part, mounts);
    await settled();
    await settled();
  }
  const under = (node, name) => node.find((one) => one.classList.contains(name));
  // Its words, a short one kept with the next (held in threads.js) as any other.
  const said = (node, name) => under(node, name).map((one) => one.textContent.replaceAll('\u00a0', ' '));
  const doors = () => under(screen, 'combat-door').map((door) => [said(door, 'combat-door-name')[0], said(door, 'combat-door-note')[0] ?? null, under(door, 'community-dot').length === 1]);

  test('a square for each part in the order of its tabs, with what is there now and the dot of its tab; the newest announcement over them', async () => {
    await open('hall');
    assert.deepEqual([said(screen, 'page-title'), said(screen, 'page-subtitle')], [['Sala Narad'], ['Członkowie, ogłoszenia, Forum, Kronika i Kram']]);
    assert.deepEqual(doors(), [
      ['Członkowie', '24 z 30, w grze: 7', false],
      ['Ogłoszenia i pomoc', 'Ranking i bohaterowie', false],
      ['Forum', 'Nowe: 2', true],
      ['Kronika', 'Nowy członek gildii: Druh.', false],
      ['Kram', `Twoje Znaki: ${(1401).toLocaleString('pl-PL').replaceAll('\u00a0', ' ')}`, false],
    ]);
    assert.deepEqual(under(screen, 'combat-door').map((door) => door.getAttribute('href')), PARTS.map((part) => `#/gildia/${part}`));
    for (const door of under(screen, 'combat-door')) assert.equal(door.find((one) => one.tagName === 'IMG').length, 1);
    assert.deepEqual(under(screen, 'notice-card').map((card) => [card.getAttribute('href'), said(card, 'notice-card-text')[0].startsWith('Jutro oblężenie')]), [['#/gildia/forum/7', true]]);
    // A tap opens the part a view deeper, and „Powrót” leads to the gród.
    under(screen, 'combat-door')[3].click();
    assert.deepEqual([globalThis.location.hash, globalThis.history.state], ['#/gildia/chronicle', { gildia: 1 }]);
    globalThis.history.state = null;
    under(screen, 'back-button')[0].click();
    assert.deepEqual(opened, [['to', '#/gildia']]);
  });

  test('what waits there in place of what there is: applications to decide, help to give; and nothing yet', async () => {
    answer = { ...HALL, members: { ...HALL.members, waiting: 2 }, forum: { topics: 5, fresh: 0 } };
    todo = { members: true, guild: true };
    help = 3;
    await open('hall');
    assert.deepEqual(doors().slice(0, 3), [['Członkowie', 'Zgłoszenia: 2', true], ['Ogłoszenia i pomoc', 'Czeka na pomoc: 3', true], ['Forum', 'Tematy: 5', false]]);
    answer = { ...HALL, notice: null, forum: { topics: 0, fresh: 0 }, chronicle: null, marks: 0 };
    todo = {};
    await open('hall');
    assert.deepEqual([doors().slice(2), under(screen, 'notice-card').length], [[['Forum', 'Nie ma jeszcze tematów', false], ['Kronika', 'Jeszcze pusta', false], ['Kram', 'Twoje Znaki: 0', false]], 0]);
  });

  test('without an answer the squares still lead on; the next look has the last one at once', async () => {
    answer = null;
    await open('hall');
    assert.deepEqual(doors().map(([name, line]) => [name, line]), ['Członkowie', 'Ogłoszenia i pomoc', 'Forum', 'Kronika', 'Kram'].map((name) => [name, null]));
    answer = HALL;
    await open('hall');
    answer = null;
    await open('hall', {}, true);
    assert.equal(doors()[0][1], '24 z 30, w grze: 7');
  });

  test('a part is what it was, without the tabs, under its own name and with the way back to the first page', async () => {
    const parts = [];
    const mounts = Object.fromEntries(PARTS.map((part) => [part, (body) => (parts.push(part), body.append(`część ${part}`), { unmount: () => parts.push(`koniec ${part}`) })]));
    for (const [part, name] of [['members', 'Członkowie'], ['guild', 'Ogłoszenia i pomoc'], ['forum', 'Forum'], ['chronicle', 'Kronika'], ['stall', 'Kram']]) {
      await open(part, mounts);
      assert.deepEqual([said(screen, 'page-title'), said(screen, 'page-subtitle'), said(screen, 'guild-body'), under(screen, 'chat-tabs').length], [[name], ['Sala Narad'], [`część ${part}`], 0]);
      opened = [];
      under(screen, 'back-button')[0].click();
      globalThis.history.state = { gildia: 2 };
      under(screen, 'back-button')[0].click();
      globalThis.history.state = null;
      assert.deepEqual(opened, [['to', '#/gildia/hall'], ['back', -1]]);
    }
    mounted.unmount();
    mounted = null;
    assert.deepEqual(parts, PARTS.flatMap((part) => [part, `koniec ${part}`]));
  });
});
