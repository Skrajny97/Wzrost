// The keys to the gates of the Skraj Wszechświata (src/engine/edge-keys.js) on the page: their
// pocket in the Plecak (screens/character.js), there only once the character has one, a key's
// card, and the System's window as one comes. Nothing else of the page speaks of them (the
// author, 27.12.2026: „nie będą nigdzie pokazywane, tylko w plecaku, jak już ktoś pierwszy
// zdobędzie”).

import { keySprite } from './art.js';
import { h } from './dom.js';
import { t } from './i18n.js';
import { onCharacterChange, state } from './state.js';
import { afterSheet, closeSheet, openSheet, sheetOpen, systemPanel } from './ui.js';

export const keysHeld = () => state.character?.keys ?? [];

const keySheet = ({ id, name, earned, description, fits }, lead = null) =>
  openSheet(
    h(
      'div',
      { class: 'item-details' },
      h(
        'div',
        { class: 'item-head' },
        h('span', { class: 'item-art', vars: { '--rarity': 'var(--system)' } }, keySprite(id)),
        h('div', {}, h('h2', { class: 'item-title', vars: { '--rarity': 'var(--system)' }, text: name }), h('p', { class: 'item-meta', text: earned })),
      ),
      lead,
      h('p', { class: 'sheet-text', text: description }),
      h('p', { class: 'sheet-text', text: fits }),
    ),
    h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
  );

/** The pocket's tiles, each key once. */
export const keysGrid = () =>
  h(
    'ul',
    { class: 'bag-grid' },
    keysHeld().map((key) => h('li', {}, h('button', { type: 'button', class: 'slot slot--bag', vars: { '--rarity': 'var(--system)' }, title: key.name, 'aria-label': key.name, 'aria-haspopup': 'dialog', onClick: () => keySheet(key) }, keySprite(key.id)))),
  );

// A key that comes while the page is open, with the work or the meditation just taken: its
// card under the System's words, over the report once it stands (its page closes what was
// open before it), or after the window of many works collected at once. Another character's
// keys come with it, not to it.
const AFTER_REPORT = 700;
function tellKey(key) {
  if (sheetOpen()) afterSheet(() => setTimeout(() => tellKey(key), AFTER_REPORT));
  else keySheet(key, systemPanel(t('Nowy klucz leży w plecaku, w kieszeni „Klucze”.')));
}
let keysKnown = null;
onCharacterChange((character) => {
  const keys = character?.keys ?? [];
  const before = keysKnown;
  keysKnown = character && { of: character.id, ids: keys.map(({ id }) => id) };
  if (!before || !keysKnown || before.of !== keysKnown.of) return;
  const fresh = keys.filter(({ id }) => !before.ids.includes(id));
  if (fresh.length > 0) setTimeout(() => tellKey(fresh.at(-1)), AFTER_REPORT);
});
