// A board of squares, as the Walka's parts (combat-modes.js, styles.css
// .combat-doors): each a scene of art/squares/ with its name under it,
// opening its page a view deeper. The Salon Gier's games (casino.js) and the
// Karty's pages (cards.js) stand so (#354; the author, 15.12.2026: „więcej
// klikania i otwierania jakby nowych stron, a mniej scrollowania”).

import { squareArt } from './art.js';
import { h, icon } from './dom.js';
import { t } from './i18n.js';

// One square: `art` its scene's id, `name` the words under it, `hash` the
// page it opens with `open(event, hash)`; `dot` the words of a gold dot
// after the name (something waits there), `soon` a square grey and without
// a link, „Wkrótce” under its name, for a game still to come; `lock` one
// grey under its lock and without a link, `lock.words` under its name (the
// level it opens at) and `lock.said` for a screen reader, for a part the
// character has not reached yet (the Postać's, character-board.js, #368);
// `note` small words under the name of an open one (how many of a group of
// the Osiągnięcia are reached, achievements.js).
function squareDoor({ id, art, name, hash, dot = null, soon = false, lock = null, note = null }, { guide, open }) {
  const scene = squareArt(art);
  const body = [
    h(
      'span',
      { class: 'combat-door-scene' },
      scene && h('img', { class: 'combat-door-art', src: scene, alt: '', width: 126, height: 126, decoding: 'async', draggable: 'false' }),
      lock && h('span', { class: 'combat-door-lock' }, icon('lock', { size: 24 })),
    ),
    h('span', { class: 'combat-door-name' }, name, dot && h('span', { class: 'community-dot', role: 'img', 'aria-label': dot })),
    (soon || lock || note) && h('span', { class: 'combat-door-level', text: lock ? lock.words : soon ? t('Wkrótce') : note }),
  ];
  if (soon || lock) {
    const said = lock ? lock.said : t('{name}: wkrótce', { name });
    return h('div', { class: 'combat-door combat-door--locked', 'data-guide': `${guide}-${id}`, role: 'img', 'aria-label': said }, body);
  }
  return h('a', { class: 'combat-door', 'data-guide': `${guide}-${id}`, href: hash, onClick: (event) => open(event, hash) }, body);
}

// The squares in rows: two in a row on a phone, all in one where the board
// is wide enough (four from 640 px, three from 540 px; six, the Postać's,
// three over three; more, the Osiągnięcia's ten, four in a row from 540 px
// and five from 700 px). `label` names the board for a screen reader,
// `guide` starts each square's data-guide (the narrator's marks:
// `${guide}-${id}`).
export function squareDoors(doors, { label, guide, open }) {
  const size = doors.length === 4 ? ' combat-doors--four' : doors.length > 6 ? ' combat-doors--many' : '';
  return h(
    'nav',
    { class: `combat-doors${size}`, 'aria-label': label },
    h('div', { class: 'combat-doors-row' }, doors.map((door) => squareDoor(door, { guide, open }))),
  );
}
