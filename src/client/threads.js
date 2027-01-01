// What a list of topics and a topic with its posts are made of, in the looks the
// author accepted on 26.12.2026 for the talks with him and on 28.12.2026 for the
// guild's Forum (styles.css, .thread-*): faces, days and marks, a post with what can
// be done with it, the window a topic or a correction is written in and the line an
// answer is. The two differ in who may do what and in what they ask the server for
// (guild-forum.js and the screen of the talks); the chat's rules, silences,
// translations and moderation are the same for both.

import { chatLength, lengthState } from './chat-length.js';
import { fill, h, icon } from './dom.js';
import { fitWords } from './growing-box.js';
import { language, t } from './i18n.js';
import { openProfile } from './profile.js';
import { untilText, withWays } from './screens/community.js';
import { bust } from './screens/select.js';
import { call, serverNow, state } from './state.js';
import { askTranslation } from './translation.js';
import { closeSheet, framedName, openDecision, openSheet, toast, withButton } from './ui.js';

// --- Words, days and faces ---------------------------------------------------

// A word of one letter ("w", "z") keeps to the next one, never last in its line.
export const held = (text) => [0, 1].reduce((said) => said.replace(/(^|[^\p{L}\p{N}])([aiouwz]) /giu, '$1$2\u00a0'), text);
export const together = (text) => text.replaceAll(' ', '\u00a0');

// A name with soft hyphens between the syllables of its words of `from` letters or more
// („Niepowstrzymana”, „legendarny”): where its place is narrow, or only the letters are enlarged,
// in another app's own browser, they break there rather than run out of it or anywhere. `keep`
// letters at least stay on either side.
const SYLLABLE = /[aeiouyąęó](?:[lłmnńrj](?=[^aeiouyąęó])|ch(?=w))?(?=[^aeiouyąęó]+[aeiouyąęó])/g;
export const syllabled = (name, from = 13, keep = 4) =>
  name.replace(new RegExp(`\\p{L}{${from},}`, 'gu'), (word) =>
    word.replace(SYLLABLE, (end, at) => {
      const left = at + end.length;
      return left >= keep && left <= word.length - keep ? `${end}\u00ad` : end;
    }),
  );

