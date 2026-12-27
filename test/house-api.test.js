// The Chata through the API (src/server/house.js; DECISIONS.md, „Chata:
// zasady, dane i serwer”), where HOUSE is on: a room paid for once however
// often it is tapped, called off and finished; the looks; the guest who stays
// the same all day and is answered once; the trophies that come with the
// module and raise the Wystrój; the visits, one „Podoba mi się” a day, the
// Ranking; and the toll of the Najazdy, the same number in every place, with
// a cellar and without. And nothing of it where HOUSE is off. The names are
// synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { questPeriod, spiritGold, trophyKey } from '../src/engine/index.js';
import { lookDecor, newHouse, roomCost, topLevel } from '../src/engine/house.js';
import { invasionPower } from '../src/engine/invasions.js';
import { characterRemoval } from '../src/server/characters.js';
import { contentIn } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { answerGuest, buildRoom, buyLook, cancelBuild, chooseLook, getHouse, hangTrophies, visitHouse } from '../src/server/house.js';
import { content, newCharacter } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const rules = content.house;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Tomorrow's noon in Poland, so that no test crosses midnight and the
// sessions, made now, still hold.
const NOON = Math.floor(Date.now() / DAY) * DAY + DAY + 11 * HOUR;
const LEVEL = content.unlocksById.house.level;
const RICH = { wood: 5_000_000, stone: 5_000_000, 'iron-ore': 500_000 };
const FLAGS = { SETTLEMENT: 'on', FORTRESS: 'on', ARENA: 'on', INVASIONS: 'on', ENGLISH: 'on', PACE: 'data' };
const dayOf = (now) => questPeriod('daily', now, content).key;
const trophies = content.trophies.map((trophy) => trophy.monster);
// The strength of a side a little stronger than one of these players alone,
// so that no Kara Najeźdźcy takes anything off.
const stronger = () => Math.round(invasionPower({ character: newCharacter('warrior', { level: 120, classLevel: 120 }), equipped: [], name: '' }, content) / 0.8);
const discoveries = (monsters) => JSON.stringify(Object.fromEntries(monsters.map((id) => [trophyKey(id), 1])));

// The players and the database of a server.
function setting(server) {
  const { call, db, signUp } = server;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  return {
    run,
    first,
    async player(name, { level = 120, resources = RICH, cookie = null } = {}) {
      const signed = cookie ?? (await signUp(name.toLowerCase())).cookie;
      const made = await call('POST', '/api/character', { cookie: signed, body: { name, classId: 'warrior', appearance: 'female' }, now: NOON });
      assert.equal(made.status, 201, JSON.stringify(made.data));
      const { id, user_id: user } = await first('SELECT id, user_id FROM characters WHERE name = ?', name);
      await run('UPDATE characters SET level = ?, class_level = ?, resources = ?, tutorial = NULL WHERE id = ?', level, level, JSON.stringify(resources), id);
      return { id, user, name, cookie: signed };
    },
    // A house made as it would stand, with its rooms at these levels.
    stand: (who, rooms, { decor = 0, likes = 0, ...more } = {}) =>
      run('INSERT OR REPLACE INTO houses (character_id, state, decor, likes) VALUES (?, ?, ?, ?)', who.id, JSON.stringify({ ...newHouse(), rooms, ...more }), decor, likes),
    resources: async (who) => JSON.parse((await first('SELECT resources FROM characters WHERE id = ?', who.id)).resources),
  };
}

