// The ways into the FAQ (screens/faq.js; the author, 22.12.2026: „sama
// sekcja powinna być względnie łatwo dostępna dla graczy”). ENTRIES names
// those the game shows, one or more of them; of the three the author took
// the chat's (3041 C):
//   topbar  "?" in the top bar beside the book of the Encyklopedia, on every
//           screen (layout.js)
//   news    a button at the top of the "Co nowego?" window (news.js)
//   chat    "FAQ" by the title of the Czat, on its screen on a phone
//           (screens/chat.js) and in its column on a computer (side.js)

import { h, icon } from './dom.js';
import { t } from './i18n.js';
import { closeSheet } from './ui.js';

/** @type {('topbar' | 'news' | 'chat')[]} */
export const ENTRIES = ['chat'];
export const FAQ_HASH = '#/faq';

const shown = (place) => ENTRIES.includes(place);

export const faqTile = () => shown('topbar') && h('a', { class: 'faq-button', href: FAQ_HASH, 'aria-label': t('FAQ: częste pytania'), title: t('FAQ: częste pytania') }, icon('help', { size: 22 }));

export const faqOffer = () =>
  shown('news') &&
  h(
    'a',
    { class: 'button button--world faq-offer', href: FAQ_HASH, onClick: closeSheet },
    icon('help', { size: 22 }),
    h('span', { class: 'faq-offer-words' }, h('strong', { text: 'FAQ' }), h('span', { text: t('Odpowiedzi na częste pytania') })),
    icon('chevron', { size: 18 }),
  );

export const faqChatButton = () => shown('chat') && h('a', { class: 'button button--world faq-chat-button', href: FAQ_HASH, 'aria-label': t('FAQ: częste pytania') }, icon('help', { size: 20 }), 'FAQ');
