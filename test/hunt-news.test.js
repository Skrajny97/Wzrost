// Wieści z wyprawy (1581 A; the author, 8.12.2026: „ok” to its variant A,
// with the results): an exploration is simulated as it sets out and kept
// (hunt_runs, migration 0195), its news on the way tell what it has met by
// now, at the moments of the real time, and its report tells the same.
// Once the news have told a faint it can no longer be called back
// (src/engine/hunt-news.js, src/server/hunts.js). A Szybkie polowanie,
// over as it starts, has no news, and nothing of it is kept once its report
// has come (test/set-out-rules.test.js). The names are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { allNews, faintMoment, huntNews, newsMoment, simulateHunt } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { calm, content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;

describe('the news of an exploration on its way', () => {
  const when = { startedAt: 1_000_000, endsAt: 1_000_000 + 60 * MINUTE, minutes: 60 };

  test('a moment of the exploration comes at its share of the real wait', () => {
    assert.equal(newsMoment(0, when), when.startedAt);
    assert.equal(newsMoment(30 * MINUTE, when), when.startedAt + 30 * MINUTE);
    // A mount's shorter wait, or a skip, brings every moment that much sooner.
    const shorter = { ...when, endsAt: when.startedAt + 45 * MINUTE };
    assert.equal(newsMoment(40 * MINUTE, shorter), when.startedAt + 30 * MINUTE);
    assert.equal(newsMoment(60 * MINUTE, shorter), shorter.endsAt);
  });

  // An exploration as the engine gives it, cut to what the news read: a
  // fight won, a find of gold, a chest, a find of nothing, a gathering, and
  // a fight lost, after which the character faints, though 5 fights were
  // planned.
  const fainted = {
    result: 'fainted',
    maxHp: 200,
    plannedFights: 5,
    items: [{ base: 'axe', rarity: 'rare' }],
    fights: [
      { index: 0, t: 10 * MINUTE, won: true, hpAfter: 150, elite: false, enemies: [{ name: 'Bóbr', monsterId: 'beaver', level: 3 }] },
      {
        index: 1,
        t: 25 * MINUTE,
        won: false,
        hpAfter: 0,
        elite: true,
        enemies: [
          // Several of one kind fight with their numbers (encounterCombatants).
          { name: 'Chmara komarów 1', monsterId: 'mosquitoes', level: 3 },
          { name: 'Chmara komarów 2', monsterId: 'mosquitoes', level: 3 },
          { name: 'Bóbr', monsterId: 'beaver', level: 4 },
        ],
      },
    ],
    entries: [
      { t: 10 * MINUTE, type: 'fight', fight: 0, text: 'Walka.' },
      { t: 15 * MINUTE, type: 'find', find: 'gold', text: 'Postać znajduje 12 złota.' },
      // A chest's item: its place among the exploration's items.
      { t: 16 * MINUTE, type: 'find', find: 'chest', item: 0, text: 'W skrzynce: Topór.' },
      { t: 18 * MINUTE, type: 'find', find: 'nothing', text: 'Nic ciekawego.' },
      { t: 20 * MINUTE, type: 'gather', text: 'Zbiór.' },
      { t: 25 * MINUTE, type: 'fight', fight: 1, text: 'Walka.' },
    ],
  };

  // As migration 0344 did with 0.8.91 to the explorations under way: more HP
  // for the whole exploration, its fights as they were fought.
  test('the HP left is a share of its most in that fight, whatever everyone\'s HP became on the way', () => {
    const { character, equipped } = typicalCharacter('warrior', 120, content);
    // Creatures as weak as outside the trips, so that it wins its way through.
    const hunt = simulateHunt({ character, equipped, hp: 1e6, name: 'Mira', areaId: 'black-tarn', minutes: 60, seed: 'news-hp' }, calm);
    const told = allNews(hunt, when).filter((one) => one.kind === 'fight').map((one) => one.hp);
    assert.ok(told.length > 2 && told.some((hp) => hp > 0 && hp < 100), `${told}`);
    assert.deepEqual(told, hunt.fights.map((fight) => Math.round((100 * fight.hpAfter) / hunt.maxHp)));
    const grown = { ...hunt, hpStart: hunt.hpStart * 3, hpEnd: hunt.hpEnd * 3, maxHp: hunt.maxHp * 3 };
    assert.deepEqual(allNews(grown, when).filter((one) => one.kind === 'fight').map((one) => one.hp), told);
  });

  test("each fight with its number of those planned, its creatures, its result and the HP left; each find but the finds of nothing", () => {
    const news = allNews(fainted, when);
    assert.deepEqual(news, [
      {
        at: when.startedAt + 10 * MINUTE,
        kind: 'fight',
        number: 1,
        of: 5,
        foes: [{ name: 'Bóbr', count: 1, monsterId: 'beaver', level: 3 }],
        won: true,
        hp: 75,
        end: null,
        elite: false,
        champion: false,
      },
      { at: when.startedAt + 15 * MINUTE, kind: 'find', find: 'gold', text: 'Postać znajduje 12 złota.' },
      { at: when.startedAt + 16 * MINUTE, kind: 'find', find: 'chest', text: 'W skrzynce: Topór.', base: 'axe', rarity: 'rare' },
      {
        at: when.startedAt + 25 * MINUTE,
        kind: 'fight',
        // „Walka 2 z 5”: the faint does not show before its time.
        number: 2,
        of: 5,
        foes: [
          { name: 'Chmara komarów', count: 2, monsterId: 'mosquitoes', level: 3 },
          { name: 'Bóbr', count: 1, monsterId: 'beaver', level: 4 },
        ],
        won: false,
        hp: 0,
        end: 'fainted',
        elite: true,
        champion: false,
      },
    ]);
  });

  test('only what has come by now, and when the next news comes', () => {
    const at = (minutes) => huntNews(fainted, { ...when, now: when.startedAt + minutes * MINUTE });
    assert.deepEqual(at(5), { news: [], next: { at: when.startedAt + 10 * MINUTE, kind: 'fight', number: 1, of: 5 } });
    const twelve = at(12);
    assert.deepEqual(
      twelve.news.map((one) => one.kind),
      ['fight'],
    );
    assert.deepEqual(twelve.next, { at: when.startedAt + 15 * MINUTE, kind: 'find' });
    assert.deepEqual(at(20).next, { at: when.startedAt + 25 * MINUTE, kind: 'fight', number: 2, of: 5 });
    const done = at(25);
    assert.equal(done.news.length, 4);
    assert.equal(done.next, null);
  });

  test("the faint's moment of the exploration's time, none for one that ends otherwise", () => {
    assert.equal(faintMoment(fainted), 25 * MINUTE);
    assert.equal(faintMoment({ ...fainted, result: 'escaped' }), null);
    assert.equal(faintMoment({ ...fainted, result: 'success' }), null);
  });

  test("a real exploration's news follow its fights and finds, in order", () => {
    const { character, equipped } = typicalCharacter('warrior', 12, content);
    for (const seed of ['wiesci-1', 'wiesci-2', 'wiesci-3']) {
      const hunt = simulateHunt({ character, equipped, hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes: 60, seed }, content);
      const news = allNews(hunt, when);
      const fights = news.filter((one) => one.kind === 'fight');
      assert.ok(fights.length >= 1, seed);
      // The numbers of several of one kind are left out.
      assert.ok(fights.every((one) => one.foes.every((foe) => foe.count === 1 || !/ \d+$/.test(foe.name))));
      assert.equal(fights.length, hunt.fights.length);
      assert.ok(hunt.plannedFights >= hunt.fights.length);
      fights.forEach((one, index) => {
        assert.equal(one.number, index + 1);
        assert.equal(one.of, hunt.plannedFights);
        assert.equal(one.won, hunt.fights[index].won ?? null);
        assert.ok(one.hp >= 0 && one.hp <= 100);
        assert.equal(
          one.foes.reduce((sum, foe) => sum + foe.count, 0),
          hunt.fights[index].enemies.length,
        );
      });
      for (let index = 1; index < news.length; index++) assert.ok(news[index].at >= news[index - 1].at);
      assert.ok(news.every((one) => one.at >= when.startedAt && one.at <= when.endsAt));
      const finds = news.filter((one) => one.kind === 'find');
      assert.ok(finds.every((one) => ['gold', 'chest', 'resource', 'time'].includes(one.find) && one.text));
      // A chest shows its item.
      assert.ok(finds.filter((one) => one.find === 'chest').every((one) => content.basesById[one.base]));
      assert.equal(finds.length, hunt.entries.filter((entry) => entry.type === 'find' && entry.find !== 'nothing').length);
    }
  });
});

