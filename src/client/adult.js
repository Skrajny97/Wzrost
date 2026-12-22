// „Masz skończone 18 lat?” (3209 A; src/server/parlour.js), in the iPhone app
// only: the App Store rates games of chance 18+, the game itself is from 16.
// The Salon Gier asks at its first entry (casino.js), and a game or a stake
// elsewhere, as at a resident's table, when the server refuses it without an
// answer (state.js, onAdultQuestion). The answer stays with the account and
// changes in the Salon.

import { request } from './api.js';
import { h } from './dom.js';
import { t } from './i18n.js';
import { onAdultQuestion, state } from './state.js';
import { afterSheet, closeSheet, openSheet, toast, withButton } from './ui.js';

// Asks, and resolves to whether the games are open now: false after „Nie”,
// and null when the sheet is closed without an answer, so the next entry
// asks again. An answer that opens or shuts the games redraws the whole
// page, as they show in many places.
let asking = null;
export function askAdult() {
  asking ??= new Promise((resolve) => {
    const before = state.user?.parlour;
    let answered = null;
    const answer = (adult) => (event) =>
      withButton(event.currentTarget, async () => {
        const { user } = await request('POST', '/api/me/adult', { adult });
        state.user = { ...state.user, ...user };
        answered = adult;
        closeSheet();
        if ((before === 'no') === adult) location.reload();
        else if (adult && before === 'ask') toast(t('Zapisane. Odpowiedź zmienisz w Salonie Gier.'));
      });
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Masz skończone 18 lat?') }),
      h('p', {
        class: 'sheet-text',
        text: t('W Salonie Gier są gry losowe za złoto z gry, bez prawdziwych pieniędzy. W aplikacji na iPhone’a są dla dorosłych. Zapytamy tylko raz, a odpowiedź zmienisz później w Salonie.'),
      }),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Nie'), onClick: answer(false) }),
        h('button', { type: 'button', class: 'button button--system', text: t('Tak, mam 18 lat'), onClick: answer(true) }),
      ),
    );
    afterSheet(() => resolve(answered));
  }).finally(() => {
    asking = null;
  });
  return asking;
}
onAdultQuestion(askAdult);

// The line under the Salon's board with the answer and the way to change it.
export function adultLine(answer) {
  if (!answer) return null;
  return h(
    'div',
    { class: 'card stack casino-adult' },
    h('p', {
      class: 'muted',
      text: { yes: t('Gry losowe w Salonie są w aplikacji od 18 lat. Twoja odpowiedź: masz skończone 18 lat.'), no: t('Gry losowe w Salonie są w aplikacji od 18 lat. Twoja odpowiedź: nie masz jeszcze 18 lat. Karty bez stawek są dla wszystkich.') }[answer] ?? t('Gry losowe w Salonie są w aplikacji od 18 lat.'),
    }),
    h('button', { type: 'button', class: 'button button--world button--small', text: answer === 'ask' ? t('Odpowiedz') : t('Zmień odpowiedź'), onClick: () => askAdult() }),
  );
}
