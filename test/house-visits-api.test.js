// What others see of a Chata and leave in it (src/server/house-visits.js;
// DECISIONS.md, „Chata: poziom domu i siedem izb”): anybody's house by its
// character's name, one „Podoba mi się” a day, and the Świetlica, which receives
// friends and the people of the guild: the visits that count, with a Punkt Czasu
// for both, and the guest book, kept by the chat's rules. The names are
// synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { questPeriod } from '../src/engine/index.js';
import { topLevel } from '../src/engine/house.js';
import { characterRemoval } from '../src/server/characters.js';
import { readFeatures } from '../src/server/features.js';
import { countVisit, signBook, visitHouse } from '../src/server/house-visits.js';
import { content } from './helpers/content.js';
import { DAY, FLAGS, HOUR, NOON, code, discoveries, setting } from './helpers/house.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const rules = content.house;
const { perVisitor, entries, length } = rules.common;
const TOP = topLevel(content);
const trophies = content.trophies.map((trophy) => trophy.monster);

describe('a visit to a Chata', () => {
  const server = useServer({ ...FLAGS, HOUSE: 'on', TEST_CLOCK: 'on' });
  const { call, db } = server;
  const { run, first, raise, player, stand } = setting(server);
  let ala;
  let bolek;

  const send = (who, path, body, now = NOON) => call('POST', `/api/house/${path}`, { cookie: who.cookie, body, now });
  const visit = (who, name, now = NOON) => call('GET', `/api/house/visit/${encodeURIComponent(name)}`, { cookie: who.cookie, now });
  const seen = async (who, name, now = NOON) => (await visit(who, name, now)).data.visit;
  const points = async (who) => (await first('SELECT time_points AS points FROM characters WHERE id = ?', who.id)).points;
  const friends = (one, other) => run('INSERT INTO friends (character_id, friend_id, created_at, accepted_at) VALUES (?, ?, 1, 1)', one.id, other.id);
  const hides = (who, other) => run("INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, 'x', 1)", who.user, other.user);
  // The chat's rules accepted, which the book asks for too.
  const speaks = (...all) => Promise.all(all.map((who) => run('UPDATE users SET chat_rules_at = 1 WHERE id = ?', who.user)));

  beforeEach(async () => {
    ala = await player('Ala');
    bolek = await player('Bolek');
  });

  test('anybody signed in may look into a house that stands, and into no other', async () => {
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(trophies.slice(0, 3)), ala.id);
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_house']);
    // Not before the camp has raised it, and at once then, looked at or not.
    await raise(ala, 1, NOON + HOUR);
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_house']);
    assert.deepEqual((await seen(bolek, 'Ala', NOON + HOUR)).rooms.map((one) => one.id), ['main', 'garden']);
    await stand(ala, 3, { main: 3 }, { decor: 131, likes: 128, looks: { 'main-stove': 'tiled', house: 'red' }, owned: { 'main-stove': ['tiled'], house: ['red'] }, wall: [trophies[1], null, trophies[0]] });
    await stand(bolek, 1, {}, { decor: 200 });
    const { status, data } = await visit(bolek, 'ala');
    assert.equal(status, 200, JSON.stringify(data));
    const { looks, ...rest } = data.visit;
    assert.deepEqual(rest, {
      name: 'Ala',
      own: false,
      level: 3,
      decor: 131,
      place: 2,
      likes: 128,
      liked: false,
      // Those it has, and nothing of those to come.
      rooms: [{ id: 'main', name: 'Izba główna', level: 3 }, { id: 'garden', name: 'Ogród', level: null }, { id: 'cellar', name: 'Piwnica', level: 1 }, { id: 'hunter', name: 'Izba łowcy', level: 1 }],
      wall: [trophies[1], null, trophies[0], null, null].map((id) => id && ({ id: content.trophyByMonster[id].id, monster: id, name: content.trophyByMonster[id].name, rarity: content.monstersById[id].rarity })),
      fortress: false,
      common: null,
    });
    assert.deepEqual([looks['main-stove'], looks.house, looks['main-walls'], looks['garden-fence']], ['tiled', 'red', 'logs', 'rails']);
    // Nothing of its guests, its builds or its trophies at home.
    assert.ok(!/"guest|build|held|"points"/.test(JSON.stringify(data)));
    assert.equal((await seen(ala, 'Ala')).own, true);
    // The card leads there.
    const card = async (name) => (await call('GET', `/api/profile/${name}`, { cookie: bolek.cookie, now: NOON })).data.profile;
    assert.deepEqual((await card('Ala')).house, { decor: 131 });
    const cela = await player('Cela');
    assert.equal((await card('Cela')).house, null);
    assert.deepEqual(await code(visit(bolek, 'Cela')), [404, 'no_house']);
    assert.deepEqual(await code(visit(bolek, 'Nikt')), [404, 'no_character']);
    assert.deepEqual(await code(call('GET', '/api/house/visit/Ala', { now: NOON })), [401, 'unauthorized']);
    // One set aside shows as in the Ranking; one kept from the others not, and
    // one removed takes along its house with all that was left there.
    await run("UPDATE characters SET role = 'aside' WHERE id = ?", ala.id);
    assert.equal((await visit(bolek, 'Ala')).status, 200);
    await run("UPDATE characters SET role = 'parked' WHERE id = ?", ala.id);
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_character']);
    assert.deepEqual(await code(send(bolek, 'like', { name: 'Ala' })), [404, 'no_character']);
    await run("UPDATE characters SET role = 'aside' WHERE id = ?", ala.id);
    await stand(ala, TOP);
    await friends(cela, ala);
    await speaks(cela);
    for (const [path, body] of [['like', {}], ['visit', {}], ['book', { text: 'Ładnie tu.' }]]) assert.equal((await send(cela, path, { name: 'Ala', ...body })).status, 200, path);
    await (await db()).batch(characterRemoval(await db(), ala.id, NOON));
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_character']);
    for (const left of ['houses WHERE character_id = ?1', 'house_likes WHERE house_id = ?1', 'house_visits WHERE house_id = ?1', "chat_messages WHERE channel = 'book:' || ?1"]) assert.equal(await first(`SELECT 1 FROM ${left}`, ala.id), null, left);
  });

  // The author, 28.12.2026: „nie na wszystkich kartach wyświetlało do tej pory Chate”.
  test('a house has its „Odwiedź” from the end of its build, on the card and among the friends, before anybody has looked at it or the cron has counted it', async () => {
    const cela = await player('Cela');
    for (const other of [ala, cela]) await friends(bolek, other);
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(trophies.slice(0, 3)), ala.id);
    const card = async (now) => (await call('GET', '/api/profile/Ala', { cookie: bolek.cookie, now })).data.profile.house;
    const among = async (now) => Object.fromEntries((await call('GET', '/api/friends', { cookie: bolek.cookie, now })).data.friends.map((one) => [one.name, one.house]));
    await raise(ala, 1, NOON + HOUR);
    assert.deepEqual([await card(NOON), await among(NOON)], [null, { Ala: false, Cela: false }]);
    const after = NOON + HOUR;
    assert.equal(await first('SELECT 1 FROM houses WHERE character_id = ?', ala.id), null);
    // The Wystrój the cron will count: a level of the house, one of its room and three trophies.
    const { level, trophy } = rules.decor;
    const decor = 2 * level + 3 * trophy[0];
    assert.deepEqual([await card(after), await among(after)], [{ decor }, { Ala: true, Cela: false }]);
    const { place, likes, ...there } = await seen(bolek, 'Ala', after);
    assert.deepEqual([there.level, there.decor, place, likes], [1, decor, null, 0]);
    // A heart left there begins the house's own row.
    assert.deepEqual((await send(bolek, 'like', { name: 'Ala' }, after)).data, { likes: 1, liked: true });
    assert.deepEqual(await first('SELECT decor, likes, level FROM houses WHERE character_id = ?', ala.id), { decor, likes: 1, level: 1 });
    // The next level under way takes nothing away.
    await raise(ala, 2, after + HOUR);
    assert.deepEqual([await card(after), (await among(after)).Ala], [{ decor }, true]);
  });

  test('„Podoba mi się” once a day for each player and house, never in one’s own, and it gives nothing but the number', async () => {
    await stand(ala, 1, {}, { decor: 40 });
    await stand(bolek, 1, {}, { decor: 40 });
    const like = (who, name, now = NOON) => send(who, 'like', { name }, now);
    const before = await first('SELECT * FROM characters WHERE id = ?', ala.id);
    const taps = await Promise.all([like(bolek, 'Ala'), like(bolek, 'Ala')]);
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
    assert.deepEqual(taps.find((one) => one.status === 200).data, { likes: 1, liked: true });
    assert.deepEqual(await code(like(bolek, 'Ala', NOON + 10 * HOUR)), [409, 'liked']);
    assert.deepEqual([(await seen(bolek, 'Ala')).liked, (await seen(ala, 'Ala')).liked], [true, false]);
    // Another of the player's characters is the same visitor.
    await run("UPDATE characters SET role = 'aside' WHERE id = ?", bolek.id);
    const other = await player('Bolko', { cookie: bolek.cookie });
    assert.deepEqual(await code(like(other, 'Ala')), [409, 'liked']);
    assert.deepEqual(await code(like(other, 'Bolek')), [409, 'own_house']);
    assert.deepEqual(await code(like(ala, 'Ala')), [409, 'own_house']);
    const cela = await player('Cela');
    assert.equal((await like(cela, 'Ala')).data.likes, 2);
    assert.deepEqual(await code(like(ala, 'Cela')), [404, 'no_house']);
    // The next Polish day once more; a request of the day before, come late,
    // opens nothing.
    assert.equal((await like(other, 'Ala', NOON + DAY)).data.likes, 3);
    assert.deepEqual(await code(like(other, 'Ala', NOON)), [409, 'liked']);
    assert.deepEqual(await code(like(other, 'Ala', NOON + DAY + 1000)), [409, 'liked']);
    assert.deepEqual(await first('SELECT * FROM characters WHERE id = ?', ala.id), before);
    // What its owner changes leaves them as they are.
    assert.equal((await send(ala, 'look/buy', { slot: 'main-stove', look: 'flowers' })).data.house.likes, 3);
    assert.equal((await seen(bolek, 'Ala')).likes, 3);
  });

  test('the Świetlica receives friends and the people of the guild, and nobody its host hides; the others only look at the house', async () => {
    await stand(ala, TOP, { common: 5 });
    assert.deepEqual((await seen(bolek, 'Ala')).common, { received: false });
    const had = await points(bolek);
    assert.deepEqual((await send(bolek, 'visit', { name: 'Ala' })).data, { counted: false });
    await speaks(bolek);
    assert.deepEqual(await code(send(bolek, 'book', { name: 'Ala', text: 'Cześć!' })), [403, 'no_book']);
    // Asked, but not a friend yet.
    await run('INSERT INTO friends (character_id, friend_id, created_at) VALUES (?, ?, 1)', bolek.id, ala.id);
    assert.equal((await seen(bolek, 'Ala')).common.received, false);
    await run('UPDATE friends SET accepted_at = 1');
    assert.deepEqual((await seen(bolek, 'Ala')).common, { received: true, counts: true, book: [], signs: true, length });
    await hides(ala, bolek);
    assert.equal((await seen(bolek, 'Ala')).common.received, false);
    assert.deepEqual((await send(bolek, 'visit', { name: 'Ala' })).data, { counted: false });
    // One of its guild.
    const cela = await player('Cela');
    await run("INSERT INTO guilds (id, name, name_key, tag, created_at) VALUES (7, 'Próba', 'próba', 'PRO', 1)");
    for (const [who, role] of [[ala, 'leader'], [cela, 'member']]) await run('INSERT INTO guild_members (guild_id, character_id, role, joined_at) VALUES (7, ?, ?, 1)', who.id, role);
    assert.equal((await seen(cela, 'Ala')).common.received, true);
    assert.equal(await points(bolek), had);
    // Its own host reads the book there and signs nothing.
    assert.deepEqual((await seen(ala, 'Ala')).common, { received: true, counts: false, book: [], signs: false, length });
    assert.deepEqual((await send(ala, 'visit', { name: 'Ala' })).data, { counted: false });
    await speaks(ala);
    assert.deepEqual(await code(send(ala, 'book', { name: 'Ala', text: 'Do siebie' })), [403, 'no_book']);
    // A house without a Świetlica has nothing of it.
    await stand(ala, 4);
    assert.equal((await seen(cela, 'Ala')).common, null);
    assert.deepEqual((await send(cela, 'visit', { name: 'Ala' })).data, { counted: false });
  });

  test('a visit gives both a Punkt Czasu once a day, as many a day as the room lets', async () => {
    await stand(ala, TOP, { common: 2 });
    const others = [bolek];
    for (const name of ['Cela', 'Darek']) others.push(await player(name));
    for (const who of others) await friends(ala, who);
    for (const who of [ala, ...others]) await call('GET', '/api/character', { cookie: who.cookie, now: NOON });
    const [host, guest] = [await points(ala), await points(bolek)];
    const taps = await Promise.all([1, 2].map(() => send(bolek, 'visit', { name: 'Ala' })));
    assert.deepEqual(taps.map((one) => one.data.counted).sort(), [false, true]);
    const { points: given, character } = taps.find((one) => one.data.counted).data;
    assert.deepEqual([given, character.timePoints, await points(ala), await points(bolek)], [1, guest + 1, host + 1, guest + 1]);
    assert.deepEqual((await seen(bolek, 'Ala')).common.counts, false);
    // The second one still, the third no more, and a higher room lets it again.
    assert.equal((await send(others[1], 'visit', { name: 'Ala' })).data.counted, true);
    assert.equal((await seen(others[2], 'Ala')).common.counts, false);
    assert.equal((await send(others[2], 'visit', { name: 'Ala' })).data.counted, false);
    await stand(ala, TOP, { common: 3 });
    // The marks of the house's visits went with its row, as they are its own.
    assert.equal(await points(ala), host + 2);
    // The next day all over again.
    assert.equal((await send(bolek, 'visit', { name: 'Ala' }, NOON + DAY)).data.counted, true);
    assert.deepEqual((await first('SELECT COUNT(*) AS count, MIN(day) AS day FROM house_visits')).count, 1);
  });

  test('a visitor gets for five visits a day, and two visits for the last place of a day are one', async () => {
    const hosts = [];
    for (let index = 0; index <= perVisitor; index += 1) {
      const who = await player(`Gosp${'abcdefgh'[index]}`);
      await stand(who, TOP);
      await friends(who, bolek);
      hosts.push(who);
    }
    const counted = [];
    for (const who of hosts) counted.push((await send(bolek, 'visit', { name: who.name })).data.counted);
    assert.deepEqual(counted, [...Array(perVisitor).fill(true), false]);
    // The last place of the house's day, taken by another between the look and the write.
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const free = hosts.at(-1);
    await friends(free, ala);
    const DB = meanwhile(await db(), /INSERT INTO house_visits/, async () => assert.equal((await send(ala, 'visit', { name: free.name })).data.counted, true));
    const cela = await player('Cela');
    await friends(free, cela);
    const late = await countVisit({ env: { DB }, request: posted('/api/house/visit', cela.cookie, { name: free.name }), now: NOON });
    assert.deepEqual([DB.done, await late.json()], [true, { counted: false }]);
    assert.equal((await first('SELECT COUNT(*) AS count FROM house_visits WHERE house_id = ?', free.id)).count, 1);
  });

  test('the guest book: an entry a day by the chat’s rules, the newest first, only the last ones', async () => {
    await stand(ala, TOP);
    await friends(ala, bolek);
    const sign = (who, text, now = NOON) => send(who, 'book', { name: 'Ala', text }, now);
    assert.deepEqual(await code(sign(bolek, 'Ładnie tu!')), [403, 'rules']);
    await speaks(ala, bolek);
    for (const [text, refusal] of [['', 'empty'], ['   ', 'empty'], [7, 'empty'], ['x'.repeat(length + 1), 'too_long'], ['Zajrzyj na www.przyklad.pl', 'link']]) assert.deepEqual(await code(sign(bolek, text)), [400, refusal], String(text).slice(0, 30));
    const [rude] = content.chat.words;
    const taps = await Promise.all([1, 2].map(() => sign(bolek, `  Ładnie tu, ${rude}a!  `)));
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
    const { book, signs } = taps.find((one) => one.status === 200).data;
    assert.equal(signs, false);
    assert.deepEqual(book.map(({ name, text, at, own }) => [name, text, at, own]), [['Bolek', `Ładnie tu, ${'*'.repeat(rude.length + 1)}!`, NOON, true]]);
    assert.deepEqual(await code(sign(bolek, 'Jeszcze raz', NOON + HOUR)), [409, 'signed']);
    assert.equal((await seen(bolek, 'Ala')).common.signs, false);
    // The next day another, over the first; the book keeps the last ones.
    const next = questPeriod('daily', NOON, content).endsAt;
    assert.deepEqual((await sign(bolek, 'I znowu jestem', next)).data.book.map((one) => one.text), ['I znowu jestem', book[0].text]);
    for (let day = 1; day <= entries; day += 1) assert.equal((await sign(bolek, `Dzień ${day}`, next + day * DAY)).status, 200);
    const last = await seen(bolek, 'Ala', next + entries * DAY);
    assert.deepEqual([last.common.book.length, last.common.book[0].text, last.common.book.at(-1).text], [entries, `Dzień ${entries}`, 'Dzień 1']);
    assert.equal((await first("SELECT COUNT(*) AS count FROM chat_messages WHERE channel LIKE 'book:%'")).count, entries);
    // One silenced in the chat is silent here.
    await run('UPDATE users SET chat_muted_until = ? WHERE id = ?', 8e15, bolek.user);
    assert.deepEqual(await code(sign(bolek, 'A jednak', next + (entries + 1) * DAY)), [403, 'muted']);
  });

  test('an entry goes by the hand of its writer or of the host, and the moderation still sees one reported', async () => {
    await stand(ala, TOP);
    const cela = await player('Cela');
    for (const who of [bolek, cela]) await friends(ala, who);
    await speaks(ala, bolek, cela);
    const sign = async (who, text, now = NOON) => (await send(who, 'book', { name: 'Ala', text }, now)).data.book[0].id;
    const tear = (who, id) => send(who, 'book/delete', { id });
    const [first_, second] = [await sign(bolek, 'Pierwszy'), await sign(cela, 'Drugi')];
    assert.deepEqual(await code(tear(cela, first_)), [404, 'no_entry']);
    for (const wrong of ['x', null, 999]) assert.deepEqual(await code(tear(ala, wrong)), [404, 'no_entry']);
    // Reported as any message of the chat.
    assert.equal((await call('POST', '/api/chat/report', { cookie: cela.cookie, body: { messageId: first_ }, now: NOON })).status, 200);
    assert.equal((await tear(ala, first_)).status, 200);
    assert.deepEqual(await code(tear(ala, first_)), [404, 'no_entry']);
    assert.equal((await tear(cela, second)).data.deleted, second);
    assert.deepEqual((await seen(cela, 'Ala')).common.book, []);
    await run("UPDATE users SET chat_moderator = 1 WHERE id = ?", bolek.user);
    const { reports } = (await call('GET', '/api/chat/reports', { cookie: bolek.cookie, now: NOON })).data;
    assert.deepEqual(reports.map(({ text, book, deleted, name }) => [text, book, deleted, name]), [['Pierwszy', true, true, 'Bolek']]);
    // An entry of a day is one even when it is gone.
    assert.deepEqual(await code(send(cela, 'book', { name: 'Ala', text: 'Trzeci' })), [409, 'signed']);
    // No message of another channel goes this way, and none of the book by the tabs of the chat.
    await run("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) VALUES ('global', ?, ?, 'Cela', 1, 'warrior', 'Cześć', 1)", cela.user, cela.id);
    const { id: global } = await first("SELECT id FROM chat_messages WHERE channel = 'global'");
    assert.deepEqual(await code(tear(cela, global)), [404, 'no_entry']);
    const tab = await call('GET', `/api/chat?channel=${encodeURIComponent(`book:${ala.id}`)}`, { cookie: cela.cookie, now: NOON });
    assert.equal(tab.status, 404);
    // Whom the reader hides is not in the book it reads.
    await sign(bolek, 'Znowu ja', NOON + DAY);
    await hides(cela, bolek);
    assert.deepEqual([(await seen(cela, 'Ala', NOON + DAY)).common.book.length, (await seen(ala, 'Ala', NOON + DAY)).common.book.length], [0, 1]);
  });

  test('one’s own Świetlica: its book, the day’s visits, and where a visit would still count', async () => {
    const common = async (who, now = NOON) => (await call('GET', '/api/house/common', { cookie: who.cookie, now })).data.common;
    assert.deepEqual(await code(call('GET', '/api/house/common', { cookie: ala.cookie, now: NOON })), [409, 'no_room']);
    await stand(ala, TOP, { common: 3 });
    const cela = await player('Cela', { level: 80 });
    const darek = await player('Darek');
    const ewa = await player('Ewa');
    // Bolek and Cela receive her; Darek has no Świetlica yet, and Ewa hides her.
    for (const who of [bolek, cela, darek, ewa]) await friends(who, ala);
    for (const who of [bolek, cela, ewa]) await stand(who, TOP);
    await stand(darek, 4);
    await hides(ewa, ala);
    await speaks(ala, bolek);
    await run('UPDATE characters SET seen_at = CASE id WHEN ? THEN 2 ELSE 1 END', cela.id);
    assert.deepEqual(await common(ala), { book: [], visits: { today: 0, of: 3 }, made: { today: 0, of: perVisitor }, hosts: [{ name: 'Cela', level: 80 }, { name: 'Bolek', level: 120 }] });
    await send(bolek, 'visit', { name: 'Ala' });
    await send(bolek, 'book', { name: 'Ala', text: 'Dzień dobry' });
    await send(ala, 'visit', { name: 'Cela' });
    const after = await common(ala);
    assert.deepEqual([after.book.map((one) => [one.name, one.text, one.own]), after.visits.today, after.made.today, after.hosts.map((one) => one.name)], [[['Bolek', 'Dzień dobry', false]], 1, 1, ['Bolek']]);
    // Bolek's one visit of the day goes to another, so his is no place to go to.
    await friends(bolek, cela);
    await send(cela, 'visit', { name: 'Bolek' });
    assert.deepEqual((await common(ala)).hosts, []);
    assert.deepEqual((await common(ala, NOON + DAY)).hosts.map((one) => one.name).sort(), ['Bolek', 'Cela']);
  });

  test('a visit asks the database once, and once more for the Świetlica; signing the book holds against another entry of the same moment', async () => {
    await stand(ala, 1, {}, { decor: 40 });
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const base = await db();
    const asked = async () => {
      const { DB, count } = rounds(base);
      await visitHouse({ env: { DB }, request: new Request('https://insightrpg.com/api/house/visit/Ala', { headers: { Cookie: bolek.cookie } }), now: NOON, params: { name: 'Ala' } });
      return count();
    };
    // With the first look of a day one write more, which notes it (house-visitors-api.test.js).
    assert.deepEqual([await asked(), await asked()], [2, 1]);
    await stand(ala, TOP);
    await friends(ala, bolek);
    await speaks(bolek);
    assert.equal(await asked(), 2);
    const DB = meanwhile(base, /INSERT INTO chat_messages/, async () => assert.equal((await send(bolek, 'book', { name: 'Ala', text: 'Pierwszy' })).status, 200));
    await assert.rejects(signBook({ env: { DB }, request: posted('/api/house/book', bolek.cookie, { name: 'Ala', text: 'Drugi' }), now: NOON }), { status: 409, code: 'signed' });
    assert.equal((await first("SELECT COUNT(*) AS count FROM chat_messages WHERE channel LIKE 'book:%'")).count, 1);
  });
});
