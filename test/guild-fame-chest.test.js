// The Skrzynia Sławy (src/engine/guild-fame-chest.js,
// src/server/guild-fame-chest.js; the author's 1385 A, the mock-up 1387.7),
// where the Gildia is a board (GUILD_BOARD): the guild's Sława of this week
// over the board, counted from its sources, with the tiers of the chest;
// and from Monday each member who did something for the guild in the week
// before opens its chest of that week once, until the week's end: its tier
// the guild's Sława of that week as written on Monday, its gold by the
// character's level, its Punkty Systemu, its materials (mythic and divine
// as legendary below level 150) and from the fourth tier an item (on the
// champion's weights, or at least legendary, epic below level 150), which
// needs a place in the bag. A member who did nothing, or a guild below the
// first tier, has none. The dot of the board's strip lights while it waits.
// The tiers above the fifth, every 1000 Sławy (a player, 30.12.2026), count
// from a week of their own on: the chest of a week before it is the same for
// all its members, whenever each opens it.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import {
  createRng,
  fameChest,
  fameChestGold,
  fameChestItemRarity,
  fameChestNext,
  fameChestRarity,
  fameChestTier,
  fameChestTiers,
  knownLandMaterials,
  questPeriod,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.fameChest;
const tier = (id) => rules.tiers.find((one) => one.id === id);
const rarityOf = (key) => key.split(':')[1];
const index = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
// Pieces of a chest's materials by rarity.
const byRarity = (materials) => Object.entries(materials).reduce((sum, [key, count]) => ({ ...sum, [rarityOf(key)]: (sum[rarityOf(key)] ?? 0) + count }), {});

// Tuesday of the week of 30 November 2026, at noon in Poland.
const TUESDAY = Date.UTC(2026, 11, 1, 11);
const weeksOf = (now) => {
  const week = questPeriod('weekly', now, content);
  return { week, last: questPeriod('weekly', week.startsAt - 1, content) };
};
const { week: WEEK, last: LAST } = weeksOf(TUESDAY);
// The first week the tiers above the fifth count in.
const NEW = tier('6').since;
const DAY = 24 * 3600000;
const FIRST = weeksOf(Date.parse(`${NEW}T11:00:00Z`) + DAY);

