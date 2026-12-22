// The switch of the Salon Gier in the iPhone app (src/server/parlour.js; the
// author's D2 B): on, the app has the Salon as a browser does; off, every
// way to a game of chance or a stake is closed there and unsaid, the cards'
// training stays, and a browser loses nothing.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { GAMES } from '../src/server/platform.js';
import { useServer } from './helpers/server.js';

const APP = { 'X-Insight-App': 'ios/1' };

describe('the Salon Gier in the iPhone app', () => {
  const { server, call, db, signUp } = useServer({ SETTLEMENT: 'on', CARDS: 'on', ARENA: 'on', ENGLISH: 'on', AUTHOR_LOGINS: 'szef' });
  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds).run();
  const ask = async (method, path, { cookie, body, lang } = {}) => {
    const headers = { ...APP, ...(cookie && { Cookie: cookie }), ...(lang && { 'X-Lang': lang }), ...(body && { 'Content-Type': 'application/json' }) };
    const response = await server.fetch(path, { method, headers, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  const player = async (name) => {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    await sql('UPDATE characters SET level = 40, class_level = 40, gold = 100000 WHERE name = ?', name);
    assert.equal((await call('POST', '/api/cards/starter', { cookie })).status, 200);
    await call('POST', '/api/chat/rules', { cookie, body: {} });
    await call('GET', '/api/chat/latest', { cookie });
    return cookie;
  };
  const idOf = async (name) => (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first('id');
  const gold = async (name) => (await db()).prepare('SELECT gold FROM characters WHERE name = ?').bind(name).first('gold');
  const turn = async (open) => {
    const { cookie } = await signUp('szef');
    await sql("UPDATE users SET google_sub = 'author' WHERE login = 'szef'");
    const answer = await call('POST', '/api/author/ios-parlour', { cookie, body: { open } });
    assert.deepEqual([answer.status, answer.data], [200, { open }]);
    assert.deepEqual((await call('GET', '/api/author/ios-parlour', { cookie })).data, { open });
    return cookie;
  };

  test('only the author reads and turns it; it is on until then', async () => {
    const cookie = await player('Gracz');
    assert.equal((await call('GET', '/api/author/ios-parlour', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/author/ios-parlour', { cookie, body: { open: false } })).status, 404);
    const author = await turn(true);
    assert.equal((await call('POST', '/api/author/ios-parlour', { cookie: author, body: { open: 'nie' } })).status, 400);
    assert.equal(await (await db()).prepare("SELECT value FROM server_settings WHERE key = 'ios_parlour'").first('value'), 'on');
  });

  test('on, the app has the Salon whole', async () => {
    await turn(true);
    const cookie = await player('Gracz');
    const { casino } = (await ask('GET', '/api/settlement/casino', { cookie })).data;
    assert.ok(casino.lottery && casino.wheel && casino.bandit && casino.cards);
    assert.equal((await ask('POST', '/api/settlement/casino/ticket', { cookie, body: { multiplier: 1 } })).status, 200);
    assert.equal((await ask('POST', '/api/settlement/casino/spin', { cookie, body: { free: true } })).status, 200);
    assert.equal((await ask('POST', '/api/settlement/casino/bandit', { cookie, body: { stake: casino.bandit.stakes[0], lines: 1 } })).status, 200);
    assert.equal((await ask('GET', '/api/cards', { cookie })).data.cards.staked.limit, 10);
    assert.equal((await ask('POST', '/api/cards/match', { cookie, body: { tier: 1, staked: true } })).status, 200);
    const { tutorial, parlour } = (await ask('GET', '/api/content')).data;
    assert.ok(tutorial.lines.some((line) => line.id === 'settlement-casino-lottery'));
    assert.equal(parlour, undefined);
  });

  test('off, no way to a game of chance or a stake is open there, no gold moves, and the training stays; a browser has all of it', async () => {
    await turn(false);
    const cookie = await player('Gracz');
    const before = await gold('Gracz');
    const { casino } = (await ask('GET', '/api/settlement/casino', { cookie })).data;
    assert.deepEqual([casino.lottery, casino.wheel, casino.bandit, casino.cards], [null, null, null, true]);
    for (const [path, body] of [
      ['/api/settlement/casino/ticket', { multiplier: 1 }],
      ['/api/settlement/casino/spin', { free: true }],
      ['/api/settlement/casino/spin', { stake: 100 }],
      ['/api/settlement/casino/bandit', { stake: 10, lines: 1 }],
      ['/api/cards/match', { tier: 1, staked: true }],
      ['/api/cards/match', { resident: 'innkeeper', staked: true }],
    ]) {
      assert.equal((await ask('POST', path, { cookie, body })).data.error?.code, 'not_found', `${path} ${JSON.stringify(body)}`);
    }
    const { cards } = (await ask('GET', '/api/cards', { cookie })).data;
    assert.deepEqual(cards.staked, { today: 0, limit: 0 });
    assert.equal((await ask('POST', '/api/cards/match', { cookie, body: { tier: 1, staked: false } })).status, 200);
    assert.equal(await gold('Gracz'), before);
    // The same account in a browser.
    assert.ok((await call('GET', '/api/settlement/casino', { cookie })).data.casino.wheel);
    assert.equal((await call('POST', '/api/settlement/casino/ticket', { cookie, body: { multiplier: 1 } })).status, 200);
    assert.equal((await call('GET', '/api/cards', { cookie })).data.cards.staked.limit, 10);
  });

  test('off, live matches there go without gold, and a challenge for gold sent from a browser is turned down with the way round', async () => {
    await turn(false);
    const web = await player('Przegladarka');
    const app = await player('Aplikacja');
    const offer = (await ask('GET', `/api/cards/duel/offer?id=${await idOf('Przegladarka')}`, { cookie: app })).data;
    assert.deepEqual([offer.free, offer.offer.stakes.map((one) => one.stake)], [true, [0]]);
    assert.equal((await ask('POST', '/api/cards/duel/challenge', { cookie: app, body: { id: await idOf('Przegladarka'), stake: 100 } })).data.error.code, 'not_found');
    const sent = await call('POST', '/api/cards/duel/challenge', { cookie: web, body: { id: await idOf('Aplikacja'), stake: 100 } });
    assert.equal(sent.status, 200);
    const refused = await ask('POST', '/api/cards/duel/answer', { cookie: app, body: { id: sent.data.duel.id, accept: true } });
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'no_stakes']);
    assert.equal((await ask('POST', '/api/cards/duel/answer', { cookie: app, body: { id: sent.data.duel.id, accept: false } })).status, 200);
    const own = await ask('POST', '/api/cards/duel/challenge', { cookie: app, body: { id: await idOf('Przegladarka'), stake: 0 } });
    assert.equal(own.status, 200, JSON.stringify(own.data));
    assert.equal((await call('POST', '/api/cards/duel/answer', { cookie: web, body: { id: own.data.duel.id, accept: true } })).data.duel.state, 'playing');
    assert.deepEqual([await gold('Przegladarka'), await gold('Aplikacja')], [100000, 100000]);
  });

  test('off, the app reads no word of them: content, the Osada, the cards, news, the quests and the chat, in both languages', async () => {
    await turn(false);
    const cookie = await player('Gracz');
    await sql("INSERT INTO news (title, body, title_en, body_en, published_at) VALUES ('Wersja 1', '- Osada.\n- Loteria: losy ×10.', 'Version 1', '- Settlement.\n- Lottery: ×10 tickets.', 1)");
    const quest = { kind: 'cards', target: null, count: 2, progress: 0, claimed: false, reward: { kind: 'gold', amount: 10 } };
    await call('GET', '/api/character', { cookie });
    const quests = JSON.parse(await (await db()).prepare("SELECT quests FROM characters WHERE name = 'Gracz'").first('quests'));
    const period = Object.keys(quests).find((key) => Array.isArray(quests[key]?.quests));
    quests[period].quests[0] = { ...quests[period].quests[0], ...quest };
    await sql("UPDATE characters SET quests = ? WHERE name = 'Gracz'", JSON.stringify(quests));
    for (const [channel, texts] of Object.entries({ global: ['Loterię wygrała Radomira: 200 zł.', 'Loterię wygrał Bogumił: 11 000 zł losem ×10.', 'Losowanie na Discordzie wygrała Radomira: 60 Punktów Czasu.'], english: ['Radomira won the Lottery: 200 gold.'] })) {
      for (const text of texts) await sql("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system) SELECT ?, user_id, id, name, level, class_id, ?, 1, 1 FROM characters WHERE name = 'Gracz'", channel, text);
    }
    const newest = await (await db()).prepare("SELECT MAX(id) AS id FROM chat_messages WHERE channel = 'english'").first('id');
    for (const lang of ['pl', 'en']) {
      for (const path of ['/api/news', '/api/faq', '/api/settlement', '/api/cards', '/api/chat?channel=global', '/api/chat?channel=english']) {
        const { status, data } = await ask('GET', path, { cookie, lang });
        assert.equal(status, 200, path);
        const { texts, tiers, residents, last, effects, ...cards } = data.cards ?? {};
        const words = path === '/api/cards' ? JSON.stringify([texts, cards]) : JSON.stringify({ ...data, character: undefined });
        assert.equal(GAMES.exec(words.replaceAll(/"(?:\w*[sS]take\w*)":/g, ''))?.[0] ?? null, null, `${path} ${lang}`);
      }
      const { tutorial, parlour } = (await ask('GET', '/api/content', { lang })).data;
      assert.ok(!GAMES.test(JSON.stringify(tutorial)));
      assert.equal(parlour, false);
      const { character } = (await ask('GET', '/api/character', { cookie, lang })).data;
      assert.equal(character.quests[period].quests[0].text, lang === 'pl' ? 'Zagraj 2 partie kart na Arenie.' : 'Play 2 card matches in the Arena.');
      assert.ok((await ask('GET', '/api/chat/latest', { cookie, lang })).data.latest < newest, 'the chat does not light up for a draw it does not show');
    }
    assert.deepEqual((await ask('GET', '/api/chat?channel=global', { cookie })).data.messages.map((message) => message.text), ['Losowanie na Discordzie wygrała Radomira: 60 Punktów Czasu.']);
    assert.equal((await call('GET', '/api/chat?channel=global', { cookie })).data.messages.length, 3);
    const inBrowser = (await call('GET', '/api/settlement', { cookie })).data;
    assert.ok(!JSON.stringify(inBrowser).includes('withoutGames'));
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.quests[period].quests[0].text, 'Zagraj 2 partie kart o stawkę albo na Arenie.');
  });
});
