// Shared pieces of the interface: System messages, bottom sheets, a toast and
// confirmation questions.

import { crestMark } from './crest.js';
import { $, append, clear, fill, h, icon, say } from './dom.js';
import { shortDayFormat, timeFormat } from './format.js';
import { MOTIONS, motionChoice, setMotion } from './motion.js';
import { narratorVoiceOn, playSound, setNarratorVoice } from './sound.js';
import { serverNow, state } from './state.js';
import { t } from './i18n.js';
import { fromButton } from './ui-fx.js';

// A message from the System: the cold, ice-blue panel with the [ SYSTEM ] header.
export function systemPanel(...lines) {
  return h(
    'section',
    { class: 'system-panel', 'aria-label': t('Komunikat Systemu') },
    h('div', { class: 'system-message' }, h('p', { class: 'system-label', text: '[ SYSTEM ]' }), lines.map(systemLine)),
  );
}

const systemLine = (line) => (line instanceof Node ? line : h('p', { class: 'system-text', text: line }));

// A long explanation folded (the author: 315 A): its first words in sight,
// the rest under "Jak to działa?"; `rest` may hold elements. `system` gives
// the System's look, for inside its panel.
export function howItWorks(lead, rest, { system = false } = {}) {
  const line = (part) => (part instanceof Node ? part : h('p', { class: system ? 'system-text' : 'muted', text: part }));
  return h(
    'div',
    { class: 'how' },
    lead && line(lead),
    h('details', { class: `how-more${system ? ' how-more--system' : ''}` }, h('summary', { class: 'quiet-button how-toggle' }, icon('help', { size: 16 }), t('Jak to działa?')), [rest].flat().map(line)),
  );
}

// A part of a screen that folds under its title (the author, 4.11.2026: „W
// gildii [...] zeby dalo sie zwijać chociazby tablica prób i pewnie inne
// opcje”): its title with ▾ or ▴, under it `line`, a few words of what lies
// inside, and `dot` when something there waits to be done. It opens as the
// player left it last on this device (`key`), else as `open` says; `force`
// opens it whatever was left, while something in it must be done. `card`
// gives the title a card's heading (with `id` for its label). `art`, a
// picture beside the title and the line, stays in sight while it is folded.
const FOLD_KEY = 'insight-fold-';
export function foldPart({ key, title, line = null, open = true, force = false, dot = false, card = false, id = null, className = '', art = null }, ...children) {
  let left = null;
  try {
    left = localStorage.getItem(FOLD_KEY + key);
  } catch {
    // As `open` says, then.
  }
  const fold = h('details', { class: `fold-part${className ? ` ${className}` : ''}`, open: force || (left === null ? open : left === '1') });
  const summary = h(
    'summary',
    {
      class: `fold-part-summary${art ? ' fold-part-summary--art' : ''}`,
      // Only the player's own taps are kept, not an opening forced by `force`.
      onClick: () => {
        try {
          localStorage.setItem(FOLD_KEY + key, fold.open ? '0' : '1');
        } catch {
          // Kept while the page is open.
        }
      },
    },
    art && h('span', { class: 'fold-part-art', 'aria-hidden': 'true' }, art),
    h(
      'span',
      { class: 'fold-part-head' },
      card ? h('h2', { class: 'card-title', id, text: title }) : h('span', { class: 'fold-part-title', id, text: title }),
      h('span', { class: 'fold-part-marker', 'aria-hidden': 'true' }),
      dot && h('span', { class: 'fold-part-dot', role: 'img', 'aria-label': t('do zrobienia') }),
    ),
    line && h('span', { class: 'fold-part-line', text: line }),
  );
  fold.append(summary, ...children.flat().filter(Boolean));
  return fold;
}

// A text's first sentence and the rest, for howItWorks.
export function splitLead(text) {
  const cut = text.indexOf('. ');
  return cut < 0 ? [text, null] : [text.slice(0, cut + 1), text.slice(cut + 2)];
}

// A System message's way to where it points (the author: 314 A), as a
// button under its words.
export const systemLink = (href, text) => h('a', { class: 'button button--system button--small system-action', href, text });

