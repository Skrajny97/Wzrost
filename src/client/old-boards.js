// „Stary Obóz” (data/cosmetics.json, camp-style-old; the author, 27.12.2026: „Co do
// nowych plansz Obozu, osady itd. to daj opcję powrotu do starych wersji”;
// DECISIONS.md, „Stary Obóz”): a character that wears it sees the Obóz, the Warownia,
// the Osada and its guild's gród, with the siege on it, as they were before 0.8.96.
// Everybody else sees the new boards, and so does the character once it takes it off.
// So does one that wears „Stary obóz przyszłości” (camp-style-old-future; the author,
// 28.12.2026: „mając te dwa style pojawiałby się w Sklepie ostatni styl”), with the old
// boards of the camp of the future in place of the glade's.

import { BOARD_WIDTH, boardHeight } from './camp-art.js';
import { desktopLayout } from './layout-mode.js';
import { state } from './state.js';

// The looks of the camp worn that are the old boards: "old", and after a dash the look of
// the whole camp drawn on them (camp-art.js).
const OLD_LOOK = /^old(?:-(\w+))?$/;
/** Whether a look of the camp worn is the old boards. */
export const onOldBoards = (look) => OLD_LOOK.test(look ?? '');
/** The look of the whole camp the buildings are drawn in with one worn, on the old boards or the new; null for the camp's own. */
export const drawnLook = (look) => (onOldBoards(look) ? OLD_LOOK.exec(look)[1] : look) ?? null;

/** Whether the player's character sees the old boards by its own choice. */
export const oldBoards = () => onOldBoards(state.character?.campStyle);

const FORTRESS_FIT = 474;
/**
 * On a computer the old board of a camp fits the screen's height, shrunk evenly (506 A;
 * the player: "muszę scrollować widok obozu po 20 lvl, jak się wydłużył"): as wide as
 * its shape allows in the room from its top down to the screen's bottom, past the page's
 * own margin there. styles.css keeps it between the narrowest phone's board and its usual
 * width. The Warownia's board (`tall`, camp-art.js) is one, its lower part scrolling with
 * the page (#467; the author: „Nie powinno tak być to już lepiej scrollować Warownię”),
 * where until 0.8.12 it stood in two parts side by side: as wide as each of those parts
 * was, so its buildings keep their size, with the top FORTRESS_FIT units of its height on
 * the screen. The Chata's band makes no board narrower either.
 */
export function fitOldBoard(board, tall) {
  if (!desktopLayout()) return;
  const page = board.closest('.screen--game');
  const below = page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0;
  const room = window.innerHeight - (board.getBoundingClientRect().top + window.scrollY) - below;
  board.style.setProperty('--board-fit', `${Math.floor((room * BOARD_WIDTH) / (tall === 'fortress' ? FORTRESS_FIT : boardHeight(tall)))}px`);
}