const locale = () => (language() === 'en' ? 'en-GB' : 'pl-PL');
const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
// „dziś, 10:42”, „wczoraj, 21:30”, else the day, by the player's clock.
export function whenOf(ms) {
  const [at, now] = [new Date(ms), new Date(serverNow())];
  const days = Math.round((midnight(now) - midnight(at)) / 86400000);
  if (days > 1) return together(new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', ...(at.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }).format(at));
  return together(`${days < 1 ? t('dziś') : t('wczoraj')}, ${new Intl.DateTimeFormat(locale(), { hour: 'numeric', minute: '2-digit' }).format(at)}`);
}

// The face of a post or a topic: its writer's bust, or an empty frame for a
// character that is gone.
export const faceOf = ({ look }) => h('span', { class: 'select-portrait thread-face', 'aria-hidden': 'true' }, look ? bust(look) : icon('person', { size: 28 }));
export const goneName = () => t('postać usunięta');
// `kind`: "gold", or "quiet" for what a topic only is.
export const chip = (name, words, kind = 'gold') => h('span', { class: `chip thread-chip thread-chip--${kind}` }, icon(name, { size: 14 }), words);
// In the corner of a tab and of a topic while something there is new.
export const newDot = () => h('span', { class: 'community-dot', role: 'img', 'aria-label': t('nowe') });
// Under a title, its parts between dots, each whole in its line.
export const meta = (...parts) => h('span', { class: 'change-meta', text: parts.filter(Boolean).map(together).join('\u00a0· ') });

export const loading = () => h('p', { class: 'muted', text: t('Wczytywanie…') });
export const act = (label, run, kind = 'world') => h('button', { type: 'button', class: `button button--${kind}`, text: label, onClick: (event) => withButton(event.currentTarget, run) });

// --- A post --------------------------------------------------------------------

// A writer's name, which leads to its character.
export const writerName = (post) =>
  framedName(h('button', { type: 'button', class: 'chat-name', 'aria-label': t('{name}: zobacz postać', { name: post.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(post.name)), text: post.name }), post.nameColor, post.name);

/**
 * A post: `who` wrote it and when, what can be done with it (`tools`), its words and
 * its translation, asked for at `path`. `look`: more classes of its own; `face`: in
 * place of its writer's bust. One taken down is a line that says so.
 */
export function postItem(post, { who, tools = null, look = '', face = faceOf(post), path, under = null } = {}) {
  if (post.gone) {
    const words = { removed: t('Ten wpis został usunięty.'), waits: t('Ten wpis czeka na decyzję moderacji.'), hidden: t('Wpis osoby, którą ukrywasz.') };
    return h('li', { class: 'card thread-post thread-post--gone' }, h('p', { class: 'muted', text: held(words[post.gone]) }), tools);
  }
  return h(
    'li',
    { class: `card thread-post${look && ` ${look}`}` },
    face,
    h(
      'div',
      { class: 'thread-post-body' },
      h('div', { class: 'thread-post-head' }, h('span', { class: 'thread-who' }, who, h('span', { class: 'thread-when', text: whenOf(post.at) })), tools),
      h('p', { class: 'thread-said' }, withWays({ ...post, text: held(post.text) }), post.edited && h('span', { class: 'thread-edited', text: ` (${t('poprawiony')})` })),
      under,
      translation(post, path),
    ),
  );
}

// "A→ Przetłumacz" under a post in the other language, as in the chat.
function translation(post, path) {
  if (post.own || !post.language || post.language === language()) return null;
  const words = h('div', { class: 'chat-translation', hidden: true });
  let made = false;
  const turn = async () => {
    if (!made) {
      const translated = await askTranslation(post.id, path);
      if (translated === null) return;
      fill(words, h('p', { class: 'chat-translation-text', text: translated }), h('small', { class: 'chat-translation-note', text: t('Tłumaczenie maszynowe') }));
      made = true;
    }
    words.hidden = !words.hidden;
    button.textContent = words.hidden ? t('A→ Przetłumacz') : t('A→ Oryginał');
  };
  const button = h('button', { type: 'button', class: 'chat-translate', text: t('A→ Przetłumacz'), onClick: () => withButton(button, turn) });
  return [words, button];
}

// Over the answers since the last visit.
export const newsLine = () => h('li', { class: 'thread-new' }, h('span', { text: t('Nowe odpowiedzi') }));
// "…" at a post, `label` naming what it opens.
export const moreButton = (label, open) => h('button', { type: 'button', class: 'quiet-button thread-more', 'aria-haspopup': 'dialog', 'aria-label': label, onClick: open }, icon('more', { size: 20 }));

/**
 * The sheet of a post, as of a message of the chat: `title` over its words, and what
 * can be done with it. Not a sheet of the chat's own, which goes when the chat does
 * (community.js, unmount): beside the game on a wide computer.
 */
export const postSheet = (title, post, ...actions) =>
  openSheet(h('h2', { class: 'sheet-title thread-sheet', text: title }), post && h('p', { class: 'sheet-text chat-sheet-text thread-said' }, withWays(post)), h('div', { class: 'chat-sheet-actions' }, actions));

/**
 * In the sheet of someone else's post: a report of it for the moderation at
 * `report`, and its writer hidden at `hide`, both told the post as `body`. `hidden()`
 * runs once its posts are. `quiet`: more is done from this sheet than that.
 */
export const strangerActs = (post, { report, hide, body, hidden, quiet = false }) => [
  act(
    t('Zgłoś'),
    async () => {
      await call('POST', report, body);
      closeSheet();
      toast(t('Zgłoszono. Moderacja sprawdzi ten wpis.'));
    },
    quiet ? 'world' : 'danger',
  ),
  act(t('Ukryj tę osobę'), async () => {
    await call('POST', hide, body);
    closeSheet();
    toast(t('Wiadomości postaci {name} są ukryte. Pokażesz je znowu w ustawieniach czatu, pod zębatką przy tytule.', { name: post.name }));
    await hidden();
  }),
];

/**
 * In the sheet of a post, for the moderation: its decisions, told at `path`.
 * `opens`: the post opens a topic, which goes with it; `removed()` runs once the post
 * is taken down.
 */
export function moderationActs(post, { path, opens, removed }) {
  const decide = (action, words) => async () => {
    await call('POST', path, { messageId: post.id, action });
    closeSheet();
    toast(words);
    if (action === 'hide') await removed();
  };
  return [
    h('p', { class: 'chat-sheet-label', text: t('Moderacja') }),
    act(opens ? t('Usuń temat') : t('Usuń wpis'), decide('hide', opens ? t('Temat usunięty.') : t('Wpis usunięty.')), 'danger'),
    act(t('Wycisz na dobę'), decide('muteDay', t('Czat wyciszony na dobę.'))),
    act(t('Wycisz na stałe'), decide('muteForever', t('Czat wyciszony na stałe.')), 'danger'),
  ];
}

// --- Writing -----------------------------------------------------------------

export const silence = (me) => t('Czat jest dla Ciebie wyciszony {until}.', { until: untilText(me.mutedUntil) });

/**
 * Runs what one does to write, unless the account is silenced; the chat's rules are
 * shown first to one who has not accepted them, once: `lead` says that they hold here,
 * and `path` takes the yes.
 */
export function withRules(me, { lead, path }, run) {
  if (me.mutedUntil) return toast(silence(me));
  if (me.rulesAccepted) return run();
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Zasady czatu') }),
    h('p', { class: 'sheet-text', text: held(lead) }),
    h('div', { class: 'thread-rules' }, state.content.chat.rules.map((line) => h('p', { text: line }))),
    h(
      'div',
      { class: 'chat-sheet-actions' },
      act(
        t('Akceptuję zasady czatu'),
        async () => {
          await call('POST', path);
          me.rulesAccepted = true;
          closeSheet();
          await run();
        },
        'system',
      ),
    ),
  );
}

// The signs used of the most a post may have (`me.post`), counted as the server
// counts them, over the field's edge as in the chat (chat-length.js). `me.links`: the
// addresses of its links do not count.
function counted(field, me) {
  const counter = h('span', { class: 'chat-count', hidden: true });
  const count = () => {
    const used = chatLength(field.value, me.links, true);
    const look = lengthState(used, me.post);
    counter.hidden = used === 0;
    counter.classList.toggle('chat-count--near', look === 'near');
    counter.classList.toggle('chat-count--full', look === 'full');
    counter.textContent = used === 0 ? '' : `${used}/${me.post}`;
  };
  field.addEventListener('input', count);
  count();
  return counter;
}
// The addresses go beyond the length a post shows.
const mostTyped = (me) => String(me.links ? state.content.chat.linkMaxLength : me.post);

/**
 * The window of a new topic, or of a post corrected: a title where it has one
 * (`title`, null for an answer) and its words, under what else is chosen with them
 * (`over`). It closes only by its own buttons, so nothing typed is lost by a tap
 * beside it; `typed({ title, text })` hears every change and `cancelled()` "Anuluj".
 */
export function writeSheet({ heading, label, confirm, me, over = null, title = null, text = '', under = null, typed = null, cancelled = null, send }) {
  const name = title === null ? null : h('input', { type: 'text', id: 'thread-title', autocomplete: 'off', maxlength: String(me.title.max), value: title });
  const words = h('textarea', { id: 'thread-words', class: 'thread-words', rows: '6', maxlength: mostTyped(me) });
  words.value = text;
  const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const submit = h('button', { type: 'submit', class: 'button button--system', text: confirm });
  const field = (input, said, more = null) => h('div', { class: 'field' }, h('label', { for: input.id, text: said }), h('span', { class: 'chat-field' }, input, more));
  const written = () => ({ text: words.value, ...(name && { title: name.value }), ...under?.written() });
  for (const input of [name, words]) input?.addEventListener('input', () => typed?.(written()));
  const cancel = () => {
    closeSheet();
    cancelled?.();
  };
  openDecision(
    h('h2', { class: 'sheet-title', text: heading }),
    h(
      'form',
      {
        class: 'thread-form',
        onSubmit: (event) => {
          event.preventDefault();
          withButton(submit, async () => {
            try {
              await send(written());
              closeSheet();
            } catch (error) {
              failure.textContent = error.message;
              failure.hidden = false;
            }
          });
        },
      },
      over,
      name && field(name, t('Tytuł')),
      field(words, label, counted(words, me)),
      under?.element,
      failure,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: cancel }), submit),
    ),
  );
  (name ?? words).focus();
}

/**
 * The line to write an answer in, under the posts: as high as its words
 * (growing-box.js). `typed(words)` hears every change, and `send(button)` is
 * run for one that says something. → `{ element, field, write(words) }`.
 */
export function answerLine({ id, me, typed, send, over = null }) {
  const field = h('textarea', { id, rows: '1', autocomplete: 'off', placeholder: t('Twoja odpowiedź'), 'aria-label': t('Twoja odpowiedź'), maxlength: mostTyped(me) });
  const button = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Wyślij') });
  const row = h('div', { class: 'chat-form-row' }, h('span', { class: 'chat-field' }, field, counted(field, me)), button);
  field.addEventListener('input', () => {
    typed(field.value);
    fitWords(field, row);
  });
  const submit = (event) => {
    event.preventDefault();
    if (field.value.trim()) send(button);
  };
  return {
    element: h('div', { class: 'chat-footer thread-write' }, h('form', { class: 'chat-form', onSubmit: submit }, over, row)),
    field,
    write(words) {
      field.value = words;
      field.dispatchEvent(new Event('input'));
    },
  };
}
