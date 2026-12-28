// The Punkty Czasu for the Honor of the Najazdy, in their rewards (invasions.js; the
// author, 28.12.2026: „Za kolejne poziomy Honoru i Rangi w Nagrodach z Najazdu powinny
// być do odebrania rosnące Punkty Czasu”): a card with the next place and how far it is,
// a strip of small tiles, one for each place, and the button that takes all that waits.
// In the look of the great chests' road (guild-map-gifts.js). The places are the
// server's (honorGiftsView in src/server/invasions.js).

import { timePointsArt } from './art.js';
import { h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { t } from './i18n.js';
import { say } from './pvp-arena.js';

const points = (count) => countOf(count, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu');

/**
 * @param {{ honor: number, honorGifts: { waiting: number, steps: { honor: number, timePoints: number, state: 'taken' | 'waiting' | 'ahead', rank?: string }[] } }} view
 * @param {Record<string, any>} texts
 * @param {(button: HTMLElement) => unknown} take
 */
export function honorRoad({ honor, honorGifts: { waiting, steps } }, texts, take) {
  const next = steps.find((step) => step.state === 'waiting') ?? steps.find((step) => step.state === 'ahead') ?? steps.at(-1);
  const place = (step) => say(step === next && step.state === 'ahead' ? texts.honorNext : texts.honorAt, { honor: formatNumber(step.honor) });
  const rank = (step) => step.rank && say(texts.honorRank, { rank: step.rank });
  const said = { taken: texts.honorTaken, waiting: texts.honorWaits };
  const card = h('div', { class: 'great-next', 'aria-live': 'polite' });
  const tiles = steps.map((step) =>
    h(
      'button',
      {
        type: 'button',
        class: `great-tile rift-step rift-step--${step.state}${step.rank ? ' rift-step--rank' : ''}${step === next ? ' is-next' : ''}`,
        'aria-label': [place(step), points(step.timePoints), rank(step), said[step.state]].filter(Boolean).join(', '),
        onClick: () => show(step),
      },
      h('span', { class: 'great-tile-art' }, timePointsArt(16), h('b', { text: formatNumber(step.timePoints) }), step.state === 'taken' && h('span', { class: 'great-check' }, icon('check', { size: 12 })), step.state === 'waiting' && h('span', { class: 'rift-step-dot' })),
      h('span', { text: formatNumber(step.honor) }),
    ),
  );
  function show(step) {
    card.replaceChildren(
      h('span', { class: 'great-next-art' }, h('span', { class: 'great-art rift-step-large', 'aria-hidden': 'true' }, timePointsArt(32))),
      h(
        'div',
        { class: 'great-next-words' },
        h('p', { class: 'great-next-title', text: place(step) }),
        h('p', { text: points(step.timePoints) }),
        step.rank && h('p', { class: 'muted', text: rank(step) }),
        step.state === 'ahead'
          ? h('p', { class: 'great-next-way' }, h('span', { class: 'great-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${(100 * honor) / step.honor}%` } })), h('span', { text: `${formatNumber(honor)} / ${formatNumber(step.honor)}` }))
          : h('p', { class: 'great-next-taken' }, step.state === 'taken' && icon('check', { size: 14 }), said[step.state]),
      ),
    );
    steps.forEach((one, index) => tiles[index].setAttribute('aria-pressed', String(one === step)));
  }
  show(next);
  return h(
    'section',
    { class: 'great-road rift-honor-road', 'aria-label': texts.honorGifts },
    h('h3', { class: 'rift-heading', text: texts.honorGifts }),
    card,
    waiting > 0 && h('button', { type: 'button', class: 'button button--system', 'data-honor': '', text: t('Odbierz {points}', { points: points(waiting) }), onClick: (event) => take(event.currentTarget) }),
    h('div', { class: 'great-tiles' }, tiles),
  );
}