describe('Wieści z wyprawy through the API', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('zwiadowczyni'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zwiadowczyni', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 12, class_level = 12, xp = 0, hp = 99999').run();
  });

  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds);
  const hunt = (body = {}) => call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, ...body } });
  const news = async () => (await call('GET', '/api/hunts/news', { cookie })).data.news;
  const activity = async () => (await sql('SELECT * FROM activities')).first();
  const kept = async () => (await sql('SELECT * FROM hunt_runs')).first();
  // The exploration `share` of its way along: its start and end moved so.
  async function along(share) {
    const { started_at: startedAt, ends_at: endsAt } = await activity();
    const start = Date.now() - Math.round(share * (endsAt - startedAt));
    await (await sql('UPDATE activities SET started_at = ?, ends_at = ?', start, start + endsAt - startedAt)).run();
  }

  test('set out, it is simulated and kept; the news tell what has come by now, and the report the same', async () => {
    assert.equal((await hunt()).status, 201);
    const row = await activity();
    const run = await kept();
    assert.equal(run.seed, row.seed);
    const stored = JSON.parse(run.hunt);
    assert.equal(run.faint_at, faintMoment(stored));
    assert.ok(stored.fights.length >= 1);

    // Halfway: only what has come, and the moment of the next.
    await along(0.5);
    const before = Date.now();
    const half = await news();
    const after = Date.now();
    const moved = await activity();
    assert.equal(half.startedAt, moved.started_at);
    const all = allNews(stored, { startedAt: moved.started_at, endsAt: moved.ends_at, minutes: 30 });
    assert.deepEqual(half.items, all.slice(0, half.items.length));
    assert.ok(half.items.every((item) => item.at <= after));
    const coming = all[half.items.length];
    if (coming) {
      assert.ok(coming.at > before);
      assert.equal(half.next.at, coming.at);
      assert.equal(half.next.kind, coming.kind);
    } else assert.equal(half.next, null);

    // Back: all of it, and the report claimed tells the same fights.
    await along(1);
    const whole = await news();
    assert.deepEqual(whole.items, allNews(stored, { startedAt: whole.startedAt, endsAt: (await activity()).ends_at, minutes: 30 }));
    assert.equal(whole.next, null);
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200);
    const { report } = claimed.data;
    assert.deepEqual(
      report.fights.map((fight) => [fight.won ?? null, fight.enemies.map((enemy) => enemy.name)]),
      stored.fights.map((fight) => [fight.won ?? null, fight.enemies.map((enemy) => enemy.name)]),
    );
    assert.equal(report.result, stored.result);
    // Claimed, nothing is kept, and no news are told.
    assert.equal(await kept(), null);
    assert.equal(await news(), null);
  });

  test('once the news have told a faint, the exploration can no longer be called back; before, it can', async () => {
    assert.equal((await hunt()).status, 201);
    // A faint at the exploration's 10th minute of 30.
    await (await sql('UPDATE hunt_runs SET faint_at = ?', 10 * MINUTE)).run();
    await along(0.5);
    const refused = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'fainted_on_way');
    assert.ok(await kept());
    assert.ok(await activity());
    // Before the news tell it, the call back goes as ever.
    await along(0.1);
    const called = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(called.status, 200);
    assert.equal(await activity(), null);
    assert.equal(await kept(), null);
  });

  test('a Szybkie polowanie, claimed as it starts, leaves nothing kept; one that set out before the news has none', async () => {
    assert.equal((await call('POST', '/api/hunts/quick', { cookie, body: { areaId: 'windfalls-edge' } })).status, 200);
    assert.equal(await kept(), null);
    await (await sql('UPDATE characters SET hp = 99999')).run();
    assert.equal((await hunt()).status, 201);
    // As one set out before 0.6.70: no run kept, claimed as before.
    await (await sql('DELETE FROM hunt_runs')).run();
    assert.equal(await news(), null);
    await along(1);
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200);
    assert.ok(claimed.data.report.fights.length >= 1);
  });
});

