// Szczodre Gody (1044; data/winter.json): the calendar of 1–24 December, a
// reward a day for coming into the game, each character its own, a day
// missed lost (1044.1a A), the 24th the winter set (1044.2 B), cosmetics of
// the event the Sklep Systemu does not sell; where WINTER is "test" every
// day plays as a day of the calendar. The camp's decorations of the days
// taken are the character's for good, each turned on or off in „Ozdoby
// Obozu”, and all the windows taken earn „Zimowy wygląd”, the winter look
// outside December (the author, 1.12.2026). The winter set bought for Punkty
// Systemu before the 24th window gives it for nothing comes back in points
// (the author, 24.12.2026); the characters that took that window before the
// game kept the purchases say themselves what they had bought (3441 A).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, test } from 'node:test';

import { explorationGold } from '../src/engine/mining.js';
import { questPeriod } from '../src/engine/quests.js';
import {
  campDecorationSwitched,
  campDecorations,
  winterBoughtState,
  winterCampPeriod,
  winterDecorationsOwned,
  winterLookEarned,
  winterLookShown,
  winterLookSwitched,
  winterQuestList,
  winterRefund,
  winterRefundAnswer,
  winterRefundQuestion,
  winterTakenState,
  winterToday,
} from '../src/engine/winter.js';
import { answerWinterRefund, campLooksView, winterGainSql, winterQuestsPeriod, winterSeason } from '../src/server/winter.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
const calendar = content.winter.calendar;

