// How many pieces of a stack to move: a slider with a button for one more or
// less and "wszystkie", as the Skrzynia Konta asks (screens/chest.js) and
// since 24.12.2026 the Skrzynia Gildii too (guild-chest.js), going in and out
// (a player's words: „Przy zabieraniu rzeczy powinna być możliwość
// zaznaczenia ilości jaką się chce zabrać bo np 140 żurków od razu
// zabiera”).

import { h } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';

/**
 * The same for a few pieces, without the slider: a piece less or more at a tap, from
 * `start` up to `most`. `parts`: the number between its two buttons. `look`: the
 * number's class, `buttons`: theirs; `words`: how the number reads.
 * @param {number} most
 * @param {{ start?: number, look?: string, buttons?: string, words?: (count: number) => string }} [options]
 */
export function amountSteps(most, { start = 1, look = '', buttons = 'button button--world duration-step', words = formatNumber } = {}) {
  let count = start;
  const value = h('output', { class: look });
  const step = (by, sign, name) => h('button', { type: 'button', class: buttons, 'aria-label': name, text: sign, onClick: () => set(count + by) });
  const less = step(-1, '−', t('O sztukę mniej'));
  const more = step(1, '+', t('O sztukę więcej'));
  function set(next) {
    count = next;
    value.textContent = words(count);
    less.disabled = count <= 1;
    more.disabled = count >= most;
  }
  set(start);
  return { parts: [less, value, more], count: () => count };
}

/**
 * The picker for a stack of `most` pieces, all of them at first.
 * @param {number} most
 * @param {{ label: string, onChange?: (count: number) => void }} options
 *   `label` names the slider for a screen reader; `onChange` hears of every
 *   choice, the first one too.
 * @returns {{ parts: HTMLElement[], count: () => number }} what goes in the
 *   sheet, and the pieces chosen
 */
export function amountPick(most, { label, onChange = () => {} }) {
  let count = most;
  const value = h('output', { class: 'fire-trade-amount', 'aria-live': 'off' });
  const slider = h('input', {
    type: 'range',
    class: 'duration-slider fire-trade-slider',
    min: 1,
    max: most,
    step: 1,
    value: count,
    'aria-label': label,
    disabled: most <= 1,
    onInput: () => set(Number(slider.value)),
  });
  const step = (sign, name) => h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': name, text: sign < 0 ? '−' : '+', onClick: () => set(count + sign) });
  const less = step(-1, t('O sztukę mniej'));
  const more = step(1, t('O sztukę więcej'));
  function set(next) {
    count = Math.min(most, Math.max(1, next));
    const words = t('{count} szt.', { count: formatNumber(count) });
    slider.value = String(count);
    slider.setAttribute('aria-valuetext', words);
    slider.style.setProperty('--fill', `${((count - 1) / Math.max(1, most - 1)) * 100}%`);
    value.textContent = words;
    less.disabled = count <= 1;
    more.disabled = count >= most;
    onChange(count);
  }
  set(count);
  return {
    parts: [
      h('p', { class: 'fire-trade-pick' }, value),
      h('div', { class: 'duration-row' }, less, slider, more),
      h('p', { class: 'builder-spirit-quick' }, h('button', { type: 'button', class: 'quiet-button', text: t('wszystkie'), onClick: () => set(most) })),
    ],
    count: () => count,
  };
}
