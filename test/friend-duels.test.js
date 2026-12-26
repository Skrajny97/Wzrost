// The Pojedynki towarzyskie in the Znajomi (1586; src/server/friend-duels.js):
// a character challenges a friend, the friend accepts or declines within the
// hours of the data; accepted, the duel is fought at once by the Arena's
// rules, with nothing at stake, and both see its result and can watch it.
// Only where FRIEND_DUELS and the Arena are on, from the Arena's level.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 60 * 60 * 1000;
const rules = content.community.friends.duels;
const unlock = content.unlocksById.arena.level;
// The words of the data with their {…} filled, as the server fills them.
const said = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));

describe('the Pojedynki towarzyskie', () => {
  const { call, db, signUp } = useServer({ ARENA: 'on', FRIEND_DUELS: 'on', TEST_CLOCK: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const start = Date.UTC(2026, 11, 9, 12);
  let ala;
  let bolek;

  // A player with a character of `classId` at `level`.
  async function player(login, name, classId, level) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    await run('UPDATE characters SET level = ?, class_level = ?, tutorial = NULL WHERE name = ?', level, level, name);
    const { id } = await first('SELECT id FROM characters WHERE name = ?', name);
    return { cookie, id, name };
  }
  // The two become friends.
  async function befriend(one, other) {
    await call('POST', '/api/friends/invite', { cookie: one.cookie, body: { name: other.name } });
    const invitation = (await call('GET', '/api/friends', { cookie: other.cookie })).data.incoming[0];
    await call('POST', '/api/friends/accept', { cookie: other.cookie, body: { id: invitation.id } });
  }
  const duels = async (who, now = start) => (await call('GET', '/api/friends', { cookie: who.cookie, now })).data.duels;
  const challenge = (who, rival, now = start) => call('POST', '/api/friends/duel', { cookie: who.cookie, body: { id: rival.id }, now });
  const accept = (who, id, now = start) => call('POST', '/api/friends/duel/accept', { cookie: who.cookie, body: { id }, now });
  const decline = (who, id, now = start) => call('POST', '/api/friends/duel/decline', { cookie: who.cookie, body: { id }, now });
  const news = async (who, now = start) => (await call('GET', '/api/chat/latest', { cookie: who.cookie, now })).data.friendDuels;

  beforeEach(async () => {
    ala = await player('duelala', 'Ala', 'warrior', 30);
    bolek = await player('duelbolek', 'Bolek', 'mage', 30);
    await befriend(ala, bolek);
  });

  test('a challenge waits for the friend, and one accepted is fought at once by the Arena\'s rules, with nothing at stake', async () => {
    const sent = await challenge(ala, bolek);
    assert.equal(sent.status, 200, JSON.stringify(sent.data).slice(0, 300));
    assert.equal(sent.data.text, said(rules.texts.challenged, { name: 'Bolek', hours: rules.hours }));
    assert.deepEqual(sent.data.duels.outgoing.map((one) => [one.characterId, one.name, one.until - one.at]), [[bolek.id, 'Bolek', rules.hours * HOUR]]);
    // One challenge between the two at a time, either way.
    const again = await challenge(ala, bolek);
    assert.equal(again.status, 409);
    assert.equal(again.data.error.message, said(rules.texts.waiting, { name: 'Bolek' }));
    const back = await challenge(bolek, ala);
    assert.equal(back.status, 409);
    assert.equal(back.data.error.message, said(rules.texts.theyChallenged, { name: 'Ala' }));

    const waiting = await duels(bolek);
    assert.deepEqual(waiting.incoming.map((one) => [one.characterId, one.name, one.level]), [[ala.id, 'Ala', 30]]);
    assert.deepEqual([waiting.hours, waiting.keepDays], [rules.hours, rules.keepDays]);
    // The challenge lights the Społeczność for the friend only.
    assert.equal(await news(bolek), 1);
    assert.equal(await news(ala), 0);

    const before = await first('SELECT level, xp, gold, class_level FROM characters WHERE id = ?', ala.id);
    const accepted = await accept(bolek, waiting.incoming[0].id);
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data).slice(0, 300));
    const { duel } = accepted.data;
    assert.ok(['win', 'loss', 'draw'].includes(duel.result));
    assert.equal(duel.name, 'Ala');
    // The one who accepted sees the fight from its side: its character among
    // the allies, the challenger among the enemies.
    assert.ok(duel.fight.allies.some((unit) => unit.name === 'Bolek'));
    assert.ok(duel.fight.enemies.some((unit) => unit.name === 'Ala'));
    assert.deepEqual(accepted.data.duels.incoming, []);
    assert.deepEqual(accepted.data.duels.recent.map((one) => [one.name, one.result, one.fresh]), [['Ala', duel.result, false]]);
    // Nothing changes for either: no rating of the Arena, no gold, no XP.
    assert.deepEqual(await first('SELECT level, xp, gold, class_level FROM characters WHERE id = ?', ala.id), before);
    assert.equal((await first('SELECT COUNT(*) AS count FROM arena_ratings')).count, 0);
    // A second tap fights nothing.
    const twice = await accept(bolek, waiting.incoming[0].id);
    assert.equal(twice.status, 404);
    assert.equal(twice.data.error.message, rules.texts.gone);

    // The challenger sees the result from its side, new once.
    const turned = { win: 'loss', loss: 'win', draw: 'draw' }[duel.result];
    assert.equal(await news(ala), 1);
    // A look at the friends alone (the online count's Znajomi and the
    // Przymierze's invitations ask ?peek=1) leaves the result new (the code
    // review, #370: it marked it seen with nothing to show it).
    const peek = await call('GET', '/api/friends?peek=1', { cookie: ala.cookie, now: start });
    assert.equal(peek.status, 200);
    assert.equal(peek.data.duels, undefined);
    assert.ok(peek.data.friends.some((one) => one.name === 'Bolek'));
    assert.equal(await news(ala), 1);
    const seen = await duels(ala);
    assert.deepEqual(seen.recent.map((one) => [one.name, one.result, one.fresh]), [['Bolek', turned, true]]);
    assert.deepEqual(seen.outgoing, []);
    assert.equal((await duels(ala)).recent[0].fresh, false);
    assert.equal(await news(ala), 0);

    // Both watch it, each from its own side.
    const own = await call('GET', `/api/friends/duels/${duel.id}`, { cookie: ala.cookie, now: start });
    assert.equal(own.status, 200);
    assert.equal(own.data.duel.result, turned);
    assert.ok(own.data.duel.fight.allies.some((unit) => unit.name === 'Ala'));
    const theirs = await call('GET', `/api/friends/duels/${duel.id}`, { cookie: bolek.cookie, now: start });
    assert.equal(theirs.data.duel.result, duel.result);
    assert.ok(theirs.data.duel.fight.allies.some((unit) => unit.name === 'Bolek'));
    // Nobody else does, and nobody after keepDays.
    const ewa = await player('duelewa', 'Ewa', 'archer', 30);
    assert.equal((await call('GET', `/api/friends/duels/${duel.id}`, { cookie: ewa.cookie, now: start })).status, 404);
    const late = await call('GET', `/api/friends/duels/${duel.id}`, { cookie: ala.cookie, now: start + rules.keepDays * 24 * HOUR });
    assert.equal(late.status, 404);
    assert.equal(late.data.error.message, rules.texts.noFight);
  });

  test('a challenge declined, taken back or left too long waits no more', async () => {
    const id = async () => (await duels(bolek)).incoming[0].id;
    await challenge(ala, bolek);
    const declined = await decline(bolek, await id());
    assert.equal(declined.status, 200);
    assert.equal(declined.data.text, said(rules.texts.declined, { name: 'Ala' }));
    assert.deepEqual((await duels(ala)).outgoing, []);

    await challenge(ala, bolek);
    const withdrawn = await decline(ala, await id());
    assert.equal(withdrawn.data.text, said(rules.texts.withdrawn, { name: 'Bolek' }));
    assert.deepEqual((await duels(bolek)).incoming, []);

    await challenge(ala, bolek);
    const old = await id();
    const later = start + rules.hours * HOUR;
    assert.deepEqual((await duels(bolek, later)).incoming, []);
    assert.equal(await news(bolek, later), 0);
    assert.equal((await accept(bolek, old, later)).status, 404);
    // Then a new one may go, either way.
    assert.equal((await challenge(bolek, ala, later)).status, 200);
  });

  test('only friends challenge each other, both from the Arena\'s level', async () => {
    const ewa = await player('duelewa', 'Ewa', 'archer', 30);
    const stranger = await challenge(ala, ewa);
    assert.equal(stranger.status, 404);
    assert.equal(stranger.data.error.message, rules.texts.notFriend);
    assert.equal((await challenge(ala, ala)).status, 404);

    // Whether a friend has the Arena is said with the friend, for the button.
    const seen = async () => (await call('GET', '/api/friends', { cookie: ala.cookie, now: start })).data.friends.map((one) => [one.name, one.duels]);
    assert.deepEqual(await seen(), [['Bolek', true]]);
    await run('UPDATE characters SET level = ? WHERE id = ?', unlock - 1, bolek.id);
    assert.deepEqual(await seen(), [['Bolek', false]]);
    const young = await challenge(ala, bolek);
    assert.equal(young.status, 409);
    assert.equal(young.data.error.message, said(rules.texts.friendLocked, { name: 'Bolek', level: unlock }));
    const locked = await challenge(bolek, ala);
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.message, said(rules.texts.locked, { level: unlock }));
  });
});

describe('the Pojedynki towarzyskie where FRIEND_DUELS is off', () => {
  const { call, db, signUp } = useServer({ ARENA: 'on' });

  test('there are none: no duels in the Znajomi and no challenge', async () => {
    const { cookie } = await signUp('duelsoff');
    await call('POST', '/api/character', { cookie, body: { name: 'Ula', classId: 'mage', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, tutorial = NULL WHERE name = ?').bind('Ula').run();
    const view = await call('GET', '/api/friends', { cookie });
    assert.equal(view.status, 200);
    assert.equal(view.data.duels, undefined);
    assert.equal((await call('POST', '/api/friends/duel', { cookie, body: { id: 1 } })).status, 404);
    assert.equal((await call('GET', '/api/chat/latest', { cookie })).data.friendDuels, 0);
  });
});