describe('the days of Szczodre Gody (engine)', () => {
  test('the calendar runs from the 1st to the 24th of December, the camp to the 31st; on test every day', () => {
    assert.deepEqual(winterToday('2026-12-01', calendar), { period: '2026-12', day: 1 });
    assert.deepEqual(winterToday('2026-12-24', calendar), { period: '2026-12', day: 24 });
    assert.equal(winterToday('2026-12-25', calendar), null);
    assert.equal(winterToday('2026-11-30', calendar), null);
    assert.equal(winterToday('2027-01-01', calendar), null);
    assert.equal(winterCampPeriod('2026-12-31', content.winter.camp), '2026-12');
    assert.equal(winterCampPeriod('2027-01-01', content.winter.camp), null);
    // On test, a day of a calendar of its month, those after the 24th as the 24th.
    assert.deepEqual(winterToday('2026-11-17', calendar, true), { period: 'test-2026-11', day: 17 });
    assert.deepEqual(winterToday('2026-11-30', calendar, true), { period: 'test-2026-11', day: 24 });
  });

  test("a decoration of a day taken is the character's for good (the author, 1.12.2026)", () => {
    const december = { period: '2026-12', day: 12 };
    const stored = winterTakenState(winterTakenState(null, { period: '2026-12', day: 3 }, content), december, content);
    assert.deepEqual(stored, { period: '2026-12', taken: [3, 12], decorations: ['podlaznniczka'] });
    assert.deepEqual(winterDecorationsOwned(stored, content), ['podlaznniczka']);
    // A day taken in the stored calendar counts as owned, of whatever year.
    assert.deepEqual(winterDecorationsOwned({ period: '2025-12', taken: [3, 12, 19] }, content), ['podlaznniczka', 'snopek']);
    // Next year's calendar keeps them, and the day's winter quests stay
    // with the day taken.
    const quests = { key: '2027-12-01', minutes: 40, fish: 0, dishes: 0, claimed: ['fir'], chest: false };
    const next = winterTakenState({ ...stored, taken: [3, 12, 19], quests }, { period: '2027-12', day: 1 }, content);
    assert.deepEqual(next, { period: '2027-12', taken: [1], decorations: ['podlaznniczka', 'snopek'], quests });
    // Each with its calendar's day, on until turned off; off, then on again.
    const off = campDecorationSwitched(next, 'snopek', false, content);
    assert.deepEqual(campDecorations(off, content), [
      { id: 'podlaznniczka', day: 12, spot: 'fire-string', on: true },
      { id: 'snopek', day: 19, spot: 'fire-side', on: false },
    ]);
    assert.deepEqual(campDecorations(campDecorationSwitched(off, 'snopek', true, content), content), [
      { id: 'podlaznniczka', day: 12, spot: 'fire-string', on: true },
      { id: 'snopek', day: 19, spot: 'fire-side', on: true },
    ]);
    assert.deepEqual(campDecorations(null, content), []);
  });

  // The author, 27.12.2026, of the camp's new board (CAMP_BOARD): „No i trzeba
  // pamiętać tutaj też o rozmieszczeniu wszystkich istniejących już Ozdób”.
  test('on the camp’s new board each decoration has a place of its own: one another had sent off stands there too, and only those turned off there stay off', () => {
    const on = (stored, apart = true) => campDecorations(stored, content, apart).filter((one) => one.on).map((one) => one.id);
    // On the old one the crystal has sent the well off; the scarecrow was turned off by hand.
    const old = { decorations: ['decor-well', 'decor-crystal', 'decor-scarecrow'], off: ['decor-well', 'decor-scarecrow'] };
    assert.deepEqual([on(old, false), on(old)], [['decor-crystal'], ['decor-well', 'decor-crystal']]);
    // Turned off on the new one, a decoration stays off, its old place-mates or not.
    const without = campDecorationSwitched(old, 'decor-well', false, content, true);
    assert.deepEqual([on(without), without.off], [['decor-crystal'], ['decor-well', 'decor-scarecrow']]);
    const all = campDecorationSwitched(campDecorationSwitched(without, 'decor-well', true, content, true), 'decor-scarecrow', true, content, true);
    assert.deepEqual(on(all), ['decor-well', 'decor-scarecrow', 'decor-crystal']);
    // Back on the old board one stands in a place again, and what is chosen there is asked anew.
    assert.deepEqual(on(all, false), ['decor-well', 'decor-scarecrow']);
    const back = campDecorationSwitched(all, 'decor-crystal', true, content);
    assert.deepEqual([on(back, false), on(back)], [['decor-scarecrow', 'decor-crystal'], ['decor-well', 'decor-scarecrow', 'decor-crystal']]);
  });

  test('the pieces of the winter set bought before it comes for nothing: back at the price paid in the same calendar; in the first one, which kept no prices before 0.8.70, at the whole price', () => {
    const set = calendar.days[23].cosmetics;
    const in2026 = { period: '2026-12', day: 24 };
    const in2027 = { period: '2027-12', day: 24 };
    assert.deepEqual(winterRefund(null, in2026, set, [], content), { points: 0, items: [] });
    // Bought at the discount of the last day, and one before 0.8.70.
    const stored = winterBoughtState({ period: '2026-12', taken: [1] }, '2026-12', 'aura-sniezyca', 250);
    assert.deepEqual(stored, { period: '2026-12', taken: [1], bought: { period: '2026-12', paid: { 'aura-sniezyca': 250 } } });
    assert.deepEqual(winterRefund(stored, in2026, set, ['bg-szczodre', 'aura-sniezyca', 'frame-gold'], content), {
      points: 400,
      items: [
        { id: 'bg-szczodre', points: 150 },
        { id: 'aura-sniezyca', points: 250 },
      ],
    });
    // Next year: what was bought or given this year does not come back.
    assert.equal(winterRefund(stored, in2027, set, set, content).points, 0);
    assert.equal(winterRefund(winterBoughtState(stored, '2027-12', 'frame-szron', 300), in2027, set, set, content).points, 300);
    // Without the set (a day missed) nothing comes back.
    assert.equal(winterRefund(stored, in2026, [], set, content).points, 0);
  });

  test('the 24th window taken before 0.8.70: a piece out of the order the window writes was bought, and comes back once (the migration)', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE characters (id INTEGER PRIMARY KEY, system_points INTEGER, winter TEXT, cosmetics TEXT, version INTEGER)');
    const [frame, background, aura] = calendar.days[23].cosmetics;
    const all = Array.from({ length: 24 }, (_, index) => index + 1);
    const cases = [
      [['bg-camp', frame, background, aura], all, 0],
      [[aura, 'bg-camp', frame, background], all, 500],
      [[background, frame, aura], all, 150],
      [[frame, 'bg-camp', background, aura], all, 300],
      [[frame, background, 'bg-camp', aura], all, 450],
      [[aura, background, frame, 'bg-camp'], all, 650],
      [[frame, aura, background], all, 800],
      // A day missed, or the 24th still waiting: nothing here.
      [[frame, aura, background], all.slice(1), null],
      [[frame, aura, background], all.slice(0, 23), null],
    ];
    const add = db.prepare('INSERT INTO characters VALUES (?, 10, ?, ?, 1)');
    for (const [index, [owned, taken]] of cases.entries()) add.run(index, JSON.stringify({ period: '2026-12', taken, lookEarned: true }), JSON.stringify({ owned }));
    add.run(cases.length, null, null);
    const migration = readFileSync(new URL('../migrations/0298_winter_refund.sql', import.meta.url), 'utf8');
    for (let run = 0; run < 2; run += 1) db.exec(migration);
    for (const [index, [owned, , points]] of cases.entries()) {
      const row = db.prepare('SELECT * FROM characters WHERE id = ?').get(index);
      assert.equal(row.system_points, 10 + (points ?? 0), owned.join(' '));
      const { refunded, lookEarned } = JSON.parse(String(row.winter));
      assert.deepEqual([refunded, lookEarned], [points === null ? undefined : { period: '2026-12', points, early: true }, true]);
      // What is left to ask about is what did not come back (3441 A).
      const question = winterRefundQuestion(JSON.parse(String(row.winter)), content);
      assert.equal(question?.back.reduce((sum, piece) => sum + piece.price, 0) ?? null, points, owned.join(' '));
    }
    assert.equal(db.prepare('SELECT winter FROM characters WHERE id = ?').get(cases.length)?.winter, null);
  });

  test('the characters marked by the migration are asked what else they had bought, the points already back telling for which pieces; nobody else, and once (3441 A)', () => {
    const [frame, background, aura] = calendar.days[23].cosmetics;
    const { prices } = calendar.sale;
    const marked = (points, more = { early: true }) => ({ period: '2026-12', taken: [24], lookEarned: true, refunded: { period: '2026-12', points, ...more } });
    const pieces = (ids) => ids.map((id) => ({ id, price: prices[id] }));
    for (const [points, items, back] of [
      [0, [frame, background, aura], []],
      [150, [frame, aura], [background]],
      [300, [background, aura], [frame]],
      [450, [aura], [frame, background]],
      [500, [frame, background], [aura]],
      [650, [frame], [background, aura]],
      [800, [background], [frame, aura]],
    ]) {
      assert.deepEqual(winterRefundQuestion(marked(points), content), { items: pieces(items), back: pieces(back) }, String(points));
      // Every piece asked about brings its whole price, and all of them the whole set's.
      assert.equal(points + winterRefundAnswer(marked(points), items, content).points, 950);
      // One whose points are back already brings nothing.
      if (back.length > 0) assert.equal(winterRefundAnswer(marked(points), [items[0], back[0]], content), null);
    }
    // Nobody without the mark: no calendar, one whose window gave the points back, one that answered; nor where nothing is left to ask.
    for (const stored of [null, {}, { period: '2026-12', taken: [1] }, marked(500, {}), marked(500, { answered: [] }), marked(950), marked(200)]) {
      assert.equal(winterRefundQuestion(stored, content), null, JSON.stringify(stored));
      assert.equal(winterRefundAnswer(stored, [], content), null);
    }
    // The answer takes the mark's place, with the pieces ticked, each once; the rest stays.
    const { early, ...kept } = marked(500).refunded;
    assert.equal(early, true);
    assert.deepEqual(winterRefundAnswer(marked(500), [background, frame, frame], content), { points: 450, state: { ...marked(500), refunded: { ...kept, points: 950, answered: [frame, background] } } });
    assert.deepEqual(winterRefundAnswer(marked(500), [], content), { points: 0, state: { ...marked(500), refunded: { ...kept, points: 500, answered: [] } } });
    for (const ids of [undefined, null, frame, { [frame]: true }, ['frame-gold'], [frame, null]]) assert.equal(winterRefundAnswer(marked(500), ids, content), null, JSON.stringify(ids));
  });

  test('all the windows taken earn the winter look, shown outside December only with its switch on', () => {
    const all = Array.from({ length: 24 }, (_, index) => index + 1);
    const before = { period: '2026-12', taken: all.slice(0, 23) };
    assert.equal(winterLookEarned(before, content), false);
    const after = winterTakenState(before, { period: '2026-12', day: 24 }, content);
    assert.equal(after.lookEarned, true);
    // Kept for good, and a stored calendar with all its days counts too.
    assert.equal(winterLookEarned(winterTakenState(after, { period: '2027-12', day: 1 }, content), content), true);
    assert.equal(winterLookEarned({ period: '2026-12', taken: all }, content), true);
    // A missed day earns nothing.
    assert.equal(winterTakenState({ period: '2026-12', taken: all.slice(1, 23) }, { period: '2026-12', day: 24 }, content).lookEarned, undefined);
    // December shows it to everyone; outside it, the switch earned and on.
    assert.equal(winterLookShown(null, '2026-12', content), true);
    assert.equal(winterLookShown(after, null, content), false);
    assert.equal(winterLookShown(winterLookSwitched(after, true), null, content), true);
    assert.equal(winterLookShown(winterLookSwitched(before, true), null, content), false);
  });

  test("taking the day keeps the day's winter quests (before 0.5.73 they were lost)", () => {
    const quests = { key: '2026-12-01', minutes: 120, fish: 2, dishes: 1, claimed: ['branches'], chest: false };
    const stored = winterTakenState({ period: '2026-12', taken: [], quests }, { period: '2026-12', day: 1 }, content);
    assert.deepEqual(stored, { period: '2026-12', taken: [1], quests });
  });
});

