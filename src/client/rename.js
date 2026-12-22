// The names the game does not allow, or the author ordered changed
// (src/server/refused-names.js): the character's, the account's, and the
// name or tag of the guild it leads. The window that asks for a new one
// cannot be closed and comes back until the name is changed (the author:
// "wymusić zmianę nazwy przy kolejnym wejściu do gry z komunikatem
// niepomijalnym"). And the change of the character's name the Ustawienia
// offer.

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
  if (!t || !notice || state.character.renames?.length > 0 || document.querySelector('dialog[open]')) return;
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

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// The window of the names that wait, one at a time: the character's, then
// the account's, then the guild's name, tag or both together. The answer
// brings the character without the name just changed; the next one's window
// opens by itself.
export function offerRename() {
  const names = state.content?.names;
  const waiting = state.character?.renames ?? [];
  if (!names || waiting.length === 0 || document.querySelector('dialog[open]')) return;
  const t = names.texts;
  const was = Object.fromEntries(waiting.map((one) => [one.kind, one.name]));
  const field = (id, label, maxlength, more = {}) => {
    const input = h('input', { id, type: 'text', maxlength: String(maxlength), autocomplete: 'off', spellcheck: 'false', required: true, ...more });
    return { input, row: h('div', { class: 'field' }, h('label', { for: id, text: label }), input) };
  };
  let warning;
  let path;
  let fields;
  let done;
  if (was.character !== undefined) {
    warning = filled(t.character, { name: was.character });
    path = '/api/character/name';
    fields = { name: field('rename-name', state.content.chat.names.label, 20) };
    done = (answer) => answer.character.name;
  } else if (was.account !== undefined) {
    warning = filled(t.account, { name: was.account });
    path = '/api/account/name';
    fields = { name: field('rename-account', state.content.chat.accounts.label, 20) };
    done = ({ character, ...account }) => {
      state.user = { ...state.user, ...account };
      return account.accountName;
    };
  } else {
    warning = filled(was.guild === undefined ? t.tag : was.tag === undefined ? t.guild : t.guildAndTag, { name: was.guild, tag: was.tag });
    path = '/api/guild/name';
    fields = {
      ...(was.guild !== undefined && { name: field('rename-guild', t.guildLabel, names.guild.name) }),
      ...(was.tag !== undefined && { tag: field('rename-tag', t.tagLabel, names.guild.tag, { autocapitalize: 'characters' }) }),
    };
    done = (answer) => `${answer.guild.name} [${answer.guild.tag}]`;
  }
  const error = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const submit = h('button', { type: 'submit', class: 'button button--system', text: t.button });
  openDecision(
    h('p', { class: 'system-label', text: '[ SYSTEM ]' }),
    h('p', { class: 'sheet-text rename-warning', text: warning }),
    h('p', { class: 'sheet-text', text: t.free }),
    h(
      'form',
      {
        class: 'stack',
        onSubmit: (event) => {
          event.preventDefault();
          error.hidden = true;
          withButton(submit, async () => {
            try {
              const answer = await call('POST', path, Object.fromEntries(Object.entries(fields).map(([key, { input }]) => [key, input.value])));
              closeSheet();
              toast(filled(t.done, { name: done(answer) }));
            } catch (failure) {
              error.textContent = failure.message;
              error.hidden = false;
              // Changed meanwhile, or given back: the character read again
              // (state.js) tells what still waits.
              if (failure.code === 'character_changed' || failure.code === 'not_allowed') {
                await call('GET', '/api/character');
                if ((state.character.renames ?? []).length < waiting.length) closeSheet();
              }
            }
          });
        },
      },
      ...Object.values(fields).map(({ row }) => row),
      error,
      h('div', { class: 'sheet-actions' }, submit),
    ),
  );
}
