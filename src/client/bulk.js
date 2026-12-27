// The bulk buttons (1491 B, the author's choice on the review page,
// 5.12.2026, at a player's proposal: „co się da to zautomatyzować żeby mniej
// czasu poświęcać grze”): „Walcz 5 razy” on the Arena (pvp-arena.js),
// „Atakuj 3 razy” at the Postrach Krainy (world-boss.js), the Bestia Gildii
// (guild-beast.js) and the strażnik of the Wyprawa (guild-expedition.js),
// „Porozmawiaj ze wszystkimi” in the Kwatery (companions.js), and since
// 6.12.2026 „Poluj {count} razy” for the Szybkie and Błyskawiczne polowania
// (quick-hunts.js, a player's idea). The action
// goes one after another as so many taps would (repeated), each answered by
// the server as one tap's, and one sheet sums them up (bulkSheet): the
// fights' playbacks only at a tap on „Obejrzyj walkę”, never by themselves,
// each with „Wróć do podsumowania”; a hunt's report at a tap on „Raport”.

import { createArena } from './arena.js';
import { h, icon } from './dom.js';
import { t } from './i18n.js';
import { afterSheet, closeSheet, openSheet } from './ui.js';

// Runs `step` up to `times` times, one after another. Each gives its
// result, or null when nothing is left to do (no rival, no attack); `more`
// (the result) says whether to go on after it (not after the boss's fall).
// A refusal ends it with what was done before, and the refusal.
export async function repeated(times, step, more = () => true) {
  const done = [];
  let error = null;
  for (let index = 0; index < times; index += 1) {
    let result;
    try {
      result = await step(index);
    } catch (caught) {
      error = caught;
      break;
    }
    if (result === null || result === undefined) break;
    done.push(result);
    if (!more(result)) break;
  }
  return { done, error };
}

// One line of the summary: its badge ({ text, kind }: "win", "loss",
// "draw"), its picture, its title and its words, a muted line under them,
// and, with a fight, „Obejrzyj walkę”; with an `action` ({ text, icon,
// label, onClick }), its button instead, as a hunt's „Raport”.
function rowOf(row, index, watch) {
  return h(
    'li',
    { class: `bulk-row${row.badge ? ` bulk-row--${row.badge.kind}` : ''}` },
    row.art ? h('span', { class: 'bulk-art', 'aria-hidden': 'true' }, row.art) : h('span', { class: 'bulk-number', 'aria-hidden': 'true', text: `${index + 1}.` }),
    h(
      'div',
      { class: 'bulk-text' },
      (row.badge || row.title) &&
        h(
          'p',
          { class: 'bulk-head' },
          row.badge && h('span', { class: `bulk-badge bulk-badge--${row.badge.kind}`, text: row.badge.text }),
          row.title && h('strong', { class: 'bulk-title', text: row.title }),
        ),
      row.text && h('p', { class: 'bulk-line', text: row.text }),
      row.sub && h('p', { class: 'muted bulk-sub', text: row.sub }),
    ),
    row.fight &&
      h(
        'button',
        { type: 'button', class: 'button button--world button--small bulk-watch', 'aria-label': `${t('Obejrzyj walkę')} ${index + 1}`, onClick: () => watch(row, index) },
        icon('eye', { size: 16 }),
        h('span', { text: t('Obejrzyj walkę') }),
      ),
    row.action &&
      h(
        'button',
        { type: 'button', class: 'button button--world button--small bulk-watch', 'aria-label': row.action.label ?? row.action.text, onClick: row.action.onClick },
        row.action.icon && icon(row.action.icon, { size: 16 }),
        h('span', { text: row.action.text }),
      ),
  );
}

// The summary of a bulk action in a sheet: its title, what it found best
// (`finds`, a node), each line (rowOf), the total and the notes (what is left, what fell), and the refusal that
// stopped it, if one did. „Obejrzyj walkę” plays a line's fight in the
// sheet (its `board`, the playback's backdrop, and `onWatch`, a cry at
// its start); „Wróć do podsumowania” brings the summary back. `onClose`
// runs once the sheet closes.
export function bulkSheet({ title, finds = null, rows, total = null, notes = [], error = null, onClose = null }) {
  let playing = null;
  const stop = () => {
    playing?.stop();
    playing = null;
  };
  function watch(row, index) {
    stop();
    row.onWatch?.();
    // `more`, what else its „Statystyki uczestników” show: the rival's
    // numbers on the Arena (pvp-arena.js, rivalStats, #479).
    playing = createArena(row.fight, { autoplay: 'now', board: row.board ?? null, more: row.more?.() ?? null });
    openSheet(
      h('h2', { class: 'sheet-title', text: row.fightTitle ?? t('Walka {number} z {count}', { number: index + 1, count: rows.length }) }),
      row.fightText && h('p', { class: 'sheet-text', text: row.fightText }),
      playing.element,
      h(
        'div',
        { class: 'sheet-actions' },
        h(
          'button',
          {
            type: 'button',
            class: 'button button--world bulk-back',
            onClick: () => {
              stop();
              show();
            },
          },
          icon('back', { size: 16 }),
          h('span', { text: t('Wróć do podsumowania') }),
        ),
      ),
    );
  }
  function show() {
    openSheet(
      h('h2', { class: 'sheet-title', text: title }),
      finds,
      h('ol', { class: 'bulk-list' }, rows.map((row, index) => rowOf(row, index, watch))),
      total && h('p', { class: 'bulk-total', text: total }),
      notes.filter(Boolean).map((note) => h('p', { class: 'muted bulk-note', text: note })),
      error && h('p', { class: 'bulk-error', role: 'status', text: error.message ?? String(error) }),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  }
  show();
  afterSheet(() => {
    stop();
    onClose?.();
  });
}