describe('the Skrzynia Sławy in the engine', () => {
  test("the guild's Sława of the week decides the tier", () => {
    assert.equal(fameChestTier(99, NEW, content), null);
    assert.equal(fameChestTier(100, NEW, content).id, '1');
    assert.equal(fameChestTier(999, NEW, content).id, '3');
    assert.equal(fameChestTier(1000, NEW, content).id, '4');
    assert.equal(fameChestTier(2999, NEW, content).id, '5');
    assert.equal(fameChestTier(50000, NEW, content).id, '10');
    assert.equal(fameChestNext(640, NEW, content).id, '4');
    assert.equal(fameChestNext(2000, NEW, content).id, '6');
    assert.equal(fameChestNext(7000, NEW, content), null);
    // So many minutes of exploring at the level (chest-gold.js), never less than the line of before.
    assert.deepEqual([10, 100, 200].map((level) => fameChestGold(tier('1'), level, content)), [50 + 20 * 10, 3700, 13000]);
    assert.equal(fameChestGold(tier('5'), 200, content), Math.round((320 / 60) * 13000));
  });

  test('from the sixth on a tier comes every 1000 Sławy, all from one Monday: in the weeks before it the fifth is the last', () => {
    assert.equal(FIRST.week.key, NEW);
    assert.deepEqual(fameChestTiers(FIRST.last.key, content).map((one) => one.id), ['1', '2', '3', '4', '5']);
    assert.deepEqual(fameChestTiers(NEW, content), rules.tiers);
    const added = rules.tiers.slice(5);
    assert.deepEqual(added.map((one) => [one.id, one.fame, one.since]), ['6', '7', '8', '9', '10'].map((id, at) => [id, 3000 + 1000 * at, NEW]));
    assert.equal(fameChestTier(6040, NEW, content).id, '9');
    assert.equal(fameChestTier(6040, FIRST.last.key, content).id, '5');
    assert.equal(fameChestNext(6040, FIRST.last.key, content), null);
  });

  // So that the guilds of forty do not leave the small ones far behind.
  test('each next chest is better than the one before, and gives less for each point of Sława', () => {
    const pieces = (one) => one.materials.reduce((sum, { count }) => sum + count, 0);
    for (const level of [60, 150, 300]) {
      rules.tiers.forEach((one, at) => {
        const before = rules.tiers[at - 1];
        if (!before) return;
        const name = `${one.id}, level ${level}`;
        assert.ok(one.points > before.points && fameChestGold(one, level, content) > fameChestGold(before, level, content), name);
        // Above the fifth of the same kinds of things, a material or a pack more.
        if (at >= 5) assert.ok(one.goods >= before.goods && pieces(one) >= pieces(before) && one.goods + pieces(one) === before.goods + pieces(before) + 1, name);
        assert.ok(one.points / one.fame < before.points / before.fame, name);
        assert.ok(fameChestGold(one, level, content) / one.fame < fameChestGold(before, level, content) / before.fame, name);
      });
      // From the fifth on each step adds less than the last one did.
      const steps = rules.tiers.slice(4).map((one) => {
        const before = rules.tiers[rules.tiers.indexOf(one) - 1];
        return { gold: fameChestGold(one, level, content) - fameChestGold(before, level, content), points: one.points - before.points };
      });
      steps.slice(1).forEach((step, at) => assert.ok(step.gold < steps[at].gold && step.points <= steps[at].points, `step ${at}, level ${level}`));
    }
    // The golden chest and the item at least legendary: from the fifth tier on.
    assert.deepEqual(rules.tiers.filter((one) => one.golden).map((one) => one.id), ['5', '6', '7', '8', '9', '10']);
    assert.ok(rules.tiers.every((one) => (one.item === 'legendary') === (one.golden === true)));
  });

  test('what the window says a chest holds is what it holds, in Polish and in English', () => {
    const english = JSON.parse(readFileSync(new URL('../data/en/guilds.json', import.meta.url), 'utf8')).fameChest.tiers;
    for (const one of rules.tiers) {
      const counts = [...one.materials.map((material) => material.count), one.goods];
      for (const words of [one.contents, english[one.id].contents]) assert.deepEqual(words.match(/\d+/g).map(Number), counts, words);
      assert.equal(one.contents.includes('przedmiot'), Boolean(one.item), one.contents);
      assert.equal(/\bitem\b/.test(english[one.id].contents), Boolean(one.item), english[one.id].contents);
      const forms = one.materials.map(({ rarity }) => content.raritiesById[rarity].name.slice(0, 4));
      assert.ok(forms.every((form) => one.contents.includes(form)), one.contents);
    }
  });

  test('below level 150 the mythic and divine materials come as legendary, and the fifth tier\'s item as epic', () => {
    assert.equal(fameChestRarity('mythic', 149, content), 'legendary');
    assert.equal(fameChestRarity('divine', 1, content), 'legendary');
    assert.equal(fameChestRarity('epic', 1, content), 'epic');
    assert.equal(fameChestRarity('mythic', 150, content), 'mythic');
    const rng = createRng('przedmiot');
    assert.equal(fameChestItemRarity(tier('5'), 149, rng, content), 'epic');
    assert.equal(fameChestItemRarity(tier('3'), 300, rng, content), null);
    // From level 150 at least legendary, on the champion's item's weights.
    const fifth = Array.from({ length: 300 }, () => fameChestItemRarity(tier('5'), 200, rng, content));
    assert.ok(fifth.every((id) => index(id) >= index('legendary')), fifth.join());
    assert.ok(fifth.filter((id) => id === 'legendary').length > fifth.length / 2);
    // The fourth tier's: the champion's item, mostly epic.
    const fourth = Array.from({ length: 300 }, () => fameChestItemRarity(tier('4'), 200, rng, content));
    assert.ok(fourth.filter((id) => id === 'epic').length > fourth.length / 2);
  });

  test("a chest holds its tier's gold, Punkty Systemu and materials, of the lands the character knows, and from the fourth tier an item", () => {
    const base = { classId: 'warrior', classLevel: 90, wornSlots: [], seed: 'skrzynia' };
    const third = fameChest({ ...base, level: 100, tier: tier('3') }, content);
    assert.equal(third.gold, fameChestGold(tier('3'), 100, content));
    assert.equal(third.points, 35);
    assert.deepEqual(byRarity(third.materials), { epic: 4, legendary: 2 });
    assert.equal(third.item, null);
    const known = new Map(knownLandMaterials({ classLevel: 90 }, content).map((material) => [material.id, material]));
    for (const key of Object.keys(third.materials)) {
      const material = known.get(key.split(':')[0]);
      assert.ok(material, key);
      assert.ok(index(material.rarity) <= index(rarityOf(key)), key);
    }
    // The same seed, the same chest.
    assert.deepEqual(fameChest({ ...base, level: 100, tier: tier('3') }, content), third);
    // The fifth below level 150: every material legendary, its item epic.
    const low = fameChest({ ...base, level: 120, tier: tier('5') }, content);
    assert.deepEqual(byRarity(low.materials), { legendary: 6 });
    assert.equal(low.item.rarity, 'epic');
    // From level 150 as written, the item at least legendary.
    const high = fameChest({ ...base, level: 200, classLevel: 150, tier: tier('5') }, content);
    assert.deepEqual(byRarity(high.materials), { legendary: 3, mythic: 2, divine: 1 });
    assert.ok(index(high.item.rarity) >= index('legendary'));
    assert.equal(high.points, 75);
  });
});

