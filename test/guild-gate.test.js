// The Brama Wypraw as a week of bosses (src/engine/guild-gate.js,
// src/server/guild-gate.js; the author, 22.12.2026; GUILD_GATE): six
// different elites from Monday to Saturday and a champion on Sunday for a
// guild that beat them all; a missed boss waiting (or, by the other rule,
// closing the way); a bar taken from the members' own attacks, which a
// member of any level brings down alike; the chests' gold, pieces and
// items, a part of it for the members who did not attack; and through the
// API the boss of the day, three attacks a day on all of them, the fall
// with its chests, the boss of the week, the Sława, the dots, a full bag,
// and the week the bosses are turned on in, where a guild's route goes on.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  createRng,
  gateBosses,
  gateChest,
  gateChestPlan,
  gateFight,
  gateMaxHp,
  gateMeasure,
  gateRarities,
  gateStages,
  gateStates,
  gateStrength,
  gateTuning,
  gateTypical,
  gateWeekly,
  generateItem,
  guildExpedition,
  questPeriod,
  strikeHpGrowth,
  withGateWords,
} from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.gate;
const DAY = 24 * 3600000;
const rarityIndex = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
const pieces = (materials) => Object.values(materials).reduce((sum, count) => sum + count, 0);
const kinds = (missedWaits) => ({ ...content, guilds: { ...content.guilds, gate: { ...rules, missedWaits } } });

