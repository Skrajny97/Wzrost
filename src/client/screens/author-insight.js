// The Panel autora's part of „Autorski Wgląd” (src/server/insight-pass.js),
// where it is on: how many accounts have it, how many of them bought it and
// how many renew it, who they are, some days of it given to a player by his
// character's name, and the refunds the gateway has not done yet.

import { h } from '../dom.js';
import { countOf, dayFormat, formatMoney, formatNumber } from '../format.js';
import { call, state } from '../state.js';
import { confirmAction, toast, withButton } from '../ui.js';

const day = (ms) => dayFormat.format(new Date(ms));
// How many rows a list shows at first, and more with each tap.
const PAGE = 50;

export function createInsightPart(render) {
  let insight = null;
  let open = false;
  let form = null;

  function toggle() {
    if (!state.content.insight) return null;
    return h('button', {
      type: 'button',
      class: 'button button--system button--small author-insight-toggle',
      'aria-expanded': String(open),
      text: open ? 'Zwiń Autorski Wgląd' : 'Autorski Wgląd',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          if (!open) insight = await call('GET', '/api/author/insight');
          open = !open;
          render();
        }),
    });
  }

  // The form stays the same across renders, so what is typed stays after an
  // error.
  function newForm() {
    const field = (id, label, input, hint) => h('div', { class: 'field' }, h('label', { for: id, text: label }), input, hint && h('p', { class: 'field-hint', text: hint }));
    const name = h('input', { id: 'insight-gift-name', type: 'text', maxlength: '20', autocomplete: 'off', spellcheck: 'false' });
    const days = h('input', { id: 'insight-gift-days', type: 'number', min: '1', max: '366', step: '1', inputmode: 'numeric', value: '30' });
    const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const give = (event) =>
      withButton(event.currentTarget, async () => {
        try {
          insight = await call('POST', '/api/author/insight', { name: name.value, days: days.value });
          failure.hidden = true;
          toast(`Dano: ${name.value.trim()}, ${countOf(Number(days.value), 'dzień', 'dni', 'dni')}.`);
          name.value = '';
        } catch (error) {
          failure.textContent = error.message;
          failure.hidden = false;
        }
        render();
      });
    return h(
      'div',
      { class: 'author-gift-form' },
      field('insight-gift-name', 'Imię postaci', name, 'Dostanie go całe konto, bez płacenia i bez odnawiania. Gdy konto już go ma, dni dojdą na końcu.'),
      field('insight-gift-days', 'Na ile dni', days),
      failure,
      h('button', { type: 'button', class: 'button button--system', text: 'Daj Autorski Wgląd', onClick: give }),
    );
  }

  const end = (gift) => async () => {
    const sure = await confirmAction({ title: 'Zakończyć?', text: `Autorski Wgląd konta postaci ${gift.name ?? '?'} skończy się od razu. Punkty z dni, które minęły, zostają.`, confirmLabel: 'Zakończ', danger: true });
    if (!sure) return;
    insight = await call('POST', '/api/author/insight/end', { id: gift.id });
    render();
  };

  const giftRow = (gift) =>
    h(
      'li',
      { class: 'card author-gift' },
      h('p', { class: 'author-gift-head' }, h('strong', { text: gift.name ?? 'konto bez postaci' }), h('span', { class: `author-gift-state${gift.works ? ' author-gift-state--open' : ''}`, text: gift.works ? 'działa' : gift.startsAt > Date.now() ? 'czeka' : 'skończony' })),
      h('p', { class: 'muted author-gift-meta', text: `${day(gift.startsAt)} – ${day(gift.endsAt)}, ${countOf(gift.days, 'dzień', 'dni', 'dni')}` }),
      gift.endsAt > Date.now() && h('button', { type: 'button', class: 'button button--danger button--small', text: 'Zakończ', onClick: (event) => withButton(event.currentTarget, end(gift)) }),
    );

  // A refund the gateway did not take is asked for again by the server every
  // hour; one the author sees done in the gateway's own panel he closes here.
  const refundRow = (refund) =>
    h(
      'li',
      { class: 'card author-gift' },
      h('p', { class: 'author-gift-head' }, h('strong', { text: formatMoney(refund.amount, insight.currency) }), h('span', { class: 'author-gift-state', text: refund.state === 'asked' ? 'w drodze' : 'nieprzyjęty' })),
      h('p', { class: 'muted author-gift-meta', text: `${refund.provider === 'google-play' ? 'Google Play' : 'Stripe'}, zakup ${refund.orderId}` }),
      h('p', { class: 'muted author-gift-meta', text: refund.state === 'asked' ? 'Operator przyjął zwrot i go wykonuje.' : 'Operator nie przyjął zwrotu. Gra prosi o niego co godzinę. Jeśli zrobisz go sam w panelu operatora, zamknij go tutaj.' }),
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        text: 'Pieniądze wróciły',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await call('POST', '/api/author/payments/action', { orderId: refund.orderId, action: 'refund_done' });
            insight = await call('GET', '/api/author/insight');
            render();
          }),
      }),
    );

  // Who has it, and under them who had it: how it goes on and since when
  // (the author, 29.12.2026: „Chciałbym móc też sprawdzić ile jest i kto kupił
  // Autorski Wgląd”).
  const HOW = {
    renews: (one) => `odnawia się ${day(one.until)}`,
    late: () => 'zaległa płatność',
    ending: (one) => `nie odnowi się, do ${day(one.until)}`,
    once: (one) => `jednorazowo, do ${day(one.until)}`,
    gift: (one) => `od Ciebie, do ${day(one.until)}`,
    ended: (one) => `do ${day(one.until)}`,
  };
  const memberRow = (one) =>
    h(
      'li',
      { class: 'author-rank-row' },
      h(
        'div',
        { class: 'author-rank-who' },
        h('strong', { text: one.name ?? one.accountName ?? one.login }),
        h('span', {
          class: 'muted small',
          text: [
            one.level !== null && `poz. ${one.level}`,
            one.accountName && one.name && `konto: ${one.accountName}`,
            one.login === state.user?.login && 'Twoje konto',
            `od ${day(one.since)}`,
            one.payments > 0 && `${countOf(one.payments, 'płatność', 'płatności', 'płatności')} (${one.provider === 'google-play' ? 'Google Play' : 'Stripe'})`,
          ]
            .filter(Boolean)
            .join(' · '),
        }),
      ),
      h('span', { class: `author-gift-state${one.state === 'ended' || one.state === 'late' ? '' : ' author-gift-state--open'}`, text: HOW[one.state](one) }),
    );
  // As many as are shown so far of each list.
  const shown = { now: PAGE, before: PAGE };
  function memberList(id, members) {
    const left = members.length - shown[id];
    return [
      h('ul', { class: 'author-rank-rows' }, members.slice(0, shown[id]).map(memberRow)),
      left > 0 &&
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          text: `Pokaż kolejne (${formatNumber(Math.min(left, PAGE))})`,
          onClick: () => {
            shown[id] += PAGE;
            render();
          },
        }),
    ];
  }

  function part() {
    if (!open || !insight) return null;
    const members = { now: insight.members.filter((one) => one.state !== 'ended'), before: insight.members.filter((one) => one.state === 'ended') };
    form ??= newForm();
    const tile = (label, value, note) => h('li', { class: 'author-count' }, h('span', { class: 'author-count-label', text: label }), h('strong', { text: formatNumber(value) }), note && h('span', { class: 'author-count-note', text: note }));
    return h(
      'section',
      { class: 'card stack author-insight', 'aria-label': 'Autorski Wgląd' },
      h('h2', { class: 'card-title', text: 'Autorski Wgląd' }),
      h('ul', { class: 'author-counts author-counts--two', 'aria-label': 'Liczby' }, tile('Kupili', insight.members.filter((one) => one.payments > 0).length), tile('Mają teraz', insight.active, `kiedykolwiek: ${formatNumber(insight.ever)}`), tile('Odnawia się', insight.renewing), tile('Zaległa płatność', insight.late)),
      insight.refunds.length > 0 && [h('h3', { class: 'author-news-head', text: 'Zwroty' }), h('ul', { class: 'author-gift-list' }, insight.refunds.map(refundRow))],
      members.now.length > 0 && [h('h3', { class: 'author-news-head', text: 'Kto ma teraz' }), memberList('now', members.now)],
      members.before.length > 0 && [h('h3', { class: 'author-news-head', text: 'Kto miał wcześniej' }), memberList('before', members.before)],
      h('h3', { class: 'author-news-head', text: 'Daj graczowi' }),
      form,
      insight.gifts.length > 0 && h('ul', { class: 'author-gift-list' }, insight.gifts.map(giftRow)),
    );
  }

  return { toggle, part };
}