// A game at the moment `now`, each request at it.
function chestServer(vars, now = TUESDAY) {
  const { last } = weeksOf(now);
  const server = useServer({ TEST_CLOCK: 'on', ...vars });
  const cookies = {};
  const as = (login, method, path, body) => server.call(method, path, { cookie: cookies[login], body, now });
  const run = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).first();
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  async function player(login, name, level) {
    ({ cookie: cookies[login] } = await server.signUp(login));
    await server.call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' }, now });
    await run('UPDATE characters SET level = ?, class_level = 90, gold = 1000, created_at = 1 WHERE name = ?', level, name);
    await run('UPDATE sessions SET expires_at = ?', now + 60 * DAY);
  }
  // A guild of two: Wódz (level 160) leads it, Wojsław (level 120) is in it.
  async function setUp() {
    await player('wodz', 'Wódz', 160);
    await player('woj', 'Wojsław', 120);
    await run('UPDATE characters SET gold = 5000 WHERE name = ?', 'Wódz');
    assert.equal((await as('wodz', 'POST', '/api/guild/found', { name: 'Gontyna', tag: 'GT' })).status, 200);
    await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT c.id, g.id, 'member', 2 FROM characters c, guilds g WHERE c.name = 'Wojsław'");
  }
  const guildId = async () => (await first("SELECT id FROM guilds WHERE tag = 'GT'")).id;
  // The guild's Sława of the week before as written on Monday.
  const lastFame = async (points) => run('INSERT OR REPLACE INTO guild_fame (guild_id, week, points) VALUES (?, ?, ?)', await guildId(), last.key, points);
  // A help with another member's work in a week, by `name`.
  const helped = async (name, week) =>
    run("INSERT INTO guild_helps (guild_id, week, helper_id, owner_id, target, cut, created_at) VALUES (?, ?, ?, ?, 'work', 60000, ?)", await guildId(), week.key, await idOf(name), await idOf(name), week.startsAt + 3600000);
  return { ...server, as, run, first, idOf, setUp, lastFame, helped, guildId };
}

