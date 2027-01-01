// The rivals of the Arena drużynowa and of its Karty from near levels, as
// the duels' (src/server/arena-rivals.js; DECISIONS.md, „Rywale z podobnego
// poziomu w drużynach i kartach”, 3413 A; the duels' own test in
// pvp-arena.test.js): only near ones while enough of them are there, the
// rating deciding among them; those nearest in level when they are few;
// rivals for everyone while there are any; and the ratings' moves as before.
// And the rivals of the character's own league in all three (DECISIONS.md, „Arena i
// ligi według ewolucji”, 1.01.2027): nobody of another league while three of its
// own are there, however near the others are; those nearest in level only in the
// places left; drawn anew once one of them is out of it; in a league of the
// characters' levels those of the same fifty class levels first.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { arenaWeek, cardRatingStakes, ratingChanges, teamArenaContent } from '../src/engine/index.js';
import { arenaCrowd, crowd } from './helpers/arena-crowd.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { levelShare, levelMin, pool } = content.settlement.arena.rivals;

describe('rivals of a near level in the teams and the cards (3413 A)', () => {
  const server = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on', CARDS: 'on' });
  const { call } = server;
  const { run, first, all, player, others: made } = arenaCrowd(server);
  let ala;
  let bolek;
  // Everyone's class at one level, so in one league: here the characters' levels
  // alone tell who is near.
  const oneClass = () => run('UPDATE characters SET class_level = 120');
  const others = async (owner, levels) => {
    const ids = await made(owner, levels);
    await oneClass();
    return ids;
  };
  beforeEach(async () => {
    // Bolek of a far level, his account the crowd's.
    ala = await player('rywalala', 'Ala', 'warrior', 100);
    bolek = await player('rywalbolek', 'Bolek', 'mage', 400);
    await oneClass();
  });

  test("the numbers are the duels' own, for all three", () => {
    assert.deepEqual([pool, levelShare, levelMin], [12, 0.1, 5]);
    for (const own of [content.settlement.arena.teams, content.settlement.arena.cards]) assert.equal(own.rivals.pool, pool);
  });

  for (const { title, ratings, path, fight, change } of [
    {
      title: 'the teams',
      ratings: 'team_arena_ratings',
      path: '/api/settlement/arena/teams',
      fight: async (rivalId) => {
        const fought = await call('POST', '/api/settlement/arena/teams/fight', { cookie: ala.cookie, body: { rivalId } });
        assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
        return fought.data.fight.result;
      },
      change: (mine, theirs, result) => ratingChanges(mine, theirs, result, teamArenaContent(content)),
    },
    {
      title: 'the cards',
      ratings: 'card_arena_ratings',
      path: '/api/cards/arena',
      fight: async (rivalId) => {
        const started = await call('POST', '/api/cards/arena/match', { cookie: ala.cookie, body: { rivalId } });
        assert.equal(started.status, 200, JSON.stringify(started.data).slice(0, 300));
        assert.equal((await call('POST', '/api/cards/arena/surrender', { cookie: ala.cookie })).status, 200);
        return 'loss';
      },
      change: (mine, theirs, result) => {
        const stakes = cardRatingStakes(mine, theirs, content);
        return { attacker: stakes.attacker[result], defender: stakes.defender[result] };
      },
    },
  ]) {
    // The rivals offered at `looks` looks, each with new ones drawn.
    async function offered(looks) {
      const seen = new Map();
      for (let look = 0; look < looks; look += 1) {
        const view = (await call('GET', path, { cookie: ala.cookie })).data.arena;
        for (const rival of view.rivals) seen.set(rival.id, rival);
        assert.ok(view.rivals.length > 0);
        await run(`UPDATE ${ratings} SET rivals = '[]' WHERE character_id = ?`, ala.id);
      }
      return seen;
    }
    const rate = (ids, rating) => run(`INSERT INTO ${ratings} (character_id, rating, season) SELECT value, ?, 999999 FROM json_each(?)`, rating, JSON.stringify(ids));

    test(`${title}: near rivals only while enough of them are there, the rating deciding among them`, async () => {
      // Near level 100 are the levels 90 to 111; twelve of them of a rating
      // like Ala's, and two whose rating is far. Those of 60, 89, 112 and
      // 150 have her very rating.
      const near = await others(bolek, crowd({ 90: 4, 100: 4, 111: 4 }));
      await rate(near, 1100);
      const rated = await others(bolek, [95, 105]);
      await rate(rated, 1600);
      await others(bolek, crowd({ 60: 5, 89: 5, 112: 5, 150: 5 }));
      const seen = await offered(14);
      assert.ok(seen.size > 6, `${seen.size} rivals`);
      assert.deepEqual([...seen.keys()].filter((id) => !near.includes(id)), []);
      // "Losuj innych" draws from the same ones.
      const before = (await call('GET', path, { cookie: ala.cookie })).data.arena.rivals.map((one) => one.id);
      const drawn = await call('POST', `${path}/reroll`, { cookie: ala.cookie });
      assert.equal(drawn.status, 200, JSON.stringify(drawn.data).slice(0, 300));
      const after = drawn.data.arena.rivals.map((one) => one.id);
      assert.ok(after.every((id) => near.includes(id) && !before.includes(id)));
    });

    test(`${title}: with few near, those nearest in level fill the pool, and no farther ones`, async () => {
      // Two near level 100, and ten more nearest in level, up to 40 levels
      // away; the others, of Ala's rating, are farther yet.
      const near = await others(bolek, [96, 104]);
      const next = await others(bolek, crowd({ 75: 3, 120: 3, 140: 4 }));
      await rate([...near, ...next], 1400);
      await others(bolek, crowd({ 50: 4, 160: 4, 300: 4 }));
      const seen = await offered(14);
      assert.deepEqual([...seen.keys()].filter((id) => ![...near, ...next].includes(id)), []);
      assert.ok([...seen.values()].some((one) => one.level >= 120));
    });

    test(`${title}: nobody is left without a rival, however far the others are`, async () => {
      // Bolek alone, 300 levels above; then one more, of the Arena's level.
      assert.deepEqual([...(await offered(2)).keys()], [bolek.id]);
      const [young] = await others(bolek, [25]);
      assert.deepEqual([...(await offered(2)).keys()].sort((a, b) => a - b), [bolek.id, young]);
      assert.equal((await call('GET', path, { cookie: ala.cookie })).data.arena.rivals.length, 2);
    });

    test(`${title}: the ratings move as before, by the ratings alone`, async () => {
      const [rival] = await others(bolek, [108]);
      await rate([rival], 1200);
      const stakes = (await call('GET', path, { cookie: ala.cookie })).data.arena.rivals.find((one) => one.id === rival).stakes;
      const result = await fight(rival);
      const moved = change(1000, 1200, result);
      assert.equal(stakes[result], moved.attacker);
      const now = Object.fromEntries((await all(`SELECT character_id AS id, rating FROM ${ratings}`)).map((one) => [one.id, one.rating]));
      assert.deepEqual([now[ala.id], now[rival]], [1000 + moved.attacker, 1200 + moved.defender]);
      assert.equal((await first(`SELECT week_level FROM ${ratings} WHERE character_id = ?`, ala.id)).week_level, 100);
    });
  }
});

