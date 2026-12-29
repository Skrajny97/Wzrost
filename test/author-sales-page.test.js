// „Sprzedaż” in the author's panel (src/client/screens/author-sales.js), on just enough of a
// page (helpers/narrator-page.js); its sums are the server's (payments.test.js). The author,
// 29.12.2026: „łączne przeprowadzone do skutku transakcje w danym kwartale, łącznie i w
// miesiącu”.

import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const QUARTER = { startsAt: Date.UTC(2026, 8, 30, 22), endsAt: Date.UTC(2026, 11, 31, 23) };
const BEFORE = { startsAt: Date.UTC(2026, 5, 30, 22), endsAt: QUARTER.startsAt };
const NOTHING = { count: 0, sum: 0, by: {}, months: [] };
const SALES = {
  ...QUARTER,
  count: 24,
  sum: 98765,
  by: { 'google-play': 60000, stripe: 38765 },
  months: [
    { month: '2026-11', count: 1, sum: 1199, by: { 'google-play': 1199 } },
    { month: '2026-12', count: 23, sum: 97566, by: { 'google-play': 58801, stripe: 38765 } },
  ],
};
let record;
let asked = 0;
const plain = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const rows = (node) => node.find((one) => one.classList.contains('author-sales-row')).map(plain);

before(async () => {
  await page.ready;
  globalThis.fetch = async () => {
    asked += 1;
    return new Response(JSON.stringify(record), { status: 200 });
  };
});

async function open(sales, elsewhere = 0) {
  record = { currency: 'PLN', quarter: { ...QUARTER, elsewhere }, sales };
  const { createSalesPart } = await import('../src/client/screens/author-sales.js');
  const part = createSalesPart(() => {});
  assert.equal(part.part(), null, 'folded until it is asked for');
  part.toggle().click();
  await settled();
  return part.part();
}

test('the quarter, its months and the ways of paying; the quarter before it once something was sold in it', async () => {
  const shown = await open([SALES, { ...BEFORE, ...NOTHING }]);
  assert.equal(asked, 1);
  assert.deepEqual(rows(shown), [
    'Razem987,65 zł24 transakcje · Google Play: 600,00 zł · Stripe: 387,65 zł',
    'listopad 202611,99 zł1 transakcja · Google Play: 11,99 zł',
    'grudzień 2026975,66 zł23 transakcje · Google Play: 588,01 zł · Stripe: 387,65 zł',
  ]);
  const heads = (node) => node.find((one) => one.tagName === 'H3').map(plain);
  assert.deepEqual(heads(shown), ['4. kwartał 2026']);
  const both = await open([{ startsAt: QUARTER.endsAt, endsAt: Date.UTC(2027, 2, 31, 22), ...NOTHING }, SALES]);
  assert.deepEqual(heads(both), ['1. kwartał 2027', '4. kwartał 2026']);
  assert.equal(rows(both)[0], 'Razem0,00 zł0 transakcji');
});

test('what the other server sold in the quarter stands apart, with no count, as only its sum is known', async () => {
  const shown = await open([SALES, { ...BEFORE, ...NOTHING }], 12345);
  assert.match(rows(shown)[0], /^Razem na tym serwerze987,65 zł/);
  assert.equal(rows(shown).at(-1), 'Drugi serwer123,45 zł');
});
