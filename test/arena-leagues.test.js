// The leagues of the Arena's three week tables (src/engine/arena-leagues.js,
// src/server/arena-leagues.js; DECISIONS.md, „Węższe ligi na Arenie, także
// w drużynach i kartach” and „Arena i ligi według ewolucji”): in the engine,
// leagues as narrow as the players allow on thin and crowded tables, only ever
// cut further as players come, their places, levels and shares, and those of
// one stage of evolution each, only where enough characters are at it; through
// the API, the same for the duels, the teams and the cards: the leagues set
// from the week before and shown before the first fight, a character's league
// kept through a new level and new players, a crowded league cut into narrower
// ones, the week closed by its leagues and the reward claimed at its league's
// share, also of the weeks frozen before; and for the duels and the teams, over
// Mondays by the tests' clock, a league of one stage, kept through an evolution,
// a stage without a league and the day it gets one, and a week cut by the
// levels alone going on to its end, while the cards never look at the stage.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import englishSettlement from '../data/en/settlement.json' with { type: 'json' };
import { arenaReward, arenaWeek, cardArenaReward, createRng, cutFurther, cutLeagues, leagueLevels, leagueOf, leaguePlaces, leagueShare, leagueWaits, openStages, teamArenaReward } from '../src/engine/index.js';
import { arenaCrowd, crowd } from './helpers/arena-crowd.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { leagues } = content.settlement.arena;
const DAY = 24 * 60 * 60 * 1000;
const sizes = (levels, floors) => floors.map((_, index) => levels.filter((level) => leagueOf(level, floors) === index + 1).length);

