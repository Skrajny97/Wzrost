// What a guild and a character say of themselves (src/server/descriptions.js;
// two players' ideas of 26.12.2026): the words with "Pokaż całość" and "A→
// Przetłumacz", as they stand under the guild's crest (guild-board.js), on the
// guild's card (guild-apply.js) and on the character's (profile.js), and the
// window they are written in. They are a message of the chat, so before the
// first one the chat's rules are accepted, and a report goes to its
// moderation.

import { chatLength, lengthState } from './chat-length.js';
import { h } from './dom.js';
import { language, t } from './i18n.js';
import { linkedText } from './links.js';
import { call, state } from './state.js';
import { askTranslation } from './translation.js';
import { closeSheet, confirmAction, openDecision, openSheet, toast, withButton } from './ui.js';

// The words of a description (`about`, descriptionView): as many lines as its
// place has room for (styles.css, --description-lines), without the empty ones,
// and the rest at "Pokaż całość"; in the page's other language with "A→
// Przetłumacz", which puts the machine's words in their place and back. `more`:
// the place's own buttons after those two.
export function described(about, ...more) {
  let open = false;
  let foreign = false;
  let translated = null;
  const words = h('p', { class: 'description-text' });
  const note = h('small', { class: 'chat-translation-note', text: t('Tłumaczenie maszynowe') });
  const whole = h('button', { type: 'button', class: 'quiet-button', onClick: () => ((open = !open), draw()) });
  const turn = async () => {
    translated ??= await askTranslation(about.id);
    foreign = !foreign && translated !== null;
    draw();
  };
  const other = about.language && about.language !== language() && !about.own && h('button', { type: 'button', class: 'chat-translate', onClick: () => withButton(other, turn) });
  const row = h('div', { class: 'description-actions' }, whole, other, more);
  const box = h('div', { class: 'description' }, words, note, row);

  const say = (text) => words.replaceChildren(...(about.links && !foreign ? linkedText(text) : [text]));
  function draw() {
    const text = foreign ? translated : about.text;
    words.classList.toggle('description-text--short', !open);
    say(text);
    // Nothing more to show: no button for it.
    const long = words.scrollHeight > words.clientHeight + 1;
    if (long) say(text.replace(/\n{2,}/g, '\n'));
    whole.hidden = !open && !long;
    whole.setAttribute('aria-expanded', String(open));
    whole.textContent = open ? t('Zwiń') : t('Pokaż całość');
    note.hidden = !foreign;
    if (other) other.textContent = foreign ? t('A→ Oryginał') : t('A→ Przetłumacz');
    row.hidden = whole.hidden && !other && more.every((one) => !one);
  }
  draw();
  // How much of it shows is known only on the page, and changes with its width.
  if (typeof ResizeObserver === 'function') {
    let width = 0;
    new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      draw();
    }).observe(box);
  }
  return box;
}

// The window a description is written, changed and taken away in. `kind`:
// "guild" or "character"; `about`: the one there is, or null; `saved(about)`
// gets the new one, or null. It closes only by its own buttons, so nothing
// typed is lost by a tap beside it (`draft`: what was typed, once the chat's
// rules were accepted on the way).
export function openDescription(kind, about, saved, draft = about?.text ?? '') {
  const { descriptions, linkMaxLength } = state.content.chat;
  const most = descriptions[kind];
  const guild = kind === 'guild';
  const { title, lead, example } = guild
    ? { title: t('Opis gildii'), lead: t('Zobaczy go każdy członek pod herbem i każdy, kto otworzy kartę gildii.'), example: t('Np. zasady, godziny gry i kogo szukacie') }
    : { title: t('Opis postaci'), lead: t('Zobaczy go każdy, kto otworzy kartę Twojej postaci.'), example: t('Np. kim jest Twoja postać') };
  // Counted as the server counts it (chat-length.js); a guild's links as their
  // labels, their addresses beyond the length shown.
  const field = h('textarea', { id: 'description', class: `description-field description-field--${kind}`, maxlength: String(guild ? linkMaxLength : most), placeholder: example });
  const used = h('span', {});
  const count = () => {
    const signs = chatLength(field.value, guild, guild);
    used.textContent = `${signs} / ${most}`;
    used.className = lengthState(signs, most) === 'full' ? 'description-count--full' : '';
  };
  field.addEventListener('input', count);
  field.value = draft;
  count();
  const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });

  const send = async (text) => {
    const answer = await call('POST', guild ? '/api/guild/description' : '/api/character/description', { text });
    closeSheet();
    toast(answer.text);
    saved(answer.description);
  };
  const save = async () => {
    try {
      await send(field.value);
    } catch (error) {
      if (error.code === 'rules') return chatRules(() => openDescription(kind, about, saved, field.value));
      failure.textContent = error.message;
      failure.hidden = false;
    }
  };
  const remove = async () => {
    const typed = field.value;
    const sure = await confirmAction({ title: guild ? t('Usunąć opis gildii?') : t('Usunąć opis postaci?'), text: t('Opis zniknie u wszystkich. Nowy napiszesz, kiedy zechcesz.'), confirmLabel: t('Usuń'), danger: true });
    if (sure) await send('');
    else openDescription(kind, about, saved, typed);
  };
  const button = (label, look, run) => h('button', { type: 'button', class: `button button--${look}`, text: label, onClick: (event) => withButton(event.currentTarget, run) });
  openDecision(
    h('h2', { class: 'sheet-title', text: title }),
    h('p', { class: 'sheet-text', text: lead }),
    h('div', { class: 'apply-field' }, h('label', { for: 'description', class: 'mk-label' }, h('span', { text: t('Treść opisu') }), used), field),
    failure,
    h('div', { class: 'sheet-actions' }, button(t('Anuluj'), 'world', closeSheet), button(t('Zapisz'), 'system', save)),
    about && h('button', { type: 'button', class: 'quiet-button description-remove', text: t('Usuń opis'), onClick: (event) => withButton(event.currentTarget, remove) }),
  );
}

// The chat's rules, accepted once before the first words anyone else reads;
// then `go()`. `lead`: what they are for, the descriptions here.
export function chatRules(go, lead = t('W opisach obowiązują te same zasady co na czacie.')) {
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Zasady czatu') }),
    h('p', { class: 'sheet-text', text: lead }),
    h('div', { class: 'description-rules' }, state.content.chat.rules.map((line) => h('p', { text: line }))),
    h('button', {
      type: 'button',
      class: 'button button--system',
      text: t('Akceptuję zasady czatu'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          await call('POST', '/api/chat/rules');
          go();
        }),
    }),
  );
}