// The way to another place of the game that its words name („W Skrzyni
// Konta: 1245 szt.”), the whole row to tap: one of the three forms that took
// the place of underlined links (the author, 23.12.2026: „wszędzie z takich
// hiperlinków trzeba zrezygnować i dać ładne przyciski”). The others are
// classes alone: `quiet-button`, a small button for a small thing („wszystkie”,
// „Zgłoś słowa”), and `name-button`, a name on a plate of its own colour that
// shows what it names (styles.css).
export const wayRow = (href, text, onClick = null) => h('a', { class: 'way-row', href, onClick }, h('span', { text }), icon('chevron', { size: 18 }));

// The tag of a character's guild in square brackets beside its name, or
// nothing (the author: "koło nicka na czacie ogólnym i wszędzie powinien
// wyśiwetlać sie tez skrót nazwy Gildii [....] w kwadratowym nawiasie").
// The best guild of last week has its tag in gold (380 C), its words under
// a pointer.
export function guildTag(tag) {
  if (!tag) return null;
  const champion = tag === state.championTag;
  return h('span', { class: champion ? 'guild-tag guild-tag--champion' : 'guild-tag', title: champion ? state.content?.guildFame?.champion : null, text: `[${tag}]` });
}

// The guild beside a name: its small crest and its tag, kept together on a
// line, or nothing outside a guild (3461, the author, 24.12.2026; crest.js).
export const tagAndCrest = (tag, crest) => (tag ? h('span', { class: 'tag-and-crest' }, crestMark(crest, { guild: tag }), guildTag(tag)) : null);

// When a message was written, at the end of the line of its author's name: its
// hour, and of an earlier day the day over it, so that a long name, the guild's
// crest and tag, a role and the level keep to one row with it (the author,
// 28.12.2026: „Rozjeżdża się o wiersz przy długich nickach i nazwach kont”);
// „3 gru, 12:22” side by side where there is room (styles.css, .chat-time--day).
export function messageStamp(at) {
  const date = new Date(at);
  const hour = timeFormat.format(date);
  const today = date.toDateString() === new Date(serverNow()).toDateString();
  return h('time', { class: `chat-time${today ? '' : ' chat-time--day'}`, datetime: date.toISOString() }, today ? hour : [h('span', { text: shortDayFormat.format(date) }), ' ', h('span', { text: hour })]);
}

// The rank by a name: the role in the chat's moderation, or "veteran" (the author,
// 28.12.2026), which has no power there and so is no role.
const rankOf = ({ role, veteran }) => role ?? (veteran ? 'veteran' : null);
const rankWord = (rank) => (rank === 'veteran' ? t('weteran') : rank);
// It whole, „(moderator)”, beside a name on a card or in a list.
export function rankMark(one, before = '') {
  const rank = rankOf(one);
  return rank && h('span', { class: `chat-role chat-role--${rank}`, text: `${before}(${rankWord(rank)})` });
}
// It by a name in the chat, „(admin)”, „(moderator)” or „(weteran)”, the last two „(mod)”
// and „(wet.)” in a narrow line (styles.css, .chat-role-rest and .chat-role-dot).
export function chatRole(one) {
  const rank = rankOf(one);
  if (!rank) return rank;
  const word = rankWord(rank);
  const cut = rank === 'admin' ? word : [word.slice(0, 3), h('span', { class: 'chat-role-rest', text: word.slice(3) }), rank === 'veteran' && h('span', { class: 'chat-role-dot', 'aria-hidden': 'true', text: '.' })];
  return h('span', { class: `chat-role chat-role--${rank}` }, '(', cut, ')');
}
// The rank of who writes to the guild beside its name (4013), or nothing for one without.
// In a line that keeps to one row a long one ends in "…" (styles.css), so it is said whole
// under the pointer.
export const guildRank = (name) => (name ? h('span', { class: `party-leader${name.length > 8 ? ' party-leader--long' : ''}`, title: name, text: name }) : null);

// A character's name in its frame's colour, with a soft glow (the Sklep
// Systemu's "Kolor imienia jak ramka"), wherever its guild's tag goes with
// it; without a colour, as it was. The best character of last week's
// Punkty Sławy has its name in gold instead, the whole week (760 A,
// src/server/fame.js), its words under a pointer, as the best guild's tag.
// `name`: the character's, when the element shows more than it (the chat's
// "Wędrowiec (Radomira)", 832 A).
export function framedName(element, color, name = element.textContent) {
  if (color) {
    element.classList.add('name--framed');
    element.style.setProperty('--name-color', color);
  }
  if (state.fame?.champion && name === state.fame.champion) {
    element.classList.add('name--fame');
    element.title = state.content?.fame?.champion ?? '';
  }
  return element;
}

