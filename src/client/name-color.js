// The colour of the character's name (the author, 1.01.2027: „opcja używania koloru nicku bez
// założonej ramki + pokazywanie go przed zakupem ramki”). A name may take the colour of any frame
// the character has, worn or not, or go with the one on its portrait, as the switch of before had
// it (src/engine/cosmetics.js, nameColor). In the Sklep Systemu's Ramki a line with the name as the
// others see it and „Zmień”, which opens the choice; and on the card of every frame, before it is
// bought too, the name in the colour it gives.

import { h } from './dom.js';
import { t } from './i18n.js';
import { call, state } from './state.js';
import { closeSheet, framedName, openSheet, toast, withButton } from './ui.js';

const framesOf = (character) => state.content.cosmetics.items.filter((item) => item.kind === 'frame' && item.nameColor && character.cosmetics.owned.includes(item.id));

// The name in a colour, or in its own. (Never in the gold of the week's best character, which
// would hide the colour: framedName without the name.)
const nameIn = (color) => framedName(h('strong', { class: 'name-color-name', text: state.character.name }), color, null);

/** Whether the character has a frame, so a colour to choose. */
export const hasNameColors = (character) => framesOf(character).length > 0;

/** On a frame's card: the character's name in the colour the frame gives. */
export const nameInFrame = (frame) => (frame?.nameColor ? h('p', { class: 'name-color-line' }, h('span', { class: 'muted', text: t('Kolor imienia:') }), ' ', nameIn(frame.nameColor)) : null);

/** In the Ramki: the name as the others see it now, and the way to the choice. */
export function nameColorRow(character) {
  return h(
    'div',
    { class: 'shop-switch' },
    h('p', { class: 'name-color-line' }, h('span', { text: t('Kolor imienia:') }), ' ', nameIn(character.nameColor)),
    h('button', { type: 'button', class: 'button button--system button--small', text: t('Zmień'), 'aria-label': t('Zmień kolor imienia'), onClick: () => chooseColor(character) }),
  );
}

// The choice: the name's own colour, that of the frame on the portrait whichever it is, and each
// frame's the character has. A tap chooses and closes the window.
function chooseColor(character) {
  const { cosmetics } = character;
  const frames = framesOf(character);
  const now = cosmetics.nameFrame ?? (cosmetics.nameFromFrame ? 'worn' : null);
  const choices = [
    { from: null, label: t('Zwykły'), color: null },
    { from: 'worn', label: t('Jak ramka na portrecie'), color: frames.find((frame) => frame.id === cosmetics.frame)?.nameColor ?? null },
    ...frames.map((frame) => ({ from: frame.id, label: frame.name, color: frame.nameColor })),
  ];
  const rows = choices.map(({ from, label, color }) => {
    const row = h(
      'button',
      {
        type: 'button',
        class: 'name-color-choice',
        role: 'radio',
        'aria-checked': String(from === now),
        dataset: { from: from ?? 'own' },
        onClick: () =>
          withButton(row, async () => {
            await call('POST', '/api/cosmetics/name-color', { from });
            closeSheet();
            toast(t('Zmieniono kolor imienia.'));
          }),
      },
      nameIn(color),
      h('span', { class: 'muted', text: label }),
    );
    return row;
  });
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Kolor imienia') }),
    h('p', { class: 'sheet-text', text: t('Imię może mieć kolor każdej ramki, którą masz, także gdy jej nie nosisz.') }),
    h('div', { class: 'name-color-choices', role: 'radiogroup', 'aria-label': t('Kolor imienia') }, rows),
  );
}
