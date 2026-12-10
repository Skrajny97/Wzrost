// The draw on the game's Discord server (src/server/discord.js; the author,
// 10.12.2026: „codzienne losowanie, które będzie powodowało, że wygrany
// gracz w grze dostanie raz dziennie 60 Punktów Czasu, a raz tygodniowo to
// losowanie dawałoby 300 Punktów Czasu” and „chodzi by on to klikał na
// discordzie to biorę udział poprzez jakiegoś bota”): the bot posts each
// day's draw with its button, a click takes part and, from a Discord
// account not linked yet, gives a link to the game; at 20:00 (Polish time)
// the server draws the winner among the linked ones, whose character gets
// its Punkty Czasu, and on a Sunday the week's. Discord is played by a
// local server: its API and its signed clicks. Its gateway is not: the
// test runtime's fetch opens no WebSocket to the outside, so the bot's
// first connection there is taken as made, and is checked live.

import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { createRng, discordDayWinner, discordDrawAt, discordWeekStart, discordWeekWinner, sinceMonday, zoneTime } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const TZ = content.quests.timeZone;
const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const BOT = ['bot', 'token', 'insight'].join('-');
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const PUBLIC_KEY = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url').toString('hex');
const stranger = generateKeyPairSync('ed25519').privateKey;

// Next week's Monday, 11:00 Polish time, and a day's 20:00 from it: the
// tests' week, within the sessions' 30 days whatever the day they run.
const MONDAY = zoneTime(Date.now(), TZ, 7 - sinceMonday(Date.now(), TZ), 11);
const drawEnd = (days) => zoneTime(MONDAY, TZ, days, 20);
const stampOf = (ms, style) => `<t:${Math.floor(ms / 1000)}:${style}>`;

// Discord, played by a local server: the messages the bot posted and the
// ones it changed. `refuse`: the status its posts get.
const GUILD = '100000000000000001';
const CHANNEL = '200000000000000002';
const discord = { messages: [], edits: [], refuse: null, port: 0 };
const mock = createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => {
    body += chunk;
  });
  request.on('end', () => {
    const send = (status, value) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(value));
    };
    if (request.headers.authorization !== `Bot ${BOT}`) return send(401, { message: '401: Unauthorized', code: 0 });
    const path = new URL(request.url, 'http://local').pathname;
    if (request.method === 'GET' && path === '/api/v10/users/@me/guilds') return send(200, [{ id: GUILD, name: 'Insight' }]);
    if (request.method === 'GET' && path === `/api/v10/guilds/${GUILD}/channels`) {
      return send(200, [
        { id: '200000000000000001', type: 0, name: 'ogólny', position: 0 },
        { id: '200000000000000003', type: 2, name: 'losowanie-głos', position: 1 },
        { id: CHANNEL, type: 0, name: '🎁 | losowania', position: 2 },
      ]);
    }
    const posted = /^\/api\/v10\/channels\/(\d+)\/messages$/.exec(path);
    if (request.method === 'POST' && posted) {
      if (discord.refuse) return send(discord.refuse, { message: 'Missing Access', code: 50001 });
      const id = String(300000000000000000n + BigInt(discord.messages.length + 1));
      discord.messages.push({ id, channel: posted[1], ...JSON.parse(body) });
      return send(200, { id, channel_id: posted[1] });
    }
    const edited = /^\/api\/v10\/channels\/(\d+)\/messages\/(\d+)$/.exec(path);
    if (request.method === 'PATCH' && edited) {
      discord.edits.push({ channel: edited[1], id: edited[2], ...JSON.parse(body) });
      return send(200, { id: edited[2] });
    }
    return send(404, { message: '404: Not Found', code: 0 });
  });
});

await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
discord.port = mock.address().port;
after(() => mock.close());

const ALA = { id: '400000000000000001', username: 'ala', global_name: 'Ala' };
const BOB = { id: '400000000000000002', username: 'bob', global_name: null };
const CEL = { id: '400000000000000003', username: 'cel', global_name: 'Cel' };

