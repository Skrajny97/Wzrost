// "Przetłumacz" on the chat's messages and on the comments of "Co nowego?"
// (src/server/chat.js, translateChat). In the iPhone app the player agrees
// once before anything goes to the translator, as Apple wants of what is
// sent to an outside AI: the server refuses until then, and the first tap
// asks. Elsewhere nothing asks. Every button that translates goes through
// askTranslation (test/ios-platform.test.js).

import { t } from './i18n.js';
import { call } from './state.js';
import { confirmAction } from './ui.js';

// What the machine translation is and what it gets, in the question and in
// the Ustawienia czatu (screens/community.js).
export const translationWords = () => t('Wiadomości tłumaczy sztuczna inteligencja: usługa Workers AI firmy Cloudflare. Gdy stukniesz „Przetłumacz”, dostanie treść tej jednej wiadomości, bez imienia i konta. Tłumaczenie zapiszemy przy wiadomości.');

// The message's translation, or null when the player does not agree. `path`:
// where it is asked for, for a message with an address of its own.
export async function askTranslation(id, path = '/api/chat/translate') {
  try {
    return (await call('POST', path, { id })).text;
  } catch (error) {
    if (error.code !== 'translate_consent') throw error;
    const agreed = await confirmAction({ title: t('Przetłumaczyć wiadomość?'), text: `${translationWords()} ${t('Zgodę cofniesz w ustawieniach czatu.')}`, confirmLabel: t('Zgadzam się') });
    return agreed ? (await call('POST', path, { id, consent: true })).text : null;
  }
}
