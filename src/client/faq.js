// The ways into the FAQ (screens/faq.js; the author, 22.12.2026: „sama
// sekcja powinna być względnie łatwo dostępna dla graczy”). ENTRIES names
// those the game shows, one or more of them; of the three the author took
// the chat's (3041 C):
//   topbar  "?" in the top bar beside the book of the Encyklopedia, on every
//           screen (layout.js)
//   chat    "FAQ" by the title of the Czat, on its screen on a phone
//           (screens/chat.js) and in its column on a computer (side.js)

import { h, icon } from './dom.js';
import { t } from './i18n.js';

/** @type {('topbar' | 'chat')[]} */
export const ENTRIES = ['chat'];
export const FAQ_HASH = '#/faq';

const shown = (place) => ENTRIES.includes(place);

export const faqTile = () => shown('topbar') && h('a', { class: 'faq-button', href: FAQ_HASH, 'aria-label': t('FAQ: częste pytania'), title: t('FAQ: częste pytania') }, icon('help', { size: 22 }));

export const faqChatButton = () => shown('chat') && h('a', { class: 'button button--world faq-chat-button', href: FAQ_HASH, 'aria-label': t('FAQ: częste pytania') }, icon('help', { size: 20 }), 'FAQ');
