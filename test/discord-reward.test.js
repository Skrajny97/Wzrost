// Punkty Systemu for linking a Discord account to the game (the author,
// 10.12.2026: „Przygotuj też jednorazową nagrodę za połączenie Discorda z
// grą 50 Punktów Systemu. Niech wejdzie każdemu kto już połączył konta i
// każdemu kto to zrobi.”; src/server/discord.js): once a game account,
// whichever Discord account and however many times it links, at the link
// or, for an account linked before the reward came (or by the previous
// Worker during the deploy), at its next visit. The bot's links to the
// game are written straight into the database here; the clicks that make
// them are test/discord-draw.test.js's.

import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const REWARD = content.balance.account.discordSystemPoints;
const ALA = { id: '400000000000000001', name: 'Ala' };
const BOB = { id: '400000000000000002', name: 'bob' };

describe('the Punkty Systemu for linking a Discord account', () => {
  const { call, db, signUp } = useServer();

  // An account signed in, with a character (by default) to play.
  async function account(login, { character = true } = {}) {
    const { cookie } = await signUp(login);
    if (character) assert.equal((await call('POST', '/api/character', { cookie, body: { name: login, classId: 'warrior', appearance: 'female' } })).status, 201);
    return cookie;
  }
  // The link the bot gives a Discord account on Discord (?discord=…).
  async function botLink(discord) {
    const token = randomBytes(18).toString('base64url');
    await (await db())
      .prepare('INSERT INTO discord_link_tokens (token_hash, discord_id, name, expires_at) VALUES (?, ?, ?, ?)')
      .bind(createHash('sha256').update(token).digest('hex'), discord.id, discord.name, Date.now() + 30 * 60 * 1000)
      .run();
    return token;
  }
  const link = async (cookie, discord) => call('POST', '/api/discord/link', { cookie, body: { token: await botLink(discord) } });
  // A link as the game made it before the reward: no Punkty Systemu.
  const linkedBefore = async (login, discord) =>
    (await db())
      .prepare('INSERT INTO discord_links (discord_id, user_id, name, linked_at) SELECT ?, id, ?, 1 FROM users WHERE login = ?')
      .bind(discord.id, discord.name, login)
      .run();
  const pointsOf = async (name) => (await db()).prepare('SELECT system_points FROM characters WHERE name = ?').bind(name).first('system_points');
  const accountOf = async (login) => (await db()).prepare('SELECT discord_rewarded_at, system_points_waiting FROM users WHERE login = ?').bind(login).first();
  const me = async (cookie) => (await call('GET', '/api/me', { cookie })).data.user;

  test('the first link brings the account 50 Punktów Systemu, and no link after it does: neither again nor another Discord account', async () => {
    assert.equal(REWARD, 50);
    const cookie = await account('Gracz1');
    const before = await pointsOf('Gracz1');
    const fresh = await me(cookie);
    assert.equal(fresh.discord, null);
    assert.equal(fresh.discordRewarded, false);

    const first = await link(cookie, ALA);
    assert.equal(first.status, 200);
    assert.deepEqual(first.data, { discord: { name: 'Ala', reward: REWARD }, entered: false });
    assert.equal(await pointsOf('Gracz1'), before + REWARD);
    assert.ok((await accountOf('Gracz1')).discord_rewarded_at > 0);
    // The next visit names the link, with no reward again.
    const after = await me(cookie);
    assert.deepEqual(after.discord, { name: 'Ala' });
    assert.equal(after.discordRewarded, true);

    // The same Discord account again, then unlinked and another one: none.
    assert.deepEqual((await link(cookie, ALA)).data.discord, { name: 'Ala' });
    assert.equal((await call('DELETE', '/api/discord/link', { cookie })).status, 200);
    const unlinked = await me(cookie);
    assert.equal(unlinked.discord, null);
    assert.equal(unlinked.discordRewarded, true);
    assert.deepEqual((await link(cookie, BOB)).data.discord, { name: 'bob' });
    assert.deepEqual((await link(cookie, ALA)).data.discord, { name: 'Ala' });
    assert.equal(await pointsOf('Gracz1'), before + REWARD);

    // Once a game account: another account linking Ala's Discord account
    // (which leaves Gracz1 without one) gets its own, once.
    const other = await account('Gracz2');
    const otherBefore = await pointsOf('Gracz2');
    assert.deepEqual((await link(other, ALA)).data.discord, { name: 'Ala', reward: REWARD });
    assert.equal(await pointsOf('Gracz2'), otherBefore + REWARD);
    assert.equal((await me(cookie)).discord, null);
    assert.equal(await pointsOf('Gracz1'), before + REWARD);
  });

  test('an account linked before the reward came gets it at its next visit, once, also by the sign-in and without a character', async () => {
    const cookie = await account('Gracz3');
    const before = await pointsOf('Gracz3');
    await linkedBefore('Gracz3', ALA);
    const visit = await me(cookie);
    assert.deepEqual(visit.discord, { name: 'Ala', reward: REWARD });
    assert.equal(visit.discordRewarded, true);
    assert.equal(await pointsOf('Gracz3'), before + REWARD);
    const again = await me(cookie);
    assert.deepEqual(again.discord, { name: 'Ala' });
    assert.equal(await pointsOf('Gracz3'), before + REWARD);

    // Signing in with the login and password.
    await account('Gracz4');
    const fourBefore = await pointsOf('Gracz4');
    await linkedBefore('Gracz4', BOB);
    const signedIn = await call('POST', '/api/auth/login', { body: { identifier: 'Gracz4', password: 'tajnehaslo1' } });
    assert.equal(signedIn.status, 200);
    assert.deepEqual(signedIn.data.user.discord, { name: 'bob', reward: REWARD });
    assert.equal(signedIn.data.user.discordRewarded, true);
    assert.equal(await pointsOf('Gracz4'), fourBefore + REWARD);

    // An account with no character to play keeps them for its first one.
    const empty = await account('Gracz5', { character: false });
    await linkedBefore('Gracz5', { id: '400000000000000005', name: 'Cel' });
    assert.deepEqual((await me(empty)).discord, { name: 'Cel', reward: REWARD });
    assert.equal((await accountOf('Gracz5')).system_points_waiting, REWARD);
    assert.equal((await call('POST', '/api/character', { cookie: empty, body: { name: 'Gracz5', classId: 'mage', appearance: 'male' } })).status, 201);
    assert.equal(await pointsOf('Gracz5'), REWARD);
    assert.equal((await accountOf('Gracz5')).system_points_waiting, 0);

    // An account never linked gets nothing.
    const none = await account('Gracz6');
    const noneBefore = await pointsOf('Gracz6');
    const plain = await me(none);
    assert.equal(plain.discord, null);
    assert.equal(plain.discordRewarded, false);
    assert.equal(await pointsOf('Gracz6'), noneBefore);
    assert.equal((await accountOf('Gracz6')).discord_rewarded_at, null);
  });

  test('migration 0200 pays nothing itself: the links from before it and from the previous Worker during the deploy are paid at the next visit', async () => {
    const one = await account('Stary1');
    const two = await account('Stary2');
    const before = { Stary1: await pointsOf('Stary1'), Stary2: await pointsOf('Stary2') };
    const database = await db();
    // The database as before the migration, with a link of then.
    await database.prepare('ALTER TABLE users DROP COLUMN discord_rewarded_at').run();
    await linkedBefore('Stary1', ALA);
    const migration = readFileSync(new URL('../migrations/0200_discord_reward.sql', import.meta.url), 'utf8')
      .replace(/^\s*--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    // A link the previous Worker makes after the migration, before the new
    // one is deployed.
    await linkedBefore('Stary2', BOB);
    const rows = (await database.prepare("SELECT login, discord_rewarded_at, system_points_waiting FROM users WHERE login IN ('Stary1', 'Stary2') ORDER BY login").all()).results;
    assert.deepEqual(rows, [
      { login: 'Stary1', discord_rewarded_at: null, system_points_waiting: 0 },
      { login: 'Stary2', discord_rewarded_at: null, system_points_waiting: 0 },
    ]);
    assert.equal(await pointsOf('Stary1'), before.Stary1);
    assert.deepEqual((await me(one)).discord, { name: 'Ala', reward: REWARD });
    assert.deepEqual((await me(two)).discord, { name: 'bob', reward: REWARD });
    assert.equal(await pointsOf('Stary1'), before.Stary1 + REWARD);
    assert.equal(await pointsOf('Stary2'), before.Stary2 + REWARD);
  });

  test('requests at once pay once: visits, and a link beside them', async () => {
    const cookie = await account('Gracz7');
    const before = await pointsOf('Gracz7');
    await linkedBefore('Gracz7', ALA);
    const [linked, ...visits] = await Promise.all([link(cookie, BOB), ...Array.from({ length: 4 }, () => call('GET', '/api/me', { cookie }))]);
    assert.equal(linked.status, 200);
    const rewards = [linked.data.discord.reward ?? 0, ...visits.map((visit) => visit.data.user.discord?.reward ?? 0)];
    assert.deepEqual(
      rewards.filter((points) => points > 0),
      [REWARD],
    );
    assert.equal(await pointsOf('Gracz7'), before + REWARD);

    // Two links at once from an account never paid: one pays.
    const other = await account('Gracz8');
    const otherBefore = await pointsOf('Gracz8');
    const both = await Promise.all([link(other, { id: '400000000000000008', name: 'Dan' }), link(other, { id: '400000000000000009', name: 'Eli' })]);
    assert.deepEqual(
      both.map((answer) => answer.status),
      [200, 200],
    );
    assert.equal(both.filter((answer) => answer.data.discord.reward === REWARD).length, 1);
    assert.equal(await pointsOf('Gracz8'), otherBefore + REWARD);
  });
});
