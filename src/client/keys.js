// The computer's keys (477 A): 1 to 6 open the main tabs in the order of
// the menu down the left (Postać, Walka, Obóz, Profesje, Osada,
// Społeczność; the camp joined the menu, 508 A). Not while writing, not over
// an open window, and not with Ctrl, Alt, Shift or Cmd. Escape closes a
// window on its own (the browser's dialogs).

import { desktopLayout } from './layout-mode.js';

const TABS = ['postac', 'walka', 'oboz', 'profesje', 'osada', 'spolecznosc'];
const WRITING = ['INPUT', 'TEXTAREA', 'SELECT'];

// The ring round what has the focus is for the keyboard. Safari draws one also
// round whatever the page focuses by itself, so on an iPhone every window
// opened with a ring round its ×. After a tap or a click nothing but a field
// has it (`data-by-pointer`, styles.css), till a key other than of writing.
const root = document.documentElement;
document.addEventListener(
  'pointerdown',
  () => {
    if (!('byPointer' in root.dataset)) root.dataset.byPointer = '';
  },
  { capture: true },
);
document.addEventListener(
  'keydown',
  ({ key, target }) => {
    if (key === 'Tab' || !WRITING.includes(target?.tagName)) delete root.dataset.byPointer;
  },
  { capture: true },
);

document.addEventListener('keydown', (event) => {
  if (!desktopLayout() || event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const index = ['1', '2', '3', '4', '5', '6'].indexOf(event.key);
  if (index < 0) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || WRITING.includes(target.tagName))) return;
  if (document.getElementById('view-game')?.hidden || document.querySelector('dialog[open]')) return;
  // The tab itself, not a shortcut under it: by its id, as the Walka's
  // leads to its board of squares once it has one (1778 A).
  const link = document.querySelector(`#nav-main > a.nav-item[data-tab="${TABS[index]}"]`);
  if (!link) return;
  event.preventDefault();
  link.click();
});
