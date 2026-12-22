// The economical animations proposed (3066 B; the author, 22.12.2026): a
// small calm note at the bottom of the screen, once on this device, when it
// clearly does not keep up for a while of real play (smoothness.js), and
// never after it. The player decides; the choice is in the Ustawienia
// either way. Not over a window, the narrator or the introduction, and not
// where the player has chosen otherwise already.

import { h } from './dom.js';
import { t } from './i18n.js';
import { motionChoice, setMotion } from './motion.js';
import { narratorIdle } from './narrator.js';
import { struggles } from './smoothness.js';
import { state } from './state.js';
import { toast } from './ui.js';

const ASKED_KEY = 'insight.savingAsked';
let asked = readAsked();
let note = null;

function readAsked() {
  try {
    return localStorage.getItem(ASKED_KEY) === 'yes';
  } catch {
    return false;
  }
}

// Nobody else has the player's ear: no window, no line of the narrator (an
// old character has none left to hear, `tutorial` null).
const quiet = () => Boolean(state.character) && (state.character.tutorial === null || narratorIdle()) && !document.querySelector('dialog[open], .guide');

function close() {
  note?.remove();
  note = null;
}

// Asked every second while the game is on the screen (app.js). `slow`: for
// the tests.
export function offerSaving(slow = struggles) {
  // Chosen in the Ustawienia while the note stands.
  if (note && motionChoice() !== 'on') close();
  if (asked || motionChoice() !== 'on' || !slow() || !quiet()) return;
  asked = true;
  try {
    localStorage.setItem(ASKED_KEY, 'yes');
  } catch {
    // Without storage it may come once more on another visit.
  }
  note = h(
    'section',
    { class: 'saving-offer', role: 'status', 'aria-label': t('Oszczędne animacje') },
    h('p', { class: 'saving-offer-title', text: t('Gra zwalnia na tym urządzeniu.') }),
    h('p', { class: 'saving-offer-text', text: t('Oszczędne animacje wyłączą padający śnieg oraz iskry i ślady innych z Twojej drużyny na wyprawie. Reszta zostanie. Zmienisz to w każdej chwili w Ustawieniach.') }),
    h(
      'div',
      { class: 'saving-offer-actions' },
      h('button', { type: 'button', class: 'button button--world button--small', text: t('Nie, dziękuję'), onClick: close }),
      h('button', {
        type: 'button',
        class: 'button button--system button--small',
        text: t('Włącz oszczędne'),
        onClick: () => {
          setMotion('saving');
          close();
          toast(t('Animacje są teraz oszczędne.'));
        },
      }),
    ),
  );
  document.getElementById('view-game')?.append(note);
}
