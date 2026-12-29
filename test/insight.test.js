// The rules of „Autorski Wgląd” (src/engine/insight.js, data/insight.json):
// the daily portions and how they wait, what is kept of a payment given back
// and until when, the month's thing, how many payments of a renewed pass fall
// in a quarter, and why it cannot be bought.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { chargesBetween, currentThing, insightBlock, monthOf, passDaysOpen, passPoints, passRefund, passRefundEnds, passThings, quarterAt, renewalsFit } from '../src/engine/index.js';
import { checkInsight, loadData } from '../tools/validate-data.mjs';

const TZ = 'Europe/Warsaw';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const data = loadData();
const rules = data.insight;
const limits = data.payments;
// Bought on 26 December 2026 at 18:30 Polish time.
const BOUGHT = Date.UTC(2026, 11, 26, 17, 30);
const pass = (more = {}) => ({ startsAt: BOUGHT, endsAt: BOUGHT + 30 * DAY, days: 30, claimed: 0, kept: true, ...more });
// A moment of the Polish clock, in winter time.
const at = (year, month, day, hour = 12) => Date.UTC(year, month - 1, day, hour - 1);

describe('the price and the portions', () => {
  test('what the author set: 49,99 zł, 30 days, 80 Punkty Systemu a day, 2400 in all', () => {
    assert.deepEqual([rules.currency, rules.price, rules.days, rules.pointsPerDay, rules.days * rules.pointsPerDay, rules.withdrawalDays], ['PLN', 4999, 30, 80, 2400, 14]);
  });

  test('a portion a day from the day it was bought, whatever the hour, each from midnight', () => {
    assert.equal(passDaysOpen(pass(), BOUGHT - 1, TZ), 0);
    assert.equal(passDaysOpen(pass(), BOUGHT, TZ), 1);
    assert.equal(passDaysOpen(pass(), at(2026, 12, 26, 23), TZ), 1);
    assert.equal(passDaysOpen(pass(), Date.UTC(2026, 11, 26, 23), TZ), 2, 'Polish midnight');
    // The last on 24 January, none on the day it ends, and never more.
    assert.equal(passDaysOpen(pass(), at(2027, 1, 23), TZ), 29);
    assert.equal(passDaysOpen(pass(), at(2027, 1, 24), TZ), 30);
    assert.equal(passDaysOpen(pass(), at(2027, 1, 25), TZ), 30);
    assert.equal(passDaysOpen(pass(), at(2027, 6, 1), TZ), 30);
  });

  test('days not played wait, also after the end; what is claimed is not there again', () => {
    assert.deepEqual(passPoints([pass()], BOUGHT, rules, TZ), { today: 80, earlier: 0, total: 80, tomorrow: true });
    // As on the accepted screen: today's 80 and two days before, 240 in all.
    assert.deepEqual(passPoints([pass()], at(2026, 12, 28), rules, TZ), { today: 80, earlier: 2, total: 240, tomorrow: true });
    assert.deepEqual(passPoints([pass({ claimed: 3 })], at(2026, 12, 28), rules, TZ), { today: 0, earlier: 0, total: 0, tomorrow: true });
    assert.deepEqual(passPoints([pass({ claimed: 2 })], at(2026, 12, 28), rules, TZ), { today: 80, earlier: 0, total: 80, tomorrow: true });
    assert.deepEqual(passPoints([pass({ claimed: 3 })], at(2027, 1, 24), rules, TZ), { today: 80, earlier: 26, total: 2160, tomorrow: false });
    assert.deepEqual(passPoints([pass({ claimed: 3 })], at(2027, 9, 1), rules, TZ), { today: 0, earlier: 27, total: 2160, tomorrow: false });
    assert.deepEqual(passPoints([], BOUGHT, rules, TZ), { today: 0, earlier: 0, total: 0, tomorrow: false });
  });

  test('one renewed goes on where the one before it ended: a portion on every day', () => {
    const next = pass({ startsAt: BOUGHT + 30 * DAY, endsAt: BOUGHT + 60 * DAY });
    const both = [pass({ claimed: 30 }), next];
    // 25 January: before the hour it was bought at, and after it.
    assert.deepEqual(passPoints(both, at(2027, 1, 25, 9), rules, TZ), { today: 0, earlier: 0, total: 0, tomorrow: true });
    assert.deepEqual(passPoints(both, at(2027, 1, 25, 20), rules, TZ), { today: 80, earlier: 0, total: 80, tomorrow: true });
    assert.equal(passPoints([pass(), next], at(2027, 5, 1), rules, TZ).total, 4800);
  });

  test('the change of the clocks takes no day and adds none', () => {
    const spring = pass({ startsAt: at(2027, 3, 20), endsAt: at(2027, 3, 20) + 30 * DAY });
    assert.equal(passDaysOpen(spring, Date.UTC(2027, 2, 27, 23, 30), TZ), 9, '28 March, 0:30');
    assert.equal(passDaysOpen(spring, Date.UTC(2027, 2, 28, 22, 30), TZ), 10, '29 March, 0:30 of summer time');
    assert.equal(passDaysOpen(spring, Date.UTC(2027, 3, 18, 10), TZ), 30);
  });
});

