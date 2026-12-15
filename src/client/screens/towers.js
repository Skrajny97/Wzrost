// The Wieże in the Walka (src/server/towers.js), from character level 50.
// Since the endless Wieże of 2.12.2026 (DECISIONS.md, "Nowe Wieże:
// przebudowa"; the author: „i tez niech ta Wieza bedzie osobną planszą”,
// the outside look chosen in 1408 A) a board: the tower with its floors on
// it, the Wieża Solo and the Wieża Przymierzy over the same floors, each
// with its own climb, in place of the cards of before (tower-board.js).
// Under its name with "Powrót" to the Walka's squares (combat-modes.js), as
// on its other screens; below level 50, why the towers are shut. The words are shown in
// the page's language (t(), i18n.js).

import { combatHeading } from '../combat-modes.js';
import { fill, h } from '../dom.js';
import { t } from '../i18n.js';
import { isUnlocked, state, unlockInfo } from '../state.js';
import { mountTowerBoard } from '../tower-board.js';
import { systemPanel } from '../ui.js';

export function mountTowers(container, { navigate }) {
  const heading = () => combatHeading('towers');

  if (!isUnlocked('towers')) {
    const unlock = unlockInfo('towers');
    fill(container, ...heading(), systemPanel(t('Wieże odblokujesz na poziomie postaci {level}. Twój poziom: {own}.', { level: unlock.level, own: state.character.level })));
    return { unmount() {} };
  }
  return mountTowerBoard(container, { navigate, heading });
}
