// The leagues of the Arena's three week tables (src/engine/arena-leagues.js,
// src/server/arena-leagues.js; DECISIONS.md, „Węższe ligi na Arenie, także
// w drużynach i kartach”): in the engine, leagues as narrow as the players
// allow on thin and crowded tables, only ever cut further as players come,
// their places, levels and shares; through the API, the same for the duels,
// the teams and the cards: the leagues set from the week before and shown
// before the first fight, a character's league kept through a new level and
// new players, a crowded league cut into narrower ones, the week closed by
// its leagues and the reward claimed at its league's share, also of the
// weeks frozen before.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { arenaReward, arenaWeek, cardArenaReward, createRng, cutLeagues, leagueLevels, leagueOf, leaguePlaces, leagueShare, teamArenaReward } from '../src/engine/index.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { leagues } = content.settlement.arena;
const DAY = 24 * 60 * 60 * 1000;
// `count` characters at each of the levels: { 45: 20, 55: 8 }.
const crowd = (counts) => Object.entries(counts).flatMap(([level, count]) => Array.from({ length: count }, () => Number(level)));
const sizes = (levels, floors) => floors.map((_, index) => levels.filter((level) => leagueOf(level, floors) === index + 1).length);

describe('the leagues of an Arena week', () => {
  test('its numbers: twelve characters at least, twenty levels, ten in a crowd of 24', () => {
    assert.deepEqual(leagues, { minSize: 12, step: 10, span: 20, crowd: 24, lastShare: 0.25, shareStep: 0.25, shareCurve: 2 });
  });

  test('a crowded table has leagues of twenty levels, and of ten where 24 characters are in them', () => {
    // Fifteen in every ten levels: leagues of twenty levels, as ten hold too
    // few for a league of their own.
    const even = crowd({ 25: 15, 35: 15, 45: 15, 55: 15, 65: 15, 75: 15 });
    assert.deepEqual(cutLeagues(even, content), [61, 41, 1]);
    // A player's own words: „maksymalnie 20 poziomów różnicy, a jak będzie
    // więcej graczy to co 10”.
    const dense = crowd({ 25: 24, 35: 24, 45: 24, 55: 24 });
    assert.deepEqual(cutLeagues(dense, content), [51, 41, 31, 1]);
    // The last level of a ten is in it: 41–60, not 40–59.
    const edges = crowd({ 41: 12, 60: 12, 61: 12, 80: 12 });
    assert.deepEqual(cutLeagues(edges, content), [61, 1]);
  });

  test('where the levels are thin a league takes more of them, until it holds twelve characters', () => {
    // Above 200 one character in every ten levels: one league of them all.
    const thin = crowd({ 45: 14, 65: 14, 205: 1, 215: 1, 225: 1, 235: 1, 245: 1, 255: 1, 265: 1, 275: 1, 285: 1, 295: 1, 305: 1, 405: 1 });
    const floors = cutLeagues(thin, content);
    assert.deepEqual(sizes(thin, floors), [12, 14, 14]);
    assert.ok(leagueOf(205, floors) === 1 && leagueOf(65, floors) === 2);
    // One fewer up there, and they join their nearer neighbour.
    assert.deepEqual(sizes(thin.slice(0, -1), cutLeagues(thin.slice(0, -1), content)), [25, 14]);
  });

  test('a small table is one league', () => {
    for (const levels of [[], [30], crowd({ 30: 12, 200: 11 }), crowd({ 45: 23 })]) assert.deepEqual(cutLeagues(levels, content), [1]);
    assert.deepEqual(cutLeagues(crowd({ 30: 12, 200: 12 }), content).length, 2);
  });

  test('every table: twelve at least in each league, and none wider than twenty levels that could be cut', () => {
    const rng = createRng('leagues');
    for (let round = 0; round < 150; round += 1) {
      const levels = Array.from({ length: rng.int(24, 400) }, () => 25 + Math.floor(330 * rng.next() ** rng.int(1, 3)));
      const floors = cutLeagues(levels, content);
      assert.equal(floors.at(-1), 1);
      floors.forEach((floor, index) => {
        assert.equal(floor % leagues.step, 1);
        assert.ok(index === 0 || floor < floors[index - 1]);
      });
      const held = sizes(levels, floors);
      if (floors.length > 1) assert.ok(held.every((size) => size >= leagues.minSize), `${held}`);
      floors.forEach((_, index) => {
        const mine = levels.filter((level) => leagueOf(level, floors) === index + 1);
        const [low, top] = [Math.min(...mine), Math.max(...mine)].map((level) => Math.ceil(level / leagues.step));
        if ((top - low + 1) * leagues.step <= leagues.span) return;
        for (let ten = low; ten < top; ten += 1) {
          const below = mine.filter((level) => level <= ten * leagues.step).length;
          assert.ok(below < leagues.minSize || mine.length - below < leagues.minSize, `${floors} could be cut at ${ten * leagues.step}`);
        }
      });
    }
  });

  test('as players come a league is only cut further: no bound ever moves', () => {
    const rng = createRng('joining');
    for (let round = 0; round < 20; round += 1) {
      const before = Array.from({ length: rng.int(10, 160) }, () => 25 + Math.floor(300 * rng.next() ** 2));
      let floors = cutLeagues(before, content);
      const first = floors;
      const levels = [];
      let moves = 0;
      for (let n = 0; n < 200; n += 1) {
        levels.push(25 + Math.floor(300 * rng.next() ** 2));
        const next = cutLeagues(levels, content, floors);
        assert.ok(floors.every((floor) => next.includes(floor)));
        if (next.length > floors.length) {
          moves += 1;
          // Each new league has its own twelve characters of this week.
          const held = sizes(levels, next);
          next.forEach((floor, index) => {
            const parent = floors.find((one) => one <= floor);
            const wasCut = next.filter((one) => leagueOf(one, floors) === floors.indexOf(parent) + 1).length > 1;
            if (wasCut) assert.ok(held[index] >= leagues.minSize);
          });
        }
        floors = next;
      }
      assert.ok(first.every((floor) => floors.includes(floor)));
      assert.ok(moves < 25, `${moves} cuts in 200 fights`);
    }
  });

  test('the places in a league go by rating, at equal rating the older character first', () => {
    const rows = [
      { id: 5, level: 45, rating: 1100 },
      { id: 2, level: 60, rating: 1100 },
      { id: 9, level: 41, rating: 1200 },
      { id: 3, level: 61, rating: 900 },
      { id: 4, level: 300, rating: 950 },
    ];
    const places = leaguePlaces(rows, [61, 41, 1]);
    assert.deepEqual([9, 2, 5].map((id) => places.get(id)), [{ league: 2, place: 1 }, { league: 2, place: 2 }, { league: 2, place: 3 }]);
    assert.deepEqual([4, 3].map((id) => places.get(id)), [{ league: 1, place: 1 }, { league: 1, place: 2 }]);
    assert.deepEqual([400, 61, 60, 41, 40, 1].map((level) => leagueOf(level, [61, 41, 1])), [1, 1, 2, 2, 3, 3]);
  });

  test("a league's levels, the last from the Arena's own level and League I without an end", () => {
    assert.deepEqual(
      [1, 2, 3].map((league) => leagueLevels(league, [61, 41, 1], content)),
      [
        { number: 1, from: 61, to: null },
        { number: 2, from: 41, to: 60 },
        { number: 3, from: content.unlocksById.arena.level, to: 40 },
      ],
    );
    assert.deepEqual(leagueLevels(1, [1], content), { number: 1, from: 25, to: null });
  });

  test('the Punkty Systemu fall from the whole in League I to a quarter in the last, slowly at the top', () => {
    const shares = (count) => Array.from({ length: count }, (_, index) => Math.round(1000 * leagueShare(index + 1, count, content)) / 1000);
    assert.deepEqual(shares(1), [1]);
    assert.deepEqual(shares(2), [1, 0.75]);
    assert.deepEqual(shares(3), [1, 0.813, 0.5]);
    assert.deepEqual(shares(4), [1, 0.917, 0.667, 0.25]);
    assert.deepEqual(shares(9), [1, 0.988, 0.953, 0.895, 0.813, 0.707, 0.578, 0.426, 0.25]);
    for (const count of [5, 9, 14, 25]) {
      const down = shares(count);
      assert.ok(down.every((share, index) => index === 0 || share < down[index - 1]));
      assert.deepEqual([down[0], down.at(-1)], [1, 0.25]);
    }
    // The four old leagues of a duels' week frozen before (1707 B).
    assert.deepEqual([1, 2, 3, 4].map((league) => leagueShare(league, null, content)), [1, 0.75, 0.5, 0.25]);
    // In League I each of the three Arenas gives what it gave; in a league
    // below only the Punkty Systemu are fewer.
    for (const place of [1, 2, 3, 10, 40]) {
      for (const reward of [arenaReward, teamArenaReward, cardArenaReward]) {
        const whole = reward(place, 60, content);
        assert.deepEqual(reward(place, 60, content, 1), whole);
        const half = reward(place, 60, content, 0.5);
        assert.deepEqual([half.gold, half.itemRarity], [whole.gold, whole.itemRarity]);
        assert.ok(half.systemPoints < whole.systemPoints && half.systemPoints >= Math.floor(whole.systemPoints / 2));
      }
    }
  });
});