describe('a payment given back', () => {
  test('the days it worked are paid for, the rest goes back, to the grosz', () => {
    assert.deepEqual(passRefund(pass(), 4999, BOUGHT + HOUR, TZ), { used: 1, kept: 166, back: 4833 });
    assert.deepEqual(passRefund(pass(), 4999, at(2026, 12, 29), TZ), { used: 4, kept: 666, back: 4333 });
    assert.deepEqual(passRefund(pass(), 4999, at(2027, 1, 9), TZ), { used: 15, kept: 2499, back: 2500 });
    // Not begun yet (it waits for the end of another): the whole.
    assert.deepEqual(passRefund(pass({ startsAt: BOUGHT + 9 * DAY }), 4999, BOUGHT, TZ), { used: 0, kept: 0, back: 4999 });
  });

  test('within 14 days, the first of them the day after the payment, the last to its end', () => {
    assert.equal(passRefundEnds(BOUGHT, rules, TZ), Date.UTC(2027, 0, 9, 23));
  });
});

describe("the month's thing", () => {
  const months = [
    { month: '2026-12', item: 'a' },
    { month: '2027-01', item: 'b' },
    { month: '2027-02', item: 'c' },
    { month: '2027-03', item: 'd' },
  ];
  const things = (passes, now) => passThings(passes, now, { ...rules, months }, TZ).map(({ item }) => item);

  test('of every month the pass worked in, from the moment that month comes', () => {
    assert.equal(monthOf(Date.UTC(2026, 11, 31, 23, 30), TZ), '2027-01');
    assert.deepEqual(things([pass()], BOUGHT), ['a']);
    assert.deepEqual(things([pass()], at(2027, 1, 1)), ['a', 'b']);
    // It ended in January: February's is not its, and the others stay.
    assert.deepEqual(things([pass()], at(2027, 3, 5)), ['a', 'b']);
    assert.deepEqual(things([], BOUGHT), []);
  });

  // The author, 29.12.2026: „Aktualna będzie do końca stycznia, a kolejna wejdzie 1 lutego”.
  test('each is there until the month of the next one, the last with no end; the first of the game for December and January', () => {
    const long = { ...rules, months: [months[0], months[2]] };
    const of = (passes, now) => passThings(passes, now, long, TZ).map(({ item }) => item);
    const FEBRUARY = Date.UTC(2027, 0, 31, 23);
    assert.equal(currentThing(at(2026, 11, 30), long, TZ), null);
    assert.deepEqual(currentThing(BOUGHT, long, TZ), { item: 'a', until: FEBRUARY });
    assert.deepEqual(currentThing(FEBRUARY - 1, long, TZ), { item: 'a', until: FEBRUARY });
    assert.deepEqual(currentThing(FEBRUARY, long, TZ), { item: 'c', until: null });
    // One bought in January has December's too, once, and none of November.
    assert.deepEqual(of([pass({ startsAt: at(2027, 1, 10), endsAt: at(2027, 1, 20) })], at(2027, 1, 12)), ['a']);
    assert.deepEqual(of([pass({ startsAt: at(2026, 11, 1), endsAt: at(2026, 11, 20) })], at(2027, 1, 12)), []);
    assert.deepEqual(of([pass({ startsAt: at(2027, 1, 20), endsAt: at(2027, 2, 19) })], at(2027, 2, 1)), ['a', 'c']);
    assert.deepEqual(of([pass({ startsAt: at(2027, 5, 1), endsAt: at(2027, 5, 31) })], at(2027, 5, 2)), ['c']);
    assert.deepEqual(rules.months, [{ month: '2026-12', item: 'narrator-cloak' }, { month: '2027-02', item: 'system-armour' }]);
  });

  test('a pass given back gives none; one ending as the month begins gives none of it', () => {
    assert.deepEqual(things([pass({ kept: false })], at(2027, 1, 2)), []);
    const toNewYear = pass({ endsAt: Date.UTC(2026, 11, 31, 23) });
    assert.deepEqual(things([toNewYear], at(2027, 1, 2)), ['a']);
  });

  test('the data: each month once, in order, its thing its alone and in no shop', () => {
    assert.deepEqual(checkInsight(data), []);
    const cosmetics = { items: [{ id: 'patron', event: 'insight', switch: 'insight' }, { id: 'rama' }] };
    const said = (list, items = cosmetics) => checkInsight({ ...data, cosmetics: items, insight: { ...rules, months: list } }).join();
    assert.equal(said([{ month: '2027-01', item: 'patron' }]), '');
    assert.match(said([{ month: '2027-01', item: 'patron' }, { month: '2026-12', item: 'patron' }]), /po kolei.*innego miesiąca/);
    assert.match(said([{ month: '2027-01', item: 'nic' }]), /nieznany kosmetyk/);
    assert.match(said([{ month: '2027-01', item: 'rama' }, { month: '2027-02', item: 'patron' }]), /nie było go w sklepie/);
    assert.match(said([]), /patron.*nie ma go w miesiącach/);
  });
});

