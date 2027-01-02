// The Świetlica of the Chata on the page (src/server/house-visits.js): the guest
// book, as it stands in the window of the room at home and under somebody else's
// house, with an entry a day for whoever the house receives, and at home the
// day's visits and where a visit of one's own would still count. An entry is a
// message of the chat, so before the first one the chat's rules are accepted, and
// a report goes to its moderation.

import { chatLength, lengthState } from './chat-length.js';
import { openChatRules } from './chat-rules.js';
import { fill, h, icon } from './dom.js';
import { dateTimeFormat, formatNumber } from './format.js';
import { t } from './i18n.js';
import { openProfile } from './profile.js';
import { call } from './state.js';
import { confirmAction, openSheet, toast, withButton } from './ui.js';

const button = (label, kind, run) => h('button', { type: 'button', class: `button button--${kind}`, text: label, onClick: (event) => withButton(event.currentTarget, run) });

// An entry of another player to the moderation, or no more words of that player
// for the one who reads, in a window of its own; `again()` opens the one before.
function reportSheet(entry, again) {
  openSheet(
    h('h2', { class: 'sheet-title', text: entry.name }),
    h('p', { class: 'sheet-text description-text', text: entry.text }),
    h(
      'div',
      { class: 'chat-sheet-actions' },
      button(t('Zgłoś moderacji'), 'danger', async () => {
        await call('POST', '/api/chat/report', { messageId: entry.id });
        toast(t('Zgłoszone. Dziękujemy.'));
        await again();
      }),
      button(t('Ukryj wiadomości tej postaci'), 'world', async () => {
        await call('POST', '/api/chat/block', { messageId: entry.id });
        toast(t('Wiadomości postaci {name} są ukryte. Pokażesz je znowu w ustawieniach czatu, pod zębatką przy tytule.', { name: entry.name }));
        await again();
      }),
      button(t('Wróć'), 'world', again),
    ),
  );
}

/**
 * The guest book with `entries`: each with who wrote it and when, for the host
 * and for its writer with „Usuń”, for the others with „Zgłoś”. `host`: whether it
 * is the reader's own; `again()`: shows the book anew once an entry is gone, or
 * after a window over it.
 */
export function guestBook(entries, { host, again }) {
  const remove = async (entry) => {
    const sure = await confirmAction({ title: t('Usunąć wpis?'), text: `${entry.name}: ${entry.text}`, confirmLabel: t('Usuń'), danger: true });
    if (sure) toast((await call('POST', '/api/house/book/delete', { id: entry.id })).text);
    await again();
  };
  return h(
    'section',
    { class: 'house-book' },
    h('h3', { class: 'house-part-title', text: t('Księga gości') }),
    entries.length === 0
      ? h('p', { class: 'muted', text: host ? t('Nikt się tu jeszcze nie wpisał.') : t('Nikt się tu jeszcze nie wpisał. Możesz być pierwszą osobą.') })
      : h(
          'ul',
          {},
          entries.map((entry) =>
            h(
              'li',
              { class: 'house-entry' },
              h('div', { class: 'house-entry-head' }, h('button', { type: 'button', class: 'name-button', text: entry.name, onClick: () => openProfile(entry.name) }), h('time', { text: dateTimeFormat.format(new Date(entry.at)) })),
              h('p', { text: entry.text }),
              h(
                'div',
                { class: 'house-entry-actions' },
                !entry.own && h('button', { type: 'button', class: 'quiet-button', text: t('Zgłoś'), 'aria-label': t('Zgłoś wpis: {name}', { name: entry.name }), onClick: () => reportSheet(entry, again) }),
                (host || entry.own) && h('button', { type: 'button', class: 'quiet-button', text: t('Usuń'), 'aria-label': t('Usuń wpis: {name}', { name: entry.name }), onClick: (event) => withButton(event.currentTarget, () => remove(entry)) }),
              ),
            ),
          ),
        ),
  );
}

/**
 * The line an entry of the day is written in, in the house of `name`, of
 * `length` signs at most; `signed(book)` gets the book with it. `draft`: what was
 * typed, once the chat's rules were accepted on the way (`back(typed)`).
 */
export function signForm(name, { length, signed, back, draft = '' }) {
  const field = h('textarea', { id: 'house-entry', class: 'description-field house-entry-field', maxlength: String(length), rows: '2', placeholder: t('Np. pozdrowienia od gildii') });
  const used = h('span', {});
  const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const count = () => {
    const signs = chatLength(field.value, false, false);
    used.textContent = `${signs} / ${length}`;
    used.className = lengthState(signs, length) === 'full' ? 'description-count--full' : '';
    send.disabled = field.value.trim() === '';
  };
  const send = h('button', {
    type: 'button',
    class: 'button button--system',
    text: t('Wpisz się'),
    onClick: () =>
      withButton(send, async () => {
        try {
          const { book } = await call('POST', '/api/house/book', { name, text: field.value });
          toast(t('Twój wpis jest w księdze gości.'));
          signed(book);
        } catch (error) {
          if (error.code === 'rules') return openChatRules({ lead: t('W księdze gości obowiązują te same zasady co na czacie.'), accepted: () => back(field.value) });
          failure.textContent = error.message;
          failure.hidden = false;
        }
        return null;
      }),
  });
  field.value = draft;
  field.addEventListener('input', count);
  count();
  return h('div', { class: 'house-sign' }, h('label', { for: 'house-entry', class: 'mk-label' }, h('span', { text: t('Twój wpis na dziś') }), used), field, failure, send);
}

/**
 * The Świetlica at home (GET /api/house/common), under the words of its window:
 * how many visits have counted today, where one's own still would, each leading
 * to that house (`visit(name)`), and the book. `again()` opens the window anew.
 */
export function commonParts({ visit, again }) {
  const box = h('div', { class: 'house-common' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  const load = async () => {
    try {
      const { common } = await call('GET', '/api/house/common');
      const { visits, made, hosts, book } = common;
      const day = (label, { today, of }) => h('li', {}, h('span', { text: label }), h('strong', { text: `${formatNumber(today)} / ${formatNumber(of)}` }));
      fill(
        box,
        h('ul', { class: 'house-day' }, day(t('Goście u Ciebie dziś'), visits), day(t('Twoje odwiedziny dziś'), made)),
        hosts.length > 0 && [
          h('h3', { class: 'house-part-title', text: t('Możesz dziś odwiedzić') }),
          h('div', { class: 'house-hosts' }, hosts.map(({ name, level }) => h('button', { type: 'button', class: 'house-host', onClick: () => visit(name) }, h('span', { text: name }), h('small', { text: t('poz. {level}', { level }) }), icon('chevron', { size: 16 })))),
        ],
        guestBook(book, { host: true, again }),
      );
    } catch (error) {
      fill(box, h('p', { class: 'chat-error', role: 'status', text: error.message }));
    }
  };
  load();
  return box;
}