// A player, 1.01.2027: „Jak jestem w lidze np. VII to powinienem walczyć tylko z
// przeciwnikami z tej samej ligi”. In a week cut by the characters' levels, as all
// three were until Monday 4.01.2027, and in one by the class levels.
describe("rivals of the character's own league", () => {
  const server = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on', CARDS: 'on' });
  const { call } = server;
  const { run, all, player, others } = arenaCrowd(server);
  const { count } = content.settlement.arena.rivals;
  const week = arenaWeek(Date.now(), content).key;
  let ala;
  let bolek;
  beforeEach(async () => {
    ala = await player('ligaala', 'Ala', 'warrior', 120);
    bolek = await player('ligabolek', 'Bolek', 'mage', 400);
  });
  const sorted = (list) => [...list].sort((a, b) => a - b);
  const DUELS = { arena: 'duels', ratings: 'arena_ratings', path: '/api/settlement/arena', fight: (rivalId) => call('POST', '/api/settlement/arena/fight', { cookie: ala.cookie, body: { rivalId } }) };
  const TEAMS = { arena: 'teams', ratings: 'team_arena_ratings', path: '/api/settlement/arena/teams', fight: (rivalId) => call('POST', '/api/settlement/arena/teams/fight', { cookie: ala.cookie, body: { rivalId } }) };
  const CARDS = {
    arena: 'cards',
    ratings: 'card_arena_ratings',
    path: '/api/cards/arena',
    fight: async (rivalId) => {
      const started = await call('POST', '/api/cards/arena/match', { cookie: ala.cookie, body: { rivalId } });
      return started.status === 200 ? call('POST', '/api/cards/arena/surrender', { cookie: ala.cookie }) : started;
    },
  };
  // Ala's league, with the nearest levels under it and over it.
  const BY_LEVEL = { floors: [141, 101, 1], under: 100, over: 141 };
  const BY_CLASS = { floors: [[150, 199], [100, 149], [50, 99]], under: 99, over: 150 };

  for (const [title, { arena, ratings, path, fight }, { floors, under, over }] of [
    ["the duels, a league of the characters' levels", DUELS, BY_LEVEL],
    ['the duels, a league of the class levels', DUELS, BY_CLASS],
    ["the teams, a league of the characters' levels", TEAMS, BY_LEVEL],
    ['the cards', CARDS, BY_LEVEL],
  ]) {
    const cut = () => run('INSERT INTO arena_leagues (arena, week, floors) VALUES (?, ?, ?)', arena, week, JSON.stringify(floors));
    const look = async () => (await call('GET', path, { cookie: ala.cookie })).data.arena;
    const offered = async () => (await look()).rivals.map((one) => one.id);
    const reroll = () => call('POST', `${path}/reroll`, { cookie: ala.cookie });
    // The rivals of `draws` draws, each anew.
    async function drawn(draws) {
      const lists = [];
      for (let draw = 0; draw < draws; draw += 1) {
        await run(`UPDATE ${ratings} SET rivals = '[]' WHERE character_id = ?`, ala.id);
        lists.push(await offered());
      }
      return lists;
    }

    test(`${title}: nobody of another league while three of its own are there, however near the others are`, async () => {
      await cut();
      // Three at the ends of her league, and a crowd of her very rating just
      // under it and over it.
      const own = await others(bolek, [101, 139, 140]);
      await others(bolek, crowd({ [under]: 8, [over]: 8 }));
      for (const list of await drawn(6)) assert.deepEqual(sorted(list), own);
      // "Losuj innych" has nobody to bring, and is not counted.
      const nobody = await reroll();
      assert.deepEqual([nobody.status, nobody.data.error?.code], [409, 'no_others']);
      // The one just fought comes back at once rather than one of another league.
      const fought = await fight(own[1]);
      assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
      assert.deepEqual(sorted(fought.data.arena.rivals.map((one) => one.id)), own);
      // More of her league: near ones come first, as before.
      const near = await others(bolek, crowd({ 112: 6, 128: 6 }));
      for (const list of await drawn(6)) assert.ok(list.length === count && list.every((id) => near.includes(id)), `${list}`);
      assert.equal((await reroll()).status, 200);
    });

    test(`${title}: with fewer than three in it the others fill the list, nearest in level, and go once a third comes`, async () => {
      await cut();
      const own = await others(bolek, [105, 138]);
      const near = await others(bolek, crowd({ [under]: 6, [over]: 6 }));
      await others(bolek, crowd({ 60: 6, 300: 6 }));
      await run(`INSERT INTO ${ratings} (character_id, rating, season) SELECT value, 1300, 999999 FROM json_each(?)`, JSON.stringify(near));
      const fills = new Set();
      for (const list of await drawn(8)) {
        assert.equal(list.length, count);
        assert.ok(own.every((id) => list.includes(id)), `${list}`);
        const [fill] = list.filter((id) => !own.includes(id));
        assert.ok(near.includes(fill), `${fill}`);
        fills.add(fill);
      }
      assert.ok(fills.size > 1);
      // Those offered stay from look to look; "Losuj innych" changes the one of
      // another league.
      const before = await offered();
      assert.deepEqual(await offered(), before);
      const other = await reroll();
      assert.equal(other.status, 200, JSON.stringify(other.data).slice(0, 300));
      const after = other.data.arena.rivals.map((one) => one.id);
      assert.ok(own.every((id) => after.includes(id)));
      assert.notDeepEqual(after, before);
      const [third] = await others(bolek, [130]);
      assert.deepEqual(sorted(await offered()), [...own, third]);
      // And nobody is without a rival, though alone in the league.
      await run('DELETE FROM characters WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify([...own, third]));
      for (const list of await drawn(2)) assert.ok(list.length === count && list.every((id) => near.includes(id)), `${list}`);
    });

    test(`${title}: one that grew out of it is no rival, but one on the week's table is till Monday, as she is`, async () => {
      await cut();
      const own = await others(bolek, crowd({ 120: 3 }));
      assert.deepEqual(sorted(await offered()), own);
      const [grown] = own;
      const [more] = await others(bolek, [121]);
      const grow = (id) => run('UPDATE characters SET level = ?, class_level = ? WHERE id = ?', over, over, id);
      await grow(grown);
      const refused = await fight(grown);
      // The cards start a match with whoever was offered; the next look has others.
      if (arena !== 'cards') {
        assert.deepEqual([refused.status, refused.data.error?.code], [409, 'gone']);
        assert.equal((await all(`SELECT character_id FROM ${ratings} WHERE week IS NOT NULL`)).length, 0);
      }
      assert.deepEqual(sorted(await offered()), [...own.slice(1), more]);
      // On the table of the week with the levels of its fight, it stays in the
      // league, whatever it grew to since.
      await run(`INSERT OR REPLACE INTO ${ratings} (character_id, rating, season, week, week_level) VALUES (?, 1000, 999999, ?, 120)`, grown, week);
      if (arena !== 'cards') await run(`UPDATE ${ratings} SET week_class = 120 WHERE character_id = ?`, grown);
      await run('DELETE FROM characters WHERE id = ?', more);
      assert.deepEqual(sorted(await offered()), own);
      // So does she: grown past it after a fight, she meets the same people.
      assert.equal((await fight(own[1])).status, 200);
      await grow(ala.id);
      await others(bolek, crowd({ [over]: 6 }));
      for (const list of await drawn(3)) assert.deepEqual(sorted(list), own);
    });
  }

  test("a league of the characters' levels that holds two evolutions: those of her own fifty class levels first, then the rest of the league", async () => {
    // Levels 81 to 130; her class is at 120, an evolution ahead of the 95s'.
    await run('INSERT INTO arena_leagues (arena, week, floors) VALUES (?, ?, ?)', 'duels', week, '[131,81,1]');
    const [mate] = await others(bolek, [110]);
    const lower = await others(bolek, crowd({ 95: 4 }));
    await others(bolek, crowd({ 131: 8 }));
    const offered = async () => {
      await run("UPDATE arena_ratings SET rivals = '[]' WHERE character_id = ?", ala.id);
      return (await call('GET', '/api/settlement/arena', { cookie: ala.cookie })).data.arena.rivals.map((one) => one.id);
    };
    for (let draw = 0; draw < 4; draw += 1) {
      const list = await offered();
      assert.ok(list.length === count && list.includes(mate) && list.every((id) => id === mate || lower.includes(id)), `${list}`);
    }
    const more = await others(bolek, crowd({ 105: 2 }));
    for (let draw = 0; draw < 3; draw += 1) assert.deepEqual(sorted(await offered()), [mate, ...more]);
  });

  test('the teams: one of the league without a companion is no rival, and leaves its place to the others', async () => {
    await run('INSERT INTO arena_leagues (arena, week, floors) VALUES (?, ?, ?)', 'teams', week, '[[150,199],[100,149]]');
    const own = await others(bolek, [115, 120, 125]);
    // As many near ones as fill the pool, so Bolek's own character, far in level, is not in it.
    const near = await others(bolek, crowd({ 150: content.settlement.arena.teams.rivals.pool }));
    await run("UPDATE characters SET settlement = '{}' WHERE id = ?", own[1]);
    const list = (await call('GET', '/api/settlement/arena/teams', { cookie: ala.cookie })).data.arena.rivals.map((one) => one.id);
    assert.deepEqual([list.length, list.includes(own[0]), list.includes(own[2]), list.includes(own[1]), list.filter((id) => near.includes(id)).length], [count, true, true, false, 1]);
  });
});