describe('the week of bosses', () => {
  test('six different elites and a champion at the end, each in a place of its own, none of the week before', () => {
    const week = gateBosses({ seed: '7:2026-12-28' }, content);
    assert.equal(week.length, gateStages(content));
    assert.equal(gateStages(content), 7);
    assert.equal(new Set(week.map((boss) => boss.monsterId)).size, 7);
    week.forEach((boss, index) => {
      const kind = gateWeekly(index + 1, content) ? 'champion' : 'elite';
      assert.equal(content.areasById[boss.areaId][kind], boss.monsterId);
    });
    assert.deepEqual(gateBosses({ seed: '7:2026-12-28' }, content), week);
    const avoid = week.map((boss) => boss.monsterId);
    const next = gateBosses({ seed: '7:2027-01-04', avoid }, content);
    assert.ok(next.every((boss) => !avoid.includes(boss.monsterId)));
  });

  test('each boss of the day takes more than the one before, the boss of the week the most', () => {
    const attacks = [...rules.days, rules.week].map((boss) => boss.attacks);
    assert.deepEqual(attacks, [...attacks].sort((a, b) => a - b));
    assert.ok(rules.week.attacks >= 1.3 * rules.days.at(-1).attacks);
  });

  test('the states of a day: those to come, today\'s, the missed ones and the boss of the week', () => {
    const at = (day, fallen, waits = true) => gateStates({ day, fallen }, kinds(waits));
    assert.deepEqual(at(0, []), ['today', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead']);
    assert.deepEqual(at(2, [1]), ['fallen', 'late', 'today', 'ahead', 'ahead', 'ahead', 'ahead']);
    assert.deepEqual(at(2, [1], false), ['fallen', 'lost', 'today', 'ahead', 'ahead', 'ahead', 'shut']);
    // All six by Saturday: the boss of the week only from Sunday.
    assert.equal(at(5, [1, 2, 3, 4, 5, 6]).at(-1), 'ahead');
    assert.equal(at(6, [1, 2, 3, 4, 5, 6]).at(-1), 'today');
    assert.equal(at(6, [1, 2, 3, 4, 5]).at(-1), 'ahead');
    assert.equal(at(6, [1, 2, 3, 4, 5], false).at(-1), 'shut');
    assert.equal(at(6, [1, 2, 3, 4, 5, 6, 7]).at(-1), 'fallen');
  });

  test('the usual damage grows with the level, between the measured levels and past them', () => {
    let before = 0;
    for (const level of [1, 5, 7, 50, 55, 101, 260, 500, 600]) {
      const damage = gateTypical(level, content);
      assert.ok(damage >= before, `${level}: ${damage}`);
      before = damage;
    }
    const [level, damage] = rules.typical.at(-1);
    assert.equal(gateTypical(2 * level, content), 2 * damage);
  });

  test('the bar: the stage\'s attacks of each member, the stronger ones a little less than in full', () => {
    const { floor, above, kept } = rules.strength;
    assert.equal(gateStrength(1, [], content), 1);
    assert.equal(gateStrength(0, [], content), floor);
    assert.equal(gateStrength(3, [], content), 1 + 2 * above);
    // The gear taken off for the boss's coming.
    assert.equal(gateStrength(0.01, [1.2, 1], content), kept * 1.1);
    const one = gateMaxHp({ stage: 1, level: 60, strengths: [1] }, content);
    assert.equal(one, Math.round(gateTuning(1, content).attacks * gateTypical(60, content) * strikeHpGrowth(content)));
    assert.ok(Math.abs(gateMaxHp({ stage: 1, level: 60, strengths: [1, 1, 1] }, content) - 3 * one) <= 2);
  });

  test('a member far below the others\' level takes off as much of the bar as one of theirs', () => {
    const [{ monsterId, areaId }] = gateBosses({ seed: 'levels' }, content);
    const maxHp = gateMaxHp({ stage: 1, level: 150, strengths: [40] }, content);
    const part = (level) => {
      const one = playerOf('realistic', 'warrior', level, content, 0);
      return gateFight({ character: one.character, equipped: one.equipped, name: 'x', boss: { monsterId, areaId, level: 150, hp: maxHp, maxHp }, seed: 'a' }, content).damage / maxHp;
    };
    const [low, high] = [part(40), part(150)];
    assert.ok(low > 0.004 && high > 0.004, `${low} ${high}`);
    assert.ok(low / high > 1 / 3 && low / high < 3, `${low} ${high}`);
  });

  test('an attack never takes more than the bar has, and a measure is an attack on it', () => {
    const one = playerOf('realistic', 'mage', 100, content, 0);
    const [boss] = gateBosses({ seed: 'last' }, content);
    const last = gateFight({ character: one.character, equipped: one.equipped, name: 'x', boss: { ...boss, level: 100, hp: 5, maxHp: 1e6 }, seed: 'a' }, content);
    assert.equal(last.damage, 5);
    assert.equal(last.fallen, true);
    const measured = gateMeasure({ character: one.character, equipped: one.equipped, name: 'x', boss, seed: 'a' }, content);
    assert.ok(measured > 0.2 && measured < 5, String(measured));
  });

  test('the chests: gold and pieces each day, now and then an item from epic to mythic, on Sunday surely one from legendary to divine', () => {
    const boss = { monsterId: 'x', areaId: content.areas[3].id };
    for (const level of [10, 60, 250]) {
      const open = (stage, seed, full = true) => gateChest({ stage, level, classId: 'mage', classLevel: level, boss, full, seed }, content);
      let items = 0;
      for (let seed = 0; seed < 400; seed += 1) {
        const day = open(2, seed);
        assert.equal(day.gold, gateChestPlan({ stage: 2, level, classLevel: level }, content).gold);
        assert.equal(pieces(day.materials), rules.days[1].pieces);
        assert.deepEqual(day.goods, { herbs: {}, pantry: {}, potions: {} });
        if (day.item) {
          items += 1;
          assert.ok(rarityIndex(day.item.rarity) >= rarityIndex('epic') && rarityIndex(day.item.rarity) <= rarityIndex('mythic'));
        }
      }
      assert.ok(items / 400 > 0.09 && items / 400 < 0.22, `${level}: ${items}`);
      for (let seed = 0; seed < 40; seed += 1) {
        const week = open(7, seed);
        assert.ok(rarityIndex(week.item.rarity) >= rarityIndex('legendary'), week.item.rarity);
        assert.equal(pieces(week.materials), rules.week.fine);
        assert.ok(Object.keys(week.materials).every((key) => rarityIndex(key.split(':')[1]) >= rarityIndex('epic')));
        assert.deepEqual(open(7, seed), week);
      }
      // Without an attack: a part of the gold and the pieces, nothing else.
      const half = open(7, 1, false);
      assert.equal(half.item, null);
      assert.equal(half.gold, Math.round(open(7, 1).gold * rules.absentShare));
      assert.equal(pieces(half.materials), Math.ceil(rules.week.fine * rules.absentShare));
      assert.deepEqual(half.goods, { herbs: {}, pantry: {}, potions: {} });
    }
  });

  test('better items the higher the level, and the better the rarer', () => {
    for (const steps of [rules.items.day, rules.items.week]) {
      let before = 100;
      for (const { fromLevel, rarities } of steps) {
        const weights = Object.values(rarities);
        assert.ok(Math.abs(weights.reduce((sum, one) => sum + one, 0) - 100) < 1e-9, String(fromLevel));
        assert.deepEqual(weights, [...weights].sort((a, b) => b - a));
        assert.ok(weights[0] < before);
        before = weights[0];
        assert.equal(gateRarities(steps, fromLevel), rarities);
      }
    }
  });

  test('the other parts of the Gildia speak of the bosses then', () => {
    const guilds = withGateWords(content.guilds);
    assert.equal(guilds.board.places.find((place) => place.id === 'gate').line, rules.words['board.places.gate.line']);
    assert.equal(guilds.fame.texts.how[1], rules.words['fame.texts.how.1']);
    assert.equal(guilds.fame.texts.how.length, content.guilds.fame.texts.how.length);
    assert.notEqual(content.guilds.fame.texts.how[1], guilds.fame.texts.how[1]);
  });
});

describe('the week of bosses through the API', () => {
  const { call, db, signUp } = useServer({ GUILD_GATE: 'on', TEST_CLOCK: 'on' });
  const cookies = {};
  // Noon on the days of a week: Monday 28 December 2026 on.
  const week = '2026-12-28';
  const monday = questPeriod('weekly', Date.UTC(2026, 11, 29, 12), content).startsAt;
  const noon = (day) => monday + day * DAY + 12 * 3600000;
  let now = noon(0);
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body, now });
  const view = async (login) => {
    const { status, data } = await as(login, 'GET', '/api/guild/expedition');
    assert.equal(status, 200, JSON.stringify(data).slice(0, 400));
    return data;
  };
  const attack = (login, body = {}) => as(login, 'POST', '/api/guild/expedition/attack', { kind: 'strike', ...body });
  const claim = (login, stage) => as(login, 'POST', '/api/guild/expedition/claim', { week, stage });
  const dot = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.todo.expedition;
  const guildId = async () => (await first("SELECT id FROM guilds WHERE tag = 'SF'")).id;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const seen = (name) => run('UPDATE characters SET seen_at = ? WHERE name = ?', now, name);
  // A boss brought down to its last HP, so the next attack fells it.
  const weaken = (stage) => run('UPDATE guild_expedition_guardians SET hp = 1 WHERE stage = ?', stage);
  async function fell(login, stage) {
    await view(login);
    await weaken(stage);
    const { status, data } = await attack(login, { stage });
    assert.equal(status, 200, JSON.stringify(data).slice(0, 300));
    assert.equal(data.attack.fell, true);
    return data;
  }

  async function player(login, name, level) {
    ({ cookie: cookies[login] } = await signUp(login));
    await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 5000, created_at = ?, seen_at = ? WHERE name = ?', level, level, monday - 30 * DAY, now, name);
  }
  async function join(login, name) {
    await as('lowczyni', 'POST', '/api/guild/invite', { name });
    const invites = (await as(login, 'GET', '/api/guild')).data.invites;
    const joined = await as(login, 'POST', '/api/guild/accept', { guildId: invites[0].guildId });
    assert.equal(joined.status, 200, JSON.stringify(joined.data).slice(0, 300));
  }

  beforeEach(async () => {
    now = noon(0) - 3600000;
    await player('lowczyni', 'Łowczyni', 40);
    await player('tropiciel', 'Tropiciel', 50);
    await as('lowczyni', 'POST', '/api/guild/found', { name: 'Sfora', tag: 'SF' });
    await join('tropiciel', 'Tropiciel');
    now = noon(0);
  });

  test('Monday: the boss of the day stands, the others are ahead, the boss of the week last', async () => {
    const { gate, attacks, chests, expedition, strike, contribution } = await view('lowczyni');
    assert.equal(expedition, null);
    assert.equal(gate.week, week);
    assert.equal(gate.midnight, monday + DAY);
    assert.deepEqual(gate.bosses.map((boss) => boss.state), ['today', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead']);
    assert.deepEqual(gate.bosses.map((boss) => boss.weekly), [false, false, false, false, false, false, true]);
    assert.equal(gate.bosses[0].hp, gate.bosses[0].maxHp);
    assert.deepEqual(gate.bosses[0].prize.map((one) => one.kind), ['gold', 'pieces', 'item']);
    assert.match(gate.bosses[0].prize[2].text, /epicki–mityczny.*15%/);
    // The number under each icon of the card, also for the bosses to come.
    assert.deepEqual(gate.bosses[0].prize.slice(1).map((one) => one.note), [String(rules.days[0].pieces), '15%']);
    assert.deepEqual(gate.bosses[6].prize.map((one) => one.kind), ['gold', 'pieces', 'item', 'goods']);
    assert.ok(gate.bosses[0].power >= 1);
    assert.equal(gate.bosses[1].power, undefined);
    assert.deepEqual(attacks, { left: 3, perDay: 3 });
    assert.deepEqual([chests, contribution], [[], []]);
    assert.ok(strike.classDay);
    assert.equal(await dot('lowczyni'), true);
    // Of no boss to come is there a row yet.
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_expedition_guardians')).n, 1);
  });

  test('the bar counts the members in the game lately, each by its own attack', async () => {
    await run('UPDATE characters SET seen_at = ? WHERE name = ?', now - 5 * DAY, 'Tropiciel');
    await view('lowczyni');
    const alone = await first('SELECT max_hp, strengths, members FROM guild_expedition_guardians WHERE stage = 1');
    assert.equal(alone.members, 1);
    assert.deepEqual(JSON.parse(alone.strengths).map(([id]) => id), [await idOf('Łowczyni')]);
    now = noon(1);
    await seen('Tropiciel');
    await view('lowczyni');
    const both = await first('SELECT max_hp, strengths, members FROM guild_expedition_guardians WHERE stage = 2');
    assert.equal(both.members, 2);
    assert.ok(both.max_hp > alone.max_hp, `${both.max_hp} ${alone.max_hp}`);
  });

  test('three attacks a day on all the bosses together; a boss that is not there and a fourth attack are refused', async () => {
    assert.equal((await attack('lowczyni', { stage: 3 })).data.error.code, 'no_boss');
    const made = await attack('lowczyni');
    assert.equal(made.status, 200, JSON.stringify(made.data).slice(0, 300));
    assert.equal(made.data.attack.stage, 1);
    assert.ok(made.data.attack.damage > 0 && made.data.attack.part > 0 && made.data.attack.part <= 1);
    assert.equal(made.data.attacks.left, 2);
    assert.ok(made.data.attack.fight);
    await run('UPDATE guild_expedition_guardians SET max_hp = 1000000000, hp = 1000000000');
    assert.equal((await attack('lowczyni', { kind: 'undercut' })).data.attack.kind, 'undercut');
    const third = await attack('lowczyni');
    assert.equal(third.data.attacks.left, 0);
    assert.equal(third.data.contribution[0].attacks, '3 ataki');
    assert.equal(third.data.gate.bosses[0].undercuts.waiting.length, 1);
    assert.equal((await attack('lowczyni')).status, 409);
    assert.equal(await dot('lowczyni'), false);
    assert.equal(await dot('tropiciel'), true);
    now = noon(1);
    assert.equal((await view('lowczyni')).attacks.left, 3);
  });

  test('a fallen boss gives the full chest to who attacked it and a half to the other members then, once', async () => {
    const fallen = await fell('lowczyni', 1);
    assert.equal(fallen.gate.bosses[0].state, 'fallen');
    assert.equal(fallen.gate.bosses[0].fallenBy, 'Łowczyni');
    assert.equal(fallen.gate.bosses[0].prize, undefined);
    assert.deepEqual(fallen.chests.map((chest) => [chest.stage, chest.full]), [[1, true]]);
    assert.equal(await dot('tropiciel'), true);
    // One who joins after the fall gets none of it.
    now += 60000;
    await player('nowa', 'Nowa', 30);
    await join('nowa', 'Nowa');
    assert.deepEqual((await view('nowa')).chests, []);
    const full = await claim('lowczyni', 1);
    assert.equal(full.status, 200, JSON.stringify(full.data).slice(0, 300));
    assert.equal(full.data.chest.gold, gateChestPlan({ stage: 1, level: 40, classLevel: 40 }, content).gold);
    assert.equal(full.data.chest.materials.reduce((sum, one) => sum + one.count, 0), rules.days[0].pieces);
    const half = await claim('tropiciel', 1);
    assert.equal(half.data.chest.gold, gateChestPlan({ stage: 1, level: 50, classLevel: 50, full: false }, content).gold);
    assert.equal(half.data.chest.item, null);
    assert.equal((await claim('tropiciel', 1)).status, 409);
    assert.equal((await claim('nowa', 1)).status, 404);
    // The Kronika's line.
    assert.match((await first("SELECT text FROM chat_messages WHERE chronicle LIKE '%gateFell%'")).text, /^Boss Bramy pokonany: .*Łowczyni\.$/);
  });

  test('who left the guild keeps the chest of a boss it attacked, and opens one a stage in a week', async () => {
    await fell('tropiciel', 1);
    await as('tropiciel', 'POST', '/api/guild/leave');
    assert.deepEqual((await view('tropiciel')).chests.map((chest) => [chest.stage, chest.full]), [[1, true]]);
    assert.deepEqual((await view('tropiciel')).gate.bosses, []);
    assert.equal((await claim('tropiciel', 1)).status, 200);
  });

  test('a missed boss waits beside the next one, and the boss of the week comes on Sunday once all six fell', async () => {
    await view('lowczyni');
    now = noon(1);
    const tuesday = await view('lowczyni');
    assert.deepEqual(tuesday.gate.bosses.slice(0, 3).map((boss) => boss.state), ['late', 'today', 'ahead']);
    assert.deepEqual(tuesday.gate.bosses.filter((boss) => boss.standing).map((boss) => boss.stage), [1, 2]);
    // Without a stage, the one waiting the longest.
    assert.equal((await attack('lowczyni')).data.attack.stage, 1);
    await fell('lowczyni', 2);
    now = noon(5);
    await seen('Łowczyni');
    for (const stage of [1, 3, 4]) await fell('lowczyni', stage);
    for (const stage of [5]) await fell('tropiciel', stage);
    now = noon(6);
    const sunday = await view('lowczyni');
    assert.deepEqual(sunday.gate.bosses.map((boss) => boss.state), ['fallen', 'fallen', 'fallen', 'fallen', 'fallen', 'late', 'ahead']);
    // The last overdue one falls on Sunday: the boss of the week at once.
    const last = await fell('lowczyni', 6);
    assert.equal(last.gate.bosses[6].state, 'today');
    assert.deepEqual(last.gate.bosses[6].prize.map((one) => one.kind), ['gold', 'pieces', 'item', 'goods']);
    const weekly = await fell('tropiciel', 7);
    assert.equal(weekly.attack.last, true);
    assert.equal(weekly.gate.bosses[6].state, 'fallen');
    const chest = (await claim('tropiciel', 7)).data.chest;
    assert.ok(rarityIndex(chest.item.rarity) >= rarityIndex('legendary'));
    // The Sława: 20 a boss of the day and 70 for the boss of the week.
    assert.match((await first("SELECT text FROM chat_messages WHERE chronicle LIKE '%gateLast%'")).text, /^Nemezis pokonana: .*! Ostatni cios: Tropiciel\.$/);
    assert.equal(weekly.chests.find((one) => one.stage === 7).title.split(':')[0], 'Nemezis');
    const fame = content.guilds.fame.expedition;
    const { rows } = (await as('lowczyni', 'GET', '/api/ranking/guilds?period=week')).data;
    assert.equal(rows.find((one) => one.tag === 'SF').fame, 6 * fame.perGuardian + fame.bossOfWeek);
    // Last week's chests open until the end of the next one.
    now = noon(9);
    assert.deepEqual((await view('lowczyni')).chests.map((one) => one.stage), [1, 2, 3, 4, 5, 6, 7]);
    now = noon(15);
    assert.deepEqual((await view('lowczyni')).chests, []);
  });

  test('a chest with an item waits while the bag is full', async () => {
    for (let stage = 1; stage <= 6; stage += 1) {
      now = noon(stage - 1);
      await fell('lowczyni', stage);
    }
    now = noon(6);
    await fell('lowczyni', 7);
    const item = JSON.stringify(generateItem({ baseId: 'ring', level: 1 }, createRng('pełno'), content));
    const id = await idOf('Łowczyni');
    await (await db()).batch(await Promise.all(Array.from({ length: 200 }, async () => (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(id, item, now))));
    const refused = await claim('lowczyni', 7);
    assert.equal(refused.status, 409);
    await run('DELETE FROM items WHERE character_id = ? AND slot IS NULL', id);
    assert.equal((await claim('lowczyni', 7)).status, 200);
  });

  test('in the week it is turned on a guild with a route walks it to the end, and last week\'s chests still open', async () => {
    const route = guildExpedition({ levels: [40, 50] }, content);
    const id = await guildId();
    const insert = (key, gate) =>
      run('INSERT INTO guild_expeditions (guild_id, week, land_id, level, guardians, active, counted, gate, created_at) VALUES (?, ?, ?, ?, ?, 2, ?, ?, ?)', id, key, route.landId, route.level, JSON.stringify(route.guardians), '[]', gate, now);
    await insert(week, 0);
    const standing = await view('lowczyni');
    assert.equal(standing.gate, undefined);
    assert.equal(standing.expedition.stages, 7);
    // The next week brings the bosses, beside the route's chest.
    await run('INSERT INTO guild_expedition_minutes (guild_id, week, character_id, minutes, updated_at) VALUES (?, ?, ?, 500, ?)', id, week, await idOf('Łowczyni'), now);
    const { id: routeId } = await first('SELECT id FROM guild_expeditions');
    await run(
      'INSERT INTO guild_expedition_guardians (expedition_id, stage, monster_id, area_id, level, members, need, max_hp, hp, created_at, fallen_at) VALUES (?, 1, ?, ?, 40, 2, 300, 100, 0, ?, ?)',
      routeId,
      route.guardians[0].monsterId,
      route.guardians[0].areaId,
      now,
      now,
    );
    now = noon(7);
    const next = await view('lowczyni');
    assert.equal(next.gate.bosses[0].state, 'today');
    assert.deepEqual(next.chests.map((chest) => [chest.week, chest.stage, chest.gate ?? false]), [[week, 1, false]]);
    assert.equal((await claim('lowczyni', 1)).status, 200);
  });
});

describe('the Brama before its day', () => {
  const { call, signUp } = useServer({ GUILD_GATE: '2999-01-07' });
  test('a day to come leaves the route of minutes', async () => {
    const { cookie } = await signUp('lowczyni');
    await call('POST', '/api/character', { cookie, body: { name: 'Łowczyni', classId: 'warrior', appearance: 'female' } });
    const answer = await call('GET', '/api/guild/expedition', { cookie });
    assert.equal(answer.data.gate, undefined);
  });
});