describe('the Chata, where HOUSE is on', () => {
  const server = useServer({ ...FLAGS, HOUSE: 'on', TEST_CLOCK: 'on' });
  const { call, db } = server;
  const { run, first, player, stand, resources } = setting(server);
  let ala;

  const look = async (who, now = NOON) => {
    const { status, data } = await call('GET', '/api/house', { cookie: who.cookie, now });
    assert.equal(status, 200, JSON.stringify(data));
    return data.house;
  };
  const send = (who, path, body, now = NOON) => call('POST', `/api/house/${path}`, { cookie: who.cookie, body, now });
  const code = async (answer) => {
    const { status, data } = await answer;
    return [status, data.error?.code];
  };
  const visit = (who, name, now = NOON) => call('GET', `/api/house/visit/${encodeURIComponent(name)}`, { cookie: who.cookie, now });
  const cron = (now) => server.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(now) });
  const room = (house, id) => house.rooms.find((one) => one.id === id);
  const less = (from, cost) => Object.fromEntries(Object.entries(from).map(([id, amount]) => [id, amount - (cost[id] ?? 0)]));

  beforeEach(async () => {
    ala = await player('Ala');
  });

  test('from its level on, and an empty place until the first room is begun', async () => {
    const young = await player('Mloda', { level: LEVEL - 1 });
    const locked = await call('GET', '/api/house', { cookie: young.cookie, now: NOON });
    assert.deepEqual([locked.status, locked.data.error.code, locked.data.error.message.includes(String(LEVEL))], [403, 'locked', true]);
    assert.deepEqual(await code(send(young, 'build', { room: 'main' })), [403, 'locked']);
    assert.deepEqual(await code(call('GET', '/api/house', { now: NOON })), [401, 'unauthorized']);

    const house = await look(ala);
    assert.deepEqual([house.decor, house.likes, house.build, house.guests, house.nextGuestAt], [0, 0, null, [], null]);
    const { main_first: shut } = rules.texts.errors;
    assert.deepEqual(house.rooms.map((one) => [one.id, one.name, one.level, one.shut, one.effect, one.next.level, one.next.decor]), [['main', 'Izba główna', 0, null, null, 1, 20], ['cellar', 'Piwnica', 0, shut, null, 1, 20], ['hunter', 'Izba łowcy', 0, shut, null, 1, 20]]);
    assert.deepEqual([room(house, 'main').next.cost, room(house, 'main').next.minutes], [roomCost('main', 1, content), rules.minutes[0]]);
    assert.equal(await first('SELECT 1 FROM houses'), null);
    // The page is told there are houses, and from which level.
    const game = (await call('GET', '/api/content', { now: NOON })).data;
    assert.equal(game.house, true);
    assert.deepEqual(game.unlocks.find((unlock) => unlock.id === 'house'), { id: 'house', name: 'Chata', level: LEVEL });
  });

  test('a room is paid for once however fast it is tapped, beside the camp’s own builds, and nothing else is built meanwhile', async () => {
    const cost = roomCost('main', 1, content);
    const taps = await Promise.all([1, 2, 3].map(() => send(ala, 'build', { room: 'main' })));
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409, 409]);
    assert.deepEqual(await resources(ala), less(RICH, cost));
    const { house, character } = taps.find((one) => one.status === 200).data;
    assert.deepEqual(house.build, { room: 'main', level: 1, startedAt: NOON, endsAt: NOON + rules.minutes[0] * 60_000, cost });
    assert.equal(character.resources?.wood ?? RICH.wood - cost.wood, RICH.wood - cost.wood);
    assert.deepEqual(await code(send(ala, 'build', { room: 'main' })), [409, 'building']);
    assert.deepEqual(await code(send(ala, 'build', { room: 'cellar' })), [409, 'building']);
    assert.deepEqual(await code(send(ala, 'build', { room: 'attic' })), [400, 'invalid_room']);
    // The camp's queue is its own.
    await run('UPDATE characters SET gold = 100000 WHERE id = ?', ala.id);
    const camp = await call('POST', '/api/camp/build', { cookie: ala.cookie, body: { buildingId: 'campfire' }, now: NOON });
    assert.equal(camp.status, 201, JSON.stringify(camp.data));
    assert.equal((await look(ala)).build.room, 'main');
  });

  test('two requests at the same moment: one that read the house before the other changed it pays nothing', async () => {
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const base = await db();
    const race = async (handler, path, body, now = NOON) => {
      const DB = meanwhile(base, /UPDATE houses|INSERT INTO houses/, async () => {
        const other = await send(ala, path, body, now);
        assert.equal(other.status, 200, JSON.stringify(other.data));
      });
      await assert.rejects(handler({ env: { DB }, request: posted(`/api/house/${path}`, ala.cookie, body), now }), { status: 409 }, path);
      assert.equal(DB.done, true);
    };
    await race(buildRoom, 'build', { room: 'main' });
    assert.deepEqual(await resources(ala), less(RICH, roomCost('main', 1, content)));
    await race(cancelBuild, 'cancel', {});
    assert.deepEqual(await resources(ala), RICH);
    await stand(ala, { main: 1, hunter: 1 });
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(trophies.slice(0, 2)), ala.id);
    const [guest] = (await look(ala)).guests;
    await race(answerGuest, 'guest', { key: guest.key, accept: true });
    assert.equal((await resources(ala))[guest.asks.resource], RICH[guest.asks.resource] - guest.asks.amount);
    const before = await resources(ala);
    await race(buyLook, 'look/buy', { slot: 'main-stove', look: 'flowers' });
    assert.equal((await resources(ala)).stone, before.stone - 60_000);
    await race(chooseLook, 'look', { slot: 'main-stove', look: 'stone' });
    await race(hangTrophies, 'wall', { trophies: trophies.slice(0, 2) });
  });

  test('a build called off gives everything back; one finished stands, with its guest and the other two rooms open', async () => {
    assert.deepEqual(await code(send(ala, 'cancel', {})), [409, 'not_building']);
    await send(ala, 'build', { room: 'main' });
    const off = await send(ala, 'cancel', {}, NOON + 1000);
    assert.equal(off.status, 200, JSON.stringify(off.data));
    assert.deepEqual([off.data.refund, off.data.house.build], [roomCost('main', 1, content), null]);
    assert.deepEqual(await resources(ala), RICH);

    const { endsAt } = (await send(ala, 'build', { room: 'main' }, NOON + 2000)).data.house.build;
    const before = await look(ala, endsAt - 1);
    assert.deepEqual([room(before, 'main').level, before.build.room, before.decor, before.guests], [0, 'main', 0, []]);
    const built = await look(ala, endsAt);
    assert.deepEqual([room(built, 'main').level, built.build, built.decor], [1, null, rules.decor.level]);
    assert.equal(built.guests.length, 1);
    assert.deepEqual(built.rooms.map((one) => one.shut), [null, null, null]);
    assert.deepEqual(await code(send(ala, 'cancel', {}, endsAt)), [409, 'not_building']);
    // On to the next level, and to the cellar once that one is done.
    const second = await send(ala, 'build', { room: 'main' }, endsAt);
    assert.deepEqual([second.data.house.build.level, second.data.house.build.endsAt - endsAt], [2, rules.minutes[1] * 60_000]);
    const later = second.data.house.build.endsAt;
    const cellar = await send(ala, 'build', { room: 'cellar' }, later);
    assert.equal(cellar.status, 200, JSON.stringify(cellar.data));
    assert.deepEqual([room(cellar.data.house, 'main').level, cellar.data.house.build.room, cellar.data.house.decor], [2, 'cellar', 2 * rules.decor.level]);
    // The Wystrój stays when a build is called off.
    assert.equal((await send(ala, 'cancel', {}, later)).data.house.decor, 2 * rules.decor.level);
    await stand(ala, { main: topLevel(content) });
    assert.deepEqual(await code(send(ala, 'build', { room: 'main' })), [409, 'max_level']);
    assert.equal(room(await look(ala), 'main').next, null);
  });

  test('without enough nothing happens; what the character lacks comes from the Skrzynia Konta', async () => {
    const cost = roomCost('main', 1, content);
    await run('UPDATE characters SET resources = ? WHERE id = ?', JSON.stringify({ wood: cost.wood, stone: cost.stone - 100 }), ala.id);
    assert.deepEqual(await code(send(ala, 'build', { room: 'main' })), [409, 'not_enough']);
    assert.deepEqual(await resources(ala), { wood: cost.wood, stone: cost.stone - 100 });
    assert.equal(await first('SELECT 1 FROM houses'), null);
    await run("INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, 'resource', 'stone', 250, 0)", ala.user, ala.id);
    const built = await send(ala, 'build', { room: 'main' });
    assert.equal(built.status, 200, JSON.stringify(built.data));
    assert.deepEqual(built.data.fromChest, { resource: { stone: 100 } });
    assert.deepEqual(await resources(ala), { wood: 0, stone: 0 });
    assert.equal((await first('SELECT count FROM chest_goods')).count, 150);
  });

  test('a look is bought once, put on, and then changed for nothing', async () => {
    await stand(ala, { main: 1 });
    const stove = rules.slots.find((slot) => slot.id === 'main-stove');
    const [plain, , flowers, berries] = stove.looks;
    const start = await look(ala);
    // Only the slots with looks to choose from.
    assert.deepEqual(start.slots.map((slot) => [slot.id, slot.room, slot.name]), [['main-stove', 'main', 'Piec'], ['main-walls', 'main', 'Ściany'], ['main-window', 'main', 'Okno'], ['main-table', 'main', 'Stół']]);
    assert.deepEqual(start.slots[0].looks.map((one) => [one.id, one.cost, one.decor, one.owned, one.worn]), stove.looks.map((one, index) => [one.id, one.cost ?? null, lookDecor(one, content), index === 0, index === 0]));
    assert.deepEqual(start.looks, Object.fromEntries(rules.slots.map((slot) => [slot.id, slot.looks[0].id])));
    const choose = (id) => send(ala, 'look', { slot: stove.id, look: id });
    assert.deepEqual(await code(choose(flowers.id)), [409, 'not_owned']);
    const buy = (id) => send(ala, 'look/buy', { slot: stove.id, look: id });
    const taps = await Promise.all([buy(flowers.id), buy(flowers.id)]);
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
    assert.deepEqual(await resources(ala), less(RICH, flowers.cost));
    const { house } = taps.find((one) => one.status === 200).data;
    assert.deepEqual([house.looks['main-stove'], house.decor], [flowers.id, rules.decor.level + lookDecor(flowers, content)]);
    assert.deepEqual(await code(buy(flowers.id)), [409, 'owned']);
    for (const id of [plain.id, flowers.id, plain.id]) {
      const changed = await choose(id);
      assert.deepEqual([changed.status, changed.data.house.looks['main-stove'], changed.data.house.decor], [200, id, house.decor]);
    }
    assert.deepEqual(await resources(ala), less(RICH, flowers.cost));
    assert.deepEqual(await code(buy('gold')), [400, 'invalid_look']);
    await run(`UPDATE characters SET resources = '{"wood": 5}' WHERE id = ?`, ala.id);
    assert.deepEqual(await code(buy(berries.id)), [409, 'not_enough_look']);
    await stand(ala, {});
    assert.deepEqual(await code(choose(plain.id)), [409, 'no_room']);
  });

  test('the guest is the same all day whatever changes, is answered once, and another comes tomorrow', async () => {
    await stand(ala, { main: 1 });
    const { guests, nextGuestAt } = await look(ala);
    const [guest] = guests;
    assert.deepEqual([guests.length, guest.key], [1, dayOf(NOON)]);
    assert.equal(dayOf(nextGuestAt), dayOf(NOON + DAY));
    const who = rules.guests.find((one) => one.id === guest.id);
    assert.deepEqual([guest.name, guest.says, guest.asks.resource], [who.name, who.says, who.resource]);
    // Higher now, in a house grown meanwhile: still the same.
    await run('UPDATE characters SET level = 200, class_level = 200 WHERE id = ?', ala.id);
    const kept = JSON.parse((await first('SELECT state FROM houses')).state);
    await stand(ala, { main: 5, cellar: 5, hunter: 5 }, { guest: kept.guest, decor: 1200 });
    assert.deepEqual((await look(ala, NOON + 3 * HOUR)).guests, [guest]);

    const answer = (accept, key = guest.key, now = NOON) => send(ala, 'guest', { key, accept }, now);
    assert.deepEqual(await code(answer('tak')), [400, 'invalid_answer']);
    // Of the day before, from a page left open.
    assert.deepEqual(await code(answer(true, dayOf(NOON - DAY))), [409, 'no_guest']);
    // More than it has: nothing goes, and the guest waits. What lies in the
    // Skrzynia Konta is not given away.
    await run('UPDATE characters SET resources = ? WHERE id = ?', JSON.stringify({ [guest.asks.resource]: guest.asks.amount - 1 }), ala.id);
    await run("INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, 'resource', ?, 99999, 0)", ala.user, ala.id, guest.asks.resource);
    assert.deepEqual(await code(answer(true)), [409, 'not_enough_guest']);
    await run('UPDATE characters SET resources = ? WHERE id = ?', JSON.stringify(RICH), ala.id);
    const column = { herb: 'herbs', material: 'materials', potion: 'potions', dish: 'pantry' }[guest.leaves.kind];
    const held = async () => JSON.parse((await first(`SELECT ${column} AS held FROM characters WHERE id = ?`, ala.id)).held ?? '{}')[guest.leaves.key] ?? 0;
    const had = await held();
    const taps = await Promise.all([answer(true), answer(true), answer(false)]);
    assert.equal(taps.filter((one) => one.status === 200).length, 1, JSON.stringify(taps.map((one) => one.data.error)));
    const given = taps[2].status === 200 ? 0 : 1;
    assert.equal(await held(), had + given * guest.leaves.count);
    assert.equal((await resources(ala))[guest.asks.resource], RICH[guest.asks.resource] - given * guest.asks.amount);
    assert.ok(spiritGold(guest.asks.resource, guest.asks.amount, content) > 0);
    // Gone until the next Polish midnight, and then another is at the door.
    assert.deepEqual((await look(ala, nextGuestAt - 1)).guests, []);
    assert.deepEqual(await code(answer(true)), [409, 'no_guest']);
    const [next] = (await look(ala, nextGuestAt)).guests;
    assert.equal(next.key, dayOf(NOON + DAY));
    // Refused: nothing changes hands.
    const before = await first('SELECT resources, herbs, materials, potions, pantry FROM characters WHERE id = ?', ala.id);
    const refusal = await answer(false, next.key, nextGuestAt);
    assert.deepEqual([refusal.status, refusal.data.house.guests, refusal.data.left], [200, [], undefined]);
    assert.deepEqual(await first('SELECT resources, herbs, materials, potions, pantry FROM characters WHERE id = ?', ala.id), before);
  });

  test('the dot of the guest at the door comes with the character: from the main room’s end, till the answer and again at midnight', async () => {
    const news = async (now = NOON) => (await call('GET', '/api/character', { cookie: ala.cookie, now })).data.houseNews;
    assert.deepEqual(await news(), { guestAt: null });
    const begun = (await send(ala, 'build', { room: 'main' })).data;
    const { endsAt } = begun.house.build;
    assert.deepEqual([begun.houseNews, await news(), await news(endsAt)], [{ guestAt: endsAt }, { guestAt: endsAt }, { guestAt: 0 }]);
    // Whether the player has looked in or not.
    const seen = (await call('GET', '/api/house', { cookie: ala.cookie, now: endsAt })).data;
    assert.deepEqual([seen.houseNews, await news(endsAt)], [{ guestAt: 0 }, { guestAt: 0 }]);
    const { data } = await send(ala, 'guest', { key: seen.house.guests[0].key, accept: false }, endsAt);
    const midnight = { guestAt: seen.house.nextGuestAt };
    assert.deepEqual([data.houseNews, await news(endsAt), await news(midnight.guestAt)], [midnight, midnight, { guestAt: 0 }]);
  });

  test('what a guest gets and leaves, said yes to', async () => {
    await stand(ala, { main: 3 });
    const [guest] = (await look(ala)).guests;
    const { data } = await send(ala, 'guest', { key: guest.key, accept: true });
    assert.deepEqual(data.left, guest.leaves);
    assert.deepEqual(data.house.guests, []);
    const { [guest.asks.resource]: left, ...others } = await resources(ala);
    const { [guest.asks.resource]: had, ...same } = RICH;
    assert.deepEqual([left, others], [had - guest.asks.amount, same]);
  });

  test('up to five trophies held hang on the wall, and each held counts in the Wystrój, more in a higher room', async () => {
    const held = trophies.slice(3, 10);
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(held), ala.id);
    await stand(ala, { main: 1 });
    assert.equal((await look(ala)).decor, rules.decor.level + held.length);
    assert.deepEqual(await code(send(ala, 'wall', { trophies: [] })), [409, 'no_room']);
    await stand(ala, { main: 1, hunter: 2 });
    const house = await look(ala);
    assert.equal(house.decor, 3 * rules.decor.level + Math.round(held.length * rules.decor.trophy[2]));
    assert.deepEqual([house.trophies.held, house.trophies.next, house.trophies.wall], [7, { count: 10, left: 3 }, [null, null, null, null, null]]);
    assert.deepEqual([room(house, 'hunter').effect, room(house, 'hunter').next.effect], ['+1,5 Wystroju za każde trofeum', '+2 Wystroju za każde trofeum']);
    for (const wrong of [held.slice(0, 6), [held[0], held[0]], [trophies[0]], 'wolf']) assert.deepEqual(await code(send(ala, 'wall', { trophies: wrong })), [400, 'invalid_wall']);
    // Each keeps its place, and a place may stay empty.
    const order = [held[4], null, held[0], held[2]];
    const hung = await send(ala, 'wall', { trophies: order });
    assert.deepEqual(hung.data.house.trophies.wall.map((one) => one && [one.monster, one.id, one.name]), [...order, null].map((id) => id && [id, content.trophyByMonster[id].id, content.trophyByMonster[id].name]));
    // To choose from: the last won first, each with its land.
    const { data } = await call('GET', '/api/house/trophies', { cookie: ala.cookie, now: NOON });
    assert.deepEqual(data.trophies.map((one) => one.monster), [...held].reverse());
    assert.deepEqual(data.trophies.at(-1), { id: content.trophyByMonster[held[0]].id, monster: held[0], name: content.trophyByMonster[held[0]].name, rarity: content.monstersById[held[0]].rarity, land: 'windfalls' });
    assert.deepEqual(data.lands, content.regions.slice(0, 2).map(({ id, name }) => ({ id, name })));
    // It never falls, whatever the numbers say.
    await stand(ala, { main: 1 }, { decor: 777 });
    assert.equal((await look(ala)).decor, 777);
  });

  test('the creatures’ trophies come with the module: the drop, the Encyklopedia, the posters’ words, and the Wystrój counted for the Ranking', async () => {
    await stand(ala, { main: 1 }, { decor: 20 });
    await run(`UPDATE characters SET level = 200, class_level = 30, gold = 100000, points = ? WHERE id = ?`, JSON.stringify({ strength: 500, vitality: 500, endurance: 500, dexterity: 200 }), ala.id);
    const { maxHp } = (await call('GET', '/api/character', { cookie: ala.cookie, now: NOON })).data.character;
    await run('UPDATE characters SET hp = ?, hp_at = ? WHERE id = ?', maxHp, NOON, ala.id);
    const entered = await call('POST', '/api/settlement/trial-hall', { cookie: ala.cookie, now: NOON });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    assert.equal(entered.data.report.hall.won, true);
    const won = Object.keys(JSON.parse((await first('SELECT discovered FROM characters WHERE id = ?', ala.id)).discovered)).filter((key) => key.startsWith('trophy:'));
    assert.ok(won.length > 0);
    assert.ok(entered.data.report.system.some((line) => line.includes('w Encyklopedii:')));
    // Before its owner looks, the next minute has it counted.
    assert.equal((await first('SELECT decor FROM houses')).decor, 20);
    await cron(NOON + 60_000);
    assert.deepEqual(await first('SELECT decor, recount_at FROM houses'), { decor: 20 + won.length, recount_at: null });

    const { encyclopedia } = (await call('GET', '/api/encyclopedia', { cookie: ala.cookie, now: NOON })).data;
    assert.equal(encyclopedia.tabs[1].id, 'trophies');
    assert.equal(encyclopedia.trophies.found, won.length);
    assert.deepEqual(encyclopedia.trophies.chests.map((chest) => chest.need), content.settlement.brotherhoodsModule.trophies.milestones);
    assert.equal((await call('GET', '/api/content', { now: NOON })).data.trophies.length, trophies.length);
    // The posters speak of the trophy, and of no reputation, which only the
    // Bractwa module has.
    const { texts } = (await call('GET', '/api/settlement', { cookie: ala.cookie, now: NOON })).data.settlement.wanted;
    assert.equal(texts.footer, rules.posters.footer);
    assert.match(texts.trophyReward, /trofeum/);
    assert.ok(!/reputacj/i.test(texts.footer));
  });

  test('anybody signed in may look into a house that stands, and into no other', async () => {
    const bolek = await player('Bolek');
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(trophies.slice(0, 3)), ala.id);
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_house']);
    // Not before its first room is ready.
    await send(ala, 'build', { room: 'main' });
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_house']);
    await stand(ala, { main: 3, hunter: 1 }, { decor: 131, likes: 128, looks: { 'main-stove': 'tiled' }, owned: { 'main-stove': ['tiled'] }, wall: [trophies[1], null, trophies[0]] });
    await stand(bolek, { main: 1 }, { decor: 200 });
    const { status, data } = await visit(bolek, 'ala');
    assert.equal(status, 200, JSON.stringify(data));
    assert.deepEqual(data.visit, {
      name: 'Ala',
      own: false,
      decor: 131,
      place: 2,
      likes: 128,
      liked: false,
      rooms: [{ id: 'main', name: 'Izba główna', level: 3 }, { id: 'cellar', name: 'Piwnica', level: 0 }, { id: 'hunter', name: 'Izba łowcy', level: 1 }],
      looks: { 'main-stove': 'tiled', 'main-walls': 'logs', 'main-window': 'plain', 'main-table': 'plain' },
      wall: [trophies[1], null, trophies[0], null, null].map((id) => id && ({ id: content.trophyByMonster[id].id, monster: id, name: content.trophyByMonster[id].name, rarity: content.monstersById[id].rarity })),
    });
    // Nothing of its guest, its builds or its trophies at home.
    assert.ok(!/guest|build|held/.test(JSON.stringify(data)));
    assert.equal((await visit(ala, 'Ala')).data.visit.own, true);
    // The card leads there.
    const card = async (name) => (await call('GET', `/api/profile/${name}`, { cookie: bolek.cookie, now: NOON })).data.profile;
    assert.deepEqual((await card('Ala')).house, { decor: 131, likes: 128 });
    const cela = await player('Cela');
    assert.equal((await card('Cela')).house, null);
    assert.deepEqual(await code(visit(bolek, 'Cela')), [404, 'no_house']);
    assert.deepEqual(await code(visit(bolek, 'Nikt')), [404, 'no_character']);
    assert.deepEqual(await code(call('GET', '/api/house/visit/Ala', { now: NOON })), [401, 'unauthorized']);
    // One set aside shows as in the Ranking; one kept from the others not,
    // and one removed takes its house and its „Podoba mi się” along.
    await run("UPDATE characters SET role = 'aside' WHERE id = ?", ala.id);
    assert.equal((await visit(bolek, 'Ala')).status, 200);
    await run("UPDATE characters SET role = 'parked' WHERE id = ?", ala.id);
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_character']);
    assert.deepEqual(await code(send(bolek, 'like', { name: 'Ala' })), [404, 'no_character']);
    await run("UPDATE characters SET role = 'aside' WHERE id = ?", ala.id);
    assert.equal((await send(cela, 'like', { name: 'Ala' })).status, 200);
    await (await db()).batch(characterRemoval(await db(), ala.id, NOON));
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_character']);
    assert.deepEqual([await first('SELECT 1 FROM houses WHERE character_id = ?', ala.id), await first('SELECT 1 FROM house_likes')], [null, null]);
  });

  test('„Podoba mi się” once a day for each player and house, never in one’s own, and it gives nothing but the number', async () => {
    const bolek = await player('Bolek');
    await stand(ala, { main: 1 }, { decor: 20 });
    await stand(bolek, { main: 1 }, { decor: 20 });
    const like = (who, name, now = NOON) => send(who, 'like', { name }, now);
    const before = await first('SELECT * FROM characters WHERE id = ?', ala.id);
    const taps = await Promise.all([like(bolek, 'Ala'), like(bolek, 'Ala')]);
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
    assert.deepEqual(taps.find((one) => one.status === 200).data, { likes: 1, liked: true });
    assert.deepEqual(await code(like(bolek, 'Ala', NOON + 10 * HOUR)), [409, 'liked']);
    assert.deepEqual([(await visit(bolek, 'Ala')).data.visit.liked, (await visit(ala, 'Ala')).data.visit.liked], [true, false]);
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
    assert.equal((await look(ala)).likes, 3);
    assert.deepEqual(await first('SELECT * FROM characters WHERE id = ?', ala.id), before);
    // What its owner changes leaves them as they are.
    assert.equal((await send(ala, 'look/buy', { slot: 'main-stove', look: 'flowers' })).data.house.likes, 3);
    assert.equal((await visit(bolek, 'Ala')).data.visit.likes, 3);
  });

  test('the Ranking lists the houses by their Wystrój, a page at a time, counted by the minute without their owners', async () => {
    const others = [];
    for (const [name, decor, level] of [['Bolek', 300, 60], ['Cela', 120, 80], ['Darek', 120, 90]]) {
      const who = await player(name, { level });
      await stand(who, { main: 1 }, { decor });
      others.push(who);
    }
    await stand(ala, {}, { build: { room: 'main', level: 1, startedAt: NOON - HOUR, endsAt: NOON, cost: {} } });
    await player('Ewa');
    const list = async (query = '', who = ala) => (await call('GET', `/api/ranking?by=house${query}`, { cookie: who.cookie, now: NOON })).data;
    const shown = await list();
    // Of the same Wystrój the higher level first.
    assert.deepEqual(shown.rows.map((row) => [row.place, row.name, row.decor, row.own]), [[1, 'Bolek', 300, false], [2, 'Darek', 120, false], [3, 'Cela', 120, false]]);
    assert.deepEqual([shown.by, shown.total, shown.place, shown.limit], ['house', 3, null, content.community.ranking.page]);
    const page = await list('&offset=2&limit=2', others[1]);
    assert.deepEqual([page.rows.map((row) => row.name), page.place, page.total], [['Cela'], 3, 3]);
    assert.deepEqual((await list('&class=mage')).rows, []);
    // Ala's room is done: the minute counts it, though she has not looked.
    await run('UPDATE houses SET recount_at = ? WHERE character_id = ?', NOON, ala.id);
    await cron(NOON + 30_000);
    const after = await list();
    assert.deepEqual(after.rows.map((row) => row.name), ['Bolek', 'Darek', 'Cela', 'Ala']);
    assert.deepEqual([after.place, after.rows[3].decor, after.rows[3].own], [4, rules.decor.level, true]);
    // The place a visitor reads is that of the list.
    for (const row of after.rows) assert.equal((await visit(ala, row.name)).data.visit.place, row.place, row.name);
    // With the next room begun, the minute after its end is kept for it.
    await run('UPDATE characters SET level = 121 WHERE id = ?', ala.id);
    const { endsAt } = (await send(ala, 'build', { room: 'cellar' })).data.house.build;
    assert.equal((await first('SELECT recount_at FROM houses WHERE character_id = ?', ala.id)).recount_at, endsAt);
    await cron(endsAt - 60_000);
    assert.equal((await first('SELECT decor FROM houses WHERE character_id = ?', ala.id)).decor, rules.decor.level);
    await cron(endsAt);
    assert.equal((await first('SELECT decor FROM houses WHERE character_id = ?', ala.id)).decor, 2 * rules.decor.level);
  });

  test('a look at the house asks the database once, and once more only to keep a new day', async () => {
    await stand(ala, { main: 1 }, { decor: 20 });
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const base = await db();
    // What time brought the character is settled by the game's own look.
    await call('GET', '/api/character', { cookie: ala.cookie, now: NOON });
    const asked = async (handler, path, params = {}) => {
      const { DB, count } = rounds(base);
      const answer = await handler({ env: { DB }, request: new Request(`https://insightrpg.com${path}`, { headers: { Cookie: ala.cookie } }), now: NOON, params });
      return { count: count(), data: await answer.json() };
    };
    assert.equal((await asked(getHouse, '/api/house')).count, 2);
    const again = await asked(getHouse, '/api/house');
    assert.equal(again.count, 1);
    assert.deepEqual(again.data.house, await look(ala));
    assert.equal((await asked(visitHouse, '/api/house/visit/Ala', { name: 'Ala' })).count, 1);
  });

  test('in English for a page in English: the rooms, the guest and the refusals', async () => {
    await stand(ala, { main: 1 });
    const inEnglish = async (method, path, body) => {
      const response = await server.server.fetch(path, { method, headers: { 'X-Lang': 'en', Cookie: ala.cookie, 'X-Test-Now': String(NOON), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
      return response.json();
    };
    const { house } = await inEnglish('GET', '/api/house');
    const { house: polish } = { house: await look(ala) };
    assert.deepEqual(house.rooms.map((one) => one.name), ['Main Room', 'Cellar', "Hunter's Room"]);
    const [[guest], [same]] = [house.guests, polish.guests];
    assert.deepEqual([guest.id, guest.asks, guest.leaves.key], [same.id, same.asks, same.leaves.key]);
    assert.notEqual(guest.says, same.says);
    assert.equal((await inEnglish('POST', '/api/house/cancel', {})).error.message, 'Nothing is being built in your House right now.');
  });

  // A cellar is shown and counted everywhere the toll is: on the Najeźdźca's
  // list and in its fights to come, as the invasion is settled, on the
  // explorer's report and in the results of both.
  test('the toll of the Najazdy is one number everywhere, less by the explorer’s cellar', async () => {
    const { toll, texts } = content.invasions;
    const back = NOON + HOUR + 2000;
    const rift = async (who, now = NOON) => (await call('GET', '/api/invasions', { cookie: who.cookie, now })).data.invasions;
    const explorers = [];
    for (const [name, cellar, percent] of [['Bolek', 0, 10], ['Cela', 3, 9.4], ['Darek', 5, 9]]) {
      const who = await player(name);
      if (cellar > 0) await stand(who, { main: 1, cellar });
      explorers.push({ ...who, cellar, percent });
    }
    const area = content.areas.filter((one) => one.maxLevel <= 60).at(-1);
    await run('UPDATE characters SET hp = 9999999, hp_at = 0');
    for (const who of [ala, ...explorers]) assert.equal((await call('POST', '/api/invasions/gate', { cookie: who.cookie, body: { open: true }, now: NOON })).status, 200);
    for (const who of explorers) {
      const went = await call('POST', '/api/hunts', { cookie: who.cookie, body: { areaId: area.id, minutes: 60 }, now: NOON });
      assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 300));
      const { hunt } = await first('SELECT hunt FROM hunt_runs WHERE character_id = ?', who.id);
      await run('UPDATE hunt_runs SET hunt = ? WHERE character_id = ?', JSON.stringify({ ...JSON.parse(hunt), result: 'success', gold: 10_000, materials: { 'material:common': 50 } }), who.id);
    }
    await run('UPDATE rift_trips SET power = ?', stronger());
    const { targets } = await rift(ala);
    assert.deepEqual(explorers.map((who) => targets.find((one) => one.id === who.id)).map((one) => [one.name, one.penalty, one.toll]), explorers.map((who) => [who.name, 0, who.percent]));
    for (const who of explorers) assert.equal((await call('POST', '/api/invasions/attack', { cookie: ala.cookie, body: { id: who.id }, now: NOON })).status, 200, who.name);
    // Cela builds on meanwhile: the Najeźdźca takes what it was shown.
    await stand(explorers[1], { main: 1, cellar: 5 });
    const coming = await rift(ala, NOON + 1000);
    assert.deepEqual(explorers.map((who) => coming.underway.find((one) => one.other.name === who.name).toll), explorers.map((who) => who.percent));
    // The rules speak of the own cellar of whoever reads them.
    assert.equal(coming.numbers.toll, 10);
    // The Najeźdźca made far too strong, so that it wins.
    await run(`UPDATE invasions SET invader = json_set(invader, '$.fighter.character.points', json('{"strength": 90000, "vitality": 90000, "endurance": 90000, "dexterity": 90000}'))`);
    for (const { cellar, percent, name, cookie } of explorers) {
      const { report } = (await call('POST', '/api/hunts/claim', { cookie, body: {}, now: NOON + HOUR + 1000 })).data;
      assert.equal(report.invasion.won, false, name);
      const share = toll * (1 - 0.02 * cellar);
      assert.deepEqual([report.invasion.gold, report.invasion.materials.map((one) => one.count)], [Math.round(10_000 * share), [Math.round(50 * share)]], name);
      assert.equal(report.summary.gold, 10_000 - report.invasion.gold);
      assert.equal(report.invasion.texts.text, texts.lostDefenceText.replace('{name}', 'Ala').replace('{toll}', String(percent).replace('.', ',')));
      const own = await rift({ cookie }, back);
      assert.deepEqual([own.history[0].toll, own.numbers.toll], [percent, cellar === 0 ? 10 : 9], name);
    }
    const { history } = await rift(ala, back);
    assert.deepEqual(explorers.map((who) => history.find((one) => one.other.name === who.name)).map((one) => [one.toll, one.gold]), explorers.map((who) => [who.percent, Math.round(100 * who.percent)]));
  });
});

