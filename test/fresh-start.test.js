// „Nowy początek” with the glade of the Bractwa (src/engine/brotherhood-start.js, src/server/fresh-start.js): everybody stands at Obcy again and
// gets once, however many ask at a time, gold, the gifts and the title for the standings of before; the perks of before go on for thirty days;
// and nothing of it touches the game while BROTHERHOODS is off.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { beforeEach, describe } from 'node:test';
import * as e from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { start } = content.brotherhoodPlace;
const DAY = 24 * 3600000;
// Today at noon, as the accounts are signed in by the real clock.
const NOON = Math.floor(Date.now() / DAY) * DAY + DAY / 2;
const POINTS = content.settlement.standings.map(({ points }) => points);

test('the gifts: gold by the level and the standing, everything the standings gave once more, and the title of a Przyjaciel', () => {
  const gold = (level, index) => e.startGifts({ herbalists: POINTS[index] }, level, content)?.all.gold ?? 0;
  assert.deepEqual([25, 60, 120, 250].map((level) => [0, 1, 2, 3, 4].map((index) => gold(level, index))), [
    [0, 340, 1360, 4080, 8160],
    [0, 760, 3040, 9120, 18240],
    [0, 1710, 6830, 20480, 40960],
    [0, 3570, 14270, 42800, 85600],
  ]);
  const before = { hunters: 1500, smiths: 750, merchants: 60, herbalists: 10 };
  const { rows, all, title } = e.startGifts(before, 120, content);
  assert.deepEqual(rows.map(({ brotherhood, index }) => [brotherhood, index]).sort(), [['hunters', 4], ['merchants', 1], ['smiths', 3]]);
  // What „Odbierz” gave for those standings, all of them again, and the gold on top.
  const due = { hunters: e.standingRewardsDue('hunters', 1500, 0, content), smiths: e.standingRewardsDue('smiths', 750, 0, content), merchants: e.standingRewardsDue('merchants', 60, 0, content) };
  assert.equal(all.systemPoints, due.hunters.systemPoints + due.smiths.systemPoints + due.merchants.systemPoints);
  assert.deepEqual([all.materials, all.parts], [due.hunters.materials, due.smiths.parts]);
  assert.equal(all.gold, 40960 + 20480 + 1710 + due.merchants.gold);
  assert.deepEqual([title, e.startGifts({ smiths: 750 }, 120, content).title], ['old-guard', null]);
  assert.equal(e.startGifts({ hunters: POINTS[1] - 1 }, 120, content), null);
  assert.equal(e.startGifts({}, 120, content), null);
  assert.ok(e.achievementOf(start.title, content).retired, 'nobody else sees it among the achievements');
});

test('the perks go by the better of the two standings with each Bractwo', () => {
  assert.deepEqual(e.bestOf({ hunters: 60, smiths: 900 }, { hunters: 1500, merchants: 70 }), { hunters: 1500, merchants: 70, smiths: 900 });
  assert.deepEqual(e.bestOf({}, {}), {});
});

const OLD = { reputation: { hunters: 1500, smiths: 750, merchants: 60 }, rewarded: { hunters: 4, smiths: 2 }, relations: { wszebor: 120 } };