describe("Wieści z wyprawy of a Przymierze's trip", () => {
  const { call, db, signUp } = useServer();
  const cookies = {};
  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds);
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });

  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await (await sql('UPDATE characters SET level = 30, class_level = 30, hp = 99999 WHERE name = ?', name)).run();
  }

  beforeEach(async () => {
    await player('pierwsza', 'Pierwsza');
    await player('druga', 'Druga');
    const { data } = await as('pierwsza', 'POST', '/api/party/invite', { name: 'Druga' });
    assert.equal((await as('druga', 'POST', '/api/party/accept', { partyId: data.party.id })).status, 200);
  });

  test("the trip is simulated with its crew as it sets out, and its report tells the same", async () => {
    const went = await as('druga', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 });
    assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 400));
    const row = await (await sql("SELECT a.* FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = 'Druga'")).first();
    const run = await (await sql('SELECT * FROM hunt_runs WHERE character_id = ?', row.character_id)).first();
    assert.equal(run.seed, row.seed);
    const stored = JSON.parse(run.hunt);
    // The copy of the other went with it.
    assert.deepEqual(
      (stored.partners ?? []).map((partner) => partner.name),
      ['Pierwsza'],
    );
    const items = (await as('druga', 'GET', '/api/hunts/news')).data.news.items;
    assert.ok(Array.isArray(items));
    await (await sql('UPDATE activities SET started_at = started_at - 86400000, ends_at = ? WHERE character_id = ?', Date.now() - 1, row.character_id)).run();
    const claimed = await as('druga', 'POST', '/api/hunts/claim');
    assert.equal(claimed.status, 200);
    assert.deepEqual(
      claimed.data.report.fights.map((fight) => fight.won ?? null),
      stored.fights.map((fight) => fight.won ?? null),
    );
  });
});
