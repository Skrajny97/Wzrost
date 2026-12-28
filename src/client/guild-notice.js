// The guild's newest announcement on the page of its gród (guild-board.js; a player,
// 28.12.2026: „aby najnowsze ogłoszenie znajdowało się w jakimś widocznym panelu, który
// otwierałby się w momencie wejścia w okno gildii”): one its reader has not read opens by
// itself in a window, once, and closed, it is read, as on the guild's board of them
// (chat-news.js). Then it stays as a slim card over the gród, which leads to its topic on
// the Forum. It comes with what the page asks for anyway (src/server/guild-fame-chest.js,
// `notice`).

import { channelRead, noticeRead } from './chat-news.js';
import { h, icon } from './dom.js';
import { ROLES, topicWay } from './guild-forum.js';
import { t } from './i18n.js';
import { narratorIdle } from './narrator.js';
import { state } from './state.js';
import { goneName, held, postItem, whenOf } from './threads.js';
import { afterSheet, closeSheet, framedName, openSheet } from './ui.js';

export const noticeCard = (notice) =>
  h(
    'a',
    { class: 'notice-card', href: topicWay(notice.topic).href, 'aria-label': `${t('Najnowsze ogłoszenie')}: ${notice.title ?? notice.beginning}` },
    h('span', { class: 'notice-card-seal', 'aria-hidden': 'true' }, icon('scroll', { size: 22 })),
    h(
      'span',
      { class: 'notice-card-text' },
      h('strong', { text: held(notice.title ?? notice.beginning) }),
      h('span', { class: 'change-meta notice-card-by' }, h('span', { text: notice.name ?? goneName() }), h('span', { text: whenOf(notice.at) })),
    ),
    icon('chevron', { size: 18 }),
  );

function openNotice(notice) {
  const { href, text } = topicWay(notice.topic);
  const who = notice.name && framedName(h('span', { class: 'chat-name', text: notice.name }), notice.nameColor, notice.name);
  openSheet(
    h(
      'div',
      { class: 'notice-window' },
      notice.title && h('p', { class: 'notice-window-label', text: t('Nowe ogłoszenie') }),
      h('h2', { class: 'sheet-title', text: held(notice.title ?? t('Nowe ogłoszenie')) }),
      h('ul', { class: 'thread-post-list guild-forum' }, postItem(notice, { who: [who, notice.role && h('span', { class: 'party-leader', text: ROLES[notice.role]() })], look: 'guild-forum-opening' })),
      h('div', { class: 'sheet-actions notice-window-ways' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet }), h('a', { class: 'button button--system', href, text })),
    ),
  );
  afterSheet(() => channelRead('notice', notice.id));
}

// Whether nobody else has the screen: no window, no line of the narrator, no message,
// and nothing being typed on the chat beside the page.
const quiet = () =>
  (state.character?.tutorial === null || narratorIdle()) &&
  !document.querySelector('dialog[open], .guide') &&
  document.querySelector('#toast')?.hidden !== false &&
  !document.activeElement?.matches('input, textarea');

/**
 * The window of an announcement not read yet, as its reader comes to the page: as soon
 * as it is quiet, for as long as the page is there (`here`).
 */
export function offerNotice(notice, here) {
  const look = () => {
    if (!here() || noticeRead(notice.id)) return;
    if (quiet()) openNotice(notice);
    else setTimeout(look, 500);
  };
  if (notice?.unread) setTimeout(look, 600);
}
