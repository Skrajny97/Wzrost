// The window of the Chata's Wystrój (screens/house.js; the author, 28.12.2026:
// „Co dają też Punkty Wystroju? Musimy sprawić by coś dawały”): what it gives
// every day, and the road of what waits at its steps, the guests who begin to look
// in and the gifts, in the look of the great chests' road (guild-map-gifts.js). A
// gift reached waits there under its „Odbierz”, once. The road is the server's
// (givesView in src/server/house.js).

import { timePointsArt } from './art.js';
import { h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { cosmeticSwatch } from './guild-loot.js';
import { randomItem, titleMark } from './guild-map-gifts.js';
import { t } from './i18n.js';
import { withButton } from './ui.js';

const points = (count) => countOf(count, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu');
const bar = (share) => h('span', { class: 'great-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.min(100, Math.max(0, 100 * share))}%` } }));
export const giftDot = () => h('span', { class: 'community-dot', role: 'img', 'aria-label': t('czeka do odebrania') });

// What waits at a step: a guest as it stands in the house, or a gift.
const picture = (className, file) => h('span', { class: `great-art ${className}`, 'aria-hidden': 'true', vars: { '--look': `url("/art/house/${file}.png")` } });
const GIFTS = {
  time: () => h('span', { class: 'great-art house-decor-gift', 'aria-hidden': 'true' }, timePointsArt(32)),
  look: ({ slot, look }) => picture('house-decor-guest', `${slot}-${look}-tile`),
  item: (gift) => randomItem(gift),
  frame: ({ look }) => cosmeticSwatch({ id: look, kind: 'frame' }, 'great-art'),
  title: () => titleMark('great-art'),
};
const artsOf = (step) => (step.guests ? step.guests.map((guest) => picture('house-decor-guest', `guest-${guest.id}`)) : [GIFTS[step.gift.kind](step.gift)]);
const nameOf = (gift) => (gift.kind === 'time' ? points(gift.count) : gift.name);
const namesOf = (step) => (step.guests ? step.guests.map((guest) => guest.name) : [nameOf(step.gift)]);
// Where a gift taken is found.
const FOUND = {
  frame: () => t('Założysz ją w Sklepie Systemu, w zakładce Ramki.'),
  title: () => t('Założysz go w Osiągnięciach, w zakładce Postać.'),
};

/**
 * @typedef {{ id: string, kind: string, name?: string, count?: number, slot?: string, look?: string, color?: string, taken: boolean, waits: boolean }} Gift
 * @typedef {{ at: number, guests?: { id: string, name: string }[], gift?: Gift }} Step
 */
/**
 * `at`: the step to show first, else the gift that waits, else the next one.
 * `take`: takes the gift of a step. `see`: leads to the looks of a slot.
 * @param {{ decor: number, daily: { house: number, decor: number, each: number }, steps: Step[], at?: number | null, take: (step: Step) => Promise<void>, see: (slot: string) => void }} view
 */
export function decorWindow({ decor, daily, steps, at = null, take, see }) {
  const next = steps.find((step) => step.at > decor) ?? steps.at(-1);
  const card = h('div', { class: 'great-next', 'aria-live': 'polite' });
  const tiles = steps.map((step) => {
    const reached = step.at <= decor;
    const waits = Boolean(step.gift?.waits);
    const said = [...namesOf(step), waits && t('czeka do odebrania'), step.gift?.taken && t('Odebrany')].filter(Boolean).join(', ');
    return h(
      'button',
      { type: 'button', class: `great-tile${step === next ? ' is-next' : ''}`, 'aria-pressed': 'false', 'aria-label': `${t('Wystrój {decor}', { decor: formatNumber(step.at) })}: ${said}`, onClick: () => show(step) },
      h('span', { class: 'great-tile-art' }, artsOf(step)[0], waits ? h('span', { class: 'community-dot', 'aria-hidden': 'true' }) : reached && h('span', { class: 'great-check' }, icon('check', { size: 12 }))),
      h('span', { text: formatNumber(step.at) }),
    );
  });
  // How far a step is, or what became of it: the guests look in by themselves, a
  // gift is taken with a tap, and one taken says where it is.
  function stateOf(step) {
    if (step.at > decor) return h('p', { class: 'great-next-way' }, bar(decor / step.at), h('span', { text: `${formatNumber(decor)} / ${formatNumber(step.at)}` }));
    const done = (words) => h('p', { class: 'great-next-taken' }, icon('check', { size: 14 }), words);
    const { gift } = step;
    if (!gift) return done(t('Już zagląda'));
    if (gift.waits) return h('button', { type: 'button', class: 'button button--system button--small', text: t('Odbierz'), onClick: (event) => withButton(event.currentTarget, () => take(step)) });
    return [
      done(t('Odebrany')),
      gift.slot && h('button', { type: 'button', class: 'button button--world button--small', text: t('Zobacz'), onClick: () => see(gift.slot) }),
      FOUND[gift.kind] && h('p', { class: 'muted', text: FOUND[gift.kind]() }),
    ];
  }
  function show(step) {
    card.replaceChildren(
      h('span', { class: 'great-next-art' }, artsOf(step)),
      h(
        'div',
        { class: 'great-next-words' },
        h('p', { class: 'great-next-title', text: step.guests ? t('Od {decor} Wystroju zagląda', { decor: formatNumber(step.at) }) : t('Prezent za {decor} Wystroju', { decor: formatNumber(step.at) }) }),
        namesOf(step).map((name) => h('p', { text: name })),
        step.guests && h('p', { class: 'muted', text: t('Zostawia więcej niż wcześniejsi goście.') }),
        stateOf(step),
      ),
    );
    steps.forEach((one, index) => tiles[index].setAttribute('aria-pressed', String(one === step)));
  }
  show(steps.find((step) => step.at === at) ?? steps.find((step) => step.gift?.waits) ?? next);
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
        h('span', { class: 'great-next-art' }, GIFTS.time()),
        h(
          'div',
          { class: 'great-next-words' },
          h('p', {}, h('strong', { text: points(daily.house + daily.decor) })),
          h('p', { class: 'muted', text: t('{house} za poziom Chaty i {decor} za Wystrój, po 1 za każde {each}.', { house: daily.house, decor: daily.decor, each: daily.each }) }),
          h('p', { class: 'great-next-way' }, bar(over / daily.each), h('span', { text: t('następny przy {decor}', { decor: formatNumber(decor - over + daily.each) }) })),
        ),
      ),
    ),
    h('section', { class: 'great-road great-road--house', 'aria-label': t('Goście i prezenty') }, h('h3', { class: 'gmap-sheet-title', text: t('Goście i prezenty') }), card, h('div', { class: 'great-tiles', vars: { '--columns': String(Math.ceil(steps.length / 2)) } }, tiles)),
  ];
}
