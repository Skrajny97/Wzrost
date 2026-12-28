// Niebo życzeń, New Year's Eve and New Year's Day (the author, 22.12.2026;
// data/winter.json, `newyear`; src/engine/newyear.js, src/server/newyear.js):
// on 31 December and on 1 January, Polish time, each character lights one
// firework a day with a wish whose premium runs for a day; every firework
// gives Punkty Systemu and Punkty Czasu, the first one the portrait's
// background. Off without NEWYEAR; "test" plays both days in ten minutes.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { fireworksOf, newYearDay, skyPlace, wishEffects, withFirework } from '../src/engine/newyear.js';
import { questPeriod } from '../src/engine/quests.js';
import { cosmeticBlock } from '../src/engine/cosmetics.js';
import { limitedGoods } from '../src/engine/limited-goods.js';
import { omenLines, weekAt, weekChance, weekFactor } from '../src/engine/weeks.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.winter.newyear;
const HOUR = 3600000;
// A moment of the two days by the Polish clock (CET, an hour ahead of UTC).
const eve = (hour, minute = 0) => Date.UTC(2026, 11, 31, hour - 1, minute);
const newDay = (hour, minute = 0) => Date.UTC(2027, 0, 1, hour - 1, minute);
const dayAt = (now, trial = false) => newYearDay(questPeriod('daily', now, content), now, trial);

describe('Niebo życzeń (engine)', () => {
  test('it is there on 31 December and 1 January, whole days by the Polish clock, one new year', () => {
    assert.equal(dayAt(eve(0) - 1), null);
    assert.deepEqual(dayAt(eve(0)), { key: '2027', year: 2027, eve: true, midnightAt: newDay(0), endsAt: newDay(0) });
    assert.equal(dayAt(newDay(0) - 1).eve, true);
    assert.deepEqual(dayAt(newDay(0)), { key: '2027', year: 2027, eve: false, midnightAt: newDay(0), endsAt: newDay(24) });
    assert.equal(dayAt(newDay(24)), null);
  });

  test('on the test version the two days take five minutes each, over and over', () => {
    const round = 600000 * Math.floor(Date.UTC(2026, 11, 22, 12) / 600000);
    const first = dayAt(round, true);
    assert.deepEqual([first.eve, first.midnightAt - round, first.year], [true, 300000, 2027]);
    const second = dayAt(round + 300000, true);
    assert.deepEqual([second.eve, second.key], [false, first.key]);
    assert.notEqual(dayAt(round + 600000, true).key, first.key);
  });

  test('a firework is kept with its other day, not with an older year, and leaves the rest of the winter', () => {
    const one = { wish: 'strength', at: eve(20), x: 40, y: 20 };
    const two = { wish: 'luck', at: newDay(11), x: 60, y: 30 };
    const first = withFirework({ wigilia: '2026', taken: [1] }, dayAt(eve(20)), one);
    assert.deepEqual(first, { wigilia: '2026', taken: [1], newyear: { key: '2027', eve: one } });
    assert.deepEqual(withFirework(first, dayAt(newDay(11)), two).newyear, { key: '2027', eve: one, day: two });
    assert.deepEqual(fireworksOf(first, '2028'), { key: '2028' });
    assert.deepEqual(fireworksOf(null, '2027'), { key: '2027' });
  });

  test("a wish's premium runs for a day; the same wish on both days does not add up", () => {
    const lit = (wish, at) => ({ wish, at, x: 1, y: 1 });
    const stored = { newyear: { key: '2027', eve: lit('strength', eve(20)), day: lit('strength', newDay(10)) } };
    const now = newDay(11);
    assert.deepEqual(wishEffects(stored, now, rules), [{ kind: 'xp', value: 10, wish: 'strength', until: newDay(10) + 24 * HOUR }]);
    const two = { newyear: { ...stored.newyear, day: lit('wealth', newDay(10)) } };
    assert.deepEqual(wishEffects(two, now, rules).map((one) => one.kind), ['gold', 'xp']);
    assert.deepEqual(wishEffects(two, eve(20) + 24 * HOUR, rules).map((one) => one.kind), ['gold']);
    assert.deepEqual(wishEffects(null, now, rules), []);
  });

  test("the wish of luck adds up with the week of the New Year's own bonus, and no chance goes past certain", () => {
    // 28 December to 3 January: the 53rd week, 5% more chance of an item.
    for (const now of [eve(18), newDay(12)]) {
      const { week } = weekAt(now, content);
      assert.deepEqual(week.effects.filter((effect) => effect.kind === 'items').map((effect) => effect.value), [5]);
      const wished = { ...week, effects: [...week.effects, { kind: 'items', value: rules.value, wish: 'luck' }] };
      // The two shares are added, not multiplied: 15% more of the chance.
      assert.equal(weekFactor(wished, 'items'), 1.15);
      assert.ok(Math.abs(weekChance(0.2, wished, 'items') - 0.23) < 1e-9);
      assert.equal(weekChance(0.95, wished, 'items'), 1);
      // The other wishes stand alone in that week.
      for (const wish of rules.wishes.filter((one) => one.id !== 'luck')) assert.equal(weekFactor({ ...week, effects: [...week.effects, { kind: wish.kind, value: rules.value }] }, wish.kind), 1.1);
    }
  });

  test('on trial its goods are sold every day, to the end of the month', () => {
    const summer = Date.UTC(2027, 6, 10, 10);
    assert.deepEqual(limitedGoods(summer, content), []);
    assert.deepEqual(limitedGoods(summer, content, false, ['newyear']).map(({ id, endsAt }) => [id, endsAt]), [['frame-newyear', Date.UTC(2027, 6, 31, 22)], ['aura-newyear', Date.UTC(2027, 6, 31, 22)], ['newyear-night', Date.UTC(2027, 6, 31, 22)]]);
  });

  test('a place in the sky is two numbers of 0 to 100', () => {
    assert.deepEqual(skyPlace(12.4, 250), { x: 12, y: 100 });
    assert.equal(skyPlace('12', 3), null);
    assert.equal(skyPlace(Number.NaN, 3), null);
  });

  test("a report names the wish that changed its result", () => {
    const hunt = { xp: 100, week: { effects: [{ kind: 'xp', value: 10, wish: 'strength' }] } };
    assert.deepEqual(omenLines(hunt, content), ['Życzenie Siła: +10% XP z walk.']);
  });

  test('its outfit is for every class, with the portrait, the walk and the rider of both looks in every skin tone', () => {
    const outfit = content.cosmeticsById['newyear-night'];
    assert.equal(outfit.classId, undefined);
    for (const { id: classId } of content.classes) assert.equal(cosmeticBlock(outfit.id, {}, { systemPoints: 800, mount: null, classId, sale: { price: 800 } }, content), null);
    for (const kind of ['portraits', 'walkers', 'riders'])
      for (const appearance of ['male', 'female'])
        for (const tone of ['', ...content.skins.map((skin) => `-${skin.id}`)])
          assert.ok(existsSync(new URL(`../src/client/art/${kind}/${outfit.look}-${appearance}${tone}.png`, import.meta.url)), `${kind} ${appearance}${tone}`);
  });

  test('the sky, the background and its four wishes are in the game', () => {
    assert.ok(existsSync(new URL(`../src/client${rules.scene}`, import.meta.url)));
    assert.equal(content.cosmeticsById[rules.background].event, 'newyear');
    assert.equal(new Set(rules.wishes.map((wish) => wish.kind)).size, 4);
  });
});