describe('the Skrzynia Sławy, the board off', () => {
  const { as, setUp } = chestServer({});
  beforeEach(setUp);

  test('is not there', async () => {
    assert.equal((await as('wodz', 'GET', '/api/guild/fame-chest')).status, 404);
    assert.equal((await as('wodz', 'POST', '/api/guild/fame-chest/claim', { week: LAST.key })).status, 404);
    assert.equal((await as('wodz', 'GET', '/api/guild/todo')).data.todo.fame, undefined);
  });
});

describe('the Skrzynia Sławy, the board on', () => {
  const { as, run, first, idOf, setUp, lastFame, helped, guildId } = chestServer({ GUILD_BOARD: 'on' });
  const view = async (login) => (await as(login, 'GET', '/api/guild/fame-chest')).data;
  const claim = (login, week = LAST.key) => as(login, 'POST', '/api/guild/fame-chest/claim', { week });
  beforeEach(setUp);

  test("this week's Sława from its sources, the tiers and what the next one lacks", async () => {
    // Five Próby done this week by Wódz: 10 Sławy each.
    for (let trial = 0; trial < 5; trial += 1) {
      await run(
        "INSERT INTO guild_trials (guild_id, week, character_id, trial, kind, count, progress, state, taken_at, done_at) VALUES (?, ?, ?, ?, 'kill', 1, 1, 'done', ?, ?)",
        await guildId(),
        WEEK.key,
        await idOf('Wódz'),
        trial,
        WEEK.startsAt + 1000,
        WEEK.startsAt + 2000,
      );
    }
    const chest = await view('wodz');
    assert.equal(chest.guildFame, 50);
    assert.equal(chest.fame, undefined);
    assert.deepEqual(chest.tiers.map((one) => [one.roman, one.fame, one.points]), [
      ['I', 100, 10],
      ['II', 250, 20],
      ['III', 500, 35],
      ['IV', 1000, 50],
      ['V', 2000, 75],
    ]);
    assert.equal(chest.reached, null);
    assert.deepEqual(chest.next, { id: '1', roman: 'I', missing: 50 });
    assert.equal(chest.low, false);
    assert.equal((await view('woj')).low, true);
    assert.equal(chest.texts.low, 'Poniżej 150. poziomu postaci skrzynia daje materiały legendarne zamiast mitycznych i boskich, a przedmiot od V progu w górę jest epicki.');
  });

  test('a member who did something for the guild last week opens its chest once; the gold, the points, the materials and the item come', async () => {
    await lastFame(1200);
    await helped('Wódz', LAST);
    const before = await first('SELECT gold, system_points, materials FROM characters WHERE name = ?', 'Wódz');
    const items = (await first("SELECT COUNT(*) AS count FROM items WHERE character_id = (SELECT id FROM characters WHERE name = 'Wódz')")).count;
    const seen = await view('wodz');
    assert.deepEqual(seen.last, {
      week: LAST.key,
      state: 'ready',
      fame: 1200,
      tier: { id: '4', roman: 'IV', golden: false },
      text: 'W zeszłym tygodniu Twoja gildia zebrała 1200 Sławy: próg IV. Skrzynia czeka na Ciebie do niedzieli.',
    });
    assert.equal((await as('wodz', 'GET', '/api/guild/todo')).data.todo.fame, true);
    // Wojsław did nothing for the guild last week.
    const idle = await view('woj');
    assert.equal(idle.last.state, 'unearned');
    assert.equal(idle.last.text, rules.texts.unearned);
    assert.equal((await as('woj', 'GET', '/api/guild/todo')).data.todo.fame, false);
    assert.equal((await claim('woj')).status, 404);

    assert.equal((await claim('wodz', WEEK.key)).status, 404);
    const opened = await claim('wodz');
    assert.equal(opened.status, 200, JSON.stringify(opened.data));
    const { chest } = opened.data;
    assert.equal(chest.gold, fameChestGold(content.guilds.fameChest.tiers[3], 160, content));
    assert.equal(chest.points, 50);
    assert.deepEqual(chest.tier, { id: '4', roman: 'IV', golden: false });
    assert.ok(chest.item?.id > 0);
    assert.ok(chest.text.startsWith(`Skrzynia Sławy otwarta. W środku: 29\u00a0820 złota, 50 Punktów Systemu, `), chest.text);
    const after = await first('SELECT gold, system_points, materials FROM characters WHERE name = ?', 'Wódz');
    assert.equal(after.gold, before.gold + chest.gold);
    assert.equal(after.system_points, before.system_points + 50);
    const gained = Object.fromEntries(Object.entries(JSON.parse(after.materials)).map(([key, count]) => [key, count - (JSON.parse(before.materials)[key] ?? 0)]));
    assert.deepEqual(byRarity(Object.fromEntries(Object.entries(gained).filter(([, count]) => count > 0))), { legendary: 3, mythic: 1 });
    assert.equal((await first("SELECT COUNT(*) AS count FROM items WHERE character_id = (SELECT id FROM characters WHERE name = 'Wódz')")).count, items + 1);
    assert.equal(opened.data.last.state, 'opened');
    assert.equal(opened.data.character.gold, after.gold);
    // Once: a second tap finds it open.
    const again = await claim('wodz');
    assert.equal(again.status, 409);
    assert.equal(again.data.error.message, rules.texts.errors.claimed);
    assert.equal((await view('wodz')).last.text, rules.texts.claimed);
    assert.equal((await as('wodz', 'GET', '/api/guild/todo')).data.todo.fame, false);
    assert.deepEqual(await first('SELECT week, tier, guild_id FROM guild_fame_chests'), { week: LAST.key, tier: '4', guild_id: await guildId() });
  });

  test('below level 150 the materials are legendary; the item waits for a place in the bag', async () => {
    await lastFame(2400);
    await helped('Wojsław', LAST);
    const id = await idOf('Wojsław');
    const slots = content.balance.items.bagSlots;
    for (let item = 0; item < slots; item += 1) {
      await run("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)", id, JSON.stringify({ base: 'chainmail', slot: 'chest', level: 10, rarity: 'common', affixes: [], armor: 5 }));
    }
    const full = await claim('woj');
    assert.equal(full.status, 409);
    assert.equal(full.data.error.code, 'bag_full');
    await run('DELETE FROM items WHERE id = (SELECT MAX(id) FROM items WHERE character_id = ?)', id);
    const opened = await claim('woj');
    assert.equal(opened.status, 200, JSON.stringify(opened.data));
    assert.deepEqual(opened.data.chest.tier, { id: '5', roman: 'V', golden: true });
    assert.equal(opened.data.chest.item.rarity, 'epic');
    assert.deepEqual(byRarity(Object.fromEntries(opened.data.chest.materials.map((one) => [one.key, one.count]))), { legendary: 6 });
    assert.equal(opened.data.chest.gold, fameChestGold(content.guilds.fameChest.tiers[4], 120, content));
  });

  test('a guild below the first tier has no chest; a character removed and made again takes nothing of the one before', async () => {
    await lastFame(60);
    await helped('Wódz', LAST);
    const below = await view('wodz');
    assert.equal(below.last.state, 'below');
    assert.equal(below.last.text, 'Za zeszły tydzień nie ma skrzyni: Twoja gildia zebrała 60 Sławy, a pierwszy próg to 100.');
    assert.equal((await claim('wodz')).status, 404);
    // A help written before the character was made counts for nobody.
    await lastFame(300);
    await run('UPDATE characters SET created_at = ? WHERE name = ?', LAST.startsAt + 7200000, 'Wódz');
    assert.equal((await view('wodz')).last.state, 'unearned');
  });

  // migrations/0183_guild_fame_chests.sql, on the fresh database the tests
  // get with every migration.
  test('the table of the chests opened holds one chest a character and week', async () => {
    const id = await idOf('Wódz');
    await run("INSERT INTO guild_fame_chests (character_id, week, guild_id, tier, created_at) VALUES (?, ?, 1, '2', 5)", id, LAST.key);
    await assert.rejects(run("INSERT INTO guild_fame_chests (character_id, week, guild_id, tier, created_at) VALUES (?, ?, 1, '3', 6)", id, LAST.key), /UNIQUE/);
    await run("INSERT INTO guild_fame_chests (character_id, week, guild_id, tier, created_at) VALUES (?, ?, 1, '3', 6)", id, WEEK.key);
    assert.equal((await first('SELECT COUNT(*) AS count FROM guild_fame_chests WHERE character_id = ?', id)).count, 2);
    // A row written before the character was made is not its own: its chest
    // of that week still waits.
    await run('UPDATE characters SET created_at = 10 WHERE id = ?', id);
    await lastFame(300);
    await helped('Wódz', LAST);
    assert.equal((await view('wodz')).last.state, 'ready');
  });
});

