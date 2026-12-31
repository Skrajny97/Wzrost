// A board of squares, as the Walka's parts (combat-modes.js, styles.css
// .combat-doors): each a scene of art/squares/ with its name under it,
// opening its page a view deeper. The Salon Gier's games (casino.js) and the
// Karty's pages (cards.js) stand so (#354; the author, 15.12.2026: „więcej
// klikania i otwierania jakby nowych stron, a mniej scrollowania”), and the
// Profesje (screens/professions.js, #375).

import { squareArt } from './art.js';
import { h, icon } from './dom.js';
import { t } from './i18n.js';

// A name with the gold dot (`dot` its words) right after its last word, also where the
// name takes two lines.
const dotted = (name, dot) => {
  const last = name.lastIndexOf(' ') + 1;
  return [name.slice(0, last), h('span', { class: 'combat-door-last' }, name.slice(last), h('span', { class: 'community-dot', role: 'img', 'aria-label': dot }))];
};

// One square: `art` its scene's id, `name` the words under it, `hash` the
// page it opens with `open(event, hash)`, or in a window, where there is no
// page to open, no `hash`, and `open(event, id)`; `dot` the words of a gold dot
// after the name (something waits there), `soon` a square grey and without
// a link, „Wkrótce” under its name, for a game still to come; `lock` one
// grey under its lock and without a link, `lock.words` under its name (the
// level it opens at) and `lock.said` for a screen reader, for a profession
// the character has not reached yet; `note` small words under the name of
// an open one, which may take two lines (a profession's level or the work
// under way there, the Awatar's price).
function squareDoor({ id, art, name, hash, dot = null, soon = false, lock = null, note = null }, { guide, open }) {
  const scene = squareArt(art);
  const body = [
    h(
      'span',
      { class: 'combat-door-scene' },
      scene && h('img', { class: 'combat-door-art', src: scene, alt: '', width: 126, height: 126, decoding: 'async', draggable: 'false' }),
      lock && h('span', { class: 'combat-door-lock' }, icon('lock', { size: 24 })),
    ),
    h('span', { class: 'combat-door-name' }, dot ? dotted(name, dot) : name),
    lock || soon ? h('span', { class: 'combat-door-level', text: lock ? lock.words : t('Wkrótce') }) : note && h('span', { class: 'combat-door-level combat-door-note', text: note }),
  ];
  if (soon || lock) {
    const said = lock ? lock.said : t('{name}: wkrótce', { name });
    return h('div', { class: 'combat-door combat-door--locked', 'data-guide': `${guide}-${id}`, role: 'img', 'aria-label': said }, body);
  }
  if (!hash) return h('button', { type: 'button', class: 'combat-door', 'data-guide': `${guide}-${id}`, onClick: (event) => open(event, id) }, body);
  return h('a', { class: 'combat-door', 'data-guide': `${guide}-${id}`, href: hash, onClick: (event) => open(event, hash) }, body);
}

// The squares in rows: two in a row on a phone, all in one where the board
// is wide enough (four from 640 px, three from 540 px; eight or nine, the
// Profesje's, four in a row from 540 px, a ninth alone in the middle under
// them). `label` names the board for a screen reader, `guide` starts each
// square's data-guide (the narrator's marks: `${guide}-${id}`).
export function squareDoors(doors, { label, guide, open }) {
  const size = doors.length === 4 ? ' combat-doors--four' : doors.length >= 8 ? ' combat-doors--eight' : '';
  return h(
    'nav',
    { class: `combat-doors${size}`, 'aria-label': label },
    h('div', { class: 'combat-doors-row' }, doors.map((door) => squareDoor(door, { guide, open }))),
  );
}