describe('Niebo życzeń (server)', () => {
  const server = useServer({ TEST_CLOCK: 'on', NEWYEAR: 'on' });
  const { call, db, signUp } = server;
  let cookie;
  // The sessions last past the new year (30 days from today's sign-up).
  const signIn = async (login) => {
    const { cookie: own } = await signUp(login);
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.UTC(2028, 0, 1)).run();
    return own;
  };
  beforeEach(async () => {
    cookie = await signIn('iskra');
    await call('POST', '/api/character', { cookie, now: eve(9), body: { name: 'Iskra', classId: 'mage', appearance: 'female' } });
  });

  test('a firework a day: its points, the background with the first one, and the sky with the others', async () => {
    assert.equal((await call('GET', '/api/newyear', { cookie, now: eve(0) - HOUR })).data.newyear, null);
    const before = (await call('GET', '/api/character', { cookie, now: eve(18) })).data.character;
    const first = await call('POST', '/api/newyear', { cookie, now: eve(18), body: { wish: 'strength', x: 50, y: 20 } });
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.reward, { systemPoints: 50, timePoints: 50, background: true, both: false });
    assert.equal(first.data.character.systemPoints, before.systemPoints + 50);
    assert.ok(first.data.character.cosmetics.owned.includes('bg-newyear'));
    assert.deepEqual([first.data.newyear.lit.wish, first.data.newyear.other], ['strength', false]);
    assert.deepEqual([first.data.sky.count, first.data.sky.latest], [1, []]);
    assert.equal((await call('POST', '/api/newyear', { cookie, now: eve(19), body: { wish: 'luck', x: 50, y: 20 } })).data.error.code, 'newyear_lit');

    const other = await signIn('drugi');
    await call('POST', '/api/character', { cookie: other, now: eve(20), body: { name: 'Drugi', classId: 'warrior', appearance: 'male' } });
    const seen = (await call('GET', '/api/newyear/sky?after=0', { cookie: other, now: eve(20) })).data.sky;
    assert.deepEqual(seen.latest.map(({ name, wish }) => [name, wish]), [['Iskra', 'strength']]);
    assert.deepEqual((await call('GET', `/api/newyear/sky?after=${seen.last}`, { cookie: other, now: eve(20) })).data.sky.latest, []);

    const second = await call('POST', '/api/newyear', { cookie, now: newDay(12), body: { wish: 'wealth', x: 10, y: 90 } });
    assert.deepEqual(second.data.reward, { systemPoints: 50, timePoints: 50, background: false, both: true });
    assert.equal((await call('POST', '/api/newyear', { cookie, now: newDay(24), body: { wish: 'wealth', x: 10, y: 90 } })).data.error.code, 'newyear_closed');

    // Both days: the achievement waits, with its title.
    const events = (await call('GET', '/api/achievements', { cookie, now: newDay(13) })).data.achievements.groups.find((group) => group.id === 'events');
    const sky = events.list.find((one) => one.id === 'newyear-sky');
    assert.deepEqual([sky.ready, sky.title], [true, 'Ogniomistrzyni']);
  });

  test("the character's view: the event on, the wishes running with their premiums, and the week kept with an exploration", async () => {
    const at = async (now) => (await call('GET', '/api/character', { cookie, now })).data.character.newyear;
    assert.deepEqual(await at(eve(9)), { on: true, eve: true, lit: false, wishes: [] });
    await call('POST', '/api/newyear', { cookie, now: newDay(20), body: { wish: 'luck', x: 50, y: 20 } });
    const wish = { id: 'luck', name: 'Szczęście', short: '+10% szansy na przedmiot w łupach', until: newDay(44) };
    assert.deepEqual(await at(newDay(21)), { on: true, eve: false, lit: true, wishes: [wish] });
    assert.deepEqual(await at(newDay(30)), { on: false, eve: false, lit: false, wishes: [wish] });
    assert.equal(await at(newDay(45)), null);
  });

  test('its goods are sold on its two days only, to any class', async () => {
    await (await db()).prepare("UPDATE characters SET system_points = 2000 WHERE name = 'Iskra'").run();
    const buy = (now, id) => call('POST', '/api/cosmetics/buy', { cookie, now, body: { id } });
    assert.equal((await buy(eve(0) - 1000, 'frame-newyear')).data.error.code, 'not_on_sale');
    assert.deepEqual((await buy(eve(0), 'frame-newyear')).data.bought, { id: 'frame-newyear', name: 'Wybiła północ', price: 300 });
    assert.equal((await buy(newDay(24) - 1000, 'aura-newyear')).status, 200);
    // The outfit without a class, worn by a mage.
    const worn = await call('POST', '/api/cosmetics/wear', { cookie, now: (await buy(newDay(20), 'newyear-night')) && newDay(21), body: { kind: 'outfit', id: 'newyear-night' } });
    assert.equal(worn.data.character.cosmetics.outfit, 'newyear-night');
    assert.equal((await buy(newDay(12), 'bg-newyear')).data.error.code, 'event_only');
  });

  test('the last second of 30 December shows nothing of it, the first of 31 December everything', async () => {
    await (await db()).prepare("UPDATE characters SET system_points = 2000 WHERE name = 'Iskra'").run();
    const seen = async (now) => {
      const { character } = (await call('GET', '/api/character', { cookie, now })).data;
      const { groups } = (await call('GET', '/api/achievements', { cookie, now })).data.achievements;
      return {
        window: (await call('GET', '/api/newyear', { cookie, now })).data.newyear !== null,
        view: character.newyear !== null,
        goods: character.limitedGoods.map((good) => good.id).filter((id) => id.includes('newyear')),
        achievement: groups.some((group) => group.list.some((one) => one.id === 'newyear-sky')),
      };
    };
    const last = eve(0) - 1000;
    assert.deepEqual(await seen(last), { window: false, view: false, goods: [], achievement: false });
    for (const id of ['newyear-night', 'frame-newyear', 'aura-newyear']) assert.equal((await call('POST', '/api/cosmetics/buy', { cookie, now: last, body: { id } })).data.error.code, 'not_on_sale');
    assert.equal((await call('POST', '/api/newyear', { cookie, now: last, body: { wish: 'luck', x: 50, y: 20 } })).data.error.code, 'newyear_closed');
    const first = await seen(eve(0));
    assert.deepEqual({ ...first, goods: first.goods.sort() }, { window: true, view: true, goods: ['aura-newyear', 'frame-newyear', 'newyear-night'], achievement: true });
  });

  test('what was bought and won stays for good: worn, taken off and put on again months later, sold to nobody', async () => {
    await (await db()).prepare("UPDATE characters SET system_points = 2000 WHERE name = 'Iskra'").run();
    const own = { outfit: 'newyear-night', frame: 'frame-newyear', aura: 'aura-newyear' };
    for (const id of Object.values(own)) assert.equal((await call('POST', '/api/cosmetics/buy', { cookie, now: eve(12), body: { id } })).status, 200);
    await call('POST', '/api/newyear', { cookie, now: eve(18), body: { wish: 'luck', x: 50, y: 20 } });
    await call('POST', '/api/newyear', { cookie, now: newDay(18), body: { wish: 'luck', x: 50, y: 20 } });
    const later = Date.UTC(2027, 4, 20, 12);
    const wear = async (kind, id) => (await call('POST', '/api/cosmetics/wear', { cookie, now: later, body: { kind, id } })).data.character.cosmetics[kind];
    for (const [kind, id] of [...Object.entries(own), ['background', 'bg-newyear']]) {
      assert.equal(await wear(kind, id), id);
      assert.equal(await wear(kind, null), null);
      assert.equal(await wear(kind, id), id);
    }
    // The page still knows them by name, and the shop sells none of them.
    const known = (await call('GET', '/api/content', { now: later })).data.cosmetics.items.map((item) => item.id);
    for (const id of [...Object.values(own), 'bg-newyear']) assert.ok(known.includes(id), id);
    const { character } = (await call('GET', '/api/character', { cookie, now: later })).data;
    assert.deepEqual([character.newyear, character.limitedGoods.some((good) => good.id.includes('newyear'))], [null, false]);
    // The title of both fireworks can still be claimed and worn.
    assert.equal((await call('POST', '/api/achievements/claim', { cookie, now: later, body: { id: 'newyear-sky' } })).status, 200);
    assert.equal((await call('POST', '/api/achievements/title', { cookie, now: later, body: { id: 'newyear-sky' } })).data.achievements.worn, 'Ogniomistrzyni');
  });

  test('an unknown wish or a place outside the sky lights nothing', async () => {
    for (const body of [{ wish: 'gold', x: 1, y: 1 }, { wish: 'luck', x: null, y: 1 }, {}]) assert.equal((await call('POST', '/api/newyear', { cookie, now: eve(18), body })).data.error.code, 'invalid_firework');
  });
});

