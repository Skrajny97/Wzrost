// The Społeczność tab beside the chat: the Ranking postaci by the character's
// level or its class's, the Znajomi by invitation, and the daily Upominek
// between friends: one a day to each, at most ten collected a day, each
// with a Time Point and gold or a resource.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { classNameOf, giftReward, questPeriod } from '../src/engine/index.js';
import { acceptFriend, firstKept, inviteFriend } from '../src/server/community.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

// The code review: going back keepDays times 24 hours came a day too late
// at 23:00–24:00 in the week after the autumn change of the clocks, and an
// Upominek of the first day kept was gone an hour early.
test('the Upominki kept are counted in calendar days, also around a change of the clocks', () => {
  const back = (year, month, day) => new Date(Date.UTC(year, month - 1, day - (content.community.gift.keepDays - 1))).toISOString().slice(0, 10);
  // 30.10.2026 at 23:30 and at 22:30 in Warsaw (CET), the week after the
  // autumn change.
  assert.equal(firstKept(Date.UTC(2026, 9, 30, 22, 30)), back(2026, 10, 30));
  assert.equal(firstKept(Date.UTC(2026, 9, 30, 21, 30)), back(2026, 10, 30));
  // 2.4.2026 at 00:30 in Warsaw (CEST), the week after the spring change.
  assert.equal(firstKept(Date.UTC(2026, 3, 1, 22, 30)), back(2026, 4, 2));
  // 15.11.2026 at noon.
  assert.equal(firstKept(Date.UTC(2026, 10, 15, 11)), back(2026, 11, 15));
});