describe('the leagues of an Arena week', () => {
  test('its numbers: twelve characters at least, twenty levels, ten in a crowd of 24; ten at a stage of evolution', () => {
    assert.deepEqual(leagues, { minPeople: 10, minSize: 12, step: 10, span: 20, crowd: 24, lastShare: 0.25, shareStep: 0.25, shareCurve: 2 });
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

// The stage of evolution, 4022: 0 before the first, 1 to 5 by the form.
describe('the leagues of an Arena week by the stages of evolution', () => {
  const people = (counts) => new Map(Object.entries(counts).map(([stage, count]) => [Number(stage), count]));
  // Characters at each stage, by level: { 3: { 250: 13 } }.
  const at = (stages) => Object.entries(stages).flatMap(([stage, counts]) => crowd(counts).map((level) => ({ level, stage: Number(stage) })));
  const cut = (rows, counts) => cutFurther(rows, content, openStages(people(counts), content));

  test('a stage has leagues from ten characters with the Arena, fighting or not: nine are too few', () => {
    assert.deepEqual(openStages(people({ 0: 10, 1: 9, 2: 0, 3: 200, 4: 9, 5: 10 }), content), [[5, 1], [3, 1], [0, 1]]);
    assert.deepEqual(openStages(people({ 4: 9 }), content), []);
    assert.deepEqual(openStages(new Map(), content), []);
    // Ten of them, and one fights: a league of its own all the same. Of nine,
    // all may fight.
    assert.deepEqual(cut(at({ 4: { 300: 1 }, 3: { 250: 9 } }), { 4: 10, 3: 9 }), [[4, 1]]);
  });

  test('a league holds one stage, each cut by its levels as a table of its own, the highest stage and levels first', () => {
    const stages = { 3: { 250: 13, 285: 13 }, 2: { 130: 14, 155: 14, 205: 12 }, 1: { 60: 5 }, 0: { 45: 24, 55: 24, 65: 2 } };
    const floors = cut(at(stages), { 3: 60, 2: 90, 1: 40, 0: 200, 4: 5 });
    const own = (stage) => cutLeagues(crowd(stages[stage]), content);
    assert.deepEqual(floors, [3, 2, 1, 0].flatMap((stage) => own(stage).map((floor) => [stage, floor])));
    assert.deepEqual([3, 2, 1, 0].map((stage) => own(stage).length), [2, 3, 1, 2]);
    // By the levels alone the same characters would be mixed.
    assert.equal(leagueOf(60, floors, 1), 6);
    assert.equal(leagueOf(60, floors, 0), 7);
    assert.equal(leagueOf(205, floors, 2), 3);
    assert.equal(leagueOf(250, floors, 3), 2);
    // A level the stage had nobody at: the league that reaches it.
    assert.deepEqual([leagueOf(400, floors, 3), leagueOf(1, floors, 3), leagueOf(400, floors, 0), leagueOf(25, floors, 0)], [1, 2, 7, 8]);
    // The stage of five people has none.
    assert.equal(leagueOf(300, floors, 4), null);
  });

  test('on any table no league mixes stages, each keeps its twelve, and as players come it is only cut further', () => {
    const rng = createRng('stages');
    const anyone = () => ({ level: 25 + Math.floor(330 * rng.next() ** 2), stage: rng.int(0, 4) });
    for (let round = 0; round < 40; round += 1) {
      const counts = Object.fromEntries([0, 1, 2, 3, 4].map((stage) => [stage, rng.int(4, 90)]));
      const before = Array.from({ length: rng.int(0, 300) }, anyone);
      let floors = cut(before, counts);
      const open = [4, 3, 2, 1, 0].filter((stage) => counts[stage] >= leagues.minPeople);
      assert.deepEqual([...new Set(floors.map(([stage]) => stage))], open);
      floors.forEach(([stage], index) => {
        if (floors.filter((one) => one[0] === stage).length === 1) return;
        assert.ok(before.filter((one) => leagueOf(one.level, floors, one.stage) === index + 1).length >= leagues.minSize);
      });
      const rows = [];
      for (let more = 0; more < 6; more += 1) {
        rows.push(...Array.from({ length: 30 }, anyone));
        const next = cutFurther(rows, content, floors);
        assert.ok(floors.every(([stage, floor]) => next.some((one) => one[0] === stage && one[1] === floor)));
        assert.deepEqual([...new Set(next.map(([stage]) => stage))], open);
        floors = next;
      }
      const places = leaguePlaces(rows.map((one, id) => ({ ...one, id, rating: rng.int(900, 1100) })), floors);
      rows.forEach(({ level, stage }, id) => {
        const league = places.get(id)?.league ?? null;
        assert.equal(league === null, !open.includes(stage));
        if (league === null) return;
        const [itsStage, floor] = floors[league - 1];
        assert.equal(itsStage, stage);
        assert.ok(level >= floor && !floors.some((one, index) => index < league - 1 && one[0] === stage && level >= one[1]));
      });
    }
  });

  test('the places in a league go by rating within its stage, and one whose stage has no league has none', () => {
    const rows = [
      { id: 1, level: 250, stage: 3, rating: 1000 },
      { id: 2, level: 250, stage: 2, rating: 1300 },
      { id: 3, level: 260, stage: 3, rating: 1100 },
      { id: 4, level: 300, stage: 4, rating: 1500 },
      { id: 5, level: 290, stage: 3, rating: 900 },
      { id: 6, level: 90, stage: 2, rating: 1300 },
    ];
    const places = leaguePlaces(rows, [[3, 281], [3, 1], [2, 1]]);
    assert.deepEqual(Object.fromEntries(places), { 1: { league: 2, place: 2 }, 2: { league: 3, place: 1 }, 3: { league: 2, place: 1 }, 5: { league: 1, place: 1 }, 6: { league: 3, place: 2 } });
  });

  test("a league's stage and levels: the highest and the lowest of a stage, and its only one without levels", () => {
    const floors = [[4, 1], [3, 261], [3, 221], [3, 1], [1, 1], [0, 61], [0, 1]];
    const own = content.unlocksById.arena.level;
    assert.deepEqual(
      floors.map((_, index) => leagueLevels(index + 1, floors, content)),
      [
        { number: 1, stage: 4, from: null, to: null },
        { number: 2, stage: 3, from: 261, to: null },
        { number: 3, stage: 3, from: 221, to: 260 },
        { number: 4, stage: 3, from: null, to: 220 },
        { number: 5, stage: 1, from: null, to: null },
        { number: 6, stage: 0, from: 61, to: null },
        { number: 7, stage: 0, from: own, to: 60 },
      ],
    );
    assert.deepEqual(leagueLevels(1, [[0, 1]], content), { number: 1, stage: 0, from: null, to: null });
  });

  test('a stage without a league: when it starts and how many are there, in the words for each count', () => {
    const waits = (stage, count, appearance = 'male') => leagueWaits({ stage, people: count, appearance }, content);
    assert.equal(waits(4, 5), 'Liga 4. ewolucji ruszy w poniedziałek po tym, jak dojdzie do niej dziesiąta osoba. Na razie jest Was pięcioro.');
    assert.equal(waits(5, 1), 'Liga 5. ewolucji ruszy w poniedziałek po tym, jak dojdzie do niej dziesiąta osoba. Na razie jesteś tu sam.');
    assert.match(waits(5, 1, 'female'), / Na razie jesteś tu sama\.$/);
    assert.match(waits(0, 2), /^Liga postaci przed ewolucją ruszy .* Na razie jest Was dwoje\.$/);
    assert.deepEqual([3, 4, 6, 7, 8, 9].map((count) => waits(2, count).split(' ').at(-1)), ['troje.', 'czworo.', 'sześcioro.', 'siedmioro.', 'ośmioro.', 'dziewięcioro.']);
    // Enough of them in the middle of the week: from Monday on.
    assert.equal(waits(4, 10), 'W poniedziałek wchodzisz do ligi 4. ewolucji. Jest Was już 10.');
    // The words say the number the leagues go by, and nothing is left unfilled.
    assert.equal(content.settlement.arena.texts.waitsPeople.length, leagues.minPeople - 1);
    for (let count = 1; count <= 12; count += 1) for (const stage of [0, 1, 2, 3, 4, 5]) assert.doesNotMatch(waits(stage, count), /[[\]{}|]|undefined/);
    // And in English.
    const { arena } = content.settlement;
    const english = { ...content, settlement: { ...content.settlement, arena: { ...arena, texts: { ...arena.texts, ...englishSettlement.arena.texts } } } };
    assert.equal(leagueWaits({ stage: 4, people: 5, appearance: 'male' }, english), 'The league of the 4th evolution starts on the Monday after a tenth person reaches it. So far there are five of you.');
    assert.equal(leagueWaits({ stage: 0, people: 1, appearance: 'female' }, english), 'The league of characters before evolution starts on the Monday after a tenth person reaches it. So far you are the only one.');
    assert.equal(leagueWaits({ stage: 2, people: 11, appearance: 'female' }, english), 'On Monday you join the league of the 2nd evolution. There are already 11 of you.');
  });
});

describe('the leagues of the three Arenas through the API', () => {
  const server = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on', CARDS: 'on' });
  const { call } = server;
  const { run, first, all, player, others: made } = arenaCrowd(server);
  // On Bolek's account.
  const others = (levels) => made(bolek, levels);
  let ala;
  let bolek;

  beforeEach(async () => {
    ala = await player('ligaala', 'Ala', 'warrior', 45);
    bolek = await player('ligabolek', 'Bolek', 'mage', 45);
  });

  const ARENAS = [
    {
      arena: 'duels',
      title: 'the duels',
      ratings: 'arena_ratings',
      weeks: 'arena_weeks',
      path: '/api/settlement/arena',
      reward: arenaReward,
      fight: (who, rivalId) => call('POST', '/api/settlement/arena/fight', { cookie: who.cookie, body: { rivalId } }),
      stages: true,
    },
    {
      arena: 'teams',
      title: 'the teams',
      ratings: 'team_arena_ratings',
      weeks: 'team_arena_weeks',
      path: '/api/settlement/arena/teams',
      reward: teamArenaReward,
      fight: (who, rivalId) => call('POST', '/api/settlement/arena/teams/fight', { cookie: who.cookie, body: { rivalId } }),
      stages: true,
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

  for (const { arena, title, ratings, weeks, path, reward, fight, stages = false } of ARENAS) {
    const look = async (who) => {
      const seen = await call('GET', path, { cookie: who.cookie });
      assert.equal(seen.status, 200, JSON.stringify(seen.data).slice(0, 300));
      return seen.data.arena;
    };
    // The characters `ids` on the table of `week`, with ratings falling
    // from `from`, at the levels they have now unless `level` is given.
    const onTable = (ids, week, from = 1000, level = null) =>
      run(`INSERT INTO ${ratings} (character_id, rating, season, week, week_level) SELECT value, ? - key, 999999, ?, ? FROM json_each(?)`, from, week, level, JSON.stringify(ids));
    // Everyone here is before the first evolution: in the duels and the teams
    // that is each league's stage.
    const floorsOf = async (week) => {
      const floors = JSON.parse((await first('SELECT floors FROM arena_leagues WHERE arena = ? AND week = ?', arena, week)).floors);
      if (stages) assert.ok(floors.every(([stage]) => stage === 0));
      return stages ? floors.map(([, floor]) => floor) : floors;
    };
    const named = (league) => (stages ? { stage: 0, ...league } : league);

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
      assert.deepEqual([before.table.league, before.table.rows, before.table.own], [named({ number: 2, from: 41, to: floors[0] - 1 }), [], null]);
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
      assert.deepEqual(split.table.league, named({ number: 3, from: 41, to: 50 }));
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

// 4022, from one Monday to the next by the tests' clock (TEST_CLOCK): the
// duels' and the teams' leagues by stage, and the cards' by the levels alone.
describe('the leagues by the stages of evolution through the API', () => {
  const server = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on', CARDS: 'on', FOURTH_EVOLUTION: 'on', FIFTH_EVOLUTION: 'on', TEST_CLOCK: 'on' });
  const { call } = server;
  const { run, first, all, player, others } = arenaCrowd(server);
  // A form of each stage, of Ala's line and of the crowd's.
  const ALA = [null, 'barbarian', 'berserker', 'horde-slayer', 'ravager', 'unstoppable'];
  const CROWD = [null, 'elementalist', 'archmage', 'elemental-avatar', 'primordial', 'demiurge'];
  const HOUR = DAY / 24;
  const { startsAt } = arenaWeek(Date.now(), content);
  const [WEDNESDAY, MONDAY, AFTER] = [2.5 * DAY, 7 * DAY + 2 * HOUR, 14 * DAY + 2 * HOUR].map((later) => startsAt + later);
  const [LAST, WEEK, NEXT] = [startsAt - 1, WEDNESDAY, MONDAY].map((now) => arenaWeek(now, content).key);
  let ala;
  let bolek;
  beforeEach(async () => {
    ala = await player('stopienala', 'Ala', 'warrior', 130, ALA[2]);
    bolek = await player('stopienbolek', 'Bolek', 'mage', 45);
  });
  const at = (stage, levels) => others(bolek, levels, CROWD[stage]);
  const ids = (list) => JSON.stringify(list);

  const arenaOf = (arena, prefix, path, reward, fight) => {
    const ratings = `${prefix}arena_ratings`;
    return {
      ratings,
      weeks: `${prefix}arena_weeks`,
      reward,
      look: async (who, now) => {
        const seen = await call('GET', path, { cookie: who.cookie, now });
        assert.equal(seen.status, 200, JSON.stringify(seen.data).slice(0, 300));
        return seen.data.arena;
      },
      fight: async (who, rivalId, now) => {
        const fought = await fight({ cookie: who.cookie, now }, rivalId);
        assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
        return fought.data.arena;
      },
      onTable: (list, week, from = 1000) => run(`INSERT OR REPLACE INTO ${ratings} (character_id, rating, season, week) SELECT value, ? - key, 999999, ? FROM json_each(?)`, from, week, ids(list)),
      floorsOf: async (week) => JSON.parse((await first('SELECT floors FROM arena_leagues WHERE arena = ? AND week = ?', arena, week)).floors),
    };
  };
  const BY_STAGE = [
    ['the duels', arenaOf('duels', '', '/api/settlement/arena', arenaReward, (as, rivalId) => call('POST', '/api/settlement/arena/fight', { ...as, body: { rivalId } }))],
    ['the teams', arenaOf('teams', 'team_', '/api/settlement/arena/teams', teamArenaReward, (as, rivalId) => call('POST', '/api/settlement/arena/teams/fight', { ...as, body: { rivalId } }))],
  ];
  const formsOf = async (list) => new Set((await all('SELECT DISTINCT evolution FROM characters WHERE id IN (SELECT value FROM json_each(?))', ids(list))).map((one) => one.evolution));

  for (const [title, { ratings, weeks, reward, look, fight, onTable, floorsOf }] of BY_STAGE) {
    test(`${title}: a league holds one stage of evolution, numbered from the highest, and shows nobody of another`, async () => {
      // The week before: two leagues' worth at the 3rd evolution, one at the
      // 2nd, one before the first, all near in level; at the 1st ten people,
      // of whom three fought; at the 4th nine, too few for a league.
      const third = crowd({ 130: 13, 165: 13 });
      await onTable([...(await at(3, third)), ...(await at(2, crowd({ 130: 14 }))), ...(await at(1, crowd({ 130: 10 }))).slice(0, 3), ...(await at(0, crowd({ 130: 12 }))), ...(await at(4, crowd({ 130: 9 })))], LAST);
      const before = await look(ala, WEDNESDAY);
      const floors = await floorsOf(WEEK);
      assert.deepEqual(floors, [...cutLeagues(third, content).map((floor) => [3, floor]), [2, 1], [1, 1], [0, 1]]);
      assert.equal(floors.length, 5);
      assert.deepEqual([before.table.league, before.place, before.league, before.rewards.league], [{ number: 3, stage: 2, from: null, to: null }, null, null, 3]);
      assert.equal(before.rewards.tiers[0].systemPoints, reward(1, 130, content, leagueShare(3, 5, content)).systemPoints);
      assert.ok(reward(1, 130, content, leagueShare(3, 5, content)).systemPoints < reward(1, 130, content).systemPoints);

      // Her own place among those of her stage: better ones of her very level
      // at the stages beside it change nothing.
      const fought = await fight(ala, before.rivals[0].id, WEDNESDAY);
      assert.deepEqual([fought.league, fought.place], [3, 1]);
      await onTable([...(await at(1, crowd({ 130: 3 }))), ...(await at(3, crowd({ 130: 3 })))], WEEK, 2000);
      const mates = await at(2, [110, 210]);
      await onTable(mates, WEEK, 1900);
      const view = await look(ala, WEDNESDAY + HOUR);
      assert.deepEqual([view.league, view.place], [3, 3]);
      assert.deepEqual(view.table.rows.map((one) => one.id), [...mates, ala.id]);

      // The lower of the two leagues of the 3rd, from a stage's lowest level.
      await run('UPDATE characters SET evolution = ?, level = 130 WHERE id = ?', CROWD[3], bolek.id);
      const lower = await look(bolek, WEDNESDAY);
      assert.deepEqual(lower.table.league, { number: 2, stage: 3, from: null, to: floors[0][1] - 1 });
      assert.deepEqual(await formsOf(lower.table.rows.map((one) => one.id)), new Set([CROWD[3]]));
    });

    test(`${title}: evolving in the week moves nobody to another league, but brings rivals of the new stage at once`, async () => {
      await at(2, crowd({ 130: 11 }));
      await at(3, crowd({ 130: 12 }));
      const before = await look(ala, WEDNESDAY);
      assert.deepEqual(before.table.league, { number: 2, stage: 2, from: null, to: null });
      assert.deepEqual(await formsOf(before.rivals.map((one) => one.id)), new Set([CROWD[2]]));
      assert.deepEqual([(await fight(ala, before.rivals[0].id, WEDNESDAY)).league, (await first(`SELECT week_stage FROM ${ratings} WHERE character_id = ?`, ala.id)).week_stage], [2, 2]);

      await run('UPDATE characters SET evolution = ?, level = 140 WHERE id = ?', ALA[3], ala.id);
      const after = await look(ala, WEDNESDAY + HOUR);
      assert.deepEqual([after.table.league, after.league, after.place], [before.table.league, 2, 1]);
      assert.equal(after.rivals.length, 3);
      assert.deepEqual(await formsOf(after.rivals.map((one) => one.id)), new Set([CROWD[3]]));
      const again = await fight(ala, after.rivals[0].id, WEDNESDAY + HOUR);
      assert.deepEqual([again.league, again.place], [2, 1]);
      assert.deepEqual(await first(`SELECT week_level, week_stage FROM ${ratings} WHERE character_id = ?`, ala.id), { week_level: 130, week_stage: 2 });

      // On Monday she gets the prize of the league she fought in, and the new
      // week has her in the one of her new stage.
      const monday = await look(ala, MONDAY);
      const paid = reward(1, 140, content, leagueShare(2, 2, content));
      assert.deepEqual(monday.rewards.due.map(({ week, place, league, systemPoints }) => [week, place, league, systemPoints]), [[WEEK, 1, 2, paid.systemPoints]]);
      assert.deepEqual([monday.table.league, monday.place], [{ number: 1, stage: 3, from: null, to: null }, null]);
      const next = await fight(ala, monday.rivals[0].id, MONDAY);
      assert.deepEqual([next.league, next.place], [1, 1]);
      assert.deepEqual(await first(`SELECT week, week_stage FROM ${ratings} WHERE character_id = ?`, ala.id), { week: NEXT, week_stage: 3 });
    });

    test(`${title}: nine at a stage fight without a table and a prize, and from the Monday ten are there they have a league`, async () => {
      await run('UPDATE characters SET evolution = ?, level = 300 WHERE id = ?', ALA[4], ala.id);
      // Eight more, of whom five never take a companion along: they count too.
      const fourth = await at(4, crowd({ 300: 8 }));
      await run("UPDATE characters SET settlement = '{}' WHERE id IN (SELECT value FROM json_each(?))", ids(fourth.slice(0, 5)));
      const third = await at(3, crowd({ 250: 12 }));
      await onTable(third, WEEK);
      const view = await look(ala, WEDNESDAY);
      assert.deepEqual(await floorsOf(WEEK), [[3, 1]]);
      const without = { endsAt: view.table.endsAt, league: null, waits: leagueWaits({ stage: 4, people: 9, appearance: 'female' }, content), rows: [], own: null };
      assert.deepEqual([view.table, view.place, view.league, view.rewards], [without, null, null, { league: null, tiers: [], due: [] }]);
      assert.match(view.table.waits, /^Liga 4\. ewolucji ruszy .* Na razie jest Was dziewięcioro\.$/);

      // They fight one another, and the rating and the day's fights count.
      assert.deepEqual(await formsOf(view.rivals.map((one) => one.id)), new Set([CROWD[4]]));
      assert.equal(view.rivals.length, 3);
      const fought = await fight(ala, view.rivals[0].id, WEDNESDAY);
      assert.deepEqual([fought.place, fought.league, fought.table, fought.fights.left], [null, null, without, view.fights.left - 1]);
      assert.equal(fought.rating, fought.last.after);
      assert.deepEqual(await first(`SELECT week, week_level, week_stage FROM ${ratings} WHERE character_id = ?`, ala.id), { week: WEEK, week_level: 300, week_stage: 4 });

      // A tenth comes on the way: no league yet, but from Monday on.
      const [tenth] = await at(4, [310]);
      const ten = await look(ala, WEDNESDAY + DAY);
      assert.deepEqual([ten.table.league, ten.table.waits], [null, 'W poniedziałek wchodzisz do ligi 4. ewolucji. Jest Was już 10.']);
      assert.deepEqual(await floorsOf(WEEK), [[3, 1]]);

      // That week freezes nothing for them, only for the stage with a league.
      const monday = await look(ala, MONDAY);
      const frozen = await all(`SELECT character_id AS id, league FROM ${weeks} WHERE week = ?`, WEEK);
      assert.deepEqual(new Set(frozen.map((one) => one.id)), new Set(third));
      assert.deepEqual(new Set(frozen.map((one) => one.league)), new Set([1]));
      assert.deepEqual([monday.rewards.due, monday.table.waits], [[], undefined]);
      assert.deepEqual([monday.table.league, monday.rewards.league, await floorsOf(NEXT)], [{ number: 1, stage: 4, from: null, to: null }, 1, [[4, 1], [3, 1]]]);

      // One of them leaves in the week: the league opened stays to its end, and
      // its prize is the whole one of League I. The next week has none again.
      await run('DELETE FROM characters WHERE id = ?', tenth);
      const placed = await fight(ala, monday.rivals.find((one) => one.id !== tenth).id, MONDAY + DAY);
      assert.deepEqual([placed.table.league, placed.league, placed.place], [monday.table.league, 1, 1]);
      const after = await look(ala, AFTER);
      assert.deepEqual(after.rewards.due.map(({ week, place, league, systemPoints }) => [week, place, league, systemPoints]), [[NEXT, 1, 1, reward(1, 300, content).systemPoints]]);
      assert.deepEqual([after.table.league, after.table.waits], [null, without.waits]);
    });

    test(`${title}: one that fought at a stage without a league and evolved to one that has it comes to it on Monday`, async () => {
      await run('UPDATE characters SET evolution = ?, level = 400 WHERE id = ?', ALA[4], ala.id);
      await at(4, crowd({ 400: 3 }));
      await at(5, crowd({ 400: 10 }));
      const before = await look(ala, WEDNESDAY);
      assert.deepEqual([await floorsOf(WEEK), before.table.league], [[[5, 1]], null]);
      assert.equal((await fight(ala, before.rivals[0].id, WEDNESDAY)).league, null);
      await run('UPDATE characters SET evolution = ? WHERE id = ?', ALA[5], ala.id);
      // The week has her at the 4th still, whatever she fights more.
      const after = await look(ala, WEDNESDAY + HOUR);
      assert.deepEqual(await formsOf(after.rivals.map((one) => one.id)), new Set([CROWD[5]]));
      const again = await fight(ala, after.rivals[0].id, WEDNESDAY + HOUR);
      for (const view of [after, again]) assert.deepEqual([view.league, view.table.league, view.table.waits], [null, null, 'W poniedziałek wchodzisz do ligi 5. ewolucji. Jest Was już 11.']);
      const monday = await look(ala, MONDAY);
      assert.deepEqual([monday.table.league, monday.rewards.due], [{ number: 1, stage: 5, from: null, to: null }, []]);
    });

    test(`${title}: a week cut by the levels alone goes on and closes by them, its prizes unchanged, and the next is by stage`, async () => {
      // As the change finds it in the middle of a week: its leagues are levels
      // and nobody on its table has a stage.
      const high = [...(await at(1, crowd({ 130: 4 }))), ...(await at(2, crowd({ 130: 4 }))), ...(await at(3, crowd({ 250: 4 })))];
      await onTable(high, WEEK, 1200);
      await onTable([bolek.id], WEEK, 900);
      await run('INSERT INTO arena_leagues (arena, week, floors) VALUES (?, ?, ?)', title === 'the duels' ? 'duels' : 'teams', WEEK, '[61,1]');
      const view = await look(ala, WEDNESDAY);
      assert.deepEqual(view.table.league, { number: 1, from: 61, to: null });
      assert.deepEqual(view.table.rows.map((one) => one.id), high);
      assert.equal(view.rewards.league, 1);
      // And told of so, until the week that goes by stage.
      assert.match(view.texts.leagueRules[0], /^Tabela dzieli się na ligi według poziomu postaci/);
      // Her rivals are of her own stage at once.
      assert.deepEqual(await formsOf(view.rivals.map((one) => one.id)), new Set([CROWD[2]]));
      const fought = await fight(ala, view.rivals[0].id, WEDNESDAY);
      assert.deepEqual([fought.league, fought.place, fought.table.rows.length], [1, 13, 13]);

      // A crowd comes: the lower league is cut further by the levels alone,
      // and its stages stay together.
      const low = [...(await at(0, crowd({ 45: 12 }))), ...(await at(1, crowd({ 45: 12, 58: 24 })))];
      await onTable(low, WEEK, 1100);
      const seen = await look(bolek, WEDNESDAY);
      assert.deepEqual(await floorsOf(WEEK), [61, 51, 1]);
      assert.deepEqual([seen.table.league, seen.league, seen.place], [{ number: 3, from: content.unlocksById.arena.level, to: 50 }, 3, 25]);

      const monday = await look(bolek, MONDAY);
      assert.match(monday.texts.leagueRules[0], /^Każda ewolucja ma własne ligi/);
      const { due } = monday.rewards;
      const paid = reward(25, 45, content, leagueShare(3, 3, content));
      assert.deepEqual(due.map(({ week, place, league, systemPoints, gold }) => [week, place, league, systemPoints, gold]), [[WEEK, 25, 3, paid.systemPoints, paid.gold]]);
      // Everyone of that week is frozen, whatever its stage, in one league by
      // rating: Ala's rival lost or won a few points, and she is the last.
      const frozen = await all(`SELECT character_id AS id, place, rating FROM ${weeks} WHERE week = ? AND league = 1 ORDER BY place`, WEEK);
      assert.deepEqual([new Set(frozen.map((one) => one.id)), frozen.at(-1).id], [new Set([...high, ala.id]), ala.id]);
      assert.deepEqual(frozen.map((one) => one.rating), frozen.map((one) => one.rating).sort((a, b) => b - a));
      assert.equal((await first(`SELECT COUNT(*) AS n FROM ${weeks} WHERE week = ?`, WEEK)).n, high.length + low.length + 2);
      // Cut from the same characters: the 1st evolution's two leagues, and the
      // one before it. The 2nd and the 3rd have too few people.
      assert.deepEqual(await floorsOf(NEXT), [[1, 51], [1, 1], [0, 1]]);
      // The weeks frozen stay as they are, and the reward is claimed at its share.
      const purse = () => first('SELECT gold, system_points FROM characters WHERE id = ?', bolek.id);
      const had = await purse();
      const claimed = await call('POST', `${title === 'the duels' ? '/api/settlement/arena' : '/api/settlement/arena/teams'}/claim`, { cookie: bolek.cookie, body: { week: WEEK }, now: MONDAY });
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
      const has = await purse();
      assert.deepEqual([has.gold - had.gold, has.system_points - had.system_points], [paid.gold, paid.systemPoints]);
    });
  }

  test('the cards: the leagues stay by the levels alone, however few are at a stage', async () => {
    const { ratings, look, onTable, floorsOf } = arenaOf('cards', 'card_', '/api/cards/arena', cardArenaReward);
    const near = [...(await at(1, crowd({ 125: 7 }))), ...(await at(3, crowd({ 135: 7 })))];
    await onTable([...near, ...(await at(0, crowd({ 45: 14 })))], LAST);
    const before = await look(ala, WEDNESDAY);
    const floors = await floorsOf(WEEK);
    assert.deepEqual(floors, cutLeagues(crowd({ 125: 7, 135: 7, 45: 14 }), content));
    // Ala alone is at her stage, and has a league all the same.
    assert.deepEqual([before.table.league, before.rewards.league], [{ number: 1, from: floors[0], to: null }, 1]);
    await onTable(near, WEEK, 1100);
    assert.equal((await call('POST', '/api/cards/arena/match', { cookie: ala.cookie, body: { rivalId: before.rivals[0].id }, now: WEDNESDAY })).status, 200);
    const ended = await call('POST', '/api/cards/arena/surrender', { cookie: ala.cookie, now: WEDNESDAY });
    assert.equal(ended.status, 200, JSON.stringify(ended.data).slice(0, 300));
    assert.deepEqual([ended.data.arena.league, ended.data.arena.place, ended.data.arena.table.rows.length], [1, 15, 15]);
    assert.ok(!(await all(`PRAGMA table_info(${ratings})`)).some((one) => one.name === 'week_stage'));
    // They tell of their leagues in words of their own.
    assert.match(ended.data.arena.texts.leagueRules[0], /^Tabela dzieli się na ligi według poziomu postaci/);
    const duels = (await call('GET', '/api/settlement/arena', { cookie: ala.cookie, now: WEDNESDAY })).data.arena;
    const teams = (await call('GET', '/api/settlement/arena/teams', { cookie: ala.cookie, now: WEDNESDAY })).data.arena;
    for (const { texts } of [duels, teams]) assert.match(texts.leagueRules[0], /^Każda ewolucja ma własne ligi/);
  });
});