describe('Niebo życzeń, turned off', () => {
  const server = useServer({ TEST_CLOCK: 'on', NEWYEAR: 'off' });
  test('nothing of it without NEWYEAR, also on its days: no event, no goods, no achievement', async () => {
    const { call, db, signUp } = server;
    const { cookie } = await signUp('cisza');
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.UTC(2028, 0, 1)).run();
    await call('POST', '/api/character', { cookie, now: eve(9), body: { name: 'Cisza', classId: 'mage', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET system_points = 2000 WHERE name = 'Cisza'").run();
    assert.equal((await call('GET', '/api/newyear', { cookie, now: eve(18) })).data.newyear, null);
    assert.equal((await call('POST', '/api/newyear', { cookie, now: eve(18), body: { wish: 'luck', x: 1, y: 1 } })).data.error.code, 'newyear_closed');
    const { character } = (await call('GET', '/api/character', { cookie, now: eve(18) })).data;
    assert.equal(character.newyear, null);
    assert.equal(character.limitedGoods.some((good) => good.id.includes('newyear')), false);
    assert.equal((await call('POST', '/api/cosmetics/buy', { cookie, now: eve(18), body: { id: 'aura-newyear' } })).data.error.code, 'not_on_sale');
    const page = (await call('GET', '/api/content', { now: eve(18) })).data;
    assert.equal(page.winter.newyear, null);
    assert.equal(page.cosmetics.items.some((item) => item.id.includes('newyear')), false);
    const { groups } = (await call('GET', '/api/achievements', { cookie, now: eve(18) })).data.achievements;
    assert.deepEqual(groups.find((group) => group.id === 'events').list.map((one) => one.id), ['andrzejki-fortune']);
  });
});