describe('the Chata, where HOUSE is off', () => {
  const server = useServer({ ...FLAGS, TEST_CLOCK: 'on' });
  const { call } = server;
  const { run, first, player, stand } = setting(server);

  test('there is nothing of it, not even of houses built while it was on', async () => {
    const ala = await player('Ala');
    const bolek = await player('Bolek');
    await stand(bolek, { main: 5, cellar: 5, hunter: 5 }, { decor: 900, likes: 3 });
    await run('UPDATE characters SET discovered = ? WHERE id = ?', discoveries(trophies.slice(0, 3)), bolek.id);
    await run('UPDATE houses SET recount_at = 1');
    const raw = async (method, path, body) => {
      const response = await server.server.fetch(path, { method, headers: { Cookie: ala.cookie, 'X-Test-Now': String(NOON), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
      return [response.status, response.headers.get('Allow'), await response.text()];
    };
    // Its addresses answer as any the game does not have, whoever asks.
    const nowhere = await raw('GET', '/api/no-such-place');
    assert.equal(nowhere[0], 404);
    for (const [method, path, body] of [
      ['GET', '/api/house'],
      ['DELETE', '/api/house'],
      ['GET', '/api/house/build'],
      ['POST', '/api/house/build', { room: 'main' }],
      ['POST', '/api/house/cancel', {}],
      ['POST', '/api/house/look', { slot: 'main-stove', look: 'stone' }],
      ['POST', '/api/house/look/buy', { slot: 'main-stove', look: 'flowers' }],
      ['POST', '/api/house/wall', { trophies: [] }],
      ['GET', '/api/house/trophies'],
      ['POST', '/api/house/guest', { key: dayOf(NOON), accept: true }],
      ['GET', '/api/house/visit/Bolek'],
      ['POST', '/api/house/like', { name: 'Bolek' }],
    ]) assert.deepEqual(await raw(method, path, body), nowhere, `${method} ${path}`);

    const [, , game] = await raw('GET', '/api/content');
    assert.ok(!/"house"|Izba łowcy|Podoba mi się/.test(game));
    const parsed = JSON.parse(game);
    assert.deepEqual([parsed.trophies, parsed.unlocks.some((unlock) => unlock.id === 'house')], [[], false]);
    const answers = {};
    for (const path of ['/api/character', '/api/profile/Bolek', '/api/settlement', '/api/encyclopedia', '/api/invasions', '/api/ranking?by=level']) {
      const [status, , text] = await raw('GET', path);
      assert.equal(status, 200, path);
      assert.ok(!/"house"|"decor"|Chat[aęyi]\b(?! (zielarki|Pustelnika))/.test(text), path);
      answers[path] = JSON.parse(text);
    }
    // Asked for the houses, the Ranking gives what it does for an order it
    // does not know.
    assert.deepEqual(JSON.parse((await raw('GET', '/api/ranking?by=house'))[2]), answers['/api/ranking?by=level']);
    assert.deepEqual(answers['/api/character'].character.trophies, []);
    assert.ok(!answers['/api/encyclopedia'].encyclopedia.tabs.some((tab) => tab.id === 'trophies'));
    assert.equal(answers['/api/settlement'].settlement.wanted.texts.footer, content.settlement.wanted.texts.footer);
    assert.equal(answers['/api/invasions'].invasions.numbers.toll, 10);
    // Nor does the minute count anything.
    await server.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(NOON) });
    assert.deepEqual(await first('SELECT decor, recount_at FROM houses'), { decor: 900, recount_at: 1 });
  });

  test('a cellar built while it was on keeps nothing', async () => {
    const ala = await player('Ala');
    const bolek = await player('Bolek');
    await stand(bolek, { main: 1, cellar: 5 });
    for (const who of [ala, bolek]) await call('POST', '/api/invasions/gate', { cookie: who.cookie, body: { open: true }, now: NOON });
    await run('UPDATE characters SET hp = 9999999, hp_at = 0');
    const area = content.areas.filter((one) => one.maxLevel <= 60).at(-1);
    assert.equal((await call('POST', '/api/hunts', { cookie: bolek.cookie, body: { areaId: area.id, minutes: 60 }, now: NOON })).status, 201);
    await run('UPDATE rift_trips SET power = ?', stronger());
    const [target] = (await call('GET', '/api/invasions', { cookie: ala.cookie, now: NOON })).data.invasions.targets;
    assert.deepEqual([target.penalty, target.toll], [0, 10]);
    await call('POST', '/api/invasions/attack', { cookie: ala.cookie, body: { id: bolek.id }, now: NOON });
    assert.equal((await first('SELECT cellar FROM invasions')).cellar, 0);
  });
});

// The test version has both switches on: there the posters keep the module's
// own words, with the reputation it gives for them.
test('the creatures’ trophies are there with the Chata, with the Bractwa module or with both, and the posters say what each gives', () => {
  const footer = (vars, lang = 'pl') => {
    readFeatures({ ...FLAGS, ...vars });
    const game = contentIn(lang);
    assert.equal(game.trophies.length > 0 && Boolean(game.encyclopedia.milestones.trophies), Boolean(vars.HOUSE || vars.BROTHERHOODS));
    return game.settlement.wanted.texts.footer;
  };
  const { wanted, brotherhoodsModule } = content.settlement;
  assert.equal(footer({}), wanted.texts.footer);
  assert.equal(footer({ HOUSE: 'on' }), rules.posters.footer);
  assert.equal(footer({ BROTHERHOODS: 'on' }), brotherhoodsModule.trophies.wantedTexts.footer);
  assert.equal(footer({ HOUSE: 'on', BROTHERHOODS: 'on' }), brotherhoodsModule.trophies.wantedTexts.footer);
  assert.match(footer({ HOUSE: 'on' }, 'en'), /leaves its trophy/);
});
