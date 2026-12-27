// The Brama Wypraw as a week of bosses (src/engine/guild-gate.js,
// src/server/guild-gate.js; the author, 22.12.2026; GUILD_GATE): six
// different creatures of the same kinds each week from Monday to Saturday
// and a champion on Sunday for a guild that beat them all; a missed boss waiting (or, by the other rule,
// closing the way); a bar taken from the members' own attacks, which a
// member of any level brings down alike, without the podcięcia's part for
// a member counted alone; the chests' gold, pieces and
// items, the same for the members who did not attack; and through the
// API the boss of the day, three attacks a day on all of them, the fall
// with its chests, the boss of the week, the Sława, the dots, a full bag,
// and the week the bosses are turned on in, on any day of it, for a guild in
// the middle of a route with chests not opened yet.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import {
  GATE_STAGE,
  beastAttackDamage,
  conquestGuardianHp,
  createRng,
  expeditionChest,
  expeditionGuardian,
  gateBosses,
  gateChest,
  gateChestPlan,
  gateFight,
  gateHpGrowth,
  gateMaxHp,
  gateMeasure,
  gatePool,
  gateOtherHalf,
  gateRarities,
  gateStages,
  gateStates,
  gateStrength,
  gateTuning,
  gateTypical,
  gateWeekly,
  generateItem,
  guildBeast,
  guildExpedition,
  questPeriod,
  strikeHpGrowth,
  withGateWords,
} from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { gateFalls, gateNeeded, simulateGate } from '../tools/guild-gate-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.gate;
const DAY = 24 * 3600000;
const rarityIndex = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
const pieces = (materials) => Object.values(materials).reduce((sum, count) => sum + count, 0);
const kinds = (missedWaits) => ({ ...content, guilds: { ...content.guilds, gate: { ...rules, missedWaits } } });
// The bar of `stage` for the members counted (`strengths`), `growth` times
// as long.
const grown = (stage, level, strengths, growth) => Math.max(1, Math.round(gateTuning(stage, content).attacks * strengths.reduce((sum, one) => sum + one, 0) * gateTypical(level, content) * growth));