// A place the narrator can point at (narrator.js).
export function guided(element, guide) {
  element.dataset.guide = guide;
  return element;
}

// A title that is a character's name comes with its `nameColor` (null for
// none), so it shows as names do (framedName). `back`: the address of a
// large "Powrót" on the right (a part's screen back to its board, as the
// Społeczność's, screens/community.js), with `backGuide` its narrator's
// mark.
export function pageHeading(title, subtitle, { tag = null, nameColor, back = null, backGuide = null } = {}) {
  const text = [
    h('h1', { class: 'page-title', tabindex: '-1' }, nameColor !== undefined ? framedName(h('span', { text: title }), nameColor) : title, tag && [' ', guildTag(tag)]),
    subtitle && h('p', { class: 'page-subtitle', text: subtitle }),
  ];
  if (!back) return h('div', { class: 'page-heading' }, text);
  return h(
    'div',
    { class: 'page-heading page-heading--back' },
    h('div', { class: 'page-heading-text' }, text),
    h('a', { class: 'button button--system back-button', href: back, 'data-guide': backGuide }, icon('back', { size: 20 }), t('Powrót')),
  );
}

export function lockLabel(text) {
  return h('span', { class: 'lock-label' }, icon('lock', { size: 14 }), text);
}

// Bottom sheet built on <dialog>: focus stays inside and Escape closes it.
const sheet = () => $('#sheet');

export function openSheet(...children) {
  const dialog = sheet();
  delete dialog.dataset.locked;
  clear(dialog);
  append(dialog, [
    h(
      'div',
      { class: 'sheet-body' },
      h('button', { type: 'button', class: 'sheet-close', 'aria-label': t('Zamknij'), onClick: closeSheet }, icon('close')),
      children,
    ),
  ]);
  if (!dialog.open) {
    // A field still focused under the sheet (an iPhone keeps a list's focus
    // after the choice) would get the focus back when the sheet closes: the
    // phone would zoom to it and open its keyboard or list again.
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.matches('input, select, textarea')) field.blur();
    dialog.showModal();
    playSound('open');
  }
  return dialog;
}

// A sheet that waits for an answer: no close button, and neither Escape nor
// a tap beside it closes it, only its own buttons.
export function openDecision(...children) {
  const dialog = openSheet(...children);
  dialog.dataset.locked = 'true';
  $('.sheet-close', dialog)?.remove();
  return dialog;
}

export function closeSheet() {
  const dialog = sheet();
  if (dialog.open) dialog.close();
}

// Whether a sheet is on show now.
export const sheetOpen = () => Boolean(sheet()?.open);

// Calls `then` once the sheet on show closes; the close of the one before
// it, still on its way, does not count.
export function afterSheet(then) {
  const dialog = sheet();
  const closed = () => {
    if (dialog.open) return;
    dialog.removeEventListener('close', closed);
    then();
  };
  dialog.addEventListener('close', closed);
}

export function initSheet() {
  const dialog = sheet();
  // A tap on the dimmed backdrop (outside the sheet body) closes it, unless
  // the sheet waits for an answer (openDecision).
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && !dialog.dataset.locked) closeSheet();
  });
  dialog.addEventListener('cancel', (event) => {
    if (dialog.dataset.locked) event.preventDefault();
  });
  // The browser tells of a close a moment after it. A sheet closed and
  // another opened at once (the Labirynt's room, then the result of its
  // fight: the guardian's came empty, 19.11.2026) is open again by then,
  // and the close no longer empties it or takes its lock.
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    delete dialog.dataset.locked;
    clear(dialog);
  });
}

