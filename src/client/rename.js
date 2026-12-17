// A character whose name the filter blocks (src/engine/names.js) takes a
// new one before anything else: the window cannot be closed and comes back
// until the name is changed (the author: "wymusić zmianę nazwy przy
// kolejnym wejściu do gry z komunikatem niepomijalnym").

import { h } from './dom.js';
import { formatNumber } from './format.js';
import { call, state } from './state.js';
import { closeSheet, openDecision, openSheet, toast, withButton } from './ui.js';

// A text of the names with its {price} and {points} (#434).
const priced = (text, price, points = 0) => text.replace('{price}', () => formatNumber(price)).replace('{points}', () => formatNumber(points));

// The field for the new name and the button under it, which sends it and
// then closes the window with a word of the new name. `paid`: the change
// for Punkty Systemu (#434), its price on the button, which waits while
// the character has too few (`short`).
function nameForm(t, { paid = false, short = false } = {}) {
  const input = h('input', { id: 'rename-name', type: 'text', maxlength: '20', autocomplete: 'off', spellcheck: 'false', required: true });
  const error = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const submit = h('button', { type: 'submit', class: 'button button--system', disabled: short, text: paid ? priced(t.paid, t.price) : t.button });
  return h(
    'form',
    {
      class: 'stack',
      onSubmit: (event) => {
        event.preventDefault();
        error.hidden = true;
        withButton(submit, async () => {
          try {
            const { character } = await call('POST', '/api/character/name', { name: input.value, ...(paid && { paid: true }) });
            closeSheet();
            toast(t.done.replace('{name}', character.name));
          } catch (failure) {
            error.textContent = failure.message;
            error.hidden = false;
          }
        });
      },
    },
    h('div', { class: 'field' }, h('label', { for: 'rename-name', text: t.label }), input),
    error,
    h('div', { class: 'sheet-actions' }, submit),
  );
}

// The change of the name the Ustawienia offer every character: the first
// one free (the author: "jednorazowo, po czym opcja się blokuje"), every
// next one for Punkty Systemu (#434, the author: "zmiany nazwy postaci
// [...] za Punkty Systemu"), with what the character has when too few.
export function openNameChange() {
  const t = state.content.chat.names;
  const title = h('h2', { class: 'sheet-title', text: t.change });
  if (state.character.canRename) {
    openSheet(title, h('p', { class: 'sheet-text', text: priced(t.once, t.price) }), nameForm(t));
    return;
  }
  const points = state.character.systemPoints ?? 0;
  const short = points < t.price;
  openSheet(
    title,
    h('p', { class: 'sheet-text', text: priced(t.locked, t.price) }),
    short && h('p', { class: 'sheet-text form-error', text: priced(t.poor, t.price, points) }),
    nameForm(t, { paid: true, short }),
  );
}

// The System's word after it gave the character a new name itself, once.
export function offerNameNotice() {
  const t = state.content?.chat?.names;
  const notice = state.character?.nameNotice;
  if (!t || !notice || state.character.nameBlocked || document.querySelector('dialog[open]')) return;
  const ok = h('button', {
    type: 'button',
    class: 'button button--system',
    text: t.seen,
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        await call('POST', '/api/character/name/seen');
        closeSheet();
      }),
  });
  openDecision(h('p', { class: 'system-label', text: '[ SYSTEM ]' }), h('p', { class: 'sheet-text', text: notice }), h('div', { class: 'sheet-actions' }, ok));
}

export function offerRename() {
  const t = state.content?.chat?.names;
  if (!t || !state.character?.nameBlocked || document.querySelector('dialog[open]')) return;
  openDecision(h('p', { class: 'system-label', text: '[ SYSTEM ]' }), h('p', { class: 'sheet-text rename-warning', text: t.blocked }), nameForm(t));
}