describe('the week of bosses', () => {
  test('six different creatures and a champion at the end, each in a place it lives in, none of the week before', () => {
    const week = gateBosses({ seed: '7:2026-12-28' }, content);
    assert.equal(week.length, gateStages(content));
    assert.equal(gateStages(content), 7);
    assert.equal(new Set(week.map((boss) => boss.monsterId)).size, 7);
    week.forEach((boss, index) => {
      const area = content.areasById[boss.areaId];
      const lives = [...area.encounters, ...(area.tough ?? [])].some((one) => one.monsters.includes(boss.monsterId));
      if (gateWeekly(index + 1, content)) assert.equal(area.champion, boss.monsterId);
      else assert.ok(area.elite === boss.monsterId || (rules.pool.creatures.includes(boss.monsterId) && lives), boss.monsterId);
    });
    assert.deepEqual(gateBosses({ seed: '7:2026-12-28' }, content), week);
    const avoid = week.map((boss) => boss.monsterId);
    const next = gateBosses({ seed: '7:2027-01-04', avoid }, content);
    assert.ok(next.every((boss) => !avoid.includes(boss.monsterId)));
  });

  // The author, 23.12.2026: „Zrób zatem tak żeby połowa bossów nie była
  // duchami i demonami”.
  test('every week has the same kinds: two spirits or demons and four others, no kind two days in a row', () => {
    const family = (boss) => content.monstersById[boss.monsterId].family;
    const kindOf = (boss) => rules.pool.days.findIndex((kind) => kind.includes(family(boss)));
    const wanted = rules.pool.days.map((kind) => rules.pool.days.findIndex((other) => other[0] === kind[0])).sort();
    const counts = {};
    let bosses = 0;
    for (let guild = 0; guild < 12; guild += 1) {
      let last = [];
      for (let number = 0; number < 52; number += 1) {
        const week = gateBosses({ seed: `${guild}:${number}`, avoid: last.map((boss) => boss.monsterId) }, content);
        assert.equal(new Set(week.map((boss) => boss.monsterId)).size, 7);
        assert.deepEqual(week.slice(0, 6).map(kindOf).sort(), wanted);
        week.forEach((boss, day) => assert.ok(day === 0 || family(boss) !== family(week[day - 1]), JSON.stringify(week)));
        assert.ok(week.every((boss) => !last.some((other) => other.monsterId === boss.monsterId)));
        // Nor two Nemezis of one kind in turn.
        if (last.length > 0) assert.notEqual(family(week[6]), family(last[6]));
        for (const boss of week) counts[family(boss)] = (counts[family(boss)] ?? 0) + 1;
        bosses += week.length;
        last = week;
      }
    }
    // Over a year about a third are spirits, and no other kind makes half:
    // nor all the animals the Łowca's line hits harder together.
    assert.ok(counts.spirit / bosses > 0.25 && counts.spirit / bosses < 0.36, JSON.stringify(counts));
    assert.ok((counts.beast + counts.bird + counts.snake) / bosses < 0.45, JSON.stringify(counts));
    for (const [kind, count] of Object.entries(counts)) if (kind !== 'spirit') assert.ok(count / bosses < 0.25, JSON.stringify([kind, counts]));
  });

  test('the creatures beside the elites have a picture and live in the places they come from', () => {
    const { days, week } = gatePool(content);
    assert.ok(rules.pool.creatures.every((id) => days.some((one) => one.monsterId === id)));
    for (const { monsterId, areaIds } of [...days, ...week]) {
      assert.ok(areaIds.length > 0, monsterId);
      assert.ok(existsSync(new URL(`../src/client/art/monsters/${monsterId}.png`, import.meta.url)), monsterId);
    }
  });

  test('each boss of the day takes more than the one before, the boss of the week the most', () => {
    const attacks = [...rules.days, rules.week].map((boss) => boss.attacks);
    assert.deepEqual(attacks, [...attacks].sort((a, b) => a - b));
    assert.ok(rules.week.attacks >= 1.05 * rules.days.at(-1).attacks);
  });

  // The author, 23.12.2026: „trzeba tak ustawić żeby było po co bić w sensie
  // zbić go rzeczywiście” (tools/guild-gate-sim.mjs, on the strengths, the
  // podcięcia and the attacks of the live game's guilds).
  test('a boss falls only when most of the members counted attack it, and then it does', () => {
    const falls = (stage, most, size = 20) => gateFalls({ size, stage, tactics: 1.25, most, tries: 200 }, content);
    const stages = rules.days.map((_, index) => index + 1);
    // Since 24.12.2026 (the author: „w bramie wypraw bossy padają jak muchy
    // dalej”) half of them, or six of ten, are not enough on any day, and
    // since 27.12.2026 („zdecydowanie za szybko padają te Bestie”, `moreHp`)
    // eight of ten seldom are.
    for (const stage of stages) {
      assert.ok(falls(stage, 0.5) < 0.05, `${stage}: ${falls(stage, 0.5)}`);
      assert.ok(falls(stage, 0.6) < 0.1, `${stage}: ${falls(stage, 0.6)}`);
      assert.ok(falls(stage, 0.8) < 0.3, `${stage}: ${falls(stage, 0.8)}`);
      assert.ok(falls(stage, 0.9) > 0.15, `${stage}: ${falls(stage, 0.9)}`);
      assert.ok(falls(stage, 1) > 0.85, `${stage}: ${falls(stage, 1)}`);
    }
    // The boss of the week asks for nearly all of them, but still can be
    // beaten: with a fifth more HP instead of a tenth not even by all.
    assert.ok(falls(7, 0.8) < 0.1, `${falls(7, 0.8)}`);
    assert.ok(falls(7, 1) > 0.45, `${falls(7, 1)}`);
    // The same part of a guild of any size, two or three of three included.
    for (const size of [3, 5, 10, 35]) for (const stage of [1, 3, 6, 7]) {
      const part = gateNeeded({ size, stage, tactics: 1.25 }, content);
      assert.ok(part !== null && part > 0.5, `${size}, ${stage}: ${part}`);
    }
  });

  test('a guild that plays beats all six and meets the boss of the week, one where few attack does not', () => {
    const rows = Object.fromEntries(simulateGate({ sizes: [20], weeks: 80 }, content).map((row) => [row.kind, row]));
    // An active guild fells some of them on their day and the rest on the
    // next, one that plays together more than half on their day.
    assert.ok(rows.aktywna.onDay > 0.08 && rows.aktywna.open > 0.85, JSON.stringify(rows.aktywna));
    assert.ok(rows.zgrana.onDay > 0.45 && rows.zgrana.open > 0.97 && rows.zgrana.weekly > 0.12, JSON.stringify(rows.zgrana));
    assert.ok(rows.zgrana.weekly > rows.aktywna.weekly && rows.aktywna.weekly >= rows.zwykła.weekly, JSON.stringify(rows));
    assert.ok(rows.luźna.onDay < 0.1, JSON.stringify(rows.luźna));
    // Most of those who come in the day come before it falls.
    assert.ok(rows.aktywna.could > 0.9 && rows.zgrana.could > 0.8, JSON.stringify(rows));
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
    // The week the bosses come in: the days before the start are out.
    const from = (starts, day, fallen = [], waits = true) => gateStates({ day, fallen, starts }, kinds(waits));
    assert.deepEqual(from(2, 2), ['out', 'out', 'today', 'ahead', 'ahead', 'ahead', 'ahead']);
    assert.deepEqual(from(2, 4, [3]), ['out', 'out', 'fallen', 'late', 'today', 'ahead', 'ahead']);
    assert.equal(from(2, 6, [3, 4, 5, 6]).at(-1), 'today');
    assert.equal(from(2, 6, [3, 4, 5, 6], false).at(-1), 'today');
    assert.equal(from(5, 6, [6]).at(-1), 'today');
    assert.deepEqual(from(6, 6), Array.from({ length: 7 }, () => 'out'));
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
    const usual = (count) => gateMaxHp({ stage: 1, level: 60, strengths: Array.from({ length: count }, () => 1) }, content);
    assert.equal(usual(6), Math.round(6 * gateTuning(1, content).attacks * gateTypical(60, content) * gateHpGrowth(6, content)));
    assert.ok(Math.abs(usual(30) - 3 * usual(10)) <= 2);
  });

  const everyStage = Array.from({ length: gateStages(content) }, (_, index) => index + 1);
  // Members as strong as the live game's (its quartiles), a very weak one
  // and a usual one, in turn.
  const MEASURED = [0.92, 1.4, 2.31, 0.1, 1];
  const counted = (size) => Array.from({ length: size }, (_, index) => gateStrength(MEASURED[index % MEASURED.length], [], content));

  test('from fullCrew members counted on the bar grows by the classes of the day and the podcięcia in whole, for fewer by less', () => {
    // On 27.12.2026 a day's boss fell once 24 of a guild's 33 members had
    // struck it and Nemezis after 22 of 35, so both got a plain percent more.
    const { fullCrew, moreHp } = rules;
    assert.deepEqual(moreHp, { crew: 10, day: 1.1, week: 1.1 });
    for (const size of [2, 3, 4, 5, 10, 20, 35]) for (const stage of everyStage) for (const level of [8, 60, 250, 600]) {
      const strengths = counted(size);
      const more = 1 + ((stage === 7 ? moreHp.week : moreHp.day) - 1) * Math.min(1, (size - 1) / (moreHp.crew - 1));
      const growth = (1 + (strikeHpGrowth(content) - 1) * Math.min(1, (size - 1) / (fullCrew - 1))) * more;
      assert.equal(gateMaxHp({ stage, level, strengths }, content), grown(stage, level, strengths, growth), `${size} members, stage ${stage}, level ${level}`);
    }
  });

  // A podcięcie strengthens only the Cios of another player's member
  // (strikePower), so no attack of a member counted alone ever has it, and
  // the few of a guild of two or three have it less often than a big one's.
  test('one member counted: the bar holds the stage\'s attacks of its own alone, fewer than it has in a day', () => {
    for (const stage of everyStage) for (const level of [8, 60, 250, 600]) for (const measured of MEASURED) {
      const strengths = [gateStrength(measured, [], content)];
      assert.equal(gateMaxHp({ stage, level, strengths }, content), grown(stage, level, strengths, 1), `stage ${stage}, level ${level}, strength ${measured}`);
    }
    for (const stage of everyStage) assert.ok(gateTuning(stage, content).attacks < rules.attacksPerDay, `stage ${stage}`);
  });

  // Two members have six plain attacks a day: played well (one podcięcie,
  // then the other's three Ciosy with it, 0.5 + 3 × 1.6 + 2), 7.3 of them.
  test('a guild of two can fell every boss with its own attacks, without a class of the day and the rally', () => {
    const { undercut } = content.guilds;
    const best = undercut.power + undercut.uses * undercut.bonus + 2;
    for (const stage of everyStage) assert.ok(2 * gateTuning(stage, content).attacks * gateHpGrowth(2, content, stage) < best, `stage ${stage}`);
  });

  // The same in play (tools/guild-gate-sim.mjs: a guild of one as strong as
  // the live game's members, 2.9 attacks a day and no rally). With the
  // podcięcia's part the boss fell on its day in 0.89 of the tries on Monday,
  // 0.45 on Saturday and 0.47 on Sunday.
  test('a member counted alone fells the boss of each day and the Nemezis with its own attacks, without the rally', () => {
    const falls = (stage) => gateFalls({ size: 1, stage, tactics: 1, most: 1, tries: 200 }, content);
    for (const stage of everyStage.slice(0, -1)) assert.ok(falls(stage) > 0.88, `${stage}: ${falls(stage)}`);
    assert.ok(falls(everyStage.at(-1)) > 0.78, `${falls(everyStage.at(-1))}`);
  });

  test('the Bestia, the Podbój and the route of minutes keep both growths, for one member too', () => {
    const { classDay, undercut, beast, conquest, expedition } = content.guilds;
    const both = classDay.hp * undercut.hp;
    assert.equal(strikeHpGrowth(content), both);
    for (const level of [8, 60, 250]) {
      const typical = beastAttackDamage(level, content);
      assert.equal(guildBeast({ seed: 'a', levels: [level] }, content).maxHp, Math.round(beast.memberAttacks * typical * both));
      for (const kind of conquest.kinds) assert.equal(conquestGuardianHp({ members: 1, level, kind }, content), Math.round(kind.attacks * typical * both), kind.id);
      const { guardians } = guildExpedition({ levels: [level] }, content);
      assert.equal(expeditionGuardian({ stage: 1, level, members: 1, guardians }, content).maxHp, Math.round(expedition.guardians[0].attacks * typical * both));
    }
  });

  test('a member far below the others\' level takes off as much of the bar as one of theirs', () => {
    const [{ monsterId, areaId }] = gateBosses({ seed: 'levels' }, content);
    const maxHp = gateMaxHp({ stage: 1, level: 150, strengths: Array.from({ length: 40 }, () => 1) }, content);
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

  test('the last HP of every boss falls to the weakest blow, also of one that heals, drains or rises (24.12.2026)', () => {
    const { days, week } = gatePool(content);
    const bare = { ...playerOf('realistic', 'warrior', 50, content).character, points: {}, skills: {}, evolution: null };
    const attack = (boss, seed) => gateFight({ character: bare, equipped: [], name: 'Nowa', boss: { ...boss, level: 50 }, seed: `${boss.monsterId}:${seed}` }, content).damage;
    for (const { monsterId, areaIds } of [...days, ...week]) {
      for (let seed = 0; seed < 8; seed += 1) assert.equal(attack({ monsterId, areaId: areaIds[0], hp: 1, maxHp: 100000 }, seed), 1, monsterId);
    }
    // Nor does one that heals keep more of a bar half gone than of a full one.
    for (const { monsterId, areaIds } of [...days, ...week].filter((one) => ['heartwood', 'rainbow', 'twardowski'].includes(one.monsterId))) {
      for (let seed = 0; seed < 8; seed += 1) {
        const [full, half] = [1e9, 5e8].map((hp) => attack({ monsterId, areaId: areaIds[0], hp, maxHp: 1e9 }, seed));
        assert.equal(half, full, monsterId);
      }
    }
  });

  test('the chests: gold and pieces each day, now and then an item from epic to mythic, on Sunday surely one from legendary to divine', () => {
    const boss = { monsterId: 'x', areaId: content.areas[3].id };
    for (const level of [10, 60, 250]) {
      const open = (stage, seed) => gateChest({ stage, level, classId: 'mage', classLevel: level, boss, seed }, content);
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
  // A chest by the number it is written down under: 11 to 17 a boss's, 1 to
  // 7 a guardian's of the route before them.
  const claim = (login, stage) => as(login, 'POST', '/api/guild/expedition/claim', { week, stage });
  const dot = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.todo.expedition;
  const guildId = async () => (await first("SELECT id FROM guilds WHERE tag = 'SF'")).id;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const seen = (name) => run('UPDATE characters SET seen_at = ? WHERE name = ?', now, name);
  // A boss brought down to its last HP, so the next attack fells it.
  const weaken = (stage) => run('UPDATE guild_expedition_guardians SET hp = 1 WHERE stage = ? AND hp > 0', GATE_STAGE + stage);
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
    // What a win gives in one line, also for the bosses to come.
    assert.match(gate.bosses[0].prize, new RegExp(`^Za wygraną zgarniesz: 470 złota, ${rules.days[0].pieces} materiałów, przedmiot epicki–mityczny \\(15% szans\\)\\.$`));
    assert.match(gate.bosses[6].prize, /10 lepszych materiałów, przedmiot legendarny–boski, zioła, mikstury albo jedzenie \(60% szans\)\.$/);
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
    const alone = await first('SELECT max_hp, strengths, members, level FROM guild_expedition_guardians WHERE stage = 11');
    assert.equal(alone.members, 1);
    assert.deepEqual(JSON.parse(alone.strengths).map(([id]) => id), [await idOf('Łowczyni')]);
    // The one counted has its own attacks alone (gateHpGrowth).
    const [[own, measured]] = JSON.parse(alone.strengths);
    assert.equal(alone.max_hp, grown(1, alone.level, [gateStrength(measured, [], content)], 1));
    now = noon(1);
    await seen('Tropiciel');
    await view('lowczyni');
    const both = await first('SELECT max_hp, strengths, members, level FROM guild_expedition_guardians WHERE stage = 12');
    assert.equal(both.members, 2);
    assert.ok(both.max_hp > alone.max_hp, `${both.max_hp} ${alone.max_hp}`);
    // For two a part of the bonuses.
    const strengths = JSON.parse(both.strengths).map(([id, strength]) => gateStrength(strength, id === own ? [measured] : [], content));
    assert.equal(both.max_hp, grown(2, both.level, strengths, gateHpGrowth(strengths.length, content)));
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
    // „Ataki” say how much damage each dealt.
    assert.equal(third.data.contribution[0].damage, (await first('SELECT SUM(damage) AS n FROM guild_expedition_hits')).n);
    assert.equal(third.data.gate.bosses[0].undercuts.waiting.length, 1);
    assert.equal((await attack('lowczyni')).status, 409);
    assert.equal(await dot('lowczyni'), false);
    assert.equal(await dot('tropiciel'), true);
    now = noon(1);
    assert.equal((await view('lowczyni')).attacks.left, 3);
  });

  test('a fallen boss gives the same chest to every member then, also without an attack, once', async () => {
    const fallen = await fell('lowczyni', 1);
    assert.equal(fallen.gate.bosses[0].state, 'fallen');
    assert.equal(fallen.gate.bosses[0].fallenBy, 'Łowczyni');
    assert.equal(fallen.gate.bosses[0].prize, undefined);
    assert.deepEqual(fallen.chests.map((chest) => chest.boss), [1]);
    assert.equal(await dot('tropiciel'), true);
    // One who joins after the fall gets none of it.
    now += 60000;
    await player('nowa', 'Nowa', 30);
    await join('nowa', 'Nowa');
    assert.deepEqual((await view('nowa')).chests, []);
    const own = await claim('lowczyni', 11);
    assert.equal(own.status, 200, JSON.stringify(own.data).slice(0, 300));
    assert.equal(own.data.chest.gold, gateChestPlan({ stage: 1, level: 40, classLevel: 40 }, content).gold);
    assert.equal(own.data.chest.materials.reduce((sum, one) => sum + one.count, 0), rules.days[0].pieces);
    const absent = await claim('tropiciel', 11);
    assert.equal(absent.data.chest.gold, gateChestPlan({ stage: 1, level: 50, classLevel: 50 }, content).gold);
    assert.equal(absent.data.chest.materials.reduce((sum, one) => sum + one.count, 0), rules.days[0].pieces);
    assert.equal((await claim('tropiciel', 11)).status, 409);
    assert.equal((await claim('nowa', 11)).status, 404);
    // The Kronika's line.
    assert.match((await first("SELECT text FROM chat_messages WHERE chronicle LIKE '%gateFell%'")).text, /^Boss Bramy pokonany: .*Łowczyni\.$/);
  });

  test('who left the guild keeps the chest of a boss it attacked, and opens one a stage in a week', async () => {
    await fell('tropiciel', 1);
    await as('tropiciel', 'POST', '/api/guild/leave');
    assert.deepEqual((await view('tropiciel')).chests.map((chest) => chest.boss), [1]);
    assert.deepEqual((await view('tropiciel')).gate.bosses, []);
    assert.equal((await claim('tropiciel', 11)).status, 200);
  });

  test('who changes guilds in a week opens one chest a stage, though the bosses of both fell', async () => {
    await fell('tropiciel', 1);
    await as('tropiciel', 'POST', '/api/guild/leave');
    now += 60000;
    await player('wilczyca', 'Wilczyca', 45);
    await as('wilczyca', 'POST', '/api/guild/found', { name: 'Wataha', tag: 'WA' });
    await as('wilczyca', 'POST', '/api/guild/invite', { name: 'Tropiciel' });
    const [{ guildId: other }] = (await as('tropiciel', 'GET', '/api/guild')).data.invites;
    assert.equal((await as('tropiciel', 'POST', '/api/guild/accept', { guildId: other })).status, 200);
    now += 60000;
    await fell('wilczyca', 1);
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_expedition_guardians WHERE stage = 11 AND hp <= 0')).n, 2);
    assert.deepEqual((await view('tropiciel')).chests.map((chest) => chest.boss), [1]);
    assert.equal((await claim('tropiciel', 11)).status, 200);
    assert.deepEqual((await view('tropiciel')).chests, []);
    assert.equal((await claim('tropiciel', 11)).status, 409);
  });

  // The chests opened by the code before 0.8.64, as it wrote them: half of
  // the gold and the materials to who had not attacked the boss.
  describe('the other half of a chest opened before', () => {
    const openedBefore = (name, stage) =>
      run(
        `INSERT INTO guild_expedition_chests (character_id, week, stage, guardian_id, claimed_at)
         SELECT c.id, e.week, g.stage, g.id, ? FROM characters c, guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE c.name = ? AND g.stage = ?`,
        now,
        name,
        GATE_STAGE + stage,
      );
    const goldOf = async (name) => (await first('SELECT gold FROM characters WHERE name = ?', name)).gold;
    const plan = (stage) => gateChestPlan({ stage, level: 50, classLevel: 50 }, content);

    test('waits in the Brama and is given once: the gold and the pieces the half left out', async () => {
      const { gate } = await fell('lowczyni', 1);
      await openedBefore('Tropiciel', 1);
      const [chest, ...rest] = (await view('tropiciel')).chests;
      assert.deepEqual(rest, []);
      assert.deepEqual([chest.boss, chest.stage, chest.gate, chest.half], [1, 11, true, true]);
      assert.equal(chest.title, `Druga połowa: Poniedziałek, ${gate.bosses[0].name}`);
      assert.equal(await dot('tropiciel'), true);
      const before = await goldOf('Tropiciel');
      const { status, data } = await claim('tropiciel', 11);
      assert.equal(status, 200, JSON.stringify(data).slice(0, 300));
      const { gold } = plan(1);
      // The old half: the gold rounded, the pieces up.
      assert.equal(data.chest.gold, gold - Math.round(gold / 2));
      assert.equal(await goldOf('Tropiciel'), before + data.chest.gold);
      assert.equal(data.chest.materials.reduce((sum, one) => sum + one.count, 0), rules.days[0].pieces - Math.ceil(rules.days[0].pieces / 2));
      assert.deepEqual([data.chest.item, data.chest.goods], [null, []]);
      assert.deepEqual(data.chests, []);
      assert.equal((await claim('tropiciel', 11)).status, 409);
      assert.equal(await goldOf('Tropiciel'), before + data.chest.gold);
    });

    test('of a Nemezis too: gold and better pieces, no item and no supplies', () => {
      const boss = { monsterId: 'x', areaId: content.areas[3].id };
      for (const level of [13, 50, 301]) for (let stage = 1; stage <= 7; stage += 1) {
        const whole = gateChestPlan({ stage, level, classLevel: level }, content);
        const half = gateOtherHalf({ stage, level, classLevel: level, boss, seed: 'a' }, content);
        assert.equal(half.gold + Math.round(whole.gold / 2), whole.gold);
        assert.equal(pieces(half.materials) + Math.ceil(whole.pieces / 2) + Math.ceil(whole.fine / 2), whole.pieces + whole.fine);
        assert.deepEqual([half.item, half.goods], [null, { herbs: {}, pantry: {}, potions: {} }]);
      }
    });

    test('two taps at once give one', async () => {
      await fell('lowczyni', 1);
      await openedBefore('Tropiciel', 1);
      const before = await goldOf('Tropiciel');
      const taps = await Promise.all([claim('tropiciel', 11), claim('tropiciel', 11), claim('tropiciel', 11)]);
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409, 409]);
      assert.equal(await goldOf('Tropiciel'), before + taps.find((one) => one.status === 200).data.chest.gold);
    });

    test('nothing to who attacked the boss, and nothing after an opening of now', async () => {
      await fell('lowczyni', 1);
      await openedBefore('Łowczyni', 1);
      assert.deepEqual((await view('lowczyni')).chests, []);
      assert.equal((await claim('lowczyni', 11)).status, 409);
      assert.equal((await claim('tropiciel', 11)).status, 200);
      assert.equal((await first('SELECT whole FROM guild_expedition_chests WHERE character_id = ?', await idOf('Tropiciel'))).whole, 1);
      assert.deepEqual((await view('tropiciel')).chests, []);
      assert.equal((await claim('tropiciel', 11)).status, 409);
    });

    test('until the end of the next week, also outside the guild, and then no more', async () => {
      await fell('lowczyni', 1);
      await openedBefore('Tropiciel', 1);
      await as('tropiciel', 'POST', '/api/guild/leave');
      assert.deepEqual((await view('tropiciel')).chests.map((chest) => [chest.boss, chest.half]), [[1, true]]);
      now = noon(13);
      const [late] = (await view('tropiciel')).chests;
      assert.equal(late.until, monday + 14 * DAY);
      assert.match(late.title, /^Druga połowa: Poniedziałek, .*, zeszły tydzień$/);
      now = noon(14);
      assert.deepEqual((await view('tropiciel')).chests, []);
      assert.equal((await claim('tropiciel', 11)).status, 409);
    });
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
    const weekly = await fell('tropiciel', 7);
    assert.equal(weekly.attack.last, true);
    assert.equal(weekly.gate.bosses[6].state, 'fallen');
    const chest = (await claim('tropiciel', 17)).data.chest;
    assert.ok(rarityIndex(chest.item.rarity) >= rarityIndex('legendary'));
    // The Sława: 20 a boss of the day and 70 for the boss of the week.
    assert.match((await first("SELECT text FROM chat_messages WHERE chronicle LIKE '%gateLast%'")).text, /^Nemezis pokonane: .*! Ostatni cios: Tropiciel\.$/);
    assert.equal(weekly.chests.find((one) => one.boss === 7).title.split(':')[0], 'Nemezis');
    const fame = content.guilds.fame.expedition;
    const { rows } = (await as('lowczyni', 'GET', '/api/ranking/guilds?period=week')).data;
    assert.equal(rows.find((one) => one.tag === 'SF').fame, 6 * fame.perGuardian + fame.bossOfWeek);
    // Last week's chests open until the end of the next one.
    now = noon(9);
    assert.deepEqual((await view('lowczyni')).chests.map((one) => one.boss), [1, 2, 3, 4, 5, 6, 7]);
    now = noon(15);
    assert.deepEqual((await view('lowczyni')).chests, []);
  });

  test('the Nemezis leaves an item to every member; a chest with one waits while the bag is full', async () => {
    for (let stage = 1; stage <= 6; stage += 1) {
      now = noon(stage - 1);
      await fell('lowczyni', stage);
    }
    now = noon(6);
    await fell('lowczyni', 7);
    // The Nemezis's item is sure also for one who attacked none of them.
    const absent = (await claim('tropiciel', 17)).data.chest;
    assert.ok(rarityIndex(absent.item.rarity) >= rarityIndex('legendary'), absent.item.rarity);
    assert.equal(absent.gold, gateChestPlan({ stage: 7, level: 50, classLevel: 50 }, content).gold);
    const item = JSON.stringify(generateItem({ baseId: 'ring', level: 1 }, createRng('pełno'), content));
    const id = await idOf('Łowczyni');
    await (await db()).batch(await Promise.all(Array.from({ length: 200 }, async () => (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(id, item, now))));
    const refused = await claim('lowczyni', 17);
    assert.equal(refused.status, 409);
    await run('DELETE FROM items WHERE character_id = ? AND slot IS NULL', id);
    assert.equal((await claim('lowczyni', 17)).status, 200);
  });

  // The week the bosses come to the game in (the author, 22.12.2026: „ma
  // wejść od razu - zostać zresetowana i ustawiona normalnie na dzisiaj”):
  // a guild in the middle of the Wyprawa's route, its rows as that route
  // wrote them. The first guardian fell on Monday, the second stands with
  // the character's two attacks of today on it; last week's seventh fell
  // too. Neither chest is opened yet.
  const lastWeek = '2026-12-21';
  async function oldRoute(day) {
    const id = await guildId();
    const own = await idOf('Łowczyni');
    const route = guildExpedition({ levels: [40, 50] }, content);
    const add = async (key, stage, at, fallen) => {
      await run('INSERT OR IGNORE INTO guild_expeditions (guild_id, week, land_id, level, guardians, active, counted, created_at) VALUES (?, ?, ?, ?, ?, 2, ?, ?)', id, key, route.landId, route.level, JSON.stringify(route.guardians), '[]', at);
      await run('INSERT INTO guild_expedition_minutes (guild_id, week, character_id, minutes, updated_at) VALUES (?, ?, ?, 700, ?) ON CONFLICT DO NOTHING', id, key, own, at);
      const { monsterId, areaId } = route.guardians[stage - 1];
      await run(
        `INSERT INTO guild_expedition_guardians (expedition_id, stage, monster_id, area_id, level, members, need, max_hp, hp, created_at, fallen_at, fallen_by)
         SELECT id, ?, ?, ?, ?, 2, 300, 9000, ?, ?, ?, ? FROM guild_expeditions WHERE guild_id = ? AND week = ?`,
        stage,
        monsterId,
        areaId,
        route.level + stage - 1,
        fallen ? 0 : 9000,
        at,
        fallen ? at : null,
        fallen ? own : null,
        id,
        key,
      );
      return (await first('SELECT MAX(id) AS id FROM guild_expedition_guardians')).id;
    };
    await add(lastWeek, 7, monday - 2 * DAY, true);
    await add(week, 1, monday + 3600000, true);
    const standing = await add(week, 2, monday + 7200000, false);
    const today = questPeriod('daily', noon(day), content).key;
    for (let hit = 0; hit < 2; hit += 1) await run('INSERT INTO guild_expedition_hits (guardian_id, character_id, day, damage, created_at) VALUES (?, ?, ?, 500, ?)', standing, own, today, noon(day) - 3600000);
    return route;
  }
  const states = (data) => data.gate.bosses.map((boss) => boss.state);

  test('started on a Wednesday: the route ends at once, Wednesday\'s boss stands with three attacks, the days before are out and the Nemezis still comes', async () => {
    const route = await oldRoute(2);
    now = noon(2);
    await seen('Łowczyni');
    await seen('Tropiciel');
    const start = await view('lowczyni');
    assert.equal(start.gate.starts, 2);
    assert.deepEqual(states(start), ['out', 'out', 'today', 'ahead', 'ahead', 'ahead', 'ahead']);
    assert.deepEqual(start.attacks, { left: 3, perDay: 3 });
    // The measure of both members works on the first day.
    const boss = await first('SELECT members, max_hp, hp, strengths FROM guild_expedition_guardians WHERE stage = 13');
    assert.deepEqual([boss.members, JSON.parse(boss.strengths).length, boss.hp], [2, 2, boss.max_hp]);
    assert.equal(await dot('tropiciel'), true);
    // What was won stays: both chests, once each, as the route gave them.
    assert.deepEqual(start.chests.map((chest) => [chest.week, chest.stage, chest.gate ?? false]), [[lastWeek, 7, false], [week, 1, false]]);
    const old = await claim('lowczyni', 1);
    assert.equal(old.status, 200, JSON.stringify(old.data).slice(0, 300));
    const gold = expeditionChest({ stage: 1, level: 40, classId: 'warrior', classLevel: 40, wornSlots: [], guardian: { ...route.guardians[0], level: route.level }, seed: 'x' }, content).gold;
    assert.equal(old.data.chest.gold, gold);
    const last = await as('lowczyni', 'POST', '/api/guild/expedition/claim', { week: lastWeek, stage: 7 });
    assert.equal(last.status, 200, JSON.stringify(last.data).slice(0, 300));
    // The guardian that stood is gone, with the days that are out.
    assert.equal((await attack('lowczyni', { stage: 2 })).data.error.code, 'no_boss');
    assert.equal((await attack('lowczyni')).data.attack.stage, 3);
    // No minutes go anywhere any more.
    assert.equal((await first('SELECT SUM(minutes) AS n FROM guild_expedition_minutes WHERE week = ?', week)).n, 700);
    for (const stage of [3, 4, 5, 6]) {
      now = noon(stage - 1);
      const fallen = await fell('tropiciel', stage);
      assert.equal(fallen.gate.bosses[6].state, 'ahead');
    }
    now = noon(6);
    assert.deepEqual(states(await view('lowczyni')), ['out', 'out', 'fallen', 'fallen', 'fallen', 'fallen', 'today']);
    await fell('lowczyni', 7);
    // Its chest of Wednesday, whose number the route's third guardian had.
    assert.equal((await claim('tropiciel', 13)).status, 200);
    // The Sława: the route's guardian, four bosses and the Nemezis.
    const fame = content.guilds.fame.expedition;
    const { rows } = (await as('lowczyni', 'GET', '/api/ranking/guilds?period=week')).data;
    assert.equal(rows.find((one) => one.tag === 'SF').fame, 5 * fame.perGuardian + fame.bossOfWeek);
    // The next week is whole.
    now = noon(8);
    const next = await view('lowczyni');
    assert.equal(next.gate.starts, 0);
    assert.deepEqual(states(next).slice(0, 3), ['late', 'today', 'ahead']);
  });

  test('a guild that looks later in that week starts on the same day as the first one', async () => {
    now = noon(2);
    await view('lowczyni');
    await as('tropiciel', 'POST', '/api/guild/leave');
    await as('tropiciel', 'POST', '/api/guild/found', { name: 'Wataha', tag: 'WT' });
    now = noon(3);
    const later = await view('tropiciel');
    assert.equal(later.gate.starts, 2);
    assert.deepEqual(states(later).slice(0, 5), ['out', 'out', 'late', 'today', 'ahead']);
  });

  test('started on a Saturday: its boss, then the Nemezis on Sunday', async () => {
    await oldRoute(5);
    now = noon(5);
    assert.deepEqual(states(await view('lowczyni')), ['out', 'out', 'out', 'out', 'out', 'today', 'ahead']);
    await fell('lowczyni', 6);
    now = noon(6);
    assert.deepEqual(states(await view('lowczyni')), ['out', 'out', 'out', 'out', 'out', 'fallen', 'today']);
  });

  test('started on a Sunday: no boss and no Nemezis that day, the chests won wait, and the week begins on Monday', async () => {
    await oldRoute(6);
    now = noon(6);
    const sunday = await view('lowczyni');
    assert.deepEqual(states(sunday), Array.from({ length: 7 }, () => 'out'));
    assert.equal((await attack('lowczyni')).data.error.code, 'no_boss');
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_expedition_guardians WHERE stage > 10')).n, 0);
    // Only the chests light the dot.
    assert.equal(await dot('lowczyni'), true);
    assert.equal(await dot('tropiciel'), false);
    now = noon(7);
    const monday2 = await view('lowczyni');
    assert.equal(monday2.gate.starts, 0);
    assert.deepEqual(states(monday2), ['today', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead']);
    // This week's chest of the route waits through the next one, last week's no more.
    assert.deepEqual(monday2.chests.map((chest) => [chest.week, chest.stage]), [[week, 1]]);
  });
});

describe('the Brama before the bosses', () => {
  const { call, signUp } = useServer();
  test('without GUILD_GATE the route of minutes goes on', async () => {
    const { cookie } = await signUp('lowczyni');
    await call('POST', '/api/character', { cookie, body: { name: 'Łowczyni', classId: 'warrior', appearance: 'female' } });
    const answer = await call('GET', '/api/guild/expedition', { cookie });
    assert.equal(answer.data.gate, undefined);
  });
});
