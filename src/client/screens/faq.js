// The FAQ (src/server/faq.js; the author, 22.12.2026: „wiele pytań się
// powtarza”): the questions by topic, each unfolding its answer, a field
// that narrows them as the player types, and under an answer a button to
// the screen it is about and "Kopiuj link", for sending the question to
// someone in the chat (the chat keeps it as "FAQ #12", ../links.js). The
// address #/faq/12 opens on that question, unfolded and in a gold frame.
// The ways here are in ../faq.js.

import { faqTopicArt } from '../art.js';
import { $, fill, h, icon } from '../dom.js';
import { t } from '../i18n.js';
import { writtenText } from '../links.js';
import { motionOn } from '../motion.js';
import { copyText, siteOrigin } from '../native-app.js';
import { call, isUnlocked } from '../state.js';
import { pageHeading, toast } from '../ui.js';

// Letters as they are searched: small ones, without their marks.
const folded = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase();

// The questions with every word typed somewhere in them. A longer word is
// looked for without its ending, as Polish changes it: "ewolucja" finds
// "ewolucje", "arena" finds "Arenie".
export function searched(entries, words) {
  const stems = (folded(words).match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => (word.length > 4 ? word.slice(0, Math.max(4, word.length - 2)) : word));
  if (stems.length === 0) return entries;
  return entries.filter((entry) => {
    const text = folded(`${entry.question} ${entry.answer}`);
    return stems.every((stem) => text.includes(stem));
  });
}

const addressOf = (entry) => `${siteOrigin()}/#/faq/${entry.id}`;

// The question with its address, on the clipboard; where the phone will not
// copy, the note has the address to write down.
function copy(entry) {
  const failed = () => toast(t('Nie udało się skopiować. Adres pytania: {address}', { address: addressOf(entry) }));
  try {
    copyText(`${entry.question} ${addressOf(entry)}`).then(() => toast(t('Skopiowano pytanie z linkiem. Wklej je na czacie.')), failed);
  } catch {
    failed();
  }
}

// One question: its answer under it. `openSettings`: the Ustawienia, for an
// answer whose button opens them; without it (the author's preview) the
// buttons lead nowhere.
export function faqEntry(entry, { open = false, openSettings = null, onToggle = null } = {}) {
  const { screen } = entry;
  return h(
    'details',
    { class: 'faq-entry', open, 'data-faq': entry.id, onToggle: (event) => onToggle?.(event.currentTarget.open) },
    h('summary', { class: 'faq-question' }, h('span', { class: 'faq-question-text', text: entry.question }), h('span', { class: 'faq-marker', 'aria-hidden': 'true' })),
    h(
      'div',
      { class: 'faq-answer' },
      writtenText(entry.answer),
      h(
        'div',
        { class: 'faq-actions' },
        screen &&
          (screen.hash && openSettings
            ? h('a', { class: 'button button--system button--small', href: screen.hash, text: screen.label })
            : h('button', { type: 'button', class: 'button button--system button--small', text: screen.label, onClick: () => openSettings?.() })),
        h('button', { type: 'button', class: 'button button--world button--small faq-copy', onClick: () => openSettings && copy(entry) }, icon('link', { size: 18 }), t('Kopiuj link')),
      ),
    ),
  );
}

export function mountFaq(container, { params, openSettings }) {
  let faq = null;
  let gone = false;
  // The question the address asks for, and the ones unfolded, which stay so
  // while the list is narrowed.
  let asked = params.id ? Number(params.id) : null;
  const unfolded = new Set(asked ? [asked] : []);
  const list = h('div', { class: 'faq-topics' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  const field = h('input', { type: 'search', id: 'faq-search', maxlength: '60', autocomplete: 'off', enterkeyhint: 'search', placeholder: t('Np. ewolucja, gildia, Arena'), onInput: () => render() });

  function render() {
    if (!faq) return;
    const found = searched(faq.entries, field.value);
    fill(
      list,
      faq.topics
        .map((topic) => ({ topic, entries: found.filter((entry) => entry.topic === topic.id) }))
        .filter(({ entries }) => entries.length > 0)
        .map(({ topic, entries }) =>
          h(
            'section',
            { class: 'card faq-topic', 'aria-labelledby': `faq-${topic.id}` },
            h('h2', { class: 'card-title', id: `faq-${topic.id}` }, faqTopicArt(topic.art), topic.name),
            entries.map((entry) => faqEntry(entry, { open: unfolded.has(entry.id), openSettings, onToggle: (open) => (open ? unfolded.add(entry.id) : unfolded.delete(entry.id)) })),
          ),
        ),
      found.length === 0 && h('p', { class: 'muted faq-none', role: 'status', text: faq.entries.length === 0 ? t('Nie ma tu jeszcze pytań.') : t('Nic nie pasuje. Spróbuj innego słowa.') }),
    );
  }

  // The question of the address unfolded, in its gold frame, under the top
  // bar; a word when it is no more.
  function show(id) {
    asked = id;
    if (!asked || !faq) return;
    field.value = '';
    unfolded.add(asked);
    render();
    const entry = list.querySelector(`[data-faq="${asked}"]`);
    if (!entry) {
      toast(t('Tego pytania już tu nie ma.'));
      return;
    }
    entry.classList.add('faq-entry--asked');
    // Once the screen is drawn: the game scrolls a new screen to its top.
    requestAnimationFrame(() => {
      const top = Math.max(0, $('#topbar')?.getBoundingClientRect().bottom ?? 0);
      window.scrollTo({ top: window.scrollY + entry.getBoundingClientRect().top - top - 12, behavior: motionOn() ? 'smooth' : 'auto' });
    });
  }

  fill(
    container,
    pageHeading('FAQ', t('Odpowiedzi na częste pytania')),
    h('div', { class: 'field faq-search' }, h('label', { for: 'faq-search', text: t('Szukaj w pytaniach') }), field),
    list,
    h(
      'section',
      { class: 'card stack faq-more' },
      h('h2', { class: 'card-title', text: t('Nie ma tu Twojego pytania?') }),
      h('p', { class: 'muted', text: isUnlocked('community') ? t('Zapytaj innych graczy na czacie. Gdy coś w grze nie działa, użyj „Zgłoś błąd” w Ustawieniach.') : t('Gdy coś w grze nie działa, użyj „Zgłoś błąd” w Ustawieniach.') }),
      h(
        'div',
        { class: 'faq-actions' },
        isUnlocked('community') && h('a', { class: 'button button--system button--small', href: '#/czat', text: t('Przejdź do czatu') }),
        h('button', { type: 'button', class: 'button button--world button--small', text: t('Otwórz Ustawienia'), onClick: () => openSettings() }),
      ),
    ),
  );

  call('GET', '/api/faq')
    .then((answer) => {
      if (gone) return;
      faq = answer;
      render();
      show(asked);
    })
    .catch((error) => {
      if (!gone) fill(list, h('p', { class: 'chat-error', role: 'status', text: error.message }));
    });

  return {
    // Another question's address (a link in the chat's column on a computer)
    // while the FAQ is open.
    follow(next) {
      show(next.id ? Number(next.id) : null);
      return true;
    },
    unmount() {
      gone = true;
    },
  };
}
