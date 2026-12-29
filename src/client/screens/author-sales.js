// The Panel autora's „Sprzedaż” (src/server/payments.js, salesOf): what was paid and
// not given back, in this quarter and in the one before, all of it and month by month,
// with how much of it came by each way of paying. The author keeps the limit of an
// unregistered activity himself since 29.12.2026: „łączne przeprowadzone do skutku
// transakcje w danym kwartale, łącznie i w miesiącu to będzie równoważne praktycznie z
// przychodem”.

import { h } from '../dom.js';
import { countOf, formatMoney } from '../format.js';
import { call } from '../state.js';
import { withButton } from '../ui.js';

const WAYS = { 'google-play': 'Google Play', stripe: 'Stripe', 'app-store': 'App Store', autopay: 'Autopay' };
// "2026-12" as „grudzień 2026”.
const monthNamed = (month) => {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, number - 1, 15)));
};
// The quarter a moment falls in, a day after it began, on any clock.
const quarterNamed = (startsAt) => {
  const day = new Date(startsAt + 36 * 3600000);
  return `${Math.floor(day.getUTCMonth() / 3) + 1}. kwartał ${day.getUTCFullYear()}`;
};

export function createSalesPart(render) {
  let record = null;
  let open = false;

  function toggle() {
    return h('button', {
      type: 'button',
      class: 'button button--system button--small author-sales-toggle',
      'aria-expanded': String(open),
      text: open ? 'Zwiń sprzedaż' : 'Sprzedaż',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          if (!open) record = await call('GET', '/api/author/payments');
          open = !open;
          render();
        }),
    });
  }

  const money = (grosze) => formatMoney(grosze, record.currency);
  const row = (name, { sum, count, by }, whole = false) =>
    h(
      'li',
      { class: `author-sales-row${whole ? ' author-sales-row--whole' : ''}` },
      h('span', { text: name }),
      h('strong', { text: money(sum) }),
      h('span', { class: 'muted', text: [count !== null && countOf(count, 'transakcja', 'transakcje', 'transakcji'), ...Object.entries(by).map(([way, part]) => `${WAYS[way] ?? way}: ${money(part)}`)].filter(Boolean).join(' · ') }),
    );

  function part() {
    if (!open || !record) return null;
    const { elsewhere } = record.quarter;
    return h(
      'section',
      { class: 'card stack author-sales', 'aria-label': 'Sprzedaż' },
      h('h2', { class: 'card-title', text: 'Sprzedaż' }),
      record.sales.map((quarter, at) => [
        (at === 0 || quarter.count > 0) && h('h3', { class: 'author-news-head', text: quarterNamed(quarter.startsAt) }),
        (at === 0 || quarter.count > 0) &&
          h(
            'ul',
            { class: 'author-sales-rows' },
            row(at === 0 && elsewhere > 0 ? 'Razem na tym serwerze' : 'Razem', quarter, true),
            quarter.months.map((month) => row(monthNamed(month.month), month)),
            at === 0 && elsewhere > 0 && row('Drugi serwer', { sum: elsewhere, count: null, by: {} }),
          ),
      ]),
      h('p', { class: 'muted small', text: 'Zapłacone i niezwrócone, w cenach z gry, według polskiego dnia zapłaty. Płatności testowe się nie liczą.' }),
    );
  }

  return { toggle, part };
}