describe('the tiers above the fifth', () => {
  // The Tuesday of the second week they count in: the chest of the first waits.
  const { week, last } = weeksOf(FIRST.week.endsAt + 1.5 * DAY);
  const { as, setUp, lastFame, helped } = chestServer({ GUILD_BOARD: 'on' }, week.startsAt + 1.5 * DAY);
  beforeEach(setUp);

  test("a guild above 3000 opens a chest of its own tier, a golden one; below level 150 all its materials are legendary", async () => {
    assert.equal(last.key, NEW);
    await lastFame(6040);
    await helped('Wódz', last);
    await helped('Wojsław', last);
    const { data } = await as('wodz', 'GET', '/api/guild/fame-chest');
    assert.deepEqual(data.tiers.map((one) => [one.roman, one.fame, one.golden]).slice(3), [
      ['IV', 1000, false],
      ['V', 2000, true],
      ['VI', 3000, true],
      ['VII', 4000, true],
      ['VIII', 5000, true],
      ['IX', 6000, true],
      ['X', 7000, true],
    ]);
    assert.deepEqual(data.last.tier, { id: '9', roman: 'IX', golden: true });
    assert.equal(data.last.text, 'W zeszłym tygodniu Twoja gildia zebrała 6040 Sławy: próg IX. Skrzynia czeka na Ciebie do niedzieli.');
    const claim = async (login) => (await as(login, 'POST', '/api/guild/fame-chest/claim', { week: last.key })).data.chest;
    const pieces = (chest) => byRarity(Object.fromEntries(chest.materials.map((one) => [one.key, one.count])));
    const high = await claim('wodz');
    assert.deepEqual([high.tier, high.points, high.gold], [{ id: '9', roman: 'IX', golden: true }, 95, fameChestGold(content.guilds.fameChest.tiers[8], 160, content)]);
    assert.deepEqual(pieces(high), { legendary: 5, mythic: 2, divine: 1 });
    assert.ok(index(high.item.rarity) >= index('legendary'));
    const low = await claim('woj');
    assert.deepEqual([low.points, low.gold, low.item.rarity], [95, fameChestGold(content.guilds.fameChest.tiers[8], 120, content), 'epic']);
    assert.deepEqual(pieces(low), { legendary: 8 });
  });
});

describe('the last week before the tiers above the fifth', () => {
  const { as, setUp, lastFame, helped } = chestServer({ GUILD_BOARD: 'on' }, FIRST.week.startsAt + 1.5 * DAY);
  beforeEach(setUp);

  test('its chest stays the fifth for all, though the new tiers stand on the bar already', async () => {
    await lastFame(6040);
    await helped('Wódz', FIRST.last);
    const { data } = await as('wodz', 'GET', '/api/guild/fame-chest');
    assert.equal(data.tiers.length, 10);
    assert.deepEqual(data.last.tier, { id: '5', roman: 'V', golden: true });
    const opened = await as('wodz', 'POST', '/api/guild/fame-chest/claim', { week: FIRST.last.key });
    assert.equal(opened.data.chest.points, 75);
  });
});
