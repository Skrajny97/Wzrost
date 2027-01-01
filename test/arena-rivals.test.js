// The rivals of the Arena drużynowa and of its Karty from near levels, as
// the duels' (src/server/arena-rivals.js; DECISIONS.md, „Rywale z podobnego
// poziomu w drużynach i kartach”, 3413 A; the duels' own test in
// pvp-arena.test.js): only near ones while enough of them are there, the
// rating deciding among them; those nearest in level when they are few;
// rivals for everyone while there are any; and the ratings' moves as before.
// And the duels' and the teams' rivals of the character's own stage of evolution
// (DECISIONS.md, „Arena i ligi według ewolucji”, 4022): nobody of another stage
// while three of its own are there, however far in level; the others, nearest in
// level, only in the places left; drawn anew once it evolves, or one of them
// does; the cards as before.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { cardRatingStakes, ratingChanges, teamArenaContent } from '../src/engine/index.js';
import { arenaCrowd, crowd } from './helpers/arena-crowd.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { levelShare, levelMin, pool } = content.settlement.arena.rivals;

describe('rivals of a near level in the teams and the cards (3413 A)', () => {
  const server = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on', CARDS: 'on' });
  const { call } = server;
  const { run, first, all, player, others } = arenaCrowd(server);
  let ala;
  let bolek;
  beforeEach(async () => {
    // Bolek of a far level, his account the crowd's.
    ala = await player('rywalala', 'Ala', 'warrior', 100);
    bolek = await player('rywalbolek', 'Bolek', 'mage', 400);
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

// 4022: the stage is the one a character is at now, of its own in the teams.
describe('rivals of the character\'s own stage of evolution (4022)', () => {
  const server = useServer({ SETTLEMENT: 'on', ARENA: 'on', TEAM_ARENA: 'on', CARDS: 'on', FOURTH_EVOLUTION: 'on', FIFTH_EVOLUTION: 'on' });
  const { call } = server;
  const { run, all, player, others } = arenaCrowd(server);
  const CROWD = [null, 'elementalist', 'archmage', 'elemental-avatar', 'primordial', 'demiurge'];
  const { count } = content.settlement.arena.rivals;
  let ala;
  let bolek;
  beforeEach(async () => {
    ala = await player('stopienala', 'Ala', 'warrior', 120, 'berserker');
    bolek = await player('stopienbolek', 'Bolek', 'mage', 400);
  });
  const at = (stage, levels) => others(bolek, levels, CROWD[stage]);

  for (const [title, ratings, path] of [
    ['the duels', 'arena_ratings', '/api/settlement/arena'],
    ['the teams', 'team_arena_ratings', '/api/settlement/arena/teams'],
  ]) {
    const look = async () => (await call('GET', path, { cookie: ala.cookie })).data.arena;
    const offered = async () => (await look()).rivals.map((one) => one.id);
    const reroll = () => call('POST', `${path}/reroll`, { cookie: ala.cookie });
    const fight = (rivalId) => call('POST', `${path}/fight`, { cookie: ala.cookie, body: { rivalId } });
    // The rivals of `draws` draws, each anew.
    async function drawn(draws) {
      const lists = [];
      for (let draw = 0; draw < draws; draw += 1) {
        await run(`UPDATE ${ratings} SET rivals = '[]' WHERE character_id = ?`, ala.id);
        lists.push(await offered());
      }
      return lists;
    }

    test(`${title}: nobody of another stage while three of its own are there, however far in level`, async () => {
      // Three at the 2nd evolution far from level 120, and a crowd of her very
      // level and rating at the stages beside it.
      const own = await at(2, [95, 190, 230]);
      await at(1, crowd({ 120: 8 }));
      await at(3, crowd({ 120: 8 }));
      await at(0, crowd({ 120: 4 }));
      for (const list of await drawn(6)) assert.deepEqual([...list].sort((a, b) => a - b), own);
      // "Losuj innych" has nobody to bring, and is not counted.
      const nobody = await reroll();
      assert.deepEqual([nobody.status, nobody.data.error?.code], [409, 'no_others']);
      // The one just fought comes back at once rather than one of another stage.
      const fought = await fight(own[1]);
      assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
      assert.deepEqual(fought.data.arena.rivals.map((one) => one.id).sort((a, b) => a - b), own);
      // More of her stage: near ones come first, as before.
      const near = await at(2, crowd({ 112: 6, 128: 6 }));
      for (const list of await drawn(6)) assert.ok(list.length === count && list.every((id) => near.includes(id)), `${list}`);
      assert.equal((await reroll()).status, 200);
    });

    test(`${title}: with fewer than three of its stage the others fill the list, nearest in level`, async () => {
      // Two of her stage; of the other stages twelve within 20 levels, and
      // more of them, of her very rating, farther.
      const own = await at(2, [60, 260]);
      const near = [...(await at(1, crowd({ 105: 5 }))), ...(await at(3, crowd({ 135: 5 })))];
      await at(1, crowd({ 40: 6 }));
      await at(3, crowd({ 300: 6 }));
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
      // Those offered stay from look to look; "Losuj innych" changes the one
      // of another stage.
      const before = await offered();
      assert.deepEqual(await offered(), before);
      const other = await reroll();
      assert.equal(other.status, 200, JSON.stringify(other.data).slice(0, 300));
      const after = other.data.arena.rivals.map((one) => one.id);
      assert.ok(own.every((id) => after.includes(id)));
      assert.notDeepEqual(after, before);
      // A third comes to her stage: the other goes at the next look.
      const [third] = await at(2, [200]);
      assert.deepEqual([...(await offered())].sort((a, b) => a - b), [...own, third]);
    });

    test(`${title}: the first to reach a form is not without rivals`, async () => {
      const others3 = await at(3, [110, 118, 125]);
      await at(0, [30]);
      await run("UPDATE characters SET evolution = 'unstoppable' WHERE id = ?", ala.id);
      // Nobody else is at the 5th evolution: all five others may come.
      for (const list of await drawn(3)) assert.equal(list.length, count);
      const fought = await fight((await offered())[0]);
      assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
      assert.equal(fought.data.arena.rivals.length, count);
      // One more comes there, and is always among them.
      const [mate] = await at(5, [400]);
      for (const list of await drawn(4)) assert.ok(list.includes(mate) && list.length === count, `${list} ${others3}`);
    });

    test(`${title}: once it evolves, or one of them does, the rivals are of its stage again`, async () => {
      const second = await at(2, crowd({ 120: 3 }));
      const third = await at(3, crowd({ 120: 4 }));
      assert.deepEqual([...(await offered())].sort((a, b) => a - b), second);
      // One of them evolves: a fight with it is refused, and the next look
      // brings another in its place, once there is one.
      const [grown] = second;
      const [more] = await at(2, [121]);
      await run("UPDATE characters SET evolution = 'elemental-avatar' WHERE id = ?", grown);
      const refused = await fight(grown);
      assert.deepEqual([refused.status, refused.data.error?.code], [409, 'gone']);
      assert.equal((await all(`SELECT character_id FROM ${ratings} WHERE week IS NOT NULL`)).length, 0);
      assert.deepEqual([...(await offered())].sort((a, b) => a - b), [...second.slice(1), more]);
      // She evolves: all of the new stage.
      await run("UPDATE characters SET evolution = 'horde-slayer' WHERE id = ?", ala.id);
      const now = await offered();
      assert.ok(now.length === count && now.every((id) => [grown, ...third].includes(id)), `${now}`);
    });
  }

  test('the teams: one of the stage without a companion is no rival, and leaves its place to the others', async () => {
    const own = await at(2, [115, 120, 125]);
    // As many near ones as fill the pool, so Bolek's own character, far in level, is not in it.
    const near = await at(3, crowd({ 120: content.settlement.arena.teams.rivals.pool }));
    await run("UPDATE characters SET settlement = '{}' WHERE id = ?", own[1]);
    const list = (await call('GET', '/api/settlement/arena/teams', { cookie: ala.cookie })).data.arena.rivals.map((one) => one.id);
    assert.deepEqual([list.length, list.includes(own[0]), list.includes(own[2]), list.includes(own[1]), list.filter((id) => near.includes(id)).length], [count, true, true, false, 1]);
  });

  test('the cards: the stage changes nothing, a near level and the rating decide', async () => {
    const own = await at(2, [60, 200, 230]);
    const near = [...(await at(1, crowd({ 118: 6 }))), ...(await at(3, crowd({ 122: 6 })))];
    for (let draw = 0; draw < 5; draw += 1) {
      await run("UPDATE card_arena_ratings SET rivals = '[]' WHERE character_id = ?", ala.id);
      const list = (await call('GET', '/api/cards/arena', { cookie: ala.cookie })).data.arena.rivals.map((one) => one.id);
      assert.ok(list.length === count && list.every((id) => near.includes(id) && !own.includes(id)), `${list}`);
    }
  });
});
