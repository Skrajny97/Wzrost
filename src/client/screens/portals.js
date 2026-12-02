// The Portale Systemu in the Walka (src/server/portals.js), from character
// level 5 (731 A). Since 2.12.2026 (the author: „Portale też przeróbmy na
// mapę z PixelLab z 6 portalami i tylko stopniami przy nich. Tak żeby
// klikało się w dany Portal na mapie a nie paski banery”, the look chosen in
// 1437 A) a map: the six portals on one picture, each with only its stage,
// a tap opening it, in place of the cards of before (portal-board.js).
// Under the Walka's heading and the switch of its parts, as on its other
// screens; below level 5, why the portals are shut. The words are shown in
// the page's language (t(), i18n.js).

import { combatModes } from '../combat-modes.js';
import { fill, h } from '../dom.js';
import { t } from '../i18n.js';
import { mountPortalBoard } from '../portal-board.js';
import { isUnlocked, state, unlockInfo } from '../state.js';
import { systemPanel } from '../ui.js';

export function mountPortals(container, { navigate }) {
  const heading = () => [h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Walka') })), combatModes('portals', navigate)];

  if (!isUnlocked('portals')) {
    const unlock = unlockInfo('portals');
    fill(container, ...heading(), systemPanel(t('Portale odblokujesz na poziomie postaci {level}. Twój poziom: {own}.', { level: unlock.level, own: state.character.level })));
    return { unmount() {} };
  }
  return mountPortalBoard(container, { navigate, heading });
}
