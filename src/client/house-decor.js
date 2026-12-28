// The window of the Chata's Wystrój (screens/house.js; the author, 28.12.2026:
// „Co dają też Punkty Wystroju? Musimy sprawić by coś dawały”): what it gives
// every day, and the road of what waits at its steps, the guests who begin to look
// in and the gifts, in the look of the great chests' road (guild-map-gifts.js).

import { timePointsArt } from './art.js';
import { h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { randomItem, titleMark } from './guild-map-gifts.js';
import { t } from './i18n.js';

const points = (count) => countOf(count, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu');
const bar = (share) => h('span', { class: 'great-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.min(100, Math.max(0, 100 * share))}%` } }));

// What waits at a step: a guest as it stands in the house, or a gift.
const guestArt = (id) => h('span', { class: 'great-art house-decor-guest', 'aria-hidden': 'true', vars: { '--look': `url("/art/house/guest-${id}.png")` } });
const giftArt = ({ kind, item }) =>
  kind === 'item' ? randomItem(item) : kind === 'title' ? titleMark('great-art') : h('span', { class: 'great-art house-decor-gift', 'aria-hidden': 'true' }, kind === 'time' ? timePointsArt(32) : icon(kind === 'look' ? 'house' : 'gift', { size: 28 }));
const artsOf = (step) => (step.guests ? step.guests.map((guest) => guestArt(guest.id)) : [giftArt(step.gift)]);
const namesOf = (step) => (step.guests ? step.guests.map((guest) => guest.name) : [step.gift.name]);

/**
 * @param {{ decor: number, daily: { house: number, decor: number, each: number }, steps: { at: number, guests?: { id: string, name: string }[], gift?: { kind: string, name: string } }[] }} view
 */
export function decorWindow({ decor, daily, steps }) {
  const next = steps.find((step) => step.at > decor) ?? steps.at(-1);
  const card = h('div', { class: 'great-next', 'aria-live': 'polite' });
  const tiles = steps.map((step) => {
    const reached = step.at <= decor;
    return h(
      'button',
      { type: 'button', class: `great-tile${step === next ? ' is-next' : ''}`, 'aria-pressed': 'false', 'aria-label': `${t('Wystrój {decor}', { decor: formatNumber(step.at) })}: ${namesOf(step).join(', ')}`, onClick: () => show(step) },
      h('span', { class: 'great-tile-art' }, artsOf(step)[0], reached && h('span', { class: 'great-check' }, icon('check', { size: 12 }))),
      h('span', { text: formatNumber(step.at) }),
    );
  });
  function show(step) {
    const reached = step.at <= decor;
    card.replaceChildren(
      h('span', { class: 'great-next-art' }, artsOf(step)),
      h(
        'div',
        { class: 'great-next-words' },
        h('p', { class: 'great-next-title', text: step.guests ? t('Od {decor} Wystroju zagląda', { decor: formatNumber(step.at) }) : t('Prezent za {decor} Wystroju', { decor: formatNumber(step.at) }) }),
        namesOf(step).map((name) => h('p', { text: name })),
        step.guests && h('p', { class: 'muted', text: t('Zostawia więcej niż wcześniejsi goście.') }),
        reached
          ? h('p', { class: 'great-next-taken' }, icon('check', { size: 14 }), step.guests ? t('Już zagląda') : t('Odebrany'))
          : h('p', { class: 'great-next-way' }, bar(decor / step.at), h('span', { text: `${formatNumber(decor)} / ${formatNumber(step.at)}` })),
      ),
    );
    steps.forEach((one, at) => tiles[at].setAttribute('aria-pressed', String(one === step)));
  }
  show(next);
  const over = decor % daily.each;
  return [
    h('h2', { class: 'sheet-title' }, t('Wystrój'), ' ', h('strong', { class: 'house-decor-sum', text: formatNumber(decor) })),
    h('p', { class: 'sheet-text', text: t('Rośnie z każdym poziomem Chaty i izb, z nowym wyglądem i z każdym trofeum. Nigdy nie spada.') }),
    h(
      'section',
      { class: 'great-road', 'aria-label': t('Co dzień') },
      h('h3', { class: 'gmap-sheet-title', text: t('Co dzień') }),
      h(
        'div',
        { class: 'great-next' },
        h('span', { class: 'great-next-art' }, h('span', { class: 'great-art house-decor-gift', 'aria-hidden': 'true' }, timePointsArt(32))),
        h(
          'div',
          { class: 'great-next-words' },
          h('p', {}, h('strong', { text: points(daily.house + daily.decor) })),
          h('p', { class: 'muted', text: t('{house} za poziom Chaty i {decor} za Wystrój, po 1 za każde {each}.', { house: daily.house, decor: daily.decor, each: daily.each }) }),
          h('p', { class: 'great-next-way' }, bar(over / daily.each), h('span', { text: t('następny przy {decor}', { decor: formatNumber(decor - over + daily.each) }) })),
        ),
      ),
    ),
    h('section', { class: 'great-road', 'aria-label': t('Goście i prezenty') }, h('h3', { class: 'gmap-sheet-title', text: t('Goście i prezenty') }), card, h('div', { class: 'great-tiles', vars: { '--columns': String(Math.ceil(steps.length / 2)) } }, tiles)),
  ];
}