describe('the fresh start on the server', () => {
  const { call: ask, db, signUp } = useServer({ SETTLEMENT: 'on', TEST_CLOCK: 'on', BROTHERHOODS: 'on' });
  let cookie;
  const at = (now) => (method, path, body) => ask(method, path, { now, cookie, ...(body && { body }) });
  const call = at(NOON);
  const row = async () => (await db()).prepare("SELECT * FROM characters WHERE role = 'player'").first();
  const osada = async () => JSON.parse((await row()).settlement ?? '{}');
  const glade = async (now = NOON) => (await at(now)('GET', '/api/brotherhoods/place')).data.place;

  beforeEach(async () => {
    ({ cookie } = await signUp('dawna'));
    await call('POST', '/api/character', { name: 'Radosta', classId: 'warrior', appearance: 'female' });
    await (await db()).prepare('UPDATE characters SET level = 120, class_level = 99, tutorial = NULL, gold = 1000, system_points = 5, settlement = ?').bind(JSON.stringify(OLD)).run();
    // Signed in for the thirty days gone through here.
    await (await db()).prepare('UPDATE sessions SET expires_at = expires_at + ?').bind(90 * DAY).run();
  });

  test('everybody begins at Obcy, and the glade begins with it', async () => {
    const place = await glade();
    assert.deepEqual(place.guilds.map((guild) => [guild.points, guild.standing.index, guild.reward]), [[0, 0, null], [0, 0, null], [0, 0, null], [0, 0, null]]);
    assert.deepEqual([place.oak.left, Math.floor(place.people.find((one) => one.id === 'jarogniew').hearts)], [0, 0]);
    assert.deepEqual(place.start.rows.map(({ id, standing }) => [id, standing]).sort(), [['hunters', 'Przyjaciel'], ['merchants', 'Znajomy'], ['smiths', 'Zaufany']]);
    assert.equal(place.start.title, 'Stara Gwardia');
    // The dot at the Świat says that something waits.
    assert.equal((await call('GET', '/api/character')).data.character.world?.glade ?? true, true);
  });

  test('the gifts come once, however many ask for them at a time', async () => {
    const before = await row();
    await glade();
    const { all } = e.startGifts(OLD.reputation, 120, content);
    const taps = await Promise.all([1, 2, 3, 4].map(() => call('POST', '/api/brotherhoods/place/start')));
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409, 409, 409], JSON.stringify(taps.map((one) => one.data.error)));
    const { started, place } = taps.find((one) => one.status === 200).data;
    assert.deepEqual([started.title, place.start], ['Stara Gwardia', null]);
    const now = await row();
    assert.deepEqual([now.gold - before.gold, now.system_points - before.system_points], [all.gold, all.systemPoints]);
    const held = JSON.parse(now.materials);
    for (const [key, count] of Object.entries(all.materials)) assert.equal(held[key], count, key);
    assert.deepEqual(Object.entries(all.parts).map(([key]) => JSON.parse(now.parts)[key]), Object.values(all.parts));
    // Not again, later or after a change of the Osada.
    const again = await at(NOON + DAY)('POST', '/api/brotherhoods/place/start');
    assert.deepEqual([again.status, again.data.error.code, (await glade(NOON + DAY)).start], [409, 'no_start', null]);
    assert.equal((await row()).gold, now.gold);
    // What was is kept, and the rest of the Osada is untouched.
    const kept = await osada();
    assert.deepEqual([kept.before, kept.relations, kept.reputation], [{ reputation: OLD.reputation, paid: NOON }, OLD.relations, {}]);
    // The title can be worn.
    const worn = await call('POST', '/api/achievements/title', { id: 'old-guard' });
    assert.deepEqual([worn.status, worn.data.achievements.worn], [200, 'Stara Gwardia']);
  });

  test('the new standings and their rewards count from nothing', async () => {
    await glade();
    const reach = async (points) => (await db()).prepare("UPDATE characters SET settlement = json_set(settlement, '$.reputation.hunters', ?)").bind(points).run();
    assert.equal((await call('POST', '/api/brotherhoods/place/start')).status, 200);
    await reach(POINTS[1]);
    const guild = (await glade()).guilds.find((one) => one.id === 'hunters');
    assert.deepEqual([guild.standing.name, guild.reward.standings], ['Znajomy', ['Znajomy']]);
    const claimed = await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: 'hunters' });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 200));
    assert.deepEqual((await osada()).rewarded, { hunters: 1 });
  });

  test('the perks of before go on for thirty days from the opening, or till the new standing gives more', async () => {
    const discount = async (now) => (await at(now)('GET', '/api/settlement')).data.settlement.forge.discount;
    const opened = await glade();
    const old = e.forgeDiscount(OLD.reputation.smiths, content);
    assert.ok(old > 0);
    assert.equal(await discount(NOON), old);
    const { until } = opened.start;
    // The Osada's card speaks of the gifts first.
    const card = async () => (await call('GET', '/api/settlement')).data.settlement;
    assert.equal((await card()).brotherhoodsGifts, true);
    // The day was written down with the first request the server had, and does not move for whoever comes later.
    const opening = async () => Number((await (await db()).prepare("SELECT value FROM server_settings WHERE key = 'glade_opened_at'").first()).value);
    const since = await opening();
    assert.equal(until, e.questPeriod('daily', since + 30 * DAY, content).endsAt);
    assert.deepEqual(opened.guilds.find((one) => one.id === 'smiths').before, { standing: 'Zaufany', until });
    assert.deepEqual([await discount(until - 1), await discount(until)], [old, 0]);
    assert.equal(await opening(), since);
    assert.equal((await glade(until)).start.until, null);
    // A new standing better than the old one counts at once.
    await call('POST', '/api/brotherhoods/place/start');
    const { brotherhoodsGifts, brotherhoods } = await card();
    assert.deepEqual([brotherhoodsGifts, brotherhoods.find((one) => one.id === 'smiths').before], [undefined, { standing: 'Zaufany', until }]);
    await (await db()).prepare("UPDATE characters SET settlement = json_set(settlement, '$.reputation.smiths', ?)").bind(POINTS[4]).run();
    assert.equal(await discount(NOON), e.forgeDiscount(POINTS[4], content));
    assert.equal((await glade()).guilds.find((one) => one.id === 'smiths').before, undefined);
  });

  test('whoever had no standing gets no window, and a new character neither', async () => {
    await (await db()).prepare("UPDATE characters SET settlement = '{}'").run();
    const place = await glade();
    assert.deepEqual([place.start, place.arrives], [null, true]);
    const none = await call('POST', '/api/brotherhoods/place/start');
    assert.deepEqual([none.status, none.data.error.code], [409, 'no_start']);
  });
});

