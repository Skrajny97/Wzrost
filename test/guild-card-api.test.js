// The card of a guild's member through the API (src/server/guild-card.js, guild-deeds.js;
// GUILD_PEOPLE; DECISIONS.md, „Gildia: członkowie, karta członka i własne rangi”, 4009): each
// number of this week from its own source and out of how many, across the midnight between
// two weeks and from the start; the chest's moves both ways; whoever left and came back,
// changed the guild or was removed; the last things it did; who may ask; what the migration
// 0378 knows of the weeks before it; and all of it written down also while the switch is off.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { questPeriod, teamRoad } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { gate, conquest, trials: trialRules, people, fame, map: mapRules } = content.guilds;
const ON = { TEST_CLOCK: 'on', ENGLISH: 'on', GUILD_BOARD: 'on', GUILD_PEOPLE: 'on', GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', GUILD_TEAMS: 'on', CONQUEST: 'on' };
const [HOUR, DAY] = [3600000, 24 * 3600000];
// A week ahead, on a Thursday at 18:00 in Poland, so the same any day.
const week = questPeriod('weekly', Date.now() + 7 * DAY, content);
const last = questPeriod('weekly', week.startsAt - 1, content);
const older = questPeriod('weekly', last.startsAt - 1, content);
const at = (day, hour, of = week) => of.startsAt + day * DAY + hour * HOUR;
const NOW = at(3, 18);
const keyOf = (time) => questPeriod('daily', time, content).key;
// The characters were made and joined long before the weeks of the tests.
const MADE = 1000;
const LONG_AGO = at(0, 12, older) - 40 * DAY;
// The road of the teams beyond the Brama.
const ROAD = teamRoad({ seed: 's', landId: content.regions[0].id, days: 7 }, content);
const said = (text) => text.replaceAll('\u00a0', ' ');

// A server with what the tests ask it and the rows its sources keep.
function guilds(flags = {}) {
  const { call, db, signUp } = useServer({ ...ON, ...flags });
  const [cookies, ids, clock] = [{}, {}, { now: NOW }];
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results.map((row) => ({ ...row }));
  const first = async (sql, ...binds) => (await all(sql, ...binds))[0] ?? null;
  const as = (login, method, path, body, headers) => call(method, path, { cookie: cookies[login], body, now: clock.now, headers });
  const ok = async (login, method, path, body) => {
    const answer = await as(login, method, path, body);
    assert.ok(answer.status < 300, `${path}: ${answer.status} ${JSON.stringify(answer.data).slice(0, 300)}`);
    return answer.data;
  };
  const player = async (login, name, appearance = 'female') => {
    ({ cookie: cookies[login] } = await signUp(login));
    await ok(login, 'POST', '/api/character', { name, classId: 'warrior', appearance });
    await run('UPDATE characters SET level = 60, class_level = 25, gold = 5000, tutorial = NULL, created_at = ? WHERE name = ?', MADE, name);
    ids[login] = (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  };
  const join = async (leader, login, guildId) => {
    const { name } = await first('SELECT name FROM characters WHERE id = ?', ids[login]);
    await ok(leader, 'POST', '/api/guild/invite', { name });
    await ok(login, 'POST', '/api/guild/accept', { guildId });
  };
  const found = async (leader, name, tag, ...members) => {
    await ok(leader, 'POST', '/api/guild/found', { name, tag });
    const { id } = await first('SELECT id FROM guilds WHERE tag = ?', tag);
    for (const login of members) await join(leader, login, id);
    await run('UPDATE guild_members SET joined_at = ?, probation_until = NULL WHERE guild_id = ?', LONG_AGO, id);
    return id;
  };
  const card = (login, of) => ok(login, 'GET', `/api/guild/member?id=${ids[of]}`);
  // A boss of the Leże, from `den` on; an attack on it.
  const boss = async (guildId, of, stage, den = at(0, 1, of)) => {
    await run("INSERT OR IGNORE INTO guild_expeditions (guild_id, week, land_id, level, guardians, active, created_at, den_at) VALUES (?, ?, 'boar-thicket', 30, '[]', 2, 0, ?)", guildId, of.key, den);
    const { id } = await first('SELECT id FROM guild_expeditions WHERE guild_id = ? AND week = ?', guildId, of.key);
    return (await run("INSERT INTO guild_expedition_guardians (expedition_id, stage, monster_id, area_id, level, members, need, max_hp, hp, created_at) VALUES (?, ?, 'tusker', 'boar-thicket', 30, 2, 300, 1000, 0, 0)", id, stage)).meta.last_row_id;
  };
  const hit = (bossId, who, damage, time) => run('INSERT INTO guild_expedition_hits (guardian_id, character_id, day, damage, created_at) VALUES (?, ?, ?, ?, ?)', bossId, who, keyOf(time), damage, time);
  const trial = (guildId, who, index, time, { of = week, state = 'done', kind = 'killAny', count = 60 } = {}) =>
    run('INSERT INTO guild_trials (guild_id, week, character_id, trial, kind, count, progress, state, taken_at, done_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)', guildId, of.key, who, index, kind, count, state, time, state === 'done' ? time : null);
  const land = (id, kind, copy) => run('INSERT INTO conquest_territories (id, kind, copy, tenure, since) VALUES (?, ?, ?, 1, 1)', id, kind, copy);
  const strike = (guildId, who, time, territory = 901) => run("INSERT INTO conquest_attacks (character_id, guild_id, territory_id, tenure, kind, damage, day, at) VALUES (?, ?, ?, 1, 'hit', 100, ?, ?)", who, guildId, territory, keyOf(time), time);
  // A trip through the Brama; `place` one of the road made for the week, `door` 1 at the Serce.
  const trip = async (guildId, who, time, { of = week, place = 1000, state = 'home', door = 0 } = {}) => {
    await run("INSERT OR IGNORE INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at, road, road_at) VALUES (?, ?, 0, ?, '[]', '{}', 1, ?, 1)", guildId, of.key, ROAD.landId, JSON.stringify(ROAD));
    const { id } = await first('SELECT id FROM guild_maps WHERE guild_id = ? AND week = ?', guildId, of.key);
    const five = (await run('INSERT INTO guild_fives (map_id, guild_id, team_id, place, band, day, state, created_at, leaves_by, left_at) VALUES (?, ?, ?, ?, 0, ?, ?, 1, 1, ?)', id, guildId, place, place, keyOf(time), state, state === 'waiting' ? null : time)).meta.last_row_id;
    await run("INSERT INTO guild_five_members (five_id, character_id, user_id, day, door, vote, sat_at) VALUES (?, ?, 1, ?, ?, 'guild', ?)", five, who, keyOf(time), door, time);
  };
  // An Oblężenie from Tuesday, `turn` of its turns resolved, the first `open` of them before
  // the Sala Narad; orders in some of them.
  const siege = async (guildId, { of = week, day = 1, turn = 16, open = turn, ring = open < turn ? 3 : 2 } = {}) => {
    const { id } = (await first('INSERT INTO guild_sieges (week, phase, attacker_id, attacker_name, attacker_tag, defender_id, defender_name, defender_tag, seed, starts_at, turns, turn, ring, sections, created_at) VALUES (?, ?, ?, ?, ?, -1, ?, ?, ?, ?, 18, ?, ?, ?, 1) RETURNING id', of.key, day, guildId, 'A', 'A', 'B', 'B', 's', at(day, 0, of), turn, ring, '{}'));
    for (let index = 1; index <= turn; index += 1) await run("INSERT INTO guild_siege_turns (siege_id, turn, ring, results, resolved_at) VALUES (?, ?, ?, '{}', 1)", id, index, index <= open ? 1 : 3);
    return id;
  };
  const order = (siegeId, guildId, who, turn, time) => run("INSERT INTO guild_siege_orders (siege_id, turn, character_id, guild_id, side, section, way, at) VALUES (?, ?, ?, ?, 'attack', 'gate', 'storm', ?)", siegeId, turn, who, guildId, time);
  const help = (guildId, who, owner, time, target = `t${time}`, of = week) => run('INSERT INTO guild_helps (guild_id, week, helper_id, owner_id, target, cut, created_at) VALUES (?, ?, ?, ?, ?, 60000, ?)', guildId, of.key, who, owner, target, time);
  const donate = (guildId, who, of, building, gold, resource) => run('INSERT INTO guild_seat_donations (guild_id, character_id, week, building_id, gold, resource) VALUES (?, ?, ?, ?, ?, ?)', guildId, who, of.key, building, gold, resource);
  const since = (days) => run("UPDATE server_settings SET value = json_patch(value, ?) WHERE key = 'guild_card_since'", JSON.stringify(days));
  return { call, as, ok, run, all, first, clock, ids, player, join, found, card, boss, hit, trial, land, strike, trip, siege, order, help, donate, since };
}
// Each square's number, out of how many and what it says.
const counts = ({ squares }) => Object.fromEntries(Object.entries(squares).map(([id, { count, most }]) => [id, most === undefined ? count : [count, most]]));

describe('the card of a member', () => {
  const s = guilds();
  const { ids, clock, run, all, first, ok, as, card } = s;
  let forest;
  let stone;

  beforeEach(async () => {
    clock.now = NOW;
    for (const [login, name] of [['ala', 'Ala'], ['ola', 'Ola'], ['ewa', 'Ewa'], ['iza', 'Iza']]) await s.player(login, name);
    forest = await s.found('ala', 'Leśni Bracia', 'LB', 'ola');
    stone = await s.found('ewa', 'Kamienny Krąg', 'KK', 'iza');
    await s.land(901, 'mine', 1);
  });

  // What Ola did this week, with what is not hers, not this week's or not counted.
  async function deeds() {
    const boss = await s.boss(forest, week, 11);
    for (let index = 0; index < 5; index += 1) await s.hit(boss, ids.ola, 1200000, at(index % 3, 10 + index));
    await s.hit(boss, ids.ola, 5, at(0, 0));
    await s.hit(await s.boss(forest, week, 3), ids.ola, 5, at(1, 10));
    await s.hit(boss, ids.ala, 5, at(1, 10));
    for (let index = 0; index < 9; index += 1) await s.trial(forest, ids.ola, index, at(index % 3, 12));
    await s.trial(forest, ids.ola, 9, at(1, 12), { state: 'active' });
    for (const hour of [9, 10, 11, 12]) await s.strike(forest, ids.ola, at(1, hour));
    await s.strike(stone, ids.ola, at(1, 13));
    await s.trip(forest, ids.ola, at(0, 15));
    await s.trip(forest, ids.ola, at(1, 15), { place: 1001 });
    await s.trip(forest, ids.ola, at(1, 19), { place: 1002, door: 1 });
    await s.trip(forest, ids.ola, at(3, 15), { place: 1003, state: 'waiting' });
    const siege = await s.siege(forest);
    for (const turn of [1, 2, 9]) await s.order(siege, forest, ids.ola, turn, at(1, 4 * turn - 1));
    for (const hour of [9, 10, 11]) await s.help(forest, ids.ola, ids.ala, at(2, hour));
    await s.donate(forest, ids.ola, week, 'guild-banner', 2500, 40);
    await run('INSERT INTO guild_member_weeks (guild_id, character_id, week, chest_put, chest_took) VALUES (?, ?, ?, 12, 7)', forest, ids.ola, week.key);
  }

  test('this week: each number from its source, out of how many there could be, and who it is', async () => {
    await deeds();
    await s.strike(forest, ids.ola, at(6, 12, last));
    await s.donate(forest, ids.ola, last, 'guild-banner', 1000, 0);
    const { member, count, week: now } = await card('ala', 'ola');
    assert.deepEqual(
      { name: member.name, classId: member.classId, className: member.className, level: member.level, joinedAt: member.joinedAt, own: member.own, look: [member.appearance, member.skin, member.evolution] },
      { name: 'Ola', classId: 'warrior', className: content.classesById.warrior.name, level: 60, joinedAt: LONG_AGO, own: false, look: ['female', content.defaultSkin, null] },
    );
    assert.equal(count, 2);
    // Four days gone, today with them; four Próby on Monday and two more each day.
    const { squares } = now;
    assert.deepEqual(
      Object.fromEntries(Object.entries(squares).map(([id, square]) => [id, square.said ? { ...square, said: said(square.said) } : square])),
      {
        den: { count: 5, most: 4 * gate.attacksPerDay, said: '5 z 12 ataków, 6 mln obrażeń' },
        trials: { count: 9, most: 10, said: '9 z 10 prób' },
        conquest: { count: 4, most: 4 * conquest.attacksPerDay, said: '4 z 12 ataków' },
        // A trip and the strike at the Serce on one day are one, and a team still waiting has
        // not gone.
        gate: { count: 2, most: 4, said: '2 z 4 wypraw' },
        // Sixteen turns resolved and the one going on.
        siege: { count: 3, most: 17, said: '3 z 17 rozkazów' },
        gifts: { goods: [{ id: 'gold', name: 'Złoto', count: 2500 }, { id: 'wood', name: content.resourcesById.wood.name, count: 40 }] },
        help: { count: 3, said: '3 pomoce przy budowach i pracy' },
        chest: { put: 12, took: 7, said: 'Włożone: 12, wzięte: 7' },
      },
    );
    // The card's squares in the data's order, without the Opiekun of another switch.
    assert.deepEqual(Object.keys(squares), people.card.tiles.map(({ id }) => id).filter((id) => id !== 'keeper'));
    // The Sława and the place are the Ranking's.
    const { activity } = await ok('ola', 'GET', '/api/guild/ranking');
    const ranked = (period, name) => (({ fame: points, place }) => [points, place])(activity[period].find((one) => one.name === name));
    assert.deepEqual([now.fame, now.place], ranked('week', 'Ola'));
    assert.ok(now.fame >= 9 * fame.trials.perTrial + 3 * fame.help.perHelp);
    // One who has done nothing yet: the same squares, none of it.
    const idle = await card('ola', 'ala');
    assert.deepEqual(counts(idle.week), { den: [1, 12], trials: [0, 10], conquest: [0, 12], gate: [0, 4], siege: [0, 17], gifts: undefined, help: 0, chest: undefined });
    assert.deepEqual([idle.week.squares.gifts.goods, idle.week.squares.chest.said], [[], 'Włożone: 0, wzięte: 0']);
    assert.deepEqual([idle.member.own, (await card('ala', 'ala')).member.own], [false, true]);
    // More Próby done than count: as many as count.
    for (let index = 10; index < 20; index += 1) await s.trial(forest, ids.ola, index, at(2, 12));
    assert.equal((await card('ala', 'ola')).week.squares.trials.count, trialRules.cap);
  });

  test('one who came in the middle of the week could do less, and one who came back may have done more', async () => {
    // From Wednesday at 10:00; the walls of the Oblężenie fell in its twelfth turn, which
    // ended on Thursday at midnight.
    await run('UPDATE guild_members SET joined_at = ? WHERE character_id = ?', at(2, 10), ids.ola);
    await s.siege(forest, { open: 12 });
    const { week: now, all: always } = await card('ala', 'ola');
    assert.deepEqual(counts(now), { den: [0, 6], trials: [0, 10], conquest: [0, 6], gate: [0, 2], siege: [0, 4], gifts: undefined, help: 0, chest: undefined });
    // „Od początku” has nothing to compare with.
    assert.deepEqual([always.squares.den.most, always.squares.den.said], [undefined, '0 ataków']);
    for (const hour of [9, 10, 11]) for (const day of [0, 1, 2]) await s.strike(forest, ids.ola, at(day, hour));
    assert.deepEqual([(await card('ala', 'ola')).week.squares.conquest].map(({ count, most, said: text }) => [count, most, text]), [[9, 9, '9 z 9 ataków']]);
    // On Monday the first four Próby and one day; on Sunday all that count.
    clock.now = at(7, 9);
    await run('UPDATE guild_members SET joined_at = ? WHERE character_id = ?', LONG_AGO, ids.ola);
    assert.deepEqual(counts((await card('ala', 'ola')).week), { den: [0, 3], trials: [0, 4], conquest: [0, 3], gate: [0, 1], siege: 0, gifts: undefined, help: 0, chest: undefined });
    clock.now = at(6, 20);
    assert.deepEqual(counts((await card('ala', 'ola')).week).trials, [0, trialRules.cap]);
  });

  test('across the midnight between two weeks: the week gone is written once, for every guild, and counts from the start', async () => {
    await deeds();
    await s.trial(stone, ids.iza, 0, at(1, 12));
    // The weeks before, as they were written.
    await run('INSERT INTO guild_member_weeks (guild_id, character_id, week, den, damage, trials, conquest, gate, siege, help, chest_put, chest_took) VALUES (?, ?, ?, 20, 9000000, 14, 21, 6, 30, 25, 3, 1)', forest, ids.ola, last.key);
    await run('INSERT INTO guild_member_fame (guild_id, character_id, week, trials, help) VALUES (?, ?, ?, 140, 20)', forest, ids.ola, last.key);
    const sums = { den: 25, trials: 23, conquest: 25, gate: 8, siege: 33, gifts: undefined, help: 28, chest: undefined };
    clock.now = week.endsAt - 30000;
    const eve = await card('ala', 'ola');
    assert.deepEqual(counts(eve.week).den, [5, 21]);
    assert.deepEqual(counts(eve.all), sums);
    assert.deepEqual([said(eve.all.squares.den.said), eve.all.squares.chest.said], ['25 ataków, 15 mln obrażeń', 'Włożone: 15, wzięte: 8']);
    assert.equal((await first('SELECT COUNT(*) AS count FROM guild_member_weeks WHERE week = ? AND den > 0', week.key)).count, 0);

    // A minute later the new week has nothing, and from the start there is as much.
    clock.now = week.endsAt + 30000;
    const after = await card('ala', 'ola');
    assert.deepEqual(counts(after.week), { den: [0, 3], trials: [0, 4], conquest: [0, 3], gate: [0, 1], siege: 0, gifts: undefined, help: 0, chest: undefined });
    assert.deepEqual([after.week.fame, after.week.squares.gifts.goods, after.week.squares.chest.put], [0, [], 0]);
    assert.deepEqual([counts(after.all), after.all.fame, after.all.squares.chest.said], [sums, eve.all.fame, eve.all.squares.chest.said]);
    // Written, with the chest's moves as they were, for the other guild as well.
    const written = (id) => first('SELECT den, damage, trials, conquest, gate, siege, help, chest_put, chest_took FROM guild_member_weeks WHERE character_id = ? AND week = ?', id, week.key);
    const kept = { den: 5, damage: 6000000, trials: 9, conquest: 4, gate: 2, siege: 3, help: 3, chest_put: 12, chest_took: 7 };
    assert.deepEqual(await written(ids.ola), kept);
    assert.deepEqual(await written(ids.iza), { den: 0, damage: 0, trials: 1, conquest: 0, gate: 0, siege: 0, help: 0, chest_put: 0, chest_took: 0 });

    // Once: what is added to the sources later changes nothing, and neither does their end.
    await s.trial(forest, ids.ola, 12, at(3, 12));
    await card('ola', 'ola');
    assert.deepEqual(await written(ids.ola), kept);
    for (const table of ['guild_expedition_hits', 'guild_trials', 'guild_five_members', 'guild_siege_orders', 'guild_helps']) await run(`DELETE FROM ${table}`);
    assert.deepEqual(counts((await card('ala', 'ola')).all), sums);
    // The donations by the week they were given in.
    assert.deepEqual((await card('ala', 'ola')).all.squares.gifts.goods.map(({ id, count }) => [id, count]), [['gold', 2500], ['wood', 40]]);
  });

  test('the chest: what is put in and what is taken out, and nothing for a thing back with whoever put it in', async () => {
    const item = { base: 'amulet', slot: 'amulet', level: 5, rarity: 'rare', affixes: [], implicit: { stat: 'will', value: 2 } };
    const inBag = async (login) => (await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 1)', ids[login], JSON.stringify(item))).meta.last_row_id;
    const put = async (login) => {
      await ok(login, 'POST', '/api/guild/chest/put', { itemId: await inBag(login) });
      return (await first('SELECT MAX(id) AS id FROM guild_chest')).id;
    };
    const take = (login, id) => ok(login, 'POST', '/api/guild/chest/take', { id });
    const goods = (login, way, count) => ok(login, 'POST', `/api/guild/chest/${way}-goods`, { kind: 'mineral', key: 'quartz', count });
    const chest = async (login, period = 'week') => (({ put: into, took }) => [into, took])((await card('ala', login))[period].squares.chest);
    await run(`UPDATE characters SET minerals = '{"quartz":100}'`);

    // An item of Ala's: taken by Ola, and another one taken back.
    await take('ola', await put('ala'));
    assert.deepEqual([await chest('ala'), await chest('ola')], [[1, 0], [0, 1]]);
    await take('ala', await put('ala'));
    assert.deepEqual([await chest('ala'), await chest('ola')], [[1, 0], [0, 1]]);
    // Pieces of a good are one thing at a time: put in, and gone from the count once the last is back.
    await goods('ala', 'put', 10);
    await goods('ala', 'take', 4);
    assert.deepEqual(await chest('ala'), [2, 0]);
    await goods('ala', 'take', 6);
    assert.deepEqual(await chest('ala'), [1, 0]);
    // Of two puts Ola takes all of the first and some of the second: both were given.
    await goods('ala', 'put', 5);
    await goods('ala', 'put', 5);
    await goods('ola', 'take', 7);
    await goods('ala', 'take', 3);
    assert.deepEqual([await chest('ala'), await chest('ola')], [[3, 0], [0, 2]]);
    // Many at once, each a thing.
    const items = [await inBag('ola'), await inBag('ola')];
    await ok('ola', 'POST', '/api/guild/chest/put-many', { items, goods: [{ kind: 'mineral', key: 'quartz', forId: null }], forId: null });
    assert.deepEqual(await chest('ola'), [3, 2]);
    const there = (await all("SELECT id FROM guild_chest WHERE json_extract(data, '$.goods') IS NULL ORDER BY id")).map(({ id }) => id);
    await ok('ola', 'POST', '/api/guild/chest/take-many', { items: [there[0]], goods: [] });
    await ok('ala', 'POST', '/api/guild/chest/take-many', { items: [there[1]], goods: [{ kind: 'mineral', key: 'quartz', forId: null }] });
    assert.deepEqual([await chest('ala'), await chest('ola')], [[3, 2], [2, 2]]);

    // Put in on Sunday and back on Monday: the week in which it was counted has it no more.
    clock.now = week.endsAt - 60000;
    const late = await put('ala');
    assert.deepEqual(await chest('ala'), [4, 2]);
    clock.now = week.endsAt + 60000;
    assert.deepEqual([await chest('ala'), await chest('ala', 'all')], [[0, 0], [4, 2]]);
    await take('ala', late);
    assert.deepEqual([await chest('ala'), await chest('ala', 'all')], [[0, 0], [3, 2]]);
    // What lay there before anything was counted: a taking for another, nothing for its owner.
    const before = async (owner) => (await run("INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, put_at) VALUES (?, ?, 1, ?, 'X', 1)", forest, JSON.stringify(item), ids[owner])).meta.last_row_id;
    await take('ola', await before('ala'));
    await take('ala', await before('ala'));
    assert.deepEqual([await chest('ala', 'all'), await chest('ola', 'all')], [[3, 2], [2, 3]]);
  });

  test('of this guild alone: nothing comes along from another one, and all of it is there for one who comes back', async () => {
    await s.since(Object.fromEntries(people.card.tiles.map(({ id }) => [id, keyOf(LONG_AGO - 9 * DAY)])));
    await deeds();
    await run('INSERT INTO guild_member_weeks (guild_id, character_id, week, den) VALUES (?, ?, ?, 7)', forest, ids.ola, last.key);
    // Known since before it came: since it came.
    const joined = (view) => new Set(Object.values(view.all.squares).map((square) => square.since));
    assert.deepEqual(joined(await card('ala', 'ola')), new Set([keyOf(LONG_AGO)]));
    await ok('ola', 'POST', '/api/guild/leave');
    assert.equal((await as('ala', 'GET', `/api/guild/member?id=${ids.ola}`)).data.error.code, 'no_member');

    clock.now += HOUR;
    await s.join('ewa', 'ola', stone);
    const there = await card('ewa', 'ola');
    // Its attack with the other guild (deeds) is of the time it was there before.
    assert.deepEqual(counts(there.all), { den: 0, trials: 0, conquest: 1, gate: 0, siege: 0, gifts: undefined, help: 0, chest: undefined });
    assert.deepEqual([there.all.fame, there.all.squares.gifts.goods, there.all.squares.chest.put, there.member.joinedAt], [0, [], 0, clock.now]);
    assert.deepEqual(there.lines.map(({ kind }) => kind), ['joined', 'conquest']);
    assert.deepEqual(joined(there), new Set([keyOf(clock.now)]));

    await ok('ola', 'POST', '/api/guild/leave');
    clock.now += HOUR;
    await s.join('ala', 'ola', forest);
    const back = await card('ala', 'ola');
    assert.deepEqual([counts(back.week).den, counts(back.all).den, back.all.squares.gifts.goods.length, back.member.joinedAt], [[5, 5], 12, 2, clock.now]);
    // It was here before, so what is known goes further back than its last coming.
    assert.deepEqual(joined(back), new Set([keyOf(LONG_AGO - 9 * DAY)]));
    assert.ok(back.lines.some(({ kind }) => kind === 'den'));
  });

  test('a removed character leaves nothing for the one that gets its number', async () => {
    await deeds();
    await run('INSERT INTO guild_member_weeks (guild_id, character_id, week, den) VALUES (?, ?, ?, 7)', forest, ids.ola, last.key);
    // The rows the sources keep are older than the new character.
    await run('UPDATE characters SET created_at = ? WHERE id = ?', NOW - 60000, ids.ola);
    const fresh = await card('ala', 'ola');
    assert.deepEqual(Object.values(counts(fresh.week)).map((one) => (Array.isArray(one) ? one[0] : one)), [0, 0, 0, 0, 0, undefined, 0, undefined]);
    assert.deepEqual(fresh.lines.map(({ kind }) => kind), ['joined']);
    // Those by weeks go with the one removed.
    await ok('ola', 'DELETE', '/api/character');
    assert.equal((await first('SELECT COUNT(*) AS count FROM guild_member_weeks WHERE character_id = ?', ids.ola)).count, 0);
    // And with the guild, once the last member leaves it.
    await run('INSERT INTO guild_member_weeks (guild_id, character_id, week, den) VALUES (?, ?, ?, 7), (?, ?, ?, 7)', forest, ids.ala, last.key, stone, ids.ewa, last.key);
    await ok('ala', 'POST', '/api/guild/leave');
    assert.deepEqual((await all('SELECT DISTINCT guild_id FROM guild_member_weeks')).map((row) => row.guild_id), [stone]);
  });

  test('„Od początku” says since when: since the game counts it, or since the member came, if later', async () => {
    const known = { den: '2026-12-28', trials: '2026-11-02', conquest: '2026-12-02', gate: '2026-12-29', siege: '2026-12-09', gifts: '2026-11-13', help: '2026-11-16', chest: keyOf(at(1, 12)) };
    await s.since(known);
    const starts = async () => Object.fromEntries(Object.entries((await card('ala', 'ola')).all.squares).map(([id, { since }]) => [id, since]));
    await run('UPDATE guild_members SET joined_at = 1');
    assert.deepEqual(await starts(), known);
    await run('UPDATE guild_members SET joined_at = ?', at(0, 12));
    const monday = keyOf(at(0, 12));
    assert.deepEqual(await starts(), { ...Object.fromEntries(Object.keys(known).map((id) => [id, monday])), chest: known.chest });
    // The week has no such day.
    assert.equal((await card('ala', 'ola')).week.squares.den.since, undefined);
  });

  test('the last things it did, the newest first, those of one hour in one line', async () => {
    const boss = await s.boss(forest, week, 11);
    for (const minute of [5, 20, 55]) await s.hit(boss, ids.ola, 9, at(3, 17) + minute * 60000);
    await s.hit(boss, ids.ola, 9, at(3, 16));
    await s.hit(boss, ids.ala, 9, at(3, 17));
    for (const minute of [1, 2]) await s.strike(forest, ids.ola, at(3, 12) + minute * 60000);
    await s.strike(forest, ids.ola, at(3, 11), 902);
    await s.trial(forest, ids.ola, 0, at(2, 21), { kind: 'arena', count: 12 });
    await s.trial(forest, ids.ola, 1, at(2, 20), { kind: 'jewelAny', count: 1 });
    await s.trip(forest, ids.ola, at(2, 15));
    await s.trip(forest, ids.ola, at(1, 15), { place: 1999 });
    const siege = await s.siege(forest);
    for (const [turn, time] of [[1, at(1, 0) + 60000], [2, at(1, 5)], [7, at(2, 1)]]) await s.order(siege, forest, ids.ola, turn, time);
    for (const minute of [1, 2]) await s.help(forest, ids.ola, ids.ala, at(1, 13) + minute * 60000);
    for (const [name, hour] of [['Zastępca', 7], ['Taktyk', 19]]) await run('INSERT INTO guild_rank_log (guild_id, character_id, name, created_at) VALUES (?, ?, ?, ?)', forest, ids.ola, name, at(0, hour));
    const moved = (guildId, kind, name, data, time) => run('INSERT INTO guild_chest_log (guild_id, kind, name, data, created_at) VALUES (?, ?, ?, ?, ?)', guildId, kind, name, JSON.stringify(data), time);
    await moved(forest, 'take', 'Ola', { base: 'perun-axe', rarity: 'legendary', upgrade: 6, affixes: [] }, NOW - 60000);
    await moved(forest, 'put', 'Ola', { goods: { kind: 'mineral', key: 'quartz', count: 40 } }, at(0, 18));
    await moved(forest, 'put', 'Ala', { base: 'perun-axe', rarity: 'legendary', affixes: [] }, NOW);
    await moved(stone, 'put', 'Ola', { base: 'perun-axe', rarity: 'legendary', affixes: [] }, NOW);

    const { lines } = await card('ala', 'ola');
    const place = mapRules.kinds.find(({ id }) => id === ROAD.places[0].kind).name;
    assert.deepEqual(
      lines.map(({ kind, text, name }) => [kind, said(text), ...(name ? [name] : [])]),
      [
        ['chest', 'Ze Skrzyni:', `${content.basesById['perun-axe'].name} +6`],
        ['den', 'Leże Bestii: 3 ataki'],
        ['den', 'Leże Bestii: 1 atak'],
        ['conquest', 'Podbój: Kopalnia I, 2 ataki'],
        // A territory that is on the map no more.
        ['conquest', 'Podbój: 1 atak'],
        ['trials', 'Próba: 12 walk na Arenie'],
        ['trials', 'Próba: Zrób 1 sztukę biżuterii'],
        ['gate', `Brama: ${place}`],
        ['siege', 'Oblężenie: 1 rozkaz'],
        ['gate', 'Brama'],
        ['help', 'Pomoc: 2 razy'],
        // The orders of one Polish day.
        ['siege', 'Oblężenie: 2 rozkazy'],
        ['rank', 'Nowa ranga: Taktyk'],
        ['chest', 'Do Skrzyni:', `${content.mineralsById.quartz.name} ×40`],
        ['rank', 'Nowa ranga: Zastępca'],
        ['joined', 'Dołączyła do gildii'],
      ],
    );
    assert.deepEqual(lines.map(({ at: time }) => time), lines.map(({ at: time }) => time).sort((a, b) => b - a));
    assert.deepEqual([lines[0].color, lines[0].base, lines[0].at], [content.raritiesById.legendary.color, 'perun-axe', NOW - 60000]);
    assert.deepEqual(lines.find(({ name }) => name?.endsWith('×40')).good, { kind: 'mineral', key: 'quartz' });
    // Of a man, in his words, and no more than eight of a kind.
    await run("UPDATE characters SET appearance = 'male' WHERE id = ?", ids.ola);
    for (let hour = 0; hour < 12; hour += 1) await s.help(forest, ids.ola, ids.ala, at(0, hour), `h${hour}`);
    const { lines: more } = await card('ala', 'ola');
    assert.equal(more.at(-1).text, 'Dołączył do gildii');
    assert.equal(more.filter(({ kind }) => kind === 'help').length, 8);
  });

  test('every member may see it, whoever it is of, and nobody from outside; in English too', async () => {
    await deeds();
    // Also a Nowicjusz, and a member of the leader.
    await run('UPDATE guild_members SET probation_until = ? WHERE character_id = ?', NOW + DAY, ids.ola);
    assert.equal((await card('ola', 'ala')).member.name, 'Ala');
    const asked = async (login, id) => (({ status, data }) => [status, data.error?.code])(await as(login, 'GET', `/api/guild/member${id === undefined ? '' : `?id=${id}`}`));
    assert.deepEqual(await asked('iza', ids.ola), [404, 'no_member']);
    for (const id of [undefined, '', 'x', '1.5', '-1', 999999]) assert.deepEqual(await asked('ala', id), [404, 'no_member'], String(id));
    await ok('iza', 'POST', '/api/guild/leave');
    assert.equal((await asked('iza', ids.ola))[0], 409);
    assert.equal((await as('nobody', 'GET', `/api/guild/member?id=${ids.ola}`)).status, 401);

    // A rank that every guild has is kept by its Polish name.
    await run('INSERT INTO guild_rank_log (guild_id, character_id, name, created_at) VALUES (?, ?, ?, ?)', forest, ids.ola, 'Zastępca', at(3, 17));
    const english = (await as('ala', 'GET', `/api/guild/member?id=${ids.ola}`, undefined, { 'X-Lang': 'en' })).data;
    assert.deepEqual(
      [english.member.className, english.week.squares.den.said, english.week.squares.gifts.goods[1].name, english.week.squares.chest.said, english.lines.at(-1).text],
      ['Warrior', `5 of 12 attacks, ${new Intl.NumberFormat('en-GB', { notation: 'compact' }).format(6e6)} damage`, 'Wood', 'Put in: 12, taken: 7', 'Joined the guild'],
    );
    assert.equal(english.lines[0].text, 'New rank: Deputy');
    assert.ok(english.lines.every(({ text }) => !/[ąćęłńóśźż]/i.test(text)), JSON.stringify(english.lines));
  });

  // The statements of 0378 without its new columns, which the base has already.
  const migration = readFileSync(new URL('../migrations/0378_guild_card.sql', import.meta.url), 'utf8')
    .replace(/^--.*$/gm, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement && !statement.startsWith('ALTER TABLE'));

  test('the migration writes the weeks gone as far as the base knows them, and the game counts none of them again', async () => {
    // As the base stood before it: the week before last written with its Sława, the last one
    // as well, and this one going on.
    await run('DELETE FROM guild_member_weeks');
    await run("DELETE FROM server_settings WHERE key = 'guild_card_since'");
    await run('DELETE FROM guild_member_fame_weeks');
    await run('INSERT INTO guild_member_fame_weeks (week, frozen_at) VALUES (?, 1), (?, 1)', older.key, last.key);
    const written = (who, of, trials, help) => run('INSERT INTO guild_member_fame (guild_id, character_id, week, trials, help, beast) VALUES (?, ?, ?, ?, ?, 5)', forest, who, of.key, trials, help);
    await written(ids.ola, older, 140, 20);
    await written(ids.ola, last, 30, 20);
    await written(ids.ala, last, 0, 0);
    // One removed since.
    await written(-77, last, 50, 3);
    for (let index = 0; index < 26; index += 1) await s.help(forest, ids.ola, ids.ala, at(2, 8, last) + index * 60000, `h${index}`, last);
    // The Podbój by the Polish day: on Sunday late and on Monday early, this week, of a guild
    // gone, and by a character older than the one with its number now.
    for (const time of [older.endsAt - 60000, at(3, 12, older), last.startsAt + 60000, at(1, 12)]) await s.strike(forest, ids.ola, time);
    await s.strike(987, ids.ola, at(1, 12, last));
    await s.strike(forest, ids.ala, MADE - 1);
    await s.hit(await s.boss(forest, last, 12), ids.ola, 700, at(1, 12, last));
    const boss = await s.boss(forest, last, 11);
    for (const time of [at(0, 0, last), at(1, 12, last), at(1, 13, last)]) await s.hit(boss, ids.ola, 700, time);
    await s.hit(await s.boss(forest, last, 2), ids.ola, 700, at(1, 12, last));
    await s.hit(await s.boss(forest, week, 11), ids.ola, 700, at(1, 12));
    await s.trip(forest, ids.ola, at(1, 15, last), { of: last });
    await s.trip(forest, ids.ola, at(2, 15, last), { of: last, place: 1001 });
    await s.trip(forest, ids.ola, at(2, 15), { of: week });
    const siege = await s.siege(forest, { of: last });
    for (const turn of [1, 2]) await s.order(siege, forest, ids.ola, turn, at(1, 4 * turn - 1, last));
    await s.donate(forest, ids.ola, { key: '2026-11-09' }, 'guild-banner', 10, 0);
    for (const statement of migration) await run(statement);

    const rows = () => all('SELECT character_id, week, den, damage, trials, conquest, gate, siege, help, keeper, chest_put, chest_took FROM guild_member_weeks WHERE guild_id = ? ORDER BY character_id, week', forest);
    const row = (of, more) => ({ character_id: ids.ola, week: of.key, den: 0, damage: 0, trials: 0, conquest: 0, gate: 0, siege: 0, help: 0, keeper: 0, chest_put: 0, chest_took: 0, ...more });
    const known = [row(older, { trials: 14, conquest: 2, help: 20 }), row(last, { den: 3, damage: 2100, trials: 3, conquest: 1, gate: 2, siege: 2, help: 26 })];
    assert.deepEqual(await rows(), known);
    assert.equal((await first('SELECT COUNT(*) AS count FROM guild_member_weeks WHERE guild_id <> ?', forest)).count, 0);
    // Since when each is counted: from the first row, and what is counted from now on from today.
    const starts = JSON.parse((await first("SELECT value FROM server_settings WHERE key = 'guild_card_since'")).value);
    const today = keyOf(Date.now());
    assert.deepEqual(starts, { den: keyOf(at(1, 12, last)), trials: older.key, conquest: keyOf(MADE - 1), gate: keyOf(at(1, 15, last)), siege: keyOf(at(1, 3, last)), gifts: '2026-11-13', help: older.key, chest: starts.chest, keeper: starts.chest });
    assert.ok(Math.abs(Date.parse(starts.chest) - Date.parse(today)) <= DAY, starts.chest);

    // The card has them with this week, and the week that ends is written beside them.
    const sums = { den: 4, trials: 17, conquest: 4, gate: 3, siege: 2, gifts: undefined, help: 46, chest: undefined };
    assert.deepEqual(counts((await card('ala', 'ola')).all), sums);
    clock.now = week.endsAt + 60000;
    assert.deepEqual(counts((await card('ala', 'ola')).all), sums);
    assert.deepEqual(await rows(), [...known, row(week, { den: 1, damage: 700, conquest: 1, gate: 1 })]);
  });
});

describe('while the wars of the week before go on', () => {
  const s = guilds({ GUILD_WARS: 'on' });
  test('it waits to be written, and counts from its sources once', async () => {
    await s.player('ala', 'Ala');
    const forest = await s.found('ala', 'Leśni Bracia', 'LB');
    await s.trial(forest, s.ids.ala, 0, at(1, 12));
    await s.run('INSERT INTO guild_member_weeks (guild_id, character_id, week, chest_put) VALUES (?, ?, ?, 2)', forest, s.ids.ala, week.key);
    await s.run("INSERT INTO guild_war_weeks (week, seed, drawn_at, guilds, first_day, ended_at) VALUES (?, 'liga', 1, '[]', 0, NULL)", week.key);
    s.clock.now = week.endsAt + 60000;
    const waits = await s.card('ala', 'ala');
    assert.deepEqual([waits.all.squares.trials.count, waits.all.squares.chest.put, waits.week.squares.trials.count], [1, 2, 0]);
    assert.equal(await s.first('SELECT 1 AS done FROM guild_member_fame_weeks WHERE week = ?', week.key), null);
    await s.run('UPDATE guild_war_weeks SET ended_at = 1');
    const over = await s.card('ala', 'ala');
    assert.deepEqual([over.all.squares.trials.count, over.all.squares.chest.put], [1, 2]);
    assert.deepEqual(await s.first('SELECT trials, chest_put FROM guild_member_weeks WHERE week = ?', week.key), { trials: 1, chest_put: 2 });
  });
});

describe('with the Opiekun Grodu in place of the Oblężenia', () => {
  const s = guilds({ GUILD_KEEPER: 'on' });
  test('its helps have the square, and stay with the week they were given in', async () => {
    await s.player('ala', 'Ala');
    await s.found('ala', 'Leśni Bracia', 'LB');
    await s.run(`UPDATE characters SET resources = '{"wood":5000}', herbs = '{"comfrey":900}', materials = '{"material:common":900}'`);
    await s.run('UPDATE users SET seen_at = ?', NOW);
    const { needs } = await s.ok('ala', 'GET', '/api/guild/keeper');
    await s.run("UPDATE guild_keepers SET state = json_set(state, '$.seed', 'tame', '$.at', ?), due_at = NULL, event_done = NULL", NOW);
    const need = needs.find((one) => one.id !== 'food').id;
    await s.run(`UPDATE guild_keepers SET state = json_set(state, '$.needs.${need}', 10)`);
    await s.ok('ala', 'POST', '/api/guild/keeper/care', { need });
    const { week: now, all: always, lines } = await s.card('ala', 'ala');
    assert.deepEqual([Object.keys(now.squares).includes('siege'), now.squares.keeper, always.squares.keeper.count], [false, { count: 1, said: '1 pomoc Opiekunowi Grodu' }, 1]);
    assert.deepEqual([lines[0].kind, lines[0].text], ['keeper', 'Opiekun Grodu: pomoc']);
    s.clock.now = week.endsAt + 60000;
    const next = await s.card('ala', 'ala');
    assert.deepEqual([next.week.squares.keeper.count, next.all.squares.keeper.count], [0, 1]);
  });
});

describe('without the switch', () => {
  const s = guilds({ GUILD_PEOPLE: '' });
  test('there is no card, and yet the weeks are written, so that none is missing on the day it is turned on', async () => {
    await s.player('ala', 'Ala');
    const forest = await s.found('ala', 'Leśni Bracia', 'LB');
    const answer = await s.as('ala', 'GET', `/api/guild/member?id=${s.ids.ala}`);
    assert.deepEqual([answer.status, answer.data.error.code], [404, 'not_found']);
    assert.equal((await s.ok('ala', 'GET', '/api/content')).guildCard, undefined);
    const [member] = (await s.ok('ala', 'GET', '/api/guild')).guild.members;
    assert.deepEqual([member.skin, member.evolution, member.rankId], [undefined, undefined, undefined]);
    await s.run(`UPDATE characters SET minerals = '{"quartz":10}'`);
    await s.ok('ala', 'POST', '/api/guild/chest/put-goods', { kind: 'mineral', key: 'quartz', count: 3 });
    await s.trial(forest, s.ids.ala, 0, at(1, 12));
    s.clock.now = week.endsAt + 60000;
    await s.ok('ala', 'GET', '/api/character');
    assert.deepEqual(await s.first('SELECT trials, chest_put FROM guild_member_weeks WHERE week = ?', week.key), { trials: 1, chest_put: 1 });
  });
});