describe('Społeczność: Ranking, Znajomi i Upominek', () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });
  const players = {};

  // An account with a character at the given levels, a mage unless said.
  async function player(login, { level = 5, classLevel = 1, classId = 'mage' } = {}) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name: login, classId, appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ?, class_level = ? WHERE name = ?').bind(level, classLevel, login).run();
    return cookie;
  }
  const friends = async (cookie) => (await call('GET', '/api/friends', { cookie })).data;
  // Ala and Ola become friends.
  async function befriend(from, to, name) {
    await call('POST', '/api/friends/invite', { cookie: from, body: { name } });
    const invitation = (await friends(to)).incoming[0];
    return call('POST', '/api/friends/accept', { cookie: to, body: { id: invitation.id } });
  }

  beforeEach(async () => {
    players.ala = await player('Ala', { level: 12, classLevel: 3 });
    players.ola = await player('Ola', { level: 7, classLevel: 9 });
  });

  test('the Ranking orders by the character\'s level or its class\'s, with the player\'s own place', async () => {
    await player('Ewa', { level: 4, classLevel: 20 });
    const byLevel = (await call('GET', '/api/ranking', { cookie: players.ola })).data;
    assert.equal(byLevel.by, 'level');
    assert.deepEqual(byLevel.rows.map(({ place, name, level, classLevel, own }) => [place, name, level, classLevel, own]), [
      [1, 'Ala', 12, 3, false],
      [2, 'Ola', 7, 9, true],
      [3, 'Ewa', 4, 20, false],
    ]);
    assert.equal(byLevel.place, 2);
    assert.equal(byLevel.rows[0].className, content.classesById.mage.name);
    const byClass = (await call('GET', '/api/ranking?by=class', { cookie: players.ola })).data;
    assert.deepEqual(byClass.rows.map(({ name }) => name), ['Ewa', 'Ola', 'Ala']);
    assert.equal(byClass.place, 2);
    // Below the Społeczność's level there is no Ranking either.
    const young = await player('Iza', { level: 4 });
    assert.equal((await call('GET', '/api/ranking', { cookie: young })).status, 403);
  });

  test('the Ranking by profession takes each character\'s highest one, and only characters that have worked in one', async () => {
    const ewa = await player('Ewa', { level: 30 });
    const database = await db();
    const set = (name, professions) => database.prepare('UPDATE characters SET professions = ? WHERE name = ?').bind(JSON.stringify(professions), name).run();
    await set('Ala', { herbalism: { level: 3, xp: 10 } });
    await set('Ola', { herbalism: { level: 2, xp: 0 }, alchemy: { level: 7, xp: 5 } });
    const byProfession = (await call('GET', '/api/ranking?by=profession', { cookie: players.ala })).data;
    assert.equal(byProfession.by, 'profession');
    assert.deepEqual(byProfession.rows.map(({ name, profession }) => [name, profession]), [
      ['Ola', { id: 'alchemy', level: 7 }],
      ['Ala', { id: 'herbalism', level: 3 }],
    ]);
    assert.equal(byProfession.place, 2);
    // Without a profession, no place in this order; an unknown order is by level.
    assert.equal((await call('GET', '/api/ranking?by=profession', { cookie: ewa })).data.place, null);
    assert.equal((await call('GET', '/api/ranking?by=gold', { cookie: ewa })).data.by, 'level');
    // The professions to pick from come with the order, the game's own, and
    // the Kultywacja after them.
    assert.deepEqual(byProfession.profession, null);
    assert.deepEqual(byProfession.professions.map(({ id }) => id), [...content.professions.map(({ id }) => id), 'cultivation']);
  });

  test('the Ranking by the Kultywacja, picked after the professions: its level, only those who have one, and no part of the highest profession', async () => {
    const database = await db();
    const set = (name, level, xp) => database.prepare('UPDATE characters SET cultivation_level = ?, cultivation_xp = ? WHERE name = ?').bind(level, xp, name).run();
    await player('Ewa', { level: 30 });
    await set('Ala', 12, 30);
    await set('Ola', 12, 90);
    const { data } = await call('GET', '/api/ranking?by=profession&profession=cultivation', { cookie: players.ala });
    assert.equal(data.profession, 'cultivation');
    assert.deepEqual(data.rows.map(({ name, profession }) => [name, profession]), [
      ['Ola', { id: 'cultivation', level: 12 }],
      ['Ala', { id: 'cultivation', level: 12 }],
    ]);
    assert.deepEqual([data.place, data.total], [2, 2]);
    assert.deepEqual(data.professions.at(-1), { id: 'cultivation', name: 'Kultywacja' });
    assert.deepEqual((await call('GET', '/api/ranking?by=profession', { cookie: players.ala })).data.rows, []);
  });

  test('the Ranking by one profession picked (975 B): its level, only those who have worked in it', async () => {
    const database = await db();
    const set = (name, professions) => database.prepare('UPDATE characters SET professions = ? WHERE name = ?').bind(JSON.stringify(professions), name).run();
    await player('Ewa', { level: 30 });
    await set('Ala', { herbalism: { level: 9, xp: 10 }, alchemy: { level: 2, xp: 0 } });
    await set('Ola', { herbalism: { level: 2, xp: 0 }, alchemy: { level: 7, xp: 5 } });
    await set('Ewa', { mining: { level: 12, xp: 0 } });
    const alchemy = (await call('GET', '/api/ranking?by=profession&profession=alchemy', { cookie: players.ala })).data;
    assert.equal(alchemy.profession, 'alchemy');
    assert.deepEqual(alchemy.rows.map(({ name, profession }) => [name, profession]), [
      ['Ola', { id: 'alchemy', level: 7 }],
      ['Ala', { id: 'alchemy', level: 2 }],
    ]);
    assert.equal(alchemy.place, 2);
    assert.equal(alchemy.total, 2);
    const herbalism = (await call('GET', '/api/ranking?by=profession&profession=herbalism', { cookie: players.ala })).data;
    assert.deepEqual(herbalism.rows.map(({ name }) => name), ['Ala', 'Ola']);
    assert.equal(herbalism.place, 1);
    // A profession no one has worked in, an unknown one (the highest, as
    // before) and the profession under another order (left aside).
    assert.deepEqual((await call('GET', '/api/ranking?by=profession&profession=jewelcrafting', { cookie: players.ala })).data.rows, []);
    const unknown = (await call('GET', "/api/ranking?by=profession&profession=x') OR 1=1 --", { cookie: players.ala })).data;
    assert.equal(unknown.profession, null);
    assert.deepEqual(unknown.rows.map(({ name }) => name), ['Ewa', 'Ala', 'Ola']);
    const byLevel = (await call('GET', '/api/ranking?by=level&profession=alchemy', { cookie: players.ala })).data;
    assert.equal(byLevel.profession, null);
    assert.equal(byLevel.professions, undefined);
  });

  // Gracz poz. 45 through the author (24.11.2026): „żeby wiedzieć np. czy
  // się jest najlepszym klerykiem”.
  test('the Ranking of one class picked: in every order only its characters, of any evolution, with their places and the own place among them', async () => {
    const database = await db();
    const ewa = await player('Ewa', { level: 30, classLevel: 2, classId: 'cleric' });
    await player('Iga', { level: 6, classLevel: 25, classId: 'cleric' });
    // Iga has evolved: still a cleric.
    const evolution = Object.values(content.evolutionsById).find((one) => one.classId === 'cleric');
    await database.prepare("UPDATE characters SET evolution = ? WHERE name = 'Iga'").bind(evolution.id).run();
    const clerics = (await call('GET', '/api/ranking?class=cleric', { cookie: players.ola })).data;
    assert.equal(clerics.classId, 'cleric');
    assert.deepEqual(clerics.rows.map(({ place, name, classId }) => [place, name, classId]), [
      [1, 'Ewa', 'cleric'],
      [2, 'Iga', 'cleric'],
    ]);
    assert.equal(clerics.rows[1].className, classNameOf({ classId: 'cleric', evolution: evolution.id, appearance: 'female' }, content));
    assert.equal(clerics.total, 2);
    // Ola, a mage, has no place among the clerics; among the mages she has.
    assert.equal(clerics.place, null);
    const mages = (await call('GET', '/api/ranking?class=mage', { cookie: players.ola })).data;
    assert.deepEqual(mages.rows.map(({ name }) => name), ['Ala', 'Ola']);
    assert.deepEqual([mages.place, mages.total], [2, 2]);
    // By the class's level, and a page of one at a time, past the end the last.
    const byClass = (await call('GET', '/api/ranking?by=class&class=cleric', { cookie: ewa })).data;
    assert.deepEqual(byClass.rows.map(({ place, name }) => [place, name]), [
      [1, 'Iga'],
      [2, 'Ewa'],
    ]);
    assert.equal(byClass.place, 2);
    const second = (await call('GET', '/api/ranking?by=class&class=cleric&limit=1&offset=1', { cookie: ewa })).data;
    assert.deepEqual([second.offset, second.total, second.rows.map(({ place, name, own }) => [place, name, own])], [1, 2, [[2, 'Ewa', true]]]);
    assert.equal((await call('GET', '/api/ranking?by=class&class=cleric&limit=1&offset=9', { cookie: ewa })).data.offset, 1);
    // By profession: the clerics who have worked in one.
    await database.prepare("UPDATE characters SET professions = ? WHERE name IN ('Ala', 'Ewa')").bind(JSON.stringify({ herbalism: { level: 4, xp: 0 } })).run();
    const workers = (await call('GET', '/api/ranking?by=profession&profession=herbalism&class=cleric', { cookie: ewa })).data;
    assert.deepEqual([workers.profession, workers.classId, workers.rows.map(({ name }) => name), workers.place], ['herbalism', 'cleric', ['Ewa'], 1]);
    // An unknown class is all of them.
    const unknown = (await call('GET', "/api/ranking?class=x') OR 1=1 --", { cookie: ewa })).data;
    assert.equal(unknown.classId, null);
    assert.deepEqual(unknown.rows.map(({ name }) => name), ['Ewa', 'Ala', 'Ola', 'Iga']);
  });

  test('the Ranking of the Wieże (#531): by the highest floor won in each tower, a tie to the first there, only characters that have won one', async () => {
    const database = await db();
    await player('Ewa', { level: 30, classLevel: 2, classId: 'cleric' });
    await player('Iga', { level: 40, classLevel: 5 });
    const record = (best, reached) => JSON.stringify({ best, ...(reached && { reached }), chests: {}, champions: {} });
    const set = (name, towers) => database.prepare('UPDATE characters SET towers = ? WHERE name = ?').bind(towers, name).run();
    // Ola and Iga on floor 12 of the Wieża Solo, Iga there first; Ewa on
    // the same floor from before the time was kept: the first of the three.
    await set('Ola', record({ solo: 12, party: 3 }, { solo: 2000, party: 1000 }));
    await set('Iga', record({ solo: 12 }, { solo: 1000 }));
    await set('Ewa', record({ solo: 12, party: 9 }));
    await set('Ala', record({ solo: 30 }, { solo: 5000 }));
    const solo = (await call('GET', '/api/ranking?by=tower-solo', { cookie: players.ola })).data;
    assert.equal(solo.by, 'tower-solo');
    assert.deepEqual(solo.rows.map(({ place, name, floor, own }) => [place, name, floor, own]), [
      [1, 'Ala', 30, false],
      [2, 'Ewa', 12, false],
      [3, 'Iga', 12, false],
      [4, 'Ola', 12, true],
    ]);
    assert.deepEqual([solo.place, solo.total], [4, 4]);
    // The Wieża Przymierzy: only those that won a floor there.
    const party = (await call('GET', '/api/ranking?by=tower-party', { cookie: players.ola })).data;
    assert.deepEqual(party.rows.map(({ name, floor }) => [name, floor]), [
      ['Ewa', 9],
      ['Ola', 3],
    ]);
    assert.deepEqual([party.place, party.total], [2, 2]);
    // One class's, and Ala without a floor there has no place.
    const clerics = (await call('GET', '/api/ranking?by=tower-party&class=cleric', { cookie: players.ala })).data;
    assert.deepEqual([clerics.rows.map(({ name }) => name), clerics.place], [['Ewa'], null]);
    // The other orders have no floors.
    assert.equal((await call('GET', '/api/ranking', { cookie: players.ola })).data.rows[0].floor, undefined);
  });

  test('a friendship starts with an invitation and holds once accepted', async () => {
    const sent = await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'ola' } });
    assert.equal(sent.status, 200);
    assert.deepEqual(sent.data.outgoing.map(({ name }) => name), ['Ola']);
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ola' } })).data.error.code, 'invited');
    // The light on the tab tells Ola of it.
    assert.equal((await call('GET', '/api/chat/latest', { cookie: players.ola })).data.invites, 1);
    const waiting = await friends(players.ola);
    assert.deepEqual(waiting.incoming.map(({ name }) => name), ['Ala']);
    const accepted = await call('POST', '/api/friends/accept', { cookie: players.ola, body: { id: waiting.incoming[0].id } });
    assert.deepEqual(accepted.data.friends.map(({ name }) => name), ['Ala']);
    assert.deepEqual((await friends(players.ala)).friends.map(({ name, level }) => [name, level]), [['Ola', 7]]);
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ola, body: { name: 'Ala' } })).data.error.code, 'friends');
    // The profile knows it, and ending the friendship ends it both ways.
    const profile = (await call('GET', '/api/profile/Ola', { cookie: players.ala })).data.profile;
    assert.deepEqual([profile.relation.state, profile.relation.sentToday], ['friends', false]);
    assert.equal((await call('GET', '/api/profile/Ala', { cookie: players.ala })).data.profile.relation.state, 'self');
    await call('POST', '/api/friends/remove', { cookie: players.ola, body: { id: accepted.data.friends[0].id } });
    assert.deepEqual((await friends(players.ala)).friends, []);
    assert.equal((await call('GET', '/api/profile/Ola', { cookie: players.ala })).data.profile.relation, null);
  });

  test('several friendships end at once, and only one’s own (1.01.2027)', async () => {
    const three = {};
    for (const name of ['Wit', 'Lech', 'Sulim']) three[name] = await player(name, { level: 20, classLevel: 20 });
    const friendsNow = async (who) => (await friends(three[who])).friends.map(({ name }) => name).sort();
    const pair = async (from, to) => {
      await call('POST', '/api/friends/invite', { cookie: three[from], body: { name: to } });
      const { id } = (await friends(three[to])).incoming[0];
      await call('POST', '/api/friends/accept', { cookie: three[to], body: { id } });
      return id;
    };
    const ids = [await pair('Wit', 'Lech'), await pair('Wit', 'Sulim')];
    // A friendship of two others stays, whoever names it.
    const theirs = await pair('Lech', 'Sulim');
    assert.deepEqual(await friendsNow('Wit'), ['Lech', 'Sulim']);
    const answer = await call('POST', '/api/friends/remove', { cookie: three.Wit, body: { ids: [...ids, theirs, 'x', null] } });
    assert.deepEqual([answer.status, answer.data.friends], [200, []]);
    assert.deepEqual([await friendsNow('Lech'), await friendsNow('Sulim')], [['Sulim'], ['Lech']]);
  });

  // #388 (the author, 16.12.2026: „Wchodząc na profil gracza (postaci)
  // powinna być opcja podejrzenia innych jego postaci”).
  test("a character's card names its player's other characters, the oldest first, and none of another account", async () => {
    const database = await db();
    // A second character of Ala's account, set aside.
    const { id: _, ...ala } = await database.prepare("SELECT * FROM characters WHERE name = 'Ala'").first();
    const aside = { ...ala, name: 'Ala Druga', name_key: 'ala druga', role: 'aside', level: 30 };
    const columns = Object.keys(aside);
    await database
      .prepare(`INSERT INTO characters (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
      .bind(...columns.map((column) => aside[column]))
      .run();
    const others = async (name, cookie) =>
      (await call('GET', `/api/profile/${encodeURIComponent(name)}`, { cookie })).data.profile.others.map(({ name: other, classId, level }) => [other, classId, level]);
    assert.deepEqual(await others('Ala', players.ola), [['Ala Druga', ala.class_id, 30]]);
    assert.deepEqual(await others('Ala Druga', players.ola), [['Ala', ala.class_id, 12]]);
    // Her own card names her other one as well; Ola's account has no other.
    assert.deepEqual(await others('Ala', players.ala), [['Ala Druga', ala.class_id, 30]]);
    assert.deepEqual(await others('Ola', players.ala), []);
  });

  // The author's 921 A (13.11.2026): as with a guild's and a party's
  // invitation, none while either of the two has hidden the other in chat.
  test('no friend invitation while either of the two has hidden the other in the chat', async () => {
    const database = await db();
    const account = async (name) => (await database.prepare('SELECT user_id FROM characters WHERE name = ?').bind(name).first()).user_id;
    const [ala, ola] = [await account('Ala'), await account('Ola')];
    const hide = (who, whom) => database.prepare('INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, ?, ?)').bind(who, whom, 'x', Date.now()).run();
    // Ola hid Ala: Ala's invitation is refused, and so is Ola's own.
    await hide(ola, ala);
    const refused = await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ola' } });
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'blocked');
    assert.equal(refused.data.error.message, 'Ola nie przyjmuje teraz zaproszeń od Ciebie.');
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ola, body: { name: 'Ala' } })).data.error.code, 'blocked');
    assert.deepEqual((await friends(players.ola)).incoming, []);
    // Hidden no more: the invitation goes.
    await database.prepare('DELETE FROM chat_blocks').run();
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ola' } })).status, 200);
  });

  test('an invitation both ways is a friendship, and nobody below the Społeczność can be invited', async () => {
    await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ola' } });
    const back = await call('POST', '/api/friends/invite', { cookie: players.ola, body: { name: 'Ala' } });
    assert.deepEqual(back.data.friends.map(({ name }) => name), ['Ala']);
    await player('Iza', { level: 4 });
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Iza' } })).data.error.code, 'locked');
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ala' } })).data.error.code, 'self');
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Nikt' } })).status, 404);
  });

  test('a friend\'s dot says online, busy (no trade now) or offline', async () => {
    await befriend(players.ala, players.ola, 'Ola');
    const status = async () => (await friends(players.ala)).friends[0].status;
    await (await db()).prepare("UPDATE users SET seen_at = 0 WHERE id = (SELECT user_id FROM characters WHERE name = 'Ola')").run();
    assert.equal(await status(), 'offline');
    await call('GET', '/api/chat/latest', { cookie: players.ola });
    assert.equal(await status(), 'online');
    // Away on an exploration, or with trades turned off: no trade now.
    assert.equal((await call('POST', '/api/hunts', { cookie: players.ola, body: { areaId: 'windfalls-edge', minutes: 5 } })).status, 201);
    assert.equal(await status(), 'busy');
    await call('POST', '/api/hunts/cancel', { cookie: players.ola });
    assert.equal(await status(), 'online');
    await call('POST', '/api/trade/settings', { cookie: players.ola, body: { off: true } });
    assert.equal(await status(), 'busy');
    await call('POST', '/api/trade/settings', { cookie: players.ola, body: { off: false } });
    // Set aside for another character of the account: offline.
    assert.equal((await call('POST', '/api/character', { cookie: players.ola, body: { name: 'Ola Druga', classId: 'mage', appearance: 'female' } })).status, 201);
    assert.equal(await status(), 'offline');
  });

  test('a character has at most 30 friends and invitations', async () => {
    const { max } = content.community.friends;
    const database = await db();
    const ala = await database.prepare("SELECT id FROM characters WHERE name = 'Ala'").first();
    // Friends made straight in the database, all but one.
    for (let index = 0; index < max - 1; index += 1) {
      const { cookie } = await signUp(`gracz${index}`);
      await call('POST', '/api/character', { cookie, body: { name: `Gracz${index}`, classId: 'warrior', appearance: 'male' } });
      await database
        .prepare("INSERT INTO friends (character_id, friend_id, created_at, accepted_at) SELECT ?, id, 0, 0 FROM characters WHERE name = ?")
        .bind(ala.id, `Gracz${index}`)
        .run();
    }
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ola' } })).status, 200);
    await player('Ewa');
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ewa' } })).data.error.code, 'full');
  });

  // Characters of Ola's account set aside, made straight in the database:
  // `count` of them, to fill a list at once. Their ids.
  async function others(count) {
    const database = await db();
    const { id: _, ...ola } = await database.prepare("SELECT * FROM characters WHERE name = 'Ola'").first();
    const ids = [];
    for (let index = 0; index < count; index += 1) {
      const data = { ...ola, name: `Inna${index}`, name_key: `inna${index}`, role: 'aside' };
      const columns = Object.keys(data);
      const made = await database
        .prepare(`INSERT INTO characters (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
        .bind(...columns.map((column) => data[column]))
        .run();
      ids.push(made.meta.last_row_id);
    }
    return ids;
  }
  const friendRow = async (from, to, acceptedAt = null) =>
    (await db()).prepare('INSERT INTO friends (character_id, friend_id, created_at, accepted_at) VALUES (?, ?, 0, ?)').bind(from, to, acceptedAt).run();
  const idOf = async (name) => (await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
  const listOf = async (id) => (await (await db()).prepare('SELECT COUNT(*) AS count FROM friends WHERE character_id = ? OR friend_id = ?').bind(id, id).first()).count;

  // The code review: the cap was counted before the invitation was written,
  // so two sent at the same moment both went in. Here another invitation of
  // Ala's lands just before hers is written.
  test('invitations sent at the same moment never take a list past the cap; the same one twice goes once', async () => {
    const { max } = content.community.friends;
    const database = await db();
    const ala = await idOf('Ala');
    const filler = await others(max);
    // One place left: max - 2 friends and an invitation waiting.
    for (const id of filler.slice(0, max - 2)) await friendRow(ala, id, 0);
    await friendRow(ala, filler[max - 2]);
    const invite = (racing) => inviteFriend({ request: posted('/api/friends/invite', players.ala, { name: 'Ola' }), env: { DB: racing }, now: Date.now() });
    let racing = meanwhile(database, /INTO friends\b/, () => friendRow(ala, filler[max - 1]));
    await assert.rejects(invite(racing), (error) => error.code === 'full' && error.message === `Masz już ${max} znajomych i zaproszeń. Usuń kogoś, żeby zaprosić nową postać.`);
    assert.ok(racing.done);
    assert.equal(await listOf(ala), max);
    // The same invitation sent twice at once: once, and the second tap
    // hears it waits (it ended in an error of the server).
    await database.prepare('DELETE FROM friends WHERE character_id = ? AND friend_id = ?').bind(ala, filler[max - 1]).run();
    racing = meanwhile(database, /INTO friends\b/, async () => friendRow(ala, await idOf('Ola')));
    await assert.rejects(invite(racing), (error) => error.code === 'invited' && error.message === 'Zaproszenie dla postaci Ola już czeka.');
    assert.equal(await listOf(ala), max);
  });

  // The author, 14.11.2026: „Niech nie da się dodawać do znajomych kogoś
  // kto ma pełną listę”.
  test('no invitation goes to a character whose list of friends is full', async () => {
    const { max } = content.community.friends;
    const ola = await idOf('Ola');
    const filler = await others(max);
    for (const id of filler) await friendRow(ola, id, 0);
    const refused = await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ola' } });
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'full');
    assert.equal(refused.data.error.message, `Ola ma już ${max} znajomych.`);
    assert.deepEqual((await friends(players.ola)).incoming, []);
    // A place free on her list: the invitation goes.
    await (await db()).prepare('DELETE FROM friends WHERE character_id = ? AND friend_id = ?').bind(ola, filler[0]).run();
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ala, body: { name: 'Ola' } })).status, 200);
  });

  test('invitations accepted at the same moment never take a list past the cap; one accepted twice is accepted', async () => {
    const { max } = content.community.friends;
    const database = await db();
    const ala = await idOf('Ala');
    const filler = await others(max);
    // One place left: max - 1 friends, and two invitations waiting for her.
    for (const id of filler.slice(0, max - 1)) await friendRow(ala, id, 0);
    await friendRow(filler[max - 1], ala);
    assert.equal((await call('POST', '/api/friends/invite', { cookie: players.ola, body: { name: 'Ala' } })).status, 200);
    const { id } = await database.prepare('SELECT id FROM friends WHERE character_id = ? AND friend_id = ?').bind(await idOf('Ola'), ala).first();
    const accept = (racing) => acceptFriend({ request: posted('/api/friends/accept', players.ala, { id }), env: { DB: racing }, now: Date.now() });
    // The other one accepted just before Ola's is written.
    let racing = meanwhile(database, /UPDATE friends SET accepted_at/, () => database.prepare('UPDATE friends SET accepted_at = 0 WHERE character_id = ? AND friend_id = ?').bind(filler[max - 1], ala).run());
    await assert.rejects(accept(racing), (error) => error.code === 'full' && error.message === `Masz już ${max} znajomych. Usuń kogoś, żeby przyjąć zaproszenie.`);
    assert.ok(racing.done);
    assert.equal((await database.prepare('SELECT COUNT(*) AS count FROM friends WHERE (character_id = ? OR friend_id = ?) AND accepted_at IS NOT NULL').bind(ala, ala).first()).count, max);
    assert.equal((await database.prepare('SELECT accepted_at FROM friends WHERE id = ?').bind(id).first()).accepted_at, null);
    // With a place again, Ola's accepted twice at once: both taps hear it is.
    await database.prepare('DELETE FROM friends WHERE character_id = ? AND friend_id = ?').bind(filler[max - 1], ala).run();
    racing = meanwhile(database, /UPDATE friends SET accepted_at/, () => database.prepare('UPDATE friends SET accepted_at = 0 WHERE id = ?').bind(id).run());
    const answer = await accept(racing);
    assert.equal(answer.status, 200);
    assert.equal((await answer.json()).text, 'Ola jest teraz wśród Twoich znajomych.');
  });

  test('one Upominek a day to each friend, with its reward for the friend\'s level', async () => {
    const accepted = await befriend(players.ala, players.ola, 'Ola');
    const id = accepted.data.friends[0].id;
    // Both have an Upominek to send, and the light on the tab says so.
    const unsent = async (cookie) => (await call('GET', '/api/chat/latest', { cookie })).data.unsent;
    assert.deepEqual([await unsent(players.ala), await unsent(players.ola)], [1, 1]);
    const sent = await call('POST', '/api/friends/gift', { cookie: players.ala, body: { id } });
    assert.deepEqual([await unsent(players.ala), await unsent(players.ola)], [0, 1]);
    assert.equal(sent.status, 200);
    assert.equal(sent.data.friends[0].sentToday, true);
    assert.equal((await call('POST', '/api/friends/gift', { cookie: players.ala, body: { id } })).data.error.code, 'sent');
    const row = await (await db()).prepare('SELECT reward FROM gifts').first();
    const reward = JSON.parse(row.reward);
    assert.equal(reward.timePoints, 1);
    // Gold or one resource, as much as the engine gives at Ola's level 7.
    const gold = giftReward(7, [0, 0], content).gold;
    const resource = Object.values(giftReward(7, [0.99, 0], content).resources)[0];
    assert.ok(reward.gold === gold || Object.values(reward.resources)[0] === resource, JSON.stringify(reward));
    // Ola sees it waiting, and so does the light on the tab.
    const seen = await friends(players.ola);
    assert.deepEqual([seen.gifts.waiting, seen.friends[0].waiting], [1, 1]);
    assert.equal((await call('GET', '/api/chat/latest', { cookie: players.ola })).data.gifts, 1);
    // A friend's tomorrow is another day.
    await (await db()).prepare('UPDATE gifts SET day = ?').bind('2000-01-01').run();
    assert.equal((await call('POST', '/api/friends/gift', { cookie: players.ala, body: { id } })).status, 200);
  });

  // The author's 834 A (12.11.2026): a new character of another account
  // sent the main character every day an Upominek of the main character's
  // level. Below the Wymiana's level it is rolled for the sender's level.
  test('an Upominek from a character below the Wymiana\'s level gives no more than its own level would', async () => {
    const { minLevel } = content.community.trade;
    const database = await db();
    const rolled = async (cookie, name) => {
      await database.prepare('DELETE FROM gifts').run();
      const id = (await friends(cookie)).friends.find((friend) => friend.name === name).id;
      assert.equal((await call('POST', '/api/friends/gift', { cookie, body: { id } })).status, 200);
      return JSON.parse((await database.prepare('SELECT reward FROM gifts').first()).reward);
    };
    // Gold at the level it is rolled for, or that level's one resource.
    const worth = (reward, level) => reward.gold === giftReward(level, [0, 0], content).gold || Object.values(reward.resources)[0] === Object.values(giftReward(level, [0.99, 0], content).resources)[0];
    players.big = await player('Wielki', { level: 100 });
    await befriend(players.ola, players.big, 'Wielki');
    // Ola at level 7 gives Wielki an Upominek of level 7, not 100.
    const small = await rolled(players.ola, 'Wielki');
    assert.equal(small.timePoints, 1);
    assert.ok(worth(small, 7) && !worth(small, 100), JSON.stringify(small));
    // Every one of "Wyślij wszystkie" too.
    await database.prepare('DELETE FROM gifts').run();
    assert.equal((await call('POST', '/api/friends/gift-all', { cookie: players.ola })).status, 200);
    assert.ok(worth(JSON.parse((await database.prepare('SELECT reward FROM gifts').first()).reward), 7));
    // To a receiver below the sender, still the receiver's level.
    await database.prepare('UPDATE characters SET level = 15 WHERE name = ?').bind('Ola').run();
    await befriend(players.ala, players.ola, 'Ola');
    await database.prepare('UPDATE characters SET level = 9 WHERE name = ?').bind('Ala').run();
    assert.ok(worth(await rolled(players.ola, 'Ala'), 9));
    // From the Wymiana's level on, the receiver's level as before.
    await database.prepare('UPDATE characters SET level = ? WHERE name = ?').bind(minLevel, 'Ola').run();
    const big = await rolled(players.ola, 'Wielki');
    assert.ok(worth(big, 100) && !worth(big, minLevel), JSON.stringify(big));
  });

  test('"Wyślij wszystkie": today\'s Upominek to every friend not given one yet', async () => {
    const accepted = await befriend(players.ala, players.ola, 'Ola');
    players.ewa = await player('Ewa');
    await befriend(players.ala, players.ewa, 'Ewa');
    // One sent by hand already.
    assert.equal((await call('POST', '/api/friends/gift', { cookie: players.ala, body: { id: accepted.data.friends[0].id } })).status, 200);
    const all = await call('POST', '/api/friends/gift-all', { cookie: players.ala });
    assert.equal(all.status, 200);
    assert.equal(all.data.sent, 1);
    assert.equal(all.data.friends.length, 2);
    assert.ok(all.data.friends.every((friend) => friend.sentToday));
    assert.equal((await (await db()).prepare('SELECT COUNT(*) AS count FROM gifts').first()).count, 2);
    assert.equal((await call('POST', '/api/friends/gift-all', { cookie: players.ala })).data.error.code, 'sent');
  });

  test('collecting the Upominki pays all they hold, at most claimsPerDay a day', async () => {
    const database = await db();
    const limit = content.community.gift.claimsPerDay;
    const ola = await database.prepare("SELECT id, gold, time_points, resources FROM characters WHERE name = 'Ola'").first();
    // Two more than a day's limit, from twelve senders over the days before
    // today, each worth 1 Time Point and 5 gold, or 3 wood. They are
    // collected oldest first, in the order they were sent.
    const senders = 12;
    const sent = [];
    for (let index = 0; index < senders; index += 1) {
      const { cookie } = await signUp(`dawca${index}`);
      await call('POST', '/api/character', { cookie, body: { name: `Dawca${index}`, classId: 'warrior', appearance: 'male' } });
    }
    for (let back = 1; sent.length < limit + 2; back += 1) {
      const day = questPeriod('daily', Date.now() - back * 86400000, content).key;
      for (let index = 0; index < senders && sent.length < limit + 2; index += 1) {
        const reward = index % 2 === 0 ? { timePoints: 1, gold: 5, resources: {} } : { timePoints: 1, gold: 0, resources: { wood: 3 } };
        await database
          .prepare("INSERT INTO gifts (sender_id, receiver_id, day, created_at, reward) SELECT id, ?, ?, 0, ? FROM characters WHERE name = ?")
          .bind(ola.id, day, JSON.stringify(reward), `Dawca${index}`)
          .run();
        sent.push(reward);
      }
    }
    const taken = sent.slice(0, limit);
    const gold = taken.reduce((sum, reward) => sum + reward.gold, 0);
    const wood = taken.reduce((sum, reward) => sum + (reward.resources.wood ?? 0), 0);
    const claimed = await call('POST', '/api/friends/claim', { cookie: players.ola });
    assert.equal(claimed.status, 200);
    assert.deepEqual(claimed.data.reward, { count: limit, timePoints: limit, gold, resources: { wood } });
    const after = await database.prepare("SELECT gold, time_points, resources FROM characters WHERE name = 'Ola'").first();
    assert.equal(after.gold, ola.gold + gold);
    assert.ok(after.time_points >= ola.time_points + limit);
    assert.equal(JSON.parse(after.resources).wood, (JSON.parse(ola.resources).wood ?? 0) + wood);
    assert.deepEqual([claimed.data.gifts.claimedToday, claimed.data.gifts.waiting], [limit, 2]);
    // The rest waits for tomorrow, and the light does not promise it today.
    assert.equal((await call('POST', '/api/friends/claim', { cookie: players.ola })).data.error.code, 'limit');
    assert.equal((await call('GET', '/api/chat/latest', { cookie: players.ola })).data.gifts, 0);
  });

  // The author, 7.11.2026: "Zwiększmy możliwość odbierania upominków do 30 dziennie."
  test('a character collects up to 30 Upominki a day', () => {
    assert.equal(content.community.gift.claimsPerDay, 30);
  });

  test('a character gone takes its friendships and Upominki along', async () => {
    const accepted = await befriend(players.ala, players.ola, 'Ola');
    await call('POST', '/api/friends/gift', { cookie: players.ala, body: { id: accepted.data.friends[0].id } });
    await call('DELETE', '/api/character', { cookie: players.ala });
    const database = await db();
    assert.equal((await database.prepare('SELECT COUNT(*) AS count FROM friends').first()).count, 0);
    assert.equal((await database.prepare('SELECT COUNT(*) AS count FROM gifts').first()).count, 0);
  });

  // The Propozycje Systemu (1455; the author, 3.12.2026: „Dodaj funkcje
  // proponowania losowych osób z gry przez System w liście znajomych”): a
  // few characters at random that the character may invite and that could
  // accept. Accounts are seen as the game sees them (users.seen_at).
  const HOUR = 3600000;
  const DAY = 24 * HOUR;
  async function seen(at, ...names) {
    const database = await db();
    for (const name of names) await database.prepare('UPDATE users SET seen_at = ? WHERE id = (SELECT user_id FROM characters WHERE name = ?)').bind(at, name).run();
  }
  async function suggested(cookie) {
    const answer = await call('GET', '/api/friends/suggestions', { cookie });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    return answer.data.suggestions;
  }
  const suggestedNames = async (cookie) => (await suggested(cookie)).map(({ name }) => name).sort();

  test('Propozycje Systemu: count characters drawn anew at each call, each as a row of the Znajomi with its last time online', async () => {
    const { count } = content.community.friends.suggestions;
    const classes = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
    const names = ['Ewa', 'Iza', 'Basia', 'Kasia', 'Zosia', 'Marta', 'Lena'];
    for (const [index, name] of names.entries()) await player(name, { level: 10 + index, classLevel: 2 + index, classId: classes[index % classes.length] });
    const now = Date.now();
    await seen(now - 3 * HOUR, 'Ola', ...names);
    // Ewa plays now.
    await seen(now, 'Ewa');
    const all = ['Ola', ...names];
    const database = await db();
    const stored = new Map();
    for (const name of all) {
      stored.set(name, await database.prepare('SELECT c.id, c.class_id, c.level, c.class_level, u.seen_at FROM characters c JOIN users u ON u.id = c.user_id WHERE c.name = ?').bind(name).first());
    }
    const drawn = new Set();
    for (let round = 0; round < 25; round += 1) {
      const rows = await suggested(players.ala);
      assert.equal(rows.length, count);
      assert.equal(new Set(rows.map(({ name }) => name)).size, count);
      for (const row of rows) {
        const one = stored.get(row.name);
        assert.ok(one, row.name);
        // No friendship yet (id null), the character's own id for a Wymiana,
        // and `online` while its player plays.
        assert.deepEqual(row, {
          id: null,
          characterId: one.id,
          name: row.name,
          guildTag: null,
          nameColor: null,
          classId: one.class_id,
          level: one.level,
          classLevel: one.class_level,
          lastSeen: one.seen_at,
          online: row.name === 'Ewa',
        });
        drawn.add(row.name);
      }
    }
    // Each call draws anew: in 25 calls each of the eight came.
    assert.deepEqual([...drawn].sort(), [...all].sort());
  });

  test('Propozycje Systemu: never the character itself or another of its account, and only characters played now', async () => {
    const database = await db();
    // A character of Ala's account set aside, and one of Ola's.
    const { id: _, ...ala } = await database.prepare("SELECT * FROM characters WHERE name = 'Ala'").first();
    const aside = { ...ala, name: 'Ala Druga', name_key: 'ala druga', role: 'aside' };
    const columns = Object.keys(aside);
    await database
      .prepare(`INSERT INTO characters (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
      .bind(...columns.map((column) => aside[column]))
      .run();
    await others(1);
    await seen(Date.now(), 'Ola');
    assert.deepEqual(await suggestedNames(players.ala), ['Ola']);
    // Ala's account was seen as she asked: Ola gets her, not her own one set aside.
    assert.deepEqual(await suggestedNames(players.ola), ['Ala']);
  });

  test('Propozycje Systemu: no friend and no invitation, either way', async () => {
    const names = ['Ewa', 'Iza', 'Basia', 'Kasia', 'Lena'];
    for (const name of names) await player(name);
    await seen(Date.now(), ...names);
    const ala = await idOf('Ala');
    // Friends Ala invited and friends who invited her; her invitation
    // waiting, and one waiting for her.
    await friendRow(ala, await idOf('Ewa'), 0);
    await friendRow(await idOf('Iza'), ala, 0);
    await friendRow(ala, await idOf('Basia'));
    await friendRow(await idOf('Kasia'), ala);
    assert.deepEqual(await suggestedNames(players.ala), ['Lena']);
  });

  test('Propozycje Systemu: nobody hidden in the chat, either way', async () => {
    const names = ['Kasia', 'Zosia', 'Lena'];
    for (const name of names) await player(name);
    await seen(Date.now(), ...names);
    const database = await db();
    const account = async (name) => (await database.prepare('SELECT user_id FROM characters WHERE name = ?').bind(name).first()).user_id;
    const hide = async (who, whom) =>
      database.prepare('INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, ?, ?)').bind(await account(who), await account(whom), whom, Date.now()).run();
    // Ala hid Kasia, and Zosia hid Ala.
    await hide('Ala', 'Kasia');
    await hide('Zosia', 'Ala');
    assert.deepEqual(await suggestedNames(players.ala), ['Lena']);
    await database.prepare('DELETE FROM chat_blocks').run();
    assert.deepEqual(await suggestedNames(players.ala), ['Kasia', 'Lena', 'Zosia']);
  });

  test('Propozycje Systemu: only accounts seen within activeDays days, and only characters with the Społeczność', async () => {
    const { activeDays } = content.community.friends.suggestions;
    for (const name of ['Ewa', 'Marta', 'Wanda']) await player(name);
    await player('Hela', { level: 4 });
    const now = Date.now();
    await seen(now - activeDays * DAY + HOUR, 'Ewa');
    await seen(now - activeDays * DAY - HOUR, 'Marta');
    // Wanda's account has never been seen; Hela plays now, below the Społeczność.
    await seen(null, 'Wanda');
    await seen(now, 'Ola', 'Hela');
    assert.deepEqual(await suggestedNames(players.ala), ['Ewa', 'Ola']);
  });

  test('Propozycje Systemu: nobody whose list of friends is full', async () => {
    const { max } = content.community.friends;
    await player('Lena');
    await seen(Date.now(), 'Ola', 'Lena');
    const ola = await idOf('Ola');
    const filler = await others(max);
    for (const id of filler) await friendRow(ola, id, 0);
    assert.deepEqual(await suggestedNames(players.ala), ['Lena']);
    // A place free on her list: Ola comes again. The invitations she sent
    // do not close it, as for an invitation (inviteFriend).
    await (await db()).prepare('DELETE FROM friends WHERE character_id = ? AND friend_id = ?').bind(ola, filler[0]).run();
    await friendRow(ola, await idOf('Lena'));
    assert.deepEqual(await suggestedNames(players.ala), ['Lena', 'Ola']);
  });

  test('Propozycje Systemu: none while the character\'s friends and the invitations it sent fill its list', async () => {
    const { max } = content.community.friends;
    await player('Lena');
    await seen(Date.now(), 'Lena');
    const ala = await idOf('Ala');
    const filler = await others(max);
    for (const id of filler.slice(0, max - 1)) await friendRow(ala, id, 0);
    // An invitation waiting for her leaves her a place…
    await friendRow(filler[max - 1], ala);
    assert.deepEqual(await suggestedNames(players.ala), ['Lena']);
    // …and one she sent takes it.
    await (await db()).prepare('DELETE FROM friends WHERE character_id = ? AND friend_id = ?').bind(filler[max - 1], ala).run();
    await friendRow(ala, filler[max - 1]);
    assert.deepEqual(await suggested(players.ala), []);
  });
});