describe('buying it', () => {
  const PERIOD = rules.days * DAY;
  const now = at(2027, 1, 10);
  const quarter = quarterAt(now, limits);
  const order = (more = {}) => ({
    rules,
    limits,
    way: 'monthly',
    consents: { terms: true, adult: true, now: true },
    busy: false,
    spent: 0,
    blocked: false,
    taken: 0,
    charges: 3,
    next: { taken: 0, charges: 3 },
    quarter,
    ...more,
  });
  const code = (more) => insightBlock(order(more))?.code ?? null;

  test('how many payments of a renewed one fall in a time', () => {
    assert.equal(chargesBetween(now, null, quarter.endsAt, PERIOD), 3, '10 January, 9 February, 11 March');
    const next = quarterAt(quarter.endsAt, limits);
    assert.equal(chargesBetween(now, quarter.endsAt, next.endsAt, PERIOD), 3, '10 April, 10 May, 9 June');
    // One due already is still to come; one due at the end is the next time's.
    assert.equal(chargesBetween(now - DAY, null, now, PERIOD), 1);
    assert.equal(chargesBetween(now, null, now, PERIOD), 0);
    assert.equal(chargesBetween(now, now, now + PERIOD, PERIOD), 1);
  });

  test('with the three ticks, one of its two ways and no pass that works', () => {
    assert.equal(code(), null);
    assert.equal(code({ way: 'once' }), null);
    assert.equal(code({ way: 'yearly' }), 'invalid_pack');
    assert.equal(code({ busy: true }), 'insight_active');
    assert.equal(code({ blocked: true }), 'purchases_blocked');
    assert.equal(code({ consents: { terms: false, adult: true, now: true } }), 'terms_required');
    assert.equal(code({ consents: { terms: true, adult: false, now: true } }), 'adult_required');
    assert.equal(code({ consents: { terms: true, adult: true } }), 'start_required');
    assert.equal(code({ consents: undefined }), 'terms_required');
  });

  test("within the account's limit, and the quarter's; the next one's too when it renews", () => {
    // The game has had none of its own since 29.12.2026; the rules can still hold them.
    assert.equal(insightBlock(order({ spent: 10 ** 9, taken: 10 ** 9, next: { taken: 10 ** 9, charges: 3 } })), null);
    const limited = { ...limits, monthlyLimit: 40000, quarterLimit: 1081350 };
    const code = (more) => insightBlock(order({ limits: limited, ...more }))?.code ?? null;
    assert.equal(code({ spent: limited.monthlyLimit - rules.price }), null);
    assert.equal(code({ spent: limited.monthlyLimit - rules.price + 1 }), 'monthly_limit');
    const room = limited.quarterLimit;
    assert.equal(code({ taken: room - rules.price * 3 }), null);
    // No room for the renewals: only once; no room for one: not at all.
    assert.equal(code({ taken: room - rules.price * 3 + 1 }), 'renewals_full');
    assert.equal(code({ taken: room - rules.price, way: 'once' }), null);
    assert.equal(code({ taken: room - rules.price + 1, way: 'once' }), 'sales_paused');
    assert.equal(code({ next: { taken: room - rules.price * 3 + 1, charges: 3 } }), 'renewals_full');
    assert.match(insightBlock(order({ limits: limited, taken: room })).message, /od 1\.04\.2027\.$/);
    assert.equal(renewalsFit(order({ taken: room * 9 })), true);
  });
});