describe('the calendar of Szczodre Gody (1044)', () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on' });
  let cookie;
  // Noon of a day of December 2026, Polish time.
  const december = questPeriod('daily', Date.UTC(2026, 11, 1, 11), content).startsAt + 12 * 3600000;
  const noon = (day) => december + (day - 1) * DAY;
  const row = async () =>
    (await db())
      .prepare('SELECT gold, time_points, system_points, card_packs, potions, foreign_stacks, scrolls, steady_scrolls, cosmetics, winter FROM characters WHERE name = ?')
      .bind('Kolędniczka')
      .first();
  const look = async (day) => (await call('GET', '/api/winter', { cookie, now: noon(day) })).data.winter;
  const take = (day) => call('POST', '/api/winter', { cookie, now: noon(day) });

  beforeEach(async () => {
    ({ cookie } = await signUp('koledniczka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kolędniczka', classId: 'mage', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET level = 64 WHERE name = 'Kolędniczka'").run();
    // The session lasts past December's days (30 days from today's sign-up),
    // to the next summer for the camp's decorations and the winter look.
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.UTC(2028, 0, 1)).run();
  });

  test('all of December the camp stands under snow, and the decorations of the days taken stand in it all year', async () => {
    const camp = async (day) => {
      const { winterCamp, winterLook, winterLookSwitch, campDecorations } = (await call('GET', '/api/character', { cookie, now: noon(day) })).data.character;
      return { winterCamp, winterLook, winterLookSwitch, decorations: campDecorations.map((one) => `${one.id}:${one.on}`) };
    };
    assert.deepEqual(await camp(0), { winterCamp: null, winterLook: false, winterLookSwitch: null, decorations: [] });
    assert.deepEqual(await camp(1), { winterCamp: true, winterLook: true, winterLookSwitch: null, decorations: [] });
    await (await db()).prepare("UPDATE characters SET winter = '{\"period\":\"2026-12\",\"taken\":[12,19]}' WHERE name = 'Kolędniczka'").run();
    assert.deepEqual((await camp(20)).decorations, ['podlaznniczka:true', 'snopek:true']);
    // The winter camp stays to the 31st, after the calendar's last day; the
    // decorations stay after it, in the camp's own look.
    assert.deepEqual(await camp(31), { winterCamp: true, winterLook: true, winterLookSwitch: null, decorations: ['podlaznniczka:true', 'snopek:true'] });
    assert.deepEqual(await camp(32), { winterCamp: null, winterLook: false, winterLookSwitch: null, decorations: ['podlaznniczka:true', 'snopek:true'] });
  });

  test("the 12th's decoration is the character's for good, with its name and picture for „Ozdoby Obozu”", async () => {
    const answer = await take(12);
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.equal(answer.data.reward.decoration.id, 'podlaznniczka');
    assert.deepEqual(JSON.parse((await row()).winter).decorations, ['podlaznniczka']);
    assert.deepEqual(answer.data.character.campDecorations, [{ id: 'podlaznniczka', day: 12, spot: 'fire-string', on: true, name: 'Podłaźniczka', art: 'podlaznniczka', gender: 'f' }]);
    // Next summer too.
    const july = await call('GET', '/api/character', { cookie, now: noon(32) + 190 * DAY });
    assert.deepEqual(
      july.data.character.campDecorations.map((one) => one.id),
      ['podlaznniczka'],
    );
  });

  test('„Ozdoby Obozu”: a decoration owned turned off and on; one not owned, unknown or a switch not given refused', async () => {
    const decorate = (body, day = 20) => call('POST', '/api/camp/decorations', { cookie, now: noon(day), body });
    await (await db()).prepare("UPDATE characters SET winter = '{\"period\":\"2026-12\",\"taken\":[12]}' WHERE name = 'Kolędniczka'").run();
    const off = await decorate({ id: 'podlaznniczka', on: false });
    assert.equal(off.status, 200, JSON.stringify(off.data));
    assert.deepEqual(
      off.data.character.campDecorations.map((one) => [one.id, one.on]),
      [['podlaznniczka', false]],
    );
    // The board's view leaves it out, in December and after it.
    const shown = async (day) => (await call('GET', '/api/character', { cookie, now: noon(day) })).data.character.campDecorations.filter((one) => one.on);
    assert.deepEqual(await shown(20), []);
    assert.deepEqual(await shown(40), []);
    assert.deepEqual(JSON.parse((await row()).winter).off, ['podlaznniczka']);
    // The snopek is not the character's yet; an unknown id neither.
    const notOwned = await decorate({ id: 'snopek', on: false });
    assert.deepEqual([notOwned.status, notOwned.data.error.code, notOwned.data.error.message], [404, 'no_decoration', 'Nie masz takiej ozdoby.']);
    assert.equal((await decorate({ id: 'choinka', on: true })).data.error.code, 'no_decoration');
    assert.equal((await decorate({ id: 'podlaznniczka', on: 'tak' })).data.error.code, 'invalid_switch');
    // On again, outside December too.
    const on = await decorate({ id: 'podlaznniczka', on: true }, 40);
    assert.equal(on.status, 200, JSON.stringify(on.data));
    assert.deepEqual((await shown(40)).map((one) => one.id), ['podlaznniczka']);
  });

  test('„Ozdoby Obozu” for Punkty Systemu (#292): bought once, standing at once, its place-mates off; refused without the points, owned or not sold', async () => {
    const buy = (id, day = 40) => call('POST', '/api/camp/decorations/buy', { cookie, now: noon(day), body: { id } });
    const points = async () => (await row()).system_points;
    await (await db()).prepare("UPDATE characters SET system_points = 120, system_points_paid = 100 WHERE name = 'Kolędniczka'").run();
    // The well (75) stands by the path to the Kopalnia.
    const well = await buy('decor-well');
    assert.equal(well.status, 200, JSON.stringify(well.data));
    assert.deepEqual(well.data.bought, { id: 'decor-well', name: 'Studnia', price: 75 });
    assert.equal(await points(), 45);
    // The points won in the game go first: 20 of them, then 55 of those paid.
    const paid = await (await db()).prepare("SELECT system_points_paid FROM characters WHERE name = 'Kolędniczka'").first();
    assert.equal(paid.system_points_paid, 45);
    assert.deepEqual(
      well.data.character.campDecorations.map((one) => [one.id, one.spot, one.on]),
      [['decor-well', 'east', true]],
    );
    // Owned, refused; the System's crystal (100) of the same place, with 45, too.
    const again = await buy('decor-well');
    assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'owned', 'Masz już tę ozdobę.']);
    const short = await buy('decor-crystal');
    assert.deepEqual([short.status, short.data.error.code, short.data.error.message], [409, 'not_enough_points', 'Brakuje Punktów Systemu.']);
    assert.equal(await points(), 45);
    // Bought with more points, it takes the place: the well goes off.
    await (await db()).prepare("UPDATE characters SET system_points = 150 WHERE name = 'Kolędniczka'").run();
    const crystal = await buy('decor-crystal');
    assert.equal(crystal.status, 200, JSON.stringify(crystal.data));
    assert.deepEqual(
      crystal.data.character.campDecorations.map((one) => [one.id, one.on]),
      [
        ['decor-well', false],
        ['decor-crystal', true],
      ],
    );
    // The well on again sends the crystal off.
    const switched = await call('POST', '/api/camp/decorations', { cookie, now: noon(40), body: { id: 'decor-well', on: true } });
    assert.deepEqual(
      switched.data.character.campDecorations.map((one) => [one.id, one.on]),
      [
        ['decor-well', true],
        ['decor-crystal', false],
      ],
    );
    // The calendar's decorations and Mikołaj's sleigh are not sold; an unknown id neither.
    for (const [id, code, status] of [
      ['podlaznniczka', 'not_sold', 404],
      ['sanie', 'not_sold', 404],
      ['choinka', 'no_decoration', 404],
    ]) {
      const refused = await buy(id);
      assert.deepEqual([refused.status, refused.data.error.code], [status, code], id);
    }
    assert.equal(await points(), 50);
  });

  test('the look of the whole camp (#292): bought for 2000 Punktów Systemu in the Sklep Systemu, worn and taken off', async () => {
    const wear = (id) => call('POST', '/api/cosmetics/wear', { cookie, now: noon(40), body: { kind: 'campStyle', id } });
    // Not owned, refused.
    assert.notEqual((await wear('camp-style-future')).status, 200);
    await (await db()).prepare("UPDATE characters SET system_points = 2200 WHERE name = 'Kolędniczka'").run();
    const bought = await call('POST', '/api/cosmetics/buy', { cookie, now: noon(40), body: { id: 'camp-style-future' } });
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.equal((await row()).system_points, 200);
    assert.deepEqual([bought.data.character.campStyle, bought.data.character.cosmetics.campStyle], [null, null]);
    const worn = await wear('camp-style-future');
    assert.equal(worn.status, 200, JSON.stringify(worn.data));
    assert.deepEqual([worn.data.character.campStyle, worn.data.character.cosmetics.campStyle], ['future', 'camp-style-future']);
    // The camp's own look back.
    const plain = await call('POST', '/api/cosmetics/wear', { cookie, now: noon(40), body: { kind: 'campStyle', id: null } });
    assert.equal(plain.status, 200, JSON.stringify(plain.data));
    assert.deepEqual([plain.data.character.campStyle, plain.data.character.cosmetics.campStyle], [null, null]);
    // „Stary Obóz” changes nothing without the camp's new board (CAMP_BOARD), so
    // without it nobody buys it.
    await (await db()).prepare("UPDATE characters SET system_points = 700 WHERE name = 'Kolędniczka'").run();
    const old = await call('POST', '/api/cosmetics/buy', { cookie, now: noon(40), body: { id: 'camp-style-old', price: 500 } });
    assert.deepEqual([old.status >= 400, (await row()).system_points], [true, 700], JSON.stringify(old.data));
    const { items } = (await call('GET', '/api/content', { cookie, now: noon(40) })).data.cosmetics;
    assert.deepEqual(items.filter(({ kind }) => kind === 'campStyle').map(({ id }) => id), ['camp-style-future']);
  });

  test('„Zimowy wygląd”: refused before all the windows, earned by the 24th, kept; outside December the look only, while on', async () => {
    const look = (on, day) => call('POST', '/api/winter/look', { cookie, now: noon(day), body: { on } });
    const view = async (day) => (await call('GET', '/api/character', { cookie, now: noon(day) })).data.character;
    const refused = await look(true, 40);
    assert.deepEqual([refused.status, refused.data.error.code], [403, 'look_locked']);
    assert.equal(refused.data.error.message, 'Zimowy wygląd dostaniesz za wszystkie 24 okienka kalendarza Szczodrych Godów.');
    // The 1st to the 23rd taken, then the 24th: earned, off at first.
    await (await db())
      .prepare("UPDATE characters SET winter = ? WHERE name = 'Kolędniczka'")
      .bind(JSON.stringify({ period: '2026-12', taken: Array.from({ length: 23 }, (_, index) => index + 1) }))
      .run();
    assert.equal((await take(24)).status, 200);
    assert.equal(JSON.parse((await row()).winter).lookEarned, true);
    const january = await view(40);
    assert.deepEqual([january.winterCamp, january.winterLook, january.winterLookSwitch], [null, false, { on: false }]);
    // On: the winter look outside December, and nothing of the season.
    const on = await look(true, 40);
    assert.equal(on.status, 200, JSON.stringify(on.data));
    assert.deepEqual([on.data.character.winterCamp, on.data.character.winterLook, on.data.character.winterLookSwitch], [null, true, { on: true }]);
    const summer = await view(40 + 180);
    assert.deepEqual([summer.winterCamp, summer.winterLook], [null, true]);
    assert.equal(summer.quests.winter, undefined);
    assert.equal((await call('GET', '/api/winter', { cookie, now: noon(40) })).data.winter, null);
    // Off again.
    const off = await look(false, 40);
    assert.deepEqual([off.data.character.winterLook, off.data.character.winterLookSwitch], [false, { on: false }]);
    // A stored calendar with every day taken counts as earned too.
    await (await db())
      .prepare("UPDATE characters SET winter = ? WHERE name = 'Kolędniczka'")
      .bind(JSON.stringify({ period: '2026-12', taken: Array.from({ length: 24 }, (_, index) => index + 1) }))
      .run();
    assert.equal((await look(true, 40)).status, 200);
  });

  test('outside its days there is no calendar and nothing to take', async () => {
    const before = await call('GET', '/api/winter', { cookie, now: noon(0) });
    assert.equal(before.status, 200, JSON.stringify(before.data));
    assert.equal(before.data.winter, null);
    assert.equal(await look(25), null);
    const closed = await take(25);
    assert.equal(closed.status, 409);
    assert.equal(closed.data.error.code, 'winter_closed');
  });

  test("each day once, its gold from the minutes of exploring at the character's level; a day missed is lost", async () => {
    const first = await look(1);
    assert.deepEqual([first.today, first.taken, first.days.length], [1, false, 24]);
    const perHour = explorationGold(64, content);
    assert.equal(first.days[0].gold, Math.round((perHour * 30) / 60 / 5) * 5);
    assert.deepEqual(
      first.days.map((day) => day.state),
      ['today', ...Array(23).fill('later')],
    );
    const before = await row();
    const answer = await take(1);
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.deepEqual([answer.data.winter.today, answer.data.winter.taken], [1, true]);
    assert.equal(answer.data.reward.day, 1);
    const after = await row();
    assert.equal(after.gold - before.gold, first.days[0].gold);
    assert.equal(after.time_points - before.time_points >= 10, true);
    // Once a day.
    const again = await take(1);
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'winter_taken');
    // The 2nd missed: lost on the 3rd, which waits.
    const third = await look(3);
    assert.deepEqual(
      third.days.slice(0, 4).map((day) => day.state),
      ['taken', 'missed', 'today', 'later'],
    );
  });

  test('potions into the bag as got from others, scrolls to their columns, packs and Punkty Systemu', async () => {
    const before = await row();
    assert.equal((await take(2)).status, 200);
    const potions = await row();
    assert.equal(JSON.parse(potions.potions)['lesser-speed'], 2);
    assert.equal(JSON.parse(potions.foreign_stacks)['potion:lesser-speed'], 2);
    assert.equal((await take(4)).status, 200);
    assert.equal((await take(6)).status, 200);
    assert.equal((await take(7)).status, 200);
    assert.equal((await take(14)).status, 200);
    const after = await row();
    assert.deepEqual(
      [after.card_packs - before.card_packs, after.scrolls - before.scrolls, after.steady_scrolls - before.steady_scrolls, after.system_points - before.system_points],
      [1, 1, 1, 5],
    );
    assert.deepEqual(JSON.parse(after.winter), { period: '2026-12', taken: [2, 4, 6, 7, 14] });
  });

  // Potions take no places since #337 (the author, 15.12.2026: „nie będą
  // liczone do pojemności plecaka”); before, a full bag kept them waiting.
  test('a full bag takes the potions all the same', async () => {
    const database = await db();
    // Every place of the bag taken by rings.
    const { bagUsed, bagCapacity } = (await call('GET', '/api/character', { cookie })).data.character;
    const { id } = await database.prepare("SELECT id FROM characters WHERE name = 'Kolędniczka'").first();
    await database.prepare('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, 0 FROM n').bind(bagCapacity - bagUsed, id, JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] })).run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.bagUsed, bagCapacity);
    const taken = await take(2);
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.equal(JSON.parse((await row()).potions)['lesser-speed'], 2);
    assert.equal((await look(2)).taken, true);
  });

  test('the 24th gives the winter set for all the windows taken, which the shop does not sell before its sale and the character can wear', async () => {
    // The day before the sale of the 12th to the 24th (limited-goods.test.js).
    const buy = await call('POST', '/api/cosmetics/buy', { cookie, now: noon(11), body: { id: 'frame-szron' } });
    assert.equal(buy.status, 409);
    assert.equal(buy.data.error.code, 'event_only');
    // The 1st to the 23rd taken (the author, 18.11.2026: the set only for
    // all 24 days).
    const period = `2026-12`;
    await (await db())
      .prepare("UPDATE characters SET winter = ? WHERE name = 'Kolędniczka'")
      .bind(JSON.stringify({ period, taken: Array.from({ length: 23 }, (_, index) => index + 1) }))
      .run();
    assert.equal((await look(24)).full, true);
    const before = await row();
    const answer = await take(24);
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.deepEqual(
      answer.data.reward.cosmetics.map((one) => one.id),
      ['frame-szron', 'bg-szczodre', 'aura-sniezyca'],
    );
    assert.deepEqual(answer.data.character.cosmetics.owned, ['frame-szron', 'bg-szczodre', 'aura-sniezyca']);
    assert.equal((await row()).card_packs - before.card_packs, 2);
    const worn = await call('POST', '/api/cosmetics/wear', { cookie, body: { kind: 'frame', id: 'frame-szron' } });
    assert.equal(worn.status, 200);
    assert.equal(worn.data.character.cosmetics.frame, 'frame-szron');
    // Owned once, not again.
    assert.equal((await call('POST', '/api/cosmetics/buy', { cookie, body: { id: 'frame-szron' } })).data.error.code, 'owned');
  });

  test('the set bought before the 24th window gives it: the Punkty Systemu paid come back with the window, from both shops', async () => {
    const [frame, background, aura] = calendar.days[23].cosmetics;
    const taken = Array.from({ length: 23 }, (_, index) => index + 1);
    await (await db()).prepare("UPDATE characters SET system_points = 1000, winter = ? WHERE name = 'Kolędniczka'").bind(JSON.stringify({ period: '2026-12', taken })).run();
    // The aura in the calendar's window at its whole price, the frame in the
    // Sklep Systemu on the 24th, half the price.
    assert.equal((await call('POST', '/api/winter/buy', { cookie, now: noon(15), body: { id: aura } })).status, 200);
    assert.equal((await call('POST', '/api/cosmetics/buy', { cookie, now: noon(24), body: { id: frame } })).status, 200);
    assert.equal((await row()).system_points, 1000 - 500 - 150);
    // The window says so before it is opened.
    assert.equal((await look(24)).refund, 650);
    const answer = await take(24);
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.equal(answer.data.reward.refund, 650);
    assert.equal((await row()).system_points, 1000);
    const stored = JSON.parse((await row()).winter);
    assert.deepEqual([stored.taken.length, stored.refunded, stored.lookEarned], [24, { period: '2026-12', points: 650 }, true]);
    assert.deepEqual(JSON.parse((await row()).cosmetics).owned, [aura, frame, background]);
    // Once: the window is open, nothing waits any more.
    assert.equal((await take(24)).data.error.code, 'winter_taken');
    assert.equal((await look(24)).refund, 0);
    assert.equal((await row()).system_points, 1000);
  });

  describe('the question of the set bought before 0.8.70 (3441 A)', () => {
    const [frame, background, aura] = calendar.days[23].cosmetics;
    const taken = Array.from({ length: 24 }, (_, index) => index + 1);
    // The character as the migration left it: `points` back already.
    const early = { period: '2026-12', early: true };
    const set = async (refunded) =>
      (await db())
        .prepare("UPDATE characters SET system_points = 100, cosmetics = ?, winter = ? WHERE name = 'Kolędniczka'")
        .bind(JSON.stringify({ owned: [aura, frame, background], frame }), JSON.stringify({ period: '2026-12', taken, lookEarned: true, off: ['snopek'], ...(refunded && { refunded }) }))
        .run();
    const asked = async (day) => (await call('GET', '/api/winter', { cookie, now: noon(day) })).data.refundQuestion;
    const answer = (ids, day = 24) => call('POST', '/api/winter/refund', { cookie, now: noon(day), body: { ids } });
    const kept = async () => {
      const { system_points: points, winter, cosmetics } = await row();
      return { points, winter: JSON.parse(winter), cosmetics: JSON.parse(cosmetics) };
    };

    test('asked with the names, the kinds and the whole prices, on the last day and after the calendar too; nobody else is', async () => {
      const piece = (id, name, kind) => ({ id, price: calendar.sale.prices[id], name, kind });
      const question = { items: [piece(frame, 'Szron', 'frame'), piece(background, 'Szczodre Gody', 'background')], back: [piece(aura, 'Śnieżyca', 'aura')] };
      await set({ ...early, points: 500 });
      assert.deepEqual(await asked(24), question);
      // The calendar's days are over, the question still waits.
      const later = await call('GET', '/api/winter', { cookie, now: noon(40) });
      assert.deepEqual(later.data, { winter: null, refundQuestion: question });
      // A character that got its points with the window, and one with no calendar at all.
      await set({ period: '2026-12', points: 500 });
      assert.equal(await asked(24), null);
      await set(null);
      assert.equal(await asked(24), null);
      assert.deepEqual([(await answer([])).data.error.code, (await answer([frame])).data.error.code, (await kept()).points], ['refund_closed', 'refund_closed', 100]);
    });

    test('the pieces ticked bring their whole price, once and for good, kept with what was ticked; none ticked, nothing', async () => {
      await set({ ...early, points: 500 });
      const before = await kept();
      const got = await answer([frame]);
      assert.equal(got.status, 200, JSON.stringify(got.data));
      assert.deepEqual([got.data.refund, got.data.character.systemPoints], [300, 400]);
      const after = { ...before, points: 400, winter: { ...before.winter, refunded: { period: '2026-12', points: 800, answered: [frame] } } };
      assert.deepEqual(await kept(), after);
      // Never asked again, and the piece left out brings nothing any more.
      assert.equal(await asked(24), null);
      const again = await answer([background]);
      assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'refund_closed', 'Odpowiedź jest już zapisana.']);
      assert.deepEqual(await kept(), after);
      // Nothing was bought: an answer too, months later as well.
      await set({ ...early, points: 0 });
      const none = await answer([], 200);
      assert.deepEqual([none.status, none.data.refund, (await kept()).points, (await kept()).winter.refunded], [200, 0, 100, { period: '2026-12', points: 0, answered: [] }]);
      assert.equal(await asked(200), null);
    });

    test('two answers at once count once: the one that came first; a piece already back, one from outside the set and no list bring nothing', async () => {
      await set({ ...early, points: 500 });
      const before = await kept();
      for (const ids of [[aura], [frame, aura], ['frame-gold'], [frame, 7], frame, null, undefined]) {
        const refused = await answer(ids);
        assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [400, 'refund_unknown', 'Za to nie ma zwrotu.'], JSON.stringify(ids));
      }
      assert.deepEqual(await kept(), before);
      // The other answer comes between this one's read and its write.
      let first = null;
      const racing = meanwhile(await db(), /^UPDATE characters SET system_points = system_points \+/, async () => {
        first = await answer([background]);
      });
      await assert.rejects(answerWinterRefund({ request: posted('/api/winter/refund', cookie, { ids: [frame, background] }), env: { DB: racing }, now: noon(24) }), { status: 409, code: 'character_changed' });
      assert.deepEqual([racing.done, first.status, first.data.refund], [true, 200, 150]);
      assert.deepEqual(await kept(), { ...before, points: 250, winter: { ...before.winter, refunded: { period: '2026-12', points: 650, answered: [background] } } });
    });
  });

  test('a day missed: the 24th gives its packs without the set, which the window sells from the 12th to the 24th', async () => {
    const buy = (day, id) => call('POST', '/api/winter/buy', { cookie, now: noon(day), body: { id } });
    await (await db()).prepare("UPDATE characters SET system_points = 900 WHERE name = 'Kolędniczka'").run();
    // Before the 12th the sale is closed, and the set already lost on the 2nd.
    const second = await look(2);
    assert.equal(second.full, false);
    assert.equal(second.days[23].setLost, true);
    assert.deepEqual([second.sale.open, second.sale.fromDay], [false, 12]);
    assert.deepEqual(
      second.sale.items.map((item) => [item.id, item.price, item.owned, item.kind]),
      [
        ['frame-szron', 300, false, 'frame'],
        ['bg-szczodre', 150, false, 'background'],
        ['aura-sniezyca', 500, false, 'aura'],
      ],
    );
    assert.equal((await buy(11, 'frame-szron')).data.error.code, 'sale_closed');
    // From the 12th: bought for its price, once; a piece outside the set, or
    // too few points, not.
    const bought = await buy(12, 'aura-sniezyca');
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.equal(bought.data.text, 'Kupione: Śnieżyca. Założysz to w Sklepie Systemu.');
    assert.equal((await row()).system_points, 400);
    assert.ok(bought.data.character.cosmetics.owned.includes('aura-sniezyca'));
    assert.equal(bought.data.winter.sale.items.find((item) => item.id === 'aura-sniezyca').owned, true);
    assert.equal((await buy(12, 'aura-sniezyca')).data.error.code, 'sale_owned');
    assert.equal((await buy(12, 'frame-gold')).data.error.code, 'sale_unknown');
    assert.equal((await buy(13, 'frame-szron')).status, 200);
    const short = await buy(13, 'bg-szczodre');
    assert.equal(short.status, 409);
    assert.equal(short.data.error.message, 'Brakuje Ci Punktów Systemu: potrzeba 150.');
    // The 24th: two packs, no set, nothing lost from what was bought.
    const before = await row();
    const last = await take(24);
    assert.equal(last.status, 200, JSON.stringify(last.data));
    assert.equal((await row()).card_packs - before.card_packs, 2);
    assert.deepEqual([last.data.reward.refund, (await row()).system_points], [0, before.system_points]);
    assert.deepEqual(JSON.parse((await row()).cosmetics).owned.sort(), ['aura-sniezyca', 'frame-szron']);
    // After the calendar, nothing more to buy.
    assert.equal((await buy(25, 'bg-szczodre')).data.error.code, 'sale_closed');
  });
});