describe('the game while BROTHERHOODS is off', () => {
  const { call: ask, db, signUp } = useServer({ SETTLEMENT: 'on', TEST_CLOCK: 'on' });
  test('nothing of the fresh start: the standings, their perks and the state stay, and nothing is written down', async () => {
    const { cookie } = await signUp('spokojna');
    const call = (method, path, body) => ask(method, path, { now: NOON, cookie, ...(body && { body }) });
    await call('POST', '/api/character', { name: 'Nowina', classId: 'mage', appearance: 'female' });
    const base = await db();
    await base.prepare('UPDATE characters SET level = 120, class_level = 99, tutorial = NULL, settlement = ?').bind(JSON.stringify(OLD)).run();
    const { settlement } = (await call('GET', '/api/settlement')).data;
    assert.deepEqual(settlement.brotherhoods.map((one) => [one.id, one.points]).filter(([, points]) => points > 0).sort(), Object.entries(OLD.reputation).sort());
    assert.equal(settlement.forge.discount, e.forgeDiscount(OLD.reputation.smiths, content));
    assert.equal(settlement.brotherhoods.some((one) => one.before), false);
    for (const [method, path] of [['GET', '/api/brotherhoods/place'], ['POST', '/api/brotherhoods/place/start']]) assert.equal((await call(method, path, method === 'POST' ? {} : undefined)).status, 404);
    const kept = JSON.parse((await base.prepare('SELECT settlement FROM characters').first()).settlement);
    assert.deepEqual([kept.reputation, kept.rewarded, 'before' in kept], [OLD.reputation, OLD.rewarded, false]);
    assert.equal(await base.prepare("SELECT value FROM server_settings WHERE key = 'glade_opened_at'").first(), null);
  });

  // 25.12.2026: the glade was in the game for about an hour, and the author
  // took it back („trzeba do poprzedniego stanu przywrócić”).
  test('off again: the standings of before with the points earned since on top, their rewards not waiting a second time, and nothing added twice', async () => {
    const { cookie } = await signUp('powrotna');
    const call = (method, path, body) => ask(method, path, { now: NOON, cookie, ...(body && { body }) });
    await call('POST', '/api/character', { name: 'Radosta', classId: 'warrior', appearance: 'female' });
    const base = await db();
    const mine = "(SELECT id FROM characters WHERE name = 'Radosta')";
    const stored = { reputation: { hunters: 40, herbalists: 30 }, relations: {}, before: { reputation: OLD.reputation, paid: 7 } };
    await base.prepare(`UPDATE characters SET level = 120, class_level = 99, tutorial = NULL, settlement = ? WHERE id = ${mine}`).bind(JSON.stringify(stored)).run();
    const osada = async () => (await call('GET', '/api/settlement')).data.settlement;
    const kept = async () => JSON.parse((await base.prepare(`SELECT settlement FROM characters WHERE id = ${mine}`).first()).settlement);
    const expected = { ...OLD.reputation, hunters: OLD.reputation.hunters + 40, herbalists: 30 };
    const points = async () => Object.fromEntries((await osada()).brotherhoods.map((one) => [one.id, one.points]).filter(([, count]) => count > 0));
    assert.deepEqual(await points(), expected);
    // Nothing waits for the standings of before: the gifts gave all of it.
    assert.equal((await osada()).brotherhoods.every((one) => !one.reward), true);
    for (const id of Object.keys(OLD.reputation)) assert.notEqual((await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: id })).status, 200, id);
    // A mere look saves the Osada (its board): the sum, once, and that the
    // gifts were taken.
    const after = await kept();
    assert.deepEqual([after.reputation, 'before' in after, after.gifted], [expected, false, 7]);
    assert.deepEqual(await points(), expected);
    // A place reached with the points on top still has its reward.
    await base.prepare(`UPDATE characters SET settlement = json_set(settlement, '$.reputation.herbalists', ?) WHERE id = ${mine}`).bind(POINTS[1]).run();
    assert.equal((await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: 'herbalists' })).status, 200);
  });

  // The author, the same evening: „daj te podarunki wszystkim pozostałym”.
  describe('the gifts for whoever had not taken them on the glade', () => {
    const MIGRATION = readFileSync(new URL('../migrations/0333_standing_gifts.sql', import.meta.url), 'utf8');
    const INSERT = MIGRATION.slice(MIGRATION.indexOf('INSERT INTO')).trim().replace(/;$/, '');
    const mine = "(SELECT id FROM characters WHERE name = 'Radosta')";
    let call;
    let base;

    // A character of the 120th level with the Osada as given, as the
    // migration finds it.
    beforeEach(async () => {
      const { cookie } = await signUp('pozostala');
      call = (method, path, body) => ask(method, path, { now: NOON, cookie, ...(body && { body }) });
      await call('POST', '/api/character', { name: 'Radosta', classId: 'warrior', appearance: 'female' });
      base = await db();
    });
    const begin = async (settlement) => {
      await base.prepare(`UPDATE characters SET level = 120, class_level = 99, tutorial = NULL, gold = 1000, settlement = ? WHERE id = ${mine}`).bind(JSON.stringify(settlement)).run();
      await base.prepare('DELETE FROM standing_gifts').run();
      await base.prepare(INSERT).run();
      return base.prepare(`SELECT level, reputation FROM standing_gifts WHERE character_id = ${mine}`).first();
    };
    const row = () => base.prepare(`SELECT * FROM characters WHERE id = ${mine}`).first();
    const osada = async () => (await call('GET', '/api/settlement')).data.settlement;

    test('the migration takes everybody with a standing but those who had them, and nobody without', async () => {
      const kept = async (settlement) => {
        const found = await begin(settlement);
        return found && [found.level, JSON.parse(found.reputation)];
      };
      assert.deepEqual(await kept(OLD), [120, OLD.reputation]);
      // Seen on the glade, the gifts not taken: the standings of before.
      assert.deepEqual(await kept({ reputation: { hunters: 5 }, before: { reputation: OLD.reputation } }), [120, OLD.reputation]);
      for (const settlement of [{ reputation: {}, before: { reputation: OLD.reputation, paid: 7 } }, { reputation: OLD.reputation, gifted: 7 }, { reputation: { hunters: 49 } }, { reputation: {} }, {}]) {
        assert.equal(await kept(settlement), null, JSON.stringify(settlement));
      }
    });

    test('they wait in the Osada by the standings and the level of that day, and come once', async () => {
      await begin(OLD);
      const { all } = e.startGifts(OLD.reputation, 120, content);
      // A higher standing and level reached since change nothing.
      await base.prepare(`UPDATE characters SET level = 130, settlement = json_set(settlement, '$.reputation.herbalists', ?) WHERE id = ${mine}`).bind(POINTS[4]).run();
      const { standingGifts } = await osada();
      assert.deepEqual([standingGifts.title, standingGifts.goods.find((good) => good.kind === 'gold').count], ['Stara Gwardia', all.gold]);
      const before = await row();
      const taps = await Promise.all([1, 2, 3, 4].map(() => call('POST', '/api/settlement/brotherhoods/gifts', {})));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409, 409, 409], JSON.stringify(taps.map((one) => one.data.error)));
      const { gifts, settlement } = taps.find((one) => one.status === 200).data;
      assert.deepEqual([gifts.title, settlement.standingGifts], ['Stara Gwardia', undefined]);
      const now = await row();
      assert.deepEqual([now.gold - before.gold, now.system_points - before.system_points], [all.gold, all.systemPoints]);
      for (const [key, count] of Object.entries(all.materials)) assert.equal(JSON.parse(now.materials)[key], count, key);
      for (const [key, count] of Object.entries(all.parts)) assert.equal(JSON.parse(now.parts)[key], count, key);
      for (const [key, count] of Object.entries(all.herbs)) assert.equal(JSON.parse(now.herbs)[key], count, key);
      const stored = JSON.parse(now.settlement);
      assert.deepEqual([stored.reputation, stored.rewarded, stored.gifted], [{ ...OLD.reputation, herbalists: POINTS[4] }, OLD.rewarded, NOON]);
      // Not again, whatever the table still held.
      const again = await call('POST', '/api/settlement/brotherhoods/gifts', {});
      assert.deepEqual([again.status, again.data.error.code, (await osada()).standingGifts], [409, 'no_gifts', undefined]);
      await base.prepare(`INSERT INTO standing_gifts (character_id, level, reputation) VALUES (${mine}, 120, ?)`).bind(JSON.stringify(OLD.reputation)).run();
      assert.equal((await call('POST', '/api/settlement/brotherhoods/gifts', {})).status, 409);
      const worn = await call('POST', '/api/achievements/title', { id: 'old-guard' });
      assert.deepEqual([worn.status, worn.data.achievements.worn], [200, 'Stara Gwardia']);
    });

    test('the dot of the Osada says that they wait, and nothing of it for a stranger', async () => {
      const waits = async () => (await call('GET', '/api/character')).data.character.settlementWaiting;
      // Every reward of the standings taken, and the acorns of the oak for them spent, so nothing else waits.
      const spent = e.oakPrivileges(content).slice(0, e.bonusAcorns(OLD.reputation, content)).map(({ id }) => id);
      await begin({ ...OLD, rewarded: Object.fromEntries(content.settlement.brotherhoods.map(({ id }) => [id, POINTS.length - 1])), oak: { leaves: spent } });
      assert.equal(await waits(), true);
      await base.prepare('DELETE FROM standing_gifts').run();
      assert.equal(await waits(), false);
      await begin({});
      assert.equal((await osada()).standingGifts, undefined);
      assert.equal((await call('POST', '/api/settlement/brotherhoods/gifts', {})).status, 409);
    });
  });
});