describe('the draw on the game\'s Discord server', () => {
  const { server, call, db, signUp } = useServer({
    TEST_CLOCK: 'on',
    ENGLISH: 'on',
    DISCORD_PUBLIC_KEY: PUBLIC_KEY,
    DISCORD_BOT_TOKEN: BOT,
    DISCORD_API: `http://127.0.0.1:${discord.port}/api/v10`,
    DISCORD_GATEWAY: `http://127.0.0.1:${discord.port}/gateway`,
  });

  // The bot connected to Discord's gateway already (the last test here is
  // a gateway that does not answer).
  beforeEach(async () => {
    Object.assign(discord, { messages: [], edits: [], refuse: null });
    await (await db()).prepare("INSERT INTO server_settings (key, value) VALUES ('discord_gateway', 'ready')").run();
  });

  const cron = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });

  // What Discord sends, signed with the application's key (or `key`) at
  // `time` seconds, from `origin` when one is given.
  async function interact(body, now, { time = Math.floor(now / 1000), key = privateKey, sent = JSON.stringify(body), origin } = {}) {
    const signature = sign(null, Buffer.from(`${time}${JSON.stringify(body)}`), key).toString('hex');
    const response = await server.fetch('/api/discord/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Signature-Ed25519': signature, 'X-Signature-Timestamp': String(time), 'X-Test-Now': String(now), ...(origin ? { Origin: origin } : {}) },
      body: sent,
    });
    return { status: response.status, data: response.status === 200 ? await response.json() : await response.text() };
  }
  // A click of the button of the draw `drawId` by `user`, in its Discord's
  // language: the answer only it sees.
  async function click(drawId, user, now, locale = 'pl') {
    const { status, data } = await interact({ type: 3, id: '1', application_id: '1', token: 'x', locale, member: { user }, data: { custom_id: `join:${drawId}`, component_type: 2 } }, now);
    assert.equal(status, 200);
    assert.equal(data.type, 4);
    assert.equal(data.data.flags, 64);
    assert.deepEqual(data.data.allowed_mentions, { parse: [] });
    return data.data;
  }
  const drawIdOf = (message) => Number(/^join:(\d+)$/.exec(message.components[0].components[0].custom_id)[1]);
  const tokenOf = (answer) => /\/\?discord=([A-Za-z0-9_-]+)$/.exec(answer.components[0].components[0].url)[1];

  // An account with a character, signed in.
  async function player(login) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name: login, classId: 'warrior', appearance: 'female' } });
    return cookie;
  }
  const pointsOf = async (name) => (await (await db()).prepare('SELECT time_points FROM characters WHERE name = ?').bind(name).first('time_points'));
  async function link(cookie, token, now) {
    const check = await call('POST', '/api/discord/link/check', { cookie, body: { token }, now });
    const linked = await call('POST', '/api/discord/link', { cookie, body: { token }, now });
    return { check, linked };
  }

  test("Discord's check of the address, and clicks not signed by Discord refused", async () => {
    const now = MONDAY;
    assert.deepEqual(await interact({ type: 1 }, now), { status: 200, data: { type: 1 } });
    // Discord's servers are no page of the game, so an origin of their own
    // does not stop them; the signature is what counts.
    assert.deepEqual(await interact({ type: 1 }, now, { origin: 'https://discord.com' }), { status: 200, data: { type: 1 } });
    assert.equal((await interact({ type: 1 }, now, { key: stranger })).status, 401);
    assert.equal((await interact({ type: 1 }, now, { time: Math.floor(now / 1000) - 11 * 60 })).status, 401);
    // The body changed after it was signed.
    assert.equal((await interact({ type: 1 }, now, { sent: JSON.stringify({ type: 1, x: 1 }) })).status, 401);
    // A click of a button that is not the draw's.
    const odd = await interact({ type: 3, locale: 'pl', member: { user: ALA }, data: { custom_id: 'join:x' } }, now);
    assert.equal(odd.data.data.content, content.community.discord.draw.texts.broken);
  });

  test('the bot posts the day\'s draw once, a click links the account and takes part, and at 20:00 the winner gets 60 Punktów Czasu', async () => {
    await cron(MONDAY);
    // The bot found the text channel whose name has "losowani" in it (the
    // server's "🎁 | losowania"), not the voice channel before it.
    assert.equal(discord.messages.length, 1);
    const [post] = discord.messages;
    assert.equal(post.channel, CHANNEL);
    assert.match(post.content, /Za wygraną zgarniesz \*\*60 Punktów Czasu\*\*/);
    assert.ok(post.content.includes(stampOf(drawEnd(0), 't')));
    assert.match(post.content, /W niedzielę losujemy też \*\*300 Punktów Czasu\*\*/);
    // The same in English under it, in Discord's small print.
    assert.match(post.content, /\n\n-# 🎲 \*\*Daily draw\*\*\n-# The winner gets \*\*60 Time Points\*\*/);
    assert.deepEqual(post.allowed_mentions, { parse: [] });
    assert.equal(post.components[0].components[0].label, 'Biorę udział · Join');
    assert.equal(post.components[0].components[0].style, 1);
    const drawId = drawIdOf(post);
    // A minute later nothing is posted again.
    await cron(MONDAY + MINUTE);
    assert.equal(discord.messages.length, 1);

    // Ala's Discord account is not linked: the click counts, and the bot
    // gives a link to the game that works for 30 minutes.
    const first = await click(drawId, ALA, MONDAY + 5 * MINUTE);
    assert.match(first.content, /^Zapisano Cię!/);
    assert.ok(first.content.includes(stampOf(drawEnd(0), 't')));
    assert.match(first.content, /30 minut/);
    assert.equal(first.components[0].components[0].style, 5);
    assert.equal(first.components[0].components[0].label, 'Połącz z Insight');
    const token = tokenOf(first);
    const cookie = await player('Gracz1');
    const { check, linked } = await link(cookie, token, MONDAY + 10 * MINUTE);
    assert.deepEqual(check.data, { name: 'Ala', linked: null });
    // The account's first link brings its Punkty Systemu
    // (test/discord-reward.test.js).
    assert.deepEqual(linked.data, { discord: { name: 'Ala', reward: content.balance.account.discordSystemPoints }, entered: true });
    // The link works once.
    const again = await call('POST', '/api/discord/link', { cookie, body: { token }, now: MONDAY + 11 * MINUTE });
    assert.equal(again.status, 410);
    assert.equal(again.data.error.code, 'discord_link_gone');
    assert.deepEqual((await call('GET', '/api/me', { cookie, now: MONDAY + 11 * MINUTE })).data.user.discord, { name: 'Ala' });
    // Linked: a click again says it takes part already, in the clicker's
    // language.
    assert.match((await click(drawId, ALA, MONDAY + 12 * MINUTE)).content, /^Już bierzesz udział w tym losowaniu/);
    assert.match((await click(drawId, ALA, MONDAY + 12 * MINUTE, 'en-US')).content, /^You're already in this draw/);
    // Bob clicks and never links: he takes no part.
    assert.match((await click(drawId, BOB, MONDAY + 13 * MINUTE, 'en-GB')).content, /^You're signed up!/);

    const before = await pointsOf('Gracz1');
    await cron(drawEnd(0));
    assert.equal(await pointsOf('Gracz1'), before + 60);
    const row = await (await db()).prepare('SELECT drawn_at, entries, seed, announced_at FROM discord_draws WHERE id = ?').bind(drawId).first();
    assert.equal(row.drawn_at, drawEnd(0));
    assert.equal(row.entries, 1);
    assert.match(row.seed, /^[0-9a-f]{32}$/);
    assert.equal(row.announced_at, drawEnd(0));
    const wins = await (await db()).prepare('SELECT weekly, discord_id, name, points FROM discord_wins WHERE draw_id = ?').bind(drawId).all();
    assert.deepEqual(wins.results, [{ weekly: 0, discord_id: ALA.id, name: 'Gracz1', points: 60 }]);
    // The game's chat says so, in each language's channel.
    const said = await (await db()).prepare('SELECT channel, text FROM chat_messages WHERE system = 1 ORDER BY channel').all();
    assert.deepEqual(said.results, [
      { channel: 'english', text: 'Gracz1 won the Discord draw: 60 Time Points.' },
      { channel: 'global', text: 'Losowanie na Discordzie wygrała Gracz1: 60 Punktów Czasu.' },
    ]);
    // On Discord: the winner in a message of its own, which tells Ala,
    // the draw's message closed without its button, and the next day's.
    assert.equal(discord.messages.length, 3);
    const result = discord.messages[1];
    assert.equal(result.content, `🎉 Wygrywa <@${ALA.id}> i zgarnia **60 Punktów Czasu**! Gratulacje, nagroda jest już w grze.\n\n-# 🎉 <@${ALA.id}> wins **60 Time Points**! Congratulations, the prize is already in the game.`);
    assert.deepEqual(result.allowed_mentions, { users: [ALA.id] });
    assert.equal(result.message_reference.message_id, post.id);
    assert.equal(discord.edits.length, 1);
    assert.equal(discord.edits[0].id, post.id);
    assert.deepEqual(discord.edits[0].components, []);
    assert.ok(discord.edits[0].content.includes(`Codzienne losowanie z ${stampOf(drawEnd(0), 'd')}`));
    assert.match(discord.edits[0].content, /Wzięło udział: 1\./);
    const next = discord.messages[2];
    assert.notEqual(drawIdOf(next), drawId);
    assert.ok(next.content.includes(stampOf(drawEnd(1), 't')));
    // The draw that ended takes no clicks; nothing is posted twice.
    assert.equal((await click(drawId, CEL, drawEnd(0) + MINUTE)).content, content.community.discord.draw.texts.closed);
    await cron(drawEnd(0) + MINUTE);
    assert.equal(discord.messages.length, 3);
    assert.equal(discord.edits.length, 1);
  });

  test('a draw nobody took part in is closed without a winner', async () => {
    await cron(MONDAY);
    const drawId = drawIdOf(discord.messages[0]);
    // A click from an account never linked.
    await click(drawId, BOB, MONDAY + MINUTE);
    await cron(drawEnd(0));
    assert.equal(discord.messages.length, 2);
    assert.match(discord.edits[0].content, /Tym razem nikt nie wziął udziału\./);
    assert.match(discord.edits[0].content, /-# Nobody took part this time\./);
    assert.equal((await (await db()).prepare('SELECT COUNT(*) AS n FROM discord_wins').first('n')), 0);
  });

  test("on a Sunday the week's draw follows the day's: 300 more Punktów Czasu", async () => {
    // Saturday's draw posted on Saturday morning, then Sunday's after it.
    await cron(zoneTime(MONDAY, TZ, 5, 10));
    await cron(drawEnd(5));
    const sunday = discord.messages.at(-1);
    assert.match(sunday.content, /Dziś losujemy też \*\*300 Punktów Czasu\*\*/);
    const cookie = await player('Gracz2');
    const token = tokenOf(await click(drawIdOf(sunday), CEL, drawEnd(5) + MINUTE));
    assert.equal((await link(cookie, token, drawEnd(5) + 2 * MINUTE)).linked.data.entered, true);
    const before = await pointsOf('Gracz2');
    await cron(drawEnd(6));
    assert.equal(await pointsOf('Gracz2'), before + 360);
    const result = discord.messages.find((message) => message.message_reference?.message_id === sunday.id);
    assert.ok(result.content.startsWith(`🎉 Wygrywa <@${CEL.id}> i zgarnia **60 Punktów Czasu**! Gratulacje, nagroda jest już w grze.\n🏆 Losowanie tygodnia: wygrywa <@${CEL.id}> i zgarnia **300 Punktów Czasu**!`));
    assert.deepEqual(result.allowed_mentions, { users: [CEL.id] });
    // The next one, Monday's, names next Sunday's again.
    assert.match(discord.messages.at(-1).content, /W niedzielę losujemy też/);
  });

  test('a Discord account is linked to one account of the game, until „Odłącz” or the account goes', async () => {
    await cron(MONDAY);
    const drawId = drawIdOf(discord.messages[0]);
    const one = await player('Gracz3');
    const two = await player('Gracz4');
    const at = MONDAY + 5 * MINUTE;
    await link(one, tokenOf(await click(drawId, ALA, at)), at);
    // A link 31 minutes old is refused, and the bot gives a new one.
    const late = tokenOf(await click(drawId, BOB, at));
    const refused = await call('POST', '/api/discord/link/check', { cookie: two, body: { token: late }, now: at + 31 * MINUTE });
    assert.equal(refused.status, 410);
    const { check, linked } = await link(two, tokenOf(await click(drawId, BOB, at + 31 * MINUTE)), at + 32 * MINUTE);
    assert.deepEqual(check.data, { name: 'bob', linked: null });
    assert.equal(linked.data.entered, true);
    // Gracz4 links Ala's account instead: Gracz3 has none, and Bob's is free.
    assert.equal((await call('DELETE', '/api/discord/link', { cookie: one, now: at + 33 * MINUTE })).status, 200);
    assert.equal((await call('GET', '/api/me', { cookie: one, now: at + 33 * MINUTE })).data.user.discord, null);
    const swap = await link(two, tokenOf(await click(drawId, ALA, at + 34 * MINUTE)), at + 35 * MINUTE);
    assert.deepEqual(swap.check.data, { name: 'Ala', linked: { name: 'bob' } });
    const links = await (await db()).prepare('SELECT discord_id, name FROM discord_links').all();
    assert.deepEqual(links.results, [{ discord_id: ALA.id, name: 'Ala' }]);
    // The account removed takes its link and its Discord account's clicks.
    assert.equal((await call('DELETE', '/api/me', { cookie: two, body: { login: 'Gracz4' }, now: at + 36 * MINUTE })).status, 200);
    assert.equal(await (await db()).prepare('SELECT COUNT(*) AS n FROM discord_links').first('n'), 0);
    assert.equal(await (await db()).prepare('SELECT COUNT(*) AS n FROM discord_entries WHERE discord_id = ?').bind(ALA.id).first('n'), 0);
  });

  test('a channel closed to the bot is looked for again ten minutes later', async () => {
    discord.refuse = 403;
    await cron(MONDAY);
    assert.equal(discord.messages.length, 0);
    discord.refuse = null;
    await cron(MONDAY + MINUTE);
    assert.equal(discord.messages.length, 0);
    await cron(MONDAY + 11 * MINUTE);
    assert.equal(discord.messages.length, 1);
    await cron(MONDAY + 12 * MINUTE);
    assert.equal(discord.messages.length, 1);
  });

  test('the clicks of the draws older than a week are not kept', async () => {
    await cron(MONDAY);
    const cookie = await player('Gracz5');
    await link(cookie, tokenOf(await click(drawIdOf(discord.messages[0]), ALA, MONDAY + MINUTE)), MONDAY + 2 * MINUTE);
    await cron(drawEnd(0));
    const entries = () => db().then((one) => one.prepare('SELECT COUNT(*) AS n FROM discord_entries').first('n'));
    assert.equal(await entries(), 1);
    // Over a week on (whatever the clock does in its week), the next draw
    // drawn takes Monday's clicks away.
    await cron(drawEnd(8));
    assert.equal(await entries(), 0);
  });

  test('while the gateway does not answer, the bot posts nothing and tries it again ten minutes later', async () => {
    // Here the gateway never answers (the local server plays none).
    await (await db()).prepare("DELETE FROM server_settings WHERE key = 'discord_gateway'").run();
    const gateway = () => db().then((one) => one.prepare("SELECT value FROM server_settings WHERE key = 'discord_gateway'").first('value'));
    await cron(MONDAY);
    assert.equal(await gateway(), String(MONDAY + 10 * MINUTE));
    await cron(MONDAY + MINUTE);
    assert.equal(await gateway(), String(MONDAY + 10 * MINUTE));
    await cron(MONDAY + 10 * MINUTE);
    assert.equal(await gateway(), String(MONDAY + 20 * MINUTE));
    assert.equal(discord.messages.length, 0);
    assert.equal(await (await db()).prepare('SELECT COUNT(*) AS n FROM discord_draws').first('n'), 0);
  });
});

describe('the draw in the engine', () => {
  test('a day\'s draw ends at 20:00 Polish time: before it the day\'s is open, from it the next day\'s', () => {
    const at = (iso) => discordDrawAt(Date.parse(iso), content);
    assert.deepEqual(at('2026-12-14T10:00:00Z'), { day: '2026-12-14', endsAt: Date.parse('2026-12-14T19:00:00Z'), sunday: false });
    assert.equal(at('2026-12-14T19:00:00Z').day, '2026-12-15');
    assert.equal(at('2026-12-20T18:59:59Z').sunday, true);
    // In summer time 20:00 is 18:00 UTC.
    assert.equal(at('2027-07-04T12:00:00Z').endsAt, Date.parse('2027-07-04T18:00:00Z'));
    assert.equal(discordWeekStart(Date.parse('2026-12-20T19:00:00Z'), content), '2026-12-14');
    assert.equal(discordWeekStart(Date.parse('2026-12-14T19:00:00Z'), content), '2026-12-14');
  });

  test('each player as likely in a day\'s draw, and a day taken part in a ticket of the week\'s', () => {
    assert.equal(discordDayWinner(0, 'a'), null);
    assert.equal(discordDayWinner(1, 'a'), 0);
    assert.equal(discordDayWinner(5, 'seed'), discordDayWinner(5, 'seed'));
    assert.equal(discordWeekWinner([], 'a'), null);
    const wins = [0, 0];
    for (let i = 0; i < 4000; i++) wins[discordWeekWinner([{ tickets: 1 }, { tickets: 3 }], `s${i}`)] += 1;
    assert.ok(wins[1] > 2.5 * wins[0] && wins[1] < 3.5 * wins[0], `${wins}`);
    const days = new Set(Array.from({ length: 200 }, (_, i) => discordDayWinner(4, createRng(`x${i}`).int(0, 1e9).toString())));
    assert.deepEqual([...days].sort(), [0, 1, 2, 3]);
  });
});