describe('the calendar where WINTER is "test"', () => {
  const { call, signUp } = useServer({ TEST_CLOCK: 'on', WINTER: 'test' });

  test('runs on a day of November as that day of a calendar of its own', async () => {
    const { cookie } = await signUp('probna');
    await call('POST', '/api/character', { cookie, body: { name: 'Próbna', classId: 'mage', appearance: 'female' } });
    const now = questPeriod('daily', Date.UTC(2026, 10, 17, 11), content).startsAt + 12 * 3600000;
    const winter = (await call('GET', '/api/winter', { cookie, now })).data.winter;
    assert.equal(winter.today, 17);
    assert.equal((await call('POST', '/api/winter', { cookie, now })).status, 200);
  });
});

describe('the winter quests of Szczodre Gody (1044.4)', () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', WINTER: 'test' });
  let cookie;
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const row = async () => (await db()).prepare("SELECT gold, time_points, card_packs, winter FROM characters WHERE name = 'Zimowa'").first();

  beforeEach(async () => {
    ({ cookie } = await signUp('zimowa'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zimowa', classId: 'warrior', appearance: 'female' } });
  });

  test('below the professions only the fir branches are open, and the chest waits for them alone', () => {
    const facts = { fishingOpen: false, cookingOpen: false, fishingLevel: 1, cookingLevel: 1 };
    const key = '2026-12-05';
    const stored = { quests: { key, minutes: 100, fish: 0, dishes: 0, claimed: [], chest: false } };
    const { quests, chest } = winterQuestList(stored, key, facts, 10, content);
    assert.deepEqual(
      quests.map(({ id, progress, done, closed }) => [id, progress, done, closed]),
      [
        ['fir', 10, true, false],
        ['carp', 0, false, true],
        ['dish', 0, false, true],
      ],
    );
    assert.equal(chest.ready, true);
    // Another day's count for nothing.
    assert.equal(winterQuestList(stored, '2026-12-06', facts, 10, content).quests[0].progress, 0);
  });

  // 13.12.2026, the author: „Trzeba zmienić nazwę zimowego zadania z "Złów
  // karpia na Wigilie" na "Złów rybę na Wigilie", bo liczy przecież się każda
  // ryba w zadaniu” (#309; up to 0.7.36 only a carp from the carp's level).
  test("every fish counts for the fish quest, and it says so, at every level of Rybołówstwo", () => {
    const now = Date.UTC(2026, 11, 13, 12);
    for (const fishing of [1, content.fishById.carp.level, 120]) {
      const row = { level: 60, professions: JSON.stringify({ fishing: { level: fishing, xp: 0 } }), winter: null };
      const gain = winterGainSql(row, now, { fish: { roach: 2, pike: 1 } });
      assert.equal(JSON.parse(gain.binds[0]).quests.fish, 3, `Rybołówstwo ${fishing}`);
      assert.equal(winterQuestsPeriod(row, now).quests.find((quest) => quest.kind === 'winter-fish').text, 'Złów rybę na Wigilię');
    }
  });

  // The author, 27.12.2026: „dalej wyswietla sie okno dialogowe z narratotem
  // odnosnie Szczodrych Godów mimo ze one minely”.
  // and „tylko Szczodre Gody przecież odeszły”: the winter look stays.
  test('the quests end on their last day, and after Christmas Eve they say that the calendar is over; the camp stays under snow', () => {
    const row = { level: 60, professions: null, winter: null };
    const at = (day) => Date.UTC(2026, 11, day, 12);
    const { last } = content.winter.quests.days;
    assert.equal(winterQuestsPeriod(row, at(24)).calendar, true);
    for (const day of [25, last]) assert.equal(winterQuestsPeriod(row, at(day)).calendar, false, `${day}.12`);
    for (const day of [last + 1, 31]) {
      assert.equal(winterQuestsPeriod(row, at(day)), null, `${day}.12`);
      assert.equal(campLooksView(row, at(day)).winterLook, true, `${day}.12`);
      assert.equal(winterSeason(at(day)), true, `${day}.12`);
    }
    assert.equal(campLooksView(row, Date.UTC(2027, 0, 1, 12)).winterLook, false);
  });

  test('an exploration brings a fir branch every ten minutes; rewards once, the chest a card pack', async () => {
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    await call('POST', '/api/test/skip-time', { cookie });
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    const fir = (await character()).quests.winter.quests[0];
    assert.equal(fir.text, 'Zbierz na wyprawach 10 gałązek jodły');
    assert.equal(fir.progress, claimed.data.report.result === 'fainted' ? 0 : 3);
    // A level below the professions: the fish and the dish are closed.
    const winter = (await character()).quests.winter;
    assert.deepEqual(
      winter.quests.map((quest) => quest.closed),
      [null, 'Od 25. poziomu postaci', 'Od 25. poziomu postaci'],
    );
    // The rest of the branches, then the reward and the chest.
    const database = await db();
    const today = JSON.parse((await row()).winter).quests.key;
    await database.prepare("UPDATE characters SET winter = ? WHERE name = 'Zimowa'").bind(JSON.stringify({ quests: { key: today, minutes: 100, fish: 0, dishes: 0, claimed: [], chest: false } })).run();
    const before = await row();
    const reward = await call('POST', '/api/quests/claim', { cookie, body: { period: 'winter', index: 0 } });
    assert.equal(reward.status, 200, JSON.stringify(reward.data));
    const after = await row();
    assert.deepEqual(
      reward.data.rewards.map((one) => one.kind),
      ['gold', 'timePoints'],
    );
    assert.equal(after.gold - before.gold, reward.data.rewards[0].amount);
    assert.equal((await call('POST', '/api/quests/claim', { cookie, body: { period: 'winter', index: 0 } })).data.error.code, 'claimed');
    const chest = await call('POST', '/api/quests/chest', { cookie, body: { period: 'winter' } });
    assert.equal(chest.status, 200, JSON.stringify(chest.data));
    assert.equal((await row()).card_packs - after.card_packs, 1);
    assert.equal((await call('POST', '/api/quests/chest', { cookie, body: { period: 'winter' } })).data.error.code, 'opened');
  });
});