// Asks before something that cannot be undone. Resolves to true or false.
// With `typed`, the confirm button waits until that word is typed in, as the
// account's login before deleting the account. `cancelLabel` names the way
// back when "Anuluj" is the thing asked about. `details`: what more the
// question shows under its text (a list, say). `other`: a third answer, {
// label, value }, on a button of its own over the two, which resolves to its
// `value` (as "Spróbuj jeszcze raz" before a trip goes without the
// Przymierze's echoes, screens/party.js).
export function confirmAction({ title, text, confirmLabel, cancelLabel = t('Anuluj'), danger = false, typed = null, details = null, other = null }) {
  return new Promise((resolve) => {
    let answered = false;
    const answer = (value) => {
      if (answered) return;
      answered = true;
      closeSheet();
      resolve(value);
    };
    const confirm = h('button', {
      type: 'button',
      class: danger ? 'button button--danger' : 'button button--system',
      disabled: Boolean(typed),
      onClick: () => answer(true),
      text: confirmLabel,
    });
    const input =
      typed &&
      h('input', {
        id: 'confirm-typed',
        type: 'text',
        autocomplete: 'off',
        autocapitalize: 'none',
        autocorrect: 'off',
        spellcheck: 'false',
        onInput: (event) => {
          confirm.disabled = event.currentTarget.value.trim().toLowerCase() !== typed.toLowerCase();
        },
      });
    const dialog = openSheet(
      h('h2', { class: 'sheet-title', text: title }),
      h('p', { class: 'sheet-text', text }),
      details,
      input && h('div', { class: 'field' }, h('label', { for: 'confirm-typed', text: t('Wpisz „{typed}”, żeby potwierdzić.', { typed }) }), input),
      other && h('button', { type: 'button', class: 'button button--system', onClick: () => answer(other.value), text: other.label }),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', onClick: () => answer(false), text: cancelLabel }), confirm),
    );
    dialog.addEventListener('close', () => answer(false), { once: true });
  });
}

let toastTimer = null;

// A toast shows over an open sheet too (the author: a refusal "pokazuje się
// pod okienkiem"): as a popover it sits in the top layer, and showing it
// anew puts it above a sheet opened in the meantime. It stays for as long as it
// takes to read it, and a tap on it closes it at once (initToast).
export function toast(message) {
  const element = $('#toast');
  fill(element, h('span', { class: 'toast-text', text: message }), h('span', { class: 'toast-close', 'aria-hidden': 'true' }, icon('close', { size: 16 })));
  // Under the top bar's first row, over the HP and XP bars, so it hides
  // neither the levels, the gold and the buttons beside them nor the bag's
  // rows (players, through the author: "zasłaniające informacje o lvl,
  // złocie"). Without the top bar in sight it keeps to the top (styles.css).
  const row = document.querySelector('#topbar .topbar-row');
  const bottom = row?.getBoundingClientRect().bottom ?? 0;
  element.style.top = bottom > 0 ? `${Math.round(bottom + 4)}px` : '';
  element.hidden = false;
  if (element.showPopover) {
    if (element.matches(':popover-open')) element.hidePopover();
    element.showPopover();
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, Math.max(3000, 1500 + String(message).length * 50));
}

function hideToast() {
  const element = $('#toast');
  clearTimeout(toastTimer);
  if (element.hidePopover && element.matches(':popover-open')) element.hidePopover();
  element.hidden = true;
}

// The tap that closes it (a player, 1.01.2027: „Chociaż żeby był x, żeby można
// było to od razu zamknąć, bo cały czas zasłania wszystkie cztery górne paski”),
// taken by its place on the screen: under an open window nothing outside it gets
// a tap of its own, and this one would close the window instead.
export function initToast() {
  const element = $('#toast');
  window.addEventListener(
    'click',
    (event) => {
      if (element.hidden) return;
      const box = element.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) return;
      event.preventDefault();
      event.stopPropagation();
      hideToast();
    },
    true,
  );
}

// Runs an action from a button: disables it meanwhile and shows errors as a toast.
// The skin tones as dots to choose from (data/skins.json), `current` marked.
// A tap marks another once `pick` resolves true (its id and the dot).
export function skinSwatches(current, pick) {
  const tones = state.content.skins.tones;
  const dots = tones.map((tone) =>
    h('button', {
      type: 'button',
      class: 'skin-swatch',
      role: 'radio',
      'aria-checked': String(tone.id === current),
      'aria-label': tone.name,
      title: tone.name,
      dataset: { skin: tone.id },
      onClick: async (event) => {
        const dot = event.currentTarget;
        if (dot.getAttribute('aria-checked') === 'true' || !(await pick(tone.id, dot))) return;
        for (const other of dots) other.setAttribute('aria-checked', String(other.dataset.skin === tone.id));
      },
    }),
  );
  for (const [index, dot] of dots.entries()) dot.style.backgroundColor = tones[index].swatch;
  return dots;
}