describe('the leagues of the three Arenas through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on', CARDS: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  let ala;
  let bolek;

  async function player(login, name, classId, level) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    const companions = companionsOf({ ...playerOf('realistic', classId, level, content).plan, companions: 1 }, level, 0, content).map((one, n) => ({ ...one, id: `${name}-${n}`, name: `${name} ${n + 1}` }));
    await run('UPDATE characters SET level = ?, class_level = ?, tutorial = NULL, settlement = ? WHERE name = ?', level, level, JSON.stringify({ companions }), name);
    assert.equal((await call('POST', '/api/cards/starter', { cookie })).status, 200);
    return { cookie, id: (await first('SELECT id FROM characters WHERE name = ?', name)).id };
  }

  beforeEach(async () => {
    ala = await player('ligaala', 'Ala', 'warrior', 45);
    bolek = await player('ligabolek', 'Bolek', 'mage', 45);
  });

  // Characters of these levels, set aside on Bolek's account.
  let made = 0;
  async function others(levels) {
    const columns = (await all('PRAGMA table_info(characters)')).map((one) => one.name).filter((name) => name !== 'id');
    const rows = levels.map((level) => [`Inny${(made += 1)}`, level]);
    const taken = { role: "'aside'", name: "json_extract(j.value, '$[0]')", name_key: "lower(json_extract(j.value, '$[0]'))", level: "json_extract(j.value, '$[1]')", class_level: "json_extract(j.value, '$[1]')" };
    await run(`INSERT INTO characters (${columns.join(', ')}) SELECT ${columns.map((column) => taken[column] ?? `c.${column}`).join(', ')} FROM json_each(?) j, characters c WHERE c.id = ?`, JSON.stringify(rows), bolek.id);
    return (await all('SELECT id FROM characters WHERE name IN (SELECT json_extract(value, \'$[0]\') FROM json_each(?)) ORDER BY id', JSON.stringify(rows))).map((one) => one.id);
  }

  const ARENAS = [
    {
      arena: 'duels',
      title: 'the duels',
      ratings: 'arena_ratings',
      weeks: 'arena_weeks',
      path: '/api/settlement/arena',
      reward: arenaReward,
      fight: (who, rivalId) => call('POST', '/api/settlement/arena/fight', { cookie: who.cookie, body: { rivalId } }),
    },
    {
      arena: 'teams',
      title: 'the teams',
      ratings: 'team_arena_ratings',
      weeks: 'team_arena_weeks',
      path: '/api/settlement/arena/teams',
      reward: teamArenaReward,
      fight: (who, rivalId) => call('POST', '/api/settlement/arena/teams/fight', { cookie: who.cookie, body: { rivalId } }),
    },
    {
      arena: 'cards',
      title: 'the cards',
      ratings: 'card_arena_ratings',
      weeks: 'card_arena_weeks',
      path: '/api/cards/arena',
      reward: cardArenaReward,
      fight: async (who, rivalId) => {
        const started = await call('POST', '/api/cards/arena/match', { cookie: who.cookie, body: { rivalId } });
        return started.status === 200 ? call('POST', '/api/cards/arena/surrender', { cookie: who.cookie }) : started;
      },
    },
  ];

  for (const { arena, title, ratings, weeks, path, reward, fight } of ARENAS) {
    const look = async (who) => {
      const seen = await call('GET', path, { cookie: who.cookie });
      assert.equal(seen.status, 200, JSON.stringify(seen.data).slice(0, 300));
      return seen.data.arena;
    };
    // The characters `ids` on the table of `week`, with ratings falling
    // from `from`, at the levels they have now unless `level` is given.
    const onTable = (ids, week, from = 1000, level = null) =>
      run(`INSERT INTO ${ratings} (character_id, rating, season, week, week_level) SELECT value, ? - key, 999999, ?, ? FROM json_each(?)`, from, week, level, JSON.stringify(ids));
    const floorsOf = async (week) => JSON.parse((await first('SELECT floors FROM arena_leagues WHERE arena = ? AND week = ?', arena, week)).floors);

    test(`${title}: the week's leagues stand from its first look to its close`, async () => {
      const now = Date.now();
      const week = arenaWeek(now, content).key;
      const last = arenaWeek(now - 7 * DAY, content).key;
      // The week before: 13 characters at 31–40, 14 at 41–60, 12 above 200.
      const young = await others(crowd({ 35: 13 }));
      const middle = await others(crowd({ 45: 7, 58: 7 }));
      const old = await others(crowd({ 205: 3, 240: 3, 280: 3, 310: 3 }));
      await onTable([...young, ...middle, ...old], last);

      // Before Ala's first fight: the league of her level, empty yet, with
      // its levels, and its rewards.
      const before = await look(ala);
      const floors = await floorsOf(week);
      assert.deepEqual(floors.slice(1), [41, 1]);
      assert.ok(floors[0] > 60 && floors[0] <= 201);
      assert.deepEqual([before.place, before.league], [null, null]);
      assert.deepEqual([before.table.league, before.table.rows, before.table.own], [{ number: 2, from: 41, to: floors[0] - 1 }, [], null]);
      assert.equal(before.rewards.league, 2);
      const share = leagueShare(2, 3, content);
      assert.equal(before.rewards.tiers[0].systemPoints, reward(1, 45, content, share).systemPoints);
      assert.equal(before.rewards.tiers[0].gold, reward(1, 45, content).gold);

      // The week before closed by its leagues, each with its own podium.
      const frozen = await all(`SELECT character_id AS id, league, place FROM ${weeks} WHERE week = ? ORDER BY league, place`, last);
      assert.equal(frozen.length, 39);
      const expected = [old, middle, young].flatMap((ids, index) => ids.map((id, place) => ({ id, league: index + 1, place: place + 1 })));
      assert.deepEqual(frozen, expected);

      // Her fight puts her in that league, at her level of then: neither a
      // new level nor new players move her or its bounds.
      const fought = await fight(ala, before.rivals[0].id);
      assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
      assert.deepEqual([fought.data.arena.league, fought.data.arena.place], [2, 1]);
      await run('UPDATE characters SET level = 230 WHERE id = ?', ala.id);
      const better = await others(crowd({ 50: 5 }));
      await onTable(better, week, 2000);
      await onTable(await others(crowd({ 25: 4, 150: 1, 220: 4 })), week, 2100);
      const after = await look(ala);
      assert.deepEqual([after.league, after.place], [2, 6]);
      assert.deepEqual(after.table.league, before.table.league);
      assert.equal(after.table.rows.filter((one) => one.own).length, 1);
      assert.deepEqual(after.table.rows.map((one) => one.place), after.table.rows.map((_, index) => index + 1));
      assert.deepEqual(await floorsOf(week), floors);
      assert.equal((await first(`SELECT week_level FROM ${ratings} WHERE character_id = ?`, ala.id)).week_level, 45);
      // Her second fight of the week keeps it too.
      assert.equal((await fight(ala, after.rivals[0].id)).data.arena.league, 2);

      // A crowd comes to her league: it is cut in two, and stays so.
      await onTable(await others(crowd({ 44: 24, 56: 24 })), week, 1500);
      const split = await look(ala);
      assert.deepEqual(await floorsOf(week), [floors[0], 51, 41, 1]);
      assert.deepEqual(split.table.league, { number: 3, from: 41, to: 50 });
      assert.equal(split.league, 3);
      assert.ok(split.place > 1 && split.table.rows.length === 30, `${split.table.rows.length}`);

      // The next Monday the week closes by those leagues, and her place
      // brings her league's share, once.
      const { place } = split;
      await run(`UPDATE ${ratings} SET week = ? WHERE week = ?`, '2000-01-03', week);
      await run('UPDATE arena_leagues SET week = ? WHERE arena = ? AND week = ?', '2000-01-03', arena, week);
      const due = (await look(ala)).rewards.due;
      const paid = reward(place, 230, content, leagueShare(3, 4, content));
      assert.deepEqual(due.map(({ week: when, place: at, league, systemPoints, gold }) => [when, at, league, systemPoints, gold]), [['2000-01-03', place, 3, paid.systemPoints, paid.gold]]);
      const purse = () => first('SELECT gold, system_points FROM characters WHERE id = ?', ala.id);
      const had = await purse();
      const claimed = await call('POST', `${path}/claim`, { cookie: ala.cookie, body: { week: '2000-01-03' } });
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
      const has = await purse();
      assert.deepEqual([has.gold - had.gold, has.system_points - had.system_points], [paid.gold, paid.systemPoints]);
      assert.equal((await call('POST', `${path}/claim`, { cookie: ala.cookie, body: { week: '2000-01-03' } })).status, 409);
    });

    test(`${title}: a week under way when the leagues came, and the weeks frozen before`, async () => {
      const now = Date.now();
      const week = arenaWeek(now, content).key;
      const last = arenaWeek(now - 7 * DAY, content).key;
      // The week before is frozen already, by the old rules; some of it have
      // fought in this week too, which has no leagues yet.
      const young = await others(crowd({ 35: 13 }));
      const middle = await others(crowd({ 45: 13 }));
      const old = await others(crowd({ 205: 13 }));
      await onTable([...young, ...middle], week, 1000, null);
      await onTable(old, last);
      await run(`INSERT INTO ${weeks} (character_id, week, place, rating, league) VALUES (?, ?, 2, 1000, ?)`, ala.id, last, arena === 'duels' ? 3 : null);
      const view = await look(ala);
      assert.equal((await floorsOf(week)).length, 3);
      assert.deepEqual(view.table.league.number, 2);
      assert.equal(view.table.rows.length, 13);
      // Its reward: the whole of the one table's, or half in the duels' old
      // League III.
      const [due] = view.rewards.due;
      const paid = reward(2, 45, content, arena === 'duels' ? 0.5 : 1);
      assert.deepEqual([due.week, due.league, due.systemPoints, due.gold], [last, arena === 'duels' ? 3 : null, paid.systemPoints, paid.gold]);
      // Frozen once: nothing of that week moved.
      assert.equal((await first(`SELECT COUNT(*) AS n FROM ${weeks} WHERE week = ?`, last)).n, 1);
    });
  }
});
