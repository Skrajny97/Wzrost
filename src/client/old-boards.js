// „Stary Obóz” (data/cosmetics.json, camp-style-old; the author, 27.12.2026: „Co do
// nowych plansz Obozu, osady itd. to daj opcję powrotu do starych wersji”;
// DECISIONS.md, „Stary Obóz”): a character that wears it sees the Obóz, the Warownia,
// the Osada and its guild's gród, with the siege on it, as they were before 0.8.96.
// Everybody else sees the new boards, and so does the character once it takes it off.

import { state } from './state.js';

const LOOK = 'old';

/** Whether the player's character sees the old boards by its own choice. */
export const oldBoards = () => state.character?.campStyle === LOOK;
