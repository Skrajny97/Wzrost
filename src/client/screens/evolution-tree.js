// The Drzewko ewolucji's own page (#540): the tree of the character's class
// first, in its look and skin, its form marked, and the way back to the
// Ewolucja tab (evolution-tree.js draws it).

import { h, icon } from '../dom.js';
import { renderEvolutionTree } from '../evolution-tree.js';
import { t } from '../i18n.js';
import { state } from '../state.js';

export function mountEvolutionTree(container) {
  const character = state.character;
  renderEvolutionTree(container, {
    classId: character.classId,
    appearance: character.appearance,
    skin: character.skin,
    current: character.evolution?.current?.id ?? null,
    back: h('a', { class: 'button button--system back-button', href: '#/postac/ewolucja' }, icon('back', { size: 20 }), t('Ewolucja')),
  });
  // The tree stays as drawn while the character changes.
  return { update() {} };
}
