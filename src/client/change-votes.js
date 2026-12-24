// The players' word on a bigger change of "Co nowego?" (3169–3172,
// 22.12.2026; src/server/news.js): the thumbs up and down, the bar of how
// many went either way, which only one who voted sees, and the change's
// picture. On the list and an entry (screens/news.js), in the question the
// game asks (news-ask.js) and in the Panel autora (screens/author-changes.js).

import { h, icon } from './dom.js';
import { t } from './i18n.js';
import { sharp } from './sharp.js';
import { call } from './state.js';
import { withButton } from './ui.js';

const LOOKS = { up: ['thumbUp', () => t('Łapka w górę')], down: ['thumbDown', () => t('Łapka w dół')] };

// One of the two thumbs: `mine`, the account's vote so far; `count`, how many
// went this way, where it may be shown; `big` on an entry.
export function thumb(way, { mine = null, count = null, big = false, onVote }) {
  const [art, label] = LOOKS[way];
  return h(
    'button',
    {
      type: 'button',
      class: `change-thumb change-thumb--${way}${big ? ' change-thumb--big' : ''}`,
      'aria-pressed': mine === way,
      'aria-label': count === null ? label() : `${label()}: ${count}`,
      onClick: (event) => withButton(event.currentTarget, () => onVote(mine === way ? 'none' : way)),
    },
    icon(art, { size: big ? 24 : 22 }),
    count !== null && h('b', { 'aria-hidden': 'true', text: String(count) }),
  );
}

// The vote sent, and the change with what the server says of it now.
export async function voteOn(change, vote) {
  const { mine, up, down } = await call('POST', '/api/news/vote', { id: change.id, vote });
  change.mine = mine;
  change.up = up;
  change.down = down;
  return change;
}

// How many of those who voted went up, in percent, or null with no votes.
export const shareUp = (up, down) => (up + down > 0 ? Math.round((100 * up) / (up + down)) : null);

export function shareBar(up, down, className = '') {
  const share = shareUp(up, down);
  return h(
    'div',
    { class: `change-bar${share === null ? ' change-bar--none' : ''} ${className}`.trim(), role: 'img', 'aria-label': share === null ? t('Nikt jeszcze nie ocenił') : t('{share}% łapek w górę', { share }) },
    h('i', { style: { width: `${share ?? 0}%` } }),
  );
}

// The picture sharp whatever its own size (sharp.js): the squares, a
// resident's bust and the Brama's scene each scale by another factor.
export const changeArt = (art, className = '') => h('span', { class: `change-art ${className}`.trim(), 'aria-hidden': 'true' }, sharp(h('img', { src: `/${art}.png`, alt: '', loading: 'lazy' })));
