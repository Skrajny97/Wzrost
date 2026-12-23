// The Drzewko ewolucji's own page (#540): the tree of the character's class
// first, in its look and skin, its form marked, and the way back to the
// Ewolucja tab (evolution-tree.js draws it).

import { renderEvolutionTree } from '../evolution-tree.js';
import { state } from '../state.js';

export function mountEvolutionTree(container) {
  const character = state.character;
  renderEvolutionTree(container, {
    classId: character.classId,
    appearance: character.appearance,
    skin: character.skin,
    current: character.evolution?.current?.id ?? null,
    backHash: '#/postac/ewolucja',
  });
  // The tree stays as drawn while the character changes.
  return { update() {} };
}
