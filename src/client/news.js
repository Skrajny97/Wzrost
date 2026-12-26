// "Co nowego?" (the author's answers 594 A + C and 595 A; src/server/news.js):
// the scroll in the top bar, and "Nowości" by the title of the Czat (3169,
// 22.12.2026), open the entries on a screen of their own
// (screens/news.js), and while an entry the account has not seen waits both
// have a yellow dot. No window opens by itself (the author, 4.11.2026:
// „wyłączmy to wyświetlanie i dajmy tylko żółtą kropkę jak wjedzie nowy
// wpis”). Only the entries the author published show. The question about a
// bigger change comes with the same asking (news-ask.js).

import { h, icon } from './dom.js';
import { t } from './i18n.js';
// [Autorski Wgląd]
import { insightHeard } from './insight-news.js';
// [/Autorski Wgląd]
import { call, state } from './state.js';

export const NEWS_HASH = '#/co-nowego';

// The newest entry the account has seen, as the server last told it, and
// the newest one it has not seen yet (0 for none): the scroll's dot.
let seenUpTo = 0;
let unseenUpTo = 0;
export const newsWaiting = () => unseenUpTo > seenUpTo;

// The account has seen these entries (`before`: the newest one it had seen
// before, as the server says).
export function newsSeen(entries, before = 0) {
  seenUpTo = Math.max(seenUpTo, before);
  const newest = Math.max(0, ...entries.map((entry) => entry.id));
  if (!newest || newest <= seenUpTo) return;
  seenUpTo = newest;
  showDots();
  call('POST', '/api/news/seen', { id: newest }).catch(() => {});
}

// The question about a bigger change the server gave for now, { id, question,
// talk }, or null.
let question = null;
export const newsQuestion = () => question;
export function questionAsked() {
  question = null;
}

// Whether an entry waits that the account has not seen: one published after
// the account was made and after the newest it has seen. A character plays
// when it is asked, on entering the game and then every ten minutes
// (app.js), so an entry published meanwhile lights the dot too.
const EVERY = 10 * 60000;
let checkedAt = -Infinity;
export function watchNews(now) {
  if (!state.character || now - checkedAt < EVERY) return;
  checkedAt = now;
  call('GET', '/api/news/latest')
    .then((answer) => {
      const { newest, seen: before, since, ask } = answer;
      seenUpTo = Math.max(seenUpTo, before);
      unseenUpTo = newest && newest.id > before && newest.publishedAt > since ? newest.id : 0;
      question = ask ?? null;
      // [Autorski Wgląd]
      insightHeard(answer.insight);
      // [/Autorski Wgląd]
      showDots();
    })
    .catch(() => {});
}

// Leaving the game: the next account starts afresh.
export function forgetNews() {
  seenUpTo = 0;
  unseenUpTo = 0;
  question = null;
  // [Autorski Wgląd]
  insightHeard(null);
  // [/Autorski Wgląd]
  checkedAt = -Infinity;
}

// "Nowości" by the title of the Czat, beside "FAQ" (the author, 22.12.2026:
// „gdzieś obok tytułu Czatu do kliknięcia”): the scroll with its word where
// there is room (styles.css), its dot as the top bar's.
export function newsChatButton() {
  return h(
    'a',
    { class: `button button--world news-chat-button${newsWaiting() ? ' news-chat-button--ready' : ''}`, href: NEWS_HASH, 'aria-label': t('Co nowego?'), title: t('Co nowego?') },
    icon('scroll', { size: 20 }),
    h('span', { text: t('Nowości') }),
  );
}
// The dots by the Czat's titles, there or in the column on a computer; the
// top bar draws its own every second (layout.js).
function showDots() {
  for (const button of document.querySelectorAll('.news-chat-button')) button.classList.toggle('news-chat-button--ready', newsWaiting());
}
