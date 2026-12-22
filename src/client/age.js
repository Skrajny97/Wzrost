// The game is for people aged 16 or over (725 A, 0.2.3): the form of a new
// account has "Mam co najmniej 16 lat" (index.html), and a new account made
// by signing in with Google answers once here before it plays
// (src/server/accounts.js, confirmAge). The terms and the privacy policy are
// pages beside the game (regulamin.html, prywatnosc.html and their English).
// The iPhone app, rated 18+ in the App Store, asks for 18 in both (3209 A).

import { request } from './api.js';
import { clear, h } from './dom.js';
import { language, t } from './i18n.js';
import { inIosApp } from './native-app.js';
import { state } from './state.js';
import { withButton } from './ui.js';

// What a new account confirms here: the words, and what is sent with them.
export const ageAsked = () =>
  inIosApp()
    ? { confirm: t('Mam co najmniej 18 lat'), refuse: t('Nie mam 18 lat'), lead: t('Ostatni krok: aplikacja Insight jest dla osób, które mają co najmniej 18 lat.'), gone: t('Konto zostało usunięte. Aplikacja Insight jest dla osób, które mają co najmniej 18 lat.'), sent: { adult18: true } }
    : { confirm: t('Mam co najmniej 16 lat'), refuse: t('Nie mam 16 lat'), lead: t('Ostatni krok: Insight jest dla osób, które mają co najmniej 16 lat.'), gone: t('Konto zostało usunięte. Insight jest dla osób, które mają co najmniej 16 lat.'), sent: {} };

export const mustConfirmAge = (user) => Boolean(user?.ageRequired);

const PAGES = {
  terms: { pl: '/regulamin', en: '/terms' },
  privacy: { pl: '/prywatnosc', en: '/privacy' },
  help: { pl: '/pomoc', en: '/support' },
};
const pageLink = (page, text) => h('a', { href: PAGES[page][language() === 'en' ? 'en' : 'pl'], target: '_blank', rel: 'noopener', text });

// "Regulamin · Polityka prywatności", in the language shown; in the iPhone
// app also "Pomoc", the way to write to the game Apple wants in it.
export function legalLinks() {
  return h('span', { class: 'legal-links' }, pageLink('terms', t('Regulamin')), ' · ', pageLink('privacy', t('Polityka prywatności')), inIosApp() && [' · ', pageLink('help', t('Pomoc'))]);
}

// The screen of a new Google account in place of the game. `onConfirmed`
// opens the game; `onDeleted` goes back to signing in.
export function renderAge(panel, { onConfirmed, onDeleted }) {
  const asked = ageAsked();
  const error = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const answer = (adult) => (event) =>
    withButton(event.currentTarget, async () => {
      error.hidden = true;
      try {
        const result = await request('POST', '/api/me/age', { adult, ...(adult && asked.sent) });
        if (result.deleted) {
          state.user = null;
          onDeleted();
          return;
        }
        state.user = { ...state.user, ...result.user, ageRequired: false };
        onConfirmed();
      } catch (failure) {
        error.textContent = failure.message;
        error.hidden = false;
      }
    });
  clear(panel);
  panel.append(
    h('div', { class: 'system-message' }, h('p', { class: 'system-label', text: '[ SYSTEM ]' }), h('p', { class: 'system-text', id: 'confirm-text', text: asked.lead })),
    h('p', { class: 'field-hint' }, t('Grając, akceptujesz'), ' ', pageLink('terms', t('Regulamin')), '. ', t('Jak dbamy o dane:'), ' ', pageLink('privacy', t('Polityka prywatności')), '.'),
    error,
    h('button', { type: 'button', class: 'button button--system', onClick: answer(true), text: asked.confirm }),
    h('button', { type: 'button', class: 'button button--world', onClick: answer(false), text: asked.refuse }),
  );
}