export async function withButton(button, action) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    // What its answer brings flies from it (ui-fx.js).
    await fromButton(button, action);
  } catch (error) {
    toast(error.message);
  } finally {
    // Also one out of the page for the moment: what stands in a window waits aside while a question
    // takes its place (drawer in explore-compact.js) and comes back a little after the answer, so
    // „Przewiń” stayed grey after „Anuluj” (a player, 1.01.2027).
    button.disabled = false;
  }
}

// What is left of the day's rerolls of a board in the Osada (`rerolls`:
// { daily, left }), in words, with when new ones come once none is left.
export const rerollsText = ({ daily, left }) =>
  left > 0 ? t('Przelosowania dziś: {left} z {daily}', { left, daily }) : t('Przelosowania dziś: 0 z {daily}. Nowe o północy.', { daily });

// The die by an entry of the Osada's boards, the Tablica zleceń's order or
// the Poszukiwani's poster (24.11.2026; the author: „potrzeba jeszcze
// przelosowania tablicy poszukiwanych oraz zleceń (zamiast odrzucania i
// czekania 12 godzin)”), in the look of the narrator's quests' die (1023 B):
// a tap draws the entry anew at once (`reroll`). With none of the day's
// rerolls left it stands disabled, saying when new ones come.
export function rerollDie({ label, rerolls, reroll, className = '' }) {
  const none = rerolls.left === 0;
  return h(
    'button',
    {
      type: 'button',
      class: `button quest-reroll board-reroll ${className}`.trim(),
      'aria-label': none ? `${label}. ${rerollsText(rerolls)}` : label,
      title: none ? rerollsText(rerolls) : label,
      disabled: none,
      onClick: (event) => withButton(event.currentTarget, reroll),
    },
    icon('dice', { size: 20 }),
  );
}

// A bar's numbers too long to show whole ("1234567 / 9876543"): a
// percentage instead. `room`: how many characters fit.
export const meterTooLong = (current, total, room = 15) => `${current} / ${total}`.length > room;

export function meter({ label, value, max, kind }) {
  const fill = h('div', { class: 'meter-fill' });
  const text = h('span', { class: 'meter-value' });
  const element = h(
    'div',
    { class: `meter meter--${kind}` },
    h('div', { class: 'meter-label' }, h('span', { text: label }), text),
    h('div', { class: 'meter-track' }, fill),
  );
  // Long numbers (XP later on) are shown as a percentage, so the bar stays
  // readable; `percent` sets the form for a bar shown beside another in the
  // same one (the top bar's two XP bars, layout.js).
  const set = (current, total, { percent = meterTooLong(current, total) } = {}) => {
    const share = total > 0 ? Math.max(0, Math.min(1, current / total)) : 0;
    const exact = `${current} / ${total}`;
    say(text, percent ? `${Math.floor(share * 100)}%` : exact);
    if (element.title !== exact) element.title = exact;
    // By tenths of a percent, under a pixel: HP coming back second by second
    // would keep the bar's slide, and the page's layout with it, going on.
    const width = `${Math.round(share * 1000) / 10}%`;
    if (fill.style.width !== width) fill.style.width = width;
  };
  set(value, max);
  return { element, set };
}

// "Głos narratora": the switch on the creation screen and in the settings.
export const voiceSwitch = (labelId) => switchButton(labelId, narratorVoiceOn, setNarratorVoice, [t('Włączony'), t('Wyłączony')]);

// "Animacje" in the settings (motion.js): full, economical or off.
export function motionSwitch(labelId) {
  const names = { on: t('Pełne'), saving: t('Oszczędne'), off: t('Wyłączone') };
  const buttons = MOTIONS.map((choice) =>
    h('button', {
      type: 'button',
      class: 'segmented-option',
      text: names[choice],
      onClick: () => {
        setMotion(choice);
        show();
      },
    }),
  );
  const show = () => buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(MOTIONS[index] === motionChoice())));
  show();
  return h('div', { class: 'segmented segmented--three', role: 'group', 'aria-labelledby': labelId, 'aria-describedby': `${labelId}-hint` }, buttons);
}

// An on/off switch of the settings, as these two and "Muzyka" (app.js):
// `read` and `write` keep the choice, the words say it.
export function switchButton(labelId, read, write, [onText, offText]) {
  const button = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': labelId });
  const show = () => {
    button.setAttribute('aria-checked', String(read()));
    button.textContent = read() ? onText : offText;
  };
  button.addEventListener('click', () => {
    write(!read());
    show();
  });
  show();
  return button;
}
